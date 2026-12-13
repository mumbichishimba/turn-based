import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { NavWorld3D } from '../src/dungeon/navWorld3D.js';
import { SHOWCASE_ROOM_LIST } from '../src/dungeon/showcaseRooms.js';
import {
  buildShowcaseDungeonFloor,
  buildSingleShowcaseRoomPlayable,
  FLOOR_SIZE_SPECS
} from '../src/dungeon/showcaseFloorBuilder.js';
import { DUNGEON_FLOOR_TYPES } from '../src/data/floorTypes.js';

describe('Showcase 32 Rooms & Stitched Vertical Dungeon Floor Builder', () => {
  it('builds every Showcase room with >= 90% NavGraph coverage and valid entrance->exit 3D A* paths', () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);

    assert.equal(SHOWCASE_ROOM_LIST.length, 32);

    const dungeonRooms = SHOWCASE_ROOM_LIST.filter((r) => r.id !== 'room08');
    assert.equal(dungeonRooms.length, 31);

    for (const entry of dungeonRooms) {
      const floor = buildSingleShowcaseRoomPlayable(world, entry.id, { seed: 202 });
      assert.equal(floor.isShowcaseFloor, true, `${entry.id} missing isShowcaseFloor`);
      assert.ok(
        floor.navCoveragePct >= 90,
        `${entry.id} (${entry.name}) navCoveragePct too low: ${floor.navCoveragePct}%`
      );
      const path = world.findNavPath(floor.playerSpawn, floor.exitPos, { ignoreSeals: true });
      assert.equal(
        path.reachable,
        true,
        `${entry.id} (${entry.name}) failed entrance->exit A* path (len=${path.lengthMeters})`
      );
      assert.ok(floor.pods.length >= 1, `${entry.id} should have at least 1 enemy pod`);
    }

    // Room 08 (Veridian Haven Town Hub) also compiles with walkable plaza & avenues
    const townPreview = buildSingleShowcaseRoomPlayable(world, 'room08', { seed: 101 });
    assert.ok(townPreview.navCoveragePct >= 85, `room08 navCoveragePct=${townPreview.navCoveragePct}%`);
    assert.ok(townPreview.navNodeCount >= 100);
  });

  it('generates multi-room floors across all 5 topologies and 6 floor types with Aether Seal cut-edge gating and 0 overlaps', () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);
    const topologies = ['branching', 'diamond', 'hub', 'linear', 'grid'];

    for (let i = 0; i < DUNGEON_FLOOR_TYPES.length; i++) {
      const ft = DUNGEON_FLOOR_TYPES[i];
      const topo = topologies[i % topologies.length];
      const floor = buildShowcaseDungeonFloor(world, {
        dungeonSize: '4x4',
        topology: topo,
        bridgeStyle: i % 2 === 0 ? 'stone' : 'mixed',
        extraLoops: 2,
        elevVariance: i % 2 === 0 ? 4 : 0,
        floorType: ft.id,
        seed: 500 + i
      });

      assert.equal(floor.rooms.length, 6, `${ft.id}/${topo} expected 6 rooms`);
      assert.ok(floor.navCoveragePct >= 90, `${ft.id}/${topo} navCoveragePct=${floor.navCoveragePct}%`);

      // Zero room center overlaps (min distance >= 60m)
      for (let a = 0; a < floor.rooms.length; a++) {
        for (let b = a + 1; b < floor.rooms.length; b++) {
          const dx = floor.rooms[a].ox - floor.rooms[b].ox;
          const dz = floor.rooms[a].oz - floor.rooms[b].oz;
          const dist = Math.hypot(dx, dz);
          assert.ok(dist >= 60, `Rooms ${a} and ${b} overlapped (dist=${dist.toFixed(1)}m)`);
        }
      }

      // Required role progression + terminals
      const roles = new Set(floor.rooms.map((r) => r.role));
      assert.ok(roles.has('START'));
      assert.ok(roles.has('KEY_A'));
      assert.ok(roles.has('KEY_B'));
      assert.ok(roles.has('ANTECHAMBER'));
      assert.ok(roles.has('EXIT'));
      assert.equal(floor.requiredKeys, 2);
      assert.ok(floor.terminals.filter((t) => t.kind === 'KEY').length === 2);
      assert.ok(floor.sealEdges.length >= 1, 'Expected at least 1 Aether Seal cut-edge');

      // Sealed gates block path from playerSpawn to exitPos
      const blockedPath = world.findNavPath(floor.playerSpawn, floor.exitPos);
      assert.equal(blockedPath.reachable, false, `${ft.id}/${topo} EXIT should be sealed until keys are claimed`);

      // Unsealing opens verified 3D A* path to EXIT
      for (const se of floor.sealEdges) se.sealed = false;
      const openPath = world.findNavPath(floor.playerSpawn, floor.exitPos);
      assert.equal(openPath.reachable, true, `${ft.id}/${topo} EXIT failed to unlock after clearing Aether Seal`);
      assert.ok(openPath.lengthMeters > 30);
    }
  });

  it('builds a colossal 500x500 (16-room) vertical floor with 4m tier steps in under 2500ms', () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);

    assert.equal(FLOOR_SIZE_SPECS['500x500'].rooms, 16);

    const t0 = performance.now();
    const floor = buildShowcaseDungeonFloor(world, {
      dungeonSize: '500x500',
      topology: 'branching',
      bridgeStyle: 'mixed',
      extraLoops: 3,
      elevVariance: 4,
      floorType: 'sky_sanctuary',
      seed: 9001
    });
    const elapsedMs = performance.now() - t0;

    assert.equal(floor.rooms.length, 16);
    assert.ok(elapsedMs < 2500, `500x500 generation too slow: ${elapsedMs.toFixed(1)}ms`);
    assert.ok(floor.navCoveragePct >= 90, `500x500 navCoveragePct=${floor.navCoveragePct}%`);
    assert.ok(floor.pods.length <= 14 && floor.pods.length >= 4);

    // Verify elevation variance actually produced distinct floor tiers
    const distinctYs = new Set(floor.rooms.map((r) => Math.round(r.oy)));
    assert.ok(distinctYs.size >= 2, 'Expected multiple room Y tiers with elevVariance=4');

    // No room overlaps on 16-room layout
    for (let a = 0; a < floor.rooms.length; a++) {
      for (let b = a + 1; b < floor.rooms.length; b++) {
        const dist = Math.hypot(floor.rooms[a].ox - floor.rooms[b].ox, floor.rooms[a].oz - floor.rooms[b].oz);
        assert.ok(dist >= 60, `16-room overlap between ${a} and ${b}: ${dist.toFixed(1)}m`);
      }
    }

    // Unlock and check end-to-end 3D A* across stepped viaducts
    for (const se of floor.sealEdges) se.sealed = false;
    const path = world.findNavPath(floor.playerSpawn, floor.exitPos);
    assert.equal(path.reachable, true, '16-room floor should have end-to-end A* path once unsealed');
  });
});
