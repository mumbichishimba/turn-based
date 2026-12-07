import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UNIT_BLUEPRINTS, DUMMY_BLUEPRINTS } from '../src/data/units.js';
import { BASIC_ATTACKS } from '../src/data/basicAttacks.js';
import { SKILLS } from '../src/data/skills.js';
import { StatusType } from '../src/data/statuses.js';
import { CoverType } from '../src/battle/gridManager.js';
import {
  resolveUnitStats,
  resolveAbilityScaledBase,
  resolveAffinity,
  getWaveScaling
} from '../src/battle/statResolver.js';
import {
  calculateAttackPreview,
  resolveAttack,
  COMBAT_CONSTANTS
} from '../src/battle/damageCalculator.js';

function makeUnit(key, overrides = {}) {
  const bp = UNIT_BLUEPRINTS[key] || DUMMY_BLUEPRINTS[key];
  const statuses = new Set(overrides.statuses || []);
  const attributes = { ...(bp.attributes || {}), ...(overrides.attributes || {}) };
  const dummyObj = {
    data: bp,
    attributes,
    statOverrides: overrides.statOverrides || {},
    weaknesses: overrides.weaknesses ?? [...(bp.weaknesses || [])],
    resistances: overrides.resistances ?? [...(bp.resistances || [])],
    waveScale: overrides.waveScale || { hpMult: 1, baseCritOverride: null },
    armor: overrides.armor ?? bp.armor,
    shield: overrides.shield ?? 0,
    hasStatus: (st) => statuses.has(st),
    getEffectiveArmor: () => (overrides.armor ?? bp.armor) + (statuses.has(StatusType.IRON_ARMOR) ? 2 : 0)
  };
  const resolved = resolveUnitStats(dummyObj);
  dummyObj.maxHp = overrides.maxHp ?? resolved.maxHp;
  dummyObj.hp = overrides.hp ?? dummyObj.maxHp;
  return dummyObj;
}

describe('StatResolver & Dynamic Damage Matrix', () => {
  it('applies Overdrive Exhaustion as a 15-point evasion penalty to rolled attacks', () => {
    const attacker = makeUnit('ranger');
    const defender = makeUnit('striker_shell');
    const attack = BASIC_ATTACKS.long_rifle_shot;
    const normal = calculateAttackPreview(attacker, defender, attack, { cover: CoverType.NONE });
    const baseEvasion = resolveUnitStats(defender).evasion;
    defender.getEffectiveEvasion = () => Math.max(0, baseEvasion - 15);

    const exhausted = calculateAttackPreview(attacker, defender, attack, { cover: CoverType.NONE });
    assert.equal(exhausted.hitChance, normal.hitChance + Math.min(15, baseEvasion));
  });

  it('gives melee attacks an aim bonus against prone targets', () => {
    const attacker = makeUnit('knight');
    const proneDefender = makeUnit('striker_shell', { statuses: [StatusType.PRONE] });
    const standingDefender = makeUnit('striker_shell');
    const meleeAttack = BASIC_ATTACKS.radiant_halberd;
    const meleePreview = calculateAttackPreview(attacker, proneDefender, meleeAttack, {
      cover: CoverType.NONE,
      isMelee: true
    });
    const standingMeleePreview = calculateAttackPreview(attacker, standingDefender, meleeAttack, {
      cover: CoverType.NONE,
      isMelee: true
    });

    assert.equal(
      meleePreview.hitChance,
      Math.min(COMBAT_CONSTANTS.MAX_HIT_CHANCE, standingMeleePreview.hitChance + COMBAT_CONSTANTS.PRONE_MELEE_AIM_BONUS)
    );
    assert.ok(meleePreview.aimBreakdown.some((entry) => entry.label === 'Prone Target'));
  });

  it('computes exact Section 2 Rank 1 attribute scaling formulas for STR/DEX/INT/FAI', () => {
    const base = resolveUnitStats(
      { baseHp: 20, baseAim: 75, baseEvasion: 5, baseCritChance: 10, moveRange: 4, attributes: { str: 0, dex: 0, int: 0, fai: 0 } }
    );
    assert.equal(base.maxHp, 20);
    assert.equal(base.baseAim, 75);
    assert.equal(base.evasion, 5);
    assert.equal(base.critChance, 10);
    assert.equal(base.critMultFinesse, 1.5);
    assert.equal(base.elemMult, 1.0);
    assert.equal(base.hazardResistPct, 0);
    assert.equal(base.supportMult, 1.0);
    assert.equal(base.antiWardMult, 1.0);
    assert.equal(base.flatPhysBonus, 0);

    const invested = resolveUnitStats(
      { baseHp: 20, baseAim: 75, baseEvasion: 5, baseCritChance: 10, moveRange: 4, attributes: { str: 5, dex: 4, int: 20, fai: 6 } }
    );
    assert.equal(invested.maxHp, 30);             // 20 + 2*5
    assert.equal(invested.flatPhysBonus, 2);      // floor(0.5*5)
    assert.equal(invested.poiseMult, 1.2);        // 1 + 0.04*5
    assert.equal(invested.baseAim, 87);           // 75 + 3*4
    assert.equal(invested.evasion, 17);           // 5 + 3*4
    assert.equal(invested.critChance, 18);        // 10 + 2*4
    assert.equal(invested.critMultFinesse, 1.7);  // 1.50 + 0.05*4
    assert.equal(invested.elemMult, 2.0);         // 1 + 0.05*20
    assert.equal(invested.hazardResistPct, 50);   // min(50, 3*20)
    assert.equal(invested.supportMult, 1.3);      // 1 + 0.05*6
    assert.equal(invested.antiWardMult, 1.3);     // 1 + 0.05*6
  });

  it('computes single-stat and hybrid dual-stat ability scaling accurately', () => {
    const hybridCaster = makeUnit('knight', { attributes: { str: 4, dex: 2, int: 0, fai: 4 } });
    const stats = resolveUnitStats(hybridCaster);

    // Hybrid STR/FAI Aether Javelin: basePower 4 * (1 + 0.05*4 + 0.025*4) = 4 * 1.3 = 5.2
    const jav = resolveAbilityScaledBase(stats, BASIC_ATTACKS.aether_javelin, hybridCaster.data);
    assert.equal(jav.scaledBase, 5.2);
    assert.equal(jav.flatPhysBonus, 0);

    // Heavy Physical STR Radiant Halberd: basePower 6 * (1 + 0.05*4) + floor(0.5*4) = 7.2 + 2 = 9.2
    const halberd = resolveAbilityScaledBase(stats, BASIC_ATTACKS.radiant_halberd, hybridCaster.data);
    assert.equal(halberd.flatPhysBonus, 2);
    assert.equal(halberd.scaledBase, 9.2);
  });

  it('validates all starter Radiant basic attacks dynamically against Striker-Shell and Archon-Vessel', () => {
    const striker = makeUnit('striker_shell');
    const archon = makeUnit('archon_vessel');

    const expected = [
      ['knight', 'aether_javelin', 5, 5, 4],
      ['knight', 'radiant_halberd', 8, 9, 6],
      ['ranger', 'long_rifle_shot', 6, 5, 6],
      ['ranger', 'combat_knife', 5, 4, 4],
      ['stormcaller', 'volt_lance', 6, 5, 4],
      ['stormcaller', 'arc_staff_strike', 4, 4, 2],
      ['lithomancer', 'ferro_carbine', 5, 5, 3],
      ['lithomancer', 'iron_gauntlet', 7, 8, 6]
    ];

    for (const [unitKey, atkKey, baseRaw, dmgStriker, dmgArchon] of expected) {
      const atk = makeUnit(unitKey);
      const def = BASIC_ATTACKS[atkKey];
      const pS = calculateAttackPreview(atk, striker, def, { cover: CoverType.NONE, isFlanked: true, isMelee: def.isMelee });
      const pA = calculateAttackPreview(atk, archon, def, { cover: CoverType.NONE, isFlanked: true, isMelee: def.isMelee });
      assert.equal(pS.baseRaw, baseRaw, `${atkKey} baseRaw`);
      assert.equal(pS.minDamage, pS.maxDamage, `${atkKey} deterministic min===max`);
      assert.equal(pS.minDamage, dmgStriker, `${atkKey} vs Striker-Shell`);
      assert.equal(pA.minDamage, dmgArchon, `${atkKey} vs Archon-Vessel`);
    }
  });

  it('enforces enemy weaknesses (1.30x/1.50x ward shred), resistances (0.75x), and 1.75x vs 2.25x Stagger caps', () => {
    const ranger = makeUnit('ranger', { attributes: { dex: 6, fai: 4 } });
    const archon = makeUnit('archon_vessel'); // Weak: FAI, RADIANT, DEX
    const heavy = makeUnit('striker_shell');  // Weak: STR, FIRE, POISON; Resist: UNFLANKED_LIGHT

    // Finesse Crit 1.50 + 0.05*6 = 1.80 + 0.25 bonusCritDamagePct = 2.05; times 1.30 Weak = 2.665 -> capped at 1.75x
    const capped = calculateAttackPreview(ranger, archon, SKILLS.radiant_execution, { cover: CoverType.NONE, isFlanked: true });
    assert.equal(capped.affinity.label, 'WEAK');
    assert.equal(capped.multCap, 1.75);
    assert.equal(capped.critTotalMult, 1.75);
    assert.equal(capped.capApplied, true);

    // STAGGERED Archon raises cap to 2.25x!
    const staggeredArchon = makeUnit('archon_vessel', { statuses: [StatusType.STAGGERED] });
    const staggeredPreview = calculateAttackPreview(ranger, staggeredArchon, SKILLS.radiant_execution, { cover: CoverType.NONE, isFlanked: true });
    assert.equal(staggeredPreview.multCap, 2.25);
    assert.equal(staggeredPreview.critTotalMult, 2.25);
    assert.ok(staggeredPreview.minCritDamage > capped.minCritDamage, 'STAGGERED unlocks higher 2.25x damage ceiling');

    // Unflanked light ranged vs Heavy Shell triggers UNFLANKED_LIGHT 0.75x resistance
    const resUnflanked = resolveAffinity(BASIC_ATTACKS.long_rifle_shot, heavy, { isFlanked: false });
    assert.equal(resUnflanked.label, 'RESIST');
    assert.equal(resUnflanked.dmgMult, 0.75);

    // Flanked long rifle vs Heavy Shell is NEUTRAL
    const resFlanked = resolveAffinity(BASIC_ATTACKS.long_rifle_shot, heavy, { isFlanked: true });
    assert.equal(resFlanked.label, 'NEUTRAL');
  });

  it('resolves Shield-before-Armor waterfall, FAI AntiWardMult, and Resistant WARDED_PHYSICAL', () => {
    const neutralHeavy = makeUnit('dummy_heavy', { shield: 4, armor: 3 });
    const knight = makeUnit('knight', { attributes: { str: 4, fai: 6 } }); // flatPhys 2, antiWard 1.30x

    // Radiant Aether Javelin hits Shield with max(1.0, 1.50 Radiant) * 1.30 AntiWard = 1.95x vs Shield!
    const res = resolveAttack(knight, neutralHeavy, BASIC_ATTACKS.aether_javelin, { cover: CoverType.NONE, isFlanked: true, forcedRoll: 'HIT' });
    assert.equal(res.outcome, 'HIT');
    assert.equal(res.shieldDamage, 4);
    assert.ok(res.preview.normalSplit.wardFactor > 1.9, 'Radiant + FAI amplifies Shield shred');

    // Non-elemental physical against warded Arcane Dummy triggers WARDED_PHYSICAL 0.75x resist
    const arcaneWarded = makeUnit('dummy_arcane', { shield: 6, armor: 1 });
    const pureStrAff = resolveAffinity(BASIC_ATTACKS.radiant_halberd, arcaneWarded, { isFlanked: true });
    assert.equal(pureStrAff.label, 'RESIST');
    assert.equal(pureStrAff.dmgMult, 0.75);
  });

  it('applies cover, Target Evasion, elevation (+15%/-15%), and [5, 95] clamping', () => {
    const ranger = makeUnit('ranger');     // baseAim 87 (75 + 3*4)
    const striker = makeUnit('striker_shell'); // evasion 8 (5 + 3*1) -> base net 79%

    const pHalf = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.HALF });
    const pFull = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.FULL });
    const pHigh = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { attackerElevation: 1, defenderElevation: 0 });
    const pLow = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { attackerElevation: 0, defenderElevation: 2 });

    assert.equal(pHalf.hitChance, 59);
    assert.equal(pFull.hitChance, 39);
    assert.equal(pHigh.hitChance, 94);
    assert.equal(pLow.hitChance, 64);

    // High-DEX Agile Dummy reduces hit chance via higher Evasion
    const agile = makeUnit('dummy_agile'); // DEX 5 -> 20% Evasion
    const pAgile = calculateAttackPreview(ranger, agile, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.NONE });
    assert.equal(pAgile.evasion, 20);
    assert.equal(pAgile.hitChance, 67); // 87 - 20 = 67

    const debuffed = makeUnit('ranger', { statuses: [StatusType.SHOCKED, StatusType.SUPPRESSED] });
    const pWorst = calculateAttackPreview(debuffed, agile, BASIC_ATTACKS.long_rifle_shot, {
      cover: CoverType.FULL,
      isReactionShot: true,
      attackerElevation: 0,
      defenderElevation: 2
    });
    assert.equal(pWorst.hitChance, COMBAT_CONSTANTS.MIN_HIT_CHANCE);
  });

  it('applies Glancing Graze within 10% miss margin, Marked cover strip, and forcedRoll overrides', () => {
    const ranger = makeUnit('ranger'); // aim 87
    const neutral = makeUnit('dummy_neutral'); // eva 5 -> net 82%, graze <= 92%

    const grazeRes = resolveAttack(ranger, neutral, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.NONE }, () => 0.85);
    assert.equal(grazeRes.outcome, 'GRAZE');
    assert.equal(grazeRes.totalDamage, 3); // round(6 * 0.5) = 3
    assert.equal(grazeRes.atDelay, 10);

    // Radiant Execution Graze deals 3 base DMG (unshielded 0-armor) and amplifies vs Archon Shield via Radiant+FAI
    const grazeExecUnshielded = resolveAttack(ranger, makeUnit('dummy_neutral'), SKILLS.radiant_execution, { cover: CoverType.NONE, forcedRoll: 'GRAZE' });
    assert.equal(grazeExecUnshielded.totalDamage, 3);
    assert.equal(grazeExecUnshielded.grazeStripShield, 1);

    const archon = makeUnit('archon_vessel', { shield: 4 });
    const grazeExec = resolveAttack(ranger, archon, SKILLS.radiant_execution, { cover: CoverType.NONE, forcedRoll: 'GRAZE' });
    assert.equal(grazeExec.outcome, 'GRAZE');
    assert.equal(grazeExec.shieldDamage, 4);
    assert.equal(grazeExec.hpDamage, 1);
    assert.equal(grazeExec.grazeStripShield, 1);

    // forcedRoll CRIT / MISS work deterministically regardless of hitChance
    const forcedCrit = resolveAttack(ranger, neutral, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.FULL, forcedRoll: 'CRIT' });
    assert.equal(forcedCrit.outcome, 'CRIT');
    assert.equal(forcedCrit.isCrit, true);

    const forcedMiss = resolveAttack(ranger, neutral, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.NONE, forcedRoll: 'MISS' });
    assert.equal(forcedMiss.outcome, 'MISS');
    assert.equal(forcedMiss.totalDamage, 0);

    // Marked strips 10% Cover Defense and grants +15% Aim
    const marked = makeUnit('striker_shell', { statuses: [StatusType.MARKED] });
    const pMarked = calculateAttackPreview(ranger, marked, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.FULL });
    // 87 base - 8 eva - (40 - 10) cover + 15 marked = 64
    assert.equal(pMarked.hitChance, 64);
  });

  it('enforces Wave 1-3 enemy scaling multipliers cleanly', () => {
    assert.deepEqual(getWaveScaling(1), { hpMult: 1.0, dmgMult: 0.85, baseCrit: 5, singleStatusCap: true });
    assert.deepEqual(getWaveScaling(2), { hpMult: 1.15, dmgMult: 1.0, baseCrit: 8, singleStatusCap: false });
    assert.deepEqual(getWaveScaling(3), { hpMult: 1.3, dmgMult: 1.15, baseCrit: 12, singleStatusCap: false });
  });
});
