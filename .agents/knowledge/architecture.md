# Architecture & Runtime Overview

## Directory & Module Map

| Area | File(s) | Responsibility |
| :--- | :--- | :--- |
| Entry & Loop | `src/main.js`, `index.html`, `src/style.css` | Initializes WebGL scene, HUD, town hub/free roam/combat state machine (`gameMode`), input/keybindings, hover/click routing, Room Viewer |
| Battle Core | `src/battle/combatManager.js` | `CombatManager`, `CombatState`, arena setup, AT turn timeline, AP/skills/basic attacks, lingering AoE zones & overlaps, wave carryover |
| Grid & 3D World | `src/battle/gridManager.js` | `GridManager`, `CoverType`, `VisibilityState`, `ELEVATION_HEIGHT`, A\* movement, LoS, fragile bridges, knockback, instanced floor/cover/fog meshes |
| Dungeon Builder | `src/battle/dungeonGenerator.js`, `src/battle/roomSpecs.js`, `src/battle/adaptedRoomElements.js` | `generateDungeonFloor`, `generateSingleRoomPreview`, `ROOM_ARCHETYPES` (45 total), `buildValidatedGraph`, single-edge portals, `ensureRoomInternalTraversal` |
| Legacy/Alt Builders | `src/battle/bspGenerator.js`, `src/dungeon/ancientFortress.js`, `src/dungeon/navigation/surfaceRegistry.js` | BSP single-room generator, scripted fortress layout, `SurfaceRegistry` (`STOREY_HEIGHT = 2.2`) for multi-surface stacking |
| Combat Math & AI | `src/battle/damageCalculator.js`, `src/battle/enemyAI.js`, `src/battle/unitController.js`, `src/battle/formationHelper.js`, `src/battle/vfxManager.js` | Distance-scaled damage/aim, tactical Enemy AI, unit meshes (striped enemies, hex rings, Archon halo), follow formations, projectiles/VFX |
| Free Roam | `src/roam/freeRoamController.js`, `src/roam/patrolManager.js` | Continuous leader control and patrol AI; discrete ambush setup with individual squad moves, enemy patrol turns, detection, and per-enemy vision cones |
| Game Data | `src/data/units.js`, `src/data/skills.js`, `src/data/basicAttacks.js`, `src/data/statuses.js`, `src/data/relics.js` | Pure immutable configs for Radiant squad, Magitech-AI enemies, skills, attacks, status types, and passive relics |
| Scene & Assets | `src/scene/sceneController.js`, `src/scene/roomBuilder3D.js`, `src/scene/townHubBuilder.js`, `src/scene/assetCache.js` | Camera orbit/pan/pitch auto-lift, hand-authored walkable town hub, floor/stair/bridge raycasting, portal arch frames, shared geometries/textures & `disposeGroup` |
| UI / Audio / Utils | `src/ui/battleHud.js`, `src/ui/hudIcons.js`, `src/ui/damageLabPanel.js`, `src/ui/minimap.js`, `src/ui/roomViewer.js`, `src/ui/debugPanel.js`, `src/audio/soundManager.js`, `src/utils/rng.js` | 4-zone HUD (`#hud-top-bar` + `#hud-menu-drawer`, left `#hud-at-bar` rail, top-right `#minimap-canvas` + lower-right `#hud-combat-log-wrap`, unified `#hud-bottom-dock` with `#hud-unit-card`, `#hud-economy-card`, `#hud-action-bar` & floating `#hud-melee-tray`), SVG tactical icons/portraits, Damage Lab widget, 3D Room Viewer, F9 debug, audio SFX & RNG |

---

## Game Loop & Modes (`src/main.js`)

```text
TOWN_HUB ──(north gate / deploy)──────────────────────────▶ FREE_ROAM
TOWN_HUB ◀──(dungeon complete / return)─────────────────── FREE_ROAM
FREE_ROAM ──(spot / strike)──────────────────────────────▶ TRANSITION_TO_COMBAT ──▶ TURN_BASED_COMBAT
FREE_ROAM ──(P: setup)──▶ AMBUSH_SETUP ──(commit / detection)───────────────────────▶ TURN_BASED_COMBAT
                              └──(cancel)──▶ FREE_ROAM
TURN_BASED_COMBAT ──(pod defeated; rooms/exit remain)──▶ FREE_ROAM
```

- **Mode variable:** `gameMode` (`'TOWN_HUB' | 'FREE_ROAM' | 'AMBUSH_SETUP' | 'TRANSITION_TO_COMBAT' | 'TURN_BASED_COMBAT'`) in `src/main.js`.
- **Town hub:** `townHubBuilder.js` creates the fixed 24×24 grid-backed town. It is the startup/home mode; `WASD` or click moves the active squad leader, nearby stations show `[E]` prompts, and the north gate opens the existing mission setup flow. Dungeon completion offers a return to the hub.
- **Ambush setup:** Each living Radiant unit moves or holds once per cycle. Every move/hold advances each patrol enemy one step; detection interrupts setup into a standard encounter. Clicking an enemy or pressing `F` with a valid target triggers a field strike and immediately enters combat. Once all squad members act, start the ambush or continue into another cycle. The patrol manager draws individual enemy cones during setup.
- **Hover behavior:** `SceneController.raycastFloor()` feeds `handleTileHover(cell, pointerPos)`:
  - In `FREE_ROAM`, previews the A\* click-to-move path (`sceneCtrl.showHoverMoveAndTarget`) across explored tiles.
  - In `TURN_BASED_COMBAT`, previews move path, Ghost LoS + per-enemy hit/cover badges, AoE targets, and knockback landing/wall-slam warnings.
- **Shareable Seeds:** `setupRoamArena` syncs active seeds to `window.location.hash` (`#seed=...`), read by `getSessionConfig()`.

---

## Coordinate Systems & 3D Rendering

- **Scale constants:** `tileSize = 2`, `ELEVATION_HEIGHT = 2.2` (`gridManager.js`), `STOREY_HEIGHT = 2.2` (`surfaceRegistry.js`).
- **Grid indexing asymmetry (critical):**
  - Floor generator `floor.tiles[y][x]` is **row-major** (`[row/z][col/x]`).
  - `GridManager.cells[x][y]` is **column-major** (`[col/x][row/z]`).
  - World position mapping: `wx = (x + 0.5) * tileSize`, `wz = (y + 0.5) * tileSize`, `wy = getElevationY(x, y, surfaceId) + yOffset`.
- **Instanced Geometry (`GridManager`):**
  - `floorInstanced` (non-void tiles; `-1` tiles drop by `-ELEVATION_HEIGHT`), `platformInstanced` (`elevation > 0` plinths including stairs, plus retaining plinths next to `-1` trenches), `bridgeInstanced` (sturdy & fragile bridges), `coverInstanced.{half, full, wall}`, and dual Fog of War meshes (`fogUnseenInstanced`, `fogExploredInstanced`).
- **Walkable Raycast Targets (`grid.walkableMeshes`):** Invisible base `floorMesh` (`visible: false` / ground plane), `platformInstanced`, `bridgeInstanced`, and individual inclined stair `ramp` meshes (`userData.gridCell`).
- **Camera:** 90° snap rotation (`Q`/`E`), WASD/arrow panning in combat, zoom (`20..82`), plus automatic pitch lift when `desiredTarget` sits behind tall (`y >= 2`) structures.

---

## Controls Quick Reference

- **Global:** `Q` / `E` rotate camera · `G` toggle Fog of War · `L` toggle overlap layer fade · `F9` Debug/Perf panel · `Esc` close modal / cancel action.
- **Free Roam:** `WASD` move (`Shift` sprint) · Left-click walk (hover previews path) · `1–4` switch party leader · `Space` / `F` Field Strike · `P` tactical setup.
- **Town Hub:** `WASD` / Left-click move (`Shift` sprint) · `1–4` switch party leader · `E` interact with a nearby station · `Q` rotate camera.
- **Ambush Setup:** Left-click a reachable tile to move the selected squad member · click an enemy or press `F` to attack and enter combat · `1–4` select a unit · `H` hold position · `Enter` begin ambush after all living units act · `Esc` cancel.
- **Turn-Based Combat:** `1` Move · `2` Projectile · `3` Melee · `4` Overwatch · `H` Hunker/Guard · `5–8` Skills `0..3` · `Space` confirm staged action or Wait.
