import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ROOM_CATALOG, SINGLE_PLANE_POOL } from '../src/dungeon/snap/roomCatalog.js';
import { compileRoomInstance } from '../src/dungeon/snap/roomCompiler.js';
import { generateSnapDungeon } from '../src/dungeon/snap/snapDungeonBuilder.js';
import { renderSnapDungeon3D } from '../src/dungeon/snap/snapRenderer3D.js';
import { generateSnapCombatFloor } from '../src/dungeon/snap/snapFloorAdapter.js';
import { GridManager, CoverType } from '../src/battle/gridManager.js';
import { createSeededRng } from '../src/utils/rng.js';

describe('Snap Dungeon v2 Room Catalog, Builder, 3D Renderer & Tactical Adapter', () => {
  it('compiles all 115 catalog blueprints (106 rooms + 9 cliff shells) cleanly with valid portals', () => {
    assert.ok(ROOM_CATALOG.length >= 106, `Expected >= 106 catalog entries, got ${ROOM_CATALOG.length}`);
    assert.ok(SINGLE_PLANE_POOL.length >= 83, `Expected >= 83 single-plane rooms, got ${SINGLE_PLANE_POOL.length}`);

    for (const entry of ROOM_CATALOG) {
      const room = {
        id: `test_${entry.id}`,
        type: entry.id,
        gx: 10,
        gz: 10,
        baseY: 0,
        rot: 0,
        w: entry.defW,
        h: entry.defH,
        seed: `compile-${entry.id}`
      };
      const comp = compileRoomInstance(room, { faction: 'hegemony', substrate: 'auto' });
      assert.ok(comp && comp.w > 0 && comp.h > 0, `Invalid dims for ${entry.id}`);
      assert.ok(Array.isArray(comp.portals) && comp.portals.length > 0, `Missing portals for ${entry.id}`);
    }
  });

  it('generates connected, snapped dungeons across multiple seeds and room counts', () => {
    const configs = [
      { seed: 'snap-test-a', count: 5, canvasW: 72, canvasH: 72 },
      { seed: 'snap-test-b', count: 7, canvasW: 72, canvasH: 72 },
      { seed: 'snap-test-c', count: 10, canvasW: 84, canvasH: 84 },
      { seed: 'snap-test-d', count: 14, canvasW: 96, canvasH: 96 }
    ];
    for (const cfg of configs) {
      const dungeon = generateSnapDungeon({ ...cfg, mix: 'single_plane' });
      assert.ok(dungeon.rooms.length >= Math.min(4, cfg.count), `Too few rooms for ${cfg.seed}`);
      assert.equal(dungeon.audit.connected, true, `Dungeon ${cfg.seed} should be 100% connected`);
      assert.ok(dungeon.connections.length >= dungeon.rooms.length - 1, `Expected spanning connections for ${cfg.seed}`);
    }
  });

  it('renders Snap Dungeon 3D architecture and mounts cleanly into GridManager with 3-stage Fog of War', () => {
    const rng = createSeededRng('snap-adapter-01');
    const floor = generateSnapCombatFloor(rng, 7, 'cliffside_bridge', { seed: 'snap-adapter-01' });

    assert.equal(floor.generator, 'snap_v2');
    assert.ok(floor.rooms.length >= 4);
    assert.equal(floor.rooms[0].role, 'START');
    assert.ok(floor.rooms.some((r) => r.role === 'EXIT'), 'Expected an EXIT room');
    assert.ok(floor.rooms.some((r) => r.role === 'KEY_A'), 'Expected a KEY_A room');
    assert.ok(floor.pods.length >= 2, 'Expected enemy pods spawned in combat rooms');

    // Player spawn and exit cell must be walkable non-void tiles
    const spTile = floor.tiles[floor.playerSpawn.y][floor.playerSpawn.x];
    assert.equal(spTile.isVoid, false, 'playerSpawn must be non-void');
    assert.equal(spTile.cover, CoverType.NONE, 'playerSpawn must have no blocking cover');

    const exTile = floor.tiles[floor.exitCell.y][floor.exitCell.x];
    assert.equal(exTile.isVoid, false, 'exitCell must be non-void');
    assert.equal(exTile.cover, CoverType.NONE, 'exitCell must have no blocking cover');

    // Render 3D & mount into GridManager
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    grid.initialize(floor.width, floor.height);
    const snapRender = renderSnapDungeon3D(floor.snapDungeon);
    assert.ok(snapRender.group.children.length > 0, 'Expected 3D room/corridor groups');

    grid.buildSnapFloorShell(snapRender);
    assert.ok(grid.fogUnseenInstanced, '3-stage fogUnseenInstanced should be mounted');
    assert.ok(grid.fogExploredInstanced, '3-stage fogExploredInstanced should be mounted');
    assert.equal(grid.floorMesh.visible, true, 'Raycast floorMesh must stay visible=true for Three.js Raycaster');
    assert.equal(grid.floorMesh.material.opacity, 0, 'Raycast floorMesh should be visually transparent');

    snapRender.dispose();
  });

  it('runs CombatManager.setupRoamArena end-to-end with Snap Dungeon v2 without runtime errors', async () => {
    const { CombatManager } = await import('../src/battle/combatManager.js');
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    const vfx = { reset: () => {}, spawnImpact: () => {}, spawnBolt: () => {} };
    const cm = new CombatManager(grid, null, scene, () => {}, vfx);
    const res = cm.setupRoamArena('dungeon_floor', {
      dungeonGenerator: 'snap_v2',
      dungeonSize: '3x3',
      seed: 'e2e-snap-01'
    }, 1);

    assert.equal(res.playerUnits.length, 4, 'Should spawn all 4 Radiant squad units');
    assert.ok(res.pods.length >= 2, 'Should spawn enemy pods');
    assert.ok(Array.isArray(res.floor.sealCells), 'floor.sealCells should be an array');
    assert.equal(res.floor.generator, 'snap_v2');
  });
});
