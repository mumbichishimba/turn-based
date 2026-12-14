import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ShowcasePbrEngine, PBR_THEMES, FLOOR_TYPE_TO_PBR_THEME } from '../src/scene/showcasePbrEngine.js';
import { NavWorld3D, CoverType } from '../src/dungeon/navWorld3D.js';

describe('ShowcasePbrEngine & Pure Gridless NavWorld3D', () => {
  it('initializes all 7 PBR themes safely in headless mode and lifts material albedo tints', () => {
    const engine = new ShowcasePbrEngine({ theme: 'classic', seed: 101 });
    assert.ok(engine.mats.flagstone);
    assert.ok(engine.mats.sandstone);
    assert.equal(engine.cliffVariants.length, 4);
    assert.equal(Object.keys(PBR_THEMES).length, 7);
    assert.equal(Object.keys(FLOOR_TYPE_TO_PBR_THEME).length >= 6, true);

    for (const themeKey of Object.keys(PBR_THEMES)) {
      engine.rebuildTextures(themeKey, 202);
      assert.equal(engine.state.theme, themeKey);
      // Lifted tints guarantee textures/materials are never crushed near black
      const lum = engine.mats.flagstone.color.r * 0.3 + engine.mats.flagstone.color.g * 0.59 + engine.mats.flagstone.color.b * 0.11;
      assert.ok(lum >= 0.42, `${themeKey} flagstone luminance too dark: ${lum}`);
    }

    engine.applyViewMode('depth');
    assert.equal(engine.state.viewMode, 'depth');
    engine.applyViewMode('pbr');
    assert.equal(engine.state.viewMode, 'pbr');

    // Texture toggle clears maps while maintaining exact material colors
    const fakeTex = new THREE.Texture();
    const flagColorBefore = engine.mats.flagstone.color.getHex();
    const grassColorBefore = engine.mats.grass.color.getHex();
    engine.mats.flagstone.userData.pbrMaps = {
      map: fakeTex,
      normalMap: fakeTex,
      depthMap: fakeTex,
      roughnessMap: fakeTex,
      tint: flagColorBefore
    };
    engine.mats.grass.userData.pbrMaps = {
      map: fakeTex,
      normalMap: fakeTex,
      depthMap: fakeTex,
      roughnessMap: fakeTex,
      tint: grassColorBefore
    };

    engine.setTexturesEnabled(false);
    assert.equal(engine.state.texturesEnabled, false);
    assert.equal(engine.mats.flagstone.map, null);
    assert.equal(engine.mats.flagstone.normalMap, null);
    assert.equal(engine.mats.flagstone.roughnessMap, null);
    assert.equal(engine.mats.flagstone.color.getHex(), flagColorBefore);
    assert.equal(engine.mats.grass.map, null);
    assert.equal(engine.mats.grass.color.getHex(), grassColorBefore);

    engine.setTexturesEnabled(true);
    assert.equal(engine.state.texturesEnabled, true);
    assert.equal(engine.mats.flagstone.map, fakeTex);
    assert.equal(engine.mats.flagstone.normalMap, fakeTex);
    assert.equal(engine.mats.flagstone.roughnessMap, fakeTex);
    assert.equal(engine.mats.flagstone.color.getHex(), flagColorBefore);
    fakeTex.dispose();
  });

  it('samples over-and-under decks, bridges, and stair ramps accurately with zero height conflict', () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);

    // Lower deck Y=0, Underpass bridge Y=0, Upper viaduct bridge crossing perpendicular at Y=3.0
    world.decks.push({ x: -8, y: 0, z: 0, w: 10, d: 10, roomId: 0 });
    world.decks.push({ x: 8, y: 0, z: 0, w: 10, d: 10, roomId: 1 });
    world.bridges.push({ id: 'br_low', x1: -3, z1: 0, x2: 3, z2: 0, y: 0, width: 3.2, roomId: -1, intact: true });
    world.bridges.push({ id: 'br_high', x1: 0, z1: -8, x2: 0, z2: 8, y: 3.0, width: 3.2, roomId: -1, intact: true });
    world.stairs.push({ x1: -6, y1: 0, z1: 4, x2: 0, y2: 3.0, z2: 4, width: 3.0, roomId: 0 });

    // Lower walker stays on lower bridge at (0,0) when refY=0
    const lowSamp = world.sampleWalkableSurface(0, 0, 0.0, 1.5);
    assert.equal(lowSamp.y, 0);
    assert.equal(lowSamp.bridgeId, 'br_low');

    // Upper walker stays on upper viaduct at (0,0) when refY=3.0
    const highSamp = world.sampleWalkableSurface(0, 0, 3.0, 1.5);
    assert.equal(highSamp.y, 3.0);
    assert.equal(highSamp.bridgeId, 'br_high');

    // Stair interpolation midpoint (-3, 4) -> Y = 1.5m
    const stairMid = world.sampleWalkableSurface(-3, 4, 1.4, 2.0);
    assert.equal(stairMid.kind, 'stair');
    assert.ok(Math.abs(stairMid.y - 1.5) < 0.05);
  });

  it('builds verified 3D A* NavGraph, computes string-pulled paths, and refuses void falls in collision', () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);
    world.worldBounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
    world.decks.push({ x: -10, y: 0, z: 0, w: 12, d: 12, roomId: 0 });
    world.decks.push({ x: 10, y: 4, z: 0, w: 12, d: 12, roomId: 1 });
    world.bridges.push({ id: 'br_span', x1: -4, z1: 0, x2: 1, z2: 0, y: 0, width: 3.4, intact: true });
    world.stairs.push({ x1: 1, y1: 0, z1: 0, x2: 4.5, y2: 4, z2: 0, width: 3.4 });
    world.portals.push({ type: 'entrance', label: 'Start', x: -14, y: 0, z: 0, roomId: 0 });
    world.portals.push({ type: 'exit', label: 'Exit', x: 14, y: 4, z: 0, roomId: 1 });

    const navStats = world.buildNavGraph(2.0);
    assert.ok(navStats.nodeCount > 30);
    assert.equal(navStats.coveragePct, 100);

    const navPath = world.findNavPath({ x: -14, y: 0, z: 0 }, { x: 14, y: 4, z: 0 });
    assert.equal(navPath.reachable, true);
    assert.ok(navPath.points.length >= 2);
    assert.ok(navPath.lengthMeters > 26 && navPath.lengthMeters < 35);

    // Chasm edge sliding refuses stepping off deck (-10, 0) into chasm at z=8
    const pos = new THREE.Vector3(-10, 0.9, 5.7);
    const mockUnit = { bodyRadius: 0.45, mesh: { position: pos } };
    world.moveWorldWithCollision(pos, 0, 2.0, mockUnit, 0.45, []);
    assert.ok(pos.z <= 6.15, `Unit must stop at deck chasm rim, got z=${pos.z}`);
  });

  it('generates 3D CoverAnchorNodes, blocks LoS via HIGH walls & L2 smoke, shatters LOW cover, and handles fragile vs cut-edge bridges', () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);
    world.decks.push({ x: 0, y: 0, z: 0, w: 28, d: 28, roomId: 0 });
    world.decks.push({ x: 26, y: 0, z: -6, w: 12, d: 10, roomId: 1 });
    world.decks.push({ x: 26, y: 0, z: 6, w: 12, d: 10, roomId: 2 });

    // Low destructible cover crate & High stone pillar
    world.registerObstacle(0, 0, 0.9, 0.9, 0, 1.15, { tier: 'LOW', destructible: true });
    world.registerObstacle(6, 0, 1.0, 1.0, 0, 2.8, { tier: 'HIGH', destructible: false });
    world.registerWall(-6, -4, -6, 4, 0, 3.0);

    world.buildCoverAnchors();
    assert.ok(world.coverAnchors.length >= 8);

    // Defender braced south of Low Crate (0, 0) gets HALF cover against attacker at North (0, -6)
    const covSouth = world.getCoverAgainst3D({ x: 0, y: 0, z: -6 }, { x: 0, y: 0, z: 1.62 });
    assert.equal(covSouth, CoverType.HALF);

    // HIGH obstacle blocks 3D LoS across (4,0)->(8,0), LOW crate does NOT block LoS across (0,-4)->(0,4)
    assert.equal(world.hasLineOfSight3D({ x: 4, y: 0, z: 0 }, { x: 8, y: 0, z: 0 }), false);
    assert.equal(world.hasLineOfSight3D({ x: 0, y: 0, z: -4 }, { x: 0, y: 0, z: 4 }), true);

    // L2 Smoke hazard blocks 3D LoS
    const smokeZones = [{ layer: 'L2', element: 'SMOKE', origin: { x: 0, y: 0, z: -4 }, radiusMeters: 2.0 }];
    assert.equal(world.hasLineOfSight3D({ x: 0, y: 0, z: -8 }, { x: 0, y: 0, z: -1 }, smokeZones), false);

    // Shattering LOW cover removes it and invalidates its anchors
    const shattered = world.shatterObstaclesInRadius({ x: 0, y: 0, z: 0 }, 2.5);
    assert.equal(shattered.length, 1);

    // Fragile secondary bridge collapses & rescues unit, whereas cut-edge bridge only splinters!
    const brFrag = { id: 'br_frag', x1: 14, z1: 6, x2: 20, z2: 6, y: 0, width: 3, isFragile: true, isCutEdge: false, intact: true };
    const brCrit = { id: 'br_crit', x1: 14, z1: -6, x2: 20, z2: -6, y: 0, width: 3, isFragile: true, isCutEdge: true, intact: true };
    world.bridges.push(brFrag, brCrit);
    world.bridgeById.set(brFrag.id, brFrag);
    world.bridgeById.set(brCrit.id, brCrit);

    const strandedUnit = { id: 'p_0', bodyRadius: 0.45, mesh: { position: new THREE.Vector3(17, 0.9, 6) }, isDead: () => false };
    const colRes = world.collapseFragileBridgesInRadius({ x: 17, y: 0, z: 6 }, 2.5, [strandedUnit]);
    assert.equal(colRes.collapsed.length, 1);
    assert.equal(brFrag.intact, false);
    assert.equal(colRes.fallenUnits.length, 1);
    assert.ok(strandedUnit.mesh.position.x <= 14.5 || strandedUnit.mesh.position.x >= 19.5);

    const critRes = world.collapseFragileBridgesInRadius({ x: 17, y: 0, z: -6 }, 2.5, []);
    assert.equal(critRes.collapsed.length, 0);
    assert.equal(critRes.splintered.length, 1);
    assert.equal(brCrit.intact, true);
  });

  it('tracks Room-Based Discovery FoW cleanly across elevation tiers', () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);
    const g0 = new THREE.Group();
    const g1 = new THREE.Group();
    const g2 = new THREE.Group();
    const r0 = { id: 0, ox: 0, oy: 0, oz: 0, footprintRadius: 20, discovered: false, group: g0 };
    const r1 = { id: 1, ox: 60, oy: 4, oz: 0, footprintRadius: 20, discovered: false, group: g1 };
    const r2 = { id: 2, ox: 120, oy: 8, oz: 0, footprintRadius: 20, discovered: false, group: g2 };
    world.rooms.push(r0, r1, r2);
    world.roomById.set(0, r0);
    world.roomById.set(1, r1);
    world.roomById.set(2, r2);
    world.edges.push({ id: 'e01', a: 0, b: 1 }, { id: 'e12', a: 1, b: 2 });

    world.recomputeVisibility([{ mesh: { position: new THREE.Vector3(0, 0.9, 0) }, isDead: () => false }]);
    assert.equal(r0.discovered, true);
    assert.equal(r1.discovered, false);
    assert.equal(r2.discovered, false);
    assert.equal(g0.visible, true);
    assert.equal(g1.visible, true); // 1-hop neighbor architecture visible
    assert.equal(g2.visible, false); // 2-hop distant room culled until closer
    assert.equal(world.isWorldPosVisible({ x: 60, y: 4, z: 0 }), false);
    assert.equal(world.isWorldPosVisible({ x: 0, y: 0, z: 0 }), true);
    assert.equal(world.fogGroup.visible, true);
    assert.equal(r0.fogShroudMesh.visible, false);
    assert.equal(r1.fogShroudMesh.visible, true);
    assert.equal(r2.fogShroudMesh.visible, true);

    world.setFogEnabled(false);
    assert.equal(world.isWorldPosVisible({ x: 120, y: 8, z: 0 }), true);
    assert.equal(g2.visible, true);
    assert.equal(world.fogGroup.visible, false);
    assert.equal(r1.fogShroudMesh.visible, false);

    world.setFogEnabled(true);
    assert.equal(world.fogGroup.visible, true);
    assert.equal(r1.fogShroudMesh.visible, true);
  });
});
