import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateDungeonFloor,
  generateSingleRoomPreview,
  validateFloorConnectivity,
  ROOM_ARCHETYPES
} from '../src/battle/dungeonGenerator.js';
import { createSeededRng } from '../src/utils/rng.js';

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

  it('enforces single-portal EXIT threshold and produces multi-portal edges + rectangular padded rooms', () => {
    let sawMultiPortal = false;
    let sawRectangular = false;

    for (let i = 0; i < 6; i++) {
      const rng = createSeededRng(`portal_test_${i}`);
      const floor = generateDungeonFloor(rng, 10, 'mixed', { dungeonSize: '4x4', roomSize: 'mixed' });
      for (const edge of floor.edges) {
        const rA = floor.rooms[edge.a];
        const rB = floor.rooms[edge.b];
        if (rA.role === 'EXIT' || rB.role === 'EXIT') {
          assert.equal(edge.portals.length, 1, 'EXIT edge must always have exactly 1 portal');
        }
        assert.ok(edge.portals.length >= 1 && edge.portals.length <= 3, 'Portals per edge must be 1..3');
        if (edge.portals.length >= 2) sawMultiPortal = true;
      }
      if (floor.rooms.some((r) => r.rect.w !== r.rect.h)) sawRectangular = true;
    }

    assert.equal(sawMultiPortal, true, 'Expected at least one multi-portal edge across seeds');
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
  });
});
