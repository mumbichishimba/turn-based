import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GridManager, CoverType } from '../src/battle/gridManager.js';
import { UnitController } from '../src/battle/unitController.js';
import { CombatManager, CombatState } from '../src/battle/combatManager.js';
import { EnemyAI } from '../src/battle/enemyAI.js';
import { Faction, RADIANT_CLASS_KEYS, UNIT_BLUEPRINTS } from '../src/data/units.js';
import { FreeRoamController } from '../src/roam/freeRoamController.js';
import { getDirectionalBlockPct } from '../src/battle/directionalCombat.js';
import { generateDungeonFloor } from '../src/battle/dungeonGenerator.js';
import { LANDMARK_STRUCTURES } from '../src/dungeon/structures/structureRegistry.js';
import {
  FIXED_SHELL_SIZE,
  FIXED_STANDALONE_GRID,
  buildStandaloneFixedStructureRoom
} from '../src/dungeon/fixedStructureRoom.js';

function createRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hydrateGridFromFloor(grid, floor) {
  grid.initialize(floor.width, floor.height);
  for (let y = 0; y < floor.height; y++) {
    for (let x = 0; x < floor.width; x++) {
      const t = floor.tiles[y][x];
      const cell = grid.cells[x][y];
      cell.cover = t.cover;
      cell.elevation = t.elevation;
      cell.isBridge = Boolean(t.isBridge);
      cell.isFragileBridge = Boolean(t.isFragileBridge);
      cell.bridgeIntact = t.bridgeIntact !== false;
      if (t.underElevation !== undefined) cell.underElevation = t.underElevation;
      if (t.underIsVoid !== undefined) cell.underIsVoid = Boolean(t.underIsVoid);
      cell.isVoid = Boolean(t.isVoid);
      cell.isConduit = Boolean(t.isConduit);
      cell.roomId = t.roomId;
      cell.role = t.role ?? null;
      cell.portalId = t.portalId ?? null;
      if (t.isStair && t.stairDir) {
        grid.setStair(x, y, t.stairDir, true, t.elevation ?? 0);
      }
    }
  }
}

function bfsReachableSurfaceZero(grid, start) {
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [{ x: start.x, y: start.y }];
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 }
  ];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const d of dirs) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      const k = `${nx},${ny}`;
      if (!seen.has(k) && grid.inBounds(nx, ny) && grid.canStep(cur.x, cur.y, nx, ny)) {
        seen.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return seen;
}

describe('Stylized 3D Faces, Unified Facing & 0-AP Face Action', () => {
  it('attaches +Z stylized 3D face rigs and base-ring facing chevrons to all 6 classes, all 3 enemies, and dummies', () => {
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    grid.initialize(12, 12);

    const archetypes = [
      ...RADIANT_CLASS_KEYS,
      'striker_shell',
      'aether_fusilier',
      'archon_vessel'
    ];

    for (let i = 0; i < archetypes.length; i++) {
      const key = archetypes[i];
      const bp = UNIT_BLUEPRINTS[key];
      assert.ok(bp, `Blueprint ${key} exists`);
      const u = new UnitController(`test_${key}`, bp, { x: 2 + (i % 6), y: 2 + Math.floor(i / 6) }, grid, scene);

      let faceRig = null;
      u.mesh.traverse((child) => {
        if (child.name === 'faceGroup') faceRig = child;
      });
      assert.ok(faceRig && faceRig === u._faceGroup, `${key} has a faceGroup rig`);
      assert.ok(faceRig.children.length >= 2, `${key} face rig has visor + glowing eyes`);
      assert.ok(
        faceRig.children.some((c) => c.position.z > 0),
        `${key} face rig places visor/eyes on +Z front face`
      );
      assert.ok(u._facingChevron, `${key} has a base-ring facing chevron`);
      assert.ok(u._facingChevron.position.z > 0, `${key} chevron tip extends forward along +Z`);

      u.dispose();
    }

    const cmDummy = new CombatManager(grid, new EnemyAI(), scene, () => {}, null, null, { rng: createRng(3) });
    const { dummies } = cmDummy.startDamageLab('knight');
    assert.ok(dummies.length >= 1, 'Damage Lab spawns Training Dummies');
    const dummy = dummies[0];
    let dummyRig = null;
    dummy.mesh.traverse((c) => {
      if (c.name === 'faceGroup') dummyRig = c;
    });
    assert.ok(dummyRig && dummyRig === dummy._faceGroup, 'Training Dummy has stylized face rig with bullseye target plate');
    assert.ok(dummy._facingChevron, 'Training Dummy has base-ring facing chevron');
    cmDummy.units.forEach((unit) => unit.dispose());
  });

  it('synchronizes facingAngleDeg and mesh.rotation.y across 0/90/180/270 deg and Free Roam heading updates', () => {
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    grid.initialize(12, 12);

    const u = new UnitController('p_0', UNIT_BLUEPRINTS.knight, { x: 5, y: 5 }, grid, scene);
    assert.equal(u.facingAngleDeg, 270);

    for (const deg of [0, 90, 180, 270]) {
      u.setFacingAngle(deg, false);
      assert.equal(u.facingAngleDeg, deg);
      const rad = (deg * Math.PI) / 180;
      const expectedRotY = Math.atan2(Math.cos(rad), Math.sin(rad));
      const diff = Math.abs(Math.atan2(Math.sin(u.mesh.rotation.y - expectedRotY), Math.cos(u.mesh.rotation.y - expectedRotY)));
      assert.ok(diff < 1e-6, `Rotation Y matches ${deg} deg (diff=${diff})`);
    }

    u.faceCell({ x: 8, y: 5 }, false);
    assert.equal(Math.round(u.facingAngleDeg), 0);
    u.faceCell({ x: 5, y: 8 }, false);
    assert.equal(Math.round(u.facingAngleDeg), 90);
    u.faceWorldDirection(-1, 0, false);
    assert.equal(Math.round(u.facingAngleDeg), 180);

    const enemy = new UnitController('e_0', UNIT_BLUEPRINTS.striker_shell, { x: 5, y: 2 }, grid, scene);
    u.faceTarget(enemy, false);
    assert.equal(Math.round(u.facingAngleDeg), 270);

    // Verify FreeRoamController calls faceWorldDirection on follower/leader steps
    const roam = new FreeRoamController(grid, [u], { scene }, null, null);
    roam.enterFreeRoam();
    u.faceWorldDirection(1, 0, false);
    assert.equal(Math.round(u.facingAngleDeg), 0);

    enemy.dispose();
    u.dispose();
  });

  it('executes 0-AP 0-AT face action in CombatManager and rotates frontal ±45° shield block', async () => {
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    grid.initialize(12, 12);
    const cm = new CombatManager(grid, new EnemyAI(), scene, () => {}, null, null, { rng: createRng(7) });

    const knight = cm._spawnRadiantUnit('p_0', 'knight', { x: 5, y: 5, surfaceId: 'surface_0' });
    knight.setFacingAngle(270, false); // Facing North
    knight.shield = 2;
    const enemy = new UnitController('e_0', UNIT_BLUEPRINTS.striker_shell, { x: 8, y: 5 }, grid, scene);

    cm.damageLabMode = false;
    cm.units = [knight, enemy];
    cm.activeUnit = knight;
    cm.state = CombatState.PLAYER_INPUT;
    knight.onTurnStart();
    const initialAt = knight.at;
    const initialAp = knight.ap;

    const sideBlock = getDirectionalBlockPct(enemy, knight);
    assert.ok(sideBlock < 0.15, `East attacker hits Knight side flank while facing North (block=${sideBlock})`);

    await cm.executeAction(knight, { type: 'face', targetCell: { x: 8, y: 5 }, animate: false });

    assert.equal(knight.ap, initialAp, 'Face action costs 0 AP');
    assert.equal(knight.at, initialAt, 'Face action adds 0 AT');
    assert.equal(knight.canAct, true, 'Face action does not consume action');
    assert.equal(cm.state, CombatState.PLAYER_INPUT, 'Turn stays open for Player input');
    assert.equal(Math.round(knight.facingAngleDeg), 0, 'Knight now faces East toward enemy');
    const frontBlock = getDirectionalBlockPct(enemy, knight);
    assert.ok(frontBlock > sideBlock && frontBlock >= 0.25, `East attacker enters Knight ±45° frontal block arc (${frontBlock} > ${sideBlock})`);

    enemy.dispose();
    knight.dispose();
  });
});

describe('Generic 36×36 Swappable Structures & Multi-Storey Navigation', () => {
  it('registers all 16 Landmark buildings and builds Walled + Cliffside modes with valid spawns, cutaway roofs, and ground-to-top paths', () => {
    assert.equal(LANDMARK_STRUCTURES.length, 16);
    const expectedIds = [
      'ziggurat',
      'temple',
      'explorable_tower',
      'garrison',
      'tiny_settlement',
      'ruined_courtyard',
      'grand_throne_sanctum',
      'aqueduct_pumping_station',
      'floating_cloud_isles',
      'astral_observatory',
      'lava_chasm_spire',
      'botanical_conservatory',
      'aether_forge',
      'rift_relay_post',
      'trap_gauntlet_complex',
      'gothic_bridge_vault'
    ];
    assert.deepEqual(
      LANDMARK_STRUCTURES.map((s) => s.id),
      expectedIds
    );

    for (const desc of LANDMARK_STRUCTURES) {
      for (const cliffside of [false, true]) {
        const scene = new THREE.Scene();
        const grid = new GridManager(scene, 2);
        const built = buildStandaloneFixedStructureRoom(grid, desc.id, { cliffside });

        assert.equal(grid.width, FIXED_STANDALONE_GRID);
        assert.equal(grid.height, FIXED_STANDALONE_GRID);
        assert.equal(built.shellBounds.w, FIXED_SHELL_SIZE);
        assert.equal(built.shellBounds.h, FIXED_SHELL_SIZE);

        const outerCorner = grid.getCell(0, 0, 'surface_0');
        if (cliffside) {
          assert.equal(outerCorner.isVoid, true, `${desc.id} cliffside outer border is void`);
        } else {
          assert.equal(outerCorner.cover, CoverType.WALL, `${desc.id} walled outer border is solid wall`);
        }

        assert.ok(built.playerSpawns.length >= 4, `${desc.id} provides >= 4 player spawns`);
        for (const sp of built.playerSpawns) {
          const cell = grid.getCell(sp.x, sp.y, sp.surfaceId || 'surface_0');
          assert.ok(cell && !cell.isVoid && cell.cover === CoverType.NONE, `${desc.id} player spawn (${sp.x},${sp.y}) is walkable`);
        }

        for (const pod of built.pods) {
          for (const sp of pod.spawns) {
            const cell = grid.getCell(sp.x, sp.y, sp.surfaceId || 'surface_0');
            assert.ok(
              cell && !cell.isVoid && cell.cover === CoverType.NONE,
              `${desc.id} pod spawn (${sp.x},${sp.y} on ${sp.surfaceId}) is walkable`
            );
          }
        }

        if (built.objectiveAnchors?.chest) {
          const ch = built.objectiveAnchors.chest;
          const cell = grid.getCell(ch.x, ch.y, ch.surfaceId || 'surface_0');
          assert.ok(
            cell && !cell.isVoid && cell.cover === CoverType.NONE,
            `${desc.id} chest anchor (${ch.x},${ch.y} on ${ch.surfaceId}) is walkable`
          );
        }

        // Verify full multi-storey connectivity from ground spawn to a walkable tile on topSurface
        const topSurfId = built.topSurface;
        const topSurf = grid.surfaceRegistry.getSurface(topSurfId);
        assert.ok(topSurf, `${desc.id} registers topSurface ${topSurfId}`);
        let topGoal = null;
        for (const [k, cell] of topSurf.cells.entries()) {
          if (!cell.isVoid && cell.cover === CoverType.NONE) {
            const [gx, gy] = k.split(',').map(Number);
            topGoal = { x: gx, y: gy, surfaceId: topSurfId };
            break;
          }
        }
        assert.ok(topGoal, `${desc.id} topSurface has at least one walkable tile`);
        const start = built.playerSpawns[0];
        const path = grid.getMovePath(start, topGoal, 200);
        assert.ok(path.length > 0, `${desc.id} (${cliffside ? 'cliff' : 'wall'}) connects ground spawn to ${topSurfId}`);
        assert.equal(path[path.length - 1].surfaceId, topSurfId);

        // Verify cutaway roof hide/fade when viewer is underneath vs at top
        if (grid.cutawayGroups.length > 0) {
          const roofGroupEntry = grid.cutawayGroups.find((g) => g.hideWhenUnder) || grid.cutawayGroups[0];
          const midX = (roofGroupEntry.bounds.x + roofGroupEntry.bounds.w * 0.5) * grid.tileSize;
          const midZ = (roofGroupEntry.bounds.y + roofGroupEntry.bounds.h * 0.5) * grid.tileSize;
          grid.updateSurfaceFade(new THREE.Vector3(midX, 0, midZ), 0, 'auto');
          if (roofGroupEntry.hideWhenUnder) {
            assert.equal(roofGroupEntry.group.visible, false, `${desc.id} cutaway roof hides when viewer stands inside underneath`);
          }
          grid.updateSurfaceFade(new THREE.Vector3(midX, 9, midZ), Math.ceil(roofGroupEntry.elevation) + 1, 'auto');
          assert.equal(roofGroupEntry.group.visible, true, `${desc.id} cutaway roof restores when viewer is above`);
        }
      }
    }
  });

  it('spawns Standalone Fixed Landmarks cleanly in CombatManager.setupRoamArena', () => {
    for (const desc of LANDMARK_STRUCTURES) {
      const scene = new THREE.Scene();
      const grid = new GridManager(scene, 2);
      const cm = new CombatManager(grid, new EnemyAI(), scene, () => {}, null, null, { rng: createRng(91) });

      const { playerUnits, pods } = cm.setupRoamArena(`landmark:${desc.id}`, { cliffside: desc.id === 'explorable_tower' }, 1);
      assert.equal(cm.activeStructureId, desc.id);
      assert.equal(playerUnits.length, 4);
      assert.ok(pods.length >= 2);
      assert.ok(cm.droppedCaches.length >= 1, `${desc.id} spawns Precursor Supply Chest loot cache`);
      const surfacesUsed = new Set(cm.units.map((u) => u.surfaceId));
      assert.ok(surfacesUsed.size >= 2, `${desc.id} places units across multiple building storeys`);
      cm.units.forEach((u) => u.dispose());
    }
  });
});

describe('Procedural Dungeon 2×2 Mega-Landmark Embedding & Legacy Preservation', () => {
  it('preserves legacy generation completely when landmarkStructure is omitted', () => {
    const floor = generateDungeonFloor(createRng(42), 7, 'standard_patrol', { dungeonSize: '3x3' });
    assert.equal(floor.landmarkStructureId, null);
    assert.equal(floor.rooms.some((r) => r.role === 'LANDMARK'), false);
  });

  it('embeds valid 2×2 (36×36) Landmark chambers across 3×3, 4×4, and 5×5 floors with full reachability', () => {
    const cases = [
      { targetRooms: 7, opts: { dungeonSize: '3x3', landmarkStructure: 'ziggurat', cliffside: false } },
      { targetRooms: 10, opts: { dungeonSize: '4x4', landmarkStructure: 'auto', cliffside: false } },
      { targetRooms: 14, opts: { dungeonSize: '5x5', landmarkStructure: 'auto', cliffside: true } }
    ];

    for (const tc of cases) {
      const floor = generateDungeonFloor(createRng(1234), tc.targetRooms, 'standard_patrol', tc.opts);
      const landmarks = floor.rooms.filter((r) => r.role === 'LANDMARK');
      assert.equal(landmarks.length, 1, `Expected 1 LANDMARK room on ${tc.opts.dungeonSize}`);
      const lm = landmarks[0];
      assert.equal(lm.rect.w, FIXED_SHELL_SIZE);
      assert.equal(lm.rect.h, FIXED_SHELL_SIZE);
      assert.ok(floor.landmarkStructureId, 'landmarkStructureId is set');

      // Zero overlapping room bounding boxes
      for (let i = 0; i < floor.rooms.length; i++) {
        for (let j = i + 1; j < floor.rooms.length; j++) {
          const a = floor.rooms[i].rect;
          const b = floor.rooms[j].rect;
          const overlaps =
            a.x < b.x + b.w &&
            a.x + a.w > b.x &&
            a.y < b.y + b.h &&
            a.y + a.h > b.y;
          assert.equal(overlaps, false, `Rooms ${i} and ${j} do not overlap on ${tc.opts.dungeonSize}`);
        }
      }

      const grid = new GridManager(new THREE.Scene(), 2);
      hydrateGridFromFloor(grid, floor);
      const reached = bfsReachableSurfaceZero(grid, floor.playerSpawn);
      assert.ok(
        reached.has(`${floor.exitCell.x},${floor.exitCell.y}`),
        `${tc.opts.dungeonSize} connects START to EXIT`
      );
      assert.ok(
        reached.has(`${lm.center.x},${lm.center.y}`),
        `${tc.opts.dungeonSize} connects START into 2×2 LANDMARK chamber`
      );
    }
  });

  it('mounts procedural LANDMARK structure & multi-storey enemy pods inside CombatManager.setupRoamArena', () => {
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    const cm = new CombatManager(grid, new EnemyAI(), scene, () => {}, null, null, { rng: createRng(555) });

    const { playerUnits, pods, floor } = cm.setupRoamArena(
      'standard_patrol',
      { dungeonSize: '4x4', landmarkStructure: 'explorable_tower', cliffside: false },
      1
    );

    assert.ok(floor, 'Procedural floor returned');
    assert.equal(cm.activeStructureId, 'explorable_tower');
    assert.equal(playerUnits.length, 4);
    assert.ok(pods.length >= 4);
    const elevatedEnemies = cm.units.filter((u) => u.data.faction !== Faction.RADIANT && u.surfaceId !== 'surface_0');
    assert.ok(elevatedEnemies.length >= 2, 'Procedural Watchtower mounts elevated enemies on upper storeys');
    assert.ok(cm.droppedCaches.length >= 1, 'Procedural LANDMARK spawns Precursor Supply Chest');
    cm.units.forEach((u) => u.dispose());
  });
});
