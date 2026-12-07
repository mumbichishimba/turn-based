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

// Shared unit & tile geometries
export const SHARED_GEOS = {
  unitCapsuleStandard: registerShared(new THREE.CapsuleGeometry(0.44, 0.9, 6, 12)),
  unitCapsuleArchon: registerShared(new THREE.CapsuleGeometry(0.52, 1.15, 6, 12)),
  unitBaseRing: registerShared(new THREE.RingGeometry(0.58, 0.72, 24)),
  enemyBaseRing: registerShared(new THREE.RingGeometry(0.58, 0.76, 6)),
  archonCrownRing: registerShared(new THREE.TorusGeometry(0.46, 0.055, 8, 6)),
  unitActiveRing: registerShared(new THREE.RingGeometry(0.76, 0.88, 32)),
  unitStatusRing: registerShared(new THREE.RingGeometry(0.92, 1.08, 32)),
  tilePlane: registerShared(new THREE.PlaneGeometry(1.82, 1.82))
};

export const SHARED_MATS = {
  radiantRing: registerShared(new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })),
  enemyRing: registerShared(new THREE.MeshBasicMaterial({ color: 0xe879f9, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })),
  archonCrown: registerShared(new THREE.MeshStandardMaterial({ color: 0x1e1b4b, emissive: 0xd946ef, emissiveIntensity: 0.6, roughness: 0.25, metalness: 0.8 })),
  activeRing: registerShared(new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }))
};
