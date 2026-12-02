# Project Aether-Fracture V1 — Free Roam, Stealth & Combat Initiation Spec

**Modules to Add:**
* `src/roam/freeRoamController.js` — Dual WASD + Click-to-Move leader steering, breadcrumb squad followers, and Field Strike trigger.
* `src/roam/patrolManager.js` — Slow enemy pod patrols, asymmetric 2-level vision cones, `?` / `!` detection states, and Three.js cone/icon visuals.

**Design Goal:** Bridge real-time exploration (*Trails*-style Field Strikes) directly into your existing **XCOM Grid + Trails AT-Bar** `CombatManager` without adding a physics engine or duplicating pathfinding.

---

## 1. Top-Level Mode Flow

Add a thin mode switch in `src/main.js` so `SceneController` and `BattleHUD` know which ruleset is active:

| Mode | Camera & Input | HUD Visibility | Enemy Pods |
| :--- | :--- | :--- | :--- |
| **`FREE_ROAM`** | Soft-follow leader; `WASD` moves leader, `Q`/`E` rotates 90°, click floor = A\* walk, `Space`/click enemy = Field Strike, `1–4` swaps leader. | Hide AT-Bar & Action Bar; show compact Leader/HP strip + Field Strike prompt. | Slow patrol loops with vision cones and `?` / `!` markers. |
| **`TRANSITION_TO_COMBAT`** | 250ms freeze + banner (`PREEMPTIVE STRIKE` / `ENCOUNTER` / `AMBUSH`). | Fade in AT-Bar & Tactical Grid overlay. | Lerp 4 Radiant units + triggered pod onto nearest unoccupied `Vector2i` cells (200ms). |
| **`TURN_BASED_COMBAT`** | Free pan (`WASD`), `Q`/`E` snap, Two-Step Confirm tile picking. | Full XCOM + AT-Bar HUD. | Active pod fights; other pods pause in place (unless spotted mid-battle). |

When all enemies in the active combat encounter are defeated (and other pods remain on the map), seamlessly return to `FREE_ROAM`—or trigger the Wave Complete modal if all pods are cleared.

---

## 2. Dual Movement: WASD + Click-to-Move

Both movement styles share `gridManager` for walkability and elevation rules, with one strict priority rule: **any WASD keypress immediately cancels an active Click-to-Move path.**

* **Click-to-Move:** Raycast against `grid.pickMesh` → run `grid.getMovePath(leaderCell, clickedCell)` → walk smoothly through the resulting world-space waypoints. Automatically handles stairs and ladders between `elevation: 0` and `elevation: 1`.
* **WASD Steering:** Project `(W/S, A/D)` onto the camera's flattened XZ forward/right vectors so `W` always moves up-screen regardless of `Q`/`E` rotation. Before committing `nextPos`, check `grid.worldToGrid(nextPos)`:
  * Allow movement if the target cell is walkable and at the same elevation (or connected via a stair cell).
  * If blocked on one axis, test X-only and Z-only separately so the leader slides smoothly along walls and cover instead of snagging.
* **Trailing Squad (Breadcrumb Queue):** Record the leader's `Vector3` position every `0.4` world units into a ring buffer. Followers 1, 2, and 3 lerp toward points `1.5`, `3.0`, and `4.5` units behind the leader—zero follower pathfinding required.

---

## 3. Slow Patrols & Asymmetric 2-Level Vision Cones

Enemy pods patrol very slowly (`~1.2` tiles/sec) along 2–4 walkable waypoints on their assigned elevation, pausing `1.5s` at each waypoint to look around.

### Asymmetric Vertical Vision Table

| Elevation Matchup | Sight Range ($R$) | Cone Angle ($\theta$) | `?` → `!` Fill Time | Special Stealth Rule |
| :--- | :---: | :---: | :---: | :--- |
| **Same Level** (`0→0` or `1→1`) | **7 tiles** | $70^\circ$ | **1.2s** | Blocked by `FULL` cover and `WALL` via `grid.hasLineOfSight()`. |
| **Enemy Above** (`1→0`) | **9 tiles** | $80^\circ$ | **1.0s** | **Cliff Blind Spot:** The 1-tile strip directly hugging the base of the upper platform is hidden. |
| **Player Above** (`0→1`) | **4 tiles** | $50^\circ$ | **2.2s** | **Parapet Stealth:** Player is invisible if adjacent to Half Cover/ledge wall OR $\ge 1$ tile back from the drop-off edge. |

### 3-Beat Detection State Machine

1. **`PATROL`:** Slow walk between waypoints. Vision cone is soft amber/magenta.
2. **`SUSPICIOUS (?)`:** Player enters valid vision cone + LoS. Enemy halts, turns toward the player, displays a yellow `?` above its head, and fills `alertMeter` from `0` to `1` over the table's fill time. If the player ducks out of sight, `alertMeter` decays at `0.5/sec` back to `PATROL`.
3. **`ALERT (!)`:** `alertMeter >= 1`. Red `!` flashes; the pod switches to chase speed (`~3.2` tiles/sec) toward the player's last seen position. Touching the squad (within `1.4` tiles) triggers combat.

### Three.js Visual Readability

* **Ground-Projected Danger Cone:** For an enemy on `elevation: 1`, render their primary vision cone on the upper deck (`y = platformHeight + 0.06`) **and** a fainter secondary projection on `elevation: 0` (`y = 0.06`, clipped `1` tile away from the cliff base) so players sneaking below can read the danger zone on the floor.

---

## 4. Field Strike & Combat Opening States

Pressing **`Space` / `F`** (or clicking an enemy within range) fires a **Field Strike** from the current squad leader—no real-time hitbox physics needed, just a distance + facing check plus a fast `vfxManager` tracer:

* **Knight (Melee Leader):** 2-tile lunge slash.
* **Ranger / Stormcaller / Lithomancer (Ranged Leaders):** 4-tile energy bolt (can fire *down* from `elevation: 1` onto `elevation: 0` for an easy high-ground ambush).

### Opening Advantage Rules (Plugs Into `CombatManager`)

| Opening State | How It Triggers | Pod Scamper? | AT-Bar Modifier | Bonus Effect |
| :--- | :--- | :---: | :--- | :--- |
| **Preemptive Strike** | Player lands a Field Strike on a `PATROL` or `?` pod, OR strikes an `!` pod from outside its vision cone. | **No** | Enemy pod enters at **`+30` AT delay** (your whole squad acts first). | Struck enemy takes `2` chip damage (and `Shocked` if Stormcaller led). |
| **Standard Encounter** | An `!` enemy spots and tags you head-on, OR you Field Strike an `!` enemy facing you. | **Yes** | Standard `Math.round(1000 / spd)` entry. | None. |
| **Ambush** | An `!` enemy tags your squad from behind while you are facing/running away. | **No** | Enemy pod enters with **`-15` AT delay** head start. | None. |

---

## 5. Starter Implementation: `src/roam/freeRoamController.js`

```javascript
// src/roam/freeRoamController.js
import * as THREE from 'three';

export class FreeRoamController {
  constructor(grid, units, cameraRig, vfxManager, onTriggerCombat) {
    this.grid = grid;
    this.units = units; // 4 Radiant UnitControllers
    this.cameraRig = cameraRig;
    this.vfx = vfxManager;
    this.onTriggerCombat = onTriggerCombat;

    this.active = false;
    this.leaderIndex = 0;
    this.moveSpeed = 5.5; // world units / sec
    this.clickWaypoints = [];
    this.breadcrumbs = [];
    this.keys = { w: false, a: false, s: false, d: false };
    this.leaderFacing = new THREE.Vector3(0, 0, -1);
  }

  get leader() {
    return this.units[this.leaderIndex];
  }

  enterFreeRoam() {
    this.active = true;
    this.clickWaypoints = [];
    this.breadcrumbs = [this.leader.mesh.position.clone()];
  }

  exitFreeRoam() {
    this.active = false;
    this.clickWaypoints = [];
  }

  setLeader(index) {
    if (index < 0 || index >= this.units.length || this.units[index].isDead()) return;
    this.leaderIndex = index;
    this.clickWaypoints = [];
  }

  setClickDestination(targetCell) {
    if (!this.active) return;
    const startCell = this.grid.worldToGrid(this.leader.mesh.position);
    const path = this.grid.getMovePath(startCell, targetCell);
    if (path.length > 1) {
      this.clickWaypoints = path.slice(1).map((c) => this.grid.gridToWorld(c.x, c.y, 0.9));
    }
  }

  update(dt) {
    if (!this.active) return;

    const moveDir = this._getCameraRelativeWASD();
    if (moveDir.lengthSq() > 0.001) {
      // WASD always overrides and clears click-to-move
      this.clickWaypoints = [];
      this._moveLeaderContinuous(moveDir, dt);
    } else if (this.clickWaypoints.length > 0) {
      this._followClickWaypoints(dt);
    }

    this._updateFollowers(dt);
    this.cameraRig.followPosition(this.leader.mesh.position, dt);
  }

  attemptFieldStrike(enemyPods) {
    if (!this.active) return false;
    const isMeleeLeader = this.leader.data.archetype === 'knight';
    const strikeRangeTiles = isMeleeLeader ? 2.2 : 4.5;
    const maxWorldDist = strikeRangeTiles * this.grid.tileSize;

    let bestTarget = null;
    let bestPod = null;
    let bestDist = Infinity;

    for (const pod of enemyPods) {
      if (pod.defeated) continue;
      for (const enemy of pod.units) {
        if (enemy.isDead()) continue;
        const toEnemy = enemy.mesh.position.clone().sub(this.leader.mesh.position);
        const horizDist = Math.hypot(toEnemy.x, toEnemy.z);
        if (horizDist > maxWorldDist) continue;

        const leaderCell = this.grid.worldToGrid(this.leader.mesh.position);
        const enemyCell = this.grid.worldToGrid(enemy.mesh.position);
        if (!this.grid.hasLineOfSight(leaderCell, enemyCell)) continue;

        if (horizDist < bestDist) {
          bestDist = horizDist;
          bestTarget = enemy;
          bestPod = pod;
        }
      }
    }

    if (!bestTarget) return false;

    // Fire visual tracer and determine Preemptive vs Standard
    this.vfx?.spawnTracer?.(this.leader.mesh.position, bestTarget.mesh.position, 0x38bdf8);
    const isPreemptive = bestPod.state !== 'ALERT' || !bestPod.isPointInFront(this.leader.mesh.position);

    this.exitFreeRoam();
    this.onTriggerCombat({
      pod: bestPod,
      opening: isPreemptive ? 'PREEMPTIVE' : 'STANDARD',
      struckEnemy: bestTarget,
      striker: this.leader
    });
    return true;
  }

  _getCameraRelativeWASD() {
    const x = (this.keys.d ? 1 : 0) - (this.keys.a ? 1 : 0);
    const z = (this.keys.s ? 1 : 0) - (this.keys.w ? 1 : 0);
    if (x === 0 && z === 0) return new THREE.Vector3();

    const forward = new THREE.Vector3();
    this.cameraRig.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();

    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    return forward.multiplyScalar(-z).add(right.multiplyScalar(x)).normalize();
  }

  _moveLeaderContinuous(dir, dt) {
    this.leaderFacing.copy(dir);
    const step = dir.clone().multiplyScalar(this.moveSpeed * dt);
    const pos = this.leader.mesh.position;

    // Axis-separated slide so the leader glides along walls/cover
    const tryX = new THREE.Vector3(pos.x + step.x, pos.y, pos.z);
    if (this._isWalkableWorldPos(pos, tryX)) pos.x = tryX.x;

    const tryZ = new THREE.Vector3(pos.x, pos.y, pos.z + step.z);
    if (this._isWalkableWorldPos(pos, tryZ)) pos.z = tryZ.z;

    this._syncElevationHeight(this.leader);
    this._recordBreadcrumb(pos);
  }

  _followClickWaypoints(dt) {
    const target = this.clickWaypoints[0];
    const pos = this.leader.mesh.position;
    const delta = new THREE.Vector3(target.x - pos.x, 0, target.z - pos.z);
    const dist = delta.length();
    const step = this.moveSpeed * dt;

    if (dist <= step) {
      pos.x = target.x;
      pos.z = target.z;
      this.clickWaypoints.shift();
    } else {
      delta.normalize();
      this.leaderFacing.copy(delta);
      pos.x += delta.x * step;
      pos.z += delta.z * step;
    }

    this._syncElevationHeight(this.leader);
    this._recordBreadcrumb(pos);
  }

  _isWalkableWorldPos(fromPos, toPos) {
    const fromCell = this.grid.worldToGrid(fromPos);
    const toCell = this.grid.worldToGrid(toPos);
    if (!this.grid.inBounds(toCell.x, toCell.y)) return false;
    if (this.grid.cells[toCell.x][toCell.y].cover !== 0) return false;

    const fromElev = this.grid.cells[fromCell.x][fromCell.y].elevation ?? 0;
    const toElev = this.grid.cells[toCell.x][toCell.y].elevation ?? 0;
    if (fromElev !== toElev) {
      const isStair = this.grid.cells[fromCell.x][fromCell.y].isStair || this.grid.cells[toCell.x][toCell.y].isStair;
      return Boolean(isStair);
    }
    return true;
  }

  _syncElevationHeight(unit) {
    const c = this.grid.worldToGrid(unit.mesh.position);
    if (!this.grid.inBounds(c.x, c.y)) return;
    const elev = this.grid.cells[c.x][c.y].elevation ?? 0;
    const targetY = elev * (this.grid.platformHeight ?? 2.0) + 0.9;
    unit.mesh.position.y += (targetY - unit.mesh.position.y) * 0.25;
  }

  _recordBreadcrumb(pos) {
    const last = this.breadcrumbs[0];
    if (!last || last.distanceTo(pos) >= 0.4) {
      this.breadcrumbs.unshift(pos.clone());
      if (this.breadcrumbs.length > 40) this.breadcrumbs.pop();
    }
  }

  _updateFollowers(dt) {
    let slot = 1;
    for (let i = 0; i < this.units.length; i++) {
      if (i === this.leaderIndex || this.units[i].isDead()) continue;
      const crumbIdx = Math.min(this.breadcrumbs.length - 1, slot * 4);
      const target = this.breadcrumbs[crumbIdx];
      if (target) {
        this.units[i].mesh.position.lerp(target, Math.min(1, dt * 6));
      }
      slot++;
    }
  }
}
```

---

## 6. Asymmetric Vision Check (`src/roam/patrolManager.js` Helper)

Drop this pure check into each patrolling enemy's `update(dt)` loop to drive the `?` → `!` alert meter:

```javascript
export function canEnemySeePlayer(enemy, player, grid) {
  const eCell = grid.worldToGrid(enemy.mesh.position);
  const pCell = grid.worldToGrid(player.mesh.position);
  const eElev = grid.cells[eCell.x]?.[eCell.y]?.elevation ?? 0;
  const pElev = grid.cells[pCell.x]?.[pCell.y]?.elevation ?? 0;

  const dx = pCell.x - eCell.x;
  const dy = pCell.y - eCell.y;
  const distTiles = Math.hypot(dx, dy);

  // 1. Select asymmetric vertical parameters
  let maxRange = 7;
  let halfAngleRad = THREE.MathUtils.degToRad(35); // 70 deg total
  let fillSeconds = 1.2;

  if (eElev > pElev) {
    // Enemy above, player below
    maxRange = 9;
    halfAngleRad = THREE.MathUtils.degToRad(40); // 80 deg total
    fillSeconds = 1.0;

    // Cliff Blind Spot: 1-tile strip hugging the base of the upper platform
    if (isAdjacentToHigherElevation(pCell, grid)) {
      return { visible: false, fillSeconds };
    }
  } else if (pElev > eElev) {
    // Player above, enemy below (relaxed vision)
    maxRange = 4;
    halfAngleRad = THREE.MathUtils.degToRad(25); // 50 deg total
    fillSeconds = 2.2;

    // Parapet Stealth: hidden if in cover OR >= 1 tile back from ledge edge
    if (!isOnLedgeEdge(pCell, grid) || grid.getCoverAgainst(eCell, pCell) !== 0) {
      return { visible: false, fillSeconds };
    }
  }

  if (distTiles > maxRange) return { visible: false, fillSeconds };

  // 2. Cone angle check against enemy facing vector
  const toPlayer = new THREE.Vector2(dx, dy).normalize();
  const facing = new THREE.Vector2(enemy.patrolFacing.x, enemy.patrolFacing.z).normalize();
  const angle = Math.acos(THREE.MathUtils.clamp(facing.dot(toPlayer), -1, 1));
  if (angle > halfAngleRad) return { visible: false, fillSeconds };

  // 3. Existing Bresenham LoS check
  if (!grid.hasLineOfSight(eCell, pCell)) return { visible: false, fillSeconds };

  return { visible: true, fillSeconds };
}
```

---

## 7. Continuous-to-Grid Snap (Transition Helper)

When `onTriggerCombat` fires, call `snapUnitsToNearestFreeCells([...playerUnits, ...pod.units], grid)` before handing off to `combatManager`:

1. Clear all unit occupancy flags on `grid`.
2. For each unit (starting with the leader and struck enemy), BFS outward from `grid.worldToGrid(unit.mesh.position)` on the **same elevation** to find the closest walkable, unoccupied cell.
3. Reserve that cell with `grid.setOccupant(cell.x, cell.y, unit)` and tween the unit's mesh to `grid.gridToWorld(cell.x, cell.y)` over `200ms`.
4. Inject the pod into `combatManager` with the opening state (`PREEMPTIVE` = `+30` AT delay, no scamper; `STANDARD` = Pod Scamper; `AMBUSH` = `-15` AT delay).