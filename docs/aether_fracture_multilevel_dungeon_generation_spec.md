# Aether-Fracture --- Multi-Level Dungeon Floor Generation

## Navigation Surface & Elevation System Specification

**Document status:** Design specification\
**Project:** Aether-Fracture\
**Target implementation:** Three.js prototype, with engine-independent
JSON for Godot 4\
**Architecture:** Hybrid macro-graph + section graph +
navigation-surface graph\
**Generation model:** Handcrafted landmarks, reusable room templates,
and procedural geometry\
**Verticality model:** Dungeon-profile driven; supports multiple
elevations and connected levels\
**Coordinate envelope:** Logical elevation levels `Y = -5 … +10`

------------------------------------------------------------------------

## 1. Purpose

This document defines the foundation for generating and traversing
multi-level dungeon floors in Aether-Fracture. It focuses first on the
**Navigation Surface & Elevation System** because room composition,
vertical connectors, tactical movement, squad formations, minimap
representation, and validation all depend on a reliable representation
of walkable space.

The goal is not simply to stack conventional floors. A dungeon is a
connected three-dimensional architectural environment. A single room may
contain several walkable levels; separate rooms may connect through
stairs, ramps, bridges, lifts, shafts, or other transitions; and a
section may begin at a non-zero elevation when it attaches to another
section.

The system must support:

-   Broad, multi-section dungeon complexes rather than only compact room
    chains.
-   Rooms with internal balconies, mezzanines, pits, sunken arenas,
    galleries, towers, and suspended platforms.
-   Multiple walkable surfaces at the same XZ location, provided they
    occupy different heights.
-   Continuous free-roam navigation and XCOM-style tactical movement
    using the same underlying world representation.
-   Deterministic generation and serialization shared by Three.js and
    Godot 4.
-   Validation that proves required spaces are reachable before geometry
    and encounters are finalized.

This document extends the current V1 floor generator. It does not
discard its useful rules; it scopes them as one supported floor profile.

## 2. Existing V1 Baseline and Compatibility

The current V1 specifications establish a compact and readable floor
model. The following rules remain valid for the **Compact Tactical
Floor** profile:

  -----------------------------------------------------------------------
  Existing rule                       Treatment in the multi-level system
  ----------------------------------- -----------------------------------
  `3×3` macro-slot grid, `16×16`      Retained as one compact layout
  tiles per slot, `48×48` total       strategy, not the universal dungeon
                                      size

  6--7 active rooms and 2--3 empty    Retained for the compact profile;
  void slots                          larger profiles use sections and
                                      larger macro layouts

  One flanking loop                   Retained as a profile-level graph
                                      rule where appropriate

  3-tile-wide corridors               Remains the standard squad corridor
                                      width; templates may define wider
                                      halls

  2-tile doorway aprons               Retained as a default clearance
                                      rule

  `START`, `COMBAT`, `KEY_A`,         Retained as progression roles that
  `KEY_B`, `BONUS`, `ANTECHAMBER`,    can be assigned to rooms in larger
  `EXIT` roles                        complexes

  One key unlocks the exit; two keys  Preserved as the existing soft-gate
  remove Antechamber fortification    rule

  Cleared rooms stay cleared          Preserved

  `UNSEEN → DISCOVERED → CLEARED`     Preserved at room level and
  minimap states                      extended with section/elevation
                                      visibility

  Binary elevation `0 \| 1`           Replaced by a multi-level surface
                                      model; old values map to logical
                                      elevations 0 and +1

  Optional `4×4` raised platform      Re-expressed as a small internal
                                      navigation surface with an explicit
                                      transition

  Tile fields such as `cover`,        Replaced by surface-aware
  `elevation`, `isStair`, `roomId`    navigation records; compatibility
                                      adapters can expose legacy tile
                                      data

  Formation slots must be walkable    Replaced by route- and
  and on the leader's elevation       surface-aware formation validation
  -----------------------------------------------------------------------

The existing V1 progression rules remain independent of how many
physical levels a room contains. A `KEY_A` room can be a single-level
chamber or a multi-level vault; its role and reward state do not change.

### 2.1 Floor profiles

The generator should expose profiles rather than force every floor into
one scale:

1.  **Compact Tactical Floor** --- approximately the existing 3×3 /
    48×48 model, with limited elevation changes.
2.  **Multi-Section Dungeon Floor** --- several connected architectural
    sections, each with its own room graph and vertical structure.
3.  **Vertical Landmark Floor** --- fewer but much larger spaces, such
    as a tower, chasm complex, foundry, or grand sanctum.
4.  **Hybrid Complex Floor** --- a combination of compact room clusters,
    large landmark spaces, and procedural connective caverns.

A floor profile controls macro dimensions, room count ranges, section
count, verticality budget, connector frequency, and expected traversal
time.

## 3. Core Architecture

### 3.1 One connected spatial environment

A dungeon floor is not a list of independent flat maps. It is a
connected spatial environment with multiple kinds of structure.

The system separates five conceptual layers:

1.  **Dungeon Complex** --- the generated floor/instance, progression
    graph, sections, landmarks, entry and exit.
2.  **Dungeon Sections** --- architectural and gameplay subdivisions
    such as Fortress, Crypt, Foundry, Cavern Network, or Ancient Vault.
3.  **Rooms and Spaces** --- halls, chambers, courtyards, galleries,
    towers, shafts, corridors, and irregular caverns.
4.  **Navigation Surfaces** --- the actual walkable surfaces within
    those spaces.
5.  **Geometry and Gameplay Objects** --- floors, walls, stairs,
    bridges, cover, traps, encounters, doors, terminals, and props.

A room can own several navigation surfaces. A surface can be connected
to surfaces in the same room or in another room. A room connection in
the macro graph is only an architectural/progression relationship; it is
not proof that a traversable path exists.

### 3.2 Three cooperating graphs

Use three graph layers with distinct responsibilities.

#### A. Macro dungeon graph

Represents progression and room/section relationships:

-   Which spaces exist.
-   Which rooms are connected conceptually.
-   Which spaces contain keys, rewards, encounters, bosses, or exits.
-   Which edges are locked, optional, one-way, or conditional.
-   Which section leads to which other section.

It does not calculate character movement.

#### B. Section and room composition graph

Represents architectural containment and attachment:

-   Section membership.
-   Room membership.
-   Entry and exit sockets.
-   Room template composition.
-   Spatial adjacency and attachment constraints.
-   Section-level elevation ranges and theme rules.

#### C. Navigation-surface graph

Represents actual traversability:

-   Walkable surfaces.
-   Surface-to-surface transitions.
-   Transition direction and traversal cost.
-   Clearance, slope, headroom, and movement restrictions.
-   Current character position and reachable destinations.

The navigation-surface graph is the authority for movement. The other
graphs must resolve their required connections into valid navigation
paths.

### 3.3 Key invariant

**Every required progression edge must resolve to at least one valid
path through navigation surfaces and transitions.**

A room being adjacent to another room does not make the doorway
traversable. A staircase prop does not create a traversal connection
unless its endpoints and geometry are registered. A bridge that visually
spans a gap is invalid if its walkable deck is disconnected from either
endpoint.

## 4. Coordinate System and Elevation

### 4.1 World axes

Use a consistent engine-independent convention:

-   `X`: horizontal east/west.
-   `Z`: horizontal north/south.
-   `Y`: vertical height.
-   Navigation footprint calculations occur in the XZ plane.
-   Elevation is represented in world-space Y and by a logical elevation
    value.

Three.js and Godot adapters may use different internal coordinate
conventions, but serialized dungeon data must preserve this canonical
meaning.

### 4.2 Grid scale

Retain the project's current base planning scale:

-   One navigation cell: `2m × 2m` in XZ.
-   A nominal vertical storey reference: `3m`.
-   These are design defaults, not a requirement that every surface be a
    regular grid or every elevation step be exactly one storey.

The logical elevation envelope is `-5` through `+10`. Elevation values
are labels/levels used for organization and rules; they are not
automatically converted to `3m × elevation` without a profile-specific
mapping.

### 4.3 Elevation bands

Suggested semantic bands:

  -----------------------------------------------------------------------
  Logical elevation                   Typical interpretation
  ----------------------------------- -----------------------------------
  `-5 … -4`                           Deep subterranean / abyssal

  `-3 … -2`                           Lower subterranean, deep crypts,
                                      lower foundry

  `-1`                                Sunken floors, basements, pits,
                                      drainage levels

  `0`                                 Main ground / primary floor

  `+1 … +2`                           Raised platforms, galleries,
                                      balconies, mezzanines

  `+3 … +5`                           Upper floors, towers, high walkways

  `+6 … +8`                           High towers, elevated structures,
                                      suspended architecture

  `+9 … +10`                          Exceptional heights, monumental
                                      structures, magical/technological
                                      platforms
  -----------------------------------------------------------------------

A dungeon profile may use only a subset. A shallow ruin may use `-1…+2`;
a vertical vault may use most of the range.

### 4.4 Local and absolute elevation

Every section has an **absolute elevation anchor** and may define local
offsets for templates.

Example:

-   Section A begins at absolute elevation `0`.
-   It descends to an exit socket at `-1`.
-   Section B attaches at that socket.
-   Section B's local base plane is therefore anchored at absolute `-1`,
    not reset to `0`.

This formalizes the existing stepped-section requirement: an attached
sub-plane or one-room-deep section can inherit the elevation of the
entry/exit axis.

Store both values where useful:

``` js
{
  localElevation: 0,
  absoluteElevation: -1
}
```

The local value supports reusable templates; the absolute value supports
world placement, collision, rendering, and navigation.

### 4.5 Elevation is not floor identity

Do not use a single integer elevation as a unique floor identifier.

Two distinct surfaces can share the same elevation. Two surfaces can
overlap in XZ while occupying different Y positions. A room may have a
ground surface at elevation `0`, a balcony at `+2`, and a sunken pit at
`-1`.

Use explicit identifiers:

-   `sectionId`
-   `roomId`
-   `surfaceId`
-   `transitionId`

## 5. Navigation Surface Model

### 5.1 Definition

A navigation surface is a continuous or discretized region on which a
unit can stand and move. Examples include:

-   Ground floor.
-   Balcony.
-   Mezzanine.
-   Sunken arena floor.
-   Bridge deck.
-   Stair landing.
-   Elevator platform.
-   Cavern ledge.
-   Rooftop walkway.

A surface is not necessarily a complete room and is not necessarily a
single tile. It may be a polygon, a set of grid cells, or a
template-defined walkable region.

### 5.2 Required surface properties

Each surface must define:

-   Stable unique ID.
-   Owning section and room.
-   Surface type.
-   Absolute elevation or height representation.
-   Walkable boundary/footprint.
-   Walkability state.
-   Collision and clearance metadata.
-   Movement cost modifiers.
-   Tactical metadata support.
-   Links to transitions.
-   Optional rendering/geometry reference.

Illustrative schema:

``` js
{
  id: "surface_grand_hall_ground",
  sectionId: "section_fortress",
  roomId: "room_grand_hall",
  type: "FLOOR",
  elevation: 0,
  heightMode: "FLAT",
  walkable: true,

  footprint: {
    shape: "POLYGON",
    points: [
      [-10, -10],
      [10, -10],
      [10, 10],
      [-10, 10]
    ]
  },

  clearance: {
    minHeadroom: 2.4,
    minWidth: 1.0
  },

  movement: {
    baseCost: 1.0,
    tags: []
  },

  tactical: {
    enabled: true,
    gridResolution: 1
  }
}
```

The example is illustrative. Production schema should version these
fields and define units explicitly.

### 5.3 Surface types

Initial supported types:

-   `FLOOR`
-   `PLATFORM`
-   `BALCONY`
-   `MEZZANINE`
-   `BRIDGE_DECK`
-   `STAIR_LANDING`
-   `RAMP`
-   `ELEVATOR_PLATFORM`
-   `LEDGE`
-   `ROOFTOP`
-   `CAVERN_FLOOR`
-   `CATWALK`

Types describe intended use and can drive default rules. They must not
replace the explicit walkability and geometry data.

### 5.4 Surface boundaries

Use a boundary representation that can support irregular room shapes.

Recommended initial approach:

-   Store a 2D XZ polygon for each flat surface.
-   Allow holes/cut-outs where needed.
-   Use multiple polygons for disconnected walkable islands that share a
    logical surface definition only when that does not complicate
    connectivity.
-   Split surfaces when different height, movement, ownership, or
    transition rules apply.
-   For curved or sloped geometry, use a height function or sampled
    triangulated mesh in addition to the XZ boundary.

A simple rectangle is a valid polygon. Procedural caverns can use
irregular polygons. Handcrafted landmarks can provide authored polygons.

### 5.5 Multiple surfaces at the same XZ

The system must support stacked/overlapping surfaces.

Example: a hall has a ground floor at `Y=0` and an overhead balcony at
`Y=+3`. A character at `(X=4, Z=2)` may be on either surface depending
on the active surface ID.

Therefore:

-   `worldToGrid(x,z)` alone is insufficient to identify a navigation
    location.
-   A navigation location must include a `surfaceId` or a resolved
    vertical hit.
-   Raycasts must return the surface identity, not merely the XZ cell.
-   Collision and pathfinding must distinguish overhead floors from the
    walkable surface below.
-   Tactical occupancy must be keyed by surface-aware cell identity.

Recommended location representation:

``` js
{
  surfaceId: "surface_gallery_upper",
  cell: { x: 12, z: 8 },
  world: { x: 24, y: 3, z: 16 }
}
```

### 5.6 Surface subdivision

Large surfaces can be subdivided into navigation cells for tactical
play. Do not force all world geometry to be built from those cells.

The surface is the world/navigation source. Tactical cells are a derived
representation.

This keeps irregular caverns, curved stairs, and handcrafted room
geometry possible while still supporting deterministic grid-based
combat.

## 6. Navigation Cells and Tactical Grid Adapter

### 6.1 World navigation versus tactical navigation

Free-roam movement and tactical combat must use the same walkable world.
Tactical mode should not create a separate incompatible map.

The tactical grid is generated from or mapped onto navigation surfaces
when needed.

Each tactical cell should include:

``` js
{
  id: "cell_surface_gallery_12_8",
  surfaceId: "surface_gallery_upper",
  roomId: "room_grand_hall",
  sectionId: "section_fortress",

  grid: { x: 12, z: 8 },
  worldCenter: { x: 24, y: 3, z: 16 },

  walkable: true,
  occupiedBy: null,

  movementCost: 1,
  cover: {
    type: "HALF",
    directions: ["NORTH"]
  },

  traversalLinks: ["transition_stair_01"],
  fallRisk: false,
  lineOfSightGroup: "gallery_upper"
}
```

The schema can be optimized later; these fields express the minimum
conceptual requirements.

### 6.2 Cell identity

A cell key must include the surface identity:

``` js
const cellKey = `${surfaceId}:${x}:${z}`;
```

Never use only `x:z` for occupancy or pathfinding when surfaces can
overlap vertically.

### 6.3 Tactical grid generation

For each tactical-enabled surface:

1.  Determine its navigable polygon.
2.  Generate candidate cells at the configured tactical resolution.
3.  Reject cells outside the polygon or inside holes.
4.  Reject cells blocked by static geometry.
5.  Check character-sized clearance.
6.  Sample the surface height at each cell center.
7.  Attach cover, hazard, LOS, and movement metadata.
8.  Build adjacency links within the surface.
9.  Add transition edges for stairs, ramps, ladders, lifts, bridges, and
    other connectors.
10. Validate connectivity and cell-to-surface correspondence.

The grid can be cached by dungeon seed and surface version.

### 6.4 Large creatures and non-standard footprints

Movement validation must consider unit footprint, not only the center
cell.

A large creature may occupy multiple adjacent cells on one surface or
require a wider navigation corridor. The movement adapter should query
clearance using the unit's footprint profile.

## 7. Vertical Transition System

### 7.1 First-class connectors

A vertical connector is an architectural object that creates a traversal
relationship between navigation surfaces.

Supported connector types:

-   `STRAIGHT_STAIRCASE`
-   `CURVED_STAIRCASE`
-   `SPIRAL_STAIRCASE`
-   `RAMP`
-   `LADDER`
-   `BRIDGE`
-   `ELEVATOR`
-   `VERTICAL_SHAFT`
-   `DROP_LEDGE`
-   `LIFT_PLATFORM`

A decorative staircase mesh without a registered transition is not
traversable.

### 7.2 Connector data

Each connector must define:

-   Stable ID and type.
-   Start and end surface IDs.
-   Entry and exit positions/sockets.
-   Directionality.
-   Traversal mode and cost.
-   Required clearance.
-   Geometry/template reference.
-   Tactical movement rules.
-   Optional state requirements (locked, powered, activated, collapsed).
-   Validation status.

Example:

``` js
{
  id: "transition_grand_stair_01",
  type: "STRAIGHT_STAIRCASE",

  from: {
    surfaceId: "surface_hall_ground",
    socketId: "socket_hall_stair_bottom"
  },

  to: {
    surfaceId: "surface_gallery_upper",
    socketId: "socket_gallery_stair_top"
  },

  direction: "BIDIRECTIONAL",

  traversal: {
    mode: "WALK",
    movementCostMultiplier: 1.25,
    requiresAction: false
  },

  geometry: {
    templateId: "staircase_grand_3m",
    width: 3,
    hasLanding: true
  },

  state: "ACTIVE"
}
```

### 7.3 Connector endpoint rules

A connector is valid only when:

1.  Both endpoint surfaces exist.
2.  Both endpoints are walkable or have an explicit interaction/boarding
    rule.
3.  The connector geometry reaches both endpoints.
4.  The connector's width and clearance satisfy its traversal profile.
5.  The directionality matches the intended traversal.
6.  Its traversal edge is present in the navigation graph.
7.  No blocking wall, void, or incompatible geometry interrupts the
    path.

### 7.4 Stairs

Stairs must be represented as a sequence of walkable segments or a
continuous traversable ramp-like surface, not as a single teleport edge.

A staircase may contain:

-   Bottom approach.
-   Stair run.
-   Intermediate landing(s).
-   Upper stair run.
-   Top landing.

For tactical movement, stair cells or segments carry movement cost and
elevation change. For free roam, character movement follows the physical
stair surface.

Three-tile-wide stairs remain the standard squad-friendly width.
Landmark staircases may be wider.

### 7.5 Ramps

Ramps provide continuous elevation change over horizontal distance.

Rules:

-   Enforce maximum slope per movement profile.
-   Ensure adequate width.
-   Sample surface height along the ramp.
-   Avoid abrupt height discontinuities at endpoints.
-   Mark tactical movement cost based on slope/length.
-   Permit a ramp to connect surfaces at different elevations when
    geometry and clearance are valid.

### 7.6 Ladders

Ladders are narrow connectors and may be restricted by unit type.

Rules:

-   Define climb direction.
-   Define whether units can climb while carrying/using certain
    equipment.
-   Define tactical AP cost.
-   Define whether a squad can follow in sequence.
-   Do not treat a ladder as a normal walkable floor surface unless the
    movement implementation explicitly models climb segments.

### 7.7 Bridges and catwalks

A bridge connects two or more surfaces across a gap.

Rules:

-   Deck must have a continuous walkable surface.
-   Both ends must attach to valid surfaces.
-   Support requirements must be satisfied unless the section explicitly
    permits suspended/magical/technological construction.
-   Width determines unit and squad throughput.
-   Bridge edges may be exposed to ranged attacks and knockback.
-   A destroyed bridge must update navigation connectivity and
    progression validation.

### 7.8 Elevators and lifts

An elevator is a stateful transition.

It must define:

-   Platform surface ID.
-   Available stop surfaces.
-   Current stop.
-   Activation/power state.
-   Travel duration or tactical cost.
-   Whether units can ride together.
-   Whether the lift can be called from either endpoint.
-   Failure/collapse behavior if relevant.

The elevator platform is itself a navigation surface. Its connections to
fixed floors are conditional edges.

### 7.9 Drop ledges and one-way transitions

A drop ledge may be a one-way transition from a higher surface to a
lower surface.

Rules:

-   Directionality must be explicit.
-   The landing surface must be valid.
-   Fall height and damage/exposure must be calculated.
-   The reverse route must exist separately if climbing back is
    possible.
-   Progression validation must ensure that a one-way drop cannot strand
    the party before a required objective unless intentional.

## 8. Navigation Graph and Pathfinding

### 8.1 Graph structure

Represent navigation as a graph whose nodes are surface-aware navigation
regions or tactical cells and whose edges represent valid movement.

Two levels are useful:

-   **Surface graph:** coarse graph for section connectivity, route
    planning, and structural validation.
-   **Cell graph:** detailed graph for tactical movement and local
    pathfinding.

Do not build one enormous, highly detailed graph for every use case if a
coarse graph can answer the question.

### 8.2 Edge types

Initial edge types:

-   `WALK`
-   `STAIR`
-   `RAMP`
-   `LADDER`
-   `BRIDGE`
-   `ELEVATOR`
-   `DROP`
-   `JUMP` (only if a game mechanic explicitly supports it)
-   `INTERACTION` (for doors or mechanisms that change traversal state)

Each edge includes directionality, cost, state, and movement
restrictions.

### 8.3 Pathfinding

Use A\* for tactical cell-to-cell paths. Use a coarse graph search for
section/room reachability.

The heuristic must remain admissible for the movement model. When
connectors introduce unusual movement costs or vertical movement, use a
heuristic that does not overestimate the remaining path cost.

Path cost can combine:

-   Horizontal distance.
-   Vertical movement.
-   Connector-specific cost.
-   Terrain cost.
-   Hazard cost.
-   Tactical exposure preference (for AI, not necessarily player path
    validity).

### 8.4 Surface-aware path request

A path request must identify both start and destination surfaces:

``` js
{
  start: {
    surfaceId: "surface_hall_ground",
    position: { x: 4, z: 6 }
  },
  goal: {
    surfaceId: "surface_gallery_upper",
    position: { x: 14, z: 3 }
  },
  movementProfile: "SQUAD_INFANTRY",
  mode: "FREE_ROAM"
}
```

A path may traverse several surfaces and connector edges. It must not
silently snap to a different surface because the XZ coordinates overlap.

### 8.5 Dynamic navigation changes

Doors, lifts, bridges, destructible structures, traps, and moving
platforms can alter graph connectivity.

Use stateful edges and update only the affected local graph region when
possible.

Examples:

-   A locked door changes an edge from blocked to traversable after
    activation.
-   A powered lift enables its stop-to-stop edges.
-   A destroyed bridge removes its traversal edges.
-   A lowered drawbridge creates a new edge.
-   A collapsed floor removes or changes a surface region.

## 9. Collision, Clearance, and Surface Resolution

### 9.1 Separate visual geometry from navigation authority

Meshes are not the navigation database. Geometry may be detailed,
irregular, or instanced; navigation surfaces provide the authoritative
walkable representation.

A collision query should resolve:

-   Which surface is beneath/containing the unit.
-   Whether the unit footprint fits.
-   Whether headroom is sufficient.
-   Whether a transition is available.
-   Whether the unit can traverse the requested movement mode.

### 9.2 Surface resolution

When resolving a world position:

1.  Query candidate surfaces whose XZ bounds contain the position.
2.  Evaluate each candidate's height at that XZ location.
3.  Reject surfaces outside the vertical query range.
4.  Check collision and occupancy.
5.  Select the surface consistent with the unit's current surface and
    movement context.
6.  If multiple candidates remain, use an explicit raycast or transition
    context rather than arbitrary nearest-height selection.

This prevents a unit on a balcony from being resolved onto the ground
floor directly below it.

### 9.3 Headroom

Every walkable region needs a minimum headroom requirement based on unit
profile.

Examples:

-   Standard humanoid.
-   Large humanoid.
-   Large beast.
-   Crawling/small creature.
-   Flying unit (if supported separately).

Overhead balconies and low tunnels must not accidentally block the wrong
surface or permit units whose collision volume cannot fit.

### 9.4 Walls and void boundaries

The existing V1 wall-culling approach can remain as a rendering
optimization for simple tile-based sections. For multi-level rooms, wall
visibility must also consider:

-   Which surface the wall bounds.
-   Whether a wall is above/below another surface.
-   Whether it occludes the camera.
-   Whether it blocks movement or line of sight.
-   Whether it is an outer boundary, parapet, railing, or drop edge.

Do not use the old single tile `cover` value as the sole source of
wall/collision truth.

## 10. Squad Formation Integration

The current formation helper projects follower slots around the leader
and rejects slots that are blocked or on a different elevation. That
rule works for a flat floor but is too restrictive for multi-level
navigation.

### 10.1 Updated formation principle

A follower's ideal slot is valid when it lies on a compatible walkable
surface and can be reached through the navigation graph. It does not
have to share the leader's elevation at every instant.

During stair traversal, for example, the leader may be on a stair
segment while followers are on the lower landing, stair run, or upper
landing.

### 10.2 Formation slot resolution

For each follower:

1.  Project the desired local-space formation offset.
2.  Resolve the candidate position to a surface using the leader's
    current surface and nearby transition context.
3.  Check walkability, clearance, unit footprint, and occupancy.
4.  If valid and reachable, use the slot.
5.  If invalid, use the follower's breadcrumb position or a nearby valid
    formation slot.
6.  Never snap the follower vertically through a floor or balcony.
7.  Re-form once the party reaches a sufficiently wide, stable surface.

### 10.3 Formation movement along connectors

Connectors need squad traversal behavior:

-   Stairs: followers queue or spread across the available width.
-   Narrow ladders: traverse sequentially.
-   Elevators: board according to capacity.
-   Bridges: maintain spacing and avoid pushing units off edges.
-   Narrow doors: preserve the existing traffic-management behavior.

The standard 3-tile corridor remains useful for squad movement and
should remain the default.

### 10.4 Breadcrumbs

Breadcrumbs must store surface identity as well as world position:

``` js
{
  worldPosition: { x: 12, y: 3, z: 8 },
  surfaceId: "surface_gallery_upper",
  timestamp: 12345
}
```

This prevents followers from targeting a breadcrumb that is directly
above/below their current floor but inaccessible.

## 11. Tactical Combat Integration

### 11.1 Same world, tactical overlay

Combat uses the same navigation surfaces as free roam. The tactical
system derives cells, movement costs, cover, and line-of-sight metadata
from those surfaces.

### 11.2 Elevation-aware combat

Tactical rules should support:

-   High-ground advantages.
-   Directional cover and parapets.
-   Vertical line of sight.
-   Overhead obstruction.
-   Ranged attacks between balconies and lower floors.
-   Area effects on one or multiple levels.
-   Fall/knockback interactions at ledges.
-   Bridges and stairs as chokepoints.
-   Units occupying different surfaces at identical XZ coordinates.

### 11.3 Line of sight

Line of sight must operate in 3D.

A basic implementation can cast from attacker and target aim points and
test against blocking geometry. More advanced tactical previews can use
surface and obstruction metadata to explain why a shot is blocked.

Do not infer line of sight solely from room IDs or 2D cell adjacency.

### 11.4 Cover

Cover belongs to a world-space boundary/object and is evaluated relative
to attacker direction and target position.

A balcony parapet may provide cover to a unit on the balcony while also
blocking shots from below. A wall on the lower floor may not protect a
unit on the upper gallery.

### 11.5 Patrols and encounter placement

Patrol waypoints must reference a surface-aware location. The existing
V1 ground-only waypoint filter should be generalized.

Enemy pods can be deliberately distributed across levels:

-   Ranged units on balconies.
-   Ambushers beneath bridges.
-   Heavy units guarding stairs.
-   A commander on a raised dais.
-   Reinforcements entering from a lower crypt or upper gallery.

Encounter validation must ensure every required unit has a valid spawn
surface and reachable or intentionally inaccessible tactical position.

## 12. Room and Section Composition

### 12.1 Room composition

A room is composed from:

1.  Base footprint and boundary.
2.  Navigation surfaces.
3.  Vertical connectors.
4.  Architectural geometry.
5.  Gameplay composition.

A room remains one room even when it contains several elevations.

Example: a Grand Hall may include:

-   Main hall floor at `0`.
-   Sunken arena at `-1`.
-   Side galleries at `+2`.
-   Upper balcony at `+3`.
-   Rear platform at `+4`.

These surfaces may connect through staircases, ramps, lifts, or drops.

### 12.2 Section composition

A section is a major architectural subdivision. Example section
profiles:

  -----------------------------------------------------------------------
  Section profile         Typical content         Suggested elevation
                                                  band
  ----------------------- ----------------------- -----------------------
  Fortress                Halls, towers,          `0 … +6`
                          battlements, galleries  

  Crypt                   Tombs, burial chambers, `-3 … 0`
                          pits                    

  Cavern Network          Irregular chambers,     `-5 … +3`
                          ledges, chasms          

  Foundry                 Machinery, casting      `-2 … +4`
                          halls, drainage pits,   
                          cranes                  

  Sanctuary               Temples, sanctums,      `-1 … +5`
                          raised altars           

  Prison                  Cells, guard halls,     `-2 … +3`
                          lower passages          

  Ancient Vault           Suspended platforms,    `-3 … +6`
                          monumental chambers     
  -----------------------------------------------------------------------

These are defaults, not hard limits. A floor profile can override them.

### 12.3 Section entry/exit sockets

Every section template should declare:

-   Entry socket(s).
-   Exit socket(s).
-   Socket direction.
-   Socket elevation.
-   Allowed connector types.
-   Required clearance.
-   Whether the socket can accept an elevation offset.
-   Whether the section may be rotated or mirrored.

When sections are connected, the organizer resolves socket alignment and
elevation. It must not simply place every section at `Y=0`.

### 12.4 One-room-deep attached sections

For the previously established one-room-deep stepped sections:

-   The section's entry socket inherits the connected exit's absolute
    elevation.
-   Its internal local elevations are offset from that anchor.
-   The section's exit elevation is computed from its local layout.
-   The next attached section inherits that exit elevation.
-   The organizer validates the entire chain for collision,
    reachability, and vertical-envelope limits.

This allows a route to descend or climb progressively without forcing
every attached section back to a common baseline.

## 13. Room Template and Procedural Generation Strategy

Use the selected hybrid approach:

-   **Handcrafted landmarks:** boss rooms, major sanctums, unique puzzle
    chambers, signature architectural spaces.
-   **Reusable templates:** common halls, combat rooms, galleries,
    courtyards, vaults, foundry bays, crypt chambers.
-   **Procedural geometry:** caverns, irregular passages, natural
    chasms, broken platforms, erosion, and connective spaces.

Templates should define:

-   Footprint and allowed transforms.
-   Entry/exit sockets.
-   Surface definitions.
-   Relative elevation relationships.
-   Connector attachment zones.
-   Clearance and support requirements.
-   Theme compatibility.
-   Gameplay compatibility.
-   Optional composition patterns.

### 13.1 Reusable vertical composition patterns

Initial composition library:

-   **Sunken Arena:** perimeter floor with a lower central combat
    surface.
-   **Grand Gallery:** large ground hall with balconies and upper
    walkways.
-   **Vertical Pit:** deep shaft with ledges, bridges, and lower floor.
-   **Suspended Chamber:** platforms separated by voids and connected by
    bridges/lifts.
-   **Vertical Tower:** stacked landings and rooms connected by stairs
    or spiral stairs.
-   **Layered Cavern:** irregular natural surfaces at multiple heights.
-   **Foundry Stack:** lower drainage level, main casting floor, upper
    crane/mezzanine.
-   **Crypt Descent:** stepped burial chambers connected by stairs and
    drops.

Patterns may be nested or combined. For example, a Grand Gallery may
contain a Sunken Arena and connect to a Vertical Tower.

## 14. Generation Pipeline

The generation pipeline should be deterministic and stage-based. Each
stage emits data that later stages consume. Validation failures should
trigger local repair before a full floor reroll.

### Pass 1 --- Initialize floor profile

-   Read seed and floor profile.
-   Establish macro dimensions and vertical envelope.
-   Select section count and verticality budget.
-   Load theme and room/template pools.
-   Initialize deterministic random streams.

### Pass 2 --- Build macro progression graph

-   Create entry, exit, key, bonus, boss, and encounter roles as
    required.
-   Apply profile-specific room count and branch rules.
-   Preserve the existing compact profile's 6--7 room / one-loop logic.
-   Validate progression and leaf/loop constraints before geometry.

### Pass 3 --- Create section graph

-   Partition the complex into architectural sections.
-   Assign section profiles and theme rules.
-   Define section entry/exit sockets.
-   Establish required and optional section links.

### Pass 4 --- Resolve vertical zones

-   Assign each section an absolute elevation anchor and allowed range.
-   Resolve stepped attachment rules.
-   Reserve room for vertical landmarks and connectors.
-   Reject plans that exceed `-5 … +10` unless the selected profile
    explicitly expands it.

### Pass 5 --- Place rooms and templates

-   Place handcrafted landmarks first.
-   Place required progression rooms.
-   Place reusable templates.
-   Fill irregular gaps with procedural spaces.
-   Respect socket direction, footprint, clearance, and adjacency
    constraints.

### Pass 6 --- Generate navigation surfaces

-   Instantiate surface definitions from room templates.
-   Convert local elevations to absolute elevations.
-   Generate irregular surface boundaries where required.
-   Create surface IDs and ownership links.

### Pass 7 --- Generate vertical connectors

-   Match compatible surface sockets.
-   Select connector type based on elevation difference, horizontal
    space, theme, and traversal rules.
-   Generate connector geometry and navigation edges.
-   Ensure every required room/section connection resolves to a
    traversable route.

### Pass 8 --- Construct geometry

-   Build floors, walls, stairs, bridges, ramps, lifts, platforms,
    railings, and supports.
-   Generate collision proxies.
-   Apply visibility/culling rules.
-   Keep rendering geometry separate from navigation authority.

### Pass 9 --- Generate gameplay

-   Place encounters, cover, patrol waypoints, traps, puzzles,
    terminals, loot, and doors.
-   Use surface-aware spawn positions.
-   Apply existing key and Antechamber progression logic.
-   Ensure tactical objectives are reachable.

### Pass 10 --- Validate, repair, and finalize

-   Run structural, navigation, progression, tactical, and performance
    validation.
-   Repair the affected room, connector, or section.
-   Re-run dependent validations.
-   Abort after configured repair limits and report a generation failure
    rather than emitting an invalid dungeon.
-   Serialize the final data and seed.

## 15. Validation Rules

Validation is mandatory. A visually plausible dungeon is not valid until
its navigation and progression rules pass.

### 15.1 Structural validation

-   Every room belongs to a valid section.
-   Every surface has a unique ID and valid owner.
-   Every surface has a valid boundary and height definition.
-   Surfaces do not intersect in impossible ways.
-   Overlapping XZ surfaces are allowed only when vertical separation
    and collision rules make them valid.
-   Required structural supports exist, or the template explicitly
    declares magical/technological suspension.
-   Stair, ramp, bridge, and lift geometry aligns with its sockets.

### 15.2 Navigation validation

-   Every required surface is reachable from the entry through valid
    transitions.
-   Every connector references valid endpoint surfaces.
-   Every connector has valid geometry and traversal edges.
-   Required paths have sufficient width and headroom.
-   No blocking object seals a required path.
-   One-way transitions do not create unintended softlocks.
-   Every tactical cell maps to a valid surface.
-   Unit footprint constraints are respected.

### 15.3 Progression validation

-   Required key rooms are reachable.
-   Exit remains locked/unlocked according to the established key state
    machine.
-   The existing rule remains: one key unlocks EXIT; two keys remove
    Antechamber fortification.
-   Required objectives can be completed before the exit.
-   Optional branches may be unreachable only when intentionally gated.
-   Safe extraction remains non-combat, as defined by the V1 spec.

### 15.4 Tactical validation

-   Encounter spawn surfaces are valid.
-   Units have adequate space for their footprints.
-   Patrol waypoints are walkable and surface-aware.
-   Cover references valid geometry.
-   Tactical paths exist for units expected to move.
-   Line-of-sight tests account for vertical obstruction.
-   Fall and knockback destinations are valid where those mechanics
    apply.

### 15.5 Performance validation

-   Surface and cell counts remain within profile budgets.
-   Navigation graph construction is bounded.
-   Repeated geometry uses instancing where appropriate.
-   Wall culling does not remove required visible boundaries.
-   Section streaming does not unload active navigation dependencies.
-   Tactical grids can be generated on demand and cached.

### 15.6 Repair strategy

Use targeted repair in this order:

1.  Repair connector placement or endpoint alignment.
2.  Repair the affected surface boundary or local geometry.
3.  Replace the affected room template.
4.  Regenerate the affected section.
5.  Regenerate the floor only when local repair cannot restore validity.

Every repair attempt must use deterministic sub-seeds so the same input
seed and repair policy reproduce the same result.

## 16. Minimap and Exploration Integration

Preserve the current room-state model:

`UNSEEN → DISCOVERED → CLEARED`

The multi-level system extends how discovered architecture is displayed;
it does not change the meaning of those states.

### 16.1 Default minimap

-   Continue to show discovered room/section outlines.
-   Preserve the player marker and active enemy pod indicators.
-   Preserve cleared-room appearance.
-   Keep unexplored rooms hidden even if they have already been
    generated.

### 16.2 Elevation awareness

Add:

-   Player's current elevation/surface indicator.
-   Up/down indicators at discovered vertical transitions.
-   Connector icons for stairs, ladders, lifts, and drops.
-   Optional nearby-level outlines where the player has discovered the
    space.
-   A floor/section selector for already discovered architecture.

Do not reveal unseen room layouts merely because they exist in generated
data.

### 16.3 Multi-level display modes

Initial implementation can provide:

1.  **Current Level:** displays the player's current elevation band and
    connected nearby spaces.
2.  **Section View:** displays discovered spaces within the current
    section.
3.  **Complex View:** displays discovered section relationships and
    major vertical connectors.

Avoid overcomplicating the first prototype. Current Level plus simple
up/down indicators is sufficient for the initial milestone.

## 17. Data Schema and Serialization

### 17.1 Engine-independent principle

The generated dungeon JSON must not contain Three.js meshes, Godot
nodes, engine object references, or runtime-only pointers.

It should contain stable IDs, numeric data, template identifiers,
geometry descriptions, and gameplay metadata. Each engine builds its own
runtime objects from this shared representation.

### 17.2 Suggested top-level structure

``` js
{
  schemaVersion: "2.0",
  seed: 123456789,
  profileId: "MULTI_SECTION_FORTRESS",

  bounds: {
    minElevation: -5,
    maxElevation: 10,
    cellSize: 2,
    nominalStoreyHeight: 3
  },

  sections: [],
  rooms: [],
  surfaces: [],
  transitions: [],
  macroGraph: {},
  navigationGraph: {},
  gameplay: {}
}
```

### 17.3 Room record

``` js
{
  id: "room_grand_hall",
  sectionId: "section_fortress",
  role: "COMBAT",
  templateId: "GRAND_GALLERY_A",

  transform: {
    position: { x: 0, y: 0, z: 0 },
    rotationY: 90
  },

  footprint: {
    shape: "POLYGON",
    points: []
  },

  surfaceIds: [
    "surface_hall_ground",
    "surface_hall_balcony",
    "surface_hall_sunken"
  ],

  transitionIds: [
    "transition_stair_01",
    "transition_lift_01"
  ]
}
```

### 17.4 Surface record

``` js
{
  id: "surface_hall_balcony",
  sectionId: "section_fortress",
  roomId: "room_grand_hall",
  type: "BALCONY",

  localElevation: 2,
  absoluteElevation: 2,

  boundary: {
    shape: "POLYGON",
    points: []
  },

  height: {
    mode: "FLAT",
    value: 6
  },

  walkable: true,
  tacticalEnabled: true,

  clearance: {
    minHeadroom: 2.4,
    minWidth: 1.0
  },

  tags: ["ELEVATED", "COVERED"]
}
```

The `height.value` shown is illustrative world-space height in metres;
the production schema must define whether the project stores absolute
world height directly or derives it from an elevation mapping. Do not
mix the two interpretations.

### 17.5 Transition record

``` js
{
  id: "transition_stair_01",
  type: "STRAIGHT_STAIRCASE",

  fromSurfaceId: "surface_hall_ground",
  toSurfaceId: "surface_hall_balcony",

  direction: "BIDIRECTIONAL",

  geometryTemplateId: "GRAND_STAIR_3M",
  traversalMode: "WALK",

  movementCostMultiplier: 1.25,
  state: "ACTIVE"
}
```

### 17.6 Stable identifiers and deterministic seeds

-   IDs must be deterministic within a generated floor.
-   Use stable generation-stage identifiers and local indices.
-   Separate random streams for macro graph, room selection, surface
    layout, connectors, geometry dressing, and gameplay.
-   A change to decorative prop generation should not reshuffle the
    macro graph.
-   Save seed, profile, schema version, and player-modified world state.

## 18. Module Architecture

Suggested module organization:

``` text
src/dungeon/
  core/
    dungeonGenerator.js
    dungeonSeed.js
    dungeonProfile.js
    generationContext.js

  graph/
    macroGraph.js
    sectionGraph.js
    navigationGraph.js

  sections/
    sectionGenerator.js
    sectionProfiles.js
    sectionOrganizer.js
    sectionSockets.js

  rooms/
    roomGenerator.js
    roomTemplates.js
    roomComposer.js
    roomShapes.js
    roomValidator.js

  navigation/
    navigationSurface.js
    surfaceRegistry.js
    surfaceResolver.js
    navigationCell.js
    navigationQuery.js
    pathfinder.js

  vertical/
    elevationManager.js
    verticalConnector.js
    staircaseGenerator.js
    rampGenerator.js
    bridgeGenerator.js
    elevatorGenerator.js
    ladderGenerator.js
    verticalValidator.js

  geometry/
    floorBuilder.js
    wallBuilder.js
    stairBuilder.js
    platformBuilder.js
    structuralSupport.js
    collisionBuilder.js

  gameplay/
    encounterGenerator.js
    coverGenerator.js
    patrolGenerator.js
    puzzleGenerator.js

  validation/
    dungeonValidator.js
    connectivityValidator.js
    collisionValidator.js
    progressionValidator.js
    tacticalValidator.js

  export/
    dungeonSerializer.js
    dungeonSchema.js

src/battle/
  navigationAdapter.js
  tacticalGridGenerator.js
  formationHelper.js
  lineOfSight.js
  coverResolver.js

src/ui/
  minimap.js
  dungeonLevelSelector.js
```

The names are a recommended organization, not a requirement to create
every file at once.

## 19. Migration Plan from V1

Do not rewrite every subsystem simultaneously. Introduce the surface
model behind adapters.

### Stage 1 --- Add surface identity

-   Add `surfaceId` to generated walkable regions/cells.
-   Keep the existing `GridManager` API working through an adapter.
-   Map current elevation `0` and `1` to surface records.
-   Keep existing compact floor generation output available.

### Stage 2 --- Add multiple surfaces per room

-   Convert the optional 4×4 raised platform into a real surface.
-   Add a registered stair transition.
-   Support multiple surface IDs within one room.
-   Update occupancy and world-position resolution.

### Stage 3 --- Add vertical connectors

-   Implement staircase and ramp first.
-   Add bridge and drop transitions.
-   Add ladder and elevator after basic navigation is stable.
-   Validate endpoints and traversal edges.

### Stage 4 --- Update formations and tactical grid

-   Make formation slots surface-aware.
-   Store surface IDs in breadcrumbs.
-   Derive tactical cells per surface.
-   Update cover, LOS, patrols, and encounter placement.

### Stage 5 --- Add multi-level templates and sections

-   Implement Grand Gallery, Sunken Arena, Vertical Pit, and Layered
    Cavern.
-   Add section sockets and inherited elevation anchors.
-   Connect multiple sections into a larger complex.

### Stage 6 --- Minimap, persistence, and optimization

-   Add elevation indicators and section view.
-   Serialize the new schema.
-   Add selective regeneration and section-based visibility/streaming.
-   Profile navigation and rendering performance.

## 20. First Technical Prototype

Build one **Ancient Fortress Complex** as the vertical-navigation test
environment.

Suggested spaces:

  Space                Elevation Purpose
  ------------------ ----------- -------------------------------------------
  Entrance Hall              `0` Starting area and navigation baseline
  Grand Gallery             `+2` Balcony and upper-level traversal
  Watchtower           `+4 … +6` Stair/spiral-stair test
  Sunken Courtyard          `-1` Downward transition and open combat space
  Burial Crypt              `-3` Lower section connection
  Ancient Vault             `-5` Deepest connected destination
  Suspended Bridge          `+2` Bridge traversal and exposure
  Mechanical Lift      `-3 … +2` Stateful multi-stop connector

The prototype should demonstrate:

1.  Walking between surfaces in one room.
2.  Moving through a staircase with multiple segments/landings.
3.  Crossing a bridge.
4.  Riding an elevator between different levels.
5.  Entering a connected section whose base elevation is inherited from
    its entry socket.
6.  Navigating surfaces that overlap in XZ.
7.  Squad followers traversing stairs without snapping through floors.
8.  Tactical movement across multiple elevations.
9.  Ranged line of sight between upper and lower surfaces.
10. Minimap elevation indicators.
11. Deterministic regeneration from the same seed.

The prototype is successful when all required routes are traversable,
surface identity remains correct during movement, and the same seed
produces the same structural layout.

## 21. Non-Goals and Deferred Decisions

To keep the first implementation manageable, defer:

-   Fully free-form voxel terrain.
-   Arbitrary physics-based climbing.
-   Procedural destruction of every architectural component.
-   Complex moving platforms beyond a basic elevator.
-   Flying navigation as a general movement mode.
-   Fully continuous tactical movement without a grid.
-   Automatic generation of every conceivable connector type.

These can be added when the core surface graph is proven.

## 22. Final Design Decisions

The following decisions are treated as established for this design:

1.  Use **Architecture C: Hybrid architecture**.
2.  Support **all levels of verticality depending on dungeon type**.
3.  Support **medium-to-large floors with multiple connected sections**.
4.  Use **hybrid templates and procedural geometry**.
5.  Treat a dungeon as one connected spatial environment, not a stack of
    unrelated flat floors.
6.  Allow rooms to contain multiple navigation surfaces.
7.  Make vertical connectors first-class traversal objects.
8.  Use a navigation-surface graph as the authority for movement.
9.  Derive tactical grids from navigation surfaces.
10. Preserve the existing V1 progression and exploration rules unless a
    future design decision explicitly changes them.
11. Preserve the logical vertical envelope `Y = -5 … +10` as the current
    target.
12. Support inherited elevation anchors for attached stepped sections.

## 23. Recommended Immediate Next Step

Implement the **Navigation Surface Foundation** before expanding the
room generator:

1.  Define and validate the surface JSON schema.
2.  Implement a surface registry and world-position-to-surface resolver.
3.  Implement surface-aware navigation cells and occupancy.
4.  Implement a simple navigation graph and A\* path query.
5.  Convert the existing V1 flat floor and its optional raised platform
    into the new representation.
6.  Add one staircase transition and verify free-roam movement.
7.  Update squad formation breadcrumbs and slot resolution to carry
    `surfaceId`.

Once this foundation works, multi-level room templates and full
multi-section dungeon generation can be added without repeatedly
changing the movement model.
