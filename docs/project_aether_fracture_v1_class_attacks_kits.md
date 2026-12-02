# Project Aether-Fracture V1 — Radiant Class Attacks & Kits

Every Radiant unit has **4 combat attacks/abilities** on their Action Bar (in addition to `Move` and `Overwatch`):
1. **1 Basic Projectile** (0 CD, 1 AP, `+20 AT`) — range and damage scaled to the class's role.
2. **1 Basic Melee** (0 CD, 1 AP, `+20 AT`) — ignores directional cover; melee/frontline classes deal higher damage.
3. **2 Class Abilities** (1–2 AP, `+25` or `+40 AT`, with cooldowns).

---

## 1. At-a-Glance Comparison

| Class | Role | Basic Projectile | Basic Melee | Ability 1 | Ability 2 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Knight** | Melee Frontliner | **Aether Javelin** *(Rng 4, 3 DMG)* | **Radiant Halberd** *(Rng 1, 5 DMG)* | **Shield Bash** *(1 AP, CD 2)* | **Aegis Stance** *(1 AP, CD 2)* |
| **Ranger** | Long-Range Marksman | **Long-Rifle Shot** *(Rng 8, 4 DMG)* | **Combat Knife** *(Rng 1, 3 DMG)* | **Pinning Shot** *(1 AP, CD 2)* | **Radiant Execution** *(2 AP, CD 3)* |
| **Stormcaller** | Control / Primer | **Volt Lance** *(Rng 6, 4 DMG)* | **Arc Staff Strike** *(Rng 1, 2 DMG)* | **Arc Bolt** *(1 AP, CD 2)* | **Gale Surge** *(1 AP, CD 3)* |
| **Lithomancer** | Metal Support / Bruiser | **Ferro-Carbine** *(Rng 5, 4 DMG)* | **Iron Gauntlet** *(Rng 1, 4 DMG)* | **Ferric Bulwark** *(1 AP, CD 3)* | **Iron Mend** *(1 AP, CD 2)* |

---

## 2. Detailed Class Kits

### Knight (*Frontline / Cover Breaker*)
* **Base Stats:** `HP 12 | Armor 1 | SPD 95 | Move 5 | Aim 85 | Base Crit 8%`
* **Basic Projectile — Aether Javelin** *(1 AP, 0 CD, `+20 AT`, Range 4)*
  * **Damage:** `3` (±1 variance)
  * **Notes:** Short-range thrown energy spear. Lets the Knight finish off low-HP targets, break an Aether-Fusilier's `Suppressive Beam`, or chip enemies on a raised platform without wasting a full turn sprinting.
* **Basic Melee — Radiant Halberd** *(1 AP, 0 CD, `+20 AT`, Range 1)*
  * **Damage:** `5` (±1 variance)
  * **Notes:** Primary heavy-hitting strike. Ignores directional cover.
* **Ability 1 — Shield Bash** *(1 AP, CD 2, `+25 AT`, Range 1)*
  * **Damage:** `4` (±1 variance) + **1-tile knockback** away from the Knight.
  * **Verticality & Slam:** Pushing an enemy into a wall/obstacle deals **`+2` slam damage**. Pushing an enemy off an `elevation: 1` ledge onto an open `elevation: 0` tile deals **`+2` fall damage** and strips cover.
* **Ability 2 — Aegis Stance** *(1 AP, CD 2, `+25 AT`, Self)*
  * **Effect:** Applies `Aegis Stance` until the Knight's next turn (`-50%` incoming damage, and automatically counter-attacks the first melee attacker using **Radiant Halberd**).

---

### Ranger (*Flanker / Marksman*)
* **Base Stats:** `HP 8 | Armor 0 | SPD 115 | Move 6 | Aim 80 | Base Crit 10%`
* **Basic Projectile — Long-Rifle Shot** *(1 AP, 0 CD, `+20 AT`, Range 8)*
  * **Damage:** `4` (±1 variance)
  * **Notes:** Longest baseline range in the squad. Gains `+10% Aim` from `elevation: 1` high ground.
* **Basic Melee — Combat Knife** *(1 AP, 0 CD, `+20 AT`, Range 1)*
  * **Damage:** `3` (±1 variance)
  * **Notes:** Emergency close-quarters slash against diving Striker-Shells; ignores cover.
* **Ability 1 — Pinning Shot** *(1 AP, CD 2, `+25 AT`, Range 8)*
  * **Damage:** `3` (`0.75×` rifle damage) + applies **`Pinned`** (`-2 Move`, cannot Overwatch on next turn).
* **Ability 2 — Radiant Execution** *(2 AP, CD 3, `+40 AT`, Range 8)*
  * **Damage:** `4` (±1 variance). Ignores **Half Cover**; crit multiplier increases from `1.5×` to **`2.0×`** against Flanked or `Shocked` targets.

---

### Stormcaller (*Control / Primer*)
* **Base Stats:** `HP 8 | Armor 0 | SPD 105 | Move 5 | Aim 80 | Base Crit 8%`
* **Basic Projectile — Volt Lance** *(1 AP, 0 CD, `+20 AT`, Range 6)*
  * **Damage:** `4` (±1 variance)
  * **Notes:** Reliable mid-range arcane-lightning bolt for standard turns when skills are on cooldown.
* **Basic Melee — Arc Staff Strike** *(1 AP, 0 CD, `+20 AT`, Range 1)*
  * **Damage:** `2` (no variance)
  * **Notes:** Light emergency melee bonk; meant as a last resort or guaranteed 1–2 HP finisher.
* **Ability 1 — Arc Bolt** *(1 AP, CD 2, `+25 AT`, Range 6)*
  * **Damage:** `4` (±1 variance). Chains to **1 additional enemy** within 2 tiles of the primary target. Applies **`Shocked`** (`-20% Aim`, `+2` bonus damage taken from next hit).
* **Ability 2 — Gale Surge** *(1 AP, CD 3, `+25 AT`, Range 6, 3×3 AoE)*
  * **Damage:** `2` (`0.5×` base) to all enemies in the 3×3 zone + pushes each **1 tile outward** from the center.
  * **Verticality & Slam:** Triggers **`+2` fall damage** if enemies are blasted off a raised platform, or **`+2` slam damage** into walls.

---

### Lithomancer (*Metal Support / Mid-Range Bruiser*)
* **Base Stats:** `HP 10 | Armor 1 | SPD 100 | Move 5 | Aim 75 | Base Crit 8%`
* **Basic Projectile — Ferro-Carbine** *(1 AP, 0 CD, `+20 AT`, Range 5)*
  * **Damage:** `4` (±1 variance)
  * **Notes:** Sturdy mid-range magnetic slug rifle.
* **Basic Melee — Iron Gauntlet** *(1 AP, 0 CD, `+20 AT`, Range 1)*
  * **Damage:** `4` (±1 variance)
  * **Notes:** Heavy metallic punch. Deals more melee damage than the Ranger/Stormcaller, letting the Lithomancer hold choke points alongside the Knight.
* **Ability 1 — Ferric Bulwark** *(1 AP, CD 3, `+25 AT`, Range 4, Empty Tile)*
  * **Effect:** Spawns a **1-tile Half Cover** metallic barrier on any walkable unoccupied tile for `3` turns (ticks down on the Lithomancer's AT-Bar turns).
* **Ability 2 — Iron Mend** *(1 AP, CD 2, `+25 AT`, Range 5, Ally or Self)*
  * **Effect:** Restores **`4 HP`** and applies **`Iron Armor`** (`+2 Armor` for 1 turn).

---

## 3. Drop-In Data Snippet (`src/data/basicAttacks.js`)

To wire both Basic Projectile and Basic Melee directly into `damageCalculator.js` without changing your existing skill pipeline, treat them as 0-cooldown `SkillData` entries:

```javascript
// src/data/basicAttacks.js
import { TargetType, EffectType } from './skills.js';

export const BASIC_ATTACKS = Object.freeze({
  // --- Knight ---
  aether_javelin: {
    id: 'aether_javelin', name: 'Aether Javelin', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 4, isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 3
  },
  radiant_halberd: {
    id: 'radiant_halberd', name: 'Radiant Halberd', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 5
  },

  // --- Ranger ---
  long_rifle_shot: {
    id: 'long_rifle_shot', name: 'Long-Rifle Shot', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 8, isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 4
  },
  combat_knife: {
    id: 'combat_knife', name: 'Combat Knife', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 3
  },

  // --- Stormcaller ---
  volt_lance: {
    id: 'volt_lance', name: 'Volt Lance', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 6, isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 4
  },
  arc_staff_strike: {
    id: 'arc_staff_strike', name: 'Arc Staff Strike', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 2
  },

  // --- Lithomancer ---
  ferro_carbine: {
    id: 'ferro_carbine', name: 'Ferro-Carbine', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 5, isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 4
  },
  iron_gauntlet: {
    id: 'iron_gauntlet', name: 'Iron Gauntlet', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 4
  }
});
```

> **Integration Note for `damageCalculator.js`:** In `calculateAttackPreview()`, replace `attacker.data.baseDamage` with `skill?.baseDamageOverride ?? attacker.data.baseDamage` so each class's projectile and melee attacks use their own damage values cleanly.