import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GridManager } from '../src/battle/gridManager.js';
import { buildTownHub } from '../src/scene/townHubBuilder.js';

describe('Walkable town hub', () => {
  it('builds a compact map with connected spawn and station cells', () => {
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 24, 24);
    const hub = buildTownHub(grid);
    const start = hub.spawnCells[1];

    assert.equal(grid.width, 24);
    assert.equal(grid.height, 24);
    assert.equal(grid.getCell(0, 0).isVoid, true);
    assert.equal(grid.fogEnabled, false);

    for (const spawn of hub.spawnCells) {
      assert.equal(grid.isSolid(spawn.x, spawn.y), false);
    }
    for (const station of hub.stations) {
      assert.equal(grid.isSolid(station.cell.x, station.cell.y), false, `${station.id} is walkable`);
      assert.ok(
        grid.getMovePath(start, station.cell).length > 0,
        `${station.id} is reachable from the Guild Hall`
      );
    }
  });
});
