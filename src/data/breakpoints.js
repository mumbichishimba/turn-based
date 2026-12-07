export const ATTRIBUTE_BREAKPOINTS = Object.freeze({
  str: Object.freeze([
    { threshold: 3, id: 'str3', name: 'Heavy Anchor', desc: 'Immune to 1-tile knockback/pull; your shoves and pulls move targets +1 tile.' },
    { threshold: 5, id: 'str5', name: 'Armor-Breaker', desc: 'Physical/Heavy hits shred +1 extra Armor against Flanked or Staggered targets.' },
    { threshold: 7, id: 'str7', name: "Titan's Frame", desc: 'Allows equipping a 2-Handed weapon alongside an Off-Hand Module or Tower Shield.' }
  ]),
  dex: Object.freeze([
    { threshold: 3, id: 'dex3', name: 'Quick-Step', desc: '+1 Tactical Move Range when starting or positioning adjacent to Half Cover (1/turn).' },
    { threshold: 5, id: 'dex5', name: 'Deadeye', desc: 'Halves long-range and Half Cover Aim penalties.' },
    { threshold: 7, id: 'dex7', name: 'Shadow Reflex', desc: 'Gain +1 bonus Reaction Charge when ending turn flanked or springing Overwatch.' }
  ]),
  int: Object.freeze([
    { threshold: 3, id: 'int3', name: 'Catalyst Conduct', desc: '+1 AoE splash radius on direct ground arts OR +1 projectile/arc range.' },
    { threshold: 5, id: 'int5', name: 'Volatile Mastery', desc: 'Elemental weapon arts add +50 Tile Volatility (up from +35) to trigger ruptures faster.' },
    { threshold: 7, id: 'int7', name: 'Overclocked Mind', desc: 'Triggering a Volatility Rupture or Elemental Reaction reduces Signature Art CD by 1.' }
  ]),
  fai: Object.freeze([
    { threshold: 3, id: 'fai3', name: 'Steadfast Ward', desc: 'Advantage (2d100 best) on Willpower saves against Panicked and negative mental effects.' },
    { threshold: 5, id: 'fai5', name: 'Sanctified Surge', desc: 'Heals and Barrier casts cleanse 1 active Burn, Poison, or Bleed effect automatically.' },
    { threshold: 7, id: 'fai7', name: 'Miracle Conduit', desc: 'Once per mission, lethal damage leaves the operative at 1 HP with a Radiant Shield.' }
  ])
});

export function getActiveBreakpoints(attrs = {}) {
  const s = Number(attrs.str || 0);
  const d = Number(attrs.dex || 0);
  const i = Number(attrs.int || 0);
  const f = Number(attrs.fai || 0);

  const flags = {
    str3: s >= 3, str5: s >= 5, str7: s >= 7,
    dex3: d >= 3, dex5: d >= 5, dex7: d >= 7,
    int3: i >= 3, int5: i >= 5, int7: i >= 7,
    fai3: f >= 3, fai5: f >= 5, fai7: f >= 7
  };

  const unlockedList = [];
  for (const [stat, list] of Object.entries(ATTRIBUTE_BREAKPOINTS)) {
    const val = Number(attrs[stat] || 0);
    for (const bp of list) {
      if (val >= bp.threshold) {
        unlockedList.push({ ...bp, stat });
      }
    }
  }

  return { ...flags, unlockedList };
}

export function evaluateSoftStatFloor(attrs = {}, weaponTheme = null, tier = 1) {
  const floorByTier = { 1: 0, 2: 2, 3: 2, 4: 4, 5: 6 };
  const clampedTier = Math.max(1, Math.min(5, Math.round(Number(tier) || 1)));
  const statFloor = floorByTier[clampedTier] ?? 0;

  if (statFloor <= 0 || !weaponTheme) {
    return {
      statFloor: 0,
      primaryStat: weaponTheme?.primaryStat || 'str',
      primaryVal: Number(attrs?.[weaponTheme?.primaryStat || 'str'] || 0),
      deficit: 0,
      underStr: false,
      underDex: false,
      underInt: false,
      underFai: false,
      hasPenalty: false,
      warnings: []
    };
  }

  const primaryStat = weaponTheme.primaryStat || 'str';
  const primaryVal = Number(attrs?.[primaryStat] || 0);
  const deficit = Math.max(0, statFloor - primaryVal);
  const triggered = deficit > 0;

  const underStr = triggered && primaryStat === 'str';
  const underDex = triggered && primaryStat === 'dex';
  const underInt = triggered && primaryStat === 'int';
  const underFai = triggered && primaryStat === 'fai';

  const warnings = [];
  if (underStr) warnings.push(`Under-STR (${primaryVal}/${statFloor}): -1 Move & forfeits Tier Poise bonus`);
  if (underDex) warnings.push(`Under-DEX (${primaryVal}/${statFloor}): -15% Aim at 7+ tiles & no Crit through cover`);
  if (underInt) warnings.push(`Under-INT (${primaryVal}/${statFloor}): +15 Tile Volatility on caster tile per cast`);
  if (underFai) warnings.push(`Under-FAI (${primaryVal}/${statFloor}): -25% Heal/Ward power & +15% enemy Aim vs shields`);

  return {
    statFloor,
    primaryStat,
    primaryVal,
    deficit,
    underStr,
    underDex,
    underInt,
    underFai,
    hasPenalty: triggered,
    warnings
  };
}

export function getBeltSatchelCapacity(str = 0) {
  const s = Number(str || 0);
  if (s >= 6) return 4;
  if (s >= 3) return 3;
  return 2;
}

export function getUnlockedSkillCount(rank = 1) {
  const r = Math.max(1, Math.min(7, Number(rank || 1)));
  if (r >= 5) return 4;
  if (r >= 3) return 3;
  if (r >= 2) return 2;
  return 1;
}

export function getRankMasteryBonuses(rank = 1) {
  const r = Math.max(1, Math.min(7, Number(rank || 1)));
  return {
    rank: r,
    unlockedSkillCount: getUnlockedSkillCount(r),
    reactionAimBonus: r >= 4 ? 10 : 0,
    skillPowerMult: r >= 6 ? 1.15 : 1.0,
    signatureCdReduction: r >= 7 ? 1 : 0,
    poiseBonus: r >= 7 ? 1 : 0
  };
}

export function canEquipOffHand(weaponTheme, attrs = {}) {
  if (!weaponTheme) return true;
  if ((weaponTheme.hands ?? 1) === 1) return true;
  return Number(attrs?.str || 0) >= 7;
}
