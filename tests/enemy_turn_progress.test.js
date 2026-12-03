import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CombatManager, CombatState } from '../src/battle/combatManager.js';
import { Faction } from '../src/data/units.js';

function createEnemy() {
  return {
    id: 'enemy-test',
    data: { name: 'Test Enemy', faction: Faction.MAGITECH_AI },
    gridPos: { x: 2, y: 3 },
    ap: 1,
    canMove: true,
    canAct: false,
    hasZeroApAvailable: false,
    turnActionDelay: 0,
    isDead: () => false
  };
}

function createManager(unit, chooseAction) {
  const manager = new CombatManager({}, { chooseAction }, null, null);
  manager.state = CombatState.AI_THINKING;
  manager.activeUnit = unit;
  manager.units = [unit];
  manager._refreshVisibility = () => {};
  manager._checkBattleEnd = () => false;
  manager.endTurnCount = 0;
  manager.endActiveUnitTurn = () => {
    manager.endTurnCount += 1;
  };
  return manager;
}

describe('Enemy turn progress safeguards', () => {
  it('logs and ends an enemy turn when an action changes nothing', async () => {
    const unit = createEnemy();
    let actionCount = 0;
    const manager = createManager(unit, () => {
      actionCount += 1;
      return { type: 'unsupported' };
    });

    await manager._runEnemyTurn(unit);

    assert.equal(actionCount, 1);
    assert.equal(unit.ap, 0);
    assert.equal(manager.endTurnCount, 1);
    assert.match(manager.logs[0].text, /made no progress; ending its turn/);
  });

  it('allows an AP-free support action that advances the action delay to continue', async () => {
    const unit = createEnemy();
    unit.hasZeroApAvailable = true;
    const actions = [{ type: 'free_support' }, { type: 'wait' }];
    const manager = createManager(unit, () => actions.shift());
    manager.executeAction = async (activeUnit, action) => {
      if (action.type === 'free_support') {
        activeUnit.hasZeroApAvailable = false;
        activeUnit.turnActionDelay += 25;
      } else {
        activeUnit.ap = 0;
        activeUnit.canMove = false;
        activeUnit.canAct = false;
        manager.endActiveUnitTurn();
      }
    };

    const startedAt = performance.now();
    await manager._runEnemyTurn(unit);

    assert.equal(unit.turnActionDelay, 25);
    assert.equal(unit.ap, 0);
    assert.equal(manager.endTurnCount, 1);
    assert.equal(manager.logs.some((entry) => entry.text.includes('made no progress')), false);
    assert.ok(performance.now() - startedAt >= 500, 'enemy follow-up actions should have a noticeable pause');
  });

  it('pauses before advancing the timeline after an enemy finishes its turn', async () => {
    const unit = createEnemy();
    const manager = createManager(unit, () => ({ type: 'wait' }));

    const startedAt = performance.now();
    await manager._runEnemyTurn(unit);

    assert.equal(manager.endTurnCount, 1);
    assert.ok(performance.now() - startedAt >= 650, 'enemy turn end should not advance immediately');
  });
});
