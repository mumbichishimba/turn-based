import * as THREE from 'three';
import { ELEVATION_HEIGHT } from '../battle/gridManager.js';

const _dummy = new THREE.Object3D();

/**
 * Disposes all geometries and materials inside a Three.js Group.
 */
export function disposeGroup(group) {
  if (!group) return;
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    if (child.children && child.children.length > 0) {
      disposeGroup(child);
    }
    child.geometry?.dispose();
    if (Array.isArray(child.material)) {
      child.material.forEach((m) => m.dispose());
    } else {
      child.material?.dispose();
    }
  }
}

/**
 * Builds instanced stone jamb/pillar doorway frames at multi-portal thresholds
 * (1 single InstancedMesh draw call for all portal pillars on the floor).
 */
export function buildPortalFrames(grid, edges) {
  if (!grid || !edges || !edges.length) return null;

  const pillars = [];
  const ts = grid.tileSize;
  const seen = new Set();

  for (const edge of edges) {
    if (!edge.portals || !edge.portals.length) continue;
    for (const p of edge.portals) {
      const anchors = p.frameAnchors || [];
      for (const a of anchors) {
        const key = `${a.x},${a.y}`;
        if (seen.has(key) || !grid.inBounds(a.x, a.y) || grid.cells[a.x][a.y].isVoid) continue;
        seen.add(key);
        const elevY = grid.getElevation(a.x, a.y) * ELEVATION_HEIGHT;
        pillars.push({
          wx: (a.x + 0.5) * ts,
          wy: elevY + 1.35,
          wz: (a.y + 0.5) * ts
        });
      }
    }
  }

  if (pillars.length === 0) return null;

  const geo = new THREE.BoxGeometry(ts * 0.28, 2.7, ts * 0.28);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.72,
    metalness: 0.22
  });
  const inst = new THREE.InstancedMesh(geo, mat, pillars.length);
  inst.castShadow = true;
  inst.receiveShadow = true;
  inst.frustumCulled = false;

  _dummy.rotation.set(0, 0, 0);
  _dummy.scale.set(1, 1, 1);
  pillars.forEach((p, idx) => {
    _dummy.position.set(p.wx, p.wy, p.wz);
    _dummy.updateMatrix();
    inst.setMatrixAt(idx, _dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  grid.geometryGroup.add(inst);
  return inst;
}
