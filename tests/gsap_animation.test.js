import test from 'node:test';
import assert from 'node:assert/strict';
import { TimeScale } from '../src/utils/rng.js';
import { gsapDuration, gsapPromise } from '../src/utils/gsapAnimation.js';

test('GSAP duration helper follows the existing 1x/2x TimeScale', () => {
  TimeScale.speed = 1;
  assert.equal(gsapDuration(400), 0.4);

  TimeScale.speed = 2;
  assert.equal(gsapDuration(400), 0.2);
  TimeScale.speed = 1;
});

test('GSAP presentation tween Promise resolves after completion', async () => {
  const target = { value: 0 };
  await gsapPromise(target, { value: 1 }, 20);
  assert.equal(target.value, 1);
});
