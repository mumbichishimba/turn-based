# Project Aether-Fracture V1 — Vertical Structures & Connecting Bridges Spec

**Design Goal:** Support rooms with multiple elevated structures (`elevation: 1`), staircases, and connecting bridges (`isBridge`) on your existing `2D` grid and Three.js `InstancedMesh` architecture—without stacked rooms, 3D raycasting overhead, or progression softlocks.

## 1. Core Grid & Elevation Rules

Keep elevation strictly **binary (`0 | 1`)** across the map so pathfinding, line of sight, high-ground bonuses, and minimap rendering remain fast and predictable:

* **Non-Overlapping Footprints:** Every `elevation: 1` platform, tower pad, or bridge occupies its own `(x, y)` cells—never stacked directly above another playable room on the same `(x, y)`.
* **Ground Below Bridges:** Cells underneath a bridge remain at `elevation: 0` (either walkable floor or non-walkable pit/chasm, never a second playable room).
* **Stair & Bridge Connectivity:**
  * **Stairs (`isStair: true`):** Bridge `elevation: 0` and `elevation: 1` along orthogonal steps.
  * **Bridges (`isBridge: true`):** Elevated spans (`elevation: 1`) that connect two `elevation: 1` structures or cross over lower-tier floor/pit tiles.

### Tile Metadata Fields

```
TileCell {
  cover: CoverType          // NONE | HALF | FULL | WALL
  elevation: 0 | 1          // Binary vertical tier
  isStair: boolean          // Allows vertical step between 0 and 1
  isBridge: boolean         // Elevated span connecting structures/lanes
  isFragileBridge: boolean  // Can collapse from heavy/AoE/rift impact
  bridgeIntact: boolean     // False once a fragile bridge collapses
  roomId: number            // Room index (>= 0), CORRIDOR (-2), or VOID (-1)
}

```

## 2. Structure Types Inside a Room

A single tactical room can combine one or more of these structures while strictly preserving **2-tile clear doorway aprons**:

### A. Raised Platforms & Tower Pads (`elevation: 1`)
* **Footprint:** Typically `3×3` to `4×4` tiles placed in corners or along non-door walls.
* **Stair Access:** Every raised pad or connected bridge network must have **at least one stair link** (`isStair`) to `elevation: 0` so units can climb up and down cleanly.
* **Parapet / Cover:** Optional low `CoverType.HALF` parapet along exposed edges for **Parapet Stealth** (`0 → 1` relaxed vision) and `+10%` High Ground aim.

### B. Connecting Bridges (`isBridge: true`)
* **Spanning Between Structures:** A 1- to 2-tile-wide elevated walkway (`elevation: 1`, `isBridge: true`) linking two `elevation: 1` platforms/towers or crossing over a central lower lane/pit.
* **Main vs. Flanking/Fragile Bridges:**
  * **Standard Bridge (`isFragileBridge: false`):** Reliable elevated walkway for movement, flanking, and high-ground ranged sightlines.
  * **Fragile Bridge (`isFragileBridge: true`):** Side or secondary bridge that can collapse when hit by heavy/AoE attacks or terrain-breaking skills.

### C. Anti-Softlock Rule for Bridges & Stairs
* **Never Break Progression:** A bridge may be marked `isFragileBridge: true` **only** if removing it does not strand a required objective or leave zero valid path between required rooms/keys/exit—or if a stair/drop-and-climb route remains available.
* **Doorway Aprons:** Never place a stair, bridge end, or cover block within **2 tiles** of any room doorway.

## 3. Bridge Collapse & Fall Damage Rules

When a fragile bridge (`isFragileBridge: true` and `bridgeIntact: true`) takes a qualifying heavy hit, AoE/rift blast, or terrain-shattering strike:

1. **Collapse State Update:** Set `tile.bridgeIntact = false`, `tile.isBridge = false`, `tile.elevation = 0`, and set `tile.cover` to `CoverType.WALL` (if over a chasm/pit) or `CoverType.NONE` (if over a walkable lower floor).
2. **Visual & Cache Sync:** Zero-scale the collapsed bridge instance in its `InstancedMesh` (or swap to a broken-span/rubble transform) and refresh movement/LoS/highlight caches.
3. **Units Standing on the Bridge:**
   * Any unit occupying a collapsed bridge cell drops to `elevation: 0` (`y = 0`).
   * **Fall Damage:** Deals flat **Fall Damage** (e.g., `2` HP, ignoring cover, tuned so it stings without cheap instant-kills) plus an **AT-Bar delay** (e.g., `+15`) for losing footing.
   * **Occupancy Safety:** If the underlying `elevation: 0` cell is a pit or already occupied, snap/nudge the falling unit to the nearest free adjacent walkable cell on `elevation: 0`.

## 4. 3D Rendering & Performance Notes (`InstancedMesh`)

* **Group by Geometry Role:** Reuse shared geometries/materials for raised slabs, stair steps, bridge decks/trusses, and railings so draw calls stay well under your `< 50` budget.
* **Zero-Allocation Updates:** Reuse scratch `THREE.Object3D` and `THREE.Vector3` instances when updating bridge collapse scales or unit elevation heights.