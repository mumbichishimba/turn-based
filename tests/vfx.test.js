import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { VfxManager } from '../src/battle/vfxManager.js';

describe('Lingering zone visuals', () => {
  it('animates poison bubbles, rising embers, and electrified sparks and disposes them', () => {
    const scene = new THREE.Scene();
    const vfx = new VfxManager(scene);
    const position = new THREE.Vector3(2, 0, 3);

    for (const [kind, animation] of [
      ['TOXIC_MIRE', (particle) => particle.position.y],
      ['MOLTEN_SLAG', (particle) => particle.position.y],
      ['ELECTRIFIED', (particle) => particle.rotation.y]
    ]) {
      const effect = vfx.createLingeringZoneVisual(kind, [position], 2);
      const animatedParticle = effect.group.children[1];
      const before = animation(animatedParticle);
      vfx.update(0.25);

      assert.notEqual(animation(animatedParticle), before, `${kind} particle should animate`);
      assert.ok(effect.group.children.length > 1, `${kind} should add ground detail`);

      effect.dispose();
      assert.equal(vfx.group.children.includes(effect.group), false);
    }

    vfx.reset();
  });
});
