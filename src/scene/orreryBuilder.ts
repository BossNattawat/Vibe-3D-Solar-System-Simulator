import * as THREE from 'three';
import type { AsteroidBeltData, CelestialBodyData, MoonData, StarSystemData } from '../data/systems';
import {
  createCloudTexture,
  createCompassDialTexture,
  createPlanetTextures,
  createPlanetaryRingTexture,
  createRadialGlowTexture,
} from './textures';
import { createRealisticEarthTextures } from './earthTextures';
import {
  createEarthAtmosphereMaterial,
  createEarthNightLightsMaterial,
  createFresnelGlowMaterial,
  createMilkyWayDomeMaterial,
  createRadialHabitableZoneMaterial,
  createStarSurfaceMaterial,
} from './shaders';

export interface MoonRuntime {
  data: MoonData;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  angle: number;
}

export interface BodyRuntime {
  data: CelestialBodyData;
  /** Group positioned along its heliocentric/barycentric orbit */
  orbitGroup: THREE.Group;
  /** Group tilted by axial obliquity */
  tiltGroup: THREE.Group;
  /** Primary spinning surface mesh */
  surfaceMesh: THREE.Mesh;
  /** Optional cloud shell */
  cloudMesh?: THREE.Mesh;
  /** Star shader material (if star) */
  starMaterial?: THREE.ShaderMaterial;
  /** Earth night-side city lights shader (rotates with surface) */
  nightLightsMaterial?: THREE.ShaderMaterial;
  /** Earth sun-aware Rayleigh atmosphere shaders */
  atmosphereMaterials?: THREE.ShaderMaterial[];
  /** Star brass gimbals / planet brass tilt arc */
  orreryParts: THREE.Object3D[];
  /** Orbit ellipse line (planets only) */
  orbitLine?: THREE.LineLoop;
  orbitMaterial?: THREE.LineBasicMaterial;
  /** Invisible raycast hitbox sphere on layer 1 */
  hitMesh: THREE.Mesh;
  /** Crisp hover/selection ring */
  reticleRing: THREE.Mesh;
  /** Attached moons */
  moons: MoonRuntime[];
  /** Current mean anomaly (radians) */
  meanAnomaly: number;
  /** Latest true anomaly (degrees, 0-360) */
  trueAnomalyDeg: number;
  /** Latest vis-viva radius ratio r/a */
  radiusRatio: number;
  /** Latest instantaneous speed in km/s */
  instantVelocityKms: number;
}

export interface BuiltSystem {
  root: THREE.Group;
  orreryFrameGroup: THREE.Group;
  habitableZoneGroup: THREE.Group;
  orbitsGroup: THREE.Group;
  starLight: THREE.PointLight;
  bodies: BodyRuntime[];
  asteroidBelt?: {
    mesh: THREE.InstancedMesh;
    rotationRate: number;
  };
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

/**
 * Helper to create a RingGeometry with radial UVs (u=0 inner edge, u=1 outer edge)
 */
function createRadialRingGeometry(
  innerRadius: number,
  outerRadius: number,
  segments = 96,
): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerRadius, outerRadius, segments, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const v3 = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v3.fromBufferAttribute(pos, i);
    const len = v3.length();
    const u = (len - innerRadius) / Math.max(0.0001, outerRadius - innerRadius);
    uv.setXY(i, Math.max(0, Math.min(1, u)), 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Compute Keplerian orbital point in scene space from eccentric anomaly E */
export function computeOrbitPoint(
  body: CelestialBodyData,
  eccentricAnomaly: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const a = body.orbitRadius;
  const e = body.eccentricity;
  const b = a * Math.sqrt(Math.max(0, 1 - e * e));

  // Position in orbital plane (focus at origin)
  const xOrb = a * (Math.cos(eccentricAnomaly) - e);
  const zOrb = b * Math.sin(eccentricAnomaly);

  const omega = THREE.MathUtils.degToRad(body.argPeriapsisDeg);
  const Omega = THREE.MathUtils.degToRad(body.ascendingNodeDeg);
  const inc = THREE.MathUtils.degToRad(body.inclinationDeg);

  // Rotate by argument of periapsis (around Y)
  const cosW = Math.cos(omega);
  const sinW = Math.sin(omega);
  const x1 = xOrb * cosW - zOrb * sinW;
  const z1 = xOrb * sinW + zOrb * cosW;

  // Tilt by inclination (around X)
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);
  const y2 = z1 * sinI;
  const z2 = z1 * cosI;

  // Rotate by longitude of ascending node (around Y)
  const cosO = Math.cos(Omega);
  const sinO = Math.sin(Omega);
  out.set(x1 * cosO - z2 * sinO, y2, x1 * sinO + z2 * cosO);
  return out;
}

/** Solve Kepler's equation M = E - e sin E via Newton-Raphson */
export function solveKepler(meanAnomaly: number, e: number): number {
  let M = meanAnomaly % (Math.PI * 2);
  if (M < 0) M += Math.PI * 2;
  let E = e > 0.8 ? Math.PI : M;
  for (let i = 0; i < 6; i++) {
    const f = E - e * Math.sin(E) - M;
    const fPrime = 1 - e * Math.cos(E);
    E -= f / Math.max(1e-6, fPrime);
  }
  return E;
}

/** Create procedural deep-space spectral starfield + subtle Milky Way band */
export function buildStarfield(): {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  material: THREE.PointsMaterial;
} {
  const count = 3000;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tmpColor = new THREE.Color();

  // Spectral palette: O/B blue-white, A white, F/G cream-yellow, K/M pale amber
  const spectral = ['#bfd9ff', '#ddeaff', '#fffaf0', '#ffe4c4', '#ffd0a1'];

  for (let i = 0; i < count; i++) {
    // Cluster 38% of stars along a tilted galactic band
    const isBand = i < count * 0.38;
    const r = 240 + Math.random() * 220;
    const theta = Math.random() * Math.PI * 2;
    let phi: number;
    if (isBand) {
      const spread = (Math.random() - 0.5) * (Math.random() - 0.5) * 0.72;
      phi = Math.PI * 0.5 + spread;
    } else {
      phi = Math.acos(2 * Math.random() - 1);
    }

    let x = r * Math.sin(phi) * Math.cos(theta);
    let y = r * Math.cos(phi);
    let z = r * Math.sin(phi) * Math.sin(theta);

    if (isBand) {
      // Tilt galactic plane by 28 degrees
      const tilt = 0.49;
      const ny = y * Math.cos(tilt) - z * Math.sin(tilt);
      const nz = y * Math.sin(tilt) + z * Math.cos(tilt);
      y = ny;
      z = nz;
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const hex = spectral[Math.floor(Math.pow(Math.random(), 1.3) * spectral.length)];
    tmpColor.set(hex);
    const brightness = 0.42 + Math.random() * 0.58;
    colors[i * 3] = tmpColor.r * brightness;
    colors[i * 3 + 1] = tmpColor.g * brightness;
    colors[i * 3 + 2] = tmpColor.b * brightness;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 1.35,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, geometry, material };
}

/** Create photographic Milky Way deep-space sky dome */
export function buildMilkyWayDome(): {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
} {
  const geometry = new THREE.SphereGeometry(520, 40, 28);
  const material = createMilkyWayDomeMaterial();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { mesh, geometry, material };
}

/** Build the museum-grade composite brushed-brass armillary orrery frame */
function buildOrreryFrame(
  system: StarSystemData,
  anisotropy: number,
  disposables: BuiltSystem['disposables'],
): THREE.Group {
  const group = new THREE.Group();
  const R = system.orreryRadius;

  // Varied PBR roughness/metalness across adjacent brass & dark bronze parts
  const brushedBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a04e,
    metalness: 0.92,
    roughness: 0.24,
  });
  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x3b352e,
    metalness: 0.62,
    roughness: 0.58,
  });
  const dialTex = createCompassDialTexture(anisotropy);
  const dialMat = new THREE.MeshStandardMaterial({
    map: dialTex,
    transparent: true,
    metalness: 0.55,
    roughness: 0.42,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const scaleLineMat = new THREE.LineBasicMaterial({
    color: 0xc9a04e,
    transparent: true,
    opacity: 0.14,
  });

  disposables.materials.push(brushedBrassMat, darkBronzeMat, dialMat, scaleLineMat);
  disposables.textures.push(dialTex);

  // 1. Outer brushed-brass horizon torus ring
  const outerTorusGeo = new THREE.TorusGeometry(R, 0.28, 18, 144);
  outerTorusGeo.rotateX(Math.PI / 2);
  const outerTorus = new THREE.Mesh(outerTorusGeo, brushedBrassMat);
  outerTorus.position.y = -0.05;
  group.add(outerTorus);
  disposables.geometries.push(outerTorusGeo);

  // 2. Etched degree compass dial plane
  const dialGeo = new THREE.PlaneGeometry(R * 2.1, R * 2.1);
  dialGeo.rotateX(-Math.PI / 2);
  const dialMesh = new THREE.Mesh(dialGeo, dialMat);
  dialMesh.position.y = -0.02;
  group.add(dialMesh);
  disposables.geometries.push(dialGeo);

  // 3. Dark anodized bronze structural under-ring (contrasts with brass)
  const innerProfile = [
    new THREE.Vector2(R * 0.895, -0.55),
    new THREE.Vector2(R * 0.96, -0.55),
    new THREE.Vector2(R * 0.985, -0.18),
    new THREE.Vector2(R * 0.905, -0.18),
    new THREE.Vector2(R * 0.895, -0.55),
  ];
  const underRingGeo = new THREE.LatheGeometry(innerProfile, 96);
  const underRing = new THREE.Mesh(underRingGeo, darkBronzeMat);
  group.add(underRing);
  disposables.geometries.push(underRingGeo);

  // 4. Inner hairline brass bezel collar
  const bezelGeo = new THREE.TorusGeometry(R * 0.89, 0.11, 12, 128);
  bezelGeo.rotateX(Math.PI / 2);
  const bezel = new THREE.Mesh(bezelGeo, brushedBrassMat);
  bezel.position.y = -0.04;
  group.add(bezel);
  disposables.geometries.push(bezelGeo);

  // 5. Four cardinal compass finials (0°, 90°, 180°, 270°)
  const finialGeo = new THREE.ConeGeometry(0.45, 1.55, 6);
  const collarGeo = new THREE.CylinderGeometry(0.55, 0.62, 0.36, 12);
  disposables.geometries.push(finialGeo, collarGeo);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const fx = Math.cos(angle) * R;
    const fz = Math.sin(angle) * R;
    const collar = new THREE.Mesh(collarGeo, darkBronzeMat);
    collar.position.set(fx, -0.05, fz);
    group.add(collar);

    const finial = new THREE.Mesh(finialGeo, brushedBrassMat);
    finial.rotation.z = -Math.PI / 2;
    finial.rotation.y = -angle;
    finial.position.set(Math.cos(angle) * (R + 1.05), -0.05, Math.sin(angle) * (R + 1.05));
    group.add(finial);
  }

  // 6. Sculptural curved meridian support arches beneath the ecliptic plane
  const archRadius = R * 0.94;
  const depth = Math.min(18, R * 0.34);
  for (let i = 0; i < 2; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-archRadius, -0.35, 0),
      new THREE.Vector3(-archRadius * 0.62, -depth * 0.72, 0),
      new THREE.Vector3(0, -depth, 0),
      new THREE.Vector3(archRadius * 0.62, -depth * 0.72, 0),
      new THREE.Vector3(archRadius, -0.35, 0),
    ]);
    const archGeo = new THREE.TubeGeometry(curve, 56, 0.24, 10, false);
    const arch = new THREE.Mesh(archGeo, i === 0 ? brushedBrassMat : darkBronzeMat);
    arch.rotation.y = (i * Math.PI) / 2;
    group.add(arch);
    disposables.geometries.push(archGeo);
  }

  // 7. Central base hub at the bottom of the meridian cradle
  const hubGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, -depth - 2.2),
      new THREE.Vector2(2.6, -depth - 2.2),
      new THREE.Vector2(3.1, -depth - 1.5),
      new THREE.Vector2(1.4, -depth + 0.3),
      new THREE.Vector2(1.0, -depth + 1.2),
      new THREE.Vector2(0.01, -depth + 1.2),
    ],
    32,
  );
  const hub = new THREE.Mesh(hubGeo, darkBronzeMat);
  group.add(hub);
  disposables.geometries.push(hubGeo);

  // Lower ecliptic base plate below the lowest inclined & tilted planetary ring (Saturn ~ -3.6)
  const frameDrop = 4.6;
  group.position.y = -frameDrop;

  // Brass stem connecting central hub straight up toward the star pedestal
  const stemHeight = depth + frameDrop - 5.2;
  const stemGeo = new THREE.CylinderGeometry(0.18, 0.32, stemHeight, 14);
  const stem = new THREE.Mesh(stemGeo, brushedBrassMat);
  stem.position.y = -depth + stemHeight * 0.5 + 0.9;
  group.add(stem);
  disposables.geometries.push(stemGeo);

  // 8. Concentric reference circles on the ecliptic plane
  system.scaleRings.forEach((sr) => {
    const pts: THREE.Vector3[] = [];
    const segs = 128;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * sr.radius, -0.06, Math.sin(a) * sr.radius));
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(lineGeo, scaleLineMat));
    disposables.geometries.push(lineGeo);
  });

  // 9. Subtle radial cardinal spokes below plane
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const pts = [
      new THREE.Vector3(Math.cos(a) * 6.5, -0.08, Math.sin(a) * 6.5),
      new THREE.Vector3(Math.cos(a) * R * 0.89, -0.08, Math.sin(a) * R * 0.89),
    ];
    const spokeGeo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(spokeGeo, scaleLineMat));
    disposables.geometries.push(spokeGeo);
  }

  return group;
}

/** Build instanced asteroid belt with organic faceted rocks and tint variation */
function buildAsteroidBelt(
  belt: AsteroidBeltData,
  disposables: BuiltSystem['disposables'],
): { mesh: THREE.InstancedMesh; rotationRate: number } {
  const geo = new THREE.DodecahedronGeometry(0.14, 0);
  // Subtle organic squash so asteroids aren't uniform polyhedra
  geo.scale(1.25, 0.82, 0.96);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.08,
    flatShading: true,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, belt.count);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = [0x6e6860, 0x8a8175, 0x5c5750, 0x9c8b78];

  for (let i = 0; i < belt.count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const t = Math.random();
    const radius = THREE.MathUtils.lerp(belt.innerRadius, belt.outerRadius, t);
    const y = (Math.random() - 0.5) * belt.thickness * (1 - Math.abs(t - 0.5) * 1.4);

    dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    const s = 0.45 + Math.pow(Math.random(), 2.2) * 1.45;
    dummy.scale.set(s * (0.85 + Math.random() * 0.3), s * (0.85 + Math.random() * 0.3), s * (0.85 + Math.random() * 0.3));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    color.setHex(palette[i % palette.length]);
    color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
    mesh.setColorAt(i, color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();

  disposables.geometries.push(geo);
  disposables.materials.push(mat);
  return { mesh, rotationRate: belt.rotationRate };
}

/** Build a complete celestial system (Sol, TRAPPIST-1, or Kepler-186) */
export function buildStarSystem(
  system: StarSystemData,
  anisotropy: number,
  isSoftwareGl: boolean,
): BuiltSystem {
  const root = new THREE.Group();
  const orreryFrameGroup = new THREE.Group();
  const habitableZoneGroup = new THREE.Group();
  const orbitsGroup = new THREE.Group();
  const disposables: BuiltSystem['disposables'] = {
    geometries: [],
    materials: [],
    textures: [],
  };

  // Brass armillary orrery frame
  orreryFrameGroup.add(buildOrreryFrame(system, anisotropy, disposables));
  root.add(orreryFrameGroup);

  // Habitable zone translucent annulus band
  const hzGeo = new THREE.RingGeometry(
    system.habitableZone.innerRadius,
    system.habitableZone.outerRadius,
    128,
    1,
  );
  const hzMat = createRadialHabitableZoneMaterial(
    system.habitableZone.innerRadius,
    system.habitableZone.outerRadius,
  );
  const hzMesh = new THREE.Mesh(hzGeo, hzMat);
  hzMesh.rotation.x = -Math.PI / 2;
  hzMesh.position.y = -0.04;
  habitableZoneGroup.add(hzMesh);
  root.add(habitableZoneGroup);
  disposables.geometries.push(hzGeo);
  disposables.materials.push(hzMat);

  root.add(orbitsGroup);

  // Central Star Light (warm key point light radiating outward to all planets)
  const starDef = system.bodies.find((b) => b.isStar)!;
  const sc = starDef.starColors!;
  const starLight = new THREE.PointLight(sc.lightColor, sc.lightIntensity, 220, 1.45);
  starLight.position.set(0, 0, 0);
  root.add(starLight);

  // Shared materials for brass planet gimbals & reticles
  const gimbalBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a84f,
    metalness: 0.94,
    roughness: 0.22,
  });
  const reticleMat = new THREE.MeshBasicMaterial({
    color: 0xe5a93c,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const sharedHitGeo = new THREE.SphereGeometry(1, 14, 12);
  disposables.materials.push(gimbalBrassMat, reticleMat, hitMat);
  disposables.geometries.push(sharedHitGeo);

  // Shared soft glow plane texture for under the star
  const glowSpriteTex = createRadialGlowTexture(sc.core, `${sc.corona}66`);
  disposables.textures.push(glowSpriteTex);

  const bodies: BodyRuntime[] = [];

  for (const data of system.bodies) {
    const orbitGroup = new THREE.Group();
    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = THREE.MathUtils.degToRad(data.axialTiltDeg);
    orbitGroup.add(tiltGroup);
    root.add(orbitGroup);

    const orreryParts: THREE.Object3D[] = [];
    const moons: MoonRuntime[] = [];
    let surfaceMesh: THREE.Mesh;
    let cloudMesh: THREE.Mesh | undefined;
    let starMaterial: THREE.ShaderMaterial | undefined;
    let nightLightsMaterial: THREE.ShaderMaterial | undefined;
    let atmosphereMaterials: THREE.ShaderMaterial[] | undefined;
    let orbitLine: THREE.LineLoop | undefined;
    let orbitMaterial: THREE.LineBasicMaterial | undefined;

    if (data.isStar && data.starColors) {
      // 1. Boiling convection photosphere shader
      const starGeo = new THREE.SphereGeometry(data.visualRadius, 48, 36);
      starMaterial = createStarSurfaceMaterial(
        data.starColors.core,
        data.starColors.mid,
        data.starColors.edge,
      );
      surfaceMesh = new THREE.Mesh(starGeo, starMaterial);
      tiltGroup.add(surfaceMesh);
      disposables.geometries.push(starGeo);
      disposables.materials.push(starMaterial);

      // 2. Inner chromosphere Fresnel glow
      const chromoGeo = new THREE.SphereGeometry(data.visualRadius * 1.13, 36, 28);
      const chromoMat = createFresnelGlowMaterial(data.starColors.mid, 2.2, 1.15, THREE.FrontSide);
      const chromo = new THREE.Mesh(chromoGeo, chromoMat);
      orbitGroup.add(chromo);
      disposables.geometries.push(chromoGeo);
      disposables.materials.push(chromoMat);

      // 3. Outer volumetric corona halo
      const coronaGeo = new THREE.SphereGeometry(data.visualRadius * 1.52, 36, 28);
      const coronaMat = createFresnelGlowMaterial(data.starColors.corona, 3.6, 0.9, THREE.BackSide);
      const corona = new THREE.Mesh(coronaGeo, coronaMat);
      orbitGroup.add(corona);
      disposables.geometries.push(coronaGeo);
      disposables.materials.push(coronaMat);

      // 4. Soft radiant glow plane on ecliptic beneath star
      const planeGeo = new THREE.PlaneGeometry(data.visualRadius * 7.5, data.visualRadius * 7.5);
      planeGeo.rotateX(-Math.PI / 2);
      const planeMat = new THREE.MeshBasicMaterial({
        map: glowSpriteTex,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowPlane = new THREE.Mesh(planeGeo, planeMat);
      glowPlane.position.y = -0.15;
      orbitGroup.add(glowPlane);
      disposables.geometries.push(planeGeo);
      disposables.materials.push(planeMat);

      // 5 & 6. Twin brushed-brass equatorial & meridian gimbal rings (Orrery motif)
      const g1Geo = new THREE.TorusGeometry(data.visualRadius * 1.38, 0.085, 12, 96);
      g1Geo.rotateX(Math.PI / 2);
      const g1 = new THREE.Mesh(g1Geo, gimbalBrassMat);
      orbitGroup.add(g1);
      orreryParts.push(g1);

      const g2Geo = new THREE.TorusGeometry(data.visualRadius * 1.48, 0.075, 12, 96);
      const g2 = new THREE.Mesh(g2Geo, gimbalBrassMat);
      g2.rotation.y = Math.PI / 5;
      orbitGroup.add(g2);
      orreryParts.push(g2);

      // 7. North / South polar axis finials
      const pinGeo = new THREE.CylinderGeometry(0.055, 0.085, data.visualRadius * 0.55, 10);
      const northPin = new THREE.Mesh(pinGeo, gimbalBrassMat);
      northPin.position.y = data.visualRadius * 1.56;
      const southPin = new THREE.Mesh(pinGeo, gimbalBrassMat);
      southPin.position.y = -data.visualRadius * 1.56;
      orbitGroup.add(northPin, southPin);
      orreryParts.push(northPin, southPin);

      disposables.geometries.push(g1Geo, g2Geo, pinGeo);
    } else if (data.id === 'earth') {
      // High-fidelity NASA-inspired realistic Earth assembly
      const earthTex = createRealisticEarthTextures(anisotropy, !isSoftwareGl);
      disposables.textures.push(
        earthTex.map,
        earthTex.normalMap,
        earthTex.bumpMap,
        earthTex.roughnessMap,
        earthTex.nightMap,
        earthTex.cloudMap,
      );

      // 1. High-segment planetary globe with normal-mapped mountains & glossy ocean sun-glint
      const sphereGeo = new THREE.SphereGeometry(data.visualRadius, 96, 72);
      const earthMat = new THREE.MeshPhysicalMaterial({
        map: earthTex.map,
        normalMap: earthTex.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        bumpMap: earthTex.bumpMap,
        bumpScale: 0.032,
        roughnessMap: earthTex.roughnessMap,
        roughness: 1.0,
        metalness: 0.06,
        clearcoat: 0.16,
        clearcoatRoughness: 0.42,
        envMapIntensity: 0.85,
      });
      surfaceMesh = new THREE.Mesh(sphereGeo, earthMat);
      surfaceMesh.castShadow = !isSoftwareGl;
      surfaceMesh.receiveShadow = !isSoftwareGl;
      tiltGroup.add(surfaceMesh);
      disposables.geometries.push(sphereGeo);
      disposables.materials.push(earthMat);

      // 2. Sun-aware night-side city lights (attached to surfaceMesh so lights lock to continents!)
      const nightGeo = new THREE.SphereGeometry(data.visualRadius * 1.003, 72, 54);
      nightLightsMaterial = createEarthNightLightsMaterial(earthTex.nightMap);
      const nightMesh = new THREE.Mesh(nightGeo, nightLightsMaterial);
      surfaceMesh.add(nightMesh);
      disposables.geometries.push(nightGeo);
      disposables.materials.push(nightLightsMaterial);

      // 3. Swirling weather cloud deck slightly elevated above terrain
      const cloudGeo = new THREE.SphereGeometry(data.visualRadius * 1.018, 72, 54);
      const cloudMat = new THREE.MeshStandardMaterial({
        map: earthTex.cloudMap,
        transparent: true,
        opacity: 0.58,
        roughness: 0.94,
        metalness: 0,
        depthWrite: false,
      });
      cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
      tiltGroup.add(cloudMesh);
      disposables.geometries.push(cloudGeo);
      disposables.materials.push(cloudMat);

      // 4. Dual-shell sun-aware Rayleigh blue sky & amber twilight terminator glow
      const outerAtmoGeo = new THREE.SphereGeometry(data.visualRadius * 1.068, 64, 48);
      const outerAtmoMat = createEarthAtmosphereMaterial(THREE.BackSide);
      const outerAtmo = new THREE.Mesh(outerAtmoGeo, outerAtmoMat);
      tiltGroup.add(outerAtmo);

      const innerAtmoGeo = new THREE.SphereGeometry(data.visualRadius * 1.028, 64, 48);
      const innerAtmoMat = createEarthAtmosphereMaterial(THREE.FrontSide);
      const innerAtmo = new THREE.Mesh(innerAtmoGeo, innerAtmoMat);
      tiltGroup.add(innerAtmo);

      atmosphereMaterials = [outerAtmoMat, innerAtmoMat];
      disposables.geometries.push(outerAtmoGeo, innerAtmoGeo);
      disposables.materials.push(outerAtmoMat, innerAtmoMat);

      // 5. Refined brass axial tilt meridian arc & polar finial pins outside atmosphere halo
      const meridianGeo = new THREE.TorusGeometry(data.visualRadius * 1.24, 0.018, 8, 56, Math.PI * 1.12);
      const meridian = new THREE.Mesh(meridianGeo, gimbalBrassMat);
      meridian.rotation.z = -Math.PI * 0.06 - Math.PI * 0.5;
      tiltGroup.add(meridian);
      orreryParts.push(meridian);

      const pinLen = Math.max(0.24, data.visualRadius * 0.24);
      const axisPinGeo = new THREE.CylinderGeometry(0.014, 0.02, pinLen, 8);
      const nPin = new THREE.Mesh(axisPinGeo, gimbalBrassMat);
      nPin.position.y = data.visualRadius * 1.06 + pinLen * 0.55;
      const sPin = new THREE.Mesh(axisPinGeo, gimbalBrassMat);
      sPin.position.y = -(data.visualRadius * 1.06 + pinLen * 0.55);
      tiltGroup.add(nPin, sPin);
      orreryParts.push(nPin, sPin);
      disposables.geometries.push(meridianGeo, axisPinGeo);

      // 6. Local natural moon (Luna) & inclined orbit ring
      if (data.moons?.length) {
        const moonTrackMat = new THREE.LineBasicMaterial({
          color: 0x94a3b8,
          transparent: true,
          opacity: 0.22,
        });
        disposables.materials.push(moonTrackMat);

        for (const mData of data.moons) {
          const moonPivot = new THREE.Group();
          moonPivot.rotation.z = THREE.MathUtils.degToRad(mData.inclinationDeg);
          orbitGroup.add(moonPivot);

          const mPts: THREE.Vector3[] = [];
          for (let k = 0; k <= 64; k++) {
            const ang = (k / 64) * Math.PI * 2;
            mPts.push(new THREE.Vector3(Math.cos(ang) * mData.orbitRadius, 0, Math.sin(ang) * mData.orbitRadius));
          }
          const mTrackGeo = new THREE.BufferGeometry().setFromPoints(mPts);
          moonPivot.add(new THREE.Line(mTrackGeo, moonTrackMat));
          disposables.geometries.push(mTrackGeo);

          const mTexSet = createPlanetTextures(mData.texture, anisotropy, 'compact');
          const mGeo = new THREE.SphereGeometry(mData.visualRadius, 32, 24);
          const mMat = new THREE.MeshStandardMaterial({
            map: mTexSet.map,
            bumpMap: mTexSet.bumpMap,
            bumpScale: 0.038,
            roughness: 0.92,
            metalness: 0.02,
          });
          const mMesh = new THREE.Mesh(mGeo, mMat);
          mMesh.position.set(
            Math.cos(mData.initialAngle) * mData.orbitRadius,
            0,
            Math.sin(mData.initialAngle) * mData.orbitRadius,
          );
          moonPivot.add(mMesh);

          disposables.textures.push(mTexSet.map, mTexSet.bumpMap);
          disposables.geometries.push(mGeo);
          disposables.materials.push(mMat);

          moons.push({
            data: mData,
            pivot: moonPivot,
            mesh: mMesh,
            angle: mData.initialAngle,
          });
        }
      }

      // 7. Exact elliptical Keplerian orbit track line
      const orbitPts: THREE.Vector3[] = [];
      const tmp = new THREE.Vector3();
      const segs = 144;
      for (let i = 0; i < segs; i++) {
        const E = (i / segs) * Math.PI * 2;
        orbitPts.push(computeOrbitPoint(data, E, tmp).clone());
      }
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
      orbitMaterial = new THREE.LineBasicMaterial({
        color: 0x52d6a8,
        transparent: true,
        opacity: 0.42,
      });
      orbitLine = new THREE.LineLoop(orbitGeo, orbitMaterial);
      orbitsGroup.add(orbitLine);
      disposables.geometries.push(orbitGeo);
      disposables.materials.push(orbitMaterial);
    } else {
      // 1. Primary procedural PBR planetary sphere
      const texSet = createPlanetTextures(
        data.texture ?? 'mars',
        anisotropy,
        isSoftwareGl ? 'compact' : 'standard',
      );
      disposables.textures.push(texSet.map, texSet.bumpMap);
      if (texSet.roughnessMap) disposables.textures.push(texSet.roughnessMap);
      if (texSet.emissiveMap) disposables.textures.push(texSet.emissiveMap);

      const sphereGeo = new THREE.SphereGeometry(data.visualRadius, 64, 48);
      const planetMat = new THREE.MeshStandardMaterial({
        map: texSet.map,
        bumpMap: texSet.bumpMap,
        bumpScale: data.texture === 'jupiter' || data.texture === 'saturn' ? 0.01 : 0.048,
        roughnessMap: texSet.roughnessMap,
        roughness: 1.0,
        metalness: data.texture === 'mercury' ? 0.14 : 0.04,
        emissive: texSet.emissiveMap ? new THREE.Color('#ff6a1a') : new THREE.Color('#000000'),
        emissiveMap: texSet.emissiveMap,
        emissiveIntensity: texSet.emissiveMap ? 1.8 : 0,
      });
      surfaceMesh = new THREE.Mesh(sphereGeo, planetMat);
      surfaceMesh.castShadow = !isSoftwareGl;
      surfaceMesh.receiveShadow = !isSoftwareGl;
      tiltGroup.add(surfaceMesh);
      disposables.geometries.push(sphereGeo);
      disposables.materials.push(planetMat);

      // 2. Rotating cloud layer shell (Earth & temperate exoplanets)
      if (data.cloudLayer) {
        const cloudTex = createCloudTexture(anisotropy, data.orbitRadius * 13 + 7);
        const cloudGeo = new THREE.SphereGeometry(data.visualRadius * 1.022, 40, 28);
        const cloudMat = new THREE.MeshStandardMaterial({
          map: cloudTex,
          transparent: true,
          opacity: data.cloudOpacity ?? 0.42,
          roughness: 0.9,
          metalness: 0,
          depthWrite: false,
        });
        cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
        tiltGroup.add(cloudMesh);
        disposables.textures.push(cloudTex);
        disposables.geometries.push(cloudGeo);
        disposables.materials.push(cloudMat);
      }

      // 3. Fresnel atmospheric glow shell
      if (data.atmosphereColor) {
        const atmoGeo = new THREE.SphereGeometry(data.visualRadius * 1.085, 36, 26);
        const atmoMat = createFresnelGlowMaterial(
          data.atmosphereColor,
          3.4,
          data.atmosphereOpacity ?? 0.35,
          THREE.BackSide,
        );
        const atmo = new THREE.Mesh(atmoGeo, atmoMat);
        tiltGroup.add(atmo);
        disposables.geometries.push(atmoGeo);
        disposables.materials.push(atmoMat);
      }

      // 4. Planetary ring system (Saturn, Uranus, Kepler-186d)
      if (data.rings) {
        const ringTex = createPlanetaryRingTexture(data.rings, anisotropy);
        const ringGeo = createRadialRingGeometry(
          data.visualRadius * data.rings.innerScale,
          data.visualRadius * data.rings.outerScale,
          96,
        );
        const ringMat = new THREE.MeshStandardMaterial({
          map: ringTex,
          transparent: true,
          opacity: data.rings.opacity,
          side: THREE.DoubleSide,
          roughness: 0.78,
          metalness: 0.05,
          depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2;
        ringMesh.renderOrder = 2;
        tiltGroup.add(ringMesh);
        disposables.textures.push(ringTex);
        disposables.geometries.push(ringGeo);
        disposables.materials.push(ringMat);
      }

      // 5. Subtle brass axial tilt meridian arc (omitted on ringed planets so nothing ever cuts across or covers rings)
      //    & clean north/south polar axis finial pins
      if (!data.rings) {
        const meridianGeo = new THREE.TorusGeometry(data.visualRadius * 1.18, 0.022, 8, 48, Math.PI * 1.12);
        const meridian = new THREE.Mesh(meridianGeo, gimbalBrassMat);
        meridian.rotation.z = -Math.PI * 0.06 - Math.PI * 0.5;
        tiltGroup.add(meridian);
        orreryParts.push(meridian);
        disposables.geometries.push(meridianGeo);
      }

      const pinLen = Math.max(0.24, data.visualRadius * 0.28);
      const axisPinGeo = new THREE.CylinderGeometry(0.016, 0.024, pinLen, 8);
      const nPin = new THREE.Mesh(axisPinGeo, gimbalBrassMat);
      nPin.position.y = data.visualRadius + pinLen * 0.45;
      const sPin = new THREE.Mesh(axisPinGeo, gimbalBrassMat);
      sPin.position.y = -(data.visualRadius + pinLen * 0.45);
      tiltGroup.add(nPin, sPin);
      orreryParts.push(nPin, sPin);
      disposables.geometries.push(axisPinGeo);

      // 6. Local natural moons & inclined orbit rings
      if (data.moons?.length) {
        const moonTrackMat = new THREE.LineBasicMaterial({
          color: 0x94a3b8,
          transparent: true,
          opacity: 0.22,
        });
        disposables.materials.push(moonTrackMat);

        for (const mData of data.moons) {
          const moonPivot = new THREE.Group();
          moonPivot.rotation.z = THREE.MathUtils.degToRad(mData.inclinationDeg);
          orbitGroup.add(moonPivot);

          const mPts: THREE.Vector3[] = [];
          for (let k = 0; k <= 64; k++) {
            const ang = (k / 64) * Math.PI * 2;
            mPts.push(new THREE.Vector3(Math.cos(ang) * mData.orbitRadius, 0, Math.sin(ang) * mData.orbitRadius));
          }
          const mTrackGeo = new THREE.BufferGeometry().setFromPoints(mPts);
          moonPivot.add(new THREE.Line(mTrackGeo, moonTrackMat));
          disposables.geometries.push(mTrackGeo);

          const mTexSet = createPlanetTextures(mData.texture, anisotropy, 'compact');
          const mGeo = new THREE.SphereGeometry(mData.visualRadius, 24, 18);
          const mMat = new THREE.MeshStandardMaterial({
            map: mTexSet.map,
            bumpMap: mTexSet.bumpMap,
            bumpScale: 0.025,
            roughness: 0.88,
            metalness: 0.04,
          });
          const mMesh = new THREE.Mesh(mGeo, mMat);
          mMesh.position.set(
            Math.cos(mData.initialAngle) * mData.orbitRadius,
            0,
            Math.sin(mData.initialAngle) * mData.orbitRadius,
          );
          moonPivot.add(mMesh);

          disposables.textures.push(mTexSet.map, mTexSet.bumpMap);
          disposables.geometries.push(mGeo);
          disposables.materials.push(mMat);

          moons.push({
            data: mData,
            pivot: moonPivot,
            mesh: mMesh,
            angle: mData.initialAngle,
          });
        }
      }

      // 7. Exact elliptical Keplerian orbit track line
      const orbitPts: THREE.Vector3[] = [];
      const tmp = new THREE.Vector3();
      const segs = 144;
      for (let i = 0; i < segs; i++) {
        const E = (i / segs) * Math.PI * 2;
        orbitPts.push(computeOrbitPoint(data, E, tmp).clone());
      }
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
      orbitMaterial = new THREE.LineBasicMaterial({
        color: data.isHabitable ? 0x52d6a8 : 0x7c8ea8,
        transparent: true,
        opacity: data.isHabitable ? 0.42 : 0.24,
      });
      orbitLine = new THREE.LineLoop(orbitGeo, orbitMaterial);
      orbitsGroup.add(orbitLine);
      disposables.geometries.push(orbitGeo);
      disposables.materials.push(orbitMaterial);
    }

    // Generous invisible raycast proxy sphere on layer 1 so clicking moving planets feels effortless
    const hitRadius = data.isStar
      ? data.visualRadius * 1.35
      : Math.max(data.visualRadius * 1.75, 1.55);
    const hitMesh = new THREE.Mesh(sharedHitGeo, hitMat);
    hitMesh.scale.setScalar(hitRadius);
    hitMesh.layers.set(1);
    hitMesh.userData.bodyId = data.id;
    orbitGroup.add(hitMesh);

    // Subtle crisp hover/selection reticle ring (aligned to ring plane on ringed planets)
    const retRadius = data.visualRadius * (data.rings ? data.rings.outerScale + 0.35 : 1.48);
    const retGeo = new THREE.RingGeometry(retRadius, retRadius + 0.085, 64);
    const reticleRing = new THREE.Mesh(retGeo, reticleMat.clone());
    reticleRing.rotation.x = -Math.PI / 2;
    reticleRing.visible = false;
    if (data.rings) {
      tiltGroup.add(reticleRing);
    } else {
      orbitGroup.add(reticleRing);
    }
    disposables.geometries.push(retGeo);
    disposables.materials.push(reticleRing.material as THREE.Material);

    bodies.push({
      data,
      orbitGroup,
      tiltGroup,
      surfaceMesh,
      cloudMesh,
      starMaterial,
      nightLightsMaterial,
      atmosphereMaterials,
      orreryParts,
      orbitLine,
      orbitMaterial,
      hitMesh,
      reticleRing,
      moons,
      meanAnomaly: data.initialAnomaly,
      trueAnomalyDeg: THREE.MathUtils.radToDeg(data.initialAnomaly),
      radiusRatio: 1,
      instantVelocityKms: data.orbitalVelocityKms,
    });
  }

  let asteroidBelt: BuiltSystem['asteroidBelt'];
  if (system.asteroidBelt) {
    asteroidBelt = buildAsteroidBelt(system.asteroidBelt, disposables);
    root.add(asteroidBelt.mesh);
  }

  return {
    root,
    orreryFrameGroup,
    habitableZoneGroup,
    orbitsGroup,
    starLight,
    bodies,
    asteroidBelt,
    disposables,
  };
}
