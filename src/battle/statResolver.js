import { BASIC_ATTACKS } from '../data/basicAttacks.js';
import {
  WEAPON_TIERS,
  CATALYSTS,
  OFF_HANDS,
  ARMOR_RIGS,
  WEAPON_MODS,
  BOSS_SIGNATURE_WEAPONS,
  getWeaponTheme
} from '../data/equipment.js';
import {
  getActiveBreakpoints,
  evaluateSoftStatFloor,
  getBeltSatchelCapacity,
  getRankMasteryBonuses,
  canEquipOffHand
} from '../data/breakpoints.js';

export const STAT_BASELINES = Object.freeze({
  MAX_HP: 20,
  HP_PER_STR: 2,
  PHYS_BONUS_PER_STR: 0.5,
  POISE_MULT_PER_STR: 0.04,
  MOVE_RANGE: 4,
  BASE_AIM: 75,
  AIM_PER_DEX: 3,
  BASE_EVASION: 5,
  EVASION_PER_DEX: 3,
  BASE_CRIT: 10,
  CRIT_PER_DEX: 2,
  BASE_CRIT_MULT: 1.50,
  CRIT_MULT_PER_DEX: 0.05,
  ELEM_MULT_PER_INT: 0.05,
  HAZARD_RESIST_PER_INT: 3,
  MAX_HAZARD_RESIST: 50,
  SUPPORT_MULT_PER_FAI: 0.05,
  ANTI_WARD_PER_FAI: 0.05,
  STAT_SCALE_PRIMARY: 0.05,
  STAT_SCALE_SECONDARY: 0.025
});

// Cumulative attribute points earned across Guild Ranks 1-7
export const RANK_ATTRIBUTE_POINTS = Object.freeze([0, 0, 2, 4, 7, 10, 14, 18]);

export const WAVE_SCALING = Object.freeze({
  1: Object.freeze({ hpMult: 1.00, dmgMult: 0.85, baseCrit: 5, singleStatusCap: true }),
  2: Object.freeze({ hpMult: 1.15, dmgMult: 1.00, baseCrit: 8, singleStatusCap: false }),
  3: Object.freeze({ hpMult: 1.30, dmgMult: 1.15, baseCrit: 12, singleStatusCap: false })
});

export function getWaveScaling(wave = 1) {
  const clamped = Math.max(1, Math.min(3, Math.round(Number(wave) || 1)));
  return WAVE_SCALING[clamped];
}

export const AFFINITY_MULTIPLIERS = Object.freeze({
  WEAK: 1.30,
  WEAK_SHIELD_SHRED: 1.50,
  NEUTRAL: 1.00,
  RESIST: 0.75
});

function clampStat(val) {
  return Math.max(0, Math.round(Number(val) || 0));
}

function normalizeLoadout(rawLoadout, bp, mergedAttrs) {
  if (!rawLoadout) return null;
  const theme = rawLoadout.theme?.id
    ? rawLoadout.theme
    : getWeaponTheme(rawLoadout.themeId || bp.defaultThemeId, bp.archetype);
  const tier = Math.max(1, Math.min(5, Math.round(Number(rawLoadout.tier || rawLoadout.tierData?.tier || 1))));
  const tierData = WEAPON_TIERS[tier] || WEAPON_TIERS[1];

  const rawCatId = rawLoadout.catalyst?.id || rawLoadout.catalystId || null;
  const catalyst = tierData.catalystSockets > 0 && rawCatId && CATALYSTS[rawCatId]
    ? CATALYSTS[rawCatId]
    : null;

  const rawModId = rawLoadout.weaponMod?.id || rawLoadout.weaponModId || null;
  const weaponMod = rawModId && WEAPON_MODS[rawModId] ? WEAPON_MODS[rawModId] : null;

  const rawSigId = rawLoadout.signatureWeapon?.id || rawLoadout.signatureWeaponId || null;
  const signatureWeapon = rawSigId && BOSS_SIGNATURE_WEAPONS[rawSigId] ? BOSS_SIGNATURE_WEAPONS[rawSigId] : null;

  const rawOffId = rawLoadout.offHand?.id || rawLoadout.offHandId || 'none';
  const offHandAllowed = canEquipOffHand(theme, mergedAttrs);
  const offHand = offHandAllowed && OFF_HANDS[rawOffId] ? OFF_HANDS[rawOffId] : OFF_HANDS.none;

  const rawArmorId = rawLoadout.armorRig?.id || rawLoadout.armorId || null;
  const armorRig = rawArmorId && ARMOR_RIGS[rawArmorId] ? ARMOR_RIGS[rawArmorId] : null;

  return { theme, tier, tierData, catalyst, weaponMod, signatureWeapon, offHand, armorRig };
}

export function resolveUnitStats(unitOrBlueprint, extraOverrides = {}) {
  const isUnit = Boolean(unitOrBlueprint && typeof unitOrBlueprint === 'object' && unitOrBlueprint.data);
  const bp = isUnit ? unitOrBlueprint.data : (unitOrBlueprint || {});
  const unit = isUnit ? unitOrBlueprint : null;

  const mergedAttrs = {
    str: 0,
    dex: 0,
    int: 0,
    fai: 0,
    ...(bp.attributes || {}),
    ...(unit?.attributes || {}),
    ...(extraOverrides.attributes || {})
  };

  const str = clampStat(mergedAttrs.str);
  const dex = clampStat(mergedAttrs.dex);
  const int = clampStat(mergedAttrs.int);
  const fai = clampStat(mergedAttrs.fai);

  const overrides = {
    ...(unit?.statOverrides || {}),
    ...extraOverrides
  };

  const rawLoadout = extraOverrides.loadout ?? unit?.loadout ?? null;
  const gear = normalizeLoadout(rawLoadout, bp, { str, dex, int, fai });
  const breakpoints = getActiveBreakpoints({ str, dex, int, fai });
  const softFloor = gear
    ? evaluateSoftStatFloor({ str, dex, int, fai }, gear.theme, gear.tier)
    : evaluateSoftStatFloor({ str, dex, int, fai }, null, 1);

  const rank = extraOverrides.rank ?? unit?.rank ?? 7;
  const rankMasteryActive = Boolean(
    extraOverrides.rankMasteryActive ?? unit?.useProgressionMastery ?? false
  );
  const rankMastery = getRankMasteryBonuses(rank);

  const waveHpMult = unit?.waveScale?.hpMult ?? 1.0;
  const baseCritOverride = unit?.waveScale?.baseCritOverride ?? null;

  const baseHp = bp.baseHp ?? bp.maxHp ?? STAT_BASELINES.MAX_HP;
  const maxHp =
    overrides.maxHp != null
      ? Math.max(1, Math.round(overrides.maxHp))
      : Math.max(
          1,
          Math.round((baseHp + STAT_BASELINES.HP_PER_STR * str) * waveHpMult) + (overrides.maxHpBonus ?? 0)
        );

  const baseAimRaw = bp.baseAim ?? bp.aim ?? STAT_BASELINES.BASE_AIM;
  const baseAim =
    baseAimRaw +
    STAT_BASELINES.AIM_PER_DEX * dex +
    (gear?.offHand?.aimBonus ?? 0) +
    (gear?.weaponMod?.aimBonus ?? 0) +
    (gear?.signatureWeapon?.aimBonus ?? 0) +
    (overrides.aimBonus ?? 0);

  const baseEvaRaw = bp.baseEvasion ?? STAT_BASELINES.BASE_EVASION;
  const evasion = Math.max(
    0,
    baseEvaRaw +
      STAT_BASELINES.EVASION_PER_DEX * dex +
      (gear?.armorRig?.evasionDelta ?? 0) +
      (gear?.offHand?.evasionBonus ?? 0) +
      (overrides.evasionBonus ?? 0)
  );

  const baseCritRaw = baseCritOverride ?? bp.baseCritChance ?? bp.crit ?? STAT_BASELINES.BASE_CRIT;
  const critChance = Math.max(
    0,
    baseCritRaw +
      STAT_BASELINES.CRIT_PER_DEX * dex +
      (gear?.armorRig?.critDelta ?? 0) +
      (gear?.offHand?.critBonus ?? 0) +
      (gear?.weaponMod?.critBonus ?? 0) +
      (gear?.signatureWeapon?.critBonus ?? 0) +
      (overrides.critBonus ?? 0)
  );

  const critMultFinesse = +(STAT_BASELINES.BASE_CRIT_MULT + STAT_BASELINES.CRIT_MULT_PER_DEX * dex).toFixed(4);
  const flatPhysBonus = Math.floor(STAT_BASELINES.PHYS_BONUS_PER_STR * str);
  const poiseBonus = str;
  const poiseMult = softFloor.underStr
    ? 1.0
    : +(1 + STAT_BASELINES.POISE_MULT_PER_STR * str).toFixed(4);
  const elemMult = +(1 + STAT_BASELINES.ELEM_MULT_PER_INT * int).toFixed(4);
  const hazardResistPct = Math.min(
    STAT_BASELINES.MAX_HAZARD_RESIST,
    STAT_BASELINES.HAZARD_RESIST_PER_INT * int + (gear?.weaponMod?.hazardResist ?? 0)
  );
  const hazardFlatResist = gear?.armorRig?.hazardResist ?? 0;

  const faiUnderPenalty = softFloor.underFai ? 0.75 : 1.0;
  const supportMult = +((1 + STAT_BASELINES.SUPPORT_MULT_PER_FAI * fai) * faiUnderPenalty).toFixed(4);
  const antiWardMult = +((1 + STAT_BASELINES.ANTI_WARD_PER_FAI * fai) * faiUnderPenalty).toFixed(4);

  const isFatigued = Boolean(unit?.hasStatus?.('FATIGUED'));
  const moveRange = Math.max(
    1,
    (bp.moveRange ?? STAT_BASELINES.MOVE_RANGE) +
      (gear?.armorRig?.moveDelta ?? 0) +
      (gear?.offHand?.moveBonus ?? 0) -
      (softFloor.underStr ? 1 : 0) -
      (isFatigued ? 1 : 0) +
      (overrides.moveBonus ?? 0)
  );
  const powerBonus = overrides.powerBonus ?? 0;

  const gearArmor = gear?.armorRig
    ? gear.armorRig.armor + (gear.offHand?.armorBonus ?? 0) + (gear.weaponMod?.armorBonus ?? 0)
    : (bp.armor ?? 0) + (gear?.offHand?.armorBonus ?? 0) + (gear?.weaponMod?.armorBonus ?? 0);
  const gearStartingShield =
    (bp.startingShield ?? 0) +
    (gear?.armorRig?.shield ?? 0) +
    (gear?.offHand?.shieldBonus ?? 0) +
    (gear?.weaponMod?.shieldBonus ?? 0);
  const gearPoiseBonus =
    (softFloor.underStr ? 0 : (gear?.tierData?.poiseBonus ?? 0)) +
    (gear?.offHand?.poiseBonus ?? 0) +
    (gear?.weaponMod?.poiseBonus ?? 0) +
    (gear?.signatureWeapon?.poiseBonus ?? 0) +
    (rankMasteryActive ? rankMastery.poiseBonus : 0);
  const weaponDmgMult = gear?.signatureWeapon
    ? Math.max(gear?.tierData?.dmgMult ?? 1.0, gear.signatureWeapon.dmgMult)
    : (gear?.tierData?.dmgMult ?? 1.0);

  return {
    str,
    dex,
    int,
    fai,
    maxHp,
    baseAim,
    evasion,
    critChance,
    critMultFinesse,
    flatPhysBonus,
    poiseBonus,
    poiseMult,
    elemMult,
    hazardResistPct,
    hazardFlatResist,
    supportMult,
    supportFlatBonus: gear?.offHand?.supportBonus ?? 0,
    antiWardMult,
    moveRange,
    powerBonus,
    weaponDmgMult,
    weaponTier: gear?.signatureWeapon ? Math.max(gear?.tier ?? 1, gear.signatureWeapon.tierOverride) : (gear?.tier ?? 1),
    catalyst: gear?.catalyst ?? null,
    weaponMod: gear?.weaponMod ?? null,
    signatureWeapon: gear?.signatureWeapon ?? null,
    offHand: gear?.offHand ?? null,
    armorRig: gear?.armorRig ?? null,
    gearArmor,
    gearStartingShield,
    gearPoiseBonus,
    gearRangeBonus:
      (gear?.tierData?.rangeBonus ?? 0) +
      (gear?.offHand?.rangeBonus ?? 0) +
      (gear?.weaponMod?.rangeBonus ?? 0) +
      (gear?.signatureWeapon?.rangeBonus ?? 0),
    gearAoeBonus: gear?.tierData?.aoeBonus ?? 0,
    critElemPulse: Boolean(gear?.tierData?.critElemPulse),
    volatilityGearBonus:
      (gear?.catalyst?.volatilityDelta ?? 0) +
      (gear?.offHand?.volatilityBonus ?? 0) +
      (gear?.weaponMod?.volatilityBonus ?? 0),
    breakpoints,
    softFloor,
    satchelCapacity: getBeltSatchelCapacity(str),
    rank,
    rankMasteryActive,
    rankMastery
  };
}

export function resolveAbilityScaledBase(attackerStats, skill, attackerBlueprint, extraFlat = 0) {
  const rawPower = skill?.basePower ?? skill?.baseDamageOverride ?? attackerBlueprint?.baseDamage ?? 4;
  const basePower = Math.max(1, rawPower + (attackerStats?.powerBonus ?? 0));
  const primaryStat = skill?.primaryStat ?? null;
  const secondaryStat = skill?.secondaryStat ?? null;
  const pVal = primaryStat ? (attackerStats?.[primaryStat] ?? 0) : 0;
  const sVal = secondaryStat ? (attackerStats?.[secondaryStat] ?? 0) : 0;

  const statScaleMult =
    1 +
    (primaryStat ? STAT_BASELINES.STAT_SCALE_PRIMARY * pVal : 0) +
    (secondaryStat ? STAT_BASELINES.STAT_SCALE_SECONDARY * sVal : 0);

  const isBasicAttack = Boolean(skill?.id && BASIC_ATTACKS[skill.id]);
  const tierMult = attackerStats?.weaponDmgMult ?? 1.0;
  const masterArtMult = (!isBasicAttack && attackerStats?.rankMasteryActive)
    ? (attackerStats?.rankMastery?.skillPowerMult ?? 1.0)
    : 1.0;

  const flatPhysBonus = skill?.isHeavyPhysical ? (attackerStats?.flatPhysBonus ?? 0) : 0;
  const scaledBase = Math.max(1, basePower * statScaleMult * tierMult * masterArtMult + flatPhysBonus + extraFlat);

  return {
    basePower,
    primaryStat,
    secondaryStat,
    primaryValue: pVal,
    secondaryValue: sVal,
    statScaleMult: +statScaleMult.toFixed(4),
    tierMult,
    masterArtMult,
    flatPhysBonus,
    extraFlat,
    scaledBase: +scaledBase.toFixed(4)
  };
}

export function resolveAffinity(skill, defender, context = {}) {
  const attackTags = new Set();
  if (skill?.primaryStat) attackTags.add(String(skill.primaryStat).toUpperCase());
  if (skill?.secondaryStat) attackTags.add(String(skill.secondaryStat).toUpperCase());
  const catalystElem = context.catalyst?.element || context.attackerStats?.catalyst?.element || null;
  if (catalystElem && !skill?.isSupport) {
    attackTags.add(String(catalystElem).toUpperCase());
  }
  const sigElem = context.signatureWeapon?.element || context.attackerStats?.signatureWeapon?.element || null;
  if (sigElem && !skill?.isSupport) {
    attackTags.add(String(sigElem).toUpperCase());
  }
  const coatingElem = context.coatingElement || context.attacker?.activeWeaponCoating?.element || null;
  if (coatingElem && !skill?.isSupport) {
    attackTags.add(String(coatingElem).toUpperCase());
  }
  if (skill?.element) attackTags.add(String(skill.element).toUpperCase());
  if (Array.isArray(skill?.tags)) {
    for (const t of skill.tags) attackTags.add(String(t).toUpperCase());
  }

  const hasAnyElement = Boolean(skill?.element || ((catalystElem || sigElem || coatingElem) && !skill?.isSupport));

  const rawWeak = defender?.weaknesses ?? defender?.data?.weaknesses ?? [];
  const rawRes = defender?.resistances ?? defender?.data?.resistances ?? [];
  const weaknesses = rawWeak.map((w) => String(w).toUpperCase());
  const resistances = rawRes.map((r) => String(r).toUpperCase());

  for (const tag of attackTags) {
    if (weaknesses.includes(tag)) {
      return {
        label: 'WEAK',
        dmgMult: AFFINITY_MULTIPLIERS.WEAK,
        shieldShredMult: AFFINITY_MULTIPLIERS.WEAK_SHIELD_SHRED,
        matchedTag: tag
      };
    }
  }

  for (const tag of attackTags) {
    if (resistances.includes(tag)) {
      return {
        label: 'RESIST',
        dmgMult: AFFINITY_MULTIPLIERS.RESIST,
        shieldShredMult: 1.0,
        matchedTag: tag
      };
    }
  }

  if (
    resistances.includes('UNFLANKED_LIGHT') &&
    !context.isFlanked &&
    !skill?.isHeavyPhysical &&
    !hasAnyElement &&
    skill?.primaryStat !== 'str'
  ) {
    return {
      label: 'RESIST',
      dmgMult: AFFINITY_MULTIPLIERS.RESIST,
      shieldShredMult: 1.0,
      matchedTag: 'UNFLANKED_LIGHT'
    };
  }

  if (
    resistances.includes('WARDED_PHYSICAL') &&
    (defender?.shield ?? 0) > 0 &&
    !hasAnyElement &&
    (skill?.primaryStat === 'str' || skill?.primaryStat === 'dex' || !skill?.primaryStat)
  ) {
    return {
      label: 'RESIST',
      dmgMult: AFFINITY_MULTIPLIERS.RESIST,
      shieldShredMult: 1.0,
      matchedTag: 'WARDED_PHYSICAL'
    };
  }

  if (
    resistances.includes('SLOW_AOE') &&
    (skill?.aoeRadius ?? 0) > 0 &&
    !(defender?.hasStatus?.('PINNED'))
  ) {
    return {
      label: 'RESIST',
      dmgMult: AFFINITY_MULTIPLIERS.RESIST,
      shieldShredMult: 1.0,
      matchedTag: 'SLOW_AOE'
    };
  }

  return {
    label: 'NEUTRAL',
    dmgMult: AFFINITY_MULTIPLIERS.NEUTRAL,
    shieldShredMult: 1.0,
    matchedTag: null
  };
}

export function scaleSupportAmount(baseAmount, casterStats) {
  const flatBonus = casterStats?.supportFlatBonus ?? 0;
  return Math.max(1, Math.round((baseAmount + flatBonus) * (casterStats?.supportMult ?? 1)));
}

export function scaleHazardDamage(rawDamage, defenderStats) {
  const reduced = Math.round(rawDamage * (1 - (defenderStats?.hazardResistPct ?? 0) / 100));
  const afterFlat = reduced - (defenderStats?.hazardFlatResist ?? 0);
  return Math.max(1, afterFlat);
}

