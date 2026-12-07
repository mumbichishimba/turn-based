import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GridManager } from '../src/battle/gridManager.js';
import { buildTownHub } from '../src/scene/townHubBuilder.js';

describe('Walkable town hub', () => {
  it('builds a large multi-district 72x72 city with elevated terraces, bridges, and reachable station cells', () => {
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 24, 24);
    const hub = buildTownHub(grid);
    const start = hub.spawnCells[1];

    assert.equal(grid.width, 72);
    assert.equal(grid.height, 72);
    assert.equal(grid.getCell(0, 0).isVoid, true);
    assert.equal(grid.fogEnabled, false);
    assert.ok(hub.districts.length >= 7, 'Town hub exposes 7+ named districts');
    assert.ok(hub.stations.length >= 8, 'Town hub includes 8+ interactive stations');

    // Verify multi-tier elevation, warm staircases, and Aether Canal bridges
    let elevatedCount = 0;
    let stairCount = 0;
    let canalVoidCount = 0;
    for (let x = 0; x < grid.width; x++) {
      for (let y = 0; y < grid.height; y++) {
        const cell = grid.getCell(x, y);
        if (!cell.isVoid && cell.elevation >= 1) elevatedCount++;
        if (cell.isStair) stairCount++;
        if (y >= 46 && y <= 49 && x >= 4 && x <= 67 && cell.isVoid) canalVoidCount++;
      }
    }
    assert.ok(elevatedCount > 200, 'Town hub contains elevated Upper Citadel, Rampart, and Observatory terraces');
    assert.ok(stairCount >= 8, 'Town hub contains staircase connections between tiers');
    assert.ok(canalVoidCount > 150, 'Town hub contains Aether Canal water void tiles');
    assert.equal(grid.isSolid(35, 47), false, 'Central Grand Bridge across canal is walkable');

    for (const spawn of hub.spawnCells) {
      assert.equal(grid.isSolid(spawn.x, spawn.y), false);
    }
    for (const id of ['guild', 'contracts', 'workshop', 'training', 'infirmary', 'market', 'observatory', 'gate']) {
      assert.ok(hub.stations.some((s) => s.id === id), `Station ${id} exists`);
    }
    for (const station of hub.stations) {
      assert.equal(grid.isSolid(station.cell.x, station.cell.y), false, `${station.id} is walkable`);
      assert.ok(
        grid.getMovePath(start, station.cell).length > 0,
        `${station.id} is reachable from the Upper Citadel Guild Hall`
      );
    }
  });
});
