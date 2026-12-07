# Combat Mechanics, Units, Dynamic Damage, Zones & AI

## Dynamic Stat & Scaling Engine (`src/battle/statResolver.js`)

All attributes (`STR`, `DEX`, `INT`, `FAI`), unit baselines, ability scaling, affinity multipliers, and wave curves resolve through [`statResolver.js`](file:///home/antigravity/mumbichishimba/turn-based/src/battle/statResolver.js):

- **Rank 1 Baselines (`S = 0`):** `20 MaxHP`, `4 Move`, `75% BaseAim`, `5% Evasion`, `10% Crit`, `1.50× Finesse Crit`, `1.00× Elem/Support/AntiWard`.
- **Attribute Formulas:**
  - **STR:** `MaxHP = baseHp + 2·STR`, `FlatPhysBonus = ⌊0.5·STR⌋` (on heavy physical skills), `PoiseMult = 1 + 0.04·STR`.
  - **DEX:** `BaseAim = baseAim + 3·DEX`, `Evasion = baseEvasion + 3·DEX`, `CritChance = baseCrit + 2·DEX`, `CritMult_finesse = 1.50 + 0.05·DEX`.
  - **INT:** `ElemMult = 1 + 0.05·INT`, `HazardResist% = min(50%, 3%·INT)`.
  - **FAI:** `SupportMult = 1 + 0.05·FAI`, `AntiWardMult = 1 + 0.05·FAI`.
- **Single & Hybrid Ability Scaling (`resolveAbilityScaledBase`):**
  - Single-stat: `BasePower × (1 + 0.05·S_primary)`
  - Dual-stat hybrid: `BasePower × (1 + 0.05·S_primary + 0.025·S_secondary)` (+ `FlatPhysBonus` when `isHeavyPhysical`).
- **Wave 1–3 Scaling (`WAVE_SCALING`):**
  - Wave 1: `1.00× HP`, `0.85× DMG`, `5% base Crit`, `1` debuff rider cap per enemy skill.
  - Wave 2: `1.15× HP`, `1.00× DMG`, `8% base Crit`, full riders enabled.
  - Wave 3: `1.30× HP`, `1.15× DMG`, `12% base Crit`, full riders enabled.

---

## Unit Roster (`src/data/units.js`, `src/data/skills.js`, `src/data/basicAttacks.js`)

### Radiant Squad (`Faction.RADIANT = 0`)
| Class (`key`) | Starter Attrs (`STR/DEX/INT/FAI`) | HP | Armor | SPD | Move | Skills (`4` per class, incl. Support Act-then-Move) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Knight** (`knight`) | `3 / 1 / 0 / 2` | 26 | 2 | 95 | 5 | `shield_bash`, `aegis_stance` (Support), `radiant_sanctum` (AoE Zone), `bastion_ward` (Support) |
| **Ranger** (`ranger`) | `0 / 4 / 1 / 1` | 20 | 0 | 115 | 6 | `pinning_shot`, `radiant_execution`, `venomous_cloud` (AoE Zone), `guiding_beacon` (Support) |
| **Stormcaller** (`stormcaller`) | `0 / 2 / 4 / 0` | 20 | 0 | 105 | 5 | `arc_bolt`, `gale_surge`, `glacial_rime` (AoE Zone), `chrono_surge` (Support) |
| **Lithomancer** (`lithomancer`) | `2 / 0 / 3 / 1` | 24 | 1 | 100 | 5 | `ferric_bulwark`, `iron_mend` (Support), `magma_fissure` (AoE Zone), `purifying_pulse` (Support) |

### Magitech-AI Opposition & Training Dummies (`Faction.MAGITECH_AI = 1`)
| Enemy (`key`) | HP (W1) | Armor | SPD | Category / Weaknesses (`1.30×` / `1.50×` Ward) | Resistances (`0.75×`) | Skills |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Striker-Shell** (`striker_shell`) | 18 | 1 | 120 | Heavy Shell · `STR, FIRE, POISON` | `UNFLANKED_LIGHT` | `phase_lunge`, `rending_slash` |
| **Aether-Fusilier** (`aether_fusilier`) | 16 | 0 | 100 | Arcane Caster · `FAI, RADIANT, DEX` | `WARDED_PHYSICAL` | `suppressive_beam`, `arcane_mark` |
| **Archon-Vessel** (`archon_vessel`) | 26 | 2 | 85 | Arcane Caster · `FAI, RADIANT, DEX` | `WARDED_PHYSICAL` | `telegraphed_rift`, `siphon_ward` |

`DUMMY_BLUEPRINTS` (`dummy_neutral`, `dummy_heavy`, `dummy_arcane`, `dummy_agile`, `dummy_construct`) are isolated from normal dungeon spawners and used exclusively in the **Live 3D Damage Lab**.

---

## Turn Structure, AP & AT Timeline (`src/battle/combatManager.js`)

- **Action Points:** Each unit begins its turn with **2 AP** (`AT_BONUSES = ['CRIT', 'HEAL', 'ZERO_AP']`, capped at 1 slot per 4 units).
- **Act-then-Move Support:** Skills with `isSupport: true` (`aegis_stance`, `bastion_ward`, `guiding_beacon`, `chrono_surge`, `iron_mend`, `purifying_pulse`) cost `1 AP` without ending the turn if Move (`1 AP`) remains; offensive attacks/skills end the turn, and `HEAL_BUFF` / `WARD_AOE` scale with caster `FAI` (`SupportMult`).
- **Enemy action pacing:** AI turns pause between follow-up actions and before the timeline advances after a turn-ending action. Pauses scale with game speed and vary by action type, with presentation-only timing jitter.
- **Defense & Reactions:** `GUARD` / `HUNKERED` doubles effective cover defense (`2×`) and grants `+25%` Status Resist; `OVERWATCH` triggers reaction shots (`-15%` Aim, blocked by `PINNED`); `aegis_stance` provides `50%` mitigation + melee auto-counter.
- **Roguelike Run Loop:** HP & Armor carry over between waves (`saveSquadRunState`), with a 2-choice **Tactical Relic Draft** between waves.

---

## Dynamic Damage Math (`src/battle/damageCalculator.js`)

- **Hit% & Crit%:**
  - `Hit% = clamp(BaseAim + SkillAim - CoverDef ± Elev(±15%) ± RangeMod - TargetEvasion + StatusMods, 5, 95)`
  - `Crit% = clamp(CritChance + (Flanked ? 25 : 0) + SkillCrit, 0, 95)` (AT-Bar Crit slot grants `100%`).
  - **Graze Mitigation:** Any miss within `10%` of `Hit%` resolves as `GRAZE` for `50%` scaled damage (min `1 DMG`), `+10 AT Delay`, never crits.
- **Deterministic Damage & Multiplier Cap:** Exact spec math (`DAMAGE_VARIANCE = 0`) with `Mult_Total` capped at **`1.75×`** (or **`2.25×`** when target has `StatusType.STAGGERED`).
- **Shield-before-Armor Waterfall (`computeShieldArmorWaterfall`):** Shield absorbs first (`1:1`), amplified against Shields by `max(affinity.shieldShredMult, Radiant/Lightning ? 1.50 : 1.00) × AntiWardMult`; overflow reduces by `EffectiveArmor` (min `1 DMG`).
- **Ranged Reach & Distance Curves (`getDistanceModifiers`):** `short` (`<=2`: +10% Aim/+1 DMG), `medium` (`>=9`: `-5%/t`, `>=10`: -1 DMG), `long` (`<=3`: -35% Point-Blank, `9-15`: +15% Optimal).

---

## Live 3D Damage Lab Widget (`src/battle/damageLabRoom.js`, `src/ui/damageLabPanel.js`)

- Accessible via **Damage Lab** button in top HUD (`CombatManager.startDamageLab` / `exitDamageLab`).
- Spawns a `14×14` single proving room (`generateDamageLabRoom()`) with open center lane, Low/High cover, `elev 1/2` perches, and sunken `-1` basin hosting 1 player + 4 dumb skip-turn dummies (`isDummy: true`, Victory modal suppressed).
- Allows live player class switching (`swapLabPlayer`), Rank presets, real-time `STR/DEX/INT/FAI` sliders (`applyStatUpdate`), Roll Mode overrides (`RNG/HIT/CRIT/GRAZE/MISS`), Sandbox `Inf AP / 0 CD`, `Auto-Heal Dummies`, dummy archetype/stat editing (`updateLabDummy`), and real-time Formula Inspector updates on hover, hit, and slider drag.

---

## Lingering AoE Zones & Elemental Overlaps

Active zones in `combatManager.lingeringZones` (`CONSECRATED`, `TOXIC_MIRE`, `BLACK_ICE`, `MOLTEN_SLAG`, `ELECTRIFIED`, `HAZARD`, `RIFT`) scale with caster `INT`/`FAI`, mitigate via defender `INT` `HazardResist%`, tick at turn start (and immediately when knocked into a zone via `Shield Bash`), and trigger combos (`IGNITION`, `PURGE`, `CONDUCTIVE_FLOOD`, `WIND_DISPERSAL`).

| New Zone × Existing Zone | Reaction | Effect |
| :--- | :--- | :--- |
| `MOLTEN_SLAG` × `TOXIC_MIRE` | **IGNITION** | Instant `5` armor-ignoring AoE burst on overlapped units + strips poison into burning `MOLTEN_SLAG` (1T) |
| `CONSECRATED` × (`RIFT` / `TOXIC_MIRE` / `HAZARD`) | **PURGE** | Strips negative zones in overlap tiles while consecrated ground persists |
| (`HAZARD` / `ELECTRIFIED`) × `BLACK_ICE` | **CONDUCTIVE_FLOOD** | Melts ice into `3` dmg + `SHOCKED` electrified water (`ELECTRIFIED`, 1T) |
| `HAZARD` (Gale Surge) × `TOXIC_MIRE` | **WIND_DISPERSAL** | Blows away toxic cloud cells immediately |

- **Statuses (`StatusType` in `src/data/statuses.js` — 16 total):** Adds `STAGGERED` (Organ Backfire / Boss Stagger `2.25×` multiplier cap) alongside `NONE`, `PINNED` (-2 Move, blocks Overwatch), `SHOCKED` (+2 incoming dmg), `BLEEDING`, `BURNING`, `POISONED` (-15% Aim), `CHILLED` (-2 Move), `MARKED` (+15% attacker Hit), `SUPPRESSED` (-25% Aim + overwatch trap), `AEGIS_STANCE`, `IRON_ARMOR`, `HUNKERED` (2× cover def), `FOCUSED` (+15% Aim), `IMMUNE` (blocks negative statuses), `HASTED` (+1 Move). Successful applications show a brief status-colored ring pulse; the ring color tracks the latest active status and fades when the final status expires or is removed. This is presentation-only.

---

## Enemy AI, Stealth Patrol & Relics

- **Tactical AI (`src/battle/enemyAI.js`):** Evaluates high-ground advantage, cover safety, flanking, fragile bridges, and actively routes units out of pending Archon `TELEGRAPH_RIFT` zones before acting.
- **Stealth Free-Roam (`src/roam/patrolManager.js`):** Pods cycle `PATROL` -> `SUSPICIOUS` -> `ALERT` (chasing leader) -> `SEARCH` -> `RETURN`. Tactical setup pauses continuous roam and advances every patrol unit one step after each squad move/hold; visible enemies get individual vision cones. Detection interrupts into a standard encounter, an in-range field strike immediately starts combat (preemptively if the patrol is unaware or flanked), and a manual commit starts an `AMBUSH` opening. Nearby `ALERT` chasing pods merge into the encounter (`b9d3c7c`).
- **Tactical Relics (`src/data/relics.js`):**
  - `grapple_boots`: Prevents pit/ledge fall damage (`GRAPPLE SAFE`) and boosts mobility.
  - `shatter_rounds`: Extra armor shredding / cover destruction on attacks.
  - `aether_capacitor`: Empowers lightning/conduit interactions.
  - `vanguard_plating`: Bonus durability/shielding.

---

## Weapons, Gear & 7-Rank Guild Progression (`src/data/equipment.js`, `src/data/breakpoints.js`, `src/data/progression.js`)

- **6 Radiant Classes × 3 Weapon Themes (18 Kits, `RADIANT_CLASS_KEYS`):**
  - Classes: `knight` (**Paladin**), `pyromancer` (**Pyromancer**), `stormcaller` (**Tempest Caller**), `lithomancer` (**Lithomancer**), `illusionist` (**Illusionist**), and `ranger` (**Pathfinder**). Active squad deploys 4 of 6; 2 benched reserve operatives earn **`1.5×` Catch-Up XP**.
  - Each class has 3 swappable Weapon Themes (each defining `basicProjectile`, `basicMelee`, 4 Weapon Arts, `signatureSkillId`, and `1H`/`2H` handedness — totaling 30 basic attacks across `src/data/basicAttacks.js` and 42 skills including 4 Boss Soul Trophy Tomes across `src/data/skills.js`).
- **5-Slot Operative Loadout:**
  - **Primary Weapon Kit + Tier I–V Forging (`WEAPON_TIERS`):** Scales `dmgMult` (`1.00 / 1.15 / 1.30 / 1.50 / 1.65`), grants `+1 Poise` (T2+), unlocks 1 Elemental **Catalyst** socket (T3+ from `blazing`, `torrential`, `conductive`, `radiant`, `astral`), grants `+1 Range & +1 AoE` (T4+), and triggers `3×3` Elemental Rupture Burst on Crits (T5).
  - **Off-Hand Module (`OFF_HANDS`):** Equipable with 1H kits, or with 2H kits only at `STR 7` (*Titan's Frame*).
  - **Armor Rig (`ARMOR_RIGS`):** Light/Medium/Heavy/Super-Heavy rigs trading Armor, Starting Shield, Move, Evasion, and Hazard Resist.
  - **Boss Soul Trophy Tome (`TROPHY_TOMES`):** Equipped 5th active skill on a 3-turn cooldown (`[T]` / `#hud-loadout-tray`).
  - **Belt Satchel (`CONSUMABLES`):** Carries `2 / 3 / 4` items (`STR 0–2 / 3–5 / 6+`) in combat (`[C]` / `#hud-loadout-tray`).
- **Soft Stat Floors & 12 Attribute Breakpoints (`src/data/breakpoints.js`):**
  - High-tier gear (`T2–T5`, floors `2/2/4/6`) never hard-blocks equipping; under-statting applies explicit friction perks (`Under-STR`: `-1` Move & forfeits Tier Poise; `Under-DEX`: `-15%` Aim at 7+ tiles & no Crit through cover; `Under-INT`: `+15` caster tile Volatility per cast; `Under-FAI`: `-25%` Heal/Ward & `+15%` enemy Aim vs shields).
  - Crossing **`3 / 5 / 7`** in `STR` (*Heavy Anchor*, *Armor-Breaker*, *Titan's Frame*), `DEX` (*Quick-Step*, *Deadeye*, *Shadow Reflex*), `INT` (*Catalyst Conduct*, *Volatile Mastery*, *Overclocked Mind*), and `FAI` (*Steadfast Ward*, *Sanctified Surge*, *Miracle Conduit*) unlocks 12 mechanical perks.
- **Posture/Poise, Tile Volatility & `PANICKED`:**
  - Every enemy has `maxPoise`; depleting Poise inflicts **`STAGGERED`** (`2.25×` damage multiplier cap).
  - Elemental arts, Catalysts, and `catalyst_vial` build **Tile Volatility** (`0 → 100`), triggering a `3×3` Rupture blast (hovering tiles displays live `Vol %`).
  - **`PANICKED`** (`StatusType.PANICKED`) runs a FAI Willpower save (`FAI 3` rolls `2d100` best) and imposes `-20%` Aim, `-1` Move, and Overwatch lockout.
- **7-Rank Guild Workshop, `localStorage` Persistence & Sandboxed Damage Lab:**
  - `CampaignProgression` tracks Ranks `1–7` (`0–1400` XP, `0–18` attr points), strict Weapon Art slot unlocks (R1=1, R2=2, R3=3, R5=4) when `applyOperativeProfile()` enables progression mastery, R4 `+10%` Overwatch Aim, R6 `+15%` Master Art skill power, R7 `-1` Signature CD & `+1` Poise, No XP Loss on Defeat, Auto-Assign builds, Respec (`25 Gold, 5 Raw Aether`), Forge upgrades, Catalyst/Trophy synthesis, and `localStorage` persistence (`aether_fracture_campaign_v1`).
  - Interactive 4-tab **Academy Workshop** modal (`Roster & Squad`, `Forge & Kits`, `Catalysts & Tomes`, `Breakpoints`) updates active units live (`onProgressionChanged`). **Damage Lab** supports all 6 classes + live Kit/Tier/Catalyst/Off-Hand/Armor/Trophy/Rank selection (`updateLabPlayerLoadout`, `setLabPlayerRank`) while keeping campaign state 100% isolated.

