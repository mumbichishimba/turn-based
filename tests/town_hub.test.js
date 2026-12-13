import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { NavWorld3D } from '../src/dungeon/navWorld3D.js';
import { buildTownHub } from '../src/scene/townHubBuilder.js';

describe('Veridian Haven Pure Gridless Town Hub', () => {
  it('builds Showcase Room 08 Veridian Haven with 8 districts, grass & plaza walkability, solid structures, and 8 A*-reachable stations', () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);
    const hub = buildTownHub(world);

    assert.equal(hub.isVeridianHaven, true);
    assert.equal(hub.isShowcaseFloor, true);
    assert.equal(world.fogEnabled, false, 'Town Hub disables Fog of War');
    assert.equal(hub.districts.length, 8);
    assert.equal(hub.stations.length, 8);
    assert.equal(hub.spawnPoints.length, 4);
    assert.ok(hub.navCoveragePct >= 85, `Expected high NavGraph coverage, got ${hub.navCoveragePct}%`);

    const stationIds = new Set(hub.stations.map((s) => s.id));
    for (const reqId of ['guild', 'contracts', 'workshop', 'training', 'infirmary', 'market', 'observatory', 'gate']) {
      assert.ok(stationIds.has(reqId), `Missing station ${reqId}`);
    }

    // Open grass courtyards and plaza are walkable
    const grassSample = world.sampleWalkableSurface(28, 12, 0.2, 1.5);
    assert.ok(grassSample, 'Expected open Botanical Sanctuary grass courtyard to be walkable');
    const spawn = hub.spawnPoints[0];

    // Central Fountain (0, 0.2, 0) and Guild Hall (18, 0.2, -32) must block movement via solid collision
    assert.equal(world.isBlockedByObstacle(0, 0.2, 0, 0.45), true, 'Central fountain must block movement');
    assert.equal(world.isBlockedByObstacle(18, 0.2, -32, 0.45), true, 'Guild Hall must block movement');

    // Every interactive station is reachable from South Plaza spawn via 3D NavGraph A*
    for (const station of hub.stations) {
      const nav = world.findNavPath(spawn, station.pos);
      assert.equal(
        nav.reachable,
        true,
        `Station ${station.id} (${station.pos.x.toFixed(1)}, ${station.pos.z.toFixed(1)}) must be reachable from plaza spawn`
      );
      assert.ok(nav.points.length >= 2);
    }
  });
});
