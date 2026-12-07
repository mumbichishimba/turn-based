import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { StatusType } from '../src/data/statuses.js';
import { Faction, UNIT_BLUEPRINTS } from '../src/data/units.js';
import { UnitController } from '../src/battle/unitController.js';
import { GridManager } from '../src/battle/gridManager.js';
import { CombatManager } from '../src/battle/combatManager.js';
import { EnemyAI } from '../src/battle/enemyAI.js';
import {
  CLASS_ULTIMATES,
  applyDirectionalBlock,
  getAimAngleDeg,
  getDirectionalBlockPct,
  getDirectionalRayCells
} from '../src/battle/directionalCombat.js';

function makeGrid(width = 12, height = 12) {
  const cells = Array.from({ length: width }, () =>
    Array.from({ length: height }, () => ({ cover: 0, isVoid: false }))
  );
  return {
    width,
    height,
    getCell: (x, y) => cells[x]?.[y] ?? null
  };
}

function makeUnit({ faction = Faction.RADIANT, archetype = 'knight', status = null } = {}) {
  const unit = Object.assign(Object.create(UnitController.prototype), {
    data: { faction, archetype },
    gridPos: { x: 5, y: 5 },
    attributes: { str: 0 },
    armor: 2,
    shield: 0,
    hp: 10,
    focus: 0,
    overdrive: 0,
    overdriveExhaustionTurns: 0,
    _overdriveActionId: null,
    _overdriveActionGain: 0,
    facingAngleDeg: 0,
    statuses: status ? [{ type: status }] : [],
    loadout: null,
    cooldowns: new Map(),
    ap: 2,
    ultimateUsesThisEncounter: 0,
    rank: 1
  });
  unit.getResolvedStats = () => ({ offHand: { id: 'tower_shield' }, breakpoints: {} });
  return unit;
}

describe('360° directional combat and operative resources', () => {
  it('aims at arbitrary angles and selects cells along that exact vector', () => {
    const origin = { x: 2, y: 2 };
    const target = { x: 6, y: 4 };
    const angle = getAimAngleDeg(origin, target);
    const cells = getDirectionalRayCells(origin, angle, 6, makeGrid());

    assert.ok(angle > 26 && angle < 27);
    assert.ok(cells.some((cell) => cell.x === target.x && cell.y === target.y));
  });

  it('calculates facing-based block, removes it on stagger, and applies post-block damage', () => {
    const attacker = { gridPos: { x: 7, y: 5 } };
    const defender = makeUnit({ faction: Faction.MAGITECH_AI });
    defender.gridPos = { x: 5, y: 5 };
    defender.shield = 2;
    defender.statuses = [{ type: StatusType.BRACED }];

    assert.equal(getDirectionalBlockPct(attacker, defender), 1);
    assert.equal(applyDirectionalBlock(20, 1), 0);

    defender.statuses = [{ type: StatusType.STAGGERED }];
    assert.equal(getDirectionalBlockPct(attacker, defender), 0);
    assert.equal(applyDirectionalBlock(20, 0), 20);

    attacker.gridPos = { x: 3, y: 5 };
    defender.statuses = [];
    assert.equal(getDirectionalBlockPct(attacker, defender), 0);
  });

  it('caps Overdrive at 35 per action, honors exhaustion, and supports all six class signatures', () => {
    const unit = makeUnit();
    unit.beginOverdriveAction(1);
    assert.equal(unit.gainOverdrive(20), 20);
    assert.equal(unit.gainOverdrive(20), 15);
    assert.equal(unit.overdrive, 35);
    unit.endOverdriveAction(1);
    unit.overdriveExhaustionTurns = 1;
    assert.equal(unit.gainOverdrive(20), 0);
    unit.overdriveExhaustionTurns = 0;
    assert.equal(Object.keys(CLASS_ULTIMATES).length, 6);
  });

  it('requires full ultimate resources and respects the encounter use cap', () => {
    const unit = makeUnit();
    unit.overdrive = 100;
    unit.focus = 2;
    assert.equal(unit.canUseUltimate(1), true);
    unit.ultimateUsesThisEncounter = 1;
    assert.equal(unit.canUseUltimate(1), false);
    assert.equal(unit.canUseUltimate(2), true);
    unit.statuses = [{ type: StatusType.SILENCED }];
    assert.equal(unit.canUseUltimate(2), false);
  });

  it('resolves each class ultimate against battlefield units and consumes its resources', async () => {
    const cases = [
      ['knight', 'VERTICAL'],
      ['knight', 'HORIZONTAL'],
      ['pyromancer', ''],
      ['lithomancer', ''],
      ['illusionist', ''],
      ['ranger', ''],
      ['stormcaller', '']
    ];

    for (const [archetype, ultimateMode] of cases) {
      const scene = new THREE.Scene();
      const grid = new GridManager(scene, 2);
      grid.initialize(12, 12);
      const combat = new CombatManager(grid, new EnemyAI(), scene, () => {}, null);
      const caster = new UnitController(`p_${archetype}_${ultimateMode}`, UNIT_BLUEPRINTS[archetype], { x: 2, y: 2 }, grid, scene);
      const target = new UnitController(`e_${archetype}_${ultimateMode}`, UNIT_BLUEPRINTS.archon_vessel, { x: 4, y: 2 }, grid, scene);
      target.hp = 1000;
      combat.units = [caster, target];
      caster.overdrive = 100;
      caster.focus = 2;
      caster.ap = 2;

      await combat._executeUltimate(caster, {
        targetCell: { x: 5, y: 2, surfaceId: 'surface_0' },
        aimAngleDeg: 0,
        ultimateMode
      });

      assert.equal(caster.overdrive, 0, `${archetype} spends Overdrive`);
      assert.ok(caster.focus <= 1, `${archetype} spends Focus, with at most a posture-break refund`);
      assert.equal(caster.ultimateUsesThisEncounter, 1, `${archetype} records the use`);
      assert.equal(caster.cooldowns.get(CLASS_ULTIMATES[archetype].id), 4);
      assert.equal(caster.overdriveExhaustionTurns, 1);
      assert.ok(target.hp < 1000, `${archetype} ultimate damages its target`);
      if (archetype === 'ranger') assert.equal(target.skipNextTurn, true);

      caster.dispose();
      target.dispose();
      grid.dispose?.();
    }
  });
});
