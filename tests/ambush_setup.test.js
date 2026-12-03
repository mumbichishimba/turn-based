import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FreeRoamController } from '../src/roam/freeRoamController.js';
import { PatrolManager } from '../src/roam/patrolManager.js';

function makeUnit(id, x, y = 0) {
  return {
    id,
    data: { name: id, faction: 'RADIANT' },
    mesh: { position: new THREE.Vector3(x + 0.5, 0.9, y + 0.5), rotation: { y: 0 } },
    surfaceId: 'surface_0',
    isDead: () => false,
    getEffectiveMoveRange: () => 1,
    setActiveHighlight() {},
    async tweenToCell(cell) {
      this.mesh.position.set(cell.x + 0.5, 0.9, cell.y + 0.5);
    }
  };
}

function makePathGrid() {
  return {
    worldToGrid(position) {
      return { x: Math.floor(position.x), y: Math.floor(position.z) };
    },
    gridToWorld(x, y) {
      return new THREE.Vector3(x + 0.5, 0.9, y + 0.5);
    },
    getReachableCells(origin, range) {
      const cells = [];
      for (let x = origin.x - range; x <= origin.x + range; x++) {
        for (let y = origin.y - range; y <= origin.y + range; y++) {
          if (Math.abs(x - origin.x) + Math.abs(y - origin.y) <= range && (x !== origin.x || y !== origin.y)) {
            cells.push({ x, y, surfaceId: origin.surfaceId || 'surface_0' });
          }
        }
      }
      return cells;
    },
    getMovePath(start, goal, maxSteps = Infinity) {
      const path = [{ x: start.x, y: start.y, surfaceId: start.surfaceId || 'surface_0' }];
      let x = start.x;
      let y = start.y;
      while (x !== goal.x) {
        x += Math.sign(goal.x - x);
        path.push({ x, y, surfaceId: goal.surfaceId || start.surfaceId || 'surface_0' });
      }
      while (y !== goal.y) {
        y += Math.sign(goal.y - y);
        path.push({ x, y, surfaceId: goal.surfaceId || start.surfaceId || 'surface_0' });
      }
      return path.length - 1 <= maxSteps ? path : [];
    },
    getElevation: () => 0,
    hasLineOfSight: () => true
  };
}

test('ambush setup lets each living unit act once and blocks occupied destinations', async () => {
  const grid = makePathGrid();
  const units = [makeUnit('first', 0), makeUnit('second', 2)];
  const controller = new FreeRoamController(grid, units, { scene: new THREE.Scene() }, null, null);
  controller.enterFreeRoam();

  assert.equal(controller.beginAmbushSetup(), true);
  assert.equal(controller.ambushUnit, units[0]);
  assert.equal(
    controller.getAmbushMoveOptions().some((cell) => cell.x === 2 && cell.y === 0),
    false
  );

  assert.equal(await controller.moveAmbushUnit({ x: 1, y: 0 }), true);
  assert.equal(controller.ambushUnit, units[1]);
  assert.equal(controller.isAmbushRoundComplete(), false);
  assert.equal(controller.holdAmbushUnit(), units[1]);
  assert.equal(controller.isAmbushRoundComplete(), true);
  assert.equal(controller.beginNextAmbushRound(), true);
  assert.equal(controller.ambushSetup.round, 2);
  assert.equal(controller.isAmbushRoundComplete(), false);
});

test('ambush strikes use the selected unit and immediately trigger combat', () => {
  const grid = makePathGrid();
  grid.tileSize = 1;
  const units = [makeUnit('first', 0), makeUnit('second', 2)];
  const encounters = [];
  const controller = new FreeRoamController(
    grid,
    units,
    { scene: new THREE.Scene(), shake() {} },
    null,
    (encounter) => encounters.push(encounter)
  );
  const enemy = makeUnit('enemy', 3);
  const pod = {
    units: [enemy],
    defeated: false,
    inCombat: false,
    state: 'PATROL',
    isPointInFront: () => false
  };
  controller.enterFreeRoam();
  assert.equal(controller.beginAmbushSetup(), true);
  assert.equal(controller.selectAmbushUnit(1), true);

  assert.equal(controller.attemptAmbushStrike([pod]), true);

  assert.equal(encounters.length, 1);
  assert.equal(encounters[0].opening, 'PREEMPTIVE');
  assert.equal(encounters[0].struckEnemy, enemy);
  assert.equal(encounters[0].striker, units[1]);
  assert.equal(controller.ambushSetup, null);
});

test('ambush strike outside field-strike range does not end setup', () => {
  const grid = makePathGrid();
  grid.tileSize = 1;
  const unit = makeUnit('player', 0);
  const encounters = [];
  const controller = new FreeRoamController(
    grid,
    [unit],
    { scene: new THREE.Scene() },
    null,
    (encounter) => encounters.push(encounter)
  );
  const enemy = makeUnit('enemy', 8);
  const pod = {
    units: [enemy],
    defeated: false,
    inCombat: false,
    state: 'PATROL',
    isPointInFront: () => false
  };
  controller.enterFreeRoam();
  assert.equal(controller.beginAmbushSetup(), true);

  assert.equal(controller.attemptAmbushStrike([pod], enemy), false);

  assert.equal(controller.ambushSetup !== null, true);
  assert.equal(encounters.length, 0);
});

test('patrol setup advances each enemy once before interrupting on detection', async () => {
  const grid = makePathGrid();
  const lead = makeUnit('lead', 1, 1);
  const follower = makeUnit('follower', 1, 2);
  const player = makeUnit('player', 5, 1);
  const pod = {
    units: [lead, follower],
    defeated: false,
    inCombat: false,
    state: 'PATROL',
    waypoints: [{ x: 1, y: 1 }, { x: 5, y: 1 }],
    wpIndex: 1,
    unitFacing: new Map([
      [lead, new THREE.Vector3(1, 0, 0)],
      [follower, new THREE.Vector3(1, 0, 0)]
    ])
  };
  const patrol = Object.create(PatrolManager.prototype);
  patrol.grid = grid;
  patrol.pods = [pod];
  patrol.setupMode = true;
  patrol._updateConeVisual = () => {};
  patrol._advanceWaypoint = () => {};

  const encounter = await patrol.advanceAmbushTurn([player]);

  assert.equal(lead.gridPos.x, 2);
  assert.equal(follower.gridPos.x, 2);
  assert.deepEqual(encounter, { pod, striker: player, opening: 'STANDARD' });
  assert.equal(pod.state, 'ALERT');
});
