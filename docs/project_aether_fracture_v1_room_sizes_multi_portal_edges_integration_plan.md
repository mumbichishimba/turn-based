# Project Aether-Fracture V1 — Fixed Room Sizes, Multi-Portal Edges & Integration Plan

**Design Goal:** Replace uniform room stretching with fixed room size archetypes (`Small 8–10`, `Standard 10–12`, `Large 13–15`, `Huge 16–18`), rectangular side-padding, sunken (`y = -1`) and multi-tier vertical (`y = -1..3`) room profiles, and **up to three entry points per edge**—integrated cleanly into the 7-room Guarded Antechamber graph and Three.js `InstancedMesh` architecture.

## 1. Fixed Room Size Tiers & Side-Padding

Instead of stretching a single room box unevenly across all dimensions, rooms select from **fixed footprint tiers** tailored to their tactical role and vertical layout:

| Size Tier | Dimension Range | Typical Role Fit | Layout & Verticality Profile | 
| ----- | ----- | ----- | ----- | 
| **Small** | `8×8` to `10×10` | `START`, `EXIT`, `BONUS` | Compact skirmish, shrine/pedestal, or extraction sanctuary; `1–2` portals per edge. | 
| **Standard** | `10×10` to `12×12` | `COMBAT`, `KEY_A`, `KEY_B` | Balanced tactical room with clean flanking lanes, single ledge or small sunken pit; up to `2–3` portals on wider edges. | 
| **Large** | `13×13` to `15×15` (or padded rectangle) | `COMBAT`, `KEY_A`, `KEY_B`, `ANTECHAMBER` | Sunken basins (`y = -1`), stepped terraces, or rectangular side-padded galleries; up to `3` portals per edge. | 
| **Huge** | `16×16` to `18×18` (or padded hall) | `ANTECHAMBER`, flagship `COMBAT` | Multi-tier vertical towers/bridges (`y = -1` up to `y = 3`) and wide multi-lane approaches; up to `3` portals per edge. | 

### Rectangular Side-Padding Rules

* **Asymmetric Padding:** Rather than scaling width and height equally, a room can take a core footprint and add `+3` to `+6` tiles along one or two opposite sides (producing rectangular halls such as `16×10` or `10×15`).

* **Padded Edge Identity:** Padded strips act as side galleries, cover-lined flanks, or elevated balconies—never wide-open dead floor.

* **Doorway Aprons:** Every entrance maintains a `2-tile` clear apron at `elevation: 0` inside the room so cover, hazards, or pillars never block entry lanes.

## 2. Sunken & Multi-Tier Vertical Room Profiles (`y = -1..3`)

* **Sunken Rooms (`elevation: -1`):** Recessed channels or central basins linked to `elevation: 0` perimeter walkways via `isStair` steps (`Δy = ±1`). Works best in `Large` or `Huge` footprints so players have room to maneuver around trenches.

* **Vertical Rooms (`elevation: -1` to `3`):** Combine sunken trenches (`y = -1`), ground floor (`y = 0`), terraces/bridges (`y = 1..2`), and high tower perches (`y = 3`) on non-overlapping `(x, y)` cells.

* **Camera Occlusion Guardrail:** Tall `y = 2` and `y = 3` structures favor back/side edges or use camera-facing occlusion fading so foreground walls/towers do not block tactical visibility.

## 3. Up to Three Entry Points Per Edge (Multi-Portal Edges)

Each of the four room edges (`N`, `E`, `S`, `W`) can define up to **three portal lanes** (`0 = Left/Top`, `1 = Center`, `2 = Right/Bottom`):

* **Lane Spacing & Caps:** Each portal spans `2–3` tiles with solid wall/cover separation between adjacent openings. `Small` rooms cap at `1–2` entries per edge; `Standard`, `Large`, and `Huge` rooms can open up to `3` entries per edge.

* **Selective Opening:** Even when an edge defines 3 portal sockets, the generator opens `1`, `2`, or `3` connections per seed based on room role and graph loop edges—creating tight chokepoints on some seeds and wide multi-lane breaches on others.

* **Extraction Rule:** Keep `EXIT` focused around a single primary entry threshold for clean navigation and visual clarity.

## 4. Phased Integration Plan

### Phase 1: Size, Padding & Portal Definitions (`roomSpecs.js`)

* Define fixed size brackets (`SMALL`, `STANDARD`, `LARGE`, `HUGE`), rectangular side-padding presets, role-to-size weights, and up to 3 portal slots per edge.

### Phase 2: Macro-Grid Pitch & 7-Room Graph (`dungeonGenerator.js`)

* Set macro-slot spacing to `24` tiles so `Huge` (`16–18`) rooms plus corridors and `2`-tile aprons never collide.

* Preserve the 7-room Guarded Antechamber graph (`START`, `EXIT`, `ANTECHAMBER`, `KEY_A`, `KEY_B`, `BONUS`, `COMBAT` + 1 flanking loop) and run the flood-fill anti-softlock check before `ANTECHAMBER`/`EXIT`.

* Carve `1–3` corridor links across shared edges and tag `isStair`, `isBridge`, and `isFragileBridge` tiles.

### Phase 3: Grid Authority & Bounds (`GridManager.js`)

* Store `cover`, `elevation` (`-1..3`), `isStair`, `isBridge`, `isFragileBridge`, `bridgeIntact`, `roomId`, `role`, and `portalId` on `tiles[y][x]`.

* Track active floor bounding boxes (`minX, maxX, minY, maxY`) to avoid full `48×48` scans, enforce `Δy` step/drop/fall-damage rules, and keep zero-GC scratch objects (`_cellScratch`, `occupiedKeys`).

### Phase 4: 3D Geometry & Instanced Buckets (`roomBuilder3D.js` & `Minimap`)

* Build proportional structural slabs, full-depth plinths down to the lowest sub-floor so elevated towers/bridges never float, and doorway frames for up to 3 portals per edge.

* Bucket geometry into `InstancedMesh` groups keyed by grid coordinates for live cover degradation (`FULL` → `HALF`), fragile bridge collapse, and clean per-floor disposal (`disposeGroup()`).

* Update `Minimap` to reflect relative room dimensions/padding, elevation borders, and multi-portal corridor connections.

### Phase 5: Gameplay & AI Wiring (`FreeRoamController` & `CombatManager`)

* Handle squad compression/fan-out across multi-portal doorways, run the `PATROL → CHASE → SEARCH → RETURN` pod loop with room tethers, and cap active encounters at **2 pods** with staggered AT-Bar entry or wave reinforcements.

* Run the **1 Move + 1 Action** turn loop (with costs and cooldowns), lingering AoE ticks (`1–2` turns, including `y = -1` basin pooling), and step-down destructibility/fall damage.

## 5. Recommended Build Order

1. `roomSpecs.js` (size tiers, rectangular padding, 3-portal edge lanes, `-1..3` profiles)
2. `dungeonGenerator.js` + `GridManager.js` (7-room graph, multi-portal corridors, active bounds)
3. `roomBuilder3D.js` + `Minimap` (instanced multi-tier geometry, plinths, and scaled minimap)
4. `FreeRoamController` + `CombatManager` (chase AI, 2-pod cap, `1 Move + 1 Action`, lingering AoE, bridge collapse)