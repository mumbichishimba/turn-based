import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UNIT_BLUEPRINTS } from '../src/data/units.js';
import { BASIC_ATTACKS } from '../src/data/basicAttacks.js';
import { SKILLS } from '../src/data/skills.js';
import { StatusType } from '../src/data/statuses.js';
import { CoverType } from '../src/battle/gridManager.js';
import { calculateAttackPreview, resolveAttack, COMBAT_CONSTANTS } from '../src/battle/damageCalculator.js';

function makeUnit(key, overrides = {}) {
  const bp = UNIT_BLUEPRINTS[key];
  const statuses = new Set(overrides.statuses || []);
  return {
    data: bp,
    hp: overrides.hp ?? bp.maxHp,
    maxHp: bp.maxHp,
    armor: overrides.armor ?? bp.armor,
    shield: overrides.shield ?? 0,
    hasStatus: (st) => statuses.has(st),
    getEffectiveArmor: () => (overrides.armor ?? bp.armor) + (statuses.has(StatusType.IRON_ARMOR) ? 2 : 0)
  };
}

describe('Damage Matrix & Combat Math', () => {
  it('validates all Radiant basic attacks vs 0-armor and 2-armor targets', () => {
    const expected = [
      ['knight', 'aether_javelin', 3, 2, 4, 1, 2],
      ['knight', 'radiant_halberd', 5, 4, 6, 2, 4],
      ['ranger', 'long_rifle_shot', 4, 3, 5, 1, 3],
      ['ranger', 'combat_knife', 3, 2, 4, 1, 2],
      ['stormcaller', 'volt_lance', 4, 3, 5, 1, 3],
      ['stormcaller', 'arc_staff_strike', 2, 2, 2, 1, 1],
      ['lithomancer', 'ferro_carbine', 3, 2, 4, 1, 2],
      ['lithomancer', 'iron_gauntlet', 4, 3, 5, 2, 4]
    ];

    const striker = makeUnit('striker_shell');
    const archon = makeUnit('archon_vessel');

    for (const [unitKey, atkKey, raw, min0, max0, min2, max2] of expected) {
      const atk = makeUnit(unitKey);
      const def = BASIC_ATTACKS[atkKey];
      const p0 = calculateAttackPreview(atk, striker, def, { cover: CoverType.NONE, isFlanked: true, isMelee: def.isMelee });
      const p2 = calculateAttackPreview(atk, archon, def, { cover: CoverType.NONE, isFlanked: true, isMelee: def.isMelee });
      assert.equal(p0.baseRaw, raw, `${atkKey} baseRaw`);
      assert.equal(p0.minDamage, min0, `${atkKey} min vs 0 armor`);
      assert.equal(p0.maxDamage, max0, `${atkKey} max vs 0 armor`);
      assert.equal(p2.minDamage, min2, `${atkKey} min vs 2 armor`);
      assert.equal(p2.maxDamage, max2, `${atkKey} max vs 2 armor`);
    }
  });

  it('ensures Radiant Execution outperforms Long-Rifle Shot and respects 1.65x multiplier ceiling', () => {
    const ranger = makeUnit('ranger');
    const striker = makeUnit('striker_shell');
    const archon = makeUnit('archon_vessel');

    const rifle = calculateAttackPreview(ranger, archon, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.NONE, isFlanked: true });
    const exec = calculateAttackPreview(ranger, archon, SKILLS.radiant_execution, { cover: CoverType.NONE, isFlanked: true });

    assert.equal(exec.baseRaw, 9); // 6 base + 3 vs Exposed
    assert.equal(exec.critMultiplier, 1.65);
    assert.ok(exec.maxDamage > rifle.maxDamage, 'Radiant Execution maxDamage must exceed Long-Rifle Shot');
    assert.ok(exec.maxCritDamage > rifle.maxCritDamage, 'Radiant Execution crit must exceed Long-Rifle Shot crit');

    const execVsHalf = calculateAttackPreview(ranger, striker, SKILLS.radiant_execution, { cover: CoverType.HALF });
    assert.equal(execVsHalf.hitChance, ranger.data.aim, 'Radiant Execution ignores Half Cover');
  });

  it('ensures Shield Bash deals 4 base DMG and shreds 1 Armor', () => {
    const knight = makeUnit('knight');
    const archon = makeUnit('archon_vessel');
    const halberd = calculateAttackPreview(knight, archon, BASIC_ATTACKS.radiant_halberd, { isMelee: true });
    const bash = calculateAttackPreview(knight, archon, SKILLS.shield_bash, { isMelee: true });

    assert.equal(bash.baseRaw, 4);
    assert.equal(bash.armorShred, 1);
    assert.ok(bash.minDamage >= halberd.minDamage - 1, 'Shield Bash minDamage comparable to Radiant Halberd');
    assert.equal(bash.maxDamage, 4, 'Shield Bash shreds 1 Armor vs Archon (2->1 armor)');
  });

  it('applies enemy baseCritChance accurately (15% Striker-Shell, 10% Fusilier & Archon)', () => {
    const ranger = makeUnit('ranger');
    const striker = makeUnit('striker_shell');
    const fusilier = makeUnit('aether_fusilier');
    const archon = makeUnit('archon_vessel');

    const pS = calculateAttackPreview(striker, ranger, { damageMult: 1.0 }, { isMelee: true, isFlanked: false });
    const pF = calculateAttackPreview(fusilier, ranger, { damageMult: 1.0 }, { isFlanked: false });
    const pA = calculateAttackPreview(archon, ranger, { damageMult: 1.0 }, { isFlanked: false });

    assert.equal(pS.critChance, 15);
    assert.equal(pF.critChance, 10);
    assert.equal(pA.critChance, 10);
  });

  it('applies cover, elevation (+15%/-15%), and status aim modifiers with [5, 95] clamping', () => {
    const ranger = makeUnit('ranger'); // aim 80
    const striker = makeUnit('striker_shell');

    const pHalf = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.HALF });
    const pFull = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.FULL });
    const pHigh1 = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { attackerElevation: 1, defenderElevation: 0 });
    const pHigh2 = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { attackerElevation: 2, defenderElevation: 0 });
    const pLow = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { attackerElevation: 0, defenderElevation: 2 });

    assert.equal(pHalf.hitChance, 60);
    assert.equal(pFull.hitChance, 40);
    assert.equal(pHigh1.hitChance, 95);
    assert.equal(pHigh2.hitChance, 95);
    assert.equal(pLow.hitChance, 65);

    const debuffed = makeUnit('ranger', { statuses: [StatusType.SHOCKED, StatusType.SUPPRESSED] });
    const pWorst = calculateAttackPreview(debuffed, striker, BASIC_ATTACKS.long_rifle_shot, {
      cover: CoverType.FULL,
      isReactionShot: true,
      attackerElevation: 0,
      defenderElevation: 2
    });
    assert.equal(pWorst.hitChance, COMBAT_CONSTANTS.MIN_HIT_CHANCE);
  });

  it('applies Shocked +2 bonus, Aegis 50% mitigation, Drop-Strike +1, and 0.7x secondary splash falloff', () => {
    const storm = makeUnit('stormcaller');
    const shockedStriker = makeUnit('striker_shell', { statuses: [StatusType.SHOCKED] });
    const aegisKnight = makeUnit('knight', { statuses: [StatusType.AEGIS_STANCE] });
    const striker = makeUnit('striker_shell');

    const pShock = calculateAttackPreview(storm, shockedStriker, BASIC_ATTACKS.volt_lance, {});
    assert.equal(pShock.shockedBonus, 2);
    assert.equal(pShock.minDamage, 5);
    assert.equal(pShock.maxDamage, 7);

    const pSplash = calculateAttackPreview(storm, striker, SKILLS.arc_bolt, { isSecondarySplash: true });
    assert.equal(pSplash.baseRaw, 2); // round(3 * 0.7) = 2

    const pDrop = calculateAttackPreview(makeUnit('knight'), striker, { ...BASIC_ATTACKS.radiant_halberd, flatBonusDamage: 1 }, { isMelee: true });
    assert.equal(pDrop.baseRaw, 6);

    const pAegis = calculateAttackPreview(makeUnit('archon_vessel'), aegisKnight, { damageMult: 1.0 }, {});
    // raw 5 -> variance [4..6] -> -1 armor [3..5] -> ceil(50%) = [2..3]
    assert.equal(pAegis.minDamage, 2);
    assert.equal(pAegis.maxDamage, 3);
  });

  it('absorbs Shield before HP in resolveAttack and handles guaranteed miss vs guaranteed crit', () => {
    const knight = makeUnit('knight');
    const shielded = makeUnit('striker_shell', { shield: 2 });

    // Force miss (hitRoll = 99 >= 85 + 10 graze margin)
    const missRes = resolveAttack(knight, shielded, BASIC_ATTACKS.radiant_halberd, { isMelee: true }, () => 0.99);
    assert.equal(missRes.outcome, 'MISS');
    assert.equal(missRes.totalDamage, 0);

    // Force hit + AT crit (hitRoll = 0, critChance = 100)
    const critRes = resolveAttack(knight, shielded, BASIC_ATTACKS.radiant_halberd, { isMelee: true, hasAtCritBonus: true }, () => 0.0);
    assert.equal(critRes.outcome, 'CRIT');
    assert.equal(critRes.shieldDamage, 2);
    assert.equal(critRes.hpDamage, critRes.totalDamage - 2);
  });

  it('applies Glancing Graze within 10% miss margin, +50% Shield Counter, and Marked cover strip', () => {
    const ranger = makeUnit('ranger'); // aim 80
    const shielded = makeUnit('archon_vessel', { shield: 4 });

    // Hit chance 80 -> roll 85 (within 80..90 Graze window)
    const grazeBasic = resolveAttack(ranger, makeUnit('striker_shell'), BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.NONE }, () => 0.85);
    assert.equal(grazeBasic.outcome, 'GRAZE');
    assert.equal(grazeBasic.totalDamage, 2); // 50% of 4 DMG
    assert.equal(grazeBasic.atDelay, 10);

    // Radiant Execution Graze deals 3 DMG & strips 1 Shield
    const grazeExec = resolveAttack(ranger, shielded, SKILLS.radiant_execution, { cover: CoverType.NONE }, () => 0.85);
    assert.equal(grazeExec.outcome, 'GRAZE');
    assert.equal(grazeExec.totalDamage, 3);
    assert.equal(grazeExec.grazeStripShield, 1);

    // Lightning Volt Lance deals +50% bonus damage vs Shields
    const storm = makeUnit('stormcaller');
    const vsShield = resolveAttack(storm, shielded, BASIC_ATTACKS.volt_lance, { cover: CoverType.NONE }, () => 0.5);
    assert.equal(vsShield.outcome, 'HIT');
    assert.ok(vsShield.shieldDamage >= 3, 'Lightning deals +50% bonus vs Shields');

    // Marked strips 10% Cover Defense and grants +15% Aim
    const marked = makeUnit('striker_shell', { statuses: [StatusType.MARKED] });
    const pMarked = calculateAttackPreview(ranger, marked, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.FULL });
    // 80 base - (40 - 10) cover + 15 marked = 65
    assert.equal(pMarked.hitChance, 65);
  });

  it('applies medium and long projectile distance accuracy/damage curves and ignores melee', () => {
    const striker = makeUnit('striker_shell');
    const knight = makeUnit('knight');

    // Medium profile (Aether Javelin: base aim 85, raw 3, range 8)
    const medClose = calculateAttackPreview(knight, striker, BASIC_ATTACKS.aether_javelin, { distance: 2 });
    const medMid = calculateAttackPreview(knight, striker, BASIC_ATTACKS.aether_javelin, { distance: 5 });
    const medExtreme = calculateAttackPreview(knight, striker, BASIC_ATTACKS.aether_javelin, { distance: 10 });
    assert.equal(medClose.hitChance, 90);
    assert.equal(medMid.hitChance, 85);
    assert.equal(medExtreme.hitChance, 75);
    assert.equal(medExtreme.baseRaw, 2);

    // Long profile (Long-Rifle Shot: base aim 80, raw 4, range 12)
    const ranger = makeUnit('ranger');
    const longPointBlank = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { distance: 2 });
    const longMed = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { distance: 6 });
    const longOptimal = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { distance: 10 });
    assert.equal(longPointBlank.hitChance, 45); // -35% Point-Blank
    assert.equal(longMed.hitChance, 85);        // +5% Medium-Long
    assert.equal(longOptimal.hitChance, 95);    // +15% Optimal (clamped at 95)

    // Melee ignores distance completely
    const melee = calculateAttackPreview(knight, striker, BASIC_ATTACKS.radiant_halberd, { isMelee: true, distance: 1 });
    assert.equal(melee.hitChance, 85);
    assert.equal(melee.distanceAimMod, 0);
    assert.equal(melee.distanceDamageMod, 0);
  });
});
