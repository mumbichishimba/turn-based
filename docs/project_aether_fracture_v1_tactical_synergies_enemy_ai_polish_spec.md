# Project Aether-Fracture V1 — Tactical Synergies, Enemy AI & Polish Spec

**Design Goal:** Tie together the 7-room Guarded Antechamber graph, `-1..3` multi-tier elevation, safe step-down destructibility, and the `1 Move + 1 Action` combat loop into cohesive emergent tactics, smart enemy AI behavior, and readable visual feedback.

## 1. Vertical & Environmental Synergies (`-1..3`)

Elevation across `y = -1` (sunken basins) through `y = 3` (high towers) feeds directly into weapon reach, hazard propagation, and mobility:

* **Elevation Range Scaling (`Δy = attackerElev - targetElev`):**
  * **High Ground Reach (`Δy > 0`):** Ranged attacks and spells gain `+1` tile of max range per tier above the target (capped at `+2` tiles from a `y = 3` tower), rewarding claims on `y = 2` bridges and `y = 3` overlooks.
  * **Steep Uphill Penalty (`Δy <= -2`):** Ranged attacks fired steeply uphill lose `-1` tile of max range (minimum range `2`) in addition to low-ground aim penalties.
* **Sunken Basin (`y = -1`) Hazard Pooling:**
  * Casting a **lingering AoE zone** onto or directly adjacent to a `y = -1` sunken channel floods connected sunken tiles at `y = -1` (up to a cap of `6` tiles).
  * Turns sunken trenches into high-risk elemental traps while elevated `y = 1..2` bridges remain safely above the pooled hazard.
* **Controlled Ledge Drops & Drop-Strikes:**
  * Agile/light units can spend their Move action to safely vault down `Δy = -2` without taking fall damage.
  * Executing a melee attack immediately after dropping onto a lower target grants a flat `+1` impact damage bonus (within the bounded multiplier ceiling).

## 2. Enemy AI Vertical & Hazard Awareness

Enemy pods read elevation, fragile bridges, and lingering AoE zones so encounters play dynamically across multi-tier rooms:

### Pod Behavior Archetypes

| AI Role | Tactical Priority | Vertical & Hazard Behavior |
| :--- | :--- | :--- |
| **Marksman** | High-ground sightlines & ranged focus fire | Prioritizes pathing up stairs onto `y = 2` bridges or `y = 3` towers during scamper and combat turns. |
| **Controller** | Chokepoint denial & status setup | Targets stairs, narrow bridges, and `y = -1` basins with lingering AoE zones to cut off player advances. |
| **Rusher** | Flanking lanes & backline pressure | Uses flanking loop corridors or safe `Δy = -1` drops to close distance on casters/rangers. |

### Pathfinding Cost Weights & Self-Preservation

* **Hazard Avoidance (`+15` A* Path Cost):** Tiles inside an active `LingeringZone` receive a high traversal penalty so enemies route around hazards unless no alternative path exists or they are forcibly displaced into them.
* **Fragile Bridge Caution (`+10` A* Path Cost when damaged):** Enemies avoid lingering on weakened `isFragileBridge` spans when safer high-ground cover is available.
* **Knockback Awareness:** AI evaluates adjacent `Δy <= -2` ledges and sunken hazards when selecting push/displacement abilities.

## 3. Run Continuity & Squad Progression

Carryover tension across rooms and floors gives the dead-end **Bonus Room** and **2-Key Soft Gate** strategic weight:

* **Intra-Floor Resource Persistence:** Squad HP and Aether/Energy pools persist across rooms within a floor, making the optional dead-end `BONUS` room a calculated detour before climbing to the fortified `ANTECHAMBER`.
* **Floor-Clear Tactical Relic Draft:** Completing a floor (crossing the `EXIT` portal) presents **1 of 2 minor squad passives** for the run:
  * *Grapple Boots:* Ignore fall damage on drops up to `Δy = -2`.
  * *Shatter Rounds:* Basic attacks crack `CoverType.FULL` into `CoverType.HALF` rubble.
  * *Aether Capacitor:* Start every combat encounter with `+1` bonus squad Aether.
  * *Vanguard Plating:* `+1` flat Armor on the first turn of each combat.

## 4. Multi-Tier Visual Readability & Telegraphs

To keep `1 Move + 1 Action` decisions fast and guesswork-free across `-1..3` terrain:

1. **Elevation Contour Tinting (`InstancedMesh` Color Buffer):**
   * Apply subtle per-tier brightness/hue shifts (`y = -1` cool slate shadow, `y = 0` neutral stone, `y = 1..2` warm limestone, `y = 3` bright capstone trim) so height tiers read clearly at a glance.
2. **Ghost LoS & Candidate Tile Preview:**
   * Hovering over a valid movement tile previews line-of-sight lines, cover states, and hit percentages from *that destination tile* before committing the Move.
3. **Knockback Landing & Fall Preview:**
   * Hovering a target with a displacement skill (`Shield Bash`, `Gale Surge`) highlights the projected landing tile and displays the exact `|Δy|` fall damage (`-2` / `-3` HP) or lingering-zone trigger on the target badge.
4. **Lingering Zone & Fragile Prop Affordances:**
   * Render active `LingeringZone` cells with a pulsing perimeter border and turn-counter badge (`1T` / `2T`), and mark breakable pillars/bridges with cracked fault-line trim and a `[Fragile]` tooltip tag.
5. **URL Hash Seed Sync (`#seed=...`):**
   * Sync the active floor seed to `window.location.hash` and display it in the corner HUD so interesting or buggy layouts can be reloaded or shared instantly.