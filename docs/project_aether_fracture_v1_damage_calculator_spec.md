# Project Aether-Fracture V1 — Damage Calculator Spec

**Module:** `src/battle/damageCalculator.js`
**Design Hybrid:** XCOM Transparent Hit/Cover/Armor Math + *Trails* Two-Step Occasional Crits & AT-Bar Crit Bonus.

## 1. Order of Operations

### Step 1: Hit Roll (XCOM-Style)

Every attack first rolls $r_{\text{hit}} \in [0, 100)$ against the clamped hit chance:

$$
\text{Hit\%} = \text{clamp}\Big(\text{BaseAim} - \text{CoverDef} + \text{HighGround} + \text{Marked} - \text{Shocked} - \text{Suppressed} - \text{Reaction},\; 5,\; 100\Big)
$$

* **Melee Rule:** Attacks at range $\le 1$ ignore directional cover and high-ground bonuses.

* **Cover Defense:** `HALF` $= 20\%$, `FULL` / `WALL` $= 40\%$. (`Radiant Execution` ignores `HALF` cover.)

* **High Ground:** $+10\%$ Aim when $\text{attackerElevation} > \text{defenderElevation}$ (ready for 2-level verticality).

* **Status & Reaction Modifiers:** `Marked` ($+15\%$), `Shocked` ($-20\%$), `Suppressed` ($-25\%$), `Overwatch` / Reaction Shot ($-15\%$).

### Step 2: Crit Roll (*Trails*-Style Two-Step)

Unlike XCOM 2's single-roll table (where low-percentage shots can still frequently crit), crits use a **two-step roll**: a crit is only rolled *if* the hit succeeds.

$$
\text{Crit\%} = \text{clamp}\big(\text{BaseCrit} + \text{FlankBonus},\; 0,\; 100\big)
$$

* **Base Crit:** $8\%$ baseline (occasional, impactful spikes rather than constant coin flips).

* **Flanked Bonus:** $+15\%$ when the target has no cover against the attacker's vector.

* **AT-Bar Crit Turn Bonus:** If the attacker acts on a *Trails*-style `CRIT` AT-Bar slot, $\text{Crit\%} = 100\%$.

* **Reaction Shots:** `Overwatch` and `Suppressive Beam` reaction shots cannot crit ($\text{Crit\%} = 0\%$).

### Step 3: Damage & Mitigation Pipeline

1. **Base Roll:** $D_{\text{base}} = \max\big(1, \text{round}(\text{BaseDamage} \times \text{SkillMult})\big) + \Delta$, where $\Delta \in \{-1, 0, +1\}$ if $D_{\text{base}} \ge 3$ (else $0$).

2. **Shocked Primer:** If defender has `Shocked`, add $+2$ raw damage (and consume `Shocked` on hit).

3. **Crit Multiplier:** If crit succeeds, multiply by $1.5\times$ (or $2.0\times$ for `Radiant Execution` against a Flanked or `Shocked` target).

4. **Armor & Shred:**
   

   $$
   \text{EffectiveArmor} = \max\big(0,\; \text{DefenderArmor} - \text{ArmorShred}\big)
   $$

   $$
   D_{\text{armored}} = \max\big(1,\; D_{\text{pre}} - \text{EffectiveArmor}\big)
   $$

5. **Aegis Stance:** If defender has `Aegis Stance`, $D_{\text{final}} = \max\big(1, \lceil D_{\text{armored}} \times 0.5 \rceil\big)$.

6. **Shield vs. HP Split:** `Shield HP` absorbs damage first; any remainder reduces `HP`.

## 2. Complete Implementation (`src/battle/damageCalculator.js`)

```
// src/battle/damageCalculator.js
import { CoverType } from './gridManager.js';
import { StatusType } from '../data/statuses.js';

export const COMBAT_CONSTANTS = Object.freeze({
  MIN_HIT_CHANCE: 5,
  MAX_HIT_CHANCE: 100,

  // XCOM-style modifiers
  HALF_COVER_DEFENSE: 20,
  FULL_COVER_DEFENSE: 40,
  HIGH_GROUND_AIM_BONUS: 10,
  OVERWATCH_AIM_PENALTY: 15,
  MARKED_AIM_BONUS: 15,
  SHOCKED_AIM_PENALTY: 20,
  SUPPRESSED_AIM_PENALTY: 25,

  // Trails-style occasional crit tuning
  DEFAULT_BASE_CRIT: 8,         // 8% baseline occasional crit
  FLANK_CRIT_BONUS: 15,         // Rewarding without becoming a coin flip
  BASE_CRIT_MULTIPLIER: 1.5,    // Classic Trails 1.5x crit
  SHOCKED_BONUS_DAMAGE: 2,
  DAMAGE_VARIANCE: 1            // +/- 1 around base for XCOM-style min-max ranges
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function applyMitigation(rawDamage, effectiveArmor, hasAegis, ignoreArmor = false) {
  let dmg = ignoreArmor ? Math.max(1, rawDamage) : Math.max(1, rawDamage - effectiveArmor);
  if (hasAegis) {
    dmg = Math.max(1, Math.ceil(dmg * 0.5));
  }
  return dmg;
}

/**
 * Pure preview calculation for the HUD (zero side effects).
 *
 * @param {object} attacker - UnitController
 * @param {object} defender - UnitController
 * @param {object|null} skill - Skill definition from src/data/skills.js (null for Basic Attack)
 * @param {object} context - Spatial & turn context
 */
export function calculateAttackPreview(attacker, defender, skill = null, context = {}) {
  const {
    cover = CoverType.NONE,
    isFlanked = false,
    isMelee = false,
    isReactionShot = false,
    hasAtCritBonus = false,
    attackerElevation = 0,
    defenderElevation = 0
  } = context;

  const aimBreakdown = [];
  const critBreakdown = [];

  // --- 1. HIT CHANCE ---
  let hitChance = attacker.data.aim ?? attacker.data.baseAim ?? 75;
  aimBreakdown.push({ label: 'Base Aim', value: hitChance });

  if (!isMelee) {
    const ignoresHalf = Boolean(skill?.ignoresHalfCover);
    if (cover === CoverType.HALF && !ignoresHalf) {
      hitChance -= COMBAT_CONSTANTS.HALF_COVER_DEFENSE;
      aimBreakdown.push({ label: 'Half Cover', value: -COMBAT_CONSTANTS.HALF_COVER_DEFENSE });
    } else if (cover === CoverType.FULL || cover === CoverType.WALL) {
      hitChance -= COMBAT_CONSTANTS.FULL_COVER_DEFENSE;
      aimBreakdown.push({ label: 'Full Cover', value: -COMBAT_CONSTANTS.FULL_COVER_DEFENSE });
    }

    if (attackerElevation > defenderElevation) {
      hitChance += COMBAT_CONSTANTS.HIGH_GROUND_AIM_BONUS;
      aimBreakdown.push({ label: 'High Ground', value: COMBAT_CONSTANTS.HIGH_GROUND_AIM_BONUS });
    }
  }

  if (defender.hasStatus(StatusType.MARKED)) {
    hitChance += COMBAT_CONSTANTS.MARKED_AIM_BONUS;
    aimBreakdown.push({ label: 'Marked', value: COMBAT_CONSTANTS.MARKED_AIM_BONUS });
  }
  if (attacker.hasStatus(StatusType.SHOCKED)) {
    hitChance -= COMBAT_CONSTANTS.SHOCKED_AIM_PENALTY;
    aimBreakdown.push({ label: 'Shocked', value: -COMBAT_CONSTANTS.SHOCKED_AIM_PENALTY });
  }
  if (attacker.hasStatus(StatusType.SUPPRESSED)) {
    hitChance -= COMBAT_CONSTANTS.SUPPRESSED_AIM_PENALTY;
    aimBreakdown.push({ label: 'Suppressed', value: -COMBAT_CONSTANTS.SUPPRESSED_AIM_PENALTY });
  }
  if (isReactionShot) {
    hitChance -= COMBAT_CONSTANTS.OVERWATCH_AIM_PENALTY;
    aimBreakdown.push({ label: 'Reaction Shot', value: -COMBAT_CONSTANTS.OVERWATCH_AIM_PENALTY });
  }

  hitChance = clamp(hitChance, COMBAT_CONSTANTS.MIN_HIT_CHANCE, COMBAT_CONSTANTS.MAX_HIT_CHANCE);

  // --- 2. CRIT CHANCE (TRAILS-STYLE OCCASIONAL CRITS) ---
  let critChance = 0;
  if (!isReactionShot) {
    critChance = attacker.data.baseCritChance ?? COMBAT_CONSTANTS.DEFAULT_BASE_CRIT;
    critBreakdown.push({ label: 'Base Crit', value: critChance });

    if (isFlanked) {
      critChance += COMBAT_CONSTANTS.FLANK_CRIT_BONUS;
      critBreakdown.push({ label: 'Flanked', value: COMBAT_CONSTANTS.FLANK_CRIT_BONUS });
    }
    if (hasAtCritBonus) {
      critChance = 100;
      critBreakdown.push({ label: 'AT-Bar Crit Bonus', value: 100 });
    }
  }
  critChance = clamp(critChance, 0, 100);

  // --- 3. DAMAGE RANGE ---
  const multiplier = skill?.damageMult ?? skill?.damageMultiplier ?? 1.0;
  const baseRaw = Math.max(1, Math.round(attacker.data.baseDamage * multiplier));
  const variance = baseRaw >= 3 ? COMBAT_CONSTANTS.DAMAGE_VARIANCE : 0;

  const isShocked = defender.hasStatus(StatusType.SHOCKED);
  const shockedBonus = isShocked ? COMBAT_CONSTANTS.SHOCKED_BONUS_DAMAGE : 0;

  // Radiant Execution bonus crit damage vs Flanked or Shocked
  let critMultiplier = COMBAT_CONSTANTS.BASE_CRIT_MULTIPLIER;
  const triggersBonusCrit =
    (skill?.bonusCritDamagePct ?? 0) > 0 &&
    (isFlanked || (skill.bonusVsStatus && defender.hasStatus(skill.bonusVsStatus)));
  if (triggersBonusCrit) {
    critMultiplier += skill.bonusCritDamagePct;
  }

  const armorShred = skill?.armorShred ?? 0;
  const effectiveArmor = Math.max(0, defender.getEffectiveArmor() - armorShred);
  const hasAegis = defender.hasStatus(StatusType.AEGIS_STANCE);
  const ignoreArmor = Boolean(skill?.ignoreArmor);

  const minDamage = applyMitigation(baseRaw - variance + shockedBonus, effectiveArmor, hasAegis, ignoreArmor);
  const maxDamage = applyMitigation(baseRaw + variance + shockedBonus, effectiveArmor, hasAegis, ignoreArmor);
  const minCritDamage = applyMitigation(
    Math.round((baseRaw - variance + shockedBonus) * critMultiplier),
    effectiveArmor,
    hasAegis,
    ignoreArmor
  );
  const maxCritDamage = applyMitigation(
    Math.round((baseRaw + variance + shockedBonus) * critMultiplier),
    effectiveArmor,
    hasAegis,
    ignoreArmor
  );

  return {
    hitChance,
    critChance,
    critMultiplier,
    baseRaw,
    variance,
    shockedBonus,
    effectiveArmor,
    armorShred,
    hasAegis,
    ignoreArmor,
    minDamage,
    maxDamage,
    minCritDamage,
    maxCritDamage,
    isFlanked,
    cover,
    aimBreakdown,
    critBreakdown
  };
}

/**
 * Resolves the attack roll and computes exact Shield/HP damage.
 * Does NOT mutate unit state directly—returns a result object for CombatManager to apply.
 * Pass a seeded rng() for deterministic replays or unit tests.
 */
export function resolveAttack(attacker, defender, skill = null, context = {}, rng = Math.random) {
  const preview = calculateAttackPreview(attacker, defender, skill, context);

  // Step 1: Hit roll
  const hitRoll = rng() * 100;
  if (hitRoll >= preview.hitChance) {
    return {
      outcome: 'MISS',
      hitRoll,
      critRoll: null,
      isCrit: false,
      totalDamage: 0,
      shieldDamage: 0,
      hpDamage: 0,
      armorShred: 0,
      consumedShocked: false,
      preview
    };
  }

  // Step 2: Trails-style two-step crit roll
  const critRoll = rng() * 100;
  const isCrit = critRoll < preview.critChance;

  // Step 3: Roll base variance (-1, 0, or +1)
  let delta = 0;
  if (preview.variance > 0) {
    const span = preview.variance * 2 + 1;
    delta = Math.floor(rng() * span) - preview.variance;
  }

  let preMitigation = preview.baseRaw + delta + preview.shockedBonus;
  if (isCrit) {
    preMitigation = Math.round(preMitigation * preview.critMultiplier);
  }

  const totalDamage = applyMitigation(
    preMitigation,
    preview.effectiveArmor,
    preview.hasAegis,
    preview.ignoreArmor
  );

  // Compute Shield vs. HP split
  const currentShield = defender.shield ?? 0;
  const shieldDamage = Math.min(currentShield, totalDamage);
  const hpDamage = Math.max(0, totalDamage - shieldDamage);

  return {
    outcome: isCrit ? 'CRIT' : 'HIT',
    hitRoll,
    critRoll,
    isCrit,
    totalDamage,
    shieldDamage,
    hpDamage,
    armorShred: preview.armorShred,
    consumedShocked: preview.shockedBonus > 0,
    preview
  };
}

```

## 3. Wiring Into `CombatManager` & HUD

### HUD Hover Preview

```
const preview = calculateAttackPreview(activeUnit, hoveredEnemy, pendingSkill, {
  cover: grid.getCoverAgainst(activeUnit.gridPos, hoveredEnemy.gridPos),
  isFlanked: grid.isFlanked(activeUnit.gridPos, hoveredEnemy.gridPos),
  isMelee: manhattan(activeUnit.gridPos, hoveredEnemy.gridPos) <= 1,
  hasAtCritBonus: activeTurnEntry.bonus === 'CRIT'
});

// Display: "85% HIT | 23% CRIT | 4–6 DMG (CRIT 6–9)"

```

### Applying `resolveAttack()` in `CombatManager`

```
const result = resolveAttack(attacker, defender, skill, context);

if (result.outcome === 'MISS') {
  spawnFloatingText(defender, 'MISS');
  return result;
}

if (result.armorShred > 0) defender.shredArmor(result.armorShred);
if (result.consumedShocked) defender.removeStatus(StatusType.SHOCKED);

// Apply pre-calculated Shield/HP damage directly without double-mitigating
defender.applyResolvedDamage(result.shieldDamage, result.hpDamage);

if (!defender.isDead() && skill?.applyStatus) {
  defender.addStatus(skill.applyStatus, skill.statusDuration ?? 1, skill.statusMagnitude ?? 0, attacker);
}

spawnFloatingText(defender, result.isCrit ? `CRIT ${result.totalDamage}!` : `${result.totalDamage}`);
return result;

```