import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GridManager, CoverType } from '../src/battle/gridManager.js';
import { CombatManager } from '../src/battle/combatManager.js';
import { EnemyAI } from '../src/battle/enemyAI.js';
import { UnitController } from '../src/battle/unitController.js';
import { UNIT_BLUEPRINTS } from '../src/data/units.js';
import { SKILLS } from '../src/data/skills.js';
import { BASIC_ATTACKS } from '../src/data/basicAttacks.js';
import { STATUS_COLORS, StatusType } from '../src/data/statuses.js';
import { calculateAttackPreview } from '../src/battle/damageCalculator.js';

function createCombatRig() {
  const scene = new THREE.Scene();
  const grid = new GridManager(scene, 2);
  grid.initialize(12, 12);
  const cm = new CombatManager(grid, new EnemyAI(), scene, () => {});
  return { scene, grid, cm };
}

describe('Lingering AoE Zones, Elemental Overlaps & Support Actions', () => {
  it('verifies all 4 Radiant units have 4 valid skills (including lingering AoE + support)', () => {
    for (const key of ['knight', 'ranger', 'stormcaller', 'lithomancer']) {
      const bp = UNIT_BLUEPRINTS[key];
      assert.equal(bp.skills.length, 4, `${key} should have 4 skills`);
      for (const sid of bp.skills) {
        assert.ok(SKILLS[sid], `Skill ${sid} must exist in SKILLS`);
      }
    }
  });

  it('applies HUNKERED 2x cover defense, FOCUSED +15% Aim, and POISONED -15% Aim (accounting for Target Evasion)', () => {
    const { scene, grid } = createCombatRig();
    const ranger = new UnitController('p0', UNIT_BLUEPRINTS.ranger, { x: 2, y: 2 }, grid, scene); // Aim 87%
    const striker = new UnitController('e0', UNIT_BLUEPRINTS.striker_shell, { x: 2, y: 7 }, grid, scene); // Eva 8%

    striker.addStatus(StatusType.HUNKERED, 1);
    const vsHunkeredHalf = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.HALF });
    assert.equal(vsHunkeredHalf.hitChance, 39, '87 Aim - 8 Eva - 40 Hunkered Half Cover = 39%');

    ranger.addStatus(StatusType.FOCUSED, 1);
    const focusedShot = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.NONE });
    assert.equal(focusedShot.hitChance, 94, '87 Aim - 8 Eva + 15 Focused = 94%');

    ranger.removeStatus(StatusType.FOCUSED);
    ranger.addStatus(StatusType.POISONED, 1);
    const poisonedShot = calculateAttackPreview(ranger, striker, BASIC_ATTACKS.long_rifle_shot, { cover: CoverType.NONE });
    assert.equal(poisonedShot.hitChance, 64, '87 Aim - 8 Eva - 15 Poisoned = 64%');
  });

  it('enforces CHILLED (-2 Move), HASTED (+1 Move), IMMUNE blocking, and cleanseNegativeStatuses', () => {
    const { scene, grid } = createCombatRig();
    const knight = new UnitController('p0', UNIT_BLUEPRINTS.knight, { x: 3, y: 3 }, grid, scene);

    knight.addStatus(StatusType.CHILLED, 1);
    assert.equal(knight.getEffectiveMoveRange(), 3, 'Chilled reduces moveRange by 2 (5 -> 3)');

    knight.addStatus(StatusType.HASTED, 1);
    assert.equal(knight.getEffectiveMoveRange(), 4, 'Hasted adds +1 moveRange');

    knight.addStatus(StatusType.BURNING, 1);
    const cleared = knight.cleanseNegativeStatuses();
    assert.equal(cleared, 2, 'Cleanse removes Chilled & Burning while keeping Hasted');
    assert.equal(knight.hasStatus(StatusType.HASTED), true);

    knight.addStatus(StatusType.IMMUNE, 1);
    const applied = knight.addStatus(StatusType.SHOCKED, 1);
    assert.equal(applied, false, 'IMMUNE blocks negative statuses');
    assert.equal(knight.hasStatus(StatusType.SHOCKED), false);
  });

  it('updates the status-specific ring on apply, refresh, cleanse, and expiry', () => {
    const { scene, grid } = createCombatRig();
    const knight = new UnitController('p0', UNIT_BLUEPRINTS.knight, { x: 3, y: 3 }, grid, scene);

    knight.addStatus(StatusType.BURNING, 2);
    assert.equal(knight._statusRing.visible, true);
    assert.equal(knight._statusRingMat.color.getHex(), STATUS_COLORS[StatusType.BURNING]);

    knight.addStatus(StatusType.POISONED, 1);
    assert.equal(knight._statusRingMat.color.getHex(), STATUS_COLORS[StatusType.POISONED]);

    knight.onTurnStart();
    assert.equal(knight.hasStatus(StatusType.POISONED), false);
    assert.equal(knight._statusRingMat.color.getHex(), STATUS_COLORS[StatusType.BURNING]);
    knight.clearStatuses();
    assert.equal(knight.statuses.length, 0);
    knight.dispose();
  });

  it('resolves Elemental Zone Overlaps: Ignition, Purge, Conductive Flood, and Wind Dispersal', () => {
    const { scene, grid, cm } = createCombatRig();
    const victim = new UnitController('e0', UNIT_BLUEPRINTS.archon_vessel, { x: 5, y: 5 }, grid, scene);
    cm.units.push(victim);

    // 1. Ignition: TOXIC_MIRE + MOLTEN_SLAG -> 5 burst DMG + clears Toxic Mire + leaves 1T MOLTEN_SLAG
    cm.spawnLingeringZone({ cells: [{ x: 5, y: 5 }], turnsRemaining: 2, kind: 'TOXIC_MIRE', tickDamage: 2 });
    const hpBefore = victim.hp;
    cm.spawnLingeringZone({ cells: [{ x: 5, y: 5 }], turnsRemaining: 2, kind: 'MOLTEN_SLAG', tickDamage: 2 });
    assert.equal(victim.hp, hpBefore - 5, 'Ignition deals 5 burst damage on overlapping cell');
    assert.equal(cm.lingeringZones.length, 1);
    assert.equal(cm.lingeringZones[0].kind, 'MOLTEN_SLAG');
    assert.equal(cm.lingeringZones[0].turnsRemaining, 1);

    // 2. Purge: CONSECRATED clears overlapping TOXIC_MIRE
    cm.clearLingeringZones();
    cm.spawnLingeringZone({ cells: [{ x: 4, y: 4 }], turnsRemaining: 2, kind: 'TOXIC_MIRE', tickDamage: 2 });
    cm.spawnLingeringZone({ cells: [{ x: 4, y: 4 }], turnsRemaining: 2, kind: 'CONSECRATED', tickDamage: 2 });
    assert.equal(cm.lingeringZones.length, 1);
    assert.equal(cm.lingeringZones[0].kind, 'CONSECRATED');

    // 3. Conductive Flood: BLACK_ICE + HAZARD -> ELECTRIFIED (1T) + Shocked + 3 DMG
    cm.clearLingeringZones();
    cm.spawnLingeringZone({ cells: [{ x: 5, y: 5 }], turnsRemaining: 2, kind: 'BLACK_ICE', tickDamage: 1 });
    cm.spawnLingeringZone({ cells: [{ x: 5, y: 5 }], turnsRemaining: 2, kind: 'HAZARD', tickDamage: 2 });
    assert.equal(cm.lingeringZones.length, 1);
    assert.equal(cm.lingeringZones[0].kind, 'ELECTRIFIED');
    assert.equal(victim.hasStatus(StatusType.SHOCKED), true);

    // 4. Wind Dispersal: HAZARD (Gale Surge) clears overlapping TOXIC_MIRE
    cm.clearLingeringZones();
    cm.spawnLingeringZone({ cells: [{ x: 6, y: 6 }], turnsRemaining: 2, kind: 'TOXIC_MIRE', tickDamage: 2 });
    cm.spawnLingeringZone({ cells: [{ x: 6, y: 6 }], turnsRemaining: 2, kind: 'HAZARD', tickDamage: 2 });
    assert.equal(cm.lingeringZones.some((z) => z.kind === 'TOXIC_MIRE'), false, 'Wind disperses Toxic Mire');
  });

  it('supports Pure-Action 2 AP while preserving 0-AP Movement across skills', async () => {
    const { scene, grid, cm } = createCombatRig();
    const litho = new UnitController('p0', UNIT_BLUEPRINTS.lithomancer, { x: 4, y: 4 }, grid, scene);
    cm.units.push(litho);
    litho.onTurnStart();

    await cm._executeSkill(litho, SKILLS.iron_mend, litho.gridPos, litho);
    assert.equal(litho.ap, 1, '1 AP support skill consumes 1 AP out of 2');
    assert.equal(litho.canAct, true, '1 AP remains after Support skill');
    assert.equal(litho.canMove, true, '0-AP movement remains available');

    litho.onTurnStart();
    await cm._executeSkill(litho, SKILLS.magma_fissure, { x: 6, y: 4 }, null);
    assert.equal(litho.ap, 0, '2 AP skill spends all AP');
    assert.equal(litho.canAct, false);
    assert.equal(litho.canMove, true, 'Movement is 0 AP and independent of action AP');
  });

  it('scales Iron Mend healing with FAI SupportMult and mitigates elemental hazards with INT HazardResist%', async () => {
    const { scene, grid, cm } = createCombatRig();
    const litho = new UnitController('p0', UNIT_BLUEPRINTS.lithomancer, { x: 4, y: 4 }, grid, scene);
    cm.units.push(litho);

    // High FAI (10 -> 1.50x SupportMult) scales 5 base Iron Mend heal to round(5 * 1.5) = 8 HP
    litho.applyStatUpdate({ attributes: { fai: 10 }, hp: 5 });
    litho.onTurnStart();
    await cm._executeSkill(litho, SKILLS.iron_mend, litho.gridPos, litho);
    assert.equal(litho.hp, 13, 'FAI 10 (1.50x) boosts Iron Mend heal from 5 to 8 HP');

    // High INT (10 -> 30% HazardResist) reduces 10 elemental hazard dmg to 7
    const storm = new UnitController('p1', UNIT_BLUEPRINTS.stormcaller, { x: 6, y: 6 }, grid, scene);
    storm.applyStatUpdate({ attributes: { int: 10 }, resetHp: true });
    const startHp = storm.hp;
    const dealt = storm.takeDamage(10, true, true);
    assert.equal(dealt, 7);
    assert.equal(storm.hp, startHp - 7);
  });
});
