import test from 'node:test';
import assert from 'node:assert/strict';
import { selectMergePods, podSpotsPlayers } from '../src/roam/engagement.js';

const unit = (x, z, dead = false) => ({
  mesh: { position: { x, z, distanceToSquared: (o) => (x - o.x) ** 2 + (z - o.z) ** 2 } },
  gridPos: { x, y: z },
  isDead: () => dead
});
const pod = (x, z, state = 'ALERT') => ({ units: [unit(x, z)], state, defeated: false, inCombat: false });

test('far ALERT pods are not merged; near ones are, capped by limit', () => {
  const enc = pod(0, 0);
  const near = pod(5, 0), far = pod(80, 0), calm = pod(3, 0, 'PATROL');
  const res = selectMergePods([enc, far, calm, near], enc, { x: 0, z: 0 }, 18, 1);
  assert.deepEqual(res, [near]);
  assert.deepEqual(selectMergePods([enc, far], enc, { x: 0, z: 0 }, 18, 5), []);
});

test('only pods near the players count as spotting', () => {
  const players = [unit(0, 0)];
  assert.equal(podSpotsPlayers([unit(5, 0)], players, () => true), true);
  assert.equal(podSpotsPlayers([unit(40, 0)], players, () => true), false);
  assert.equal(podSpotsPlayers([unit(5, 0)], players, () => false), false);
});
