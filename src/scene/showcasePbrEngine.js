import * as THREE from 'three';

export const PBR_THEMES = {
  classic: {
    label: 'Classic Stone',
    flagstone: { base: [176, 170, 158], grout: [76, 74, 70], tint: 0xd4ccc0, moss: 0.0 },
    sandstone: { base: [204, 184, 154], grout: [106, 92, 74], tint: 0xe2d0b4, moss: 0.0 },
    darkStone: { base: [112, 120, 134], grout: [48, 54, 66], tint: 0x8f99ad, moss: 0.0 },
    cliff:     { base: [98, 102, 118], grout: [42, 44, 56], tint: 0x7c8399, moss: 0.05 },
    wall:      { base: [162, 168, 180], grout: [68, 74, 86], tint: 0xc5cddb, moss: 0.04 },
    wood:      { base: [162, 114, 74], grout: [72, 46, 26], tint: 0xd09c6e },
    woodDark:  { base: [112, 74, 46], grout: [48, 28, 16], tint: 0x946644 },
    cobble:    { base: [184, 176, 162], grout: [82, 76, 68], tint: 0xe0d8ca, moss: 0.04 },
    terracotta:{ base: [186, 94, 52], grout: [92, 44, 24], tint: 0xd27042 },
    plaster:   { base: [240, 232, 216], grout: [194, 184, 166], tint: 0xf7f1e6 },
    grass:     { base: [88, 142, 72], grout: [52, 86, 42], tint: 0x6ca858 }
  },
  obsidian: {
    label: 'Obsidian Fortress',
    flagstone: { base: [122, 128, 146], grout: [44, 48, 64], tint: 0x9ea7be, moss: 0.0 },
    sandstone: { base: [140, 136, 148], grout: [52, 50, 64], tint: 0xb0acc0, moss: 0.0 },
    darkStone: { base: [82, 88, 108], grout: [32, 34, 48], tint: 0x6d758f, moss: 0.0 },
    cliff:     { base: [72, 74, 96], grout: [28, 28, 42], tint: 0x5f6382, moss: 0.0 },
    wall:      { base: [110, 116, 134], grout: [40, 44, 58], tint: 0x9199b0, moss: 0.0 },
    wood:      { base: [122, 84, 56], grout: [50, 32, 20], tint: 0xa2704c },
    woodDark:  { base: [82, 56, 40], grout: [32, 20, 14], tint: 0x6f4b34 },
    cobble:    { base: [124, 128, 142], grout: [48, 50, 62], tint: 0xa0a6b8, moss: 0.0 },
    terracotta:{ base: [158, 70, 50], grout: [68, 28, 22], tint: 0xc25840 },
    plaster:   { base: [196, 194, 204], grout: [128, 126, 138], tint: 0xd4d2dc },
    grass:     { base: [74, 102, 92], grout: [40, 58, 50], tint: 0x5e8276 }
  },
  badlands: {
    label: 'Badlands Canyon',
    flagstone: { base: [176, 146, 118], grout: [84, 62, 46], tint: 0xd8b594, moss: 0.0 },
    sandstone: { base: [198, 158, 118], grout: [96, 66, 46], tint: 0xe8be96, moss: 0.0 },
    darkStone: { base: [130, 104, 88], grout: [62, 44, 36], tint: 0xa48370, moss: 0.0 },
    cliff:     { base: [148, 98, 74], grout: [66, 38, 28], tint: 0xb8785a, moss: 0.0, ember: 0.16 },
    wall:      { base: [168, 134, 106], grout: [78, 56, 42], tint: 0xd0a686, moss: 0.0 },
    wood:      { base: [154, 106, 66], grout: [68, 42, 24], tint: 0xc88a56 },
    woodDark:  { base: [104, 68, 44], grout: [44, 26, 16], tint: 0x865838 },
    cobble:    { base: [178, 148, 118], grout: [88, 66, 50], tint: 0xd8b494, moss: 0.0 },
    terracotta:{ base: [194, 100, 56], grout: [96, 44, 24], tint: 0xde7846 },
    plaster:   { base: [234, 218, 192], grout: [176, 154, 126], tint: 0xf0dcc0 },
    grass:     { base: [146, 128, 76], grout: [86, 70, 40], tint: 0xb8a262 }
  },
  mossy: {
    label: 'Mossy Ruins',
    flagstone: { base: [148, 156, 138], grout: [58, 76, 54], tint: 0xbec8b4, moss: 0.45 },
    sandstone: { base: [176, 168, 140], grout: [72, 86, 58], tint: 0xd4ccb0, moss: 0.35 },
    darkStone: { base: [96, 108, 100], grout: [42, 56, 46], tint: 0x7c8c82, moss: 0.42 },
    cliff:     { base: [88, 102, 90], grout: [38, 52, 40], tint: 0x6f8272, moss: 0.55 },
    wall:      { base: [140, 150, 136], grout: [56, 72, 54], tint: 0xb0bab0, moss: 0.4 },
    wood:      { base: [138, 104, 70], grout: [56, 44, 28], tint: 0xb48a62 },
    woodDark:  { base: [92, 72, 50], grout: [38, 32, 20], tint: 0x7c6246 },
    cobble:    { base: [158, 162, 142], grout: [64, 82, 58], tint: 0xc8ceb8, moss: 0.45 },
    terracotta:{ base: [162, 102, 62], grout: [74, 54, 32], tint: 0xc27b4c },
    plaster:   { base: [222, 222, 202], grout: [154, 162, 140], tint: 0xe6e6d4 },
    grass:     { base: [74, 134, 68], grout: [40, 78, 38], tint: 0x5ca256 }
  },
  volcanic: {
    label: 'Volcanic Basalt',
    flagstone: { base: [104, 98, 104], grout: [52, 30, 26], tint: 0x8a8288, ember: 0.35 },
    sandstone: { base: [126, 108, 98], grout: [64, 34, 28], tint: 0xa2887c, ember: 0.25 },
    darkStone: { base: [74, 68, 76], grout: [38, 22, 20], tint: 0x615c66, ember: 0.4 },
    cliff:     { base: [68, 60, 68], grout: [36, 18, 16], tint: 0x5a505a, ember: 0.5 },
    wall:      { base: [96, 88, 96], grout: [48, 26, 24], tint: 0x7d747d, ember: 0.3 },
    wood:      { base: [108, 72, 52], grout: [46, 28, 18], tint: 0x8e5e44 },
    woodDark:  { base: [72, 48, 36], grout: [30, 18, 12], tint: 0x603f2e },
    cobble:    { base: [108, 98, 100], grout: [54, 30, 26], tint: 0x8d8282, ember: 0.3 },
    terracotta:{ base: [156, 64, 42], grout: [68, 24, 18], tint: 0xba4c32 },
    plaster:   { base: [176, 162, 154], grout: [106, 94, 88], tint: 0xc4b4aa },
    grass:     { base: [104, 84, 62], grout: [58, 42, 30], tint: 0x886c4e }
  },
  frozen: {
    label: 'Frozen Sanctum',
    flagstone: { base: [184, 206, 222], grout: [94, 124, 148], tint: 0xd0e2f0, frost: 0.5 },
    sandstone: { base: [200, 214, 226], grout: [108, 134, 156], tint: 0xdeeaf4, frost: 0.45 },
    darkStone: { base: [116, 140, 164], grout: [58, 78, 102], tint: 0x8da9c4, frost: 0.4 },
    cliff:     { base: [108, 136, 162], grout: [52, 74, 98], tint: 0x82a2c2, frost: 0.55 },
    wall:      { base: [172, 194, 214], grout: [86, 112, 136], tint: 0xc2d8ec, frost: 0.45 },
    wood:      { base: [132, 124, 118], grout: [64, 62, 62], tint: 0xaca49e },
    woodDark:  { base: [92, 88, 86], grout: [44, 44, 46], tint: 0x7c7876 },
    cobble:    { base: [192, 212, 228], grout: [100, 128, 152], tint: 0xd8e6f2, frost: 0.5 },
    terracotta:{ base: [126, 152, 178], grout: [64, 84, 106], tint: 0x9ab8d6 },
    plaster:   { base: [232, 242, 248], grout: [172, 192, 210], tint: 0xf0f6fa },
    grass:     { base: [162, 196, 206], grout: [98, 132, 146], tint: 0xb8dae4 }
  },
  astral: {
    label: 'Gilded Astral',
    flagstone: { base: [216, 210, 200], grout: [140, 128, 108], tint: 0xf4efe4 },
    sandstone: { base: [228, 212, 182], grout: [154, 130, 90], tint: 0xf8e9cc },
    darkStone: { base: [106, 110, 144], grout: [56, 58, 88], tint: 0x858bb8 },
    cliff:     { base: [100, 98, 128], grout: [48, 46, 70], tint: 0x7f7ba8 },
    wall:      { base: [208, 204, 196], grout: [134, 124, 108], tint: 0xe8e4da },
    wood:      { base: [174, 128, 80], grout: [94, 62, 34], tint: 0xe0ae74 },
    woodDark:  { base: [122, 84, 52], grout: [62, 40, 22], tint: 0xa47448 },
    cobble:    { base: [222, 216, 204], grout: [148, 134, 110], tint: 0xf6f0e6 },
    terracotta:{ base: [198, 152, 72], grout: [118, 84, 34], tint: 0xe4b258 },
    plaster:   { base: [248, 244, 236], grout: [208, 198, 178], tint: 0xfcf9f2 },
    grass:     { base: [92, 158, 126], grout: [52, 100, 80], tint: 0x6ebb96 }
  }
};

export const FLOOR_TYPE_TO_PBR_THEME = Object.freeze({
  standard_patrol: 'classic',
  rivered_floors: 'mossy',
  cavernous_organic: 'badlands',
  military_garrison: 'obsidian',
  research_runic_conduit: 'astral',
  catacomb_ossuary: 'volcanic',
  veridian_haven: 'classic'
});

const _cTmp = new THREE.Color();
const _cWhite = new THREE.Color(0xffffff);

function liftTintHex(hex, amount = 0.36) {
  _cTmp.setHex(hex).lerp(_cWhite, amount);
  return _cTmp.getHex();
}

export function hash2D(ix, iy, period, seed) {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function seamlessValueNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2D(ix, iy, period, seed);
  const n10 = hash2D(ix + 1, iy, period, seed);
  const n01 = hash2D(ix, iy + 1, period, seed);
  const n11 = hash2D(ix + 1, iy + 1, period, seed);
  const top = n00 + (n10 - n00) * sx;
  const bot = n01 + (n11 - n01) * sx;
  return top + (bot - top) * sy;
}

export function seamlessFBM(u, v, basePeriod, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += seamlessValueNoise(u, v, p, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

export function seamlessVoronoi(u, v, cellsX, cellsY, seed) {
  const x = u * cellsX;
  const y = v * cellsY;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let f1 = 999;
  let f2 = 999;
  let bestId = 0.5;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox;
      const cy = iy + oy;
      const wx = ((cx % cellsX) + cellsX) % cellsX;
      const wy = ((cy % cellsY) + cellsY) % cellsY;
      const jx = hash2D(wx, wy, cellsX * cellsY + 1, seed + 13);
      const jy = hash2D(wx, wy, cellsX * cellsY + 1, seed + 37);
      const d = Math.hypot(x - (cx + 0.15 + jx * 0.7), y - (cy + 0.15 + jy * 0.7));
      if (d < f1) {
        f2 = f1;
        f1 = d;
        bestId = hash2D(wx, wy, cellsX * cellsY + 1, seed + 71);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return { f1, f2, edge: Math.max(0, f2 - f1), id: bestId };
}

export function generateSurfaceHeightfield(kind, size, seed, opts = {}) {
  const h = new Float32Array(size * size);
  const crevice = new Float32Array(size * size);
  const cellJitter = new Float32Array(size * size);
  const crackDepth = opts.crackDepth || 1.0;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const idx = py * size + px;
      let height = 0.5;
      let crev = 0.0;
      let jit = 0.5;

      if (kind === 'flagstone' || kind === 'cobble' || kind === 'masonry' || kind === 'ashlar') {
        const rows = kind === 'cobble' ? 6 : kind === 'ashlar' ? 5 : 4;
        const cols = kind === 'masonry' ? 3 : kind === 'ashlar' ? 4 : rows;
        const row = Math.floor(v * rows);
        const shift = (row % 2) * 0.5;
        const fu = (u * cols + shift) % 1.0;
        const fv = (v * rows) % 1.0;
        const col = Math.floor((u * cols + shift) % cols);
        const groutW = (kind === 'cobble' ? 0.095 : kind === 'ashlar' ? 0.048 : 0.068) * Math.min(1.5, crackDepth);
        const edge = Math.min(Math.min(fu, 1 - fu), Math.min(fv, 1 - fv));
        const warp = (seamlessFBM(u, v, 8, 2, seed + 11) - 0.5) * (kind === 'ashlar' ? 0.018 : 0.032);
        const bevel = Math.max(0, Math.min(1, (edge + warp - groutW * 0.42) / (groutW * 1.1)));
        const stoneNoise = seamlessFBM(u, v, 10, 3, seed + 31);
        const blockH = hash2D(col, row, cols * rows, seed + 5);
        jit = blockH;
        crev = Math.min(1, (1 - bevel) * crackDepth);
        height = bevel * (0.64 + blockH * 0.22 + (stoneNoise - 0.5) * 0.28) + (1 - bevel) * 0.03;
      } else if (kind === 'polygonal_pavers') {
        const wu = (u + (seamlessFBM(u, v, 6, 2, seed + 19) - 0.5) * 0.035 + 1) % 1;
        const wv = (v + (seamlessFBM(u, v, 6, 2, seed + 47) - 0.5) * 0.035 + 1) % 1;
        const vor = seamlessVoronoi(wu, wv, 7, 7, seed + 23);
        const grit = seamlessFBM(u, v, 14, 3, seed + 61);
        const groutW = 0.075 * Math.min(1.5, crackDepth);
        const bevel = Math.max(0, Math.min(1, (vor.edge - groutW * 0.35) / (groutW * 1.15)));
        const dome = Math.max(0, 1 - vor.f1 * 0.55) * 0.14;
        jit = vor.id;
        crev = Math.min(1, (1 - bevel) * (0.9 + crackDepth * 0.2));
        height = bevel * (0.62 + vor.id * 0.22 + dome + (grit - 0.5) * 0.22) + (1 - bevel) * 0.04;
      } else if (kind === 'cracked_slate') {
        const vor = seamlessVoronoi(u, v, 5, 5, seed + 23);
        const fbm = seamlessFBM(u, v, 10, 3, seed + 59);
        const crack = Math.max(0, 1 - vor.edge / (0.095 * crackDepth));
        const bevel = Math.max(0, Math.min(1, (vor.edge - 0.025) / 0.075));
        jit = vor.id;
        crev = Math.min(1, crack * 1.15);
        height = bevel * (0.58 + vor.id * 0.24 + (fbm - 0.5) * 0.28) + (1 - bevel) * 0.04;
      } else if (kind === 'temple_relief') {
        const cells = 3;
        const fu = (u * cells) % 1.0;
        const fv = (v * cells) % 1.0;
        const edge = Math.min(Math.min(fu, 1 - fu), Math.min(fv, 1 - fv));
        const outerGroove = edge < 0.045 * crackDepth ? 1.0 : 0.0;
        const insetRing = Math.abs(edge - 0.16) < 0.028 ? 0.72 : 0.0;
        const cDist = Math.hypot(fu - 0.5, fv - 0.5);
        const medallion = cDist < 0.22 ? 0.16 * (1 - cDist / 0.22) : 0.0;
        const grain = seamlessFBM(u, v, 12, 3, seed + 91);
        crev = Math.min(1, outerGroove + insetRing * 0.7);
        jit = hash2D(Math.floor(u * cells), Math.floor(v * cells), cells * cells, seed + 17);
        height = Math.max(0.03, Math.min(0.98, 0.74 - outerGroove * 0.68 - insetRing * 0.34 + medallion + (grain - 0.5) * 0.16));
      } else if (kind === 'cliff' || kind === 'cliff_strata') {
        const warp = seamlessFBM(u, v, 4, 3, seed + 7) * 0.24;
        const strata = Math.sin((v + warp) * Math.PI * 10) * 0.5 + 0.5;
        const ridge = Math.abs(seamlessFBM(u, v, 6, 4, seed + 41) * 2 - 1);
        const crack = Math.pow(Math.max(0, 1 - Math.abs(seamlessFBM(u * 2, v * 0.5, 6, 3, seed + 73) * 2 - 1) * (3.6 / crackDepth)), 2);
        height = Math.max(0.02, Math.min(0.99, 0.26 + strata * 0.36 + ridge * 0.42 - crack * 0.58));
        crev = Math.min(1, crack * 1.2 + (1 - strata) * 0.34);
        jit = seamlessValueNoise(u, v, 4, seed + 13);
      } else if (kind === 'cliff_basalt') {
        const vor = seamlessVoronoi(u, v, 7, 3, seed + 109);
        const ledge = Math.abs(((v * 6 + vor.id * 1.4) % 1) - 0.5) < 0.045 * crackDepth ? 0.65 : 0;
        const colEdge = Math.max(0, 1 - vor.edge / (0.11 * crackDepth));
        const micro = seamlessFBM(u, v, 12, 3, seed + 121);
        crev = Math.min(1, Math.max(colEdge, ledge));
        jit = vor.id;
        height = Math.max(0.03, Math.min(0.99, 0.42 + vor.id * 0.38 - colEdge * 0.52 - ledge * 0.35 + (micro - 0.5) * 0.18));
      } else if (kind === 'cliff_granite') {
        const vor = seamlessVoronoi(u, v, 4, 4, seed + 131);
        const vorS = seamlessVoronoi(u, v, 8, 8, seed + 149);
        const fbm = seamlessFBM(u, v, 8, 4, seed + 163);
        const fiss = Math.max(0, 1 - vor.edge / (0.14 * crackDepth));
        crev = Math.min(1, fiss * 1.15);
        jit = vor.id;
        height = Math.max(0.02, Math.min(0.99, 0.52 + (1 - vor.f1) * 0.32 + (1 - vorS.f1) * 0.14 + (fbm - 0.5) * 0.24 - fiss * 0.55));
      } else if (kind === 'cliff_slate') {
        const vor = seamlessVoronoi(u, v, 6, 5, seed + 179);
        const diag = Math.sin((u * 3 + v * 7 + seamlessFBM(u, v, 4, 2, seed + 181) * 0.35) * Math.PI * 2) * 0.5 + 0.5;
        const seam = Math.max(0, 1 - vor.edge / (0.08 * crackDepth));
        crev = Math.min(1, seam * 1.1 + (1 - diag) * 0.22);
        jit = vor.id;
        height = Math.max(0.03, Math.min(0.99, 0.34 + vor.id * 0.35 + diag * 0.28 - seam * 0.48));
      } else if (kind === 'cliff_badlands') {
        const warp = seamlessFBM(u, v, 3, 3, seed + 193) * 0.32;
        const bands = Math.sin((v * 8 + warp) * Math.PI * 2) * 0.5 + 0.5;
        const fine = Math.sin((v * 22 + warp * 1.6) * Math.PI * 2) * 0.5 + 0.5;
        const grit = seamlessFBM(u, v, 14, 3, seed + 199);
        const gully = Math.pow(Math.max(0, 1 - Math.abs(seamlessFBM(u * 1.5, v * 0.5, 5, 3, seed + 211) * 2 - 1) * (3.2 / crackDepth)), 2);
        crev = Math.min(1, gully * 1.1 + (1 - bands) * 0.25);
        jit = bands;
        height = Math.max(0.03, Math.min(0.99, 0.3 + bands * 0.38 + fine * 0.16 + (grit - 0.5) * 0.22 - gully * 0.5));
      } else if (kind === 'wood') {
        const planks = 6;
        const fv = (v * planks) % 1.0;
        const seam = Math.min(fv, 1 - fv) < 0.045 ? 1.0 : 0.0;
        const grain = Math.sin((u * 4 + seamlessFBM(u, v, 6, 3, seed + 21) * 0.8) * Math.PI * 6) * 0.5 + 0.5;
        jit = hash2D(Math.floor(v * planks), 0, planks, seed + 9);
        crev = seam;
        height = seam ? 0.08 : 0.55 + grain * 0.25 + (jit - 0.5) * 0.14;
      } else if (kind === 'metal') {
        const plates = 2;
        const fu = (u * plates) % 1.0;
        const fv = (v * plates) % 1.0;
        const seam = Math.min(Math.min(fu, 1 - fu), Math.min(fv, 1 - fv)) < 0.03 ? 1 : 0;
        const brush = seamlessValueNoise(u, v * 0.25, 24, seed + 51);
        crev = seam;
        height = seam ? 0.15 : 0.65 + (brush - 0.5) * 0.16;
      } else if (kind === 'terracotta') {
        const rows = 6;
        const cols = 6;
        const fu = (u * cols) % 1.0;
        const fv = (v * rows) % 1.0;
        const arch = Math.sin(fu * Math.PI);
        const lip = fv < 0.12 ? 1 : 0;
        crev = lip * 0.7;
        height = 0.25 + arch * 0.55 - lip * 0.2;
      } else if (kind === 'plaster') {
        const n = seamlessFBM(u, v, 6, 3, seed + 61);
        height = 0.5 + (n - 0.5) * 0.24;
        crev = Math.max(0, 0.35 - n);
      } else if (kind === 'grass') {
        const blades = seamlessFBM(u, v, 14, 3, seed + 77);
        height = 0.35 + blades * 0.55;
        crev = 1 - blades;
      } else if (kind === 'water') {
        const w1 = Math.sin((u * 4 + seamlessFBM(u, v, 4, 2, seed + 88) * 0.4) * Math.PI * 2);
        const w2 = Math.cos((v * 5 + seamlessFBM(u, v, 6, 2, seed + 92) * 0.4) * Math.PI * 2);
        height = 0.5 + (w1 + w2) * 0.22;
      }

      h[idx] = height;
      crevice[idx] = crev;
      cellJitter[idx] = jit;
    }
  }
  return { h, crevice, cellJitter };
}

function makeCanvas(size) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

export function buildAlbedoTexture(field, size, cfg, seed = 101, mossAmount = 0) {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const [br, bg, bb] = cfg.base;
  const [gr, gg, gb] = cfg.grout;
  const baseMoss = cfg.moss || 0;
  const dynMoss = mossAmount || 0;
  const ember = cfg.ember || 0;
  const frost = cfg.frost || 0;

  for (let py = 0; py < size; py++) {
    const v = py / size;
    for (let px = 0; px < size; px++) {
      const u = px / size;
      const i = py * size + px;
      const hv = field.h[i];
      const cr = field.crevice[i];
      const jt = (field.cellJitter[i] - 0.5) * 28;
      const shade = 0.78 + hv * 0.42;
      let r = (br + jt) * shade * (1 - cr) + gr * cr;
      let g = (bg + jt) * shade * (1 - cr) + gg * cr;
      let b = (bb + jt) * shade * (1 - cr) + gb * cr;

      if (baseMoss > 0 || dynMoss > 0) {
        const patchN = seamlessFBM(u, v, 4, 3, seed + 271);
        const fineN = seamlessFBM(u, v, 12, 2, seed + 307);
        const patchMask = Math.max(0, Math.min(1, (patchN - (0.62 - dynMoss * 0.24)) * 3.8));
        const creviceMoss = cr > 0.18 ? Math.min(1, cr * (baseMoss * 1.4 + dynMoss * 1.15)) : 0;
        const grassBlend = Math.min(0.88, Math.max(creviceMoss, patchMask * dynMoss * 0.92));
        if (grassBlend > 0.02) {
          const isGrass = fineN > 0.52 && cr < 0.35;
          const mr = isGrass ? 78 + fineN * 26 : 48 + fineN * 22;
          const mg = isGrass ? 128 + fineN * 34 : 98 + fineN * 30;
          const mb = isGrass ? 46 + fineN * 14 : 40 + fineN * 16;
          r = r * (1 - grassBlend) + mr * grassBlend;
          g = g * (1 - grassBlend) + mg * grassBlend;
          b = b * (1 - grassBlend) + mb * grassBlend;
        }
      }
      if (ember > 0 && cr > 0.42) {
        const e = Math.min(1, (cr - 0.42) * ember * 2.4);
        r = r * (1 - e) + 245 * e;
        g = g * (1 - e) + 106 * e;
        b = b * (1 - e) + 24 * e;
      }
      if (frost > 0 && hv > 0.65) {
        const f = Math.min(1, (hv - 0.65) * frost * 2.2);
        r = r * (1 - f) + 230 * f;
        g = g * (1 - f) + 244 * f;
        b = b * (1 - f) + 255 * f;
      }
      const o = i * 4;
      d[o] = Math.max(0, Math.min(255, r));
      d[o + 1] = Math.max(0, Math.min(255, g));
      d[o + 2] = Math.max(0, Math.min(255, b));
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildNormalMapTexture(hArr, size, strength = 5.0) {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x, y) => hArr[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const o = (y * size + x) * 4;
      d[o] = Math.round((nx * 0.5 + 0.5) * 255);
      d[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function buildDepthMapTexture(hArr, size) {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(hArr[i] * 255)));
    const o = i * 4;
    d[o] = d[o + 1] = d[o + 2] = v;
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function buildRoughnessTexture(field, size, minR, maxR) {
  const c = makeCanvas(size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const t = Math.max(0, Math.min(1, 1 - field.h[i] * 0.7 + field.crevice[i] * 0.5));
    const v = Math.round((minR + (maxR - minR) * t) * 255);
    const o = i * 4;
    d[o] = d[o + 1] = d[o + 2] = v;
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function createMaterialLibrary() {
  return {
    flagstone: new THREE.MeshStandardMaterial({ color: liftTintHex(0xd4ccc0), roughness: 0.85, metalness: 0.06 }),
    sandstone: new THREE.MeshStandardMaterial({ color: liftTintHex(0xe2d0b4), roughness: 0.85, metalness: 0.05 }),
    darkStone: new THREE.MeshStandardMaterial({ color: liftTintHex(0x8f99ad), roughness: 0.88, metalness: 0.08 }),
    wall:      new THREE.MeshStandardMaterial({ color: liftTintHex(0xc5cddb), roughness: 0.82, metalness: 0.08 }),
    trim:      new THREE.MeshStandardMaterial({ color: liftTintHex(0xd8e0ea), roughness: 0.65, metalness: 0.14 }),
    cliff:     new THREE.MeshStandardMaterial({ color: liftTintHex(0x7c8399), roughness: 0.92, metalness: 0.04 }),
    wood:      new THREE.MeshStandardMaterial({ color: liftTintHex(0xd09c6e), roughness: 0.84, metalness: 0.05 }),
    woodDark:  new THREE.MeshStandardMaterial({ color: liftTintHex(0x946644), roughness: 0.88, metalness: 0.06 }),
    cobble:    new THREE.MeshStandardMaterial({ color: liftTintHex(0xe0d8ca), roughness: 0.86, metalness: 0.05 }),
    terracotta:new THREE.MeshStandardMaterial({ color: liftTintHex(0xd27042), roughness: 0.78, metalness: 0.05 }),
    roof2:     new THREE.MeshStandardMaterial({ color: liftTintHex(0x9a5938), roughness: 0.82, metalness: 0.05 }),
    plaster:   new THREE.MeshStandardMaterial({ color: liftTintHex(0xf7f1e6), roughness: 0.9, metalness: 0.02 }),
    grass:     new THREE.MeshStandardMaterial({ color: liftTintHex(0x6ca858), roughness: 0.94, metalness: 0.02 }),
    mossPatch: new THREE.MeshStandardMaterial({ color: liftTintHex(0x5c9648, 0.2), roughness: 0.96, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    grassTuft: new THREE.MeshStandardMaterial({ color: 0x6ba64c, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide }),
    foliage:   new THREE.MeshStandardMaterial({ color: 0x4b8f44, roughness: 0.9, metalness: 0.02 }),
    foliage2:  new THREE.MeshStandardMaterial({ color: 0x67aa48, roughness: 0.9, metalness: 0.02 }),
    foliageAether: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5, roughness: 0.55 }),
    canvasTent:new THREE.MeshStandardMaterial({ color: 0xe6dcc5, roughness: 0.9, metalness: 0.02 }),
    carpetViolet: new THREE.MeshStandardMaterial({ color: 0x7c3aed, roughness: 0.82, metalness: 0.08 }),
    banner:    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.8, side: THREE.DoubleSide }),
    gold:      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.35, metalness: 0.74 }),
    brass:     new THREE.MeshStandardMaterial({ color: 0xdfb15b, roughness: 0.38, metalness: 0.7 }),
    copper:    new THREE.MeshStandardMaterial({ color: 0xc88242, roughness: 0.44, metalness: 0.66 }),
    iron:      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.46, metalness: 0.78 }),
    glassDome: new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x0369a1, emissiveIntensity: 0.25, transparent: true, opacity: 0.42, roughness: 0.14, metalness: 0.15, side: THREE.DoubleSide }),
    waterChannel: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, transparent: true, opacity: 0.88, roughness: 0.16, metalness: 0.1 }),
    riftViolet:new THREE.MeshStandardMaterial({ color: 0x7c3aed, emissive: 0x6d28d9, emissiveIntensity: 0.72, roughness: 0.28, metalness: 0.1 }),
    crystalCyan: new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x0ea5e9, emissiveIntensity: 1.35, roughness: 0.18, metalness: 0.2 }),
    crystalViolet: new THREE.MeshStandardMaterial({ color: 0xe9d5ff, emissive: 0x9333ea, emissiveIntensity: 1.35, roughness: 0.2, metalness: 0.2 }),
    flame:     new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf97316, emissiveIntensity: 2.0, roughness: 0.2 }),
    lavaGlow:  new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xea580c, emissiveIntensity: 1.6, roughness: 0.3 }),
    acidGreen: new THREE.MeshStandardMaterial({ color: 0x86efac, emissive: 0x22c55e, emissiveIntensity: 1.35, roughness: 0.25 }),
    gasCloud:  new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.85, transparent: true, opacity: 0.46 }),
    waterfall: new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.7, transparent: true, opacity: 0.72, roughness: 0.15, side: THREE.DoubleSide }),
    abyss:     new THREE.MeshStandardMaterial({ color: 0x1e2944, roughness: 0.94 }),
    mount:     new THREE.MeshStandardMaterial({ color: 0x6b7c85, roughness: 0.95 }),
    beaconIn:  new THREE.MeshStandardMaterial({ color: 0x6ee7b7, emissive: 0x10b981, emissiveIntensity: 1.5, transparent: true, opacity: 0.9 }),
    beaconOut: new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.5, transparent: true, opacity: 0.9 }),
    routeTube: new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 1.15, transparent: true, opacity: 0.85 }),
    awnings:   [0x2f6fb0, 0x6aa84f, 0xd9a441, 0xb5473a, 0xe8dcc0].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }))
  };
}

export class ShowcasePbrEngine {
  constructor(initialOpts = {}) {
    this.mats = createMaterialLibrary();
    this.cliffVariants = [
      this.mats.cliff,
      new THREE.MeshStandardMaterial({ color: liftTintHex(0x767d92), roughness: 0.93, metalness: 0.04 }),
      new THREE.MeshStandardMaterial({ color: liftTintHex(0x6e758b), roughness: 0.94, metalness: 0.05 }),
      new THREE.MeshStandardMaterial({ color: liftTintHex(0x82879b), roughness: 0.91, metalness: 0.04 })
    ];

    this.state = {
      theme: PBR_THEMES[initialOpts.theme] ? initialOpts.theme : 'classic',
      seed: Number(initialOpts.seed ?? 101),
      texSize: Number(initialOpts.texSize ?? 256),
      tileScale: Number(initialOpts.tileScale ?? 1.0),
      rockSize: Number(initialOpts.rockSize ?? 1.0),
      rockCrag: Number(initialOpts.rockCrag ?? 1.0),
      normalStrength: Number(initialOpts.normalStrength ?? 2.0),
      crackDepth: Number(initialOpts.crackDepth ?? 1.0),
      roughnessContrast: Number(initialOpts.roughnessContrast ?? 1.0),
      mossAmount: Number(initialOpts.mossAmount ?? 0.45),
      rockKind: initialOpts.rockKind || 'randomized',
      floorKind: initialOpts.floorKind || 'polygonal_pavers',
      viewMode: initialOpts.viewMode || 'pbr',
      texturesEnabled: initialOpts.texturesEnabled !== undefined ? Boolean(initialOpts.texturesEnabled) : true
    };

    this.activeTextures = [];
    this.scrollingNormals = [];
    this._previewMaps = null;
    this.rebuildTextures(this.state.theme, this.state.seed);
  }

  get hasCanvasSupport() {
    return typeof document !== 'undefined' && typeof document.createElement === 'function';
  }

  _allManagedMats() {
    return [...Object.values(this.mats), ...this.cliffVariants].filter((m) => m && !Array.isArray(m));
  }

  isCliffMaterial(m) {
    return this.cliffVariants.includes(m);
  }

  getRandomCliffMat(seedKey) {
    const idx = Math.floor(hash2D(seedKey, this.state.seed, 1024, 97) * this.cliffVariants.length);
    return this.cliffVariants[idx % this.cliffVariants.length];
  }

  _trackTex(t) {
    if (t) this.activeTextures.push(t);
    return t;
  }

  applyNormalScaleToAll() {
    const s = this.state.normalStrength;
    for (const m of this._allManagedMats()) {
      if (m.normalMap && m.normalScale) {
        const mult = this.isCliffMaterial(m)
          ? 1.15 + this.state.rockCrag * 0.55
          : m === this.mats.waterChannel || m === this.mats.waterfall
          ? 0.7
          : 1.0;
        m.normalScale.set(s * mult, s * mult);
      }
    }
  }

  setTexturesEnabled(enabled) {
    this.state.texturesEnabled = Boolean(enabled);
    this.applyViewMode(this.state.viewMode);
    return this.state.texturesEnabled;
  }

  applyViewMode(mode = 'pbr') {
    this.state.viewMode = ['pbr', 'depth', 'normal'].includes(mode) ? mode : 'pbr';
    const useTextures = this.state.texturesEnabled !== false;
    for (const m of this._allManagedMats()) {
      if (!m?.userData?.pbrMaps) continue;
      const pm = m.userData.pbrMaps;
      if (!useTextures) {
        m.map = null;
        m.normalMap = null;
        m.roughnessMap = null;
        m.color.setHex(pm.tint);
      } else if (pm.isAuxNormalOnly) {
        m.map = null;
        m.normalMap = pm.normalMap ?? null;
        m.roughnessMap = null;
        m.color.setHex(pm.tint);
      } else if (this.state.viewMode === 'depth' && pm.depthMap) {
        m.map = pm.depthMap;
        m.normalMap = null;
        m.roughnessMap = null;
        m.color.setHex(0xffffff);
      } else if (this.state.viewMode === 'normal' && pm.normalMap) {
        m.map = pm.normalMap;
        m.normalMap = null;
        m.roughnessMap = null;
        m.color.setHex(0xffffff);
      } else {
        m.map = pm.map ?? null;
        m.normalMap = pm.normalMap ?? null;
        m.roughnessMap = pm.roughnessMap ?? null;
        m.color.setHex(pm.tint);
      }
      m.needsUpdate = true;
    }
    this.applyNormalScaleToAll();
  }

  rebuildTextures(themeKey = this.state.theme, seed = this.state.seed, overrides = {}) {
    if (overrides.floorKind) this.state.floorKind = overrides.floorKind;
    if (overrides.rockKind) this.state.rockKind = overrides.rockKind;
    if (overrides.texSize) this.state.texSize = Number(overrides.texSize);
    if (overrides.crackDepth !== undefined) this.state.crackDepth = Number(overrides.crackDepth);
    if (overrides.roughnessContrast !== undefined) this.state.roughnessContrast = Number(overrides.roughnessContrast);
    if (overrides.mossAmount !== undefined) this.state.mossAmount = Number(overrides.mossAmount);
    if (overrides.normalStrength !== undefined) this.state.normalStrength = Number(overrides.normalStrength);

    this.state.theme = PBR_THEMES[themeKey] ? themeKey : 'classic';
    this.state.seed = Number(seed ?? this.state.seed);
    const theme = PBR_THEMES[this.state.theme];

    for (const tex of this.activeTextures) tex.dispose?.();
    this.activeTextures = [];
    this.scrollingNormals = [];

    const hasCanvas = this.hasCanvasSupport;
    if (!hasCanvas) {
      const assignFlat = (mat, cfg, mossScale = 1.0) => {
        const tint = liftTintHex(cfg.tint, mossScale >= 0 ? 0.36 : 0.25);
        mat.userData.pbrMaps = { map: null, normalMap: null, depthMap: null, roughnessMap: null, tint };
        mat.map = null;
        mat.normalMap = null;
        mat.roughnessMap = null;
        mat.color.setHex(tint);
        mat.needsUpdate = true;
      };
      assignFlat(this.mats.flagstone, theme.flagstone);
      assignFlat(this.mats.sandstone, theme.sandstone);
      assignFlat(this.mats.darkStone, theme.darkStone);
      assignFlat(this.mats.cobble, theme.cobble);
      for (const cMat of this.cliffVariants) assignFlat(cMat, theme.cliff);
      assignFlat(this.mats.wall, theme.wall);
      assignFlat(this.mats.trim, theme.wall);
      assignFlat(this.mats.wood, theme.wood);
      assignFlat(this.mats.woodDark, theme.woodDark);
      assignFlat(this.mats.terracotta, theme.terracotta);
      assignFlat(this.mats.plaster, theme.plaster);
      assignFlat(this.mats.grass, theme.grass);
      assignFlat(this.mats.mossPatch, { tint: 0x5c9648 });
      this.applyViewMode(this.state.viewMode);
      return null;
    }

    const S = this.state.texSize || 256;
    const fOpts = { crackDepth: this.state.crackDepth };
    const flagField = generateSurfaceHeightfield(this.state.floorKind, S, this.state.seed + 1, fOpts);
    const masonryField = generateSurfaceHeightfield(this.state.floorKind === 'ashlar' ? 'ashlar' : 'masonry', S, this.state.seed + 17, fOpts);
    const woodField = generateSurfaceHeightfield('wood', S, this.state.seed + 49, fOpts);
    const metalField = generateSurfaceHeightfield('metal', S, this.state.seed + 67, fOpts);
    const terraField = generateSurfaceHeightfield('terracotta', S, this.state.seed + 99, fOpts);
    const plasterField = generateSurfaceHeightfield('plaster', S, this.state.seed + 115, fOpts);
    const grassField = generateSurfaceHeightfield('grass', S, this.state.seed + 131, fOpts);
    const waterField = generateSurfaceHeightfield('water', S, this.state.seed + 147, fOpts);

    const rc = this.state.roughnessContrast;
    const clampR = (v) => Math.max(0.08, Math.min(0.99, v));

    const bindPBR = (mat, field, cfg, normStr, minR = 0.36, maxR = 0.96, seedOff = 0, allowOvergrowth = false) => {
      const midR = (minR + maxR) * 0.5;
      const half = (maxR - minR) * 0.5 * rc;
      const mossVal = allowOvergrowth ? this.state.mossAmount : 0;
      const map = this._trackTex(buildAlbedoTexture(field, S, cfg, this.state.seed + seedOff, mossVal));
      const normalMap = this._trackTex(buildNormalMapTexture(field.h, S, normStr));
      const depthMap = this._trackTex(buildDepthMapTexture(field.h, S));
      const roughnessMap = this._trackTex(buildRoughnessTexture(field, S, clampR(midR - half), clampR(midR + half)));
      const tint = liftTintHex(cfg.tint, 0.38);
      mat.userData.pbrMaps = { map, normalMap, depthMap, roughnessMap, tint };
      mat.map = map;
      mat.normalMap = normalMap;
      mat.roughnessMap = roughnessMap;
      mat.color.setHex(tint);
      mat.needsUpdate = true;
      return { map, normalMap, depthMap };
    };

    bindPBR(this.mats.flagstone, flagField, theme.flagstone, 6.8, 0.36, 0.96, 11, true);
    bindPBR(this.mats.sandstone, flagField, theme.sandstone, 6.4, 0.42, 0.96, 29, true);
    bindPBR(this.mats.darkStone, flagField, theme.darkStone, 7.0, 0.38, 0.96, 47, true);
    bindPBR(this.mats.cobble, flagField, theme.cobble, 7.0, 0.38, 0.96, 61, true);

    const cliffKindsPool = ['cliff_strata', 'cliff_basalt', 'cliff_granite', 'cliff_badlands', 'cliff_slate'];
    const cliffToneShifts = [0, -10, 10, -5];
    let previewRockMaps = null;
    this.cliffVariants.forEach((cMat, vi) => {
      const kindChoice = this.state.rockKind === 'randomized'
        ? cliffKindsPool[(vi + Math.floor(hash2D(vi, this.state.seed, 64, 19) * cliffKindsPool.length)) % cliffKindsPool.length]
        : this.state.rockKind;
      const cField = generateSurfaceHeightfield(kindChoice, S, this.state.seed + 33 + vi * 59, fOpts);
      const sh = cliffToneShifts[vi % cliffToneShifts.length];
      const cCfg = {
        ...theme.cliff,
        base: theme.cliff.base.map((v) => Math.max(24, Math.min(242, v + sh))),
        grout: theme.cliff.grout.map((v) => Math.max(16, Math.min(220, v + Math.round(sh * 0.5))))
      };
      const maps = bindPBR(cMat, cField, cCfg, 8.8, 0.52, 0.98, 100 + vi * 37, true);
      if (vi === 0) previewRockMaps = maps;
    });
    this._previewMaps = previewRockMaps;

    bindPBR(this.mats.wall, masonryField, theme.wall, 6.8, 0.4, 0.96, 73, true);
    bindPBR(this.mats.trim, masonryField, theme.wall, 5.2, 0.34, 0.86, 89, false);
    bindPBR(this.mats.wood, woodField, theme.wood, 5.8, 0.55, 0.94, 131, false);
    bindPBR(this.mats.woodDark, woodField, theme.woodDark, 5.8, 0.6, 0.96, 149, false);
    bindPBR(this.mats.terracotta, terraField, theme.terracotta, 6.4, 0.48, 0.92, 163, false);
    bindPBR(this.mats.plaster, plasterField, theme.plaster, 3.6, 0.72, 0.96, 179, false);
    bindPBR(this.mats.grass, grassField, theme.grass, 5.4, 0.76, 0.98, 197, false);
    bindPBR(this.mats.mossPatch, grassField, { base: [64, 114, 52], grout: [36, 70, 30], tint: 0x5c9648 }, 6.0, 0.82, 0.98, 211, false);

    const metalNorm = this._trackTex(buildNormalMapTexture(metalField.h, S, 4.2));
    for (const m of [this.mats.gold, this.mats.brass, this.mats.copper, this.mats.iron]) {
      if (m.userData.baseTint === undefined) m.userData.baseTint = m.color.getHex();
      m.userData.pbrMaps = { map: null, normalMap: metalNorm, depthMap: null, roughnessMap: null, tint: m.userData.baseTint, isAuxNormalOnly: true };
      m.normalMap = metalNorm;
      m.needsUpdate = true;
    }

    const waterNorm = this._trackTex(buildNormalMapTexture(waterField.h, S, 3.8));
    if (waterNorm) this.scrollingNormals.push(waterNorm);
    for (const m of [this.mats.waterChannel, this.mats.waterfall, this.mats.riftViolet, this.mats.lavaGlow, this.mats.acidGreen]) {
      if (m.userData.baseTint === undefined) m.userData.baseTint = m.color.getHex();
      m.userData.pbrMaps = { map: null, normalMap: waterNorm, depthMap: null, roughnessMap: null, tint: m.userData.baseTint, isAuxNormalOnly: true };
      m.normalMap = waterNorm;
      m.needsUpdate = true;
    }

    this.applyViewMode(this.state.viewMode);
    return previewRockMaps;
  }

  getMaterialTileMeters(mat) {
    if (!mat || Array.isArray(mat)) return 0;
    const M = this.mats;
    const ts = this.state.tileScale || 1.0;
    const rs = this.state.rockSize || 1.0;
    if (mat === M.flagstone || mat === M.sandstone || mat === M.darkStone) return 4.0 * ts;
    if (mat === M.wall || mat === M.trim) return 3.6 * ts;
    if (this.isCliffMaterial(mat)) return 5.8 * ts * rs;
    if (mat === M.wood || mat === M.woodDark) return 3.0 * ts;
    if (mat === M.cobble) return 5.0 * ts;
    if (mat === M.terracotta || mat === M.roof2) return 3.2 * ts;
    if (mat === M.plaster || mat === M.canvasTent) return 4.5 * ts;
    if (mat === M.grass || mat === M.mossPatch || mat === M.foliage || mat === M.foliage2) return 6.0 * ts;
    if (mat === M.brass || mat === M.copper || mat === M.gold || mat === M.iron) return 3.0 * ts;
    if (mat === M.waterChannel || mat === M.waterfall || mat === M.riftViolet || mat === M.lavaGlow || mat === M.acidGreen) return 5.0 * ts;
    return 0;
  }

  applyWorldSpaceUVs(root, sharedBoxGeo = null) {
    if (!root) return;
    root.updateMatrixWorld(true);
    const clonedBoxCache = new Map();
    const getUnitBoxClone = () => {
      // Cache one cloned BoxGeometry per unique non-1 scale key to avoid 4000 unique buffer copies on 16-room floors
      const geo = new THREE.BoxGeometry(1, 1, 1);
      geo.userData.isClonedBoxUV = true;
      return geo;
    };

    root.traverse((obj) => {
      if (!obj.isMesh || obj.isInstancedMesh || !obj.geometry) return;
      const tileMeters = this.getMaterialTileMeters(obj.material);
      if (!tileMeters) return;

      const sx = Math.abs(obj.scale.x) || 1;
      const sy = Math.abs(obj.scale.y) || 1;
      const sz = Math.abs(obj.scale.z) || 1;

      if (sharedBoxGeo && obj.geometry === sharedBoxGeo) {
        const key = `${sx.toFixed(2)}_${sy.toFixed(2)}_${sz.toFixed(2)}_${tileMeters.toFixed(2)}`;
        let cached = clonedBoxCache.get(key);
        if (!cached) {
          cached = getUnitBoxClone();
          const pos = cached.attributes.position;
          const norm = cached.attributes.normal;
          const uv = cached.attributes.uv;
          for (let i = 0; i < pos.count; i++) {
            const nx = Math.abs(norm.getX(i));
            const ny = Math.abs(norm.getY(i));
            const nz = Math.abs(norm.getZ(i));
            const lx = pos.getX(i) * sx;
            const ly = pos.getY(i) * sy;
            const lz = pos.getZ(i) * sz;
            if (ny >= nx && ny >= nz) uv.setXY(i, lx / tileMeters, lz / tileMeters);
            else if (nx >= ny && nx >= nz) uv.setXY(i, lz / tileMeters, ly / tileMeters);
            else uv.setXY(i, lx / tileMeters, ly / tileMeters);
          }
          uv.needsUpdate = true;
          clonedBoxCache.set(key, cached);
        }
        obj.geometry = cached;
        return;
      }

      const geo = obj.geometry;
      const pos = geo.attributes.position;
      const norm = geo.attributes.normal;
      const uv = geo.attributes.uv;
      if (!pos || !norm || !uv) return;

      const isCylOrCone = geo.type === 'CylinderGeometry' || geo.type === 'ConeGeometry';
      if (isCylOrCone) {
        const params = geo.parameters || {};
        const rMax = Math.max(params.radiusTop || 0, params.radiusBottom || 0, params.radius || 0.5) * Math.max(sx, sz);
        const uMult = Math.max(1.0, 2 * Math.PI * rMax) / tileMeters;
        for (let i = 0; i < pos.count; i++) {
          if (Math.abs(norm.getY(i)) > 0.65) {
            uv.setXY(i, (pos.getX(i) * sx) / tileMeters, (pos.getZ(i) * sz) / tileMeters);
          } else {
            const ang = Math.atan2(pos.getZ(i), pos.getX(i)) / (Math.PI * 2) + 0.5;
            uv.setXY(i, ang * uMult, (pos.getY(i) * sy) / tileMeters);
          }
        }
      } else {
        for (let i = 0; i < pos.count; i++) {
          const nx = Math.abs(norm.getX(i));
          const ny = Math.abs(norm.getY(i));
          const nz = Math.abs(norm.getZ(i));
          const lx = pos.getX(i) * sx;
          const ly = pos.getY(i) * sy;
          const lz = pos.getZ(i) * sz;
          if (ny >= nx && ny >= nz) uv.setXY(i, lx / tileMeters, lz / tileMeters);
          else if (nx >= ny && nx >= nz) uv.setXY(i, lz / tileMeters, ly / tileMeters);
          else uv.setXY(i, lx / tileMeters, ly / tileMeters);
        }
      }
      uv.needsUpdate = true;
    });
  }

  updateScrollingNormals(t) {
    for (let i = 0; i < this.scrollingNormals.length; i++) {
      this.scrollingNormals[i].offset.y = (t * 0.14) % 1;
      this.scrollingNormals[i].offset.x = (t * 0.04) % 1;
    }
  }

  dispose() {
    for (const tex of this.activeTextures) tex.dispose?.();
    this.activeTextures = [];
    this.scrollingNormals = [];
    for (const m of this._allManagedMats()) m.dispose?.();
  }
}
