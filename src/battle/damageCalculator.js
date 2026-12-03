import { CoverType } from './gridManager.js';
import { StatusType } from '../data/statuses.js';

export const COMBAT_CONSTANTS = Object.freeze({
  MIN_HIT_CHANCE: 5,
  MAX_HIT_CHANCE: 95,

  // XCOM-style modifiers
  HALF_COVER_DEFENSE: 20,
  FULL_COVER_DEFENSE: 40,
  HIGH_GROUND_AIM_BONUS: 15,
  LOW_GROUND_AIM_PENALTY: 15,
  OVERWATCH_AIM_PENALTY: 15,
  MARKED_AIM_BONUS: 15,
  MARKED_COVER_STRIP: 10,
  SHOCKED_AIM_PENALTY: 20,
  SUPPRESSED_AIM_PENALTY: 25,

  // Glancing / Graze mitigation
  GRAZE_MARGIN: 10,
  GRAZE_DAMAGE_MULT: 0.5,
  GRAZE_AT_DELAY: 10,

  // Trails-style occasional crit tuning & multiplier ceiling
  DEFAULT_BASE_CRIT: 8,         // 8% baseline occasional crit
  FLANK_CRIT_BONUS: 25,         // Rewarding flank crit bonus
  BASE_CRIT_MULTIPLIER: 1.5,    // Classic Trails 1.5x crit
  MAX_CRIT_MULTIPLIER: 1.65,    // Multiplier ceiling to prevent one-shots
  MAX_DAMAGE_MULTIPLIER: 1.65,
  SHIELD_COUNTER_BONUS: 1.5,    // Radiant & Lightning deal +50% to Shields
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

export function getDistanceModifiers(distance, profile = 'medium', pointBlankOverride = null) {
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
    if (distance <= 3) return { aimMod: pointBlankOverride ?? -35, damageMod: 0, label: 'Point-Blank' };
    if (distance >= 9 && distance <= 15) return { aimMod: 15, damageMod: 0, label: 'Optimal Range' };
    if (distance >= 4 && distance <= 8) return { aimMod: 5, damageMod: 0, label: 'Medium-Long' };
    if (distance > 15) {
      const aimMod = -Math.min(10, (distance - 15) * 5);
      return { aimMod, damageMod: 0, label: 'Extreme Range' };
    }
    return { aimMod: 0, damageMod: 0, label: '' };
  }

  // 'medium'
  if (distance <= 2) return { aimMod: 5, damageMod: 0, label: 'Close Range' };
  if (distance >= 9) {
    const aimMod = -Math.min(15, (distance - 8) * 5);
    const damageMod = distance >= 10 ? -1 : 0;
    return { aimMod, damageMod, label: distance >= 10 ? 'Extreme Range' : 'Long Range' };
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
    const markedStrip = defender.hasStatus(StatusType.MARKED) ? COMBAT_CONSTANTS.MARKED_COVER_STRIP : 0;
    if (cover === CoverType.HALF && !ignoresHalf) {
      const defPenalty = Math.max(0, COMBAT_CONSTANTS.HALF_COVER_DEFENSE * hunkerMult - markedStrip);
      hitChance -= defPenalty;
      aimBreakdown.push({ label: hunkerMult > 1 ? 'Half Cover (Hunkered)' : 'Half Cover', value: -defPenalty });
    } else if (cover === CoverType.FULL || cover === CoverType.WALL) {
      const defPenalty = Math.max(0, COMBAT_CONSTANTS.FULL_COVER_DEFENSE * hunkerMult - markedStrip);
      hitChance -= defPenalty;
      aimBreakdown.push({ label: hunkerMult > 1 ? 'Full Cover (Hunkered)' : 'Full Cover', value: -defPenalty });
    }

    const elevDiff = attackerElevation - defenderElevation;
    if (elevDiff >= 1) {
      hitChance += COMBAT_CONSTANTS.HIGH_GROUND_AIM_BONUS;
      aimBreakdown.push({ label: 'High Ground', value: COMBAT_CONSTANTS.HIGH_GROUND_AIM_BONUS });
    } else if (elevDiff < 0) {
      hitChance -= COMBAT_CONSTANTS.LOW_GROUND_AIM_PENALTY;
      aimBreakdown.push({ label: 'Low Ground', value: -COMBAT_CONSTANTS.LOW_GROUND_AIM_PENALTY });
    }

    if (distance != null) {
      const baseRange = skill?.range ?? attacker.data.attackRange ?? 6;
      const profile = skill?.rangeProfile || (baseRange <= 5 ? 'short' : baseRange >= 7 ? 'long' : 'medium');
      const distMods = getDistanceModifiers(distance, profile, attacker.data.pointBlankPenalty ?? null);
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
  const multiplier = Math.min(skill?.damageMult ?? skill?.damageMultiplier ?? 1.0, COMBAT_CONSTANTS.MAX_DAMAGE_MULTIPLIER);
  const splashScale = context.isSecondarySplash ? COMBAT_CONSTANTS.AOE_SPLASH_FALLOFF : 1.0;
  const rawUnitBase = skill?.baseDamageOverride ?? attacker.data.baseDamage;
  const execBonus =
    (skill?.bonusVsLowHpOrExposed ?? 0) > 0 &&
    (defender.hp < defender.maxHp * 0.5 || cover === CoverType.NONE)
      ? skill.bonusVsLowHpOrExposed
      : 0;
  const baseRaw = Math.max(
    1,
    Math.round(rawUnitBase * multiplier * splashScale) + (skill?.flatBonusDamage ?? 0) + distanceDamageMod + execBonus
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

  // Step 1: Hit roll with 10% Glancing / Graze mitigation window
  const hitRoll = rng() * 100;
  const isGraze = hitRoll >= preview.hitChance && hitRoll < preview.hitChance + COMBAT_CONSTANTS.GRAZE_MARGIN;
  if (hitRoll >= preview.hitChance && !isGraze) {
    return {
      outcome: 'MISS',
      hitRoll,
      critRoll: null,
      isCrit: false,
      isGraze: false,
      totalDamage: 0,
      shieldDamage: 0,
      hpDamage: 0,
      armorShred: 0,
      atDelay: 0,
      grazeStripShield: 0,
      consumedShocked: false,
      preview
    };
  }

  const currentShield = defender.shield ?? 0;
  const isShieldCounter = skill?.element === 'RADIANT' || skill?.element === 'LIGHTNING';

  if (isGraze) {
    const normalMitigated = applyMitigation(preview.baseRaw, preview.effectiveArmor, preview.hasAegis, preview.ignoreArmor);
    const grazeTotal = skill?.grazeDamageOverride != null
      ? skill.grazeDamageOverride
      : Math.max(1, Math.round(normalMitigated * COMBAT_CONSTANTS.GRAZE_DAMAGE_MULT));
    const effectiveVsShield = isShieldCounter ? Math.round(grazeTotal * COMBAT_CONSTANTS.SHIELD_COUNTER_BONUS) : grazeTotal;
    const shieldDamage = Math.min(currentShield, effectiveVsShield);
    const absorbedRatio = effectiveVsShield > 0 ? shieldDamage / effectiveVsShield : 0;
    const hpDamage = currentShield > 0 ? Math.max(0, Math.round(grazeTotal * (1 - absorbedRatio))) : grazeTotal;

    return {
      outcome: 'GRAZE',
      hitRoll,
      critRoll: null,
      isCrit: false,
      isGraze: true,
      totalDamage: grazeTotal,
      shieldDamage,
      hpDamage,
      armorShred: 0,
      atDelay: COMBAT_CONSTANTS.GRAZE_AT_DELAY,
      grazeStripShield: skill?.grazeStripShield ?? 0,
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

  const effectiveVsShield = isShieldCounter ? Math.round(totalDamage * COMBAT_CONSTANTS.SHIELD_COUNTER_BONUS) : totalDamage;
  const shieldDamage = Math.min(currentShield, effectiveVsShield);
  const absorbedRatio = effectiveVsShield > 0 ? shieldDamage / effectiveVsShield : 0;
  const hpDamage = currentShield > 0 ? Math.max(0, Math.round(totalDamage * (1 - absorbedRatio))) : totalDamage;

  return {
    outcome: isCrit ? 'CRIT' : 'HIT',
    hitRoll,
    critRoll,
    isCrit,
    isGraze: false,
    totalDamage,
    shieldDamage,
    hpDamage,
    armorShred: preview.armorShred,
    atDelay: 0,
    grazeStripShield: 0,
    consumedShocked: preview.shockedBonus > 0,
    preview
  };
}
