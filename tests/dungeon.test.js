import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  generateDungeonFloor,
  generateSingleRoomPreview,
  validateFloorConnectivity,
  ROOM_ARCHETYPES
} from '../src/battle/dungeonGenerator.js';
import { GridManager, CoverType } from '../src/battle/gridManager.js';
import { CombatManager } from '../src/battle/combatManager.js';
import { createSeededRng } from '../src/utils/rng.js';
import { DUNGEON_FLOOR_TYPES } from '../src/data/floorTypes.js';
import { buildTownHub } from '../src/scene/townHubBuilder.js';
import { NavWorld3D } from '../src/dungeon/navWorld3D.js';
import { Faction } from '../src/data/units.js';

function buildGridFromFloor(floor) {
  const grid = new GridManager(new THREE.Scene(), 2);
  grid.initialize(floor.width, floor.height);
  for (let y = 0; y < floor.height; y++) {
    for (let x = 0; x < floor.width; x++) {
      const t = floor.tiles[y][x];
      const c = grid.cells[x][y];
      c.cover = t.cover;
      c.elevation = t.elevation;
      c.isVoid = Boolean(t.isVoid);
      c.isBridge = Boolean(t.isBridge);
      c.isFragileBridge = Boolean(t.isFragileBridge);
      c.bridgeIntact = t.bridgeIntact !== false;
      c.isConduit = Boolean(t.isConduit);
      c.roomId = t.roomId;
      if (t.isStair && t.stairDir) {
        grid.setStair(x, y, t.stairDir, true, t.elevation ?? 0);
      }
    }
  }
  return grid;
}

function bfsReachable(grid, start) {
  const key = (x, y) => `${x},${y}`;
  const seen = new Set();
  if (!start || !grid.inBounds(start.x, start.y) || grid.isSolid(start.x, start.y)) return seen;
  seen.add(key(start.x, start.y));
  const q = [start];
  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      const k = key(nx, ny);
      if (seen.has(k) || !grid.inBounds(nx, ny)) continue;
      if (grid.isSolid(nx, ny) || !grid.canStep(c.x, c.y, nx, ny)) continue;
      seen.add(k);
      q.push({ x: nx, y: ny });
    }
  }
  return seen;
}

describe('Dungeon Generator, Multi-Portal Edges & Room Archetypes', () => {
  it('generates valid 72x72, 96x96, and 120x120 floors across all room size presets with full connectivity', () => {
    const configs = [
      ['3x3', 7, 72, 'mixed'],
      ['3x3', 7, 72, 'small'],
      ['4x4', 10, 96, 'standard'],
      ['4x4', 10, 96, 'large'],
      ['5x5', 14, 120, 'huge']
    ];

    for (const [ds, rooms, expectedDim, rs] of configs) {
      const rng = createSeededRng(`seed_${ds}_${rs}`);
      const floor = generateDungeonFloor(rng, rooms, 'mixed', { dungeonSize: ds, roomSize: rs });
      assert.equal(floor.width, expectedDim);
      assert.equal(floor.height, expectedDim);
      assert.ok(floor.rooms.length >= 6);

      const entry = floor.rooms.find((r) => r.role === 'START');
      assert.ok(entry, 'START room exists');
      assert.equal(validateFloorConnectivity(floor.tiles, entry, floor.rooms), true, `Connectivity failed for ${ds}/${rs}`);
    }
  });

  it('enforces single connector per room edge + rectangular padded rooms', () => {
    let sawRectangular = false;

    for (let i = 0; i < 6; i++) {
      const rng = createSeededRng(`portal_test_${i}`);
      const floor = generateDungeonFloor(rng, 10, 'mixed', { dungeonSize: '4x4', roomSize: 'mixed' });
      for (const edge of floor.edges) {
        assert.equal(edge.portals.length, 1, 'Every room edge must have exactly 1 connector portal');
      }
      if (floor.rooms.some((r) => r.rect.w !== r.rect.h)) sawRectangular = true;
    }

    assert.equal(sawRectangular, true, 'Expected at least one rectangular side-padded room across seeds');
  });

  it('generates all 21 ROOM_ARCHETYPES cleanly including multi-tier Citadel Bastion (-1..3)', () => {
    assert.ok(ROOM_ARCHETYPES.length >= 21);
    for (const meta of ROOM_ARCHETYPES) {
      const prev = generateSingleRoomPreview(meta.id, () => 0.45);
      assert.equal(prev.width, 16, `${meta.id} width`);
      assert.equal(prev.height, 16, `${meta.id} height`);
      assert.ok(prev.pods.length >= 1, `${meta.id} has pod`);
    }

    const bastion = generateSingleRoomPreview('citadel_bastion', () => 0.45);
    const flat = bastion.tiles.flat();
    assert.ok(flat.some((t) => t.elevation === -1), 'Citadel Bastion has sunken -1 pit');
    assert.ok(flat.some((t) => t.elevation === 2 && t.isBridge), 'Citadel Bastion has elev 2 bridge');
    assert.ok(flat.some((t) => t.elevation === 3), 'Citadel Bastion has elev 3 watchtowers');

    const labBastion = generateSingleRoomPreview('aether_lab_bastion', () => 0.45);
    const labTiles = labBastion.tiles.flat().filter((t) => t.roomId === 0);
    const labElevs = new Set(labTiles.map((t) => t.elevation));
    assert.ok([-1, 0, 1, 2, 3].every((e) => labElevs.has(e)), 'Aether Lab Bastion spans elevations -1..3');
    assert.ok(labTiles.some((t) => t.isBridge && t.elevation === 2), 'Aether Lab Bastion has elev 2 stone bridges');
    assert.ok(labTiles.some((t) => t.isConduit), 'Aether Lab Bastion has Aether conduits');

    const skySpire = generateSingleRoomPreview('abyssal_sky_spire', () => 0.45);
    const skyTiles = skySpire.tiles.flat().filter((t) => t.roomId === 0);
    const skyElevs = new Set(skyTiles.map((t) => t.elevation));
    assert.ok([-1, 0, 1, 2].every((e) => skyElevs.has(e)), 'Abyssal Sky-Spire spans elevations -1..2');
    assert.ok(skyTiles.some((t) => t.isBridge && t.elevation === 2), 'Abyssal Sky-Spire has high elev 2 bridge');
    assert.ok(skyTiles.some((t) => t.isBridge && t.elevation === 1), 'Abyssal Sky-Spire has mid elev 1 bridge');
    assert.ok(skyTiles.some((t) => t.isVoid), 'Abyssal Sky-Spire has abyssal void chasm');
    assert.ok(skyTiles.some((t) => t.isBrazier), 'Abyssal Sky-Spire has lit braziers');
  });

  it('validates all 47 ROOM_ARCHETYPES previews for full GridManager BFS traversal and geometry', () => {
    assert.equal(ROOM_ARCHETYPES.length, 47, 'Expected 47 total curated room archetypes');
    const uniqueIds = new Set(ROOM_ARCHETYPES.map((r) => r.id));
    assert.equal(uniqueIds.size, 47, 'All archetype IDs must be unique');

    for (const meta of ROOM_ARCHETYPES) {
      const floor = generateSingleRoomPreview(meta.id, createSeededRng(`preview_${meta.id}`));
      const grid = buildGridFromFloor(floor);
      const seen = bfsReachable(grid, floor.playerSpawn);
      const room = floor.rooms[0];

      assert.ok(!grid.isSolid(floor.playerSpawn.x, floor.playerSpawn.y), `${meta.id}: playerSpawn walkable`);
      assert.ok(!grid.isSolid(floor.exitCell.x, floor.exitCell.y), `${meta.id}: exitCell walkable`);
      assert.ok(seen.has(`${floor.exitCell.x},${floor.exitCell.y}`), `${meta.id}: exitCell reachable from spawn`);

      for (const d of room.doors) {
        assert.ok(seen.has(`${d.x},${d.y}`), `${meta.id}: door (${d.x},${d.y}) reachable`);
      }

      let hasFeature = false;
      for (let y = room.rect.y; y < room.rect.y + room.rect.h; y++) {
        for (let x = room.rect.x; x < room.rect.x + room.rect.w; x++) {
          const t = floor.tiles[y][x];
          if (t.cover !== CoverType.NONE || t.elevation !== 0 || t.isVoid || t.isBridge || t.isConduit || t.isBrazier) {
            hasFeature = true;
          }
          if (!t.isVoid && t.cover === CoverType.NONE) {
            assert.ok(seen.has(`${x},${y}`), `${meta.id}: stranded walkable cell (${x},${y})`);
          }
          if (t.isStair) {
            assert.ok(t.stairDir, `${meta.id}: stair at (${x},${y}) missing stairDir`);
            const nx = x + t.stairDir.x;
            const ny = y + t.stairDir.y;
            const nt = floor.tiles[ny]?.[nx];
            assert.ok(nt && !nt.isVoid && nt.cover === CoverType.NONE, `${meta.id}: stair (${x},${y}) points to blocked cell`);
            assert.equal(nt.elevation, t.elevation + 1, `${meta.id}: stair (${x},${y}) must climb +1 elevation`);
          }
        }
      }
      if (room.mechanism || room.terminal) hasFeature = true;
      assert.equal(hasFeature, true, `${meta.id}: should produce non-empty tactical geometry`);

      for (const wp of floor.pods[0].waypoints) {
        const wt = floor.tiles[wp.y][wp.x];
        assert.equal(wt.isVoid, false, `${meta.id}: waypoint non-void`);
        assert.equal(wt.cover, CoverType.NONE, `${meta.id}: waypoint open`);
        assert.equal(Boolean(wt.isFragileBridge), false, `${meta.id}: waypoint not fragile bridge`);
        assert.ok(seen.has(`${wp.x},${wp.y}`), `${meta.id}: waypoint (${wp.x},${wp.y}) reachable`);
      }
    }
  });

  it('guarantees full GridManager BFS traversal across Legacy floors, themes, sizes, verticality, and densities', () => {
    const matrix = [
      { ds: '3x3', rooms: 7, rs: 'small', vert: 'standard', cov: 'dense', theme: 'mixed' },
      { ds: '3x3', rooms: 7, rs: 'mixed', vert: 'flat', cov: 'normal', theme: 'bsp_arena' },
      { ds: '4x4', rooms: 10, rs: 'standard', vert: 'standard', cov: 'normal', theme: 'cliffside_bridge' },
      { ds: '4x4', rooms: 10, rs: 'large', vert: 'flat', cov: 'dense', theme: 'sunken_orrery' },
      { ds: '5x5', rooms: 14, rs: 'huge', vert: 'standard', cov: 'sparse', theme: 'relic_sanctum' },
      { ds: '5x5', rooms: 14, rs: 'mixed', vert: 'standard', cov: 'normal', theme: 'mixed' }
    ];

    for (const cfg of matrix) {
      const tag = `${cfg.ds}/${cfg.rs}/${cfg.vert}/${cfg.cov}/${cfg.theme}`;
      const rng = createSeededRng(`full_trav_${tag}`);
      const floor = generateDungeonFloor(rng, cfg.rooms, cfg.theme, {
        dungeonSize: cfg.ds,
        roomSize: cfg.rs,
        verticality: cfg.vert,
        coverDensity: cfg.cov
      });

      if (cfg.vert === 'flat') {
        for (let y = 0; y < floor.height; y++) {
          for (let x = 0; x < floor.width; x++) {
            const t = floor.tiles[y][x];
            if (!t.isVoid) {
              assert.equal(t.elevation, 0, `${tag}: flat mode non-void cell (${x},${y}) elevation=${t.elevation}`);
            }
          }
        }
      }

      const grid = buildGridFromFloor(floor);
      const seen = bfsReachable(grid, floor.playerSpawn);
      assert.ok(seen.has(`${floor.exitCell.x},${floor.exitCell.y}`), `${tag}: exit unreachable`);

      for (const room of floor.rooms) {
        const roomReached =
          seen.has(`${room.center.x},${room.center.y}`) ||
          room.doors.some((d) => seen.has(`${d.x},${d.y}`));
        assert.equal(roomReached, true, `${tag}: room ${room.id} (${room.archetype}) unreachable`);

        if (room.terminal) {
          assert.ok(seen.has(`${room.terminal.x},${room.terminal.y}`), `${tag}: terminal in room ${room.id} unreachable`);
        }
        if (room.mechanism) {
          assert.ok(seen.has(`${room.mechanism.plateX},${room.mechanism.plateY}`), `${tag}: mechanism plate in room ${room.id} unreachable`);
        }
      }

      for (const pod of floor.pods) {
        for (const wp of pod.waypoints) {
          assert.ok(seen.has(`${wp.x},${wp.y}`), `${tag}: pod room ${pod.roomId} waypoint (${wp.x},${wp.y}) unreachable`);
        }
      }
    }
  });

  it('keeps combat rooms inside each selected floor type pool without breaking floor traversal', () => {
    const configs = [
      { dungeonSize: '3x3', roomSize: 'standard', verticality: 'standard' },
      { dungeonSize: '5x5', roomSize: 'mixed', verticality: 'flat' }
    ];

    for (const type of DUNGEON_FLOOR_TYPES) {
      for (const config of configs) {
        const rng = createSeededRng(`${type.id}_${config.dungeonSize}_${config.verticality}`);
        const roomCount = config.dungeonSize === '5x5' ? 14 : 7;
        const floor = generateDungeonFloor(rng, roomCount, type.id, config);
        const combatRooms = floor.rooms.filter((room) => room.role === 'COMBAT');

        assert.ok(combatRooms.length > 0, `${type.id}: combat rooms exist`);
        if (type.archetypes) {
          for (const room of combatRooms) {
            assert.ok(type.archetypes.includes(room.archetype), `${type.id}: unexpected room ${room.archetype}`);
          }
        }

        for (const role of ['START', 'KEY_A', 'KEY_B', 'BONUS', 'ANTECHAMBER', 'EXIT']) {
          assert.equal(floor.rooms.filter((room) => room.role === role).length, 1, `${type.id}: exactly one ${role}`);
        }

        const grid = buildGridFromFloor(floor);
        const seen = bfsReachable(grid, floor.playerSpawn);
        assert.ok(seen.has(`${floor.exitCell.x},${floor.exitCell.y}`), `${type.id}: exit remains reachable`);
        assert.equal(validateFloorConnectivity(floor.tiles, floor.rooms[0], floor.rooms), true, `${type.id}: room connectivity`);
      }
    }
  });

  it('runs CombatManager.setupRoamArena end-to-end across Legacy floors and adapted room previews', () => {
    const vfx = { reset: () => {}, spawnImpact: () => {}, spawnBolt: () => {} };
    const runs = [
      ['dungeon_floor', { dungeonSize: '3x3', seed: 'e2e-legacy-01' }],
      ...DUNGEON_FLOOR_TYPES.map((type) => [
        type.id,
        { dungeonSize: '3x3', seed: `e2e-${type.id}` }
      ]),
      ['preview:ziggurat_terrace', {}],
      ['preview:collapsing_bridge_vault', {}]
    ];

    for (const [roomType, opts] of runs) {
      const scene = new THREE.Scene();
      const grid = new GridManager(scene, 2);
      const cm = new CombatManager(grid, null, scene, () => {}, vfx);
      const res = cm.setupRoamArena(roomType, opts, 1);

      assert.equal(res.playerUnits.length, 4, `${roomType}: spawns all 4 Radiant units`);
      for (const u of res.playerUnits) {
        assert.equal(grid.isSolid(u.gridPos.x, u.gridPos.y), false, `${roomType}: unit ${u.data.name} spawned on solid tile`);
      }
      assert.ok(res.pods.length >= 1, `${roomType}: spawns enemy pods`);
      assert.ok(grid.fogUnseenInstanced, `${roomType}: mounts fogUnseenInstanced`);
      assert.ok(grid.fogExploredInstanced, `${roomType}: mounts fogExploredInstanced`);
    }
  });

  it('supports Cliffside (Open-Air) exterior mode while preserving BSP layout, connectivity, and 3D cliff plinths', () => {
    for (const seed of ['cliff-01', 'cliff-02', 'cliff-03']) {
      for (const cliffside of [false, true]) {
        const floor = generateDungeonFloor(createSeededRng(seed), 7, 'mixed', {
          dungeonSize: '3x3',
          roomSize: 'mixed',
          cliffside
        });
        assert.equal(floor.cliffside, cliffside);

        assert.equal(floor.pods.some((p) => p.role === 'START' || p.role === 'EXIT'), false, `${seed}: no enemy pods in START/EXIT rooms`);

        if (cliffside) {
          const flat = floor.tiles.flat();
          assert.ok(flat.every((t) => t.roomId !== -1 || (t.isVoid && t.cover === CoverType.NONE)), 'Outer roomId=-1 tiles become abyssal void');
          assert.ok(flat.some((t) => t.roomId === -2 && t.isBridge), 'Inter-room corridors convert to stone bridges');
        }

        const entry = floor.rooms.find((r) => r.role === 'START');
        assert.equal(validateFloorConnectivity(floor.tiles, entry, floor.rooms), true, `Connectivity (${seed}, cliff=${cliffside})`);

        const grid = buildGridFromFloor(floor);
        const seen = bfsReachable(grid, floor.playerSpawn);
        assert.ok(seen.has(`${floor.exitCell.x},${floor.exitCell.y}`), `BFS reaches exit (${seed}, cliff=${cliffside})`);
      }
    }

    const preview = generateSingleRoomPreview('abyssal_sky_spire', () => 0.45, { cliffside: true });
    assert.equal(preview.cliffside, true);
    assert.ok(preview.tiles.flat().some((t) => t.roomId === -1 && t.isVoid), 'Single room preview supports cliffside outer void');

    const scene = new THREE.Scene();
    const townWorld = new NavWorld3D(scene);
    // Simulate launching Veridian Haven Town Hub first (which disables fogEnabled), then deploying into a Cliffside dungeon
    buildTownHub(townWorld);
    assert.equal(townWorld.fogEnabled, false);

    const grid = new GridManager(scene, 2);
    grid.setFogEnabled(false);
    const cm = new CombatManager(grid, null, scene, () => {}, { reset: () => {}, spawnImpact: () => {}, spawnBolt: () => {} });
    const res = cm.setupRoamArena('dungeon_floor', { dungeonSize: '3x3', cliffside: true, seed: 'cliff-3d-01' }, 1);
    assert.equal(grid.fogEnabled, true, 'Deploying dungeon restores Fog of War after Town Hub');
    assert.equal(grid.cliffsideMode, true);
    assert.ok(grid.cliffRockInstanced && grid.cliffRockInstanced.count > 0, 'Cliffside mode populates cliffRockInstanced skirts');
    assert.ok(grid.abyssMistPlane, 'Cliffside mode adds abyssal mist plane');
    assert.equal(res.playerUnits.length, 4);

    const startRoom = res.floor.rooms.find((r) => r.role === 'START');
    const enemiesInStart = cm.units.filter(
      (u) => u.data.faction === Faction.MAGITECH_AI && grid.cells[u.gridPos.x]?.[u.gridPos.y]?.roomId === startRoom.id
    );
    assert.equal(enemiesInStart.length, 0, 'No enemy unit may spawn inside the START sanctuary room');
  });
});

