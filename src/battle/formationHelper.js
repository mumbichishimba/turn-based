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

// Scratch vectors & cells (module scope — zero per-frame GC allocation)
const _right = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _leaderCell = { x: 0, y: 0 };
const _cell = { x: 0, y: 0 };
const _targetCell = { x: 0, y: 0 };
const _claimedSlots = new Set();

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
 * Falls back to breadcrumbPos if the slot is blocked, claimed, or on a different elevation.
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
  grid.worldToGrid(leaderPos, _leaderCell);
  const leaderElev = grid.getCell(_leaderCell.x, _leaderCell.y, leaderSurfaceId)?.elevation ?? 0;

  _claimedSlots.clear();
  _claimedSlots.add(`${_leaderCell.x},${_leaderCell.y}`);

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

    // 2. Validate against GridManager on leader's surface + unclaimed check
    grid.worldToGrid(_desired, _cell);
    const tile = grid.getCell(_cell.x, _cell.y, leaderSurfaceId);
    const cellKey = `${_cell.x},${_cell.y}`;
    const slotValid =
      tile &&
      !tile.isVoid &&
      tile.cover === CoverType.NONE &&
      tile.elevation === leaderElev &&
      !_claimedSlots.has(cellKey);

    // 3. Fallback to breadcrumb trail when squeezing past pillars, climbing stairs, or slot is claimed
    let targetSurf = leaderSurfaceId;
    if (!slotValid) {
      const bPos = unit.breadcrumb?.pos ?? unit.breadcrumbPos;
      const bSurf = unit.breadcrumb?.surfaceId ?? leaderSurfaceId;
      if (bPos) {
        _desired.copy(bPos);
        targetSurf = bSurf;
      }
    } else {
      _claimedSlots.add(cellKey);
    }

    // Match target ground height (unit meshes sit at +0.9 yOffset)
    grid.worldToGrid(_desired, _targetCell);
    _desired.y = grid.gridToWorld(_targetCell.x, _targetCell.y, 0.9, targetSurf).y;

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
