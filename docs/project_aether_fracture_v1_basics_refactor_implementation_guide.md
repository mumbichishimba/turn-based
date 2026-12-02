# Project Aether-Fracture V1 — Basics & Refactor Implementation Guide

**Current Repo State:** `src/battle/` is well-structured (`bspGenerator`, `combatManager`, `damageCalculator`, `enemyAI`, `gridManager`, `unitController`, `vfxManager`), while `src/main.js` (**38.9 KB**) is carrying scene setup, camera, raycasting, input state, and DOM HUD rendering in one file.

**Goal:** Split `main.js` first, then layer in the 6 foundational upgrades—**Input Safety**, **AT-Bar Shift Preview**, **Async/Tab Safety**, **Camera & Elevation Picking**, **Combat Log/Game Feel**, and **Seeded RNG + Debug Harness**—without breaking your existing battle loop.

## 1. Refactor `src/main.js` First (Target: < 6 KB)

Before adding new UX or debug panels, extract two thin modules so `main.js` becomes a pure bootstrapper that wires events between `SceneController`, `BattleHUD`, and `CombatManager`.

```
src/
├── main.js                   # Boots modules, binds callbacks, runs RAF loop
├── utils/
│   └── rng.js                # URL-seeded PRNG (?seed=1234) + debug flag (?debug=1)
├── scene/
│   └── sceneController.js    # Renderer, OrthographicCamera, Q/E snap, clamped pan, raycaster
└── ui/
    ├── battleHud.js          # AT-Bar (+ ghost preview), Action Bar, Floating Text, Combat Log
    └── debugPanel.js         # F9 / ?debug=1 overlay (FoW toggle, Wave jump, Kill target)

```

### Clean Event Boundaries

* `SceneController` emits: `onTileHover(cell)`, `onTileClick(cell)`, `onRightClick()`.

* `BattleHUD` emits: `onActionSelected(actionType, skillId)`, `onConfirmAction()`, `onCancelAction()`, `onSpeedToggle(mult)`.

* `CombatManager` emits: `onStateChanged(snapshot)` and `onCombatLog(entry)`.

## 2. URL-Seeded RNG & Debug Harness (`src/utils/rng.js`)

Build this first so every bug you hit in `bspGenerator.js`, `damageCalculator.js`, or Pod Scampers is 100% reproducible by reloading the URL.

```
// src/utils/rng.js
export function createSeededRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function mulberry32() {
    h |= 0;
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getSessionConfig() {
  const params = new URLSearchParams(window.location.search);
  const seed = params.get('seed') || String(Math.floor(Math.random() * 1_000_000));
  const debug = params.get('debug') === '1';
  return { seed, debug, rng: createSeededRng(seed) };
}

```

### Wiring It In

* Pass `rng` into `BSPGenerator.generateArena(grid, 24, 24, rng)` and `resolveAttack(attacker, defender, skill, context, rng)`.

* Print `Seed: ${seed}` in the corner of the HUD (or `console.log`) so you can copy-paste `?seed=...` whenever a weird map or roll happens.

* **Debug Panel (`F9` or `?debug=1`):** Add 4 buttons only:

  1. `Toggle FoW` (forces all tiles `VISIBLE` for testing)

  2. `Jump Wave 1 / 2 / 3`

  3. `Kill Selected Enemy` (deals 99 true damage)

  4. `Refill Squad AP`

## 3. Input Safety: Two-Step Confirm & AT-Bar Shift Preview

### Two-Step Confirm State Machine (in `main.js` / `BattleHUD`)

Instead of executing on the first click, track a `stagedAction` object:

```
// stagedAction = null | { type: 'move'|'skill'|'basic_attack', path, targetCell, targetUnit, skillId, atDelay }
function handleTileClick(cell) {
  if (combatManager.state === 'EXECUTING_ACTION') return; // Hard input gate

  // Second click on the same staged target commits the action
  if (stagedAction && stagedAction.targetCell.x === cell.x && stagedAction.targetCell.y === cell.y) {
    commitStagedAction();
    return;
  }

  // First click stages the action & locks the preview
  stagedAction = buildCandidateAction(cell);
  sceneController.showLockedPreview(stagedAction);
  battleHud.showConfirmBar(stagedAction);
  battleHud.showATBarGhost(combatManager.activeUnit, stagedAction.atDelay);
}

```

* **Right-Click or `Escape`:** Clears `stagedAction`, removes the AT-Bar ghost, and returns to neutral hover.

* **Spacebar / Confirm Button:** Calls `commitStagedAction()`.

### Trails AT-Bar Ghost Preview

Add a pure helper to `CombatManager` so `BattleHUD` can highlight where the active unit will land on the turn order before committing:

```
// In src/battle/combatManager.js
previewATOrderWithDelay(unit, extraActionDelay, count = 10) {
  const projectedTurnDelay = Math.max(15, unit.turnActionDelay + extraActionDelay);
  const projectedAT = Math.round(projectedTurnDelay * (100 / unit.spd));

  return this.timeline
    .filter((e) => e.kind === 'rift' || !e.ref.isDead())
    .map((e) => ({
      ...e,
      at: e.kind === 'unit' && e.ref === unit ? projectedAT : e.at,
      isGhost: e.kind === 'unit' && e.ref === unit
    }))
    .sort((a, b) => a.at - b.at)
    .slice(0, count);
}

```

Render the entry where `isGhost === true` with a dashed cyan border and `+${projectedAT} AT` badge.

## 4. Async State Lock, Tab-Safe Tweens & 1×/2× Speed

### Global Animation Speed & `dt` Clamping

In `main.js` (and `unitController.js` / `vfxManager.js`), never use raw `performance.now()` deltas without clamping—if the user switches browser tabs mid-move, `dt` spikes and teleports units.

```
// Shared clock helper
export const TimeScale = { speed: 1.0 }; // Toggle between 1.0 and 2.0 in HUD

export function tweenPromise(durationMs, onUpdate) {
  return new Promise((resolve) => {
    let elapsed = 0;
    let last = performance.now();

    function frame(now) {
      const rawDt = Math.min(100, now - last); // Cap at 100ms per frame
      last = now;
      elapsed += rawDt * TimeScale.speed;

      const t = Math.min(1, elapsed / durationMs);
      onUpdate(t);

      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

```

### Hard Input Gate

Wrap every player and AI action inside `CombatManager` with a single `isBusy` guard:

* Set `this.state = CombatState.EXECUTING_ACTION` and disable all HUD buttons *before* `await`.

* Only re-enable input inside a `finally` block (or right after returning to `PLAYER_INPUT`) so an uncaught error can never permanently softlock the controls.

## 5. Camera Rig & 2-Level Tile Picking (`src/scene/sceneController.js`)

### Isometric Camera Controls

* **90° Snap Rotation (`Q` / `E`):** Increment `targetYaw` by `±Math.PI / 2` and smoothly lerp `currentYaw` toward `targetYaw` in the render loop.

* **Clamped Pan (`WASD` / Middle-Mouse Drag):** Clamp `cameraTarget.x` and `cameraTarget.z` to `[0, grid.width * tileSize]` and `[0, grid.height * tileSize]`.

* **Auto-Focus:** Expose `focusOnCell(cell)` and call it whenever:

  1. A new unit starts its turn on the AT-Bar.

  2. A dormant enemy pod triggers a **Pod Scamper**.

  3. A `Telegraphed Rift` detonates.

### Elevation-Aware Tile Picking (Critical for `4B`)

Do **not** raycast against a single flat `y = 0` plane once you have `elevation: 1` platforms—clicks on upper platforms will project onto the wrong tiles behind them.

* In `gridManager.js`, maintain an invisible `InstancedMesh` (or per-cell invisible pick plane) placed at each cell's true height: `y = cell.elevation * PLATFORM_HEIGHT`.

* Raycast **only** against `grid.pickMesh` (ignoring cover blocks and unit capsules). Read `hit.instanceId` to get `(x, y)` in $O(1)$ time with zero parallax error behind tall pillars.

## 6. Cheap Game Feel & 5-Line Combat Log

### Plugging Into `src/battle/vfxManager.js`

Keep effects fast (`120–200ms`) so combat stays snappy:

1. **Projectile Tracer:** Spawn a thin emissive `CylinderGeometry` or `Line` from `attacker.pos + (0, 1.2, 0)` to `defender.pos + (0, 1.0, 0)` and fade it out over `160ms`.

2. **Hit Flash:** Flash `defender.mesh.material.emissive.setHex(0xffffff)` for `80ms`.

3. **Micro Screen Shake:** On `result.isCrit`, Ledge Drop (`+2`), or `Telegraphed Rift` detonation, add a `120ms` decaying random offset (`±0.18` units) to the camera's look target.

4. **Floating Combat Text (`BattleHUD`):** Project `defender.mesh.position.clone().add(new THREE.Vector3(0, 2.0, 0)).project(camera)` to screen `(px, py)` and spawn a CSS-animated `<div>` (`MISS`, `CRIT! -8`, `FLANKED`, `FALL -2`, `SHOCKED`).

### 5-Line Combat Log (`BattleHUD`)

Every `resolveAttack()` and skill execution pushes one structured line to a small bottom-left scrollable box (max 5 visible lines, collapsible):

```
[Ranger] Long-Rifle → Fusilier: 78% Hit (rolled 34) | CRIT! 7 DMG
[Knight] Shield Bash → Striker: 95% Hit (rolled 12) | 4 DMG + LEDGE FALL (-2)
[Archon] Telegraphed Rift placed at (12, 9) → Detonates at AT +40

```

## 7. Recommended Execution Order (Zero-Regression Checklist)

1. **Extract `battleHud.js` & `sceneController.js`** from `main.js` — verify the game still boots and plays identically.

2. **Add `rng.js` (`?seed=` + `?debug=1` / `F9`)** — wire into `bspGenerator.js` and `damageCalculator.js`.

3. **Add `TimeScale` + `tweenPromise` + Hard Input Gate** — test rapid clicking during movement and Overwatch.

4. **Add Two-Step Confirm + AT-Bar Ghost Preview** — verify `Esc`/Right-click cancels cleanly and ghost slots match actual post-turn AT.

5. **Add `Q`/`E` Camera Snap + Clamped Pan + `focusOnCell()`** — verify upper platforms pick cleanly with `InstancedMesh` tile colliders.

6. **Add Combat Log + Floating Text + Crit Screen Shake** — run 3 full skirmishes on a fixed seed to verify balance and feel.