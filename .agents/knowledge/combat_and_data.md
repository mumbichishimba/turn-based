# Combat Mechanics, Units, Zones & AI

## Unit Roster (`src/data/units.js`, `src/data/skills.js`, `src/data/basicAttacks.js`)

### Radiant Squad (`Faction.RADIANT = 0`)
| Class (`key`) | HP | Armor | SPD | Move | Skills (`4` per class, incl. Support Act-then-Move) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Knight** (`knight`) | 12 | 1 | 95 | 5 | `shield_bash`, `aegis_stance` (Support), `radiant_sanctum` (AoE Zone), `bastion_ward` (Support) |
| **Ranger** (`ranger`) | 8 | 0 | 115 | 6 | `pinning_shot`, `radiant_execution`, `venomous_cloud` (AoE Zone), `guiding_beacon` (Support) |
| **Stormcaller** (`stormcaller`) | 8 | 0 | 105 | 5 | `arc_bolt`, `gale_surge`, `glacial_rime` (AoE Zone), `chrono_surge` (Support) |
| **Lithomancer** (`lithomancer`) | 10 | 1 | 100 | 5 | `ferric_bulwark`, `iron_mend` (Support), `magma_fissure` (AoE Zone), `purifying_pulse` (Support) |

### Magitech-AI Opposition (`Faction.MAGITECH = 1`)
Rendered in `UnitController` with distinct procedurally striped canvas textures, hexagonal base rings, and an Archon crown halo (`51430a1`):

| Enemy (`key`) | HP | Armor | SPD | Move | Base Crit | Skills |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Striker-Shell** (`striker_shell`) | 7 | 0 | 120 | 7 | 15% | `phase_lunge`, `rending_slash` |
| **Aether-Fusilier** (`aether_fusilier`) | 8 | 0 | 100 | 5 | 10% | `suppressive_beam`, `arcane_mark` |
| **Archon-Vessel** (`archon_vessel`) | 14 | 2 | 85 | 4 | 10% | `telegraphed_rift` (AT +40 detonation), `siphon_ward` |

---

## Turn Structure, AP & AT Timeline (`src/battle/combatManager.js`)

- **Action Points:** Each unit begins its turn with **2 AP** (`AT_BONUSES = ['CRIT', 'HEAL', 'ZERO_AP']` randomly boost timeline slots).
- **Act-then-Move Support:** Skills with `isSupport: true` (`aegis_stance`, `bastion_ward`, `guiding_beacon`, `chrono_surge`, `iron_mend`, `purifying_pulse`) cost `1 AP` without ending the turn if Move (`1 AP`) remains; offensive attacks/skills end the turn.
- **Enemy action pacing:** AI turns pause between follow-up actions and before the timeline advances after a turn-ending action. Pauses scale with game speed and vary by action type, with presentation-only timing jitter.
- **Defense & Reactions:** `GUARD` / `HUNKERED` doubles effective cover defense (`2×`), `OVERWATCH` triggers reaction shots on movement (blocked by `PINNED`), and `aegis_stance` provides `50%` mitigation + melee auto-counter.
- **Roguelike Run Loop:** HP & Armor carry over between waves (`saveSquadRunState`), with a 2-choice **Tactical Relic Draft** between waves.

---

## Damage Math & Elevation Rules (`src/battle/damageCalculator.js`)

- **Aim & Cover:** Base aim is modified by cover (`HALF`, `FULL`, `HUNKERED` 2× defense), Flanking (cancels directional cover), Elevation (`+10%` higher, `+15%` ≥2 tiers higher, `-10%` uphill), Statuses (`FOCUSED` +15%, `POISONED` -15%, `MARKED` +15% enemy hit, `SUPPRESSED` -25%), and clamped to **`[5, 100]`**.
- **Ranged Reach Scaling:** Attacks get `+1` range per `1` elevation above target (`+2` on `y >= 2` drop) and `-1` when shooting steeply uphill (min 2); melee range stays `1`.
- **Projectile Distance Curves (`getDistanceModifiers`):**
  - `short`: `<=2` tiles `+10% Aim, +1 DMG`; `>=5` `-5%/tile` (max -15%).
  - `medium`: `<=2` `+5% Aim`; `>=6` `-5%/tile` (max -15%), `-1 DMG` at `>=8`.
  - `long`: `<=2` `-15% Aim` (Point-Blank); `4–7` `+5% Aim` (Optimal); `>=9` `-5%/tile` (max -10%).
- **Mitigation & Synergies (`resolveAttack`):** Shield absorbs damage before HP; `SHOCKED` adds `+2` damage; `0.7×` secondary AoE splash falloff; `Drop-Strike` adds `+1` damage when striking from higher elevation; Knockback (`resolveKnockback`) checks wall slams (`+2` dmg) and multi-tier ledge drops (`dropTiers` fall damage) and blocks knocking upward without stairs.

---

## Lingering AoE Zones & Elemental Overlaps

Active zones in `combatManager.lingeringZones` (`CONSECRATED`, `TOXIC_MIRE`, `BLACK_ICE`, `MOLTEN_SLAG`, `ELECTRIFIED`, `HAZARD`, `RIFT`) tick at turn start and trigger combos via `_resolveZoneOverlaps`:

| New Zone × Existing Zone | Reaction | Effect |
| :--- | :--- | :--- |
| `MOLTEN_SLAG` × `TOXIC_MIRE` | **IGNITION** | Instant `5` armor-ignoring AoE burst on overlapped units + strips poison into burning `MOLTEN_SLAG` (1T) |
| `CONSECRATED` × (`RIFT` / `TOXIC_MIRE` / `HAZARD`) | **PURGE** | Strips negative zones in overlap tiles while consecrated ground persists |
| (`HAZARD` / `ELECTRIFIED`) × `BLACK_ICE` | **CONDUCTIVE_FLOOD** | Melts ice into `3` dmg + `SHOCKED` electrified water (`ELECTRIFIED`, 1T) |
| `HAZARD` (Gale Surge) × `TOXIC_MIRE` | **WIND_DISPERSAL** | Blows away toxic cloud cells immediately |

- **Statuses (`StatusType` in `src/data/statuses.js` — 15 total):** `NONE`, `PINNED` (-2 Move, blocks Overwatch), `SHOCKED` (+2 incoming dmg), `BLEEDING`, `BURNING`, `POISONED` (-15% Aim), `CHILLED` (-2 Move), `MARKED` (+15% attacker Hit), `SUPPRESSED` (-25% Aim + overwatch trap), `AEGIS_STANCE`, `IRON_ARMOR`, `HUNKERED` (2× cover def), `FOCUSED` (+15% Aim), `IMMUNE` (blocks negative statuses), `HASTED` (+1 Move).

---

## Enemy AI, Stealth Patrol & Relics

- **Tactical AI (`src/battle/enemyAI.js`):** Evaluates high-ground advantage, cover safety, flanking, fragile bridges, and actively routes units out of pending Archon `TELEGRAPH_RIFT` zones before acting.
- **Stealth Free-Roam (`src/roam/patrolManager.js`):** Pods cycle `PATROL` -> `SUSPICIOUS` -> `ALERT` (chasing leader) -> `SEARCH` -> `RETURN`. Tactical setup pauses continuous roam and advances every patrol unit one step after each squad move/hold; visible enemies get individual vision cones. Detection interrupts into a standard encounter, an in-range field strike immediately starts combat (preemptively if the patrol is unaware or flanked), and a manual commit starts an `AMBUSH` opening. Nearby `ALERT` chasing pods merge into the encounter (`b9d3c7c`).
- **Tactical Relics (`src/data/relics.js`):**
  - `grapple_boots`: Prevents pit/ledge fall damage (`GRAPPLE SAFE`) and boosts mobility.
  - `shatter_rounds`: Extra armor shredding / cover destruction on attacks.
  - `aether_capacitor`: Empowers lightning/conduit interactions.
  - `vanguard_plating`: Bonus durability/shielding.
