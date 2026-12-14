import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GridManager, CoverType } from '../src/battle/gridManager.js';
import { NavWorld3D } from '../src/dungeon/navWorld3D.js';
import { CombatManager, CombatState } from '../src/battle/combatManager.js';
import { EnemyAI } from '../src/battle/enemyAI.js';
import { UnitController } from '../src/battle/unitController.js';
import { UNIT_BLUEPRINTS, Faction } from '../src/data/units.js';
import { BASIC_ATTACKS } from '../src/data/basicAttacks.js';
import { StatusType } from '../src/data/statuses.js';
import { calculateDirectionalAttackPreview } from '../src/battle/damageCalculator.js';
import {
  CLASS_ULTIMATES,
  classifyAttackArc,
  getDirectionalBlockPct,
  shouldShowDirectionalAimIndicator
} from '../src/battle/directionalCombat.js';
import {
  GameMode,
  createHazardZoneContract,
  isSegmentBlockedByCoverOrSmoke,
  resolveContinuousUnitCollision,
  buildGameStateContract
} from '../src/battle/contracts.js';
import { FreeRoamController } from '../src/roam/freeRoamController.js';
import { PatrolManager, canEnemySeePlayer } from '../src/roam/patrolManager.js';
import { LANDMARK_STRUCTURES } from '../src/dungeon/structures/structureRegistry.js';

function createArena(width = 16, height = 16) {
  const scene = new THREE.Scene();
  const grid = new GridManager(scene, 2);
  grid.initialize(width, height);
  const cm = new CombatManager(grid, new EnemyAI(), scene, () => {});
  cm.state = CombatState.PLAYER_INPUT;
  cm.syncCoverAnchors();
  return { scene, grid, cm };
}

describe('Gridless Stealth-to-Tactical Combat Contract', () => {
  it('enforces Pure-Action 2 AP, 0-AP meter move with terrain slowdown, 1 RXN, and 1-AP Take Cover brace snap', async () => {
    const { scene, grid, cm } = createArena(16, 16);
    grid.setCover(6, 5, CoverType.FULL);
    cm.syncCoverAnchors();

    const knight = new UnitController('p0', UNIT_BLUEPRINTS.knight, { x: 5, y: 5 }, grid, scene);
    cm.units.push(knight);
    cm.activeUnit = knight;
    knight.onTurnStart();

    assert.equal(knight.ap, 2, 'Turn starts with Pure-Action 2 AP');
    assert.equal(knight.reactionCharges, 1, '1 RXN refreshes on turn start');
    assert.ok(knight.getMaxMoveMeters() >= 8.0, 'Base maxMoveMeters is at least 8.0m');

    // Continuous 0-AP movement preserves full 2 AP
    const dest = grid.gridToWorld(5, 6, 0.9, 'surface_0');
    await cm.executeAction(knight, {
      type: 'move',
      worldDestination: { x: dest.x, y: dest.y, z: dest.z },
      surfaceId: 'surface_0'
    });
    assert.equal(knight.ap, 2, 'Moving in meters consumes 0 AP');
    assert.equal(knight.hasMovedThisTurn, true);

    // Terrain zone slows meter allowance
    const baseMax = knight.getMaxMoveMeters();
    await cm.spawnHazardZone({
      shape: 'CIRCLE',
      layer: 'L0',
      element: 'MUD',
      origin: { x: dest.x, y: 0, z: dest.z },
      radiusMeters: 3.0,
      volatility: 0,
      turnsRemaining: 2
    });
    assert.ok(knight.getMaxMoveMeters(cm.hazardZones) < baseMax, 'MUD slows maxMoveMeters');

    // Take Cover snaps to nearest CoverAnchorNode within 2.5m for 1 AP and Braces
    knight.onTurnStart();
    await cm.executeAction(knight, { type: 'take_cover' });
    assert.equal(knight.ap, 1, 'Take Cover costs 1 AP leaving 1 AP');
    assert.equal(knight.coverState.isBraced, true, 'Unit is Braced after Take Cover');
    assert.equal(knight.hasStatus(StatusType.BRACED), true);
  });

  it('guarantees 100% hit (zero miss/graze) with 60°/135° block arcs, Stagger 0% override, and 100% block Posture/RXN friction', async () => {
    const { scene, grid, cm } = createArena(14, 14);
    const attacker = new UnitController('p0', UNIT_BLUEPRINTS.knight, { x: 8, y: 5 }, grid, scene);
    const defender = new UnitController('e0', UNIT_BLUEPRINTS.striker_shell, { x: 5, y: 5 }, grid, scene);
    cm.units.push(attacker, defender);
    cm.activeUnit = attacker;

    // Defender faces East (+X, 0 deg) with Tower Shield, armor, shield, and Braced state
    defender.setFacingAngle(0, false);
    defender.evasion = 65;
    defender.armor = 4;
    defender.shield = 4;
    defender.loadout = { offHandId: 'tower_shield' };
    defender.coverState = { inCover: true, coverType: 'HIGH', isBraced: true };
    defender.addStatus(StatusType.BRACED, 2, 0, defender);

    const preview = calculateDirectionalAttackPreview(attacker, defender, grid);
    assert.equal(preview.hitChance, 100, '360° Free-Aim attacks guarantee 100% hit with zero miss/graze');
    assert.equal(preview.grazeChance ?? 0, 0);

    // Front arc <= 60 deg -> 100% block
    const frontArc = classifyAttackArc(attacker.mesh.position, defender);
    assert.equal(frontArc.arc, 'FRONT');
    const frontBlk = getDirectionalBlockPct(attacker, defender);
    assert.equal(frontBlk, 1.0, 'Braced heavy shield front arc reaches 100% block');

    // Flank arc (60 < Δθ <= 135) -> reduced block (<= 40%)
    const flankerPos = grid.gridToWorld(5, 8, 0.9, 'surface_0');
    const flankArc = classifyAttackArc(flankerPos, defender);
    assert.equal(flankArc.arc, 'FLANK');
    const flankBlk = getDirectionalBlockPct({ mesh: { position: flankerPos } }, defender);
    assert.ok(flankBlk > 0 && flankBlk <= 0.4, `Flank block ${flankBlk} is <= 40%`);

    // Rear arc (> 135 deg) -> 0% shield block
    const rearPos = grid.gridToWorld(2, 5, 0.9, 'surface_0');
    const rearArc = classifyAttackArc(rearPos, defender);
    assert.equal(rearArc.arc, 'REAR');
    assert.equal(getDirectionalBlockPct({ mesh: { position: rearPos } }, defender), 0, 'Rear arc bypasses block (0%)');

    // 100% block strike deals 0 HP damage but accumulates upward Posture and triggers Focus/RXN friction
    attacker.onTurnStart();
    attacker.focus = 3;
    const hpBefore = defender.hp + defender.shield;
    await cm._resolveAttack(attacker, defender, {
      ...BASIC_ATTACKS.blade_strike,
      isProjectile: false,
      focusFriction: 1
    });
    assert.equal(defender.hp + defender.shield, hpBefore, '100% block prevents HP/Shield damage');
    assert.ok(defender.posture > 0, 'Posture damage accumulates upward even on 100% block');

    // Stagger drops block mitigation to 0%
    defender.posture = 0;
    defender.takePostureDamage(defender.maxPosture);
    assert.equal(defender.isStaggered, true);
    assert.equal(getDirectionalBlockPct(attacker, defender), 0, 'Staggered defender drops to 0% block');
  });

  it('executes all 6 Class Ultimates with exact mechanics and unlimited encounter casts gated by CD/Exhaustion/Stagger', async () => {
    const { scene, grid, cm } = createArena(20, 20);
    const paladin = new UnitController('p_pal', UNIT_BLUEPRINTS.knight, { x: 4, y: 10 }, grid, scene);
    const pyro = new UnitController('p_pyr', UNIT_BLUEPRINTS.pyromancer, { x: 4, y: 10 }, grid, scene);
    const litho = new UnitController('p_lit', UNIT_BLUEPRINTS.lithomancer, { x: 8, y: 10 }, grid, scene);
    const illu = new UnitController('p_ill', UNIT_BLUEPRINTS.illusionist, { x: 4, y: 10 }, grid, scene);
    const path = new UnitController('p_ran', UNIT_BLUEPRINTS.ranger, { x: 4, y: 10 }, grid, scene);
    const temp = new UnitController('p_sto', UNIT_BLUEPRINTS.stormcaller, { x: 4, y: 10 }, grid, scene);

    const stdEnemy = new UnitController('e_std', UNIT_BLUEPRINTS.striker_shell, { x: 7, y: 10 }, grid, scene);
    const rearEnemy = new UnitController('e_rear', UNIT_BLUEPRINTS.aether_fusilier, { x: 10, y: 10 }, grid, scene);
    const bossEnemy = new UnitController('e_boss', UNIT_BLUEPRINTS.archon_vessel, { x: 11, y: 10 }, grid, scene);
    bossEnemy.data = { ...bossEnemy.data, isBoss: true };
    grid.setCover(6, 10, CoverType.HALF);
    cm.units.push(paladin, stdEnemy, rearEnemy, bossEnemy);
    cm.timeline = cm.units.map((u, idx) => ({ kind: 'unit', ref: u, at: 10 + idx * 5 }));

    const readyUlt = (u) => {
      u.onTurnStart();
      u.overdrive = 100;
      u.focus = 5;
      u.ap = 2;
      u.isStaggered = false;
      u.overdriveExhaustionTurns = 0;
      u.cooldowns.delete(CLASS_ULTIMATES[u.data.archetype].id);
    };

    // Stagger blocks casting
    readyUlt(paladin);
    paladin.isStaggered = true;
    assert.equal(paladin.canUseUltimate(Infinity), false, 'Cannot cast Ultimate while staggered');
    paladin.isStaggered = false;

    // 1a. Paladin Vertical Cleave ignores low cover and casts cleanly; unlimited live cap allows repeat cast after CD
    readyUlt(paladin);
    const targetEast = grid.gridToWorld(9, 10, 0.9, 'surface_0');
    await cm._executeUltimate(paladin, { aimAngleDeg: 0, targetWorld: targetEast, ultimateMode: 'VERTICAL' });
    assert.equal(paladin.overdrive, 0, 'Ultimate resets overdrive to 0%');
    assert.equal(paladin.ap, 0, 'Ultimate costs 2 AP');
    assert.equal(paladin.focus, 3, 'Ultimate costs 2 Focus');
    assert.equal(paladin.cooldowns.get(CLASS_ULTIMATES.knight.id), 4, '4-turn cooldown applied');
    assert.equal(paladin.overdriveExhaustionTurns, 1, '1-turn exhaustion applied');
    assert.equal(paladin.canUseUltimate(Infinity), false, 'CD/Exhaustion blocks immediate recast');

    // Clear CD/exhaustion + recharge OD/Focus -> 2nd cast in same encounter succeeds!
    readyUlt(paladin);
    stdEnemy.hp = 1;
    stdEnemy.shield = 0;
    await cm._executeUltimate(paladin, { aimAngleDeg: 0, targetWorld: targetEast, ultimateMode: 'HORIZONTAL' });
    assert.ok(paladin.ap >= 1, 'Paladin Horizontal Sweep takedown refunds 1 AP');

    // 2. Pyromancer shatters low cover and injects +50 Volatility / ignites OIL -> WILDFIRE
    stdEnemy.hp = 80;
    cm.units.push(pyro);
    readyUlt(pyro);
    grid.setCover(8, 10, CoverType.HALF);
    await cm.spawnHazardZone({
      shape: 'CIRCLE',
      layer: 'L0',
      element: 'OIL',
      origin: targetEast,
      radiusMeters: 3.5,
      volatility: 60,
      turnsRemaining: 3
    });
    await cm._executeUltimate(pyro, { aimAngleDeg: 0, targetWorld: targetEast });
    assert.equal(grid.getCell(8, 10).cover, CoverType.NONE, 'Pyromancer Bijuu-Dama shatters Low Cover');
    assert.ok(
      cm.hazardZones.some((z) => z.element === 'SCORCHED_EARTH' || z.element === 'WILDFIRE'),
      'Pyromancer ignites Oil / triggers +50 Volatility Rupture leaving Scorched Earth'
    );

    // 3. Lithomancer Hoarah Loux Seismic Sundering knocks unbraced PRONE and creates ROUGH_TERRAIN
    cm.clearHazardZones?.();
    cm.units.push(litho);
    readyUlt(litho);
    stdEnemy.coverState = { inCover: false, isBraced: false };
    stdEnemy.removeStatus?.(StatusType.BRACED);
    stdEnemy.hp = 80;
    await cm._executeUltimate(litho, { aimAngleDeg: 0, targetWorld: grid.gridToWorld(10, 10, 0.9, 'surface_0') });
    assert.equal(stdEnemy.hasStatus(StatusType.PRONE), true, 'Unbraced enemy knocked PRONE');
    assert.ok(cm.hazardZones.some((z) => z.element === 'ROUGH_TERRAIN'), 'Creates ROUGH_TERRAIN zone');

    // 4. Illusionist Detonating Singularity pulls enemies and hazards inward
    cm.units.push(illu);
    readyUlt(illu);
    const outerHzPos = grid.gridToWorld(9, 10, 0.9, 'surface_0');
    const pullRes = await cm.spawnHazardZone({
      id: 'pull_hz',
      shape: 'CIRCLE',
      layer: 'L0',
      element: 'ACID',
      origin: { ...outerHzPos },
      radiusMeters: 2.0,
      volatility: 10,
      turnsRemaining: 3
    });
    const singTarget = grid.gridToWorld(9, 10, 0.9, 'surface_0');
    await cm._executeUltimate(illu, { aimAngleDeg: 0, targetWorld: singTarget });
    assert.ok(pullRes.hazard.origin.x < outerHzPos.x, 'Singularity compresses nearby hazards inward');

    // 5. Pathfinder Chrono-Snare skips standard enemy turn and delays Boss AT + -1 AP + Immobilized
    cm.units.push(path);
    readyUlt(path);
    stdEnemy.skipNextTurn = false;
    stdEnemy.loadout = null;
    stdEnemy.armor = 0;
    stdEnemy.shield = 0;
    stdEnemy.coverState = { inCover: false, isBraced: false };
    await cm._executeUltimate(path, { aimAngleDeg: 0, targetWorld: stdEnemy.mesh.position });
    assert.equal(stdEnemy.skipNextTurn, true, 'Standard foe marked to skip upcoming turn');

    readyUlt(path);
    await bossEnemy.moveToWorldPosition(grid.gridToWorld(9, 13, 0.9, 'surface_0'), 'surface_0', grid);
    const bossEntry = cm.timeline.find((e) => e.ref === bossEnemy);
    const atBefore = bossEntry.at;
    bossEnemy.hp = 120;
    bossEnemy.loadout = null;
    bossEnemy.armor = 0;
    bossEnemy.shield = 0;
    const bossAngleDeg = ((Math.atan2(bossEnemy.mesh.position.z - path.mesh.position.z, bossEnemy.mesh.position.x - path.mesh.position.x) * 180) / Math.PI + 360) % 360;
    await cm._executeUltimate(path, { aimAngleDeg: bossAngleDeg, targetWorld: bossEnemy.mesh.position });
    assert.ok(bossEntry.at >= atBefore + 40, 'Boss receives +40 AT delay');
    assert.ok(bossEnemy.nextTurnApPenalty >= 1, 'Boss receives -1 AP penalty');
    assert.equal(bossEnemy.hasStatus(StatusType.IMMOBILIZED), true, 'Boss receives Immobilized');

    // 6. Tempest Caller Storm-Beam pierces blockers and electrifies WATER/STEAM
    cm.units.push(temp);
    readyUlt(temp);
    stdEnemy.hp = 80;
    stdEnemy.shield = 0;
    await stdEnemy.moveToWorldPosition(grid.gridToWorld(7, 10, 0.9, 'surface_0'), 'surface_0', grid);
    rearEnemy.hp = 80;
    rearEnemy.shield = 0;
    await rearEnemy.moveToWorldPosition(grid.gridToWorld(10, 10, 0.9, 'surface_0'), 'surface_0', grid);
    const waterWorld = grid.gridToWorld(8, 10, 0.9, 'surface_0');
    await cm.spawnHazardZone({
      shape: 'CIRCLE',
      layer: 'L0',
      element: 'WATER',
      origin: waterWorld,
      radiusMeters: 3.0,
      volatility: 10,
      turnsRemaining: 3
    });
    const rearHpBefore = rearEnemy.hp;
    await cm._executeUltimate(temp, { aimAngleDeg: 0, targetWorld: rearEnemy.mesh.position });
    assert.ok(rearEnemy.hp < rearHpBefore, 'Storm-Beam pierces blocking units to damage behind them');
    assert.ok(cm.hazardZones.some((z) => z.element === 'ELECTRIFIED'), 'Storm-Beam electrifies WATER zone');
  });

  it('triggers Volatility Rupture shockwave at >=100, breaking cover and leaving SCORCHED_EARTH', async () => {
    const { scene, grid, cm } = createArena(14, 14);
    const center = grid.gridToWorld(6, 6, 0, 'surface_0');
    grid.setCover(6, 6, CoverType.HALF);
    const unit = new UnitController('e0', UNIT_BLUEPRINTS.striker_shell, { x: 6, y: 6 }, grid, scene);
    cm.units.push(unit);

    await cm.spawnHazardZone({
      shape: 'CIRCLE',
      layer: 'L0',
      element: 'OIL',
      origin: center,
      radiusMeters: 3.0,
      volatility: 60,
      turnsRemaining: 3
    });
    const res = await cm.spawnHazardZone({
      shape: 'CIRCLE',
      layer: 'L0',
      element: 'FIRE',
      origin: center,
      radiusMeters: 3.0,
      volatility: 50,
      turnsRemaining: 3
    });
    assert.equal(res.ruptured, true, 'Overlapping volatility >= 100 triggers Rupture');
    assert.equal(grid.getCell(6, 6).cover, CoverType.NONE, 'Rupture breaks nearby cover');
    assert.equal(cm.hazardZones.some((z) => z.element === 'SCORCHED_EARTH'), true, 'Leaves SCORCHED_EARTH L0 hazard');
    assert.equal(cm.hazardZones.some((z) => z.element === 'OIL' || z.element === 'WILDFIRE'), false, 'Clears ruptured core hazards');
  });

  it('enforces Single-Scout Stealth, 1-4 swap gating at suspicion < 100, HIGH cover + L2 Smoke occlusion, and materialization', () => {
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    grid.initialize(16, 16);

    const p0 = new UnitController('p0', UNIT_BLUEPRINTS.knight, { x: 2, y: 8 }, grid, scene);
    const p1 = new UnitController('p1', UNIT_BLUEPRINTS.ranger, { x: 3, y: 8 }, grid, scene);
    const p2 = new UnitController('p2', UNIT_BLUEPRINTS.pyromancer, { x: 2, y: 9 }, grid, scene);
    const p3 = new UnitController('p3', UNIT_BLUEPRINTS.lithomancer, { x: 3, y: 9 }, grid, scene);

    const freeRoam = new FreeRoamController(grid, [p0, p1, p2, p3], { scene }, null, () => {});
    freeRoam.enterFreeRoam({ isTownHub: false, singleScout: true });

    assert.equal(freeRoam.activeScout, p0);
    assert.equal(p0.isHiddenInReserve, false);
    assert.equal(p1.isHiddenInReserve, true);
    assert.equal(p2.isHiddenInReserve, true);
    assert.equal(p3.isHiddenInReserve, true);

    // Swap allowed when suspicion < 100, preserves coordinates
    const prevPos = { x: p0.mesh.position.x, z: p0.mesh.position.z };
    const swapped = freeRoam.swapActiveScout(1, 45);
    assert.equal(swapped, true);
    assert.equal(freeRoam.activeScout, p1);
    assert.equal(p0.isHiddenInReserve, true);
    assert.equal(p1.isHiddenInReserve, false);
    assert.ok(Math.hypot(p1.mesh.position.x - prevPos.x, p1.mesh.position.z - prevPos.z) < 0.05);

    // Swap blocked at suspicion 100
    assert.equal(freeRoam.swapActiveScout(2, 100), false, 'Cannot swap scout once suspicion reaches 100%');

    // Vision occlusion by HIGH (FULL) cover and L2 SMOKE
    const fromPt = grid.gridToWorld(2, 8, 0.9, 'surface_0');
    const toPt = grid.gridToWorld(8, 8, 0.9, 'surface_0');
    assert.equal(isSegmentBlockedByCoverOrSmoke(fromPt, toPt, grid, []), false);

    grid.setCover(5, 8, CoverType.HALF);
    assert.equal(isSegmentBlockedByCoverOrSmoke(fromPt, toPt, grid, []), false, 'LOW cover does not block vision cone');

    grid.setCover(5, 8, CoverType.FULL);
    assert.equal(isSegmentBlockedByCoverOrSmoke(fromPt, toPt, grid, []), true, 'HIGH (FULL) cover blocks vision cone');

    grid.setCover(5, 8, CoverType.NONE);
    const smokeHz = createHazardZoneContract({
      shape: 'CIRCLE',
      layer: 'L2',
      element: 'SMOKE',
      origin: grid.gridToWorld(5, 8, 0, 'surface_0'),
      radiusMeters: 2.2
    });
    assert.equal(isSegmentBlockedByCoverOrSmoke(fromPt, toPt, grid, [smokeHz]), true, 'L2 SMOKE blocks vision cone');

    // Squad materialization places all 3 reserve allies without overlaps
    const materialized = freeRoam.materializeSquadAroundScout(grid);
    assert.equal(materialized.length, 4);
    for (let i = 0; i < materialized.length; i++) {
      assert.equal(materialized[i].isHiddenInReserve, false);
      for (let j = i + 1; j < materialized.length; j++) {
        const d = Math.hypot(
          materialized[i].mesh.position.x - materialized[j].mesh.position.x,
          materialized[i].mesh.position.z - materialized[j].mesh.position.z
        );
        assert.ok(d >= 0.75, 'Materialized squadmates do not overlap');
      }
    }

    // Verify PatrolManager occlusion helper integration & resolveContinuousUnitCollision
    const pm = new PatrolManager(grid, scene);
    assert.ok(pm);
    const enemy = new UnitController('e0', UNIT_BLUEPRINTS.striker_shell, { x: 8, y: 8 }, grid, scene);
    enemy.setFacingAngle(180, false);
    grid.combatHazardZones = [smokeHz];
    assert.equal(canEnemySeePlayer(enemy, p1, grid, Math.PI).visible, false, 'PatrolManager respects L2 SMOKE occlusion');
    const resolved = resolveContinuousUnitCollision(p1.mesh.position, 0.45, [enemy], grid);
    assert.ok(Number.isFinite(resolved.x) && Number.isFinite(resolved.z));
  });

  it('spawns ruined_courtyard with initial L0/L2 hazards and CoverAnchorNodes alongside all 16 Landmarks', () => {
    assert.equal(LANDMARK_STRUCTURES.length, 16);
    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    const cm = new CombatManager(grid, new EnemyAI(), scene, () => {});
    const { playerUnits, pods } = cm.setupRoamArena('ruined_courtyard', {}, 1);

    assert.equal(playerUnits.length, 4);
    assert.ok(pods.length >= 2);
    assert.ok(cm.coverAnchors.length > 0, 'CoverAnchorNodes populated from grid covers');
    assert.ok(cm.hazardZones.length >= 2, 'ruined_courtyard spawns with initial L0/L2 hazards');

    for (const u of playerUnits) {
      assert.ok(u._faceGroup, `${u.data.name} retains _faceGroup facing indicator`);
    }

    const contract = buildGameStateContract(cm, { mode: GameMode.FREE_EXPLORE, activeScout: playerUnits[0] }, false);
    assert.equal(contract.mode, GameMode.FREE_EXPLORE);
    assert.equal(contract.squadIds.length, 4);
    assert.equal(contract.activeScoutId, playerUnits[0].id);
  });
});

describe('Pure Gridless NavWorld3D Stitched Floor Combat, AI & Bridge Collapse', () => {
  it('runs stitched 3D dungeon arena, Key->Aether Seal->Exit progression, Room Discovery, and EnemyAI on NavWorld3D', async () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);
    const ai = new EnemyAI();
    const cm = new CombatManager(world, ai, scene, () => {}, { reset: () => {}, spawnImpact: () => {}, spawnBolt: () => {} });

    const res = cm.setupRoamArena('dungeon_floor', { dungeonSize: '4x4', elevVariance: 4, seed: 777 }, 1);
    assert.equal(res.isShowcaseFloor, true);
    assert.equal(res.playerUnits.length, 4);
    assert.ok(cm.pods.length >= 2);
    assert.ok(cm.coverAnchors.length > 0);
    assert.equal(world.fogEnabled, true);

    const startRoom = res.floor.rooms.find((r) => r.role === 'START');
    assert.equal(startRoom.discovered, true);
    const enemiesInStart = cm.units.filter((u) => {
      if (u.data.faction !== Faction.MAGITECH_AI) return false;
      const rm = world.getRoomAtWorldPos(u.mesh.position);
      return rm?.id === startRoom.id;
    });
    assert.equal(enemiesInStart.length, 0, 'No enemy unit may spawn inside START sanctuary room');

    // Aether Seal blocks path to EXIT before claiming Keys
    assert.equal(cm.dungeonState.sealBroken, false);
    assert.equal(world.findNavPath(res.floor.playerSpawn, res.floor.exitPos).reachable, false);

    // Move scout to each KEY terminal & claim via checkFreeRoamWorldInteractions
    const scout = res.playerUnits[0];
    const keyTerms = res.floor.terminals.filter((t) => t.kind === 'KEY');
    assert.equal(keyTerms.length, 2);
    for (const kt of keyTerms) {
      scout.mesh.position.set(kt.pos.x, kt.pos.y + 0.9, kt.pos.z);
      const tickRes = cm.checkFreeRoamWorldInteractions(scout);
      assert.equal(tickRes.claimedAny, true);
    }

    assert.equal(cm.dungeonState.keys, 2);
    assert.equal(cm.dungeonState.sealBroken, true);
    assert.equal(
      world.findNavPath(res.floor.playerSpawn, res.floor.exitPos).reachable,
      true,
      'Unsealing opens 3D A* path to EXIT'
    );

    // Reaching EXIT returns reachedExit: true
    scout.mesh.position.set(res.floor.exitPos.x, res.floor.exitPos.y + 0.9, res.floor.exitPos.z);
    assert.equal(cm.checkFreeRoamWorldInteractions(scout).reachedExit, true);

    // Verify EnemyAI chooses valid actions on NavWorld3D without touching grid tiles
    const enemy = cm.pods[0].enemies[0];
    const act = ai.chooseAction(enemy, cm.units, world);
    assert.ok(['move', 'basic_attack', 'skill', 'wait'].includes(act.type), `Invalid AI action: ${act?.type}`);
  });

  it('resolves high-ground bonus, Volatility Rupture obstacle shatter & fragile bridge collapse with cut-edge safety, piercing indicator gating, and Damage Lab isolation', async () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);
    const cm = new CombatManager(world, new EnemyAI(), scene, () => {}, {
      reset: () => {},
      spawnImpact: () => {},
      spawnBolt: () => {},
      spawnShockwave: () => {}
    });

    const roomRes = cm.setupRoamArena('preview:room25', { seed: 303 }, 1);
    assert.ok(cm.hazardZones.length >= 2, 'room25 auto-seeds reactive acid hazards');

    // High ground bonus check (+4m tier over +0m tier)
    const knight = roomRes.playerUnits[0];
    knight.mesh.position.set(0, 4.9, 0);
    const lowPos = { x: 0, y: 0, z: -6 };
    assert.ok(world.getElevationAimBonus3D(knight.mesh.position, lowPos) >= 15);

    // Build controlled fragile bridge + cut-edge bridge + LOW obstacle for rupture test
    const brFragile = { id: 'test_frag', x1: -6, z1: 0, x2: 6, z2: 0, y: 0, width: 3.0, isFragile: true, isCutEdge: false, intact: true };
    const brCut = { id: 'test_cut', x1: 16, z1: 0, x2: 26, z2: 0, y: 0, width: 3.0, isFragile: true, isCutEdge: true, intact: true };
    world.bridges.push(brFragile, brCut);
    world.bridgeById.set(brFragile.id, brFragile);
    world.bridgeById.set(brCut.id, brCut);
    const lowOb = world.registerObstacle(0, 2.2, 0.8, 0.8, 0, 1.3, { tier: 'LOW', destructible: true });
    world.decks.push({ x: -9, y: 0, z: 0, w: 8, d: 8, roomId: 0 });
    const victim = roomRes.pods[0].enemies[0];
    const hpBefore = victim.hp;
    victim.mesh.position.set(0, 0.9, 0); // standing right on fragile non-cut bridge

    await cm.triggerVolatilityRupture({ x: 0, y: 0, z: 0 }, knight, 'FIRE');
    assert.equal(lowOb.destroyed, true, 'LOW cover shattered by Volatility Rupture');
    assert.equal(brFragile.intact, false, 'Fragile secondary bridge collapses under Volatility Rupture');
    assert.equal(brCut.intact, true, 'Cut-edge fragile bridge refuses total collapse to prevent soft-locks');
    assert.ok(victim.hp < hpBefore, `Unit on collapsed fragile bridge should take fall damage (hpBefore=${hpBefore}, hpAfter=${victim.hp})`);

    // Piercing-only directional indicator gating check
    assert.equal(shouldShowDirectionalAimIndicator({ shape: 'BEAM', stopAtFirstUnit: false, piercesUnits: true }), true);
    assert.equal(shouldShowDirectionalAimIndicator({ shape: 'SINGLE', stopAtFirstUnit: true, piercesUnits: false }), false);
    assert.equal(shouldShowDirectionalAimIndicator({ shape: 'PROJECTILE', stopAtFirstUnit: true, piercesUnits: false }), false);

    // Damage Lab remains isolated & functional on GridManager
    const labGrid = new GridManager(scene, 24, 24, 2.0);
    cm.setWorld(labGrid);
    const labRes = cm.startDamageLab('knight');
    assert.equal(cm.damageLabMode, true);
    assert.ok(labRes?.dummies?.length >= 1);
    cm.exitDamageLab();
  });

  it('reveals all engaged pod enemies, completes continuous NavWorld3D combat move/turn without stalling, and scales rooms 1.5x horizontally', async () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);
    const cm = new CombatManager(world, new EnemyAI(), scene, () => {}, {
      reset: () => {},
      spawnImpact: () => {},
      spawnBolt: () => {},
      spawnShockwave: () => {}
    });

    const res = cm.setupRoamArena('standard_patrol', { dungeonSize: '3x3', seed: 404 }, 1);
    assert.ok(res.floor.rooms[0].footprintRadius >= 36, `Expected 1.5x enlarged room footprintRadius >= 36, got ${res.floor.rooms[0].footprintRadius}`);
    assert.ok(res.floor.navCoveragePct >= 90);

    const pod = cm.pods[0];
    const striker = res.playerUnits[0];
    await cm.beginRoamEncounter({
      pod: { id: pod.id, units: pod.enemies },
      opening: 'PREEMPTIVE',
      struckEnemy: pod.enemies[0],
      striker
    });

    // All engaged pod enemies must be marked inCombat & visible in FoW
    for (const e of pod.enemies) {
      if (!e.isDead()) {
        assert.equal(e.inCombat, true);
        assert.equal(e.mesh.visible, true);
      }
    }

    const active = cm.activeUnit;
    assert.ok(active, 'Active unit assigned after beginRoamEncounter');
    const foot = { x: active.mesh.position.x, y: active.mesh.position.y - 0.9, z: active.mesh.position.z };
    const destNode = world.nodes.find((n) => {
      const d = Math.hypot(n.x - foot.x, n.z - foot.z);
      return d >= 2.2 && d <= 6.0 && Math.abs(n.y - foot.y) <= 1.2 && world.isStraightPathWalkable(foot, n, 0.45);
    });
    assert.ok(destNode, 'Found walkable NavWorld3D node for combat move');

    await cm.executeAction(active, {
      type: 'move',
      worldDestination: { x: destNode.x, y: destNode.y, z: destNode.z },
      surfaceId: 'nav3d',
      apCost: 0
    });
    assert.equal(cm.isBusy, false, 'isBusy must clear cleanly after continuous combat move');
    assert.equal(active.hasMovedThisTurn, true);

    await cm.executeAction(active, { type: 'wait' });
    assert.equal(cm.isBusy, false, 'isBusy must clear cleanly after Wait');
  });

  it('ends turn on combat actions while allowing item usage to continue the turn', async () => {
    const scene = new THREE.Scene();
    const world = new NavWorld3D(scene);
    const cm = new CombatManager(world, new EnemyAI(), scene, () => {}, {
      reset: () => {},
      spawnImpact: () => {},
      spawnBolt: () => {},
      spawnShockwave: () => {},
      spawnSlash: () => {},
      spawnBeam: () => {},
      spawnProjectile: async () => {},
      spawnHitFlash: () => {},
      spawnShieldHexFlash: () => {}
    });

    const res = cm.setupRoamArena('standard_patrol', { dungeonSize: '3x3', seed: 405 }, 1);
    const pod = cm.pods[0];
    const striker = res.playerUnits[0];
    await cm.beginRoamEncounter({
      pod: { id: pod.id, units: pod.enemies },
      opening: 'PREEMPTIVE',
      struckEnemy: pod.enemies[0],
      striker
    });

    const active = cm.activeUnit;
    const enemy = pod.enemies.find((e) => !e.isDead());
    assert.ok(active && enemy, 'Active player and living enemy must exist');
    active.satchelCharges = [{ id: 'coagulant_draught', count: 2, maxStack: 2 }];

    // Using an item (consumable) should NOT end the unit's turn
    await cm.executeAction(active, {
      type: 'consumable',
      consumableId: 'coagulant_draught',
      targetCell: active.gridPos,
      targetUnit: active
    });
    assert.equal(cm.activeUnit, active, 'Consumable item usage must not end the turn');
    assert.equal(active.ap, 1, 'Consumable item usage should spend 1 AP');
    assert.equal(cm.state, CombatState.PLAYER_INPUT);

    // Performing a combat action (even 1 AP) MUST end the turn
    await cm.executeAction(active, {
      type: 'basic_attack',
      attackId: active.getBasicProjectileId(),
      targetUnit: enemy,
      targetCell: enemy.gridPos
    });
    assert.notEqual(cm.activeUnit, active, 'Combat action must end the active unit turn');
  });
});


