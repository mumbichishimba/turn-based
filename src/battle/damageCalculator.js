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
  MAX_CRIT_MULTIPLIER: 2.0,     // Allows Radiant Execution (1.5 + 0.5 = 2.0x) without overflow
  AOE_SPLASH_FALLOFF: 0.7,      // Secondary AoE splash targets take 70% damage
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

export function getDistanceModifiers(distance, profile = 'medium') {
  if (distance == null || distance <= 0) {
    return { aimMod: 0, damageMod: 0, label: '' };
  }

  if (profile === 'short') {
    if (distance <= 2) return { aimMod: 10, damageMod: 1, label: 'Close Range' };
    if (distance >= 5) {
      const aimMod = -Math.min(15, (distance - 4) * 5);
      return { aimMod, damageMod: 0, label: 'Long Range' };
    }
    return { aimMod: 0, damageMod: 0, label: '' };
  }

  if (profile === 'long') {
    if (distance <= 2) return { aimMod: -15, damageMod: 0, label: 'Point-Blank' };
    if (distance >= 4 && distance <= 7) return { aimMod: 5, damageMod: 0, label: 'Optimal Range' };
    if (distance >= 9) {
      const aimMod = -Math.min(10, (distance - 8) * 5);
      return { aimMod, damageMod: 0, label: 'Extreme Range' };
    }
    return { aimMod: 0, damageMod: 0, label: '' };
  }

  // 'medium'
  if (distance <= 2) return { aimMod: 5, damageMod: 0, label: 'Close Range' };
  if (distance >= 6) {
    const aimMod = -Math.min(15, (distance - 5) * 5);
    const damageMod = distance >= 8 ? -1 : 0;
    return { aimMod, damageMod, label: distance >= 8 ? 'Extreme Range' : 'Long Range' };
  }
  return { aimMod: 0, damageMod: 0, label: '' };
}

/**
 * Pure preview calculation for the HUD (zero side effects).
 */
export function calculateAttackPreview(attacker, defender, skill = null, context = {}) {
  const {
    cover = CoverType.NONE,
    isFlanked = false,
    isMelee = false,
    isReactionShot = false,
    hasAtCritBonus = false,
    attackerElevation = 0,
    defenderElevation = 0,
    distance = null
  } = context;

  const aimBreakdown = [];
  const critBreakdown = [];

  // --- 1. HIT CHANCE ---
  let hitChance = attacker.data.aim ?? attacker.data.baseAim ?? 75;
  aimBreakdown.push({ label: 'Base Aim', value: hitChance });

  let distanceAimMod = 0;
  let distanceDamageMod = 0;
  let distanceLabel = '';

  if (!isMelee) {
    const ignoresHalf = Boolean(skill?.ignoresHalfCover);
    const hunkerMult = defender.hasStatus(StatusType.HUNKERED) ? 2 : 1;
    if (cover === CoverType.HALF && !ignoresHalf) {
      const defPenalty = COMBAT_CONSTANTS.HALF_COVER_DEFENSE * hunkerMult;
      hitChance -= defPenalty;
      aimBreakdown.push({ label: hunkerMult > 1 ? 'Half Cover (Hunkered)' : 'Half Cover', value: -defPenalty });
    } else if (cover === CoverType.FULL || cover === CoverType.WALL) {
      const defPenalty = COMBAT_CONSTANTS.FULL_COVER_DEFENSE * hunkerMult;
      hitChance -= defPenalty;
      aimBreakdown.push({ label: hunkerMult > 1 ? 'Full Cover (Hunkered)' : 'Full Cover', value: -defPenalty });
    }

    const elevDiff = attackerElevation - defenderElevation;
    if (elevDiff >= 2) {
      const bonus = COMBAT_CONSTANTS.HIGH_GROUND_AIM_BONUS + 5;
      hitChance += bonus;
      aimBreakdown.push({ label: 'High Ground (2+ Tiers)', value: bonus });
    } else if (elevDiff === 1) {
      hitChance += COMBAT_CONSTANTS.HIGH_GROUND_AIM_BONUS;
      aimBreakdown.push({ label: 'High Ground', value: COMBAT_CONSTANTS.HIGH_GROUND_AIM_BONUS });
    } else if (elevDiff < 0) {
      hitChance -= 10;
      aimBreakdown.push({ label: 'Low Ground', value: -10 });
    }

    if (distance != null) {
      const baseRange = skill?.range ?? attacker.data.attackRange ?? 6;
      const profile = skill?.rangeProfile || (baseRange <= 5 ? 'short' : baseRange >= 8 ? 'long' : 'medium');
      const distMods = getDistanceModifiers(distance, profile);
      distanceAimMod = distMods.aimMod;
      distanceDamageMod = distMods.damageMod;
      distanceLabel = distMods.label;
      if (distanceAimMod !== 0) {
        hitChance += distanceAimMod;
        aimBreakdown.push({ label: distanceLabel, value: distanceAimMod });
      }
    }
  }

  if (defender.hasStatus(StatusType.MARKED)) {
    hitChance += COMBAT_CONSTANTS.MARKED_AIM_BONUS;
    aimBreakdown.push({ label: 'Marked', value: COMBAT_CONSTANTS.MARKED_AIM_BONUS });
  }
  if (attacker.hasStatus(StatusType.FOCUSED)) {
    hitChance += 15;
    aimBreakdown.push({ label: 'Focused', value: 15 });
  }
  if (attacker.hasStatus(StatusType.POISONED)) {
    hitChance -= 15;
    aimBreakdown.push({ label: 'Poisoned', value: -15 });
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
    critChance = attacker.data.baseCritChance ?? attacker.data.crit ?? COMBAT_CONSTANTS.DEFAULT_BASE_CRIT;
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
  const splashScale = context.isSecondarySplash ? COMBAT_CONSTANTS.AOE_SPLASH_FALLOFF : 1.0;
  const rawUnitBase = skill?.baseDamageOverride ?? attacker.data.baseDamage;
  const baseRaw = Math.max(
    1,
    Math.round(rawUnitBase * multiplier * splashScale) + (skill?.flatBonusDamage ?? 0) + distanceDamageMod
  );
  const variance = baseRaw >= 3 ? COMBAT_CONSTANTS.DAMAGE_VARIANCE : 0;

  const isShocked = defender.hasStatus(StatusType.SHOCKED);
  const shockedBonus = isShocked ? COMBAT_CONSTANTS.SHOCKED_BONUS_DAMAGE : 0;

  let critMultiplier = COMBAT_CONSTANTS.BASE_CRIT_MULTIPLIER;
  const triggersBonusCrit =
    (skill?.bonusCritDamagePct ?? 0) > 0 &&
    (isFlanked || (skill.bonusVsStatus && defender.hasStatus(skill.bonusVsStatus)));
  if (triggersBonusCrit) {
    critMultiplier += skill.bonusCritDamagePct;
  }
  critMultiplier = Math.min(critMultiplier, COMBAT_CONSTANTS.MAX_CRIT_MULTIPLIER);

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
    distanceAimMod,
    distanceDamageMod,
    distanceLabel,
    isFlanked,
    cover,
    aimBreakdown,
    critBreakdown
  };
}

/**
 * Resolves the attack roll and computes exact Shield/HP damage.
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
