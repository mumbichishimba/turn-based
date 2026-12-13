import { CoverType } from './gridManager.js';
import { StatusType } from '../data/statuses.js';
import { resolveUnitStats, resolveAbilityScaledBase, resolveAffinity } from './statResolver.js';

export const COMBAT_CONSTANTS = Object.freeze({
  MIN_HIT_CHANCE: 5,
  MAX_HIT_CHANCE: 95,
  MAX_CRIT_CHANCE: 95,

  // XCOM-style modifiers
  HALF_COVER_DEFENSE: 20,
  FULL_COVER_DEFENSE: 40,
  HIGH_GROUND_AIM_BONUS: 15,
  LOW_GROUND_AIM_PENALTY: 15,
  OVERWATCH_AIM_PENALTY: 15,
  MARKED_AIM_BONUS: 15,
  PRONE_MELEE_AIM_BONUS: 15,
  MARKED_COVER_STRIP: 10,
  SHOCKED_AIM_PENALTY: 20,
  SUPPRESSED_AIM_PENALTY: 25,

  // Glancing / Graze mitigation
  GRAZE_MARGIN: 10,
  GRAZE_DAMAGE_MULT: 0.5,
  GRAZE_AT_DELAY: 10,

  // Trails-style occasional crit tuning & multiplier ceiling
  DEFAULT_BASE_CRIT: 10,        // 10% Rank 1 baseline crit
  FLANK_CRIT_BONUS: 25,         // Rewarding flank crit bonus
  BASE_CRIT_MULTIPLIER: 1.5,    // Classic Trails 1.5x crit
  STANDARD_MULT_CAP: 1.75,      // Standard encounter multiplier cap
  BOSS_STAGGER_MULT_CAP: 2.25,  // Boss Stagger / Organ Backfire window cap
  MAX_CRIT_MULTIPLIER: 1.75,    // Standard multiplier ceiling
  MAX_DAMAGE_MULTIPLIER: 1.75,
  SHIELD_COUNTER_BONUS: 1.5,    // Radiant & Lightning deal +50% to Shields
  AOE_SPLASH_FALLOFF: 0.7,      // Secondary AoE splash targets take 70% damage
  SHOCKED_BONUS_DAMAGE: 2,
  DAMAGE_VARIANCE: 0            // Exact deterministic spec math (no +/-1 random jitter)
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function computeShieldArmorWaterfall({
  preDefense,
  defenderShield = 0,
  effectiveArmor = 0,
  hasAegis = false,
  ignoreArmor = false,
  shieldCounterMult = 1.0,
  antiWardMult = 1.0
}) {
  const mitigatedPre = hasAegis ? Math.max(1, Math.ceil(preDefense * 0.5)) : Math.max(1, preDefense);
  const wardFactor = +(shieldCounterMult * antiWardMult).toFixed(4);

  let shieldDamage = 0;
  let overflow = mitigatedPre;

  if (defenderShield > 0) {
    const vsShieldPower = Math.max(1, Math.round(mitigatedPre * wardFactor));
    shieldDamage = Math.min(defenderShield, vsShieldPower);
    const remFrac = vsShieldPower > 0 ? Math.max(0, 1 - shieldDamage / vsShieldPower) : 0;
    overflow = remFrac > 0 ? Math.round(mitigatedPre * remFrac) : 0;
  }

  const hpDamage =
    overflow <= 0
      ? 0
      : ignoreArmor
      ? Math.max(1, overflow)
      : Math.max(1, overflow - effectiveArmor);

  return {
    mitigatedPre,
    shieldDamage,
    hpDamage,
    totalDamage: shieldDamage + hpDamage,
    overflow,
    wardFactor
  };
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
 * Pure preview calculation for HUD & Damage Lab (zero side effects).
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

  const attackerStats = resolveUnitStats(attacker);
  const defenderStats = resolveUnitStats(defender);

  const aimBreakdown = [];
  const critBreakdown = [];

  // --- 1. HIT CHANCE (Clamped 5% - 95%) ---
  let hitChance = attackerStats.baseAim;
  aimBreakdown.push({ label: `Base Aim (DEX ${attackerStats.dex})`, value: attackerStats.baseAim });

  if (isMelee && defender.hasStatus?.(StatusType.PRONE)) {
    hitChance += COMBAT_CONSTANTS.PRONE_MELEE_AIM_BONUS;
    aimBreakdown.push({ label: 'Prone Target', value: COMBAT_CONSTANTS.PRONE_MELEE_AIM_BONUS });
  }

  if (skill?.aimMod) {
    hitChance += skill.aimMod;
    aimBreakdown.push({ label: 'Skill Aim', value: skill.aimMod });
  }

  let distanceAimMod = 0;
  let distanceDamageMod = 0;
  let distanceLabel = '';
  const hasDeadeye = Boolean(attackerStats.breakpoints?.dex5);

  if (!isMelee) {
    const ignoresHalf = Boolean(skill?.ignoresHalfCover);
    const hunkerMult = defender.hasStatus?.(StatusType.HUNKERED) ? 2 : 1;
    const markedStrip = defender.hasStatus?.(StatusType.MARKED) ? COMBAT_CONSTANTS.MARKED_COVER_STRIP : 0;
    if (!isFlanked) {
      if (cover === CoverType.HALF && !ignoresHalf) {
        let defPenalty = Math.max(0, COMBAT_CONSTANTS.HALF_COVER_DEFENSE * hunkerMult - markedStrip);
        if (hasDeadeye && defPenalty > 0) {
          defPenalty = Math.round(defPenalty * 0.5);
          aimBreakdown.push({ label: hunkerMult > 1 ? 'Low Cover (Deadeye ½)' : 'Low Cover (Deadeye ½)', value: -defPenalty });
        } else {
          aimBreakdown.push({ label: hunkerMult > 1 ? 'Low Cover (Hunkered)' : 'Low Cover', value: -defPenalty });
        }
        hitChance -= defPenalty;
      } else if (cover === CoverType.FULL || cover === CoverType.WALL) {
        const defPenalty = Math.max(0, COMBAT_CONSTANTS.FULL_COVER_DEFENSE * hunkerMult - markedStrip);
        hitChance -= defPenalty;
        aimBreakdown.push({ label: hunkerMult > 1 ? 'High Cover (Hunkered)' : 'High Cover', value: -defPenalty });
      }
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
      const baseRange = (skill?.range ?? attacker.data?.attackRange ?? 6) + (attackerStats.gearRangeBonus ?? 0);
      const profile = skill?.rangeProfile || (baseRange <= 5 ? 'short' : baseRange >= 7 ? 'long' : 'medium');
      const distMods = getDistanceModifiers(distance, profile, attacker.data?.pointBlankPenalty ?? null);
      distanceAimMod = distMods.aimMod;
      if (distanceAimMod < 0 && hasDeadeye) {
        distanceAimMod = Math.round(distanceAimMod * 0.5);
      }
      distanceDamageMod = distMods.damageMod;
      distanceLabel = distMods.label;
      if (distanceAimMod !== 0) {
        hitChance += distanceAimMod;
        aimBreakdown.push({ label: distanceLabel + (hasDeadeye && distanceAimMod < 0 ? ' (Deadeye ½)' : ''), value: distanceAimMod });
      }
      if (attackerStats.softFloor?.underDex && distance >= 7) {
        hitChance -= 15;
        aimBreakdown.push({ label: 'Under-DEX Long Range', value: -15 });
      }
    }
  }

  if (defenderStats.softFloor?.underFai && (defender.shield ?? 0) > 0) {
    hitChance += 15;
    aimBreakdown.push({ label: 'Target Under-FAI Ward', value: 15 });
  }

  const defenderEvasion = defender.getEffectiveEvasion?.() ?? defenderStats.evasion;
  if (defenderEvasion > 0) {
    hitChance -= defenderEvasion;
    aimBreakdown.push({ label: `Target Evasion (DEX ${defenderStats.dex})`, value: -defenderEvasion });
  }

  if (defender.hasStatus?.(StatusType.MARKED)) {
    hitChance += COMBAT_CONSTANTS.MARKED_AIM_BONUS;
    aimBreakdown.push({ label: 'Marked', value: COMBAT_CONSTANTS.MARKED_AIM_BONUS });
  }
  if (attacker.hasStatus?.(StatusType.FOCUSED)) {
    hitChance += 15;
    aimBreakdown.push({ label: 'Focused', value: 15 });
  }
  if (attacker.hasStatus?.(StatusType.POISONED)) {
    hitChance -= 15;
    aimBreakdown.push({ label: 'Poisoned', value: -15 });
  }
  if (attacker.hasStatus?.(StatusType.PANICKED)) {
    hitChance -= 20;
    aimBreakdown.push({ label: 'Panicked', value: -20 });
  }
  if (attacker.hasStatus?.(StatusType.SHOCKED)) {
    hitChance -= COMBAT_CONSTANTS.SHOCKED_AIM_PENALTY;
    aimBreakdown.push({ label: 'Shocked', value: -COMBAT_CONSTANTS.SHOCKED_AIM_PENALTY });
  }
  if (attacker.hasStatus?.(StatusType.SUPPRESSED)) {
    hitChance -= COMBAT_CONSTANTS.SUPPRESSED_AIM_PENALTY;
    aimBreakdown.push({ label: 'Suppressed', value: -COMBAT_CONSTANTS.SUPPRESSED_AIM_PENALTY });
  }
  if (isReactionShot) {
    const rankReactionBonus = attackerStats.rankMasteryActive
      ? (attackerStats.rankMastery?.reactionAimBonus ?? 0)
      : 0;
    const netReactionMod = -COMBAT_CONSTANTS.OVERWATCH_AIM_PENALTY + rankReactionBonus;
    hitChance += netReactionMod;
    aimBreakdown.push({
      label: rankReactionBonus > 0 ? 'Reaction Shot (Rank 4 Mastery)' : 'Reaction Shot',
      value: netReactionMod
    });
  }
  if (context.smokeBlocked && !isMelee) {
    hitChance -= 40;
    aimBreakdown.push({ label: 'Smoke Cloud LoS', value: -40 });
  }
  if (context.nonMagePenalty) {
    hitChance -= 35;
    aimBreakdown.push({ label: 'Non-Mage Relic Interference', value: -35 });
  }

  hitChance = clamp(hitChance, COMBAT_CONSTANTS.MIN_HIT_CHANCE, COMBAT_CONSTANTS.MAX_HIT_CHANCE);

  // --- 2. CRIT CHANCE (Clamped 0% - 95%, except AT-Bar Crit 100%) ---
  let critChance = 0;
  const underDexBlocksCoverCrit =
    attackerStats.softFloor?.underDex &&
    !isMelee &&
    !isFlanked &&
    (cover === CoverType.HALF || cover === CoverType.FULL || cover === CoverType.WALL);

  if (!isReactionShot) {
    critChance = attackerStats.critChance;
    critBreakdown.push({ label: `Base Crit (DEX ${attackerStats.dex})`, value: critChance });

    if (isFlanked) {
      critChance += COMBAT_CONSTANTS.FLANK_CRIT_BONUS;
      critBreakdown.push({ label: 'Flanked', value: COMBAT_CONSTANTS.FLANK_CRIT_BONUS });
    }
    if (skill?.critMod) {
      critChance += skill.critMod;
      critBreakdown.push({ label: 'Skill Crit', value: skill.critMod });
    }
    critChance = clamp(critChance, 0, COMBAT_CONSTANTS.MAX_CRIT_CHANCE);

    if (hasAtCritBonus) {
      critChance = 100;
      critBreakdown.push({ label: 'AT-Bar Crit Bonus', value: 100 });
    }

    if (underDexBlocksCoverCrit && critChance > 0) {
      critBreakdown.push({ label: 'Under-DEX Cover Block', value: -critChance });
      critChance = 0;
    }
  }

  // --- 3. ABILITY SCALING & MULTIPLIER CAP ---
  const isShocked = Boolean(defender.hasStatus?.(StatusType.SHOCKED));
  const shockedBonus = isShocked ? COMBAT_CONSTANTS.SHOCKED_BONUS_DAMAGE : 0;
  const execBonus =
    (skill?.bonusVsLowHpOrExposed ?? 0) > 0 &&
    (defender.hp < defender.maxHp * 0.5 || cover === CoverType.NONE || isFlanked)
      ? skill.bonusVsLowHpOrExposed
      : 0;
  const extraFlat = (skill?.flatBonusDamage ?? 0) + distanceDamageMod + execBonus + shockedBonus;

  const hasExplicitPower = skill?.basePower != null || skill?.baseDamageOverride != null;
  const rawScaling = resolveAbilityScaledBase(attackerStats, skill, attacker.data, 0);
  const skillDamageMult =
    !hasExplicitPower && (skill?.damageMult ?? skill?.damageMultiplier) != null
      ? Math.min(skill.damageMult ?? skill.damageMultiplier, COMBAT_CONSTANTS.STANDARD_MULT_CAP)
      : 1.0;
  const splashScale = context.isSecondarySplash ? COMBAT_CONSTANTS.AOE_SPLASH_FALLOFF : 1.0;
  const nonMageScale = context.nonMagePenalty ? 0.65 : 1.0;
  const scaledBase = Math.max(
    1,
    +((rawScaling.scaledBase * skillDamageMult * splashScale + extraFlat) * nonMageScale).toFixed(4)
  );
  const baseRaw = Math.round(scaledBase);

  const coatingElement = context.coatingElement ?? attacker.activeWeaponCoating?.element ?? null;
  const affinity = resolveAffinity(skill, defender, { isFlanked, attackerStats, coatingElement });
  const baseCritMult = skill?.isFinesse ? attackerStats.critMultFinesse : COMBAT_CONSTANTS.BASE_CRIT_MULTIPLIER;
  const triggersBonusCrit =
    (skill?.bonusCritDamagePct ?? 0) > 0 &&
    (isFlanked || (skill.bonusVsStatus && defender.hasStatus?.(skill.bonusVsStatus)));
  const rawCritMult = +(baseCritMult + (triggersBonusCrit ? skill.bonusCritDamagePct : 0)).toFixed(4);

  const isBossStagger = Boolean(defender.hasStatus?.(StatusType.STAGGERED) || context.isBossStagger);
  const multCap = isBossStagger ? COMBAT_CONSTANTS.BOSS_STAGGER_MULT_CAP : COMBAT_CONSTANTS.STANDARD_MULT_CAP;

  const reactionMult = context.reactionMult ?? 1.0;
  const elevDmgMult = context.elevDmgMult ?? 1.0;
  const waveDmgMult = context.waveDmgMult ?? 1.0;
  const envMult = +(reactionMult * elevDmgMult * waveDmgMult).toFixed(4);

  const uncappedNormalMult = +(affinity.dmgMult * envMult).toFixed(4);
  const normalMult = +Math.min(multCap, uncappedNormalMult).toFixed(4);

  const uncappedCritMult = +(rawCritMult * affinity.dmgMult * envMult).toFixed(4);
  const critTotalMult = +Math.min(multCap, uncappedCritMult).toFixed(4);
  const capApplied = uncappedCritMult > multCap || uncappedNormalMult > multCap;

  // --- 4. SHIELD-BEFORE-ARMOR RESOLUTION ---
  const armorBreakerBonus =
    attackerStats.breakpoints?.str5 &&
    (isFlanked || isBossStagger) &&
    (skill?.isHeavyPhysical || skill?.primaryStat === 'str')
      ? 1
      : 0;
  const armorShred = (skill?.armorShred ?? 0) + (attackerStats.catalyst?.armorShred ?? 0) + armorBreakerBonus;
  const acidCorroded = Boolean(defender.hasStatus?.(StatusType.ACID_CORRODED));
  const baseEffectiveArmor = typeof defender.getEffectiveArmor === 'function'
    ? defender.getEffectiveArmor()
    : Math.max(0, (defender.armor ?? 0) + (defender.getStatus?.(StatusType.IRON_ARMOR)?.magnitude ?? 0) - (acidCorroded ? 2 : 0));
  const effectiveArmor = Math.max(0, baseEffectiveArmor - armorShred);
  const hasAegis = Boolean(defender.hasStatus?.(StatusType.AEGIS_STANCE));
  const ignoreArmor = Boolean(skill?.ignoreArmor);
  const defenderShield = defender.shield ?? 0;

  const effectiveElem = skill?.element || coatingElement || attackerStats.catalyst?.element || null;
  const isRadiantOrLightning = effectiveElem === 'RADIANT' || effectiveElem === 'LIGHTNING';
  const shieldCounterMult = Math.max(
    affinity.shieldShredMult,
    isRadiantOrLightning ? COMBAT_CONSTANTS.SHIELD_COUNTER_BONUS : 1.0
  );
  const antiWardMult =
    effectiveElem === 'RADIANT' || skill?.primaryStat === 'fai' || skill?.secondaryStat === 'fai'
      ? attackerStats.antiWardMult
      : 1.0;

  const basePoise = skill?.isSupport ? 0 : (skill?.poiseDamage ?? (skill?.isHeavyPhysical ? 2 : 1));
  const poiseDamage = skill?.isSupport
    ? 0
    : Math.max(1, Math.round((basePoise + (attackerStats.gearPoiseBonus ?? 0)) * (attackerStats.poiseMult ?? 1)));

  const normalPre = Math.max(1, Math.round(scaledBase * normalMult));
  const critPre = Math.max(1, Math.round(scaledBase * critTotalMult));
  const grazePre =
    skill?.grazeDamageOverride != null
      ? skill.grazeDamageOverride
      : Math.max(1, Math.round(normalPre * COMBAT_CONSTANTS.GRAZE_DAMAGE_MULT));

  const normalSplit = computeShieldArmorWaterfall({
    preDefense: normalPre,
    defenderShield,
    effectiveArmor,
    hasAegis,
    ignoreArmor,
    shieldCounterMult,
    antiWardMult
  });
  const critSplit = computeShieldArmorWaterfall({
    preDefense: critPre,
    defenderShield,
    effectiveArmor,
    hasAegis,
    ignoreArmor,
    shieldCounterMult,
    antiWardMult
  });
  const grazeSplit = computeShieldArmorWaterfall({
    preDefense: grazePre,
    defenderShield,
    effectiveArmor,
    hasAegis,
    ignoreArmor,
    shieldCounterMult,
    antiWardMult
  });

  const formulaBreakdown = {
    skillName: skill?.name || 'Basic Attack',
    basePower: rawScaling.basePower,
    primaryStat: rawScaling.primaryStat,
    secondaryStat: rawScaling.secondaryStat,
    primaryValue: rawScaling.primaryValue,
    secondaryValue: rawScaling.secondaryValue,
    statScaleMult: rawScaling.statScaleMult,
    tierMult: rawScaling.tierMult,
    masterArtMult: rawScaling.masterArtMult,
    flatPhysBonus: rawScaling.flatPhysBonus,
    extraFlat,
    scaledBase,
    affinity,
    rawCritMult,
    envMult,
    waveDmgMult,
    uncappedNormalMult,
    normalMult,
    uncappedCritMult,
    critTotalMult,
    multCap,
    capApplied,
    isBossStagger,
    normalPre,
    critPre,
    grazePre,
    shieldCounterMult,
    antiWardMult,
    effectiveArmor,
    armorShred,
    acidCorroded,
    coatingElement,
    smokeBlocked: Boolean(context.smokeBlocked),
    nonMagePenalty: Boolean(context.nonMagePenalty),
    defenderShield,
    hasAegis,
    ignoreArmor,
    poiseDamage,
    normalSplit,
    critSplit,
    grazeSplit
  };

  return {
    hitChance,
    grazeCeiling: Math.min(100, hitChance + COMBAT_CONSTANTS.GRAZE_MARGIN),
    evasion: defenderEvasion,
    critChance,
    critMultiplier: +critTotalMult.toFixed(3),
    rawCritMult,
    normalMult,
    critTotalMult,
    multCap,
    capApplied,
    affinity,
    baseRaw,
    scaledBase,
    variance: COMBAT_CONSTANTS.DAMAGE_VARIANCE,
    shockedBonus,
    effectiveArmor,
    armorShred,
    poiseDamage,
    hasAegis,
    ignoreArmor,
    minDamage: normalSplit.totalDamage,
    maxDamage: normalSplit.totalDamage,
    minCritDamage: critSplit.totalDamage,
    maxCritDamage: critSplit.totalDamage,
    grazeDamage: grazeSplit.totalDamage,
    normalSplit,
    critSplit,
    grazeSplit,
    distanceAimMod,
    distanceDamageMod,
    distanceLabel,
    isFlanked,
    cover,
    aimBreakdown,
    critBreakdown,
    attackerStats,
    defenderStats,
    formulaBreakdown
  };
}

/**
 * Resolves the attack roll and computes exact Shield/HP damage.
 */
export function resolveAttack(attacker, defender, skill = null, context = {}, rng = Math.random) {
  const preview = calculateAttackPreview(attacker, defender, skill, context);
  const forcedRoll = context.forcedRoll ?? null;

  let hitRoll = 0;
  let critRoll = null;
  let isGraze = false;
  let isCrit = false;

  if (forcedRoll === 'MISS') {
    hitRoll = 99.9;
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
      poiseDamage: 0,
      atDelay: 0,
      grazeStripShield: 0,
      consumedShocked: false,
      preview
    };
  } else if (forcedRoll === 'GRAZE') {
    hitRoll = Math.min(99.9, preview.hitChance + 1);
    isGraze = true;
  } else if (forcedRoll === 'HIT') {
    hitRoll = 0;
    critRoll = 99.9;
    isCrit = false;
  } else if (forcedRoll === 'CRIT') {
    hitRoll = 0;
    critRoll = 0;
    isCrit = true;
  } else {
    hitRoll = rng() * 100;
    isGraze = hitRoll >= preview.hitChance && hitRoll < preview.hitChance + COMBAT_CONSTANTS.GRAZE_MARGIN;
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
        poiseDamage: 0,
        atDelay: 0,
        grazeStripShield: 0,
        consumedShocked: false,
        preview
      };
    }
    if (!isGraze) {
      critRoll = rng() * 100;
      isCrit = critRoll < preview.critChance;
    }
  }

  if (isGraze) {
    const split = preview.grazeSplit;
    return {
      outcome: 'GRAZE',
      hitRoll,
      critRoll: null,
      isCrit: false,
      isGraze: true,
      totalDamage: split.totalDamage,
      shieldDamage: split.shieldDamage,
      hpDamage: split.hpDamage,
      armorShred: 0,
      poiseDamage: Math.floor((preview.poiseDamage || 0) * 0.5),
      atDelay: COMBAT_CONSTANTS.GRAZE_AT_DELAY,
      grazeStripShield: skill?.grazeStripShield ?? 0,
      consumedShocked: false,
      preview
    };
  }

  const split = isCrit ? preview.critSplit : preview.normalSplit;

  return {
    outcome: isCrit ? 'CRIT' : 'HIT',
    hitRoll,
    critRoll,
    isCrit,
    isGraze: false,
    totalDamage: split.totalDamage,
    shieldDamage: split.shieldDamage,
    hpDamage: split.hpDamage,
    armorShred: preview.armorShred,
    poiseDamage: preview.poiseDamage || 0,
    atDelay: 0,
    grazeStripShield: 0,
    consumedShocked: preview.shockedBonus > 0,
    preview
  };
}

/**
 * Guaranteed-Hit / Variable-Block preview used by live 360° Free-Aim attacks & arts.
 * Miss and Graze rolls are bypassed (guaranteedHit = true, hitChance = 100, grazeChance = 0).
 */
export function calculateDirectionalAttackPreview(attacker, defender, grid, options = {}) {
  const {
    skill = null,
    blockPct = 0,
    arc = 'FRONT',
    deltaDeg = 0,
    postureDamage = null,
    focusFrictionOnFullBlock = false
  } = options;

  const basePreview = calculateAttackPreview(attacker, defender, skill || {
    baseDamage: attacker?.data?.baseDamage ?? 6,
    poiseDamage: 1,
    scalingStat: attacker?.data?.scalingStat || 'str'
  }, grid, { isFlank: arc === 'REAR' || arc === 'FLANK', ...(options.previewOpts || {}) });

  const rawDamage = Math.max(1, basePreview.normalDamage || attacker?.data?.baseDamage || 6);
  const clampedBlock = Math.max(0, Math.min(1, Number(blockPct ?? 0)));
  const finalDamage = Math.max(0, Math.round(rawDamage * (1 - clampedBlock)));
  const resolvedStats = attacker?.getResolvedStats?.() || {};
  const strBonus = (resolvedStats.attributes?.str ?? attacker?.attributes?.str ?? 0) * 4;
  const computedPostureDamage = Math.max(
    10,
    Math.round(postureDamage ?? ((skill?.poiseDamage ?? 1) * 25 + strBonus))
  );
  const fullBlocked = clampedBlock >= 0.999;

  return {
    guaranteedHit: true,
    hitChance: 100,
    grazeChance: 0,
    arc,
    deltaDeg,
    blockPct: clampedBlock,
    rawDamage,
    finalDamage,
    postureDamage: computedPostureDamage,
    critChance: basePreview.critChance,
    triggersCounter: fullBlocked && (defender?.reactionCharges ?? 0) > 0 && Boolean(defender?.coverState?.isBraced || defender?.hasStatus?.(StatusType.BRACED)),
    triggersFocusFriction: fullBlocked && Boolean(focusFrictionOnFullBlock),
    basePreview
  };
}


