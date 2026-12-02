# Project Aether-Fracture V1 — Squad & Pod Formations Spec

**Module to Add:** `src/battle/formationHelper.js`

**Design Goal:** Replace single-file "caterpillar" movement in Free Roam and enemy patrols with **Local-Space Formation Slots + Breadcrumb Fallback**. Squads fan out naturally in rooms and 3-tile corridors, compress cleanly through doorways or stairs, and snap into readable tactical positions the moment combat triggers.

---

## 1. Formation Presets (Sized for 3-Tile Corridors)

All offsets are in **tile units** relative to the leader `(0, 0)` using local `(right, forward)` coordinates. Keeping lateral spread within `±1.0` tiles ensures a full squad fits inside 3-tile-wide corridors without snagging on walls.

| Squad / Pod | Shape | Slot Offsets `(right, forward)` | Tactical Benefit on Combat Snap |
| :--- | :--- | :--- | :--- |
| **Player (4)** | **Diamond** | `0: (0, 0)`, `1: (-1.0, -1.0)`, `2: (1.0, -1.0)`, `3: (0, -2.0)` | Leader (e.g., Knight) snaps to the front cell; flanks and rear guard stay staggered out of AoE clusters. |
| **Player (4)** | **Wedge** | `0: (0, 0)`, `1: (-1.0, -0.9)`, `2: (1.0, -0.9)`, `3: (-1.0, -1.9)` | Tighter front line for breaching doorways. |
| **Enemy (3)** | **V-Patrol** | `0: (0, 0)`, `1: (-1.0, -1.1)`, `2: (1.0, -1.1)` | Striker leads with the vision cone; Fusilier and Archon trail safely behind. |
| **Enemy (4)** | **2×2 Box** | `0: (-0.6, 0)`, `1: (0.6, 0)`, `2: (-0.6, -1.2)`, `3: (0.6, -1.2)` | Two Strikers form a front screen ahead of ranged support. |
| **Enemy (5)** | **Arrowhead** | `0: (0, 0)`, `1: (-1.0, -0.9)`, `2: (1.0, -0.9)`, `3: (-0.7, -1.9)`, `4: (0.7, -1.9)` | Compact, readable elite pod for Wave 3 / Exit room. |

---

## 2. How It Works

1. **Smooth Heading (`smoothForward`):** Never rotate the formation instantaneously on raw WASD taps—that causes rear followers to whip sideways on 90° turns. Lerp `smoothForward` toward the leader's actual movement direction at `dt * 4` and re-normalize.
2. **Local-to-World Slot Projection:** Compute the perpendicular right vector `(-smoothForward.z, 0, smoothForward.x)` on the XZ plane, then offset each follower from `leaderPos` by `(r * tileSize, f * tileSize)`.
3. **Walkability & Elevation Gate:** Check `grid.getTile(cell.x, cell.y)` for the projected slot. A slot is valid only if `cover === CoverType.NONE` and `elevation === leaderElev`.
4. **Breadcrumb Fallback:** If a follower's ideal slot lands inside a wall, pillar, or on a different elevation (e.g., climbing a staircase), that follower automatically steers toward its `breadcrumbPos` until the formation slot clears again.

---

## 3. Complete Module: `src/battle/formationHelper.js`

```javascript
// src/battle/formationHelper.js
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
export function updateFormationFollowers(leaderPos, smoothForward, followers, slots, grid, dt) {
  const tileSize = grid.tileSize ?? 2;
  const leaderCell = grid.worldToGrid(leaderPos);
  const leaderElev = grid.getTile(leaderCell.x, leaderCell.y)?.elevation ?? 0;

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

    // 2. Validate against GridManager (walkable + same elevation as leader)
    const cell = grid.worldToGrid(_desired);
    const tile = grid.getTile(cell.x, cell.y);
    const slotValid =
      tile &&
      tile.cover === CoverType.NONE &&
      tile.elevation === leaderElev;

    // 3. Fallback to breadcrumb trail when squeezing past pillars or climbing stairs
    if (!slotValid && unit.breadcrumbPos) {
      _desired.copy(unit.breadcrumbPos);
    }

    // Match target ground height
    const targetCell = grid.worldToGrid(_desired);
    _desired.y = grid.gridToWorld(targetCell.x, targetCell.y).y;

    // 4. Smoothly steer follower toward target (deadzone avoids micro-jitter)
    _delta.subVectors(_desired, unit.mesh.position);
    const dist = _delta.length();
    if (dist > 0.08) {
      const step = Math.min(dist, unit.speed * dt);
      unit.mesh.position.addScaledVector(_delta, step / dist);

      // Face movement direction on XZ
      unit.mesh.rotation.y = Math.atan2(_delta.x, _delta.z);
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
```

---

## 4. Wiring Into `FreeRoamController` & `PatrolManager`

### Player Squad (`src/roam/freeRoamController.js`)

1. Store `this.smoothForward = new THREE.Vector3(0, 0, -1)` and `this.formation = FORMATIONS.PLAYER_DIAMOND`.
2. In `update(dt)`, call `updateSmoothHeading(this.smoothForward, this.leaderFacing, dt, 4.0)`.
3. Replace `_updateFollowers(dt)` with:

```javascript
const followers = [];
let slot = 1;
for (let i = 0; i < this.units.length; i++) {
  if (i === this.leaderIndex || this.units[i].isDead()) continue;
  const crumbIdx = Math.min(this.breadcrumbs.length - 1, slot * 4);
  followers.push({
    mesh: this.units[i].mesh,
    breadcrumbPos: this.breadcrumbs[crumbIdx] ?? null,
    speed: this.moveSpeed * 1.05 // Slightly faster so followers catch up cleanly
  });
  slot++;
}

updateFormationFollowers(
  this.leader.mesh.position,
  this.smoothForward,
  followers,
  this.formation,
  this.grid,
  dt
);
```

### Enemy Pods (`src/roam/patrolManager.js`)

1. Give each patrolling pod a `smoothForward` vector (initialized from its first waypoint segment) and a `breadcrumbs` ring buffer for its point unit (`pod.units[0]`).
2. Move only `pod.units[0]` along the patrol waypoints at `~1.2` tiles/sec, then call `updateSmoothHeading()` and `updateFormationFollowers()` with `getPodFormation(pod.units.length)` for the remaining pod members.