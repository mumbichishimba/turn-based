import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActionLogExport } from '../src/utils/actionLog.js';

test('buildActionLogExport returns chronological battle actions with metadata', () => {
  const payload = buildActionLogExport({
    roomType: 'dungeon_floor',
    wave: 2,
    maxWaves: 3,
    winner: 0,
    logs: [
      { text: 'Knight hits Striker-Shell for 4 DMG.', tone: 'player', turn: 3 },
      { text: 'Knight turn begins.', tone: 'player', turn: 2 }
    ],
    exportedAt: '2026-12-03T19:00:00.000Z'
  });

  assert.deepEqual(payload.battle, {
    roomType: 'dungeon_floor',
    wave: 2,
    maxWaves: 3,
    winner: 0
  });
  assert.equal(payload.actions.length, 2);
  assert.equal(payload.actions[0].text, 'Knight turn begins.');
  assert.equal(payload.actions[0].sequence, 1);
  assert.equal(payload.actions[1].turn, 3);
});
