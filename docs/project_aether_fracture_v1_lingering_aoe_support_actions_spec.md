# Project Aether-Fracture V1 — Lingering AoE & Support Actions Spec

**Design Goal:** Define concrete **lingering AoE attacks** (1–2 turn zones including magma, poison, ice, shock, and rifts) and **tactical support actions** (heals, shields, buffs, cleanses, and mobility/utility) tuned for the **1 Move + 1 Action** economy, resource costs, cooldowns, and `-1..3` vertical/destructible terrain.

## 1. Action Economy Integration (`1 Move + 1 Action`)

Both lingering AoE attacks and support actions consume the unit's **Action** (`canAct = false` after use) and respect:

* **Costs & Cooldowns:** Every action lists its Aether/Energy cost and turn cooldown (`cooldownTurns`). Basic Attack (`0` cost, `0` CD) and universal **Guard / Hunker** or **Overwatch** (`0` cost, `0` CD) remain available as reliable fallbacks.

* **Movement Flexibility:** A unit can **Move then Act** or **Act then Move** (e.g., drop a lingering hazard or cast a shield/buff and step back into cover), provided `canMove` is still `true`.

* **Bounded Multipliers & Falloff:** Keep damage/healing/shield numbers calibrated so encounters take 2–3 solid actions rather than trivializing fights.

## 2. Lingering AoE Attacks (1–2 Turns)

Lingering AoE attacks spawn a `LingeringZone` in `CombatManager` for `1` or `2` turns, shaping movement lanes, punishing clumping, and interacting with elevation and destructible props.

### Damage & Area-Denial Zones

| Skill / Attack | Archetype / Source | Area & Duration | Lingering Effect (`activeZones`) | Terrain, Elevation & Destruction Notes |
| ----- | ----- | ----- | ----- | ----- |
| **Magma Fissure** | Pyromancer / Flame | `3×2` line or `3×3` burst (`2 Turns`) | **Molten Slag:** Fire tick damage at turn/round tick + inflicts *Burn*. | Pools into connected `y = -1` sunken basin cells (up to cap); ignites *Venomous Cloud*. |
| **Venomous Cloud** | Ranger / Cultist Pod | `3×3` area (`2 Turns`) | **Toxic Mire:** Poison tick damage (ignores flat Armor) + `-15%` Accuracy. | Clouds sightlines; cleared/dispersed early if struck by a Wind/Gale effect. |
| **Arcane Rift Pulse** | Arcane Caster / Anomaly | `2×2` or cross (`1 Turn`) | **Unstable Rift:** Pulls `1` tile inward on cast; Arcane tick damage + `+10` AT-Bar delay. | Cracks `FULL` cover/pillars to `HALF` cover on cast and damages `isFragileBridge` spans. |
| **Scorched Cinder Wake** | Pyromancer / Vanguard | `4-tile` line (`2 Turns`) | **Cinder Trail:** Moderate fire tick damage + doubles movement cost (`2` tiles/step) across zone. | Useful for locking down a doorway or stair landing against `Rusher` pods. |

### Control & Terrain-Altering Zones

| Skill / Attack | Archetype / Source | Area & Duration | Lingering Effect (`activeZones`) | Terrain, Elevation & Destruction Notes |
| ----- | ----- | ----- | ----- | ----- |
| **Glacial Rime** | Stormcaller / Frost | `3×3` area (`2 Turns`) | **Black Ice:** Light frost tick; units moving/starting in zone lose `-2` Move Range and risk *Slip* (`+15` AT delay). | Knockback on *Black Ice* slides targets an extra `1` tile (can push off ledges/bridges). |
| **Static Conduit Field** | Stormcaller / Magi | `3×3` cross (`2 Turns`) | **Charged Grid:** Shock tick damage; lightning/metal hits chain `50%` splash to adjacent units inside zone. | Expands radius slightly on metal bridges or `Conduit Vault` floor channels. |
| **Tectonic Slag Barricade** | Lithomancer | `3-tile` line (`2 Turns`) | **Jagged Rubble:** Grants temporary `HALF` cover and `+1` move cost to cross. | Crumbles cleanly when `turnsRemaining` reaches `0`; never blocks progression paths. |
| **Radiant Sanctum** | Paladin / Vanguard | `3×3` area (`2 Turns`) | **Consecrated Ground:** Small ally heal/regen on tick; Radiant damage to corrupted/alien foes. | Purges overlapping *Arcane Rift* or *Toxic Mire* tiles on cast. |

### Elemental Zone Overlap Rules

When a newly cast zone overlaps existing `activeZones` cells, resolve in priority order:

1. **Ignition (`Fire/Magma` + `Venomous Cloud`):** Detonates poison tiles for a one-time burst (`1.25×` base power), clears the poison cloud, and leaves `1` turn of *Molten Slag*.

2. **Purge (`Radiant Sanctum` vs. `Arcane Rift` / `Venomous Cloud`):** Strips opposing hazards on overlapping cells and leaves *Consecrated Ground*.

3. **Conductive Flood (`Static Conduit` + `Glacial Rime`):** Melts ice into electrified water for `1` turn, chaining shock damage across connected zone cells.

## 3. Support Actions (Heals, Shields, Buffs, Cleanses & Utility)

Support actions give non-damage turns strong tactical weight—especially in multi-pod encounters, `1..3` vertical rooms, and intra-floor resource management.

### Healing & Protective Actions

| Support Action | Target & Range | Effect | Cost & Cooldown | Tactical Use Case |
| ----- | ----- | ----- | ----- | ----- |
| **Aether Mend** | Single Ally (`Range 3–4`, LoS) | Restores moderate HP (`~50–65%` of a basic attack's damage scale). | Low Aether cost, `2` turns CD | Stabilizes a frontline unit holding cover or recovering from bridge-fall damage. |
| **Aegis Barrier** | Single Ally (`Range 3–4`, LoS) | Grants temporary **Aether Shield** (`+X` buffer HP absorbed before real HP) for `2` turns. | Moderate Aether cost, `2` turns CD | Pre-buffs a unit breaching a doorway or climbing stairs into a pod's sightline. |
| **Bastion Ward** | Small AoE (`Radius 1` around caster or target) | Grants light **Aether Shield** + `+1` Armor for `1` turn to allies in area. | High Aether cost, `3` turns CD | Cushions group damage when caught by two pods or an enemy AoE opener. |

### Buffs, Cleanses & Tactical Utility Actions

| Support Action | Target & Range | Effect | Cost & Cooldown | Tactical Use Case |
| ----- | ----- | ----- | ----- | ----- |
| **Purifying Pulse** | Single Ally or `Radius 1` (`Range 3–4`) | Cleanses negative statuses (*Burn*, *Shocked*, *Slowed*, *Marked*) and grants brief status immunity (`1` turn). | Low Aether cost, `2` turns CD | Clears lingering hazard debuffs before a unit moves or attacks. |
| **Chrono Surge / Haste** | Single Ally (`Range 3–4`, LoS) | Advances target ally on the AT-Bar (`-20` delay) and grants `+1` Move Range for their next turn. | Moderate Aether cost, `3` turns CD | Lets a unit claim a `y = 2..3` high-ground tower or focus down a priority target sooner. |
| **Guiding Beacon / Focus** | Single Ally (`Range 4–5`, LoS) | Grants `+15%` Aim and `+1` ranged reach (up to cap) for `1` turn. | Low Aether cost, `2` turns CD | Pairs with Marksmen/casters holding high ground or shooting across cover. |
| **Grapple / Lift Tether** | Ally or Self (`Range 3–4`, elevation-aware) | Pulls/lifts a target across a `1`-tile gap or up/down a `Δy = ±1..2` elevation step without triggering fall damage. | Moderate Aether cost, `2` turns CD | Repositions units out of sunken basins (`y = -1`) or lingering AoE zones onto safer tiers. |

### Universal Zero-Cost Actions (`0` Aether, `0` Cooldown)

* **Guard / Hunker:** Doubles active cover mitigation and grants slight status resistance until the unit's next turn.

* **Overwatch:** Enters a ready stance covering a sightline cone; triggers a reaction shot with reduced accuracy against the first enemy that moves through the covered area.

## 4. Implementation Checklist for `CombatManager` & UI

* **Zone & Shield State:** Store `activeZones` on `CombatManager` and `shield` / `cooldowns` per unit so UI badges show remaining turns (`1T` / `2T`), shield values, and skill cooldowns clearly.

* **Tick Order:** Resolve zone expiration/ticks and status durations at a single deterministic point in the turn/round cycle, and clear all active zones and temporary combat buffs on encounter end or floor reset.

* **Preview & Readability:** Highlight lingering AoE footprints and support target areas before confirming an Action so players can read overlap rules, high-ground reach, and safe landing tiles at a glance.