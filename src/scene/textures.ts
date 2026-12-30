import * as THREE from 'three';
import type { RingData, TextureKind } from '../data/systems';

export interface PlanetTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

// Fast deterministic hash + 3D value noise so spherical textures wrap seamlessly
function hash3(x: number, y: number, z: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(seed, 1274126177);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function noise3(x: number, y: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = lerp(n000, n100, fx);
  const nx10 = lerp(n010, n110, fx);
  const nx01 = lerp(n001, n101, fx);
  const nx11 = lerp(n011, n111, fx);
  const nxy0 = lerp(nx00, nx10, fy);
  const nxy1 = lerp(nx01, nx11, fy);
  return lerp(nxy0, nxy1, fz);
}

function fbm3(x: number, y: number, z: number, seed: number, octaves = 5): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3(x * freq, y * freq, z * freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return value / norm;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

interface PaletteSpec {
  seed: number;
  isGas?: boolean;
  hasOceans?: boolean;
  hasLava?: boolean;
  hasCraters?: boolean;
  colors: [number, number, number][];
}

const PALETTES: Record<TextureKind, PaletteSpec> = {
  mercury: {
    seed: 11,
    hasCraters: true,
    colors: [[82, 78, 74], [122, 117, 110], [164, 158, 149], [194, 188, 178]],
  },
  venus: {
    seed: 23,
    isGas: true,
    colors: [[164, 118, 66], [204, 160, 102], [228, 194, 138], [242, 222, 178]],
  },
  earth: {
    seed: 37,
    hasOceans: true,
    colors: [[14, 42, 98], [26, 86, 158], [58, 128, 78], [136, 122, 82], [238, 244, 248]],
  },
  mars: {
    seed: 49,
    hasCraters: true,
    colors: [[92, 40, 26], [156, 74, 46], [198, 108, 68], [220, 144, 102]],
  },
  jupiter: {
    seed: 61,
    isGas: true,
    colors: [[112, 76, 52], [176, 132, 96], [214, 186, 152], [194, 108, 68], [232, 214, 188]],
  },
  saturn: {
    seed: 73,
    isGas: true,
    colors: [[146, 122, 82], [188, 162, 116], [216, 194, 148], [232, 216, 178]],
  },
  uranus: {
    seed: 89,
    isGas: true,
    colors: [[98, 168, 178], [128, 198, 206], [160, 218, 224], [184, 232, 236]],
  },
  neptune: {
    seed: 101,
    isGas: true,
    colors: [[28, 56, 138], [46, 88, 186], [76, 126, 216], [126, 168, 238]],
  },
  moon: {
    seed: 113,
    hasCraters: true,
    colors: [[88, 86, 84], [136, 133, 128], [182, 179, 174], [212, 209, 204]],
  },
  io: {
    seed: 127,
    colors: [[124, 92, 32], [194, 166, 62], [228, 208, 92], [166, 78, 34]],
  },
  europa: {
    seed: 139,
    colors: [[138, 112, 96], [186, 178, 166], [214, 212, 206], [236, 238, 240]],
  },
  ganymede: {
    seed: 151,
    hasCraters: true,
    colors: [[88, 80, 72], [134, 122, 110], [168, 158, 146], [202, 194, 184]],
  },
  titan: {
    seed: 163,
    isGas: true,
    colors: [[148, 102, 42], [192, 142, 68], [216, 172, 96], [230, 198, 132]],
  },
  lava: {
    seed: 179,
    hasLava: true,
    colors: [[38, 26, 24], [74, 44, 34], [136, 62, 34], [236, 106, 36]],
  },
  desert: {
    seed: 191,
    hasCraters: true,
    colors: [[112, 74, 46], [164, 118, 72], [202, 156, 102], [226, 190, 136]],
  },
  ocean: {
    seed: 211,
    hasOceans: true,
    colors: [[14, 52, 86], [28, 108, 142], [72, 156, 176], [196, 224, 232]],
  },
  temperate: {
    seed: 223,
    hasOceans: true,
    colors: [[16, 48, 92], [32, 98, 146], [56, 124, 96], [132, 136, 104], [226, 236, 240]],
  },
  tundra: {
    seed: 239,
    colors: [[66, 86, 104], [108, 132, 152], [164, 184, 200], [218, 228, 236]],
  },
  ice: {
    seed: 251,
    hasCraters: true,
    colors: [[116, 146, 168], [162, 188, 208], [204, 222, 236], [238, 246, 252]],
  },
};

export function createPlanetTextures(
  kind: TextureKind,
  anisotropy: number,
  resolution: 'standard' | 'compact' = 'standard',
): PlanetTextureSet {
  const width = resolution === 'compact' ? 256 : 512;
  const height = resolution === 'compact' ? 128 : 256;
  const spec = PALETTES[kind];

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const colorCtx = colorCanvas.getContext('2d')!;
  const colorImg = colorCtx.createImageData(width, height);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bumpCtx.createImageData(width, height);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(width, height);

  let emissiveCanvas: HTMLCanvasElement | undefined;
  let emissiveImg: ImageData | undefined;
  let emissiveCtx: CanvasRenderingContext2D | undefined;
  if (spec.hasLava) {
    emissiveCanvas = document.createElement('canvas');
    emissiveCanvas.width = width;
    emissiveCanvas.height = height;
    emissiveCtx = emissiveCanvas.getContext('2d')!;
    emissiveImg = emissiveCtx.createImageData(width, height);
  }

  // Pre-generate deterministic craters for rocky bodies
  const craters: { x: number; y: number; z: number; r: number; depth: number }[] = [];
  if (spec.hasCraters) {
    const count = resolution === 'compact' ? 14 : 28;
    for (let i = 0; i < count; i++) {
      const a = hash3(i, 1, 2, spec.seed) * Math.PI * 2;
      const b = hash3(i, 3, 4, spec.seed) * 2 - 1;
      const sr = Math.sqrt(Math.max(0, 1 - b * b));
      craters.push({
        x: sr * Math.cos(a),
        y: b,
        z: sr * Math.sin(a),
        r: 0.08 + hash3(i, 5, 6, spec.seed) * 0.16,
        depth: 0.25 + hash3(i, 7, 8, spec.seed) * 0.35,
      });
    }
  }

  const cData = colorImg.data;
  const bData = bumpImg.data;
  const rData = roughImg.data;
  const eData = emissiveImg?.data;

  for (let py = 0; py < height; py++) {
    const v = (py + 0.5) / height;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const absLat = Math.abs(cosPhi);

    for (let px = 0; px < width; px++) {
      const u = (px + 0.5) / width;
      const theta = u * Math.PI * 2;
      const sx = sinPhi * Math.cos(theta);
      const sy = cosPhi;
      const sz = sinPhi * Math.sin(theta);

      const idx = (py * width + px) * 4;
      let rgb: [number, number, number] = [128, 128, 128];
      let bump = 0.5;
      let rough = 0.85;
      let emissive = 0;

      if (spec.isGas) {
        const swirl = fbm3(sx * 2.2, sy * 2.8, sz * 2.2, spec.seed, 4);
        const bandFreq = kind === 'jupiter' ? 14 : kind === 'saturn' ? 11 : kind === 'venus' ? 7 : 8;
        const band = 0.5 + 0.5 * Math.sin((sy * bandFreq + swirl * 2.1) * Math.PI * 0.85);
        const detail = fbm3(sx * 4.5 + swirl * 0.6, sy * 10.0, sz * 4.5 - swirl * 0.6, spec.seed + 7, 3);
        const t = Math.max(0, Math.min(1, band * 0.68 + detail * 0.32));

        const maxIdx = spec.colors.length - 1;
        const scaled = t * maxIdx;
        const i0 = Math.floor(scaled);
        const i1 = Math.min(maxIdx, i0 + 1);
        rgb = mixRgb(spec.colors[i0], spec.colors[i1], scaled - i0);

        // Jupiter's iconic Great Red Spot
        if (kind === 'jupiter') {
          const dLat = (sy + 0.36) / 0.14;
          let dLon = u - 0.34;
          if (dLon > 0.5) dLon -= 1;
          if (dLon < -0.5) dLon += 1;
          const dist = Math.sqrt(dLon * dLon * 48 + dLat * dLat);
          if (dist < 1.0) {
            const spotStrength = Math.pow(1 - dist, 1.4);
            const eyeSwirl = 0.5 + 0.5 * Math.sin(dist * 10 + swirl * 4);
            rgb = mixRgb(rgb, [198, 86, 52], spotStrength * (0.72 + eyeSwirl * 0.25));
          }
        }
        // Neptune's Great Dark Spot
        if (kind === 'neptune') {
          const dLat = (sy + 0.28) / 0.13;
          let dLon = u - 0.62;
          if (dLon > 0.5) dLon -= 1;
          if (dLon < -0.5) dLon += 1;
          const dist = Math.sqrt(dLon * dLon * 52 + dLat * dLat);
          if (dist < 1.0) {
            rgb = mixRgb(rgb, [18, 34, 96], Math.pow(1 - dist, 1.6) * 0.72);
          }
        }

        // Polar softening
        if (absLat > 0.78) {
          const polarK = (absLat - 0.78) / 0.22;
          rgb = mixRgb(rgb, spec.colors[0], polarK * 0.32);
        }
        bump = 0.42 + t * 0.16;
        rough = 0.72 + detail * 0.14;
      } else if (spec.hasOceans) {
        const cont = fbm3(sx * 2.1, sy * 2.1, sz * 2.1, spec.seed, 5);
        const ridge = fbm3(sx * 5.2, sy * 5.2, sz * 5.2, spec.seed + 19, 3);
        const seaLevel = kind === 'ocean' ? 0.62 : kind === 'temperate' ? 0.51 : 0.49;

        if (absLat > 0.82 - ridge * 0.1) {
          rgb = spec.colors[spec.colors.length - 1];
          bump = 0.65;
          rough = 0.55;
        } else if (cont < seaLevel) {
          const depth = cont / seaLevel;
          rgb = mixRgb(spec.colors[0], spec.colors[1], Math.pow(depth, 1.4));
          bump = 0.35;
          rough = 0.22; // Glossy ocean reflections!
        } else {
          const landH = (cont - seaLevel) / (1 - seaLevel);
          if (kind === 'ocean') {
            rgb = mixRgb(spec.colors[2], spec.colors[3], landH * 1.2);
          } else {
            const lush = mixRgb(spec.colors[2], spec.colors[3], Math.min(1, landH * 1.6 + absLat * 0.35));
            rgb = landH > 0.68 ? mixRgb(lush, spec.colors[4], (landH - 0.68) / 0.32) : lush;
          }
          bump = 0.5 + landH * 0.45 + ridge * 0.1;
          rough = 0.84 + ridge * 0.1;
        }
      } else if (spec.hasLava) {
        const crust = fbm3(sx * 2.6, sy * 2.6, sz * 2.6, spec.seed, 4);
        const fissureRaw = Math.abs(fbm3(sx * 5.5, sy * 5.5, sz * 5.5, spec.seed + 29, 3) - 0.5);
        const lavaMask = Math.max(0, 1 - fissureRaw * 16) * (0.45 + 0.55 * crust);
        rgb = mixRgb(spec.colors[0], spec.colors[1], crust);
        if (lavaMask > 0.12) {
          const hot = Math.min(1, (lavaMask - 0.12) * 1.9);
          rgb = mixRgb(rgb, mixRgb(spec.colors[2], spec.colors[3], hot), hot);
          emissive = hot;
          rough = 0.35;
        } else {
          rough = 0.9;
        }
        bump = 0.4 + crust * 0.5 - lavaMask * 0.25;
      } else {
        let hVal = fbm3(sx * 2.8, sy * 2.8, sz * 2.8, spec.seed, 5);
        const detail = fbm3(sx * 7.5, sy * 7.5, sz * 7.5, spec.seed + 41, 3);
        hVal = hVal * 0.72 + detail * 0.28;

        // Crater depressions + bright rims
        for (let i = 0; i < craters.length; i++) {
          const c = craters[i];
          const dx = sx - c.x;
          const dy = sy - c.y;
          const dz = sz - c.z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d < c.r) {
            const q = d / c.r;
            if (q < 0.78) {
              hVal -= (1 - q / 0.78) * c.depth * 0.42;
            } else {
              hVal += Math.sin(((q - 0.78) / 0.22) * Math.PI) * c.depth * 0.18;
            }
          }
        }

        hVal = Math.max(0, Math.min(1, hVal));
        const maxIdx = spec.colors.length - 1;
        const scaled = hVal * maxIdx;
        const i0 = Math.floor(scaled);
        const i1 = Math.min(maxIdx, i0 + 1);
        rgb = mixRgb(spec.colors[i0], spec.colors[i1], scaled - i0);

        // Mars polar ice caps & dark canyon band
        if (kind === 'mars') {
          if (absLat > 0.89 - detail * 0.06) {
            rgb = mixRgb(rgb, [235, 232, 228], 0.85);
            rough = 0.6;
          } else {
            const canyon = Math.abs(sy + 0.12 + Math.sin(u * Math.PI * 2) * 0.05);
            if (canyon < 0.04 && u > 0.2 && u < 0.48) {
              rgb = mixRgb(rgb, [74, 34, 24], (1 - canyon / 0.04) * 0.55);
              hVal -= 0.22;
            }
            rough = 0.88 + detail * 0.1;
          }
        } else if (kind === 'ice' || kind === 'europa') {
          const cracks = Math.abs(fbm3(sx * 6.5, sy * 6.5, sz * 6.5, spec.seed + 11, 3) - 0.5);
          if (cracks < 0.025) {
            rgb = mixRgb(rgb, [112, 86, 72], 0.45);
          }
          rough = 0.28 + hVal * 0.35;
        } else {
          rough = 0.86 + (1 - hVal) * 0.12;
        }
        bump = hVal;
      }

      cData[idx] = clampByte(rgb[0]);
      cData[idx + 1] = clampByte(rgb[1]);
      cData[idx + 2] = clampByte(rgb[2]);
      cData[idx + 3] = 255;

      const bVal = clampByte(bump * 255);
      bData[idx] = bVal;
      bData[idx + 1] = bVal;
      bData[idx + 2] = bVal;
      bData[idx + 3] = 255;

      const rVal = clampByte(rough * 255);
      rData[idx] = rVal;
      rData[idx + 1] = rVal;
      rData[idx + 2] = rVal;
      rData[idx + 3] = 255;

      if (eData) {
        const eR = clampByte(emissive * 255);
        const eG = clampByte(Math.pow(emissive, 1.5) * 145);
        const eB = clampByte(Math.pow(emissive, 2.5) * 40);
        eData[idx] = eR;
        eData[idx + 1] = eG;
        eData[idx + 2] = eB;
        eData[idx + 3] = 255;
      }
    }
  }

  colorCtx.putImageData(colorImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  if (emissiveCtx && emissiveImg) {
    emissiveCtx.putImageData(emissiveImg, 0, 0);
  }

  return {
    map: configureTexture(colorCanvas, true, anisotropy),
    bumpMap: configureTexture(bumpCanvas, false, anisotropy),
    roughnessMap: configureTexture(roughCanvas, false, anisotropy),
    emissiveMap: emissiveCanvas ? configureTexture(emissiveCanvas, true, anisotropy) : undefined,
  };
}

export function createCloudTexture(anisotropy: number, seed = 313): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let py = 0; py < height; py++) {
    const v = (py + 0.5) / height;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    for (let px = 0; px < width; px++) {
      const u = (px + 0.5) / width;
      const theta = u * Math.PI * 2;
      const sx = sinPhi * Math.cos(theta);
      const sy = cosPhi;
      const sz = sinPhi * Math.sin(theta);

      const warp = fbm3(sx * 2.1, sy * 2.1, sz * 2.1, seed, 3);
      const n = fbm3(sx * 3.8 + warp * 0.9, sy * 4.5, sz * 3.8 - warp * 0.9, seed + 17, 4);
      const alpha = Math.max(0, Math.min(1, (n - 0.48) * 3.0));
      const idx = (py * width + px) * 4;
      data[idx] = 248;
      data[idx + 1] = 251;
      data[idx + 2] = 255;
      data[idx + 3] = clampByte(alpha * 235);
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(canvas, true, anisotropy);
}

export function createPlanetaryRingTexture(
  ring: RingData,
  anisotropy: number,
): THREE.CanvasTexture {
  const width = 512;
  const height = 32;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const data = img.data;

  const colA = hexToRgb(ring.tintA);
  const colB = hexToRgb(ring.tintB);

  for (let x = 0; x < width; x++) {
    const t = x / (width - 1);
    const bandA = Math.sin(t * 72) * 0.5 + 0.5;
    const bandB = Math.sin(t * 190 + 1.4) * 0.5 + 0.5;
    const wave = Math.sin(t * 28) * 0.5 + 0.5;

    let alpha = 0.85 * Math.sin(Math.min(1, t / 0.08) * Math.PI * 0.5);
    alpha *= Math.sin(Math.min(1, (1 - t) / 0.06) * Math.PI * 0.5);
    alpha *= 0.45 + 0.35 * bandA + 0.2 * bandB;

    // Cassini Division & Encke Gap for Saturn-like richness
    if (ring.opacity > 0.7) {
      if (t > 0.58 && t < 0.65) alpha *= 0.08;
      if (t > 0.83 && t < 0.85) alpha *= 0.14;
      if (t < 0.15) alpha *= 0.32;
    }

    const rgb = mixRgb(colB, colA, bandA * 0.55 + wave * 0.45);
    for (let y = 0; y < height; y++) {
      const idx = (y * width + x) * 4;
      data[idx] = clampByte(rgb[0]);
      data[idx + 1] = clampByte(rgb[1]);
      data[idx + 2] = clampByte(rgb[2]);
      data[idx + 3] = clampByte(Math.max(0, Math.min(1, alpha)) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** High-anisotropy etched brass degree dial ring for the orrery horizon frame */
export function createCompassDialTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Subtle dark bronze etched track background
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.468, 0, Math.PI * 2);
  ctx.arc(cx, cy, size * 0.422, 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(20, 22, 28, 0.92)';
  ctx.fill();

  // Concentric hairline brass rims
  ctx.strokeStyle = 'rgba(218, 178, 98, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.468, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(218, 178, 98, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.422, 0, Math.PI * 2);
  ctx.stroke();

  // Degree tick marks
  for (let deg = 0; deg < 360; deg++) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 10 === 0;
    const isFive = deg % 5 === 0;
    if (!isFive && deg % 2 !== 0) continue;

    const rOuter = size * 0.466;
    const rInner = isMajor
      ? size * 0.436
      : isMid
        ? size * 0.444
        : isFive
          ? size * 0.451
          : size * 0.456;

    ctx.strokeStyle = isMajor
      ? 'rgba(242, 206, 126, 0.95)'
      : isMid
        ? 'rgba(218, 178, 98, 0.72)'
        : 'rgba(186, 152, 88, 0.42)';
    ctx.lineWidth = isMajor ? 2.4 : isMid ? 1.5 : 1.0;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.stroke();

    if (isMajor) {
      ctx.save();
      ctx.translate(cx + Math.cos(rad) * (size * 0.429), cy + Math.sin(rad) * (size * 0.429));
      ctx.rotate(rad + Math.PI / 2);
      ctx.fillStyle = 'rgba(236, 204, 134, 0.9)';
      ctx.font = '600 13px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, -2);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Soft radial glow sprite used under the host star and subtle atmospheric depth */
export function createRadialGlowTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, innerHex);
  grad.addColorStop(0.28, midHex);
  grad.addColorStop(0.68, 'rgba(0,0,0,0.08)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
