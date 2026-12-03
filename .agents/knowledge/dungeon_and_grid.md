# Dungeon Generation, Room Archetypes & Grid Navigation

## Macro-Slot Graph & Progression (`src/battle/dungeonGenerator.js`, `src/battle/roomSpecs.js`)

The **Legacy Grid** generator (`generateDungeonFloor`) builds connected floors inside a macro-slot grid where `MACRO_SLOT_SIZE = 24` tiles (`tileSize = 2`):

| Floor Preset | Macro Grid | Grid Size | Default Rooms | `dungeonSize` |
| :--- | :--- | :--- | :--- | :--- |
| Compact | `3×3` | `72×72` | `7` | `'3x3'` |
| Large | `4×4` | `96×96` | `10` | `'4x4'` |
| Massive | `5×5` | `120×120` | `14` | `'5x5'` |

### Graph Roles & Progression Loop (`buildValidatedGraph`)
Every generated floor enforces an anti-softlock progression loop (verified with `EXIT` & `ANTECHAMBER` temporarily blocked):
- **`START`** (`id = 0`, `elevation 0`): Safe `9×9` entry room (`start_sanctuary`), player squad spawns at `entry.center`.
- **`COMBAT`** (`elevation 0`): Patrol pod rooms with tactical cover, hazards, stairs, and bridges.
- **`KEY_A` / `KEY_B`** (`elevation 0`): Mid-to-late branch rooms (`wardens_dais`, `twin_pillar_vault`, or `sunken_orrery`) holding Golden Key Pedestals (`room.terminal.kind === 'KEY'`). Claiming keys unseals the Exit door.
- **`BONUS`** (leaf room, `elevation 0`): Shrine granting instant team benefits (`aether_reliquary` heal/revive, `chrono_spire` -15 AT haste, or `forge_cache` +1 Armor).
- **`ANTECHAMBER`** (`elevation 1` unless `verticality: 'flat'`): `fortified_sanctum` with Relic Altar (`prop: 'relic_altar'`), separated from `EXIT` by the **Aether Seal** (`sealCells`).
- **`EXIT`** (`elevation 1` unless `flat`): `8×8` `extraction_pad` (`sanctum` biome) containing `exitCell`.

### Standard Floor Types (`src/data/floorTypes.js`)
The Mission Menu selects one of six standard floor types for each generated floor:
- **Rivered Floors:** causeways, aqueducts, weirs, and bridges.
- **Standard Patrol Strata:** baseline halls, galleries, cross-roads, and open lanes.
- **Cavernous / Organic Strata:** caves, gorges, sinkholes, and natural ledges.
- **Military / Garrison Strata:** bastions, barracks, crossfire lanes, and fortified rooms.
- **Research Lab / Runic Conduit Strata:** conduits, observation rooms, mechanisms, and volatile chambers.
- **Catacomb & Ossuary Floors:** crypts, burial galleries, and enclosed lanes.

Each type strictly filters eligible `COMBAT` archetypes by the room's elevation/flat-mode pool; it never falls back to unrelated combat rooms. Graph-critical `START`, `KEY_A`, `KEY_B`, `BONUS`, `ANTECHAMBER`, and `EXIT` rooms retain their existing roles and behavior. The wider special-floor progression (Warden/Vault, Safe Haven, Gauntlet, Apex Boss, and Pocket Dungeon) is not part of this catalog.

### Portals & Sizing Options
- **Single Edge Connector (`computeEdgePortals`):** Adjacent macro-slots share **1 centered corridor** (`3` tiles wide, `halfWidth: 1` when overlap permits; no parallel divider walls). `0 ↔ 1` transitions stamp **Grand Staircases** (`isStair = true`) and 3D stone door jambs (`buildPortalFrames` in `src/scene/roomBuilder3D.js`).
- **Room Size Tiers (`ROOM_SIZE_TIERS`):** `SMALL` (`8–10`), `STANDARD` (`10–12`), `LARGE` (`13–15`), `HUGE` (`16–18`), with `45%` chance on `STANDARD`/`LARGE` to add asymmetric rectangular side-padding (`+3..+5` tiles: `gallery`, `balcony`, `flank_cover`).
- **Mission Setup Options:** floor type, `Floor Size` (`3x3`/`4x4`/`5x5`), `Room Size` (`mixed`/`small`/`standard`/`large`/`huge`), `Verticality` (`standard` stepped vs `flat` elevation `0` only — `stampPaddedStrip` checks `flatMode`), and `Cover Density` (`sparse`/`normal`/`dense`).

---

## All 45 `ROOM_ARCHETYPES`

`ROOM_ARCHETYPES` (viewed in `RoomViewer` via `generateSingleRoomPreview`) combines **21 core legacy archetypes** and **24 curated adapted room elements** from `src/battle/adaptedRoomElements.js`:

### Core Legacy Archetypes (21)
- **Combat (15):** `pillared_hall`, `overwatch_gallery`, `sunken_courtyard`, `chasm_causeway`, `conduit_vault`, `barricade_crossroad`, `sunken_orrery` (`orrery` prop), `cliffside_bridge`, `open_atrium`, `partial_walkway`, `multi_tier_cliff`, `mechanism_bridge` (pressure plate + retractable bridge), `sanctum_gatehouse` (`gatehouse` portal arch + 4 braziers), `twin_bridge_towers`, `citadel_bastion` (multi-tier `-1..3` keep).
- **Key / Bonus / Boss (6):** `wardens_dais`, `twin_pillar_vault`, `aether_reliquary`, `chrono_spire`, `forge_cache`, `fortified_sanctum`.

### Adapted Legacy Room Elements (24 — `src/battle/adaptedRoomElements.js`)
| Biome | Archetypes (`*` = `flatSafe`, also in `COMBAT_ARCHETYPES_HIGH`) |
| :--- | :--- |
| **`ruins`** | `ziggurat_terrace`, `sinkhole_amphitheater`, `split_mezzanine`, `baffle_ambush_hall`, `cell_block_ward`\*, `l_bend_keep`, `armory_bastion`\* |
| **`cliffside`** | `split_gorge`\*, `twin_balcony_overlook`, `cantilever_overlook`, `foundry_slag_deck`, `collapsing_bridge_vault`\*, `cave_rubble_arena` |
| **`orrery`** | `sunken_cistern_plaza`\*, `cascading_weir_gallery`, `submerged_pillar_vault`, `stepped_aqueduct_hall`, `turntable_rotunda` |
| **`sanctum`** | `siphon_crypt`, `archive_library`\*, `sluice_bulkhead`\*, `harmonic_bridge_vault`, `conduit_nexus`, `furnace_crucible`\* |

---

## Grid Mechanics & Traversability Invariants (`gridManager.js` / `adaptedRoomElements.js`)

- **Elevation Range:** Supported elevations are **`-1, 0, 1, 2, 3`**. Never assign `-2` or lower; use `cell.isVoid = true` for deep pits, chasms, or flooded water basins.
- **Step Rule (`GridManager.canStep`):**
  - Moving without stairs requires `a.elevation === b.elevation`.
  - If either tile is `isStair`, allows `Math.abs(a.elevation - b.elevation) <= 1`.
- **Stair Placement Convention (`setStair` & `_spawnStairMesh`):**
  - Always place the stair flag on the **LOWER tile** (`elevation = E`) with `stairDir` pointing cardinally toward the adjacent **HIGHER tile** (`elevation = E + 1`). Never place stairs on `isVoid`, `CoverType !== NONE`, or pointing at same-elevation/blocked cells.
- **Fragile Bridges:** Tiles with `isBridge && isFragileBridge && bridgeIntact` break after weight/collapse triggers, returning `dropTiers` & occupant (`collapseBridgeAt`). `buildSafePatrolWaypoints` avoids fragile bridges and expands fallback candidates if `baseElev` has `< 2` tiles.
- **Per-Room Repair (`ensureRoomInternalTraversal(tiles, slot)`):** Runs automatically after stamping every room and preview:
  1. Guarantees all `slot.doors` and inward apron tiles sit clear at `slot.elevation`.
  2. Validates `stairDir` points to an adjacent `+1` walkable cell (re-aims or clears invalid stairs).
  3. Flood-fills inside `slot.rect` under `canStep` rules, linking any `|Δelev| = 1` ledge via stairs or bridging/clamping unreachable pockets so 100% of walkable cells inside the room stay reachable.

---

## 3-Stage Fog of War & Minimap (`gridManager.js`, `minimap.js`)

| Stage | Enum | 3D Rendering | Minimap |
| :--- | :--- | :--- | :--- |
| **0 — Unexplored** | `VisibilityState.UNSEEN` (`0`) | Opaque pitch-black `fogUnseenInstanced` shroud | Hidden |
| **1 — Explored** | `VisibilityState.EXPLORED` (`1`) | ~52% translucent slate `fogExploredInstanced` veil (height matches floor/cover); enemy dots hidden | Dimmed (`alpha 0.34`), terminals (`K`/`B`) shown, enemies hidden |
| **2 — Visible** | `VisibilityState.VISIBLE` (`2`) | Clear (`radius = 9 + highGroundBonus` with `hasLineOfSight`) | Bright (`alpha 0.92`), enemy dots visible |

- **Whole-Room Reveal on Entry:** In `GridManager.recomputeVisibility(playerUnits)`, any `roomId >= 0` occupied by a living player unit transitions all `UNSEEN` tiles in that room to `EXPLORED` immediately; tiles inside LoS upgrade to `VISIBLE`.
