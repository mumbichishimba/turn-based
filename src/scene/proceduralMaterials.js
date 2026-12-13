import * as THREE from 'three';
import { registerShared } from './assetCache.js';

function createFallbackNoiseTexture(baseRgb, variance, repeat = 4) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const hash = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      const edge = x % 16 === 0 || y % 16 === 0;
      const delta = edge ? -variance : ((hash % (variance * 2)) - variance * 0.5);
      data[idx] = Math.max(0, Math.min(255, Math.round(baseRgb[0] + delta)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(baseRgb[1] + delta)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(baseRgb[2] + delta)));
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registerShared(tex);
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function createFlagstoneTexture(repeatX = 2, repeatY = 2) {
  const c = makeCanvas(256, 256);
  if (!c) return createFallbackNoiseTexture([178, 188, 200], 18, repeatX);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) {
    const off = (r % 2) * 32;
    for (let col = -1; col <= 4; col++) {
      const x = col * 64 + off;
      const y = r * 64;
      const hash = ((r * 31 + (col + 4) * 17) * 2654435761) >>> 0;
      const s = 168 + (hash % 34);
      ctx.fillStyle = `rgb(${s}, ${s + 6}, ${s + 12})`;
      ctx.fillRect(x + 3, y + 3, 58, 58);
      for (let i = 0; i < 12; i++) {
        const sh = (hash + i * 977) >>> 0;
        ctx.fillStyle = (sh % 100) > 84 ? 'rgba(86, 148, 118, 0.28)' : 'rgba(45, 58, 78, 0.16)';
        ctx.fillRect(x + 4 + (sh % 52), y + 4 + ((sh >> 4) % 52), 3, 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return registerShared(tex);
}

export function createWallTexture(repeatX = 2, repeatY = 1.5) {
  const c = makeCanvas(256, 256);
  if (!c) return createFallbackNoiseTexture([182, 192, 204], 20, repeatX);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5a6a80';
  ctx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++) {
    const y = r * 42.6;
    const off = (r % 2) * 30;
    for (let col = -1; col < 5; col++) {
      const hash = ((r * 41 + (col + 2) * 23) * 2654435761) >>> 0;
      const s = 172 + (hash % 34);
      ctx.fillStyle = `rgb(${s}, ${s + 5}, ${s + 10})`;
      ctx.fillRect(col * 64 + off + 2, y + 2, 60, 38);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return registerShared(tex);
}

export function createWoodTexture(repeatX = 2, repeatY = 2) {
  const c = makeCanvas(256, 256);
  if (!c) return createFallbackNoiseTexture([196, 146, 102], 20, repeatX);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b48054';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const v = 184 + ((y * 5) % 34);
    ctx.fillStyle = `rgb(${v}, ${Math.floor(v * 0.74)}, ${Math.floor(v * 0.5)})`;
    ctx.fillRect(0, y + 1, 256, 30);
    ctx.fillStyle = 'rgba(68, 42, 22, 0.34)';
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return registerShared(tex);
}

export function createSandstoneTexture(repeatX = 3, repeatY = 3) {
  const c = makeCanvas(256, 256);
  if (!c) return createFallbackNoiseTexture([208, 198, 182], 18, repeatX);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8cfd8';
  ctx.fillRect(0, 0, 256, 256);
  const tile = 64;
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      const shade = 196 + ((x * 7 + y * 13) % 30);
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return registerShared(tex);
}

export const ENV_TEXTURES = {
  flagstone: createFlagstoneTexture(1, 1),
  flagstoneTiled: createFlagstoneTexture(4, 4),
  wall: createWallTexture(1, 1),
  wallTiled: createWallTexture(2, 1.5),
  wood: createWoodTexture(1, 1),
  sandstone: createSandstoneTexture(2, 2),
  cobble: createSandstoneTexture(3, 3)
};

export function getTextureForKind(kind) {
  if (kind === 'flagstone') return ENV_TEXTURES.flagstone;
  if (kind === 'flagstoneTiled') return ENV_TEXTURES.flagstoneTiled;
  if (kind === 'wall') return ENV_TEXTURES.wallTiled;
  if (kind === 'wood') return ENV_TEXTURES.wood;
  if (kind === 'sandstone') return ENV_TEXTURES.sandstone;
  if (kind === 'cobble') return ENV_TEXTURES.cobble;
  return null;
}

export const ENV_MATS = {
  flagstone: registerShared(new THREE.MeshStandardMaterial({
    map: ENV_TEXTURES.flagstoneTiled,
    bumpMap: ENV_TEXTURES.flagstoneTiled,
    bumpScale: 0.14,
    color: 0xf1f5f9,
    roughness: 0.82,
    metalness: 0.06
  })),
  sandstone: registerShared(new THREE.MeshStandardMaterial({
    map: ENV_TEXTURES.sandstone,
    bumpMap: ENV_TEXTURES.sandstone,
    bumpScale: 0.12,
    color: 0xf5e8d0,
    roughness: 0.84,
    metalness: 0.04
  })),
  darkStone: registerShared(new THREE.MeshStandardMaterial({
    map: ENV_TEXTURES.flagstoneTiled,
    bumpMap: ENV_TEXTURES.flagstoneTiled,
    bumpScale: 0.14,
    color: 0xcbd5e1,
    roughness: 0.86,
    metalness: 0.08
  })),
  cliff: registerShared(new THREE.MeshStandardMaterial({
    color: 0xadb8c8,
    roughness: 0.92,
    metalness: 0.04
  })),
  wall: registerShared(new THREE.MeshStandardMaterial({
    map: ENV_TEXTURES.wallTiled,
    bumpMap: ENV_TEXTURES.wallTiled,
    bumpScale: 0.18,
    color: 0xe2e8f0,
    roughness: 0.84,
    metalness: 0.08
  })),
  trim: registerShared(new THREE.MeshStandardMaterial({
    color: 0xf8f6f0,
    roughness: 0.72,
    metalness: 0.1
  })),
  wood: registerShared(new THREE.MeshStandardMaterial({
    map: ENV_TEXTURES.wood,
    bumpMap: ENV_TEXTURES.wood,
    bumpScale: 0.08,
    color: 0xefc396,
    roughness: 0.82,
    metalness: 0.04
  })),
  woodDark: registerShared(new THREE.MeshStandardMaterial({
    map: ENV_TEXTURES.wood,
    color: 0xc99668,
    roughness: 0.86,
    metalness: 0.05
  })),
  canvasTent: registerShared(new THREE.MeshStandardMaterial({
    color: 0xe6dcc5,
    roughness: 0.9,
    metalness: 0.02
  })),
  brass: registerShared(new THREE.MeshStandardMaterial({
    color: 0xc59b43,
    roughness: 0.34,
    metalness: 0.76
  })),
  copper: registerShared(new THREE.MeshStandardMaterial({
    color: 0xb87333,
    roughness: 0.38,
    metalness: 0.72
  })),
  gold: registerShared(new THREE.MeshStandardMaterial({
    color: 0xf5c976,
    roughness: 0.3,
    metalness: 0.82
  })),
  carpetViolet: registerShared(new THREE.MeshStandardMaterial({
    color: 0x6d28d9,
    roughness: 0.85,
    metalness: 0.05
  })),
  riftViolet: registerShared(new THREE.MeshStandardMaterial({
    color: 0xd8b4fe,
    emissive: 0xa855f7,
    emissiveIntensity: 1.5,
    roughness: 0.2
  })),
  crystalCyan: registerShared(new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.45,
    roughness: 0.16,
    metalness: 0.15
  })),
  crystalViolet: registerShared(new THREE.MeshStandardMaterial({
    color: 0xe9d5ff,
    emissive: 0x9333ea,
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.15
  })),
  waterChannel: registerShared(new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.85,
    roughness: 0.15
  })),
  waterfall: registerShared(new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.76,
    roughness: 0.18,
    side: THREE.DoubleSide
  })),
  flame: registerShared(new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf97316,
    emissiveIntensity: 1.8,
    roughness: 0.2
  })),
  acidGreen: registerShared(new THREE.MeshStandardMaterial({
    color: 0x84cc16,
    emissive: 0x4d7c0f,
    emissiveIntensity: 1.35,
    transparent: true,
    opacity: 0.88,
    roughness: 0.2
  })),
  lavaGlow: registerShared(new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    emissive: 0xea580c,
    emissiveIntensity: 1.65,
    roughness: 0.3
  })),
  glassDome: registerShared(new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    emissive: 0x0891b2,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.42,
    roughness: 0.12,
    metalness: 0.25,
    side: THREE.DoubleSide
  })),
  terracotta: registerShared(new THREE.MeshStandardMaterial({ color: 0xb4532a, roughness: 0.78, metalness: 0.05 })),
  plaster: registerShared(new THREE.MeshStandardMaterial({ color: 0xefe7d6, roughness: 0.86, metalness: 0.02 })),
  cobble: registerShared(new THREE.MeshStandardMaterial({
    map: ENV_TEXTURES.cobble,
    bumpMap: ENV_TEXTURES.cobble,
    bumpScale: 0.1,
    color: 0xcbc2b0,
    roughness: 0.82,
    metalness: 0.04
  })),
  grass: registerShared(new THREE.MeshStandardMaterial({ color: 0x4d7c3f, roughness: 0.9, metalness: 0.02 })),
  foliage: registerShared(new THREE.MeshStandardMaterial({ color: 0x3f7d3a, roughness: 0.84, metalness: 0.02 })),
  foliageAether: registerShared(new THREE.MeshStandardMaterial({
    color: 0x5eead4,
    emissive: 0x0d9488,
    emissiveIntensity: 0.72,
    roughness: 0.45
  })),
  bannerRed: registerShared(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.75, side: THREE.DoubleSide })),
  bannerBlue: registerShared(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.75, side: THREE.DoubleSide })),
  steelBlade: registerShared(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.88 })),
  iron: registerShared(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.78 }))
};

export function createBrazierProp(x, y, z, { withLight = false, animatedProps = null } = {}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.32, 0.75, 8), ENV_MATS.iron);
  bowl.position.y = 0.38;
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  g.add(bowl);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.78, 7),
    new THREE.MeshBasicMaterial({ color: 0xff8c1a })
  );
  flame.position.y = 0.98;
  g.add(flame);

  let light = null;
  if (withLight) {
    light = new THREE.PointLight(0xff7b1c, 2.2, 16, 1.5);
    light.position.set(0, 1.6, 0);
    g.add(light);
  }

  const phase = (x * 0.7 + z * 1.1) % 6.28;
  if (animatedProps) {
    animatedProps.push({
      update: (elapsed) => {
        const s = 0.9 + Math.sin(elapsed * 8.5 + phase) * 0.18;
        flame.scale.set(1, s, 1);
        if (light) light.intensity = 2.0 + Math.sin(elapsed * 7.2 + phase) * 0.45;
      }
    });
  }
  return g;
}

export function createAetherCrystalProp(x, y, z, { scale = 1, violet = false, withLight = false, animatedProps = null } = {}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const mat = violet ? ENV_MATS.crystalViolet : ENV_MATS.crystalCyan;

  const mainCry = new THREE.Mesh(new THREE.OctahedronGeometry(0.45 * scale, 0), mat);
  mainCry.scale.set(0.7, 1.85, 0.7);
  mainCry.position.y = 1.05 * scale;
  g.add(mainCry);

  const shardA = new THREE.Mesh(new THREE.OctahedronGeometry(0.24 * scale, 0), mat);
  shardA.scale.set(0.6, 1.5, 0.6);
  shardA.position.set(0.32 * scale, 0.6 * scale, 0.18 * scale);
  shardA.rotation.z = -0.35;
  g.add(shardA);

  const shardB = new THREE.Mesh(new THREE.OctahedronGeometry(0.22 * scale, 0), mat);
  shardB.scale.set(0.6, 1.4, 0.6);
  shardB.position.set(-0.28 * scale, 0.55 * scale, -0.22 * scale);
  shardB.rotation.z = 0.4;
  g.add(shardB);

  if (withLight) {
    const light = new THREE.PointLight(violet ? 0xa855f7 : 0x38bdf8, 1.5, 11, 1.6);
    light.position.y = 1.3 * scale;
    g.add(light);
  }

  const phase = (x * 1.3 + z * 0.9) % 6.28;
  if (animatedProps) {
    animatedProps.push({
      update: (elapsed) => {
        mainCry.rotation.y = elapsed * 0.8 + phase;
        mainCry.position.y = 1.05 * scale + Math.sin(elapsed * 2.2 + phase) * 0.1;
      }
    });
  }
  return g;
}

export function createRuinedArchwayProp(x, y, z, rotY = 0, span = 5.4, height = 4.4) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const half = span * 0.42;
  const p1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, height, 1.1), ENV_MATS.wall);
  p1.position.set(-half, height * 0.5, 0);
  const p2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, height * 0.92, 1.1), ENV_MATS.wall);
  p2.position.set(half, height * 0.46, 0);
  const top = new THREE.Mesh(new THREE.BoxGeometry(span, 0.85, 1.15), ENV_MATS.wall);
  top.position.set(0, height, 0);
  for (const m of [p1, p2, top]) {
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

export function createHeraldicBannerProp(x, y, z, rotY = 0, isBlue = false) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 2.2),
    isBlue ? ENV_MATS.bannerBlue : ENV_MATS.bannerRed
  );
  const trim = new THREE.Mesh(
    new THREE.PlaneGeometry(0.97, 0.16),
    ENV_MATS.gold
  );
  trim.position.y = -0.96;
  cloth.add(trim);
  g.add(cloth);
  return g;
}

export function createRisingMistField({
  xMin = 0,
  xMax = 20,
  zMin = 0,
  zMax = 20,
  yMin = -1.8,
  yMax = 2.0,
  count = 90,
  colorHex = 0x67e8f9,
  animatedProps = null
} = {}) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const h = ((i * 2654435761) >>> 0) / 4294967295;
    const h2 = (((i + 17) * 1597334677) >>> 0) / 4294967295;
    const h3 = (((i + 53) * 2246822519) >>> 0) / 4294967295;
    pos[i * 3] = xMin + h * (xMax - xMin);
    pos[i * 3 + 1] = yMin + h2 * (yMax - yMin);
    pos[i * 3 + 2] = zMin + h3 * (zMax - zMin);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: colorHex,
    size: 0.24,
    transparent: true,
    opacity: 0.52,
    depthWrite: false
  });
  const pts = new THREE.Points(geo, mat);
  if (animatedProps) {
    let lastElapsed = 0;
    animatedProps.push({
      update: (elapsed) => {
        const dt = Math.min(0.1, Math.max(0.001, elapsed - lastElapsed));
        lastElapsed = elapsed;
        const attr = geo.getAttribute('position');
        for (let i = 0; i < count; i++) {
          let y = attr.getY(i) + dt * 0.45;
          if (y > yMax) y = yMin;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      }
    });
  }
  return pts;
}

export function createWaterfallRibbonProp(x, yTop, z, dropHeight = 6.0, width = 2.6, rotY = 0, animatedProps = null) {
  const g = new THREE.Group();
  g.position.set(x, yTop, z);
  g.rotation.y = rotY;
  const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(width, dropHeight), ENV_MATS.waterfall);
  ribbon.position.y = -dropHeight * 0.5;
  g.add(ribbon);

  const foam = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.55, width * 0.72, 0.25, 16), ENV_MATS.waterfall);
  foam.position.y = -dropHeight + 0.1;
  g.add(foam);

  if (animatedProps) {
    animatedProps.push({
      update: (elapsed) => {
        foam.scale.setScalar(0.92 + Math.sin(elapsed * 4.5) * 0.08);
      }
    });
  }
  return g;
}
