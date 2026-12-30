import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { STAR_SYSTEMS, type SystemId } from '../data/systems';
import {
  buildMilkyWayDome,
  buildStarfield,
  buildStarSystem,
  computeOrbitPoint,
  solveKepler,
  type BodyRuntime,
  type BuiltSystem,
} from './orreryBuilder';

export interface LiveTelemetry {
  bodyId: string;
  trueAnomalyDeg: number;
  currentAU: number;
  velocityKms: number;
  perihelionAU: number;
  aphelionAU: number;
  simDays: number;
}

export interface EngineCallbacks {
  onSelectBody: (bodyId: string | null) => void;
  onHoverBody: (bodyId: string | null) => void;
  onTelemetry: (telemetry: LiveTelemetry | null, simDays: number) => void;
  onContextLost?: (lost: boolean) => void;
}

export interface OrreryLayerVisibility {
  orbits: boolean;
  orreryFrame: boolean;
  habitableZone: boolean;
  labels: boolean;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3C = new THREE.Vector3();
const _v3PrevTarget = new THREE.Vector3();
const _pointer = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class OrreryEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private composer?: EffectComposer;
  private bloomPass?: UnrealBloomPass;
  private milkyWay: ReturnType<typeof buildMilkyWayDome>;
  private starfield: ReturnType<typeof buildStarfield>;
  private activeSystemId: SystemId = 'solar';
  private builtSystem!: BuiltSystem;
  private envRT: THREE.WebGLRenderTarget;

  // Simulation state
  private simDays = 0;
  private timeScale = 1;
  private isPlaying = true;
  private isReversed = false;
  private layers: OrreryLayerVisibility = {
    orbits: true,
    orreryFrame: true,
    habitableZone: true,
    labels: true,
  };

  // Focus & smooth damped camera state
  private selectedBodyId: string | null = null;
  private hoveredBodyId: string | null = null;
  private isTransitioning = false;
  private desiredCamPos = new THREE.Vector3();
  private desiredTarget = new THREE.Vector3();
  private hasTrackedPrev = false;

  // Direct DOM label refs updated inside rAF (zero React re-renders per frame)
  private labelElements = new Map<string, HTMLElement>();

  // Loop & timing state
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private elapsedSec = 0;
  private lastTelemetryMs = 0;
  private lastHoverRaycastMs = 0;
  private pointerDownPos = { x: 0, y: 0 };

  constructor(
    container: HTMLElement,
    initialSystem: SystemId,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.activeSystemId = initialSystem;
    this.isSoftwareGl = detectSoftwareGl();

    // Scene & horizon-matched atmospheric fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#04070d');
    this.scene.fog = new THREE.FogExp2('#04070d', 0.0022);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.25, 1100);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Mandatory studio reflection environment via RoomEnvironment (PMREMGenerator)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();

    // Balanced warm/cool studio fill rig with crisp terminator contrast for Earth night-side lights
    const hemi = new THREE.HemisphereLight(0x88b0e6, 0x1c1510, 0.36);
    this.scene.add(hemi);

    const keyDir = new THREE.DirectionalLight(0xffe9c8, 0.44);
    keyDir.position.set(28, 52, 34);
    if (!this.isSoftwareGl) {
      keyDir.castShadow = true;
      keyDir.shadow.mapSize.set(1024, 1024);
      const d = 60;
      keyDir.shadow.camera.left = -d;
      keyDir.shadow.camera.right = d;
      keyDir.shadow.camera.top = d;
      keyDir.shadow.camera.bottom = -d;
      keyDir.shadow.camera.near = 5;
      keyDir.shadow.camera.far = 160;
      keyDir.shadow.bias = -0.0005;
      keyDir.shadow.normalBias = 0.02;
    }
    this.scene.add(keyDir);

    const rimDir = new THREE.DirectionalLight(0x6da4e8, 0.32);
    rimDir.position.set(-45, -18, -42);
    this.scene.add(rimDir);

    // Subtle photographic Milky Way sky dome + spectral starfield
    this.milkyWay = buildMilkyWayDome();
    this.scene.add(this.milkyWay.mesh);
    this.starfield = buildStarfield();
    this.scene.add(this.starfield.points);

    // Subtle optical bloom on hardware GPUs only (keeps software WebGL crisp & fast)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        0.26, // restrained natural corona glow
        0.48,
        0.92, // high threshold so continents & text stay razor-sharp
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // OrbitControls with smooth damping
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 175;
    this.controls.rotateSpeed = 0.75;
    this.controls.zoomSpeed = 0.9;
    this.controls.addEventListener('start', this.onUserControlStart);

    // Restrict raycaster to invisible layer 1 proxy spheres for crisp picking
    this.raycaster.layers.set(1);

    // Build initial star system
    this.loadSystem(initialSystem, true);

    // Bind events
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Start loop
    this.lastTimeMs = performance.now();
    this.tick();
  }

  public registerLabelElement(bodyId: string, el: HTMLElement | null): void {
    if (el) {
      this.labelElements.set(bodyId, el);
    } else {
      this.labelElements.delete(bodyId);
    }
  }

  public setPlayback(playing: boolean, scale: number, reversed: boolean): void {
    this.isPlaying = playing;
    this.timeScale = scale;
    this.isReversed = reversed;
  }

  public setLayers(layers: OrreryLayerVisibility): void {
    this.layers = layers;
    if (!this.builtSystem) return;
    this.builtSystem.orbitsGroup.visible = layers.orbits;
    this.builtSystem.orreryFrameGroup.visible = layers.orreryFrame;
    this.builtSystem.habitableZoneGroup.visible = layers.habitableZone;
    for (const b of this.builtSystem.bodies) {
      for (const p of b.orreryParts) {
        p.visible = layers.orreryFrame;
      }
    }
  }

  public loadSystem(systemId: SystemId, snapCamera = false): void {
    if (this.builtSystem) {
      this.disposeBuiltSystem(this.builtSystem);
      this.scene.remove(this.builtSystem.root);
    }

    this.activeSystemId = systemId;
    this.selectedBodyId = null;
    this.hoveredBodyId = null;
    this.hasTrackedPrev = false;
    this.simDays = 0;

    const system = STAR_SYSTEMS[systemId];
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.builtSystem = buildStarSystem(system, maxAniso, this.isSoftwareGl);
    this.scene.add(this.builtSystem.root);
    this.setLayers(this.layers);

    // Position all bodies at t = 0
    this.advanceOrbits(0);

    const [cx, cy, cz] = system.overviewCameraPos;
    this.desiredCamPos.set(cx, cy, cz);
    this.desiredTarget.set(0, 0, 0);

    if (snapCamera) {
      this.camera.position.set(cx, cy, cz);
      this.controls.target.set(0, 0, 0);
      this.controls.update();
      this.isTransitioning = false;
    } else {
      this.isTransitioning = true;
    }

    this.updateOrbitHighlights();
    this.callbacks.onTelemetry(null, this.simDays);
  }

  public focusBody(bodyId: string | null): void {
    this.selectedBodyId = bodyId;
    this.hasTrackedPrev = false;

    if (!bodyId) {
      const system = STAR_SYSTEMS[this.activeSystemId];
      const [cx, cy, cz] = system.overviewCameraPos;
      this.desiredCamPos.set(cx, cy, cz);
      this.desiredTarget.set(0, 0, 0);
      this.isTransitioning = true;
      this.updateOrbitHighlights();
      this.callbacks.onTelemetry(null, this.simDays);
      return;
    }

    const body = this.builtSystem.bodies.find((b) => b.data.id === bodyId);
    if (!body) return;

    this.computeFocusCameraPose(body, this.desiredTarget, this.desiredCamPos);
    this.isTransitioning = true;
    this.updateOrbitHighlights();
    this.emitTelemetryNow();
  }

  public resetOverview(): void {
    this.callbacks.onSelectBody(null);
    this.focusBody(null);
  }

  private computeFocusCameraPose(
    body: BodyRuntime,
    outTarget: THREE.Vector3,
    outCamPos: THREE.Vector3,
  ): void {
    outTarget.copy(body.orbitGroup.position);

    const dist = body.data.isStar
      ? body.data.visualRadius * 5.0
      : body.data.id === 'earth'
        ? body.data.visualRadius * 3.75
        : Math.max(
            body.data.visualRadius * (body.data.rings ? 6.0 : 4.6),
            4.6,
          );

    if (body.data.isStar) {
      outCamPos.set(outTarget.x + dist * 0.55, outTarget.y + dist * 0.42, outTarget.z + dist * 0.85);
      return;
    }

    // Approach across the sunlit-to-twilight terminator so continents, Rayleigh sky glow,
    // and Earth's night-side city lights are framed together dramatically
    _v3A.copy(outTarget).negate().normalize(); // direction toward star
    _v3B.set(-_v3A.z, 0, _v3A.x).normalize(); // orbital tangent side
    const sunBias = body.data.id === 'earth' ? 0.38 : 0.68;
    const sideBias = body.data.id === 'earth' ? 0.92 : 0.72;
    _v3C.copy(_v3A).multiplyScalar(sunBias).addScaledVector(_v3B, sideBias);
    _v3C.y = body.data.id === 'earth' ? 0.24 : 0.36;
    _v3C.normalize();

    outCamPos.copy(outTarget).addScaledVector(_v3C, dist);
  }

  private updateOrbitHighlights(): void {
    for (const b of this.builtSystem.bodies) {
      const isSelected = b.data.id === this.selectedBodyId;
      const isHovered = b.data.id === this.hoveredBodyId;

      b.reticleRing.visible = isSelected || isHovered;
      const mat = b.reticleRing.material as THREE.MeshBasicMaterial;
      mat.opacity = isSelected ? 0.95 : 0.48;
      mat.color.setHex(isSelected ? 0xe5a93c : 0xcbd5e1);

      if (b.orbitMaterial) {
        if (isSelected) {
          b.orbitMaterial.color.setHex(0xe5a93c);
          b.orbitMaterial.opacity = 0.85;
        } else if (isHovered) {
          b.orbitMaterial.color.setHex(0xf1f5f9);
          b.orbitMaterial.opacity = 0.58;
        } else {
          b.orbitMaterial.color.setHex(b.data.isHabitable ? 0x52d6a8 : 0x7c8ea8);
          b.orbitMaterial.opacity = b.data.isHabitable ? 0.42 : 0.24;
        }
      }
    }
  }

  private onUserControlStart = (): void => {
    // Immediately yield to user drag/zoom so transitions never fight controls
    this.isTransitioning = false;
  };

  private onResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(pr);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickBody(e: PointerEvent): string | null {
    if (!this.builtSystem) return null;
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(_pointer, this.camera);
    const hitMeshes = this.builtSystem.bodies.map((b) => b.hitMesh);
    const hits = this.raycaster.intersectObjects(hitMeshes, false);
    if (hits.length > 0) {
      return String(hits[0].object.userData.bodyId ?? '');
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    const now = performance.now();
    if (now - this.lastHoverRaycastMs < 55) return;
    this.lastHoverRaycastMs = now;

    const picked = this.pickBody(e);
    if (picked !== this.hoveredBodyId) {
      this.hoveredBodyId = picked;
      this.renderer.domElement.style.cursor = picked ? 'pointer' : 'grab';
      this.updateOrbitHighlights();
      this.callbacks.onHoverBody(picked);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return; // Was a drag, not a click

    const picked = this.pickBody(e);
    if (picked) {
      this.focusBody(picked);
      this.callbacks.onSelectBody(picked);
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private onContextRestored = (): void => {
    this.callbacks.onContextLost?.(false);
  };

  private advanceOrbits(deltaDays: number): void {
    const realDeltaSec = this.lastDt;
    for (const body of this.builtSystem.bodies) {
      // Advance self-rotation
      if (body.data.isStar) {
        if (body.starMaterial) {
          body.starMaterial.uniforms.uTime.value = this.elapsedSec;
        }
        // Subtle slow rotation of the twin brass gimbals
        if (body.orreryParts[0]) body.orreryParts[0].rotation.z += realDeltaSec * 0.04;
        if (body.orreryParts[1]) body.orreryParts[1].rotation.y += realDeltaSec * 0.065;
      } else {
        const spin = body.data.rotationSpeed * (this.isPlaying ? (this.isReversed ? -1 : 1) : 0.15);
        body.surfaceMesh.rotation.y += spin * realDeltaSec * 0.85;
        if (body.cloudMesh) {
          body.cloudMesh.rotation.y += spin * realDeltaSec * 1.15;
        }

        // Advance Keplerian elliptical orbit
        if (body.data.periodDays > 0) {
          const n = (Math.PI * 2) / body.data.periodDays;
          body.meanAnomaly += n * deltaDays;
          const E = solveKepler(body.meanAnomaly, body.data.eccentricity);
          computeOrbitPoint(body.data, E, body.orbitGroup.position);

          // Compute exact true anomaly & vis-viva instantaneous velocity
          const e = body.data.eccentricity;
          const sinV = (Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E)) / (1 - e * Math.cos(E));
          const cosV = (Math.cos(E) - e) / (1 - e * Math.cos(E));
          let deg = THREE.MathUtils.radToDeg(Math.atan2(sinV, cosV));
          if (deg < 0) deg += 360;
          body.trueAnomalyDeg = deg;
          body.radiusRatio = 1 - e * Math.cos(E);
          body.instantVelocityKms =
            body.data.orbitalVelocityKms * Math.sqrt(Math.max(0.01, 2 / body.radiusRatio - 1));
        }

        // Advance local moons
        for (const m of body.moons) {
          const mn = (Math.PI * 2) / Math.max(0.5, m.data.orbitPeriodDays);
          m.angle += mn * deltaDays;
          m.mesh.position.set(
            Math.cos(m.angle) * m.data.orbitRadius,
            0,
            Math.sin(m.angle) * m.data.orbitRadius,
          );
          m.mesh.rotation.y += realDeltaSec * 0.4;
        }
      }
    }

    if (this.builtSystem.asteroidBelt && this.isPlaying) {
      this.builtSystem.asteroidBelt.mesh.rotation.y +=
        this.builtSystem.asteroidBelt.rotationRate * realDeltaSec * (this.isReversed ? -1 : 1) * Math.min(3.5, Math.sqrt(this.timeScale));
    }
  }

  private lastDt = 0.016;

  private updateCameraTracking(dt: number): void {
    const selected = this.selectedBodyId
      ? this.builtSystem.bodies.find((b) => b.data.id === this.selectedBodyId)
      : undefined;

    if (selected) {
      if (this.isTransitioning) {
        // Dynamically track moving planet pose during the smooth glide
        this.computeFocusCameraPose(selected, this.desiredTarget, this.desiredCamPos);
        const damp = 1 - Math.exp(-5.2 * dt);
        this.controls.target.lerp(this.desiredTarget, damp);
        this.camera.position.lerp(this.desiredCamPos, damp);

        if (
          this.camera.position.distanceTo(this.desiredCamPos) < 0.08 &&
          this.controls.target.distanceTo(this.desiredTarget) < 0.04
        ) {
          this.isTransitioning = false;
          this.hasTrackedPrev = true;
          _v3PrevTarget.copy(selected.orbitGroup.position);
        }
      } else {
        // Gently carry both camera & orbit target along with the orbiting planet
        if (this.hasTrackedPrev) {
          _v3A.copy(selected.orbitGroup.position).sub(_v3PrevTarget);
          this.camera.position.add(_v3A);
          this.controls.target.add(_v3A);
        }
        _v3PrevTarget.copy(selected.orbitGroup.position);
        this.hasTrackedPrev = true;
      }
    } else if (this.isTransitioning) {
      const damp = 1 - Math.exp(-4.5 * dt);
      this.controls.target.lerp(this.desiredTarget, damp);
      this.camera.position.lerp(this.desiredCamPos, damp);
      if (
        this.camera.position.distanceTo(this.desiredCamPos) < 0.15 &&
        this.controls.target.distanceTo(this.desiredTarget) < 0.08
      ) {
        this.isTransitioning = false;
      }
    }

    this.controls.update();
  }

  private updateProjectedLabels(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const show = this.layers.labels;

    for (const body of this.builtSystem.bodies) {
      const el = this.labelElements.get(body.data.id);
      if (!el) continue;

      if (!show) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      _v3A.copy(body.orbitGroup.position);
      _v3A.y += body.data.visualRadius + (body.data.isStar ? 1.55 : 0.72);
      _v3A.project(this.camera);

      // Hide behind camera or way off-screen
      if (_v3A.z > 1 || _v3A.z < -1 || _v3A.x < -1.1 || _v3A.x > 1.1 || _v3A.y < -1.1 || _v3A.y > 1.1) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      const sx = (_v3A.x * 0.5 + 0.5) * w;
      const sy = (-_v3A.y * 0.5 + 0.5) * h;

      // Hide non-selected labels if very close to the focused planet label
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = body.data.id === this.selectedBodyId ? '1' : '0.88';
      el.style.pointerEvents = 'auto';
    }
  }

  private emitTelemetryNow(): void {
    if (!this.selectedBodyId) {
      this.callbacks.onTelemetry(null, this.simDays);
      return;
    }
    const body = this.builtSystem.bodies.find((b) => b.data.id === this.selectedBodyId);
    if (!body) return;
    const a = body.data.distanceAU;
    const e = body.data.eccentricity;
    this.callbacks.onTelemetry(
      {
        bodyId: body.data.id,
        trueAnomalyDeg: body.trueAnomalyDeg,
        currentAU: a * body.radiusRatio,
        velocityKms: body.instantVelocityKms,
        perihelionAU: a * (1 - e),
        aphelionAU: a * (1 + e),
        simDays: this.simDays,
      },
      this.simDays,
    );
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTimeMs) / 1000));
    this.lastTimeMs = now;
    this.lastDt = dt;
    this.elapsedSec += dt;

    const system = STAR_SYSTEMS[this.activeSystemId];
    const dir = this.isReversed ? -1 : 1;
    const deltaDays = this.isPlaying ? dt * system.baseDaysPerSecond * this.timeScale * dir : 0;
    this.simDays += deltaDays;

    this.advanceOrbits(deltaDays);
    this.updateCameraTracking(dt);
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.updateProjectedLabels();

    if (now - this.lastTelemetryMs > 110) {
      this.lastTelemetryMs = now;
      this.emitTelemetryNow();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private disposeBuiltSystem(built: BuiltSystem): void {
    built.disposables.geometries.forEach((g) => g.dispose());
    built.disposables.materials.forEach((m) => m.dispose());
    built.disposables.textures.forEach((t) => t.dispose());
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    this.controls.removeEventListener('start', this.onUserControlStart);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    if (this.builtSystem) {
      this.disposeBuiltSystem(this.builtSystem);
    }
    this.milkyWay.geometry.dispose();
    this.milkyWay.material.dispose();
    this.starfield.geometry.dispose();
    this.starfield.material.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.envRT.dispose();
    this.controls.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
