import * as THREE from 'three';

export const sharedAssets = new Set();

export function registerShared(asset) {
  sharedAssets.add(asset);
  return asset;
}

export function disposeGroup(group, skipSet = sharedAssets) {
  for (let i = group.children.length - 1; i >= 0; i--) {
    const obj = group.children[i];
    obj.traverse((child) => {
      if (child.geometry && !skipSet.has(child.geometry)) {
        child.geometry.dispose();
      }
      if (child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (!skipSet.has(m)) m.dispose();
        }
      }
    });
    group.remove(obj);
  }
}

export function getPerfSnapshot(renderer) {
  return {
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures
  };
}

function createStripeTexture(pattern = 'diagonal', repeatX = 3, repeatY = 2) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let isBright = false;
      if (pattern === 'horizontal') {
        isBright = (y % 16) < 8;
      } else if (pattern === 'chevron') {
        const foldX = x < size / 2 ? x : size - 1 - x;
        isBright = ((foldX + y) % 16) < 8;
      } else {
        // Bold diagonal hazard stripes
        isBright = ((x + y) % 16) < 8;
      }
      const idx = (y * size + x) * 4;
      const v = isBright ? 255 : 22;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = isBright ? 255 : 30;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registerShared(tex);
}

export const SHARED_TEXTURES = {
  enemyStripeDiagonal: createStripeTexture('diagonal', 3, 2),
  enemyStripeHorizontal: createStripeTexture('horizontal', 1, 3),
  enemyStripeChevron: createStripeTexture('chevron', 3, 2)
};

function createFacingChevronGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.24);
  shape.lineTo(-0.17, 0.06);
  shape.lineTo(0.17, 0.06);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return registerShared(geo);
}

// Shared unit & tile geometries
export const SHARED_GEOS = {
  unitCapsuleStandard: registerShared(new THREE.CapsuleGeometry(0.44, 0.9, 6, 12)),
  unitCapsuleArchon: registerShared(new THREE.CapsuleGeometry(0.52, 1.15, 6, 12)),
  unitBaseRing: registerShared(new THREE.RingGeometry(0.58, 0.72, 24)),
  enemyBaseRing: registerShared(new THREE.RingGeometry(0.58, 0.76, 6)),
  archonCrownRing: registerShared(new THREE.TorusGeometry(0.46, 0.055, 8, 6)),
  unitActiveRing: registerShared(new THREE.RingGeometry(0.76, 0.88, 32)),
  unitStatusRing: registerShared(new THREE.RingGeometry(0.92, 1.08, 32)),
  tilePlane: registerShared(new THREE.PlaneGeometry(1.82, 1.82)),
  visorPlateStandard: registerShared(new THREE.CylinderGeometry(0.455, 0.455, 0.22, 12, 1, true, -Math.PI * 0.32, Math.PI * 0.64)),
  visorPlateArchon: registerShared(new THREE.CylinderGeometry(0.535, 0.535, 0.26, 12, 1, true, -Math.PI * 0.34, Math.PI * 0.68)),
  eyeOrbStandard: registerShared(new THREE.SphereGeometry(0.052, 8, 8)),
  eyeSlitEnemy: registerShared(new THREE.BoxGeometry(0.14, 0.045, 0.05)),
  eyeMonoLens: registerShared(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 10).rotateX(Math.PI / 2)),
  visorBrowCrest: registerShared(new THREE.BoxGeometry(0.34, 0.065, 0.12)),
  visorVerticalT: registerShared(new THREE.BoxGeometry(0.065, 0.22, 0.06)),
  jawGuard: registerShared(new THREE.BoxGeometry(0.28, 0.11, 0.14)),
  browFin: registerShared(new THREE.BoxGeometry(0.05, 0.16, 0.16)),
  dummyMaskPlate: registerShared(new THREE.CylinderGeometry(0.458, 0.458, 0.34, 12, 1, true, -Math.PI * 0.28, Math.PI * 0.56)),
  dummyTargetRing: registerShared(new THREE.RingGeometry(0.085, 0.135, 16)),
  dummyCrossBar: registerShared(new THREE.BoxGeometry(0.26, 0.032, 0.03)),
  facingChevron: createFacingChevronGeo()
};

export const SHARED_MATS = {
  radiantRing: registerShared(new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })),
  enemyRing: registerShared(new THREE.MeshBasicMaterial({ color: 0xe879f9, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })),
  archonCrown: registerShared(new THREE.MeshStandardMaterial({ color: 0x1e1b4b, emissive: 0xd946ef, emissiveIntensity: 0.6, roughness: 0.25, metalness: 0.8 })),
  activeRing: registerShared(new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })),
  visorDarkSteel: registerShared(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.32, metalness: 0.65, side: THREE.DoubleSide })),
  visorGoggleFrame: registerShared(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.55, side: THREE.DoubleSide })),
  visorCrestGold: registerShared(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb45309, emissiveIntensity: 0.35, roughness: 0.28, metalness: 0.7 })),
  eyeRadiantCyan: registerShared(new THREE.MeshBasicMaterial({ color: 0x7dd3fc })),
  eyeRadiantGold: registerShared(new THREE.MeshBasicMaterial({ color: 0xfde047 })),
  eyeRadiantAmber: registerShared(new THREE.MeshBasicMaterial({ color: 0xfb923c })),
  eyeRadiantViolet: registerShared(new THREE.MeshBasicMaterial({ color: 0xc4b5fd })),
  eyeRadiantEmerald: registerShared(new THREE.MeshBasicMaterial({ color: 0x6ee7b7 })),
  eyeEnemyRed: registerShared(new THREE.MeshBasicMaterial({ color: 0xf87171 })),
  eyeEnemyMagenta: registerShared(new THREE.MeshBasicMaterial({ color: 0xf472b6 })),
  eyeArchonGold: registerShared(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
  dummyMaskWood: registerShared(new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85, metalness: 0.08, side: THREE.DoubleSide })),
  dummyTargetRed: registerShared(new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })),
  radiantChevron: registerShared(new THREE.MeshBasicMaterial({ color: 0x7dd3fc, side: THREE.DoubleSide })),
  enemyChevron: registerShared(new THREE.MeshBasicMaterial({ color: 0xf0abfc, side: THREE.DoubleSide }))
};
