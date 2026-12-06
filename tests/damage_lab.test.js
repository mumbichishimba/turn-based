import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GridManager, CoverType } from '../src/battle/gridManager.js';
import { CombatManager, CombatState } from '../src/battle/combatManager.js';
import { EnemyAI } from '../src/battle/enemyAI.js';
import { Faction } from '../src/data/units.js';
import { StatusType } from '../src/data/statuses.js';
import { BASIC_ATTACKS } from '../src/data/basicAttacks.js';
import { generateDamageLabRoom } from '../src/battle/damageLabRoom.js';

function bfsReachable(grid, start) {
  const queue = [{ x: start.x, y: start.y }];
  const seen = new Set([`${start.x},${start.y}`]);
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 }
  ];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const d of dirs) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      const k = `${nx},${ny}`;
      if (!seen.has(k) && grid.inBounds(nx, ny) && grid.canStep(cur.x, cur.y, nx, ny)) {
        seen.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return seen;
}

describe('Live 3D Damage Lab Proving Room & Wave Scaling', () => {
  it('generates a fully traversable 1-room proving ground with open lane, Low/High cover, High Ground, and Sunken pit', () => {
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    const floor = generateDamageLabRoom();
    grid.initialize(floor.width, floor.height);

    for (let y = 0; y < floor.height; y++) {
      for (let x = 0; x < floor.width; x++) {
        const t = floor.tiles[y][x];
        const cell = grid.cells[x][y];
        cell.cover = t.cover;
        cell.elevation = t.elevation;
        cell.roomId = t.roomId;
        if (t.isStair && t.stairDir) grid.setStair(x, y, t.stairDir, true, t.elevation ?? 0);
      }
    }

    const seen = bfsReachable(grid, floor.playerSpawn);
    assert.ok(seen.has('2,11'), 'SW elev 2 sniper perch is reachable');
    assert.ok(seen.has('2,2'), 'NW elev -1 sunken basin is reachable');
    assert.ok(seen.has('11,4'), 'East elev 1 balcony is reachable');

    for (const ds of floor.dummySpawns) {
      assert.ok(seen.has(`${ds.pos.x},${ds.pos.y}`), `Dummy spawn ${ds.label} is reachable`);
    }

    // Cover & LoS verification against test dummies from center lane
    assert.equal(grid.getCoverAgainst(floor.playerSpawn, { x: 6, y: 5 }), CoverType.NONE, 'Neutral Dummy is exposed');
    assert.equal(grid.getCoverAgainst({ x: 6, y: 5 }, { x: 3, y: 5 }), CoverType.HALF, 'Arcane Dummy gets Low Cover');
    assert.equal(grid.getCoverAgainst({ x: 9, y: 8 }, { x: 9, y: 4 }), CoverType.FULL, 'Heavy Dummy gets High Cover');
    assert.equal(grid.hasLineOfSight({ x: 9, y: 8 }, { x: 9, y: 4 }), true, 'Full-Cover Dummy retains peek LoS');
  });

  it('runs Damage Lab lifecycle: class swap, live stat tweaks, dumb skip-turn enemies, infinite AP, no Victory lock, Auto-Heal & Respawn', async () => {
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    const cm = new CombatManager(grid, new EnemyAI(), scene, () => {}, null, null, { rng: () => 0.1 });

    const { player, dummies } = cm.startDamageLab('knight');
    assert.equal(cm.damageLabMode, true);
    assert.equal(cm.state, CombatState.PLAYER_INPUT);
    assert.equal(dummies.length, 4);
    assert.equal(player.data.archetype, 'knight');

    // Dumb enemies always pass their turn cleanly without attacking
    await cm._runEnemyTurn(dummies[0]);
    assert.equal(cm.state, CombatState.PLAYER_INPUT);

    // Swapping class preserves room and updates active operative
    const ranger = cm.swapLabPlayer('ranger');
    assert.equal(ranger.data.archetype, 'ranger');
    assert.equal(cm.activeUnit, ranger);

    // Live stat tweak + forced CRIT against Neutral Dummy changes damage immediately
    const neutral = dummies[0];
    const startHp = neutral.hp;
    ranger.applyStatUpdate({ attributes: { dex: 12 }, resetHp: true });
    assert.equal(ranger.getEffectiveAim(), 111); // 75 + 3*12

    cm.damageLabConfig.forcedRoll = 'CRIT';
    await cm.executeAction(ranger, {
      type: 'basic_attack',
      attackId: 'long_rifle_shot',
      targetUnit: neutral
    });

    assert.ok(neutral.hp < startHp, 'Forced CRIT hits dummy HP');
    assert.equal(cm.lastAttackReport?.result?.outcome, 'CRIT');
    // Sandbox mode automatically refills AP & clears cooldowns
    assert.equal(ranger.ap, 2);
    assert.equal(ranger.canMove, true);
    assert.equal(ranger.canAct, true);
    assert.equal(cm.state, CombatState.PLAYER_INPUT);

    // Auto-Heal restores HP and preserves manually tweaked custom Shield
    cm.damageLabConfig.autoHealDummies = true;
    cm.updateLabDummy(neutral.id, { shield: 5 });
    await cm.executeAction(ranger, {
      type: 'basic_attack',
      attackId: 'long_rifle_shot',
      targetUnit: neutral
    });
    assert.equal(neutral.hp, neutral.maxHp, 'Auto-Heal restores dummy to full HP');
    assert.equal(neutral.shield, 5, 'Auto-Heal restores custom tweaked dummy shield');

    // Killing all dummies never triggers Victory BATTLE_END inside Damage Lab
    cm.damageLabConfig.autoHealDummies = false;
    for (const d of cm.units.filter((u) => u.isDummy)) {
      d.takeDamage(999, true);
    }
    assert.equal(cm._checkBattleEnd(), false);
    assert.notEqual(cm.state, CombatState.BATTLE_END);

    // Heal/Respawn brings all dead dummies back to life cleanly
    cm.healOrRespawnLabDummies();
    for (const d of cm.units.filter((u) => u.isDummy)) {
      assert.equal(d.isDead(), false);
      assert.equal(d.hp, d.maxHp);
      assert.equal(d.mesh.visible, true);
    }

    cm.exitDamageLab();
    assert.equal(cm.damageLabMode, false);
  });

  it('scales Magitech-AI HP & damage across Waves 1 -> 2 -> 3', () => {
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    const cm = new CombatManager(grid, new EnemyAI(), scene, () => {});

    const w1 = cm.setupRoamArena('bsp_arena', { singleArena: true }, 1);
    const archonW1 = cm.units.find((u) => u.data.archetype === 'archon_vessel');
    assert.equal(archonW1.maxHp, 26); // round((24 + 2*1) * 1.00)

    cm.setupRoamArena('bsp_arena', { singleArena: true }, 2);
    const archonW2 = cm.units.find((u) => u.data.archetype === 'archon_vessel');
    assert.equal(archonW2.maxHp, 30); // round(26 * 1.15)

    cm.setupRoamArena('bsp_arena', { singleArena: true }, 3);
    const archonW3 = cm.units.find((u) => u.data.archetype === 'archon_vessel');
    assert.equal(archonW3.maxHp, 34); // round(26 * 1.30)
    assert.ok(w1.playerUnits.length === 4);
  });
});
