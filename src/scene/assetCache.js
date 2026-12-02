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

// Shared unit & tile geometries
export const SHARED_GEOS = {
  unitCapsuleStandard: registerShared(new THREE.CapsuleGeometry(0.44, 0.9, 6, 12)),
  unitCapsuleArchon: registerShared(new THREE.CapsuleGeometry(0.52, 1.15, 6, 12)),
  unitBaseRing: registerShared(new THREE.RingGeometry(0.58, 0.72, 24)),
  unitActiveRing: registerShared(new THREE.RingGeometry(0.76, 0.88, 32)),
  tilePlane: registerShared(new THREE.PlaneGeometry(1.82, 1.82))
};

export const SHARED_MATS = {
  radiantRing: registerShared(new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })),
  enemyRing: registerShared(new THREE.MeshBasicMaterial({ color: 0xe879f9, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })),
  activeRing: registerShared(new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }))
};
