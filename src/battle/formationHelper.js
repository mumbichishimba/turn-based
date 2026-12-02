import * as THREE from 'three';
import { CoverType } from './gridManager.js';

export const FORMATIONS = Object.freeze({
  PLAYER_DIAMOND: [
    { r:  0.0, f:  0.0 }, // Leader
    { r: -1.0, f: -1.0 }, // Left flank
    { r:  1.0, f: -1.0 }, // Right flank
    { r:  0.0, f: -2.0 }  // Rear guard
  ],
  PLAYER_WEDGE: [
    { r:  0.0, f:  0.0 },
    { r: -1.0, f: -0.9 },
    { r:  1.0, f: -0.9 },
    { r: -1.0, f: -1.9 }
  ],
  POD_3: [
    { r:  0.0, f:  0.0 },
    { r: -1.0, f: -1.1 },
    { r:  1.0, f: -1.1 }
  ],
  POD_4: [
    { r: -0.6, f:  0.0 },
    { r:  0.6, f:  0.0 },
    { r: -0.6, f: -1.2 },
    { r:  0.6, f: -1.2 }
  ],
  POD_5: [
    { r:  0.0, f:  0.0 },
    { r: -1.0, f: -0.9 },
    { r:  1.0, f: -0.9 },
    { r: -0.7, f: -1.9 },
    { r:  0.7, f: -1.9 }
  ]
});

// Scratch vectors (module scope — zero per-frame GC allocation)
const _right = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _delta = new THREE.Vector3();

/**
 * Smoothly rotates a formation heading vector toward a target XZ direction.
 */
export function updateSmoothHeading(smoothForward, targetDir, dt, turnRate = 4.0) {
  if (targetDir.lengthSq() < 0.0001) return;
  smoothForward.lerp(targetDir, Math.min(1, dt * turnRate));
  smoothForward.y = 0;
  if (smoothForward.lengthSq() > 0.0001) {
    smoothForward.normalize();
  }
}

/**
 * Updates follower world positions smoothly toward their formation slots.
 * Falls back to breadcrumbPos if the slot is blocked or on a different elevation.
 *
 * @param {THREE.Vector3} leaderPos
 * @param {THREE.Vector3} smoothForward - Normalized XZ heading
 * @param {Array} followers - Array of { mesh, breadcrumbPos, speed }
 * @param {Array} slots - Formation offset array (index 0 is leader, 1..N are followers)
 * @param {object} grid - GridManager
 * @param {number} dt
 */
export function updateFormationFollowers(
  leaderPos,
  smoothForward,
  followers,
  slots,
  grid,
  dt,
  leaderSurfaceId = 'surface_0'
) {
  const tileSize = grid.tileSize ?? 2;
  const leaderCell = grid.worldToGrid(leaderPos);
  const leaderElev = grid.getCell(leaderCell.x, leaderCell.y, leaderSurfaceId)?.elevation ?? 0;

  // Perpendicular right vector on XZ plane
  _right.set(-smoothForward.z, 0, smoothForward.x);

  for (let i = 0; i < followers.length; i++) {
    const unit = followers[i];
    const slot = slots[i + 1] ?? slots[slots.length - 1];

    // 1. Compute ideal world-space formation slot
    _desired
      .copy(leaderPos)
      .addScaledVector(_right, slot.r * tileSize)
      .addScaledVector(smoothForward, slot.f * tileSize);

    // 2. Validate against GridManager on leader's surface (walkable + not void + same elevation)
    const cell = grid.worldToGrid(_desired);
    const tile = grid.getCell(cell.x, cell.y, leaderSurfaceId);
    const slotValid =
      tile &&
      !tile.isVoid &&
      tile.cover === CoverType.NONE &&
      tile.elevation === leaderElev;

    // 3. Fallback to breadcrumb trail when squeezing past pillars, climbing stairs, or crossing bridges
    let targetSurf = leaderSurfaceId;
    if (!slotValid) {
      const bPos = unit.breadcrumb?.pos ?? unit.breadcrumbPos;
      const bSurf = unit.breadcrumb?.surfaceId ?? leaderSurfaceId;
      if (bPos) {
        _desired.copy(bPos);
        targetSurf = bSurf;
      }
    }

    // Match target ground height (unit meshes sit at +0.9 yOffset)
    const targetCell = grid.worldToGrid(_desired);
    _desired.y = grid.gridToWorld(targetCell.x, targetCell.y, 0.9, targetSurf).y;

    // 4. Smoothly steer follower toward target (deadzone avoids micro-jitter)
    _delta.subVectors(_desired, unit.mesh.position);
    const dist = _delta.length();
    if (dist > 0.08) {
      const step = Math.min(dist, unit.speed * dt);
      unit.mesh.position.addScaledVector(_delta, step / dist);

      // Face movement direction on XZ
      if (_delta.x * _delta.x + _delta.z * _delta.z > 0.0004) {
        unit.mesh.rotation.y = Math.atan2(_delta.x, _delta.z);
      }
    }
  }
}

/**
 * Convenience selector for enemy pod formations based on alive unit count.
 */
export function getPodFormation(unitCount) {
  if (unitCount >= 5) return FORMATIONS.POD_5;
  if (unitCount === 4) return FORMATIONS.POD_4;
  return FORMATIONS.POD_3;
}
