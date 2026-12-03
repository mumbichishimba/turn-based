import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GridManager } from '../src/battle/gridManager.js';
import { EnemyAI } from '../src/battle/enemyAI.js';
import { UNIT_BLUEPRINTS } from '../src/data/units.js';
import { TACTICAL_RELICS, getRelicById } from '../src/data/relics.js';
import { createSeededRng } from '../src/utils/rng.js';

function makeAIUnit(id, key, pos, extra = {}) {
  const bp = UNIT_BLUEPRINTS[key];
  return {
    id,
    data: bp,
    hp: extra.hp ?? bp.maxHp,
    maxHp: bp.maxHp,
    armor: bp.armor,
    shield: extra.shield ?? 0,
    ap: extra.ap ?? 2,
    gridPos: { ...pos },
    isOverwatching: Boolean(extra.isOverwatching),
    isDead: () => (extra.hp ?? bp.maxHp) <= 0,
    hasStatus: () => false,
    canUseSkill: (sid) => bp.skills.includes(sid),
    getEffectiveArmor: () => bp.armor,
    getEffectiveMoveRange: () => bp.moveRange
  };
}

describe('EnemyAI Vertical/Hazard Awareness, Relics & Seeded RNG', () => {
  it('routes Archon-Vessel out of an active Telegraphed Rift before attacking', () => {
    const grid = new GridManager(new THREE.Scene(), 2);
    grid.initialize(12, 12);
    const ai = new EnemyAI();

    const archon = makeAIUnit('e0', 'archon_vessel', { x: 5, y: 5 });
    const ranger = makeAIUnit('p0', 'ranger', { x: 5, y: 9 });
    grid.setOccupant(5, 5, archon);
    grid.setOccupant(5, 9, ranger);
    grid.activeRifts.set('r1', { cells: [{ x: 5, y: 5 }] });

    const act = ai.chooseAction(archon, [archon, ranger], grid);
    assert.equal(act.type, 'move', 'Archon must step out of active Rift');
    const dest = act.path[act.path.length - 1];
    assert.equal(grid.isInRift(dest.x, dest.y), false, 'Archon destination must be outside Rift');
  });

  it('uses elevation-scaled range for Fusilier attacking downhill from a y=3 tower', () => {
    const grid = new GridManager(new THREE.Scene(), 2);
    grid.initialize(14, 14);
    const ai = new EnemyAI();

    grid.cells[2][2].elevation = 3;
    grid.cells[2][11].elevation = 0; // Manhattan distance = 9 (base attackRange = 7, +2 high ground = 9)
    const fusilier = makeAIUnit('e0', 'aether_fusilier', { x: 2, y: 2 }, { ap: 1 });
    const ranger = makeAIUnit('p0', 'ranger', { x: 2, y: 11 });
    grid.setOccupant(2, 2, fusilier);
    grid.setOccupant(2, 11, ranger);

    const effRange = ai._getEffectiveRange(fusilier, ranger.gridPos, grid);
    assert.equal(effRange, 9);
    const act = ai.chooseAction(fusilier, [fusilier, ranger], grid);
    assert.ok(act.type === 'basic_attack' || act.type === 'skill', 'Fusilier engages downhill target at range 9');
  });

  it('defines all 4 Tactical Relics and produces deterministic seeded RNG sequences', () => {
    assert.equal(TACTICAL_RELICS.length, 4);
    for (const id of ['grapple_boots', 'shatter_rounds', 'aether_capacitor', 'vanguard_plating']) {
      const relic = getRelicById(id);
      assert.ok(relic && relic.name && relic.desc, `Relic ${id} must exist`);
    }

    const r1 = createSeededRng('aether_42');
    const r2 = createSeededRng('aether_42');
    for (let i = 0; i < 10; i++) {
      assert.equal(r1(), r2(), `RNG step ${i} must be deterministic`);
    }
  });
});
