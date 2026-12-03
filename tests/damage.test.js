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
      ['lithomancer', 'ferro_carbine', 4, 3, 5, 1, 3],
      ['lithomancer', 'iron_gauntlet', 4, 3, 5, 1, 3]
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

  it('ensures Radiant Execution outperforms Long-Rifle Shot and reaches 2.0x crit vs Flanked/Shocked', () => {
    const ranger = makeUnit('ranger');
    const striker = makeUnit('striker_shell');
    const archon = makeUnit('archon_vessel');

    const rifle = calculateAttackPreview(ranger, archon, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.NONE, isFlanked: true });
    const exec = calculateAttackPreview(ranger, archon, SKILLS.radiant_execution, { cover: CoverType.NONE, isFlanked: true });

    assert.equal(exec.baseRaw, 5);
    assert.equal(exec.critMultiplier, 2.0);
    assert.ok(exec.maxDamage > rifle.maxDamage, 'Radiant Execution maxDamage must exceed Long-Rifle Shot');
    assert.ok(exec.maxCritDamage > rifle.maxCritDamage, 'Radiant Execution crit must exceed Long-Rifle Shot crit');

    const execVsHalf = calculateAttackPreview(ranger, striker, SKILLS.radiant_execution, { cover: CoverType.HALF });
    assert.equal(execVsHalf.hitChance, ranger.data.aim, 'Radiant Execution ignores Half Cover');
  });

  it('ensures Shield Bash deals at least Radiant Halberd damage and shreds 1 Armor', () => {
    const knight = makeUnit('knight');
    const archon = makeUnit('archon_vessel');
    const halberd = calculateAttackPreview(knight, archon, BASIC_ATTACKS.radiant_halberd, { isMelee: true });
    const bash = calculateAttackPreview(knight, archon, SKILLS.shield_bash, { isMelee: true });

    assert.equal(bash.baseRaw, 5);
    assert.equal(bash.armorShred, 1);
    assert.ok(bash.minDamage >= halberd.minDamage, 'Shield Bash minDamage >= Radiant Halberd');
    assert.ok(bash.maxDamage > halberd.maxDamage, 'Shield Bash armor shred beats Halberd vs armored Archon');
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

  it('applies cover, elevation (+10%/+15%/-10%), and status aim modifiers with [5, 100] clamping', () => {
    const ranger = makeUnit('ranger'); // aim 80
    const striker = makeUnit('striker_shell');

    const pHalf = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.HALF });
    const pFull = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.FULL });
    const pHigh1 = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { attackerElevation: 1, defenderElevation: 0 });
    const pHigh2 = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { attackerElevation: 2, defenderElevation: 0 });
    const pLow = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { attackerElevation: 0, defenderElevation: 2 });

    assert.equal(pHalf.hitChance, 60);
    assert.equal(pFull.hitChance, 40);
    assert.equal(pHigh1.hitChance, 90);
    assert.equal(pHigh2.hitChance, 95);
    assert.equal(pLow.hitChance, 70);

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
    assert.equal(pSplash.baseRaw, 3); // round(4 * 0.7) = 3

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

    // Force miss (hitRoll = 99 >= 85)
    const missRes = resolveAttack(knight, shielded, BASIC_ATTACKS.radiant_halberd, { isMelee: true }, () => 0.99);
    assert.equal(missRes.outcome, 'MISS');
    assert.equal(missRes.totalDamage, 0);

    // Force hit + AT crit (hitRoll = 0, critChance = 100)
    const critRes = resolveAttack(knight, shielded, BASIC_ATTACKS.radiant_halberd, { isMelee: true, hasAtCritBonus: true }, () => 0.0);
    assert.equal(critRes.outcome, 'CRIT');
    assert.equal(critRes.shieldDamage, 2);
    assert.equal(critRes.hpDamage, critRes.totalDamage - 2);
  });
});
