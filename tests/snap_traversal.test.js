import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GridManager } from '../src/battle/gridManager.js';
import { generateSnapCombatFloor } from '../src/dungeon/snap/snapFloorAdapter.js';
import { createSeededRng } from '../src/utils/rng.js';

function loadGrid(seed, rooms) {
  const floor = generateSnapCombatFloor(createSeededRng(seed), rooms, 'mixed', { seed });
  const grid = new GridManager(new THREE.Scene(), 2);
  grid.initialize(floor.width, floor.height);
  for (let y = 0; y < floor.height; y++) {
    for (let x = 0; x < floor.width; x++) {
      const t = floor.tiles[y][x];
      const c = grid.cells[x][y];
      c.cover = t.cover;
      c.elevation = t.elevation;
      c.isVoid = !!t.isVoid;
      c.roomId = t.roomId;
      c.isBridge = !!t.isBridge;
      c.bridgeIntact = true;
      if (t.isStair && t.stairDir) grid.setStair(x, y, t.stairDir, true, t.elevation ?? 0);
    }
  }
  return { floor, grid };
}

const key = (x, y) => x + ',' + y;

function reach(grid, start) {
  const seen = new Set([key(start.x, start.y)]);
  const q = [start];
  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      if (seen.has(key(nx, ny)) || !grid.inBounds(nx, ny)) continue;
      if (grid.isSolid(nx, ny) || !grid.canStep(c.x, c.y, nx, ny)) continue;
      seen.add(key(nx, ny));
      q.push({ x: nx, y: ny });
    }
  }
  return seen;
}

test('Snap floors are fully traversable from the player spawn', () => {
  const seeds = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8'];
  for (const rooms of [5, 7, 10, 14]) {
    for (const seed of seeds) {
      const tag = 'seed=' + seed + '-' + rooms;
      const { floor, grid } = loadGrid(seed + '-' + rooms, rooms);
      const seen = reach(grid, floor.playerSpawn);
      assert.ok(seen.size > 40, tag + ': spawn region too small (' + seen.size + ')');
      assert.ok(seen.has(key(floor.exitCell.x, floor.exitCell.y)), tag + ': exit unreachable');
      for (let y = 0; y < floor.height; y++) {
        for (let x = 0; x < floor.width; x++) {
          const t = floor.tiles[y][x];
          if (!t.isVoid && t.cover === 0) assert.ok(seen.has(key(x, y)), tag + ': stranded walkable tile ' + key(x, y));
        }
      }
      for (const r of floor.rooms) {
        if (r.terminal) assert.ok(seen.has(key(r.terminal.x, r.terminal.y)), tag + ': terminal room ' + r.id + ' unreachable');
      }
      for (const p of floor.pods) {
        for (const c of [...p.spawns, ...p.waypoints]) assert.ok(seen.has(key(c.x, c.y)), tag + ': pod cell ' + key(c.x, c.y) + ' unreachable');
      }
    }
  }
});
