# Architectural Decisions, Pitfalls & Test Recipes

## Key Architectural Decisions (Git History)

- **Legacy Grid + 24 Adapted Room Elements (`c632028`):** Earlier commits (`377e8fc..b59bf78`) prototyped an external Snap Dungeon v2 builder & Cliff-Dungeon renderer in `src/dungeon/snap/`. That pipeline was removed in favor of keeping the cleaner **Legacy Grid** progression/navigation/feel while extracting and adapting **24 curated room archetypes** natively into `src/battle/adaptedRoomElements.js` (historical Snap code remains retrievable in git at commit `b59bf78` if ever needed).
- **Static Import for `RoomViewer` (`c632028`):** Dynamic `await import('./ui/roomViewer.js')` caused 404 errors on GitHub Pages when a new deployment replaced hashed chunk filenames while a client kept an older `index.html` loaded. Keep `RoomViewer` statically imported in `src/main.js` (WebGL init remains lazy inside `_init3D()`).
- **Single Centered Edge Connector (`170a773`):** Multi-portal parallel corridors were reverted to 1 centered `3`-tile doorway per macro-slot edge (`computeEdgePortals`) to eliminate cramped divider walls.
- **3-Stage Fog of War + Room Entry Reveal (`7ae4593`, `d703c1a`):** Separate `fogUnseenInstanced` (opaque shroud) and `fogExploredInstanced` (translucent veil) layers synced with `Minimap`. Stepping into any room (`roomId >= 0`) reveals the entire room as `EXPLORED` immediately while LoS determines `VISIBLE`.
- **Free-Roam Hover Preview (`b59bf78`):** `handleTileHover` in `src/main.js` renders A\* route tiles from the party leader to explored hovered cells during `FREE_ROAM`.
- **Distinct Striped Enemy Visuals (`51430a1`):** Enemies use procedural canvas striped textures, hexagonal rings, and Archon crown halos to visually distinguish them from Radiant units.
- **Lingering AoE & Support Act-then-Move (`5fe82f6`):** 3×3 persistent elemental zones with overlap reactions plus 1-AP support skills (`isSupport: true`) that allow moving afterward.

---

## Critical Invariants & Pitfalls Checklist

1. **Row-major vs Column-major:** Floor specs store `floor.tiles[y][x]`; `GridManager` stores `grid.cells[x][y]`. Swapping `[x][y]` vs `[y][x]` silently scrambles maps.
2. **Stair `baseElevation` & `stairDir`:** `setStair(x, y, dir, true, t.elevation)` expects `(x, y)` to be the **lower** step (`elev = E`) and `dir` to point toward an adjacent walkable tile at `elev = E + 1`. `gridManager.js` relies on:
   - `buildThemedFloor` dropping `elev === -1` base slabs (`-ELEVATION_HEIGHT - 0.12`) even when `isStair` is true.
   - `_rebuildPlatformInstances` building stone plinths beneath `elev > 0` stairs so `1 -> 2` and `2 -> 3` staircases don't float.
3. **Max/Min Elevations:** Keep tiles within `-1..3` (`-1` sunken basin, `0` ground, `1..3` raised tiers). Use `isVoid = true` (never `elevation <= -2`) for abysses and deep water.
4. **Doorway Aprons:** Legacy rooms can connect on any subset of N/S/E/W edges. Never place cover, stairs, voids, or elevation changes within `isNearDoor` (`|x - d.x| <= 2 && |y - d.y| <= 2`) or on the perimeter wall ring (`x, x+w-1, y, y+h-1`), except door-free corner cutouts (`l_bend_keep`), and always run `ensureRoomInternalTraversal(tiles, slot)`.
5. **`CombatManager` Constructor Signature:**
   `(grid, enemyAI, scene, onHudUpdate, vfx = null, onFloatText = null, opts = {})`
   Always guard optional `floor.sealCells || []` and optional `enemyAI` / `vfx` in headless tests.
6. **Three.js Resource & Colorspace Rules:** Running Three.js `r187`: use `THREE.SRGBColorSpace` / `THREE.NoColorSpace` (not deprecated `sRGBEncoding`), and deduplicate shared `geometry`/`material` instances in `Set`s before `.dispose()` (as in `RoomViewer._clearProps()` and `assetCache.js`).
7. **Enemy Turn Progress:** `_runEnemyTurn` must not repeat an action if AP, action availability, AT delay, free-action state, and position all remain unchanged. Such a no-op is logged and ends the enemy's turn; legitimate AP-free actions must still advance a tracked turn value such as `turnActionDelay`.

---

## Automated Test Suite (`tests/`)

Run all 29 tests via `npm test` (or `npm run build`):

| File | Coverage |
| :--- | :--- |
| `tests/ai_relics.test.js` | EnemyAI telegraphed-rift avoidance, elevation-scaled Fusilier range, Tactical Relics, seeded RNG |
| `tests/damage.test.js` | Radiant & enemy damage matrix, crits, cover/elevation/status aim curves, Shield/Aegis/Drop-Strike, short/medium/long distance falloff |
| `tests/zones_support.test.js` | 4-skill Radiant kits, `HUNKERED`/`FOCUSED`/`POISONED`/`CHILLED`/`HASTED`/`IMMUNE` statuses, Ignition/Purge/Conductive Flood/Wind Dispersal overlaps, Support Act-then-Move |
| `tests/grid.test.js` | `canStep` `|Δy| <= 1` cliffs, ranged elevation scaling, fragile bridge collapse, knockback wall-slams/ledge drops, A\* pathing, 3-stage Fog of War + room-entry reveal |
| `tests/dungeon.test.js` | Macro-slot floor connectivity (`3x3`/`4x4`/`5x5`), single edge portals, rectangular padding, **all 45 `ROOM_ARCHETYPES` previews via `GridManager` BFS**, flat-mode verticality (`elev === 0`), multi-theme traversal, and end-to-end `CombatManager.setupRoamArena` |

### Recipe: Adding a New Room Archetype
1. Add metadata `{ id, name, role: 'Combat', biome, flatSafe, desc }` to `ADAPTED_ROOM_ARCHETYPES` (and matching theme in `ADAPTED_THEME_WEIGHTS`) in `src/battle/adaptedRoomElements.js`.
2. Add its stamper branch inside `stampAdaptedArchetype` using `setElevSafe`, `setVoidSafe`, `setBridgeSafe`, `setCoverPropSafe`, and `setStairSafe` (remember: if `flatSafe: true`, keep all walkable tiles strictly at `slot.elevation`).
3. Keep `ROOM_ARCHETYPES` length expectations updated in `tests/dungeon.test.js` (`uniqueIds.size`) and run `npm run build` to verify BFS traversal across all sizes and e2e arena setup.
