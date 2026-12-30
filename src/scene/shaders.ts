import * as THREE from 'three';

/**
 * Animated boiling convection/granulation shader for host stars (Sol, TRAPPIST-1, Kepler-186)
 */
export function createStarSurfaceMaterial(
  coreHex: string,
  midHex: string,
  edgeHex: string,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(coreHex) },
      uMidColor: { value: new THREE.Color(midHex) },
      uEdgeColor: { value: new THREE.Color(edgeHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vObjPos;
      varying vec3 vViewDir;

      void main() {
        vObjPos = normalize(position);
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uMidColor;
      uniform vec3 uEdgeColor;

      varying vec3 vNormal;
      varying vec3 vObjPos;
      varying vec3 vViewDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.08 + vec3(1.7, -2.3, 0.9);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 p = vObjPos * 3.8 + vec3(uTime * 0.09, -uTime * 0.06, uTime * 0.04);
        float warp = fbm(p);
        float plasma = fbm(p * 1.65 + warp * 1.35 - vec3(uTime * 0.11));
        float fine = noise(vObjPos * 14.0 + uTime * 0.28);

        float heat = clamp(plasma * 0.78 + fine * 0.22, 0.0, 1.0);
        // Solar active regions & cooler sunspot umbrae
        float spot = smoothstep(0.28, 0.52, heat);
        vec3 col = mix(uEdgeColor, uMidColor, spot);
        col = mix(col, uCoreColor, smoothstep(0.55, 0.92, heat));

        // Limb darkening / subtle incandescent rim flare
        float ndotv = max(0.0, dot(normalize(vNormal), normalize(vViewDir)));
        float limb = pow(ndotv, 0.42);
        float rimGlow = pow(1.0 - ndotv, 3.2);
        col = col * (0.72 + 0.58 * limb) + uMidColor * rimGlow * 0.65;

        gl_FragColor = vec4(col * 1.25, 1.0);
      }
    `,
    toneMapped: true,
  });
}

/**
 * Fresnel atmosphere or star corona additive glow shell
 */
export function createFresnelGlowMaterial(
  colorHex: string,
  power: number,
  intensity: number,
  side: THREE.Side = THREE.BackSide,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uPower: { value: power },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uPower;
      uniform float uIntensity;

      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float rim = pow(clamp(1.0 - facing, 0.0, 1.0), uPower);
        gl_FragColor = vec4(uColor * rim * uIntensity, rim * uIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side,
  });
}

/**
 * Soft radial habitable-zone annulus shader on the ecliptic plane
 */
export function createHabitableZoneMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColorInner: { value: new THREE.Color('#22d3ee') },
      uColorMid: { value: new THREE.Color('#34d399') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorInner;
      uniform vec3 uColorMid;
      varying vec2 vUv;

      void main() {
        // vUv.y isn't radial on RingGeometry; compute radial factor from centered position via uv
        vec2 p = (vUv - 0.5) * 2.0;
        float dist = length(p);
        float edge = sin(clamp((dist - 0.5) * 2.0, 0.0, 1.0) * 3.14159265);
        vec3 col = mix(uColorInner, uColorMid, 0.65);
        gl_FragColor = vec4(col, 0.11 * max(0.0, edge));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

/**
 * Proper radially-parameterized habitable zone material using local vertex radius
 */
export function createRadialHabitableZoneMaterial(
  innerRadius: number,
  outerRadius: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uInner: { value: innerRadius },
      uOuter: { value: outerRadius },
      uColor: { value: new THREE.Color('#34d399') },
    },
    vertexShader: /* glsl */ `
      varying float vRadius;
      void main() {
        vRadius = length(position.xy);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uInner;
      uniform float uOuter;
      uniform vec3 uColor;
      varying float vRadius;

      void main() {
        float t = clamp((vRadius - uInner) / max(0.0001, uOuter - uInner), 0.0, 1.0);
        float fade = smoothstep(0.0, 0.16, t) * smoothstep(1.0, 0.84, t);
        float edgeLine = smoothstep(0.025, 0.0, t) + smoothstep(0.975, 1.0, t);
        float alpha = fade * 0.12 + edgeLine * 0.28;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

/**
 * Sun-aware night-side city lights overlay for Earth (glows warmly only on the night hemisphere)
 */
export function createEarthNightLightsMaterial(
  nightMap: THREE.Texture,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uNightMap: { value: nightMap },
      uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNightMap;
      uniform vec3 uSunPosition;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 toSun = normalize(uSunPosition - vWorldPos);
        float ndl = dot(normalize(vWorldNormal), toSun);
        // Smooth illumination across dusk terminator into deep night
        float nightMask = smoothstep(0.14, -0.24, ndl);
        vec3 lights = texture2D(uNightMap, vUv).rgb;
        float strength = max(lights.r, max(lights.g, lights.b));
        if (strength * nightMask < 0.015) discard;
        gl_FragColor = vec4(lights * 1.45 * nightMask, nightMask * strength);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

/**
 * Sun-aware Rayleigh blue sky & warm twilight terminator scattering shell for Earth
 */
export function createEarthAtmosphereMaterial(
  side: THREE.Side = THREE.BackSide,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
      uDayColor: { value: new THREE.Color('#4ca6ff') },
      uTwilightColor: { value: new THREE.Color('#e8925a') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunPosition;
      uniform vec3 uDayColor;
      uniform vec3 uTwilightColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunPosition - vWorldPos);

        float ndl = dot(N, L);
        float sunLit = smoothstep(-0.32, 0.35, ndl);
        // Thin warm amber band right along the day-night terminator
        float twilight = exp(-pow((ndl + 0.03) * 4.6, 2.0));

        float rim = pow(clamp(1.0 - abs(dot(N, V)), 0.0, 1.0), 3.1);
        vec3 scatter = mix(uDayColor, uTwilightColor, twilight * 0.62);
        float alpha = rim * (0.14 + 0.92 * sunLit + twilight * 0.25);

        gl_FragColor = vec4(scatter * alpha * 1.15, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side,
  });
}

/**
 * Subtle photographic Milky Way sky dome with realistic galactic plane glow & dark dust rifts
 */
export function createMilkyWayDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.07 + vec3(2.1, -1.3, 0.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        // Tilt galactic plane 28 degrees
        float c = cos(0.49);
        float s = sin(0.49);
        vec3 d = vec3(vDir.x, vDir.y * c - vDir.z * s, vDir.y * s + vDir.z * c);

        float band = exp(-pow(d.y * 3.8, 2.0));
        float clouds = fbm(d * 3.5);
        float dustRift = smoothstep(0.36, 0.62, fbm(d * 7.2 + vec3(4.2, 1.1, -2.8)));
        float core = exp(-pow(length(d - normalize(vec3(0.55, 0.0, -0.83))) * 1.9, 2.0));

        vec3 spaceBase = vec3(0.012, 0.02, 0.036);
        vec3 coolHaze = vec3(0.055, 0.088, 0.148);
        vec3 warmCore = vec3(0.18, 0.13, 0.095);

        float glow = band * (0.28 + 0.72 * clouds) * (1.0 - 0.52 * dustRift);
        vec3 col = spaceBase + coolHaze * glow * 0.72 + warmCore * core * band * 0.58;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}
