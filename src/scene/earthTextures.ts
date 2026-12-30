import * as THREE from 'three';

export interface EarthTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  nightMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
}

// Each polygon is an array of [longitudeDeg (-180..180), latitudeDeg (-90..90)]
type Poly = [number, number][];

const CONTINENTS: Poly[] = [
  // North America
  [
    [-168, 66], [-162, 70], [-140, 70], [-125, 70], [-108, 69], [-94, 68], [-82, 66],
    [-80, 62], [-94, 59], [-90, 52], [-79, 51], [-78, 58], [-68, 60], [-62, 57],
    [-56, 52], [-64, 46], [-70, 42], [-76, 36], [-81, 30], [-80, 25], [-82, 26],
    [-84, 30], [-90, 29], [-97, 26], [-96, 19], [-90, 21], [-87, 21], [-88, 16],
    [-83, 14], [-83, 9], [-78, 8], [-80, 7], [-85, 10], [-92, 15], [-104, 19],
    [-110, 24], [-115, 31], [-112, 27], [-110, 23], [-116, 32], [-122, 37],
    [-124, 42], [-125, 49], [-131, 55], [-140, 60], [-152, 60], [-162, 56],
    [-166, 61], [-168, 66],
  ],
  // Greenland
  [
    [-52, 60], [-42, 60], [-36, 66], [-22, 71], [-18, 77], [-25, 82],
    [-46, 83], [-64, 81], [-72, 76], [-58, 70], [-52, 64], [-52, 60],
  ],
  // Cuba & Hispaniola
  [[-85, 22], [-79, 23], [-74, 20], [-77, 19], [-84, 21], [-85, 22]],
  [[-74, 19], [-68, 19], [-69, 18], [-73, 18], [-74, 19]],
  // Iceland
  [[-24, 64], [-19, 66], [-14, 65], [-16, 64], [-22, 63], [-24, 64]],
  // Baffin / Canadian Arctic islands
  [[-84, 73], [-68, 70], [-64, 65], [-74, 64], [-82, 69], [-84, 73]],
  [[-120, 75], [-100, 76], [-95, 72], [-112, 71], [-120, 75]],
  // South America
  [
    [-78, 9], [-72, 12], [-62, 10], [-52, 4], [-48, -1], [-40, -3], [-35, -6],
    [-35, -10], [-39, -15], [-41, -22], [-48, -26], [-53, -34], [-58, -38],
    [-64, -41], [-66, -46], [-69, -54], [-73, -55], [-76, -48], [-73, -38],
    [-71, -28], [-70, -18], [-77, -12], [-81, -5], [-79, 2], [-78, 9],
  ],
  // Europe + Scandinavia
  [
    [-9, 37], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [9, 57],
    [11, 54], [18, 55], [22, 59], [28, 60], [21, 61], [21, 65], [14, 60],
    [12, 56], [5, 60], [6, 64], [14, 69], [28, 71], [38, 68], [52, 68],
    [60, 68], [60, 50], [48, 46], [40, 44], [36, 46], [30, 46], [28, 42],
    [26, 40], [22, 37], [20, 40], [16, 44], [14, 45], [18, 40], [16, 38],
    [12, 42], [9, 44], [4, 43], [0, 39], [-5, 36], [-9, 37],
  ],
  // UK & Ireland
  [[-6, 50], [2, 51], [1, 55], [-2, 58], [-6, 58], [-5, 53], [-6, 50]],
  [[-10, 52], [-6, 52], [-6, 55], [-10, 55], [-10, 52]],
  // Sicily & Sardinia & Corsica
  [[12, 38], [16, 38], [15, 37], [12, 37], [12, 38]],
  [[8, 41], [10, 41], [10, 39], [8, 39], [8, 41]],
  // Africa
  [
    [-17, 15], [-16, 21], [-13, 28], [-9, 32], [-5, 36], [3, 37], [10, 37],
    [12, 33], [20, 32], [25, 31], [32, 31], [35, 28], [39, 20], [43, 12],
    [51, 11], [48, 4], [41, -3], [40, -11], [36, -18], [35, -24], [31, -30],
    [25, -34], [18, -34], [14, -22], [12, -12], [12, -5], [9, 4], [2, 6],
    [-7, 5], [-12, 8], [-17, 15],
  ],
  // Madagascar
  [[44, -25], [47, -25], [50, -14], [49, -12], [45, -16], [44, -21], [44, -25]],
  // Asia + Middle East + India + SE Asia
  [
    [26, 40], [36, 42], [42, 42], [48, 46], [56, 52], [60, 68], [72, 72],
    [90, 74], [112, 74], [136, 72], [162, 69], [178, 66], [170, 61], [160, 52],
    [156, 58], [144, 59], [136, 53], [140, 48], [132, 42], [129, 35], [126, 35],
    [126, 39], [122, 40], [118, 38], [122, 35], [122, 30], [119, 24], [113, 22],
    [108, 21], [109, 13], [105, 9], [100, 14], [101, 6], [104, 1], [100, 4],
    [97, 16], [92, 22], [88, 22], [80, 13], [77, 8], [73, 15], [72, 22],
    [66, 25], [58, 25], [50, 30], [51, 26], [59, 22], [53, 16], [44, 12],
    [39, 20], [35, 29], [36, 36], [30, 36], [26, 38], [26, 40],
  ],
  // Sri Lanka
  [[80, 9], [82, 8], [81, 6], [79, 7], [80, 9]],
  // Japan
  [[130, 31], [135, 34], [140, 36], [142, 40], [145, 44], [141, 45], [139, 39], [134, 35], [130, 33], [130, 31]],
  // Taiwan & Philippines
  [[120, 22], [122, 23], [121, 25], [120, 24], [120, 22]],
  [[120, 14], [122, 18], [124, 14], [126, 7], [122, 7], [120, 12], [120, 14]],
  // Borneo, Sumatra, Java, Sulawesi, New Guinea
  [[109, 1], [115, 5], [118, 2], [116, -4], [111, -3], [109, 1]],
  [[95, 5], [102, 1], [106, -6], [103, -6], [97, 2], [95, 5]],
  [[106, -6], [115, -8], [114, -9], [106, -7], [106, -6]],
  [[119, -5], [123, -1], [125, 1], [120, 1], [119, -5]],
  [[132, -2], [140, -2], [150, -9], [147, -10], [138, -7], [132, -4], [132, -2]],
  // Australia & Tasmania
  [
    [114, -22], [122, -17], [131, -12], [136, -12], [136, -15], [141, -16],
    [142, -11], [146, -17], [150, -22], [153, -28], [151, -34], [149, -38],
    [141, -38], [134, -33], [126, -32], [115, -34], [113, -26], [114, -22],
  ],
  [[145, -41], [148, -41], [147, -43], [145, -43], [145, -41]],
  // New Zealand
  [[167, -46], [174, -41], [178, -37], [175, -35], [173, -40], [169, -44], [167, -46]],
  // Antarctica
  [
    [-180, -72], [-150, -74], [-120, -73], [-90, -72], [-64, -64], [-55, -66],
    [-40, -72], [-10, -70], [20, -69], [55, -67], [85, -67], [120, -67],
    [150, -68], [175, -72], [180, -72], [180, -90], [-180, -90], [-180, -72],
  ],
];

// Inland water bodies to carve out for realistic silhouettes
const INLAND_SEAS: Poly[] = [
  // Mediterranean & Black Sea (extra carving)
  [[30, 46], [38, 46], [41, 42], [35, 41], [28, 42], [30, 46]],
  // Red Sea
  [[33, 30], [36, 28], [43, 13], [41, 13], [34, 27], [33, 30]],
  // Caspian Sea
  [[47, 45], [53, 45], [54, 38], [49, 37], [47, 42], [47, 45]],
  // Great Lakes cluster
  [[-92, 48], [-85, 48], [-84, 45], [-88, 46], [-92, 48]],
  [[-84, 46], [-79, 46], [-77, 44], [-82, 42], [-86, 42], [-86, 45], [-84, 46]],
];

// Major metropolitan clusters [lon, lat, radiusDeg, intensity] for real night-side city lights
const CITY_CLUSTERS: [number, number, number, number][] = [
  // North America
  [-74, 40.7, 6, 1.0], [-77, 38.9, 5, 0.9], [-71, 42.4, 4, 0.85], [-80, 26, 4.5, 0.8],
  [-87.6, 41.8, 6, 0.95], [-84.4, 33.7, 5, 0.85], [-95.4, 29.8, 5, 0.88], [-96.8, 32.8, 5, 0.9],
  [-118.2, 34.0, 5.5, 0.98], [-122.4, 37.8, 4.5, 0.85], [-122.3, 47.6, 4, 0.72],
  [-99.1, 19.4, 5, 0.92], [-79.4, 43.7, 4.5, 0.82], [-105, 39.7, 3.8, 0.72], [-112, 33.4, 4, 0.78],
  // South America
  [-46.6, -23.5, 5.5, 0.9], [-43.2, -22.9, 4, 0.82], [-58.4, -34.6, 4.8, 0.85],
  [-70.6, -33.4, 3.5, 0.7], [-74.1, 4.7, 3.5, 0.68], [-77.0, -12.0, 3.5, 0.68],
  // Europe
  [-0.1, 51.5, 5.5, 1.0], [2.3, 48.9, 6, 0.98], [4.9, 52.4, 5, 0.98], [9.2, 45.5, 5.5, 0.95],
  [12.5, 41.9, 4.5, 0.86], [13.4, 52.5, 5.5, 0.92], [-3.7, 40.4, 4.5, 0.84], [-9.1, 38.7, 3.2, 0.72],
  [21.0, 52.2, 5, 0.82], [37.6, 55.8, 6.5, 0.96], [30.3, 59.9, 4, 0.78], [29.0, 41.0, 5, 0.88],
  [18.1, 59.3, 3.6, 0.7], [30.5, 50.4, 4.5, 0.74],
  // Africa & Middle East
  [31.2, 30.0, 4.2, 1.0], [32.6, 26, 2.8, 0.78], [3.4, 6.5, 4, 0.72], [28.0, -26.2, 4.2, 0.8],
  [18.4, -33.9, 3, 0.62], [-6.8, 33.9, 4, 0.72], [46.7, 24.7, 4.5, 0.82], [55.3, 25.2, 4, 0.9],
  [51.4, 35.7, 4.5, 0.84], [34.8, 32.1, 3.5, 0.88],
  // India & South Asia
  [77.2, 28.6, 7.5, 1.0], [72.9, 19.1, 6, 0.96], [88.4, 22.6, 6.5, 0.95], [80.3, 13.1, 5.5, 0.88],
  [77.6, 12.9, 5, 0.86], [73.0, 31.5, 5, 0.88], [67.0, 24.9, 4, 0.78],
  // East & Southeast Asia
  [116.4, 39.9, 7.5, 1.0], [121.5, 31.2, 7.5, 1.0], [113.3, 23.1, 6.5, 1.0], [114.0, 30.6, 6, 0.88],
  [104.1, 30.7, 5.5, 0.86], [127.0, 37.5, 4.5, 0.96], [139.7, 35.7, 5.5, 1.0], [135.5, 34.7, 4.5, 0.95],
  [121.5, 25.0, 3.5, 0.88], [100.5, 13.8, 4.5, 0.86], [106.7, 10.8, 4, 0.76], [103.8, 1.3, 3.5, 0.84],
  [106.8, -6.2, 4.2, 0.84], [121.0, 14.6, 3.8, 0.8],
  // Australia / NZ
  [151.2, -33.9, 3.8, 0.82], [144.9, -37.8, 3.5, 0.78], [115.9, -32.0, 2.8, 0.6], [174.8, -36.8, 2.6, 0.58],
];

// Periodic 3D value noise for seamless equirectangular organic detail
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

  return lerp(
    lerp(lerp(n000, n100, fx), lerp(n010, n110, fx), fy),
    lerp(lerp(n001, n101, fx), lerp(n011, n111, fx), fy),
    fz,
  );
}

function fbm3(x: number, y: number, z: number, seed: number, octaves = 5): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3(x * freq, y * freq, z * freq, seed + i * 29);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return value / norm;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function mix3(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

function lonLatToXY(lon: number, lat: number, w: number, h: number): [number, number] {
  const x = ((lon + 180) / 360) * w;
  const y = ((90 - lat) / 180) * h;
  return [x, y];
}

function fillPolys(ctx: CanvasRenderingContext2D, polys: Poly[], w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  for (const poly of polys) {
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const [x, y] = lonLatToXY(poly[i][0], poly[i][1], w, h);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
}

function configureTex(canvas: HTMLCanvasElement, isColor: boolean, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

function gauss(x: number, y: number, cx: number, cy: number, rx: number, ry: number): number {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  return Math.exp(-(dx * dx + dy * dy));
}

export function createRealisticEarthTextures(
  anisotropy: number,
  highRes = true,
): EarthTextureSet {
  const w = highRes ? 1024 : 512;
  const h = highRes ? 512 : 256;

  // 1. Rasterize accurate continental land mask + soft blurred shelf mask
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const maskCtx = maskCanvas.getContext('2d')!;
  maskCtx.fillStyle = '#000';
  maskCtx.fillRect(0, 0, w, h);
  fillPolys(maskCtx, CONTINENTS, w, h, '#fff');
  fillPolys(maskCtx, INLAND_SEAS, w, h, '#000');

  const shelfCanvas = document.createElement('canvas');
  shelfCanvas.width = w;
  shelfCanvas.height = h;
  const shelfCtx = shelfCanvas.getContext('2d')!;
  shelfCtx.fillStyle = '#000';
  shelfCtx.fillRect(0, 0, w, h);
  shelfCtx.filter = `blur(${highRes ? 11 : 6}px)`;
  shelfCtx.drawImage(maskCanvas, 0, 0);
  shelfCtx.filter = 'none';

  const coastCanvas = document.createElement('canvas');
  coastCanvas.width = w;
  coastCanvas.height = h;
  const coastCtx = coastCanvas.getContext('2d')!;
  coastCtx.fillStyle = '#000';
  coastCtx.fillRect(0, 0, w, h);
  coastCtx.filter = `blur(${highRes ? 3.5 : 2}px)`;
  coastCtx.drawImage(maskCanvas, 0, 0);
  coastCtx.filter = 'none';

  const shelfData = shelfCtx.getImageData(0, 0, w, h).data;
  const coastData = coastCtx.getImageData(0, 0, w, h).data;

  // Create output canvases
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const albedoCtx = albedoCanvas.getContext('2d')!;
  const albedoImg = albedoCtx.createImageData(w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const bumpImg = bumpCtx.createImageData(w, h);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(w, h);

  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = w;
  nightCanvas.height = h;
  const nightCtx = nightCanvas.getContext('2d')!;
  const nightImg = nightCtx.createImageData(w, h);

  const heightBuf = new Float32Array(w * h);
  const aData = albedoImg.data;
  const bData = bumpImg.data;
  const rData = roughImg.data;
  const nData = nightImg.data;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const lat = 90 - v * 180; // +90 north, -90 south
    const absLat = Math.abs(lat);
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const lon = u * 360 - 180;
      const theta = u * Math.PI * 2;
      const sx = sinPhi * Math.cos(theta);
      const sy = cosPhi;
      const sz = sinPhi * Math.sin(theta);

      const pIdx = py * w + px;
      const idx = pIdx * 4;

      const coastMask = coastData[idx] / 255;
      const shelfMask = shelfData[idx] / 255;

      // Perturb coastlines naturally with multi-octave noise so borders look like real geography
      const edgeNoise = fbm3(sx * 9.5, sy * 9.5, sz * 9.5, 41, 4) - 0.5;
      const detail = fbm3(sx * 18, sy * 18, sz * 18, 97, 3);
      const macro = fbm3(sx * 3.8, sy * 3.8, sz * 3.8, 17, 4);
      const landVal = coastMask + edgeNoise * 0.34;
      const isLand = landVal > 0.47;

      let rgb: [number, number, number];
      let elev = 0.08;
      let rough = 0.2;

      if (!isLand) {
        // Real ocean bathymetry: deep sapphire basins + turquoise coastal shelves
        const abyss = fbm3(sx * 5.2, sy * 5.2, sz * 5.2, 63, 4);
        const shelf = Math.max(0, Math.min(1, shelfMask * 1.45 - 0.15));
        rgb = mix3([6, 22, 54], [12, 48, 98], Math.pow(abyss, 0.9));
        // Turquoise shallow shelf along continents & Caribbean/Indonesia
        const tropicalBoost = absLat < 32 ? 1.35 : 0.85;
        rgb = mix3(rgb, [24, 114, 146], Math.pow(shelf, 2.0) * 0.68 * tropicalBoost);

        // Polar sea ice fringe in far Arctic/Antarctic
        if (absLat > 78 + edgeNoise * 8) {
          rgb = mix3(rgb, [212, 226, 236], Math.min(1, (absLat - 76) / 10));
          rough = 0.62;
        } else {
          rough = 0.19 + (1 - shelf) * 0.08 + detail * 0.04;
        }
        elev = 0.05 + shelf * 0.06;
      } else {
        // Real-world continental heightfield & mountain ranges
        const interior = Math.max(0, Math.min(1, (landVal - 0.47) * 2.8));
        const himalayas = gauss(lon, lat, 88, 32, 18, 6);
        const andes = gauss(lon, lat, -70, -24, 4, 22) + gauss(lon, lat, -76, 0, 3.5, 9);
        const rockies = gauss(lon, lat, -112, 44, 9, 14);
        const alps = gauss(lon, lat, 10, 46.5, 7, 3);
        const eastAfrica = gauss(lon, lat, 37, 2, 5, 11);

        const mountainMask = Math.min(1.2, himalayas * 1.25 + andes * 0.95 + rockies * 0.72 + alps * 0.7 + eastAfrica * 0.5);
        elev = 0.18 + interior * 0.24 + macro * 0.2 + mountainMask * 0.42 * (0.55 + 0.65 * detail);

        // Real-world aridity / desert belts
        const sahara = gauss(lon, lat, 14, 22, 28, 9.5);
        const arabia = gauss(lon, lat, 46, 23, 10, 7.5);
        const gobi = gauss(lon, lat, 100, 42, 16, 6);
        const outback = gauss(lon, lat, 134, -25, 14, 7.5);
        const kalahari = gauss(lon, lat, 21, -24, 7, 6);
        const swUSA = gauss(lon, lat, -111, 33, 9, 6);
        const atacama = gauss(lon, lat, -70, -22, 2.5, 8);
        const desertMask = Math.min(
          1,
          Math.max(sahara, arabia, gobi, outback, kalahari, swUSA, atacama) * (0.85 + 0.35 * macro),
        );

        // Real-world lush rainforests (Amazon, Congo, SE Asia)
        const amazon = gauss(lon, lat, -62, -4, 15, 10);
        const congo = gauss(lon, lat, 20, -1, 10, 8);
        const seAsia = gauss(lon, lat, 106, 4, 16, 11);
        const forestMask = Math.min(1, Math.max(amazon, congo, seAsia) * (0.8 + 0.4 * detail));

        // Base biome color by latitude
        let landColor: [number, number, number];
        if (absLat < 16) {
          landColor = mix3([34, 78, 38], [56, 98, 46], detail);
        } else if (absLat < 42) {
          landColor = mix3([58, 94, 48], [108, 112, 62], (absLat - 16) / 34 * 0.6 + macro * 0.4);
        } else if (absLat < 64) {
          landColor = mix3([54, 78, 44], [92, 98, 66], (absLat - 42) / 22 * 0.7 + macro * 0.3);
        } else {
          landColor = mix3([128, 134, 120], [198, 208, 214], (absLat - 64) / 14);
        }

        // Apply rainforest darkening
        landColor = mix3(landColor, [24, 62, 30], forestMask * 0.78);
        // Apply iconic warm golden-ochre deserts (Sahara, Arabia, Outback, Gobi)
        const desertCol = mix3([182, 148, 98], [212, 178, 124], detail);
        landColor = mix3(landColor, desertCol, desertMask * 0.92);

        // Apply alpine rock & snow-capped peaks
        if (elev > 0.56) {
          const m = Math.min(1, (elev - 0.56) / 0.28);
          const rock = mix3([108, 98, 86], [148, 136, 122], detail);
          landColor = mix3(landColor, rock, m * 0.85);
        }
        if (elev > 0.78 || (himalayas > 0.45 && elev > 0.66)) {
          const snow = Math.min(1, (elev - 0.68) / 0.18);
          landColor = mix3(landColor, [232, 238, 244], snow * 0.92);
        }

        // Greenland & Antarctica ice sheets
        const isGreenland = lon > -74 && lon < -16 && lat > 61;
        const isAntarctica = lat < -64;
        if (isAntarctica || (isGreenland && elev > 0.25)) {
          const iceTone = mix3([214, 224, 234], [242, 246, 250], detail);
          landColor = mix3(landColor, iceTone, isAntarctica ? 0.96 : 0.86);
          rough = 0.56 + detail * 0.1;
        } else {
          rough = 0.84 + detail * 0.12 - desertMask * 0.08;
        }

        // Subtle coastal darkening/transition so coastlines blend naturally
        const coastBlend = Math.min(1, interior * 2.2);
        rgb = mix3([48, 76, 58], landColor, 0.35 + coastBlend * 0.65);
      }

      heightBuf[pIdx] = elev;

      aData[idx] = clampByte(rgb[0]);
      aData[idx + 1] = clampByte(rgb[1]);
      aData[idx + 2] = clampByte(rgb[2]);
      aData[idx + 3] = 255;

      const bByte = clampByte(elev * 255);
      bData[idx] = bByte;
      bData[idx + 1] = bByte;
      bData[idx + 2] = bByte;
      bData[idx + 3] = 255;

      const rByte = clampByte(rough * 255);
      rData[idx] = rByte;
      rData[idx + 1] = rByte;
      rData[idx + 2] = rByte;
      rData[idx + 3] = 255;

      // Night-side city lights masked strictly to land
      let light = 0;
      if (isLand && lat > -50 && lat < 65) {
        for (let i = 0; i < CITY_CLUSTERS.length; i++) {
          const [clon, clat, cr, ci] = CITY_CLUSTERS[i];
          let dlon = lon - clon;
          if (dlon > 180) dlon -= 360;
          if (dlon < -180) dlon += 360;
          const dlat = lat - clat;
          const d2 = (dlon * dlon + dlat * dlat) / (cr * cr);
          if (d2 < 3.2) {
            light += Math.exp(-d2 * 1.65) * ci;
          }
        }
        if (light > 0.04) {
          // Break glow into twinkling realistic urban street networks
          const spark = hash3(px, py, 11, 709);
          const grid = fbm3(sx * 48, sy * 48, sz * 48, 307, 2);
          light = light * (0.28 + 0.92 * Math.pow(grid, 1.8)) * (spark > 0.25 ? 1.0 : 0.3);
          light = Math.min(1.4, light);
        }
      }

      nData[idx] = clampByte(light * 255);
      nData[idx + 1] = clampByte(light * 198);
      nData[idx + 2] = clampByte(light * 108);
      nData[idx + 3] = 255;
    }
  }

  // 2. Compute tangent-space Sobel normal map from height buffer for crisp solar terminator mountains
  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const normCtx = normCanvas.getContext('2d')!;
  const normImg = normCtx.createImageData(w, h);
  const nm = normImg.data;
  const strength = highRes ? 4.2 : 3.2;

  for (let py = 0; py < h; py++) {
    const pyUp = Math.max(0, py - 1);
    const pyDn = Math.min(h - 1, py + 1);
    for (let px = 0; px < w; px++) {
      const pxL = (px - 1 + w) % w;
      const pxR = (px + 1) % w;

      const hL = heightBuf[py * w + pxL];
      const hR = heightBuf[py * w + pxR];
      const hU = heightBuf[pyUp * w + px];
      const hD = heightBuf[pyDn * w + px];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (py * w + px) * 4;
      nm[idx] = clampByte((dx * invLen * 0.5 + 0.5) * 255);
      nm[idx + 1] = clampByte((dy * invLen * 0.5 + 0.5) * 255);
      nm[idx + 2] = clampByte((dz * invLen * 0.5 + 0.5) * 255);
      nm[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  nightCtx.putImageData(nightImg, 0, 0);
  normCtx.putImageData(normImg, 0, 0);

  // 3. Swirling realistic multi-band weather cloud layer (trade winds + mid-latitude cyclones)
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = w;
  cloudCanvas.height = h;
  const cloudCtx = cloudCanvas.getContext('2d')!;
  const cloudImg = cloudCtx.createImageData(w, h);
  const cData = cloudImg.data;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const absLat = Math.abs(90 - v * 180);

    // ITCZ equatorial cloud band + mid-latitude storm tracks (lighter coverage so continents stay clear)
    const bandDensity =
      0.44 +
      0.14 * Math.exp(-Math.pow(absLat / 11, 2)) +
      0.16 * Math.exp(-Math.pow((absLat - 48) / 14, 2)) -
      0.14 * Math.exp(-Math.pow((absLat - 25) / 10, 2));

    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const theta = u * Math.PI * 2;
      const sx = sinPhi * Math.cos(theta);
      const sy = cosPhi;
      const sz = sinPhi * Math.sin(theta);

      // Domain-warped swirling cyclone fronts
      const qx = fbm3(sx * 2.8, sy * 3.4, sz * 2.8, 501, 3);
      const qz = fbm3(sx * 2.8 + 4.2, sy * 3.4 - 1.7, sz * 2.8, 523, 3);
      const cloudN = fbm3(
        sx * 5.2 + (qx - 0.5) * 1.9,
        sy * 6.8,
        sz * 5.2 + (qz - 0.5) * 1.9,
        547,
        5,
      );
      const wisps = fbm3(sx * 14 + qx * 2.2, sy * 16, sz * 14 - qz * 2.2, 577, 3);
      const combined = cloudN * 0.72 + wisps * 0.28;
      const alpha = Math.max(0, Math.min(1, (combined - (1 - bandDensity)) * 3.6));
      const shade = 236 + clampByte(wisps * 18);

      const idx = (py * w + px) * 4;
      cData[idx] = Math.min(255, shade);
      cData[idx + 1] = Math.min(255, shade + 2);
      cData[idx + 2] = 255;
      cData[idx + 3] = clampByte(Math.pow(alpha, 1.3) * 208);
    }
  }
  cloudCtx.putImageData(cloudImg, 0, 0);

  return {
    map: configureTex(albedoCanvas, true, anisotropy),
    normalMap: configureTex(normCanvas, false, anisotropy),
    bumpMap: configureTex(bumpCanvas, false, anisotropy),
    roughnessMap: configureTex(roughCanvas, false, anisotropy),
    nightMap: configureTex(nightCanvas, true, anisotropy),
    cloudMap: configureTex(cloudCanvas, true, anisotropy),
  };
}
