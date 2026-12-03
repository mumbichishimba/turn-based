# Project Aether-Fracture V1 — Multi-Tier Vertical Structures & Connecting Bridges Spec

**Design Goal:** Support rooms with multi-tier vertical structures spanning `elevation: -1` (sunken pits/trenches) up to `elevation: 3` (high towers/overlooks), staircases, and connecting bridges (`isBridge`) on your existing `2D` grid and Three.js `InstancedMesh` architecture—without stacked playable floors, multi-layer raycasting overhead, or progression softlocks.

## 1. Core Grid & Multi-Tier Elevation Rules (`-1..3`)

Use a **non-overlapping multi-tier elevation model (`-1, 0, 1, 2, 3`)** so pathfinding, line of sight, high-ground bonuses, and minimap rendering remain fast and deterministic:

* **Non-Overlapping Footprints:** Every `(x, y)` grid cell stores **one single surface elevation** (`-1` to `3`). Elevated towers, balconies, and bridges never stack on top of another playable room tile on the same `(x, y)` coordinate.
* **Elevation Tiers:**
  * **`y = -1` (Sunken):** Recessed trenches, dry basins, or hazard channels cut below the main floor.
  * **`y = 0` (Ground):** Standard room floors, main lanes, and doorways.
  * **`y = 1` (Low Terrace):** Raised dais platforms, stepped landings, and low walkways.
  * **`y = 2` (Mid Tier / Bridges):** Elevated ramparts and bridges spanning between towers or across `y = 0` / `y = -1` lanes.
  * **`y = 3` (High Tower / Overlook):** Tall watchtower decks and sniper/caster perches reached via stepped stairs/landings.
* **Ground Below Bridges:** Cells underneath a bridge remain at `elevation: 0` or `elevation: -1` (either walkable lower floor or non-walkable chasm), never a second playable room.

### Tile Metadata Schema

```
TileCell {
  cover: CoverType          // NONE | HALF | FULL | WALL
  elevation: -1 | 0 | 1 | 2 | 3
  isStair: boolean          // Allows orthogonal step between adjacent tiers (|Δy| === 1)
  isBridge: boolean         // Elevated span (typically y = 1 or 2) connecting structures
  isFragileBridge: boolean  // Can collapse from heavy/AoE/rift impact
  bridgeIntact: boolean     // False once a fragile bridge collapses
  roomId: number            // Room index (>= 0), CORRIDOR (-2), or VOID (-1)
}
```

## 2. Step-Delta Traversal & Fall Damage Rules

With five elevation tiers (`-1..3`), movement and knockback use explicit vertical delta (`Δy = toElev - fromElev`) rules:

1. **Normal Step (`|Δy| === 1`):** Allowed across orthogonal `isStair` tiles (e.g., `-1 ↔ 0`, `0 ↔ 1`, `1 ↔ 2`, `2 ↔ 3`) or stepped ramp sequences. Sheer `|Δy| >= 2` climbs are blocked during normal movement unless using a dedicated mobility skill.
2. **Deliberate Drop / Knockback (`Δy <= -1`):**
   * Dropping down 1 tier (`Δy = -1`) off an unguarded ledge is safe (`0` fall damage).
   * Dropping or being knocked off a **2+ tier drop** (`Δy <= -2`, such as `y = 2 → 0` or `y = 3 → 0`) deals **Scaled Fall Damage** (`|Δy|` or `(|Δy| - 1) * 2` HP, ignoring cover) and applies an **AT-Bar recovery delay** (`+15` delay).
3. **Asymmetric Vision & High-Ground Scaling:**
   * **High Ground (`Δy >= +1`):** Grants `+10%` Aim (or `+15%` when `Δy >= +2`), extends forward vision cone range, and allows ranged attacks to shoot over low `y = 0` Half Cover obstacles.
   * **Sunken Low Ground (`y = -1`):** Suffers low-ground accuracy penalty against elevated attackers and acts as a natural trap for lingering AoE zones and knockback shoves.

## 3. Structure Types Inside a Room

A single tactical room can combine sunken channels, raised towers, and bridges while strictly preserving **2-tile clear doorway aprons** at `elevation: 0`:

### A. Sunken Trenches & Basins (`elevation: -1`)

* **Footprint:** Recessed channels or central pits linked to `elevation: 0` via 1-tile stair steps (`isStair`).
* **Tactical Role:** Creates cover trenches from ranged fire at `y = 0` while exposing occupants to flanking fire from `y = 2..3` overlooks or lingering AoE hazards.

### B. Stepped Towers & Overlooks (`elevation: 1..3`)

* **Footprint:** Distinct `3×3` or `4×4` pads stepping up in `Δy = +1` increments (e.g., `0 → 1 → 2 → 3` via corner stairs and intermediate landings).
* **Camera Occlusion Guardrail:** Place tall `y = 2` and `y = 3` towers along the **north/west (back) edges** of rooms—or fade foreground tower meshes when an active unit steps behind them—so tall towers never block the isometric camera's view of lower tiles.
* **Parapet Cover:** Optional `CoverType.HALF` rims along exposed upper edges for **Parapet Stealth** and high-ground defense.

### C. Connecting Bridges (`isBridge: true`, typically `elevation: 1` or `2`)

* **Spanning Between Structures:** 1- to 2-tile-wide elevated walkways connecting two raised towers/landings across a `y = 0` lane or `y = -1` trench.
* **Standard vs. Fragile Bridges:**
  * **Standard Bridge (`isFragileBridge: false`):** Sturdy structural span for flanking and high-ground sightlines.
  * **Fragile Bridge (`isFragileBridge: true`):** Secondary/flanking span that collapses when struck by heavy/AoE/rift attacks.

### D. Anti-Softlock Rule for Multi-Tier Rooms

* **Guaranteed Route:** Every `y = 1..3` tower and `y = -1` trench must have at least one valid `|Δy| === 1` stair path back to `elevation: 0`.
* **Safe Collapse:** Only mark a bridge `isFragileBridge: true` if collapsing it never strands a required key, pedestal, or exit path.
* **Doorway Aprons:** Keep a clear `2-tile` radius at `elevation: 0` around every room doorway.

## 4. Fragile Bridge Collapse & Drop Resolution

When a fragile bridge (`isFragileBridge: true` and `bridgeIntact: true`) takes qualifying heavy/AoE/terrain-breaking damage:

1. **Collapse State Update:** Set `tile.bridgeIntact = false`, `tile.isBridge = false`, `tile.elevation = underElev` (`0` or `-1`), and set `tile.cover` to `CoverType.WALL` (if over an impassable chasm) or `CoverType.NONE` (if over a walkable floor/trench).
2. **Visual & Cache Sync:** Zero-scale the collapsed bridge instance in its `InstancedMesh` (or swap to broken-span rubble) and invalidate movement/LoS/highlight caches immediately.
3. **Units Standing on the Bridge:**
   * Any unit on a collapsed bridge tile drops to `underElev` (`y = 0` or `y = -1`).
   * **Scaled Fall Damage:** Applies fall damage based on the drop height (`|oldElev - underElev|`, e.g., `2` HP for a 2-tier drop from `y = 2` to `y = 0`, or `3` HP down to `y = -1`), ignoring cover, plus `+15` AT-Bar delay.
   * **Occupancy Safety:** If the landing cell is a chasm or already occupied, nudge the falling unit to the nearest free adjacent walkable cell at `underElev`.

## 5. 3D Rendering & Performance Notes (`InstancedMesh`)

* **Full-Depth Plinths:** Extend masonry/support columns for `y = 1..3` towers and bridges all the way down to `y = -1` (the lowest sub-floor plane) so elevated structures never appear to float above sunken tiles.
* **Instanced Geometry Buckets:** Reuse shared geometries/materials for floor slabs, stepped plinth blocks, stair flights, bridge decks/trusses, and parapets to stay well within your `< 50` draw call budget.
* **Zero-Allocation Updates:** Reuse scratch `THREE.Object3D` and `THREE.Vector3` instances when updating bridge collapses, unit heights, and camera target elevation smoothing.