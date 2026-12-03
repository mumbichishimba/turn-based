# Project Aether-Fracture V1 — Combat Tactics, Destructibility & Bug Fixes Spec

**Design Goal:** Evolve the combat loop from a 2-AP point pool into a readable **1 Move + 1 Action** turn structure with **costs and cooldowns**, **lingering AoE zones**, **safe step-down destructibility**, and **damage balance guardrails**—while resolving key architectural rough edges across dungeon generation, formations, and initialization.

---

## 1. Turn Structure: 1 Move + 1 Action (Costs & Cooldowns)

Each unit's activation on the AT-Bar grants **one Move** and **one Action**, replacing the 2-AP point pool for clearer tactical pacing and decision-making.

### Per-Turn State
* **`canMove` (`boolean`, resets to `true` on activation):** Allows one movement order up to the unit's `moveRange` along valid tiles (respecting `elevation: 0 | 1`, `isStair`, and cover/occupancy).
* **`canAct` (`boolean`, resets to `true` on activation):** Allows one attack, skill, or utility action.
* **Flexible Ordering:** Units can **Move then Act** or **Act then Move** (e.g., step out from cover, fire a shot, and use remaining movement to duck behind cover—provided they haven't already moved that turn).
* **End Turn:** Can be triggered at any time to immediately advance the AT-Bar timeline.

### Action Costs & Cooldowns
* **Basic Attack:** `0` resource cost and `0` turn cooldown. Always available when `canAct` is `true` so a unit is never deadlocked if out of resources.
* **Active Skills / Abilities:**
  * **Resource Cost:** Costs Aether/Energy (either from a shared squad pool or per-unit gauge).
  * **Cooldown (`turnsRemaining`):** Starts at `0` (ready). When cast, sets `cooldownRemaining = skill.cooldownTurns`.
  * **Cooldown Tick:** Decrement `cooldownRemaining` by `1` (clamped at `0`) at the start of **that unit's own turn** so cooldowns are tied to active turns rather than raw elapsed frames.

---

## 2. Damage Balance Guardrails (Preventing One-Shots)

To keep fights tense across 2–3 solid actions rather than deleting pods on a single skill:

1. **Bounded Multiplier Ceiling:** Combine bonuses cleanly and clamp the final multiplicative factor (for example, `Math.min(mult, 1.65)`) so high ground, flanking, status modifiers, and critical hits never double-dip into runaway bursts.
2. **Armor Mitigation:** Subtract target `armor` after raw/multiplied damage (with a minimum `1` damage on a successful hit unless negated by an immune/evade state). Armor shred/sunder skills reduce `armor` temporarily rather than bypassing all defenses unconditionally.
3. **AoE Splash Falloff:** Primary targets take full base scaling; secondary splash targets take reduced damage (e.g., `65%–75%`) so AoE punishes clumping without replacing single-target focus fire.
4. **Field Strike Role:** Keep Free Roam Field Strikes tuned as combat openers (light chip damage + opening state/AT-Bar modifier), not room-clearing nukes.

---

## 3. Lingering AoE Zones (1–2 Turns)

Lingering AoE effects shape positioning and deny lanes over **1 to 2 turns** using a centralized list managed by `CombatManager`.

### Zone Record Schema
```text
LingeringZone {
  id: string
  cells: Array<{ x: number, y: number }>
  turnsRemaining: number       // 1 or 2
  ownerSide: 'PLAYER' | 'ENEMY'
  kind: 'HAZARD' | 'RIFT' | 'WARD'
  tickDamage: number           // Kept ~40-50% of a basic attack
  applyStatus: string | null   // e.g., 'SHOCKED', 'SLOWED', 'MARKED'
  destroysCoverOnCast: boolean
}
```

### Lifecycle & Rules
1. **On Cast:**
   * Spawn the lingering zone across its target `cells` with `turnsRemaining = 1` or `2`.
   * If `destroysCoverOnCast` is `true`, trigger destructibility resolution on destructible props/bridges inside `cells` immediately.
2. **Tick Timing (Single Predictable Rule):**
   * Tick active zones at the **start of each full round** (or at the start of the **owning side's** first turn each cycle)—pick one rule and display remaining turns clearly in the UI.
   * For every living unit whose current grid cell matches any cell in `zone.cells`, apply `tickDamage` (respecting armor) and any `applyStatus`.
3. **Expiration & Cleanup:**
   * Decrement `turnsRemaining` on each tick. When `turnsRemaining <= 0`, remove the zone and release its `InstancedMesh` instances.
   * Clear all lingering zones on wave/floor reset or combat exit.

---

## 4. Safe Destructibility Rules

Destructibility adds dynamic terrain shifts **without ever breaking progression** (outer boundary walls, stairs, doors, key/bonus pedestals, and extraction pads remain indestructible).

### What Breaks & How It Degrades
* **Full Cover & Pillars (`CoverType.FULL` → `CoverType.HALF`):** Heavy attacks, explosive/rift skills, or targeted terrain-breaker actions shatter upper cover into waist-high rubble (`CoverType.HALF`). This removes hard LoS blocking while leaving partial cover instead of a softlock void.
* **Bridges (Side/Flanking Spans Only):**
  * Only **non-essential / side bridges** (or bridges with an alternate route) can collapse. Never allow destruction of a bridge that leaves zero valid path to a required key or exit.
  * When a bridge tile breaks, mark it non-walkable/collapsed and drop its elevation reference to `0`.
* **Standing on a Collapsing Bridge (Fall Damage):**
  * Any unit standing on a bridge tile when it collapses drops to `elevation: 0`, takes **flat fall damage** (e.g., `2` HP, bypassing cover, never lethal from fall alone unless already at `<= 2` HP, or tuned cleanly to your HP scale), and incurs a modest **AT-Bar delay** (e.g., `+15`) for losing footing.

### Free Roam vs. Combat Scope
* Keep prop/bridge destruction **combat-triggered** (including Field Strikes that hit destructible cover/bridges on combat entry).
* If a Field Strike breaks cover or a bridge during combat initiation, commit that updated cell state to `GridManager` before the `200ms` grid snap completes so the battlefield matches immediately.
* Always sync `tiles[y][x]`, `InstancedMesh` instance transforms (zero-scaling destroyed sub-parts or swapping to rubble matrices), and tactical highlight/LoS caches together.

---

## 5. Bug Fixes & Rough-Edge Resolutions

### Fix 1: Corridor `roomId` & Elevation (`dungeonGenerator.js` & `Minimap`)
* **Issue:** Corridor tiles left `roomId` as `-1` (same as void) or assumed flat `elevation: 0`, causing `Minimap` or room lookups to treat corridors like uninitialized void or misread stepped transitions.
* **Fix:** Assign carved corridor cells `roomId: -2` (`CORRIDOR`), explicitly assign `elevation` (`0` on lower spans, `1` on upper spans, and clean step handling across `isStair` tiles), and update `Minimap` to draw corridors whenever at least one connected room is `DISCOVERED` or `CLEARED` while ignoring `roomId < 0` in room-state maps.

### Fix 2: Formation Slot Occupancy & Zero-GC `worldToGrid` (`formationHelper.js` & `GridManager`)
* **Issue:** Allocating `{ x, y }` objects inside per-frame follower loops causes avoidable GC pressure, and independent slot checks can let two followers target the same cell in tight spaces.
* **Fix:** Provide a reusable out-object / scratch cell option in `GridManager.worldToGrid(worldPos, outCell)` for hot loops, and track a per-tick `Set` of claimed cell keys (`"${x},${y}"`) during follower placement so duplicate slots fall back cleanly to `unit.breadcrumbPos`.

### Fix 3: Initialization Order in `main.js`
* **Issue:** Wiring `BattleHud` callbacks that reference `combat` before `CombatManager` is constructed risks a temporal dead-zone `ReferenceError`.
* **Fix:** Construct `CombatManager` first (or expose `bindCombat(combat)` / `setCallbacks(callbacks)` on `BattleHud`) so every HUD event handler binds to an initialized instance.

### Fix 4: `48×48` Active Bounds & Leak-Free Wave/Floor Resets
* **Issue:** Blindly scanning all `2,304` (`48×48`) cells every frame wastes CPU, and recreating per-floor meshes without disposal or timer cleanup leaks GPU memory across waves/floors.
* **Fix:** Record active room/corridor bounding boxes (`minX, maxX, minY, maxY`) per generated floor to bound search/highlight passes, run `disposeGroup()` on per-floor non-shared geometries/materials before rebuilding, and cancel pending animation/float-text timers on floor/wave reset.