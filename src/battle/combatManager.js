import { podSpotsPlayers } from '../roam/engagement.js';
import * as THREE from 'three';
import { Faction, UNIT_BLUEPRINTS, DUMMY_BLUEPRINTS } from '../data/units.js';
import { SKILLS, EffectType } from '../data/skills.js';
import { BASIC_ATTACKS } from '../data/basicAttacks.js';
import { StatusType } from '../data/statuses.js';
import { CONSUMABLES, TROPHY_TOMES } from '../data/equipment.js';
import {
  INVENTORY_CONFIG,
  ITEM_CATALOG,
  getItemDef,
  ENEMY_FACTIONS,
  THREAT_TIERS
} from '../data/inventoryAndDropsData.js';
import {
  createEmptyPouch,
  addToPouch,
  replacePouchSlot,
  discardPouchSlot,
  getPouchSummary
} from '../data/inventoryManager.js';
import {
  resolveFloorFaction,
  assignPodThreatTiers,
  rollEnemyDrops,
  rollPrecursorSupplyChest
} from './lootDropSystem.js';
import { CoverType } from './gridManager.js';
import { BSPGenerator } from './bspGenerator.js';
import { generateDungeonFloor, generateSingleRoomPreview, DUNGEON_SIZE_SPECS } from './dungeonGenerator.js';
import { buildShowcaseDungeonFloor, buildSingleShowcaseRoomPlayable } from '../dungeon/showcaseFloorBuilder.js';
import { SHOWCASE_ROOMS } from '../dungeon/showcaseRooms.js';
import { getDungeonFloorType } from '../data/floorTypes.js';
import { generateDamageLabRoom } from './damageLabRoom.js';
import { buildAncientFortress } from '../dungeon/ancientFortress.js';
import { buildStandaloneFixedStructureRoom, mountStructureInShell } from '../dungeon/fixedStructureRoom.js';
import { pickLandmarkStructure } from '../dungeon/structures/structureRegistry.js';
import { UnitController } from './unitController.js';
import { resolveAttack } from './damageCalculator.js';
import { getWaveScaling, scaleSupportAmount } from './statResolver.js';
import { TimeScale } from '../utils/rng.js';
import { soundManager } from '../audio/soundManager.js';
import { TACTICAL_RELICS, getRelicById } from '../data/relics.js';
import { buildPortalFrames } from '../scene/roomBuilder3D.js';
import { buildActionLogExport } from '../utils/actionLog.js';
import {
  CLASS_ULTIMATES,
  DIRECTIONAL_ART_TIERS,
  applyDirectionalBlock,
  classifyAttackArc,
  getAimAngleDeg,
  getArcCells,
  getDirectionalBlockPct,
  getDirectionalRayCells,
  isBlockingCover,
  queryContinuousArcTargets,
  queryContinuousBeamTargets,
  queryContinuousCircleTargets
} from './directionalCombat.js';
import {
  angleDiffDeg,
  buildCoverAnchorNodesFromGrid,
  buildGameStateContract,
  createHazardZoneContract,
  doHazardZonesOverlap,
  isPointInHazardZone,
  isSegmentBlockedByCoverOrSmoke,
  normalizeDeg,
  resolveContinuousUnitCollision
} from './contracts.js';

export const CombatState = Object.freeze({
  BATTLE_START: 'BATTLE_START',
  AT_ADVANCE: 'AT_ADVANCE',
  UNIT_TURN_START: 'UNIT_TURN_START',
  PLAYER_INPUT: 'PLAYER_INPUT',
  TARGETING: 'TARGETING',
  EXECUTING_ACTION: 'EXECUTING_ACTION',
  AI_THINKING: 'AI_THINKING',
  BATTLE_END: 'BATTLE_END'
});

const AT_BONUSES = ['CRIT', 'HEAL', 'ZERO_AP'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms / TimeScale.speed));

function enemyActionPauseMs(action, turnEnding = false) {
  const actionPause = action.type === 'skill' || action.type === 'move_and_attack'
    ? 640
    : action.type === 'basic_attack'
    ? 600
    : action.type === 'move'
    ? 520
    : 560;
  // Presentation-only variation; keep timing jitter off the seeded combat RNG.
  return actionPause + (turnEnding ? 140 : 0) + Math.random() * 160;
}

export class CombatManager {
  constructor(grid, enemyAI, scene, onHudUpdate, vfx = null, onFloatText = null, opts = {}) {
    this.grid = grid;
    this.enemyAI = enemyAI;
    this.scene = scene;
    this.onHudUpdate = onHudUpdate;
    this.vfx = vfx;
    this.onFloatText = onFloatText;
    this.rng = opts.rng || Math.random;
    this.onShake = opts.onShake || null;
    this.onFocusCell = opts.onFocusCell || null;
    this.onEncounterCleared = opts.onEncounterCleared || null;
    this.progression = opts.progression || null;
    this.onMissionCompleted = opts.onMissionCompleted || null;
    this.onLootSweep = opts.onLootSweep || null;
    this.onPouchOverflow = opts.onPouchOverflow || null;
    this.onSafeHavenReady = opts.onSafeHavenReady || null;
    this.onSoulTetherExtract = opts.onSoulTetherExtract || null;

    this.state = CombatState.BATTLE_START;
    this.isBusy = false;
    this.fowDisabled = false;
    this.units = [];
    this.pods = []; // { id, enemies: UnitController[], activated: boolean }
    this.timeline = []; // { kind: 'unit'|'rift', at: number, ref: UnitController|string }
    this.lingeringZones = [];
    this.coverAnchors = [];
    this.hazardZones = [];
    this._initialHazards = [];
    this.tileVolatility = new Map();
    this.tileVolatilityPrimers = new Map();
    this.expeditionPouch = createEmptyPouch();
    this.droppedCaches = [];
    this.pendingOverflowQueue = [];
    this.activeFloorFaction = 'magitech_ai';
    this.extractionMode = 'standard';
    this.lastLootSweep = null;
    this._cacheCounter = 0;
    this._actionCounter = 0;
    this._ultimateUseCap = Infinity;
    this.activeUnit = null;
    this.pendingSkill = null;
    this._riftCounter = 0;
    this._turnCounter = 0;
    this.logs = [];
    this.roomType = null;
    this.activeStructureId = null;
    this.missionOptions = {};
    this.wave = 1;
    this.maxWaves = 3;
    this.runRelics = [];
    this.persistedSquadState = null;
    this.winner = null;
    this.missionStats = {
      enemiesKilled: 0,
      bossesDefeated: [],
      rewardSummary: null
    };

    // Live 3D Damage Lab Sandbox state
    this.damageLabMode = false;
    this.damageLabConfig = {
      sandboxInfiniteAp: true,
      autoHealDummies: false,
      forcedRoll: null
    };
    this.lastAttackReport = null;
    this.onAttackResolved = null;
    this._preLabFowDisabled = false;
  }

  setWorld(world) {
    this.grid = world;
    if (world) {
      world.combatHazardZones = this.hazardZones;
    }
    return world;
  }

  _handleNav3DBridgeCollapse(centerWorld, radiusMeters = 4.2) {
    if (!this.grid?.isNavWorld3D || !centerWorld) return { collapsed: [], splintered: [], fallenUnits: [] };
    const colRes = this.grid.collapseFragileBridgesInRadius(centerWorld, radiusMeters, this.units);
    for (const item of colRes.fallenUnits || []) {
      const u = item.unit;
      if (!u || u.isDead?.()) continue;
      const rescued = item.rescuePos || { x: u.mesh.position.x, y: 0, z: u.mesh.position.z };
      u.mesh.position.set(rescued.x, rescued.y + 0.9, rescued.z);
      const gp = this.grid.worldToGrid(rescued);
      u.gridPos = { x: gp.x, y: gp.y };
      const dealt = u.takeDamage(item.damage ?? 6, true);
      if (u.mesh) this._emitFloat(u.mesh.position.clone(), `BRIDGE COLLAPSED -${dealt}`, 'crit');
      this._log(`${u.data.name} falls as fragile bridge collapses (-${dealt} HP) and scrambles to edge!`, 'system');
    }
    if ((colRes.collapsed?.length || 0) > 0 && this.vfx) {
      this.vfx.spawnShockwave(centerWorld, 0xd97706, radiusMeters * 0.9, 0.45);
    }
    return colRes;
  }

  _applyWaveScalingToEnemy(unit) {
    if (!unit || unit.isDummy) return;
    const ws = getWaveScaling(this.wave);
    unit.waveScale = {
      hpMult: ws.hpMult,
      baseCritOverride: ws.baseCrit
    };
    unit.applyStatUpdate({ resetHp: true });
  }

  hasRelic(id) {
    return this.runRelics.includes(id);
  }

  getRelicDraftChoices() {
    const unowned = TACTICAL_RELICS.filter((r) => !this.runRelics.includes(r.id));
    if (unowned.length <= 2) return unowned;
    const pool = [...unowned];
    const picked = [];
    while (picked.length < 2 && pool.length > 0) {
      const idx = Math.floor(this.rng() * pool.length);
      picked.push(pool.splice(idx, 1)[0]);
    }
    return picked;
  }

  grantRelic(id) {
    const relic = getRelicById(id);
    if (!relic || this.runRelics.includes(id)) return null;
    this.runRelics.push(id);
    this._log(`Tactical Relic acquired: ${relic.name} — ${relic.short}!`, 'player');
    return relic;
  }

  saveSquadRunState() {
    const radiant = this.units.filter((u) => u.data.faction === Faction.RADIANT);
    this.persistedSquadState = new Map(
      radiant.map((u) => [
        u.data.archetype,
        {
          hp: u.hp,
          armor: u.armor,
          shield: u.shield,
          focus: u.focus,
          overdrive: u.overdrive,
          revivedWithPhoenix: Boolean(u.revivedWithPhoenix),
          satchelCharges: (u.satchelCharges || []).map((c) => ({
            id: c.id,
            count: c.count ?? (c.used ? 0 : 1),
            maxStack: c.maxStack ?? 2
          }))
        }
      ])
    );
  }

  clearDroppedCaches() {
    for (const cache of this.droppedCaches || []) {
      if (cache.mesh && this.scene?.remove) {
        this.scene.remove(cache.mesh);
      }
      cache.geo?.dispose?.();
      cache.mat?.dispose?.();
    }
    this.droppedCaches = [];
  }

  resetExpeditionResources() {
    for (const unit of this.units) {
      unit.overdrive = 0;
      unit.focus = 0;
      unit.overdriveExhaustionTurns = 0;
      unit.ultimateUsesThisEncounter = 0;
      unit.skipNextTurn = false;
      unit.nextTurnApPenalty = 0;
      unit.cooldowns.delete(CLASS_ULTIMATES[unit.data.archetype]?.id);
      for (const tier of Object.keys(DIRECTIONAL_ART_TIERS)) {
        unit.cooldowns.delete(`directional_${tier.toLowerCase()}`);
      }
    }
  }

  _spawnRadiantUnit(id, key, spawnPos) {
    const u = new UnitController(id, UNIT_BLUEPRINTS[key], spawnPos, this.grid, this.scene);
    if (this.progression) {
      const profile = this.progression.getOperativeCombatProfile(key);
      if (profile) u.applyOperativeProfile(profile);
    }
    if (this.missionOptions.acceleratedAT) {
      u.spd = Math.round(u.spd * 1.2);
      u.at = Math.round(1000 / u.spd);
    }
    return u;
  }

  createHubParty(spawnCells) {
    for (const unit of this.units) unit.dispose();
    this.clearLingeringZones();
    this.clearDroppedCaches();

    this.units = [];
    this.pods = [];
    this.timeline = [];
    this.activeUnit = null;
    this.dungeonFloor = null;
    this.dungeonState = null;
    this.logs = [];
    this.winner = null;
    this.wave = 1;
    this.isBusy = false;
    this.state = CombatState.BATTLE_START;
    this.missionOptions = {};

    const roster = this.progression
      ? this.progression.getActiveSquadKeys()
      : ['knight', 'ranger', 'stormcaller', 'lithomancer'];
    const players = roster.map((key, index) => {
      const spawn = spawnCells[index] || spawnCells[0];
      const unit = this._spawnRadiantUnit(`p_${index}`, key, spawn);
      this.units.push(unit);
      return unit;
    });
    return players;
  }

  getLingeringZoneAt(x, y) {
    for (const z of this.lingeringZones) {
      if (z.cells.some((c) => c.x === x && c.y === y)) return z;
    }
    return null;
  }

  getTileVolatility(x, y) {
    return this.tileVolatility.get(`${x},${y}`) ?? 0;
  }

  setupRoamArena(roomType = this.roomType, options = this.missionOptions, wave = 1) {
    if (this.damageLabMode) {
      this.exitDamageLab();
    }
    this.roomType = roomType;
    this.activeStructureId = null;
    this.missionOptions = options || {};
    this.wave = wave;
    this.isBusy = false;
    this.lastAttackReport = null;
    this.extractionMode = this.missionOptions.extractionMode || 'standard';
    this.activeFloorFaction = resolveFloorFaction(roomType, null, this.missionOptions.enemyFaction);
    if (wave <= 1) {
      this.runRelics = [];
      this.persistedSquadState = null;
      this.expeditionPouch = createEmptyPouch();
      this.pendingOverflowQueue = [];
      this.lastLootSweep = null;
    }
    this.missionStats = { enemiesKilled: 0, bossesDefeated: [], rewardSummary: null };

    for (const u of this.units) u.dispose();

    this.state = CombatState.BATTLE_START;
    this.activeUnit = null;
    this.pendingSkill = null;
    this._riftCounter = 0;
    this._turnCounter = 0;
    this.logs = [];
    this.winner = null;
    this.pods = [];
    this.units = [];
    this.timeline = [];
    this.tileVolatility.clear();
    this.tileVolatilityPrimers.clear();
    this.clearLingeringZones();
    this.clearDroppedCaches();

    this.dungeonFloor = null;
    this.dungeonState = null;
    const playerRoster = this.progression
      ? this.progression.getActiveSquadKeys()
      : (this.missionOptions.playerRoster || ['knight', 'ranger', 'stormcaller', 'lithomancer']);
    const playerUnits = [];

    if (this.grid?.isNavWorld3D) {
      const rawType = String(roomType || 'dungeon_floor');
      let floor;
      const LANDMARK_TO_SHOWCASE = {
        ziggurat: 'room01',
        sky: 'room05',
        sanctuary: 'room10',
        courtyard: 'room04',
        monolith: 'room28',
        observatory: 'room32',
        cathedral: 'room07',
        settlement: 'room02',
        ancient_fortress: 'room03'
      };
      if (rawType.startsWith('preview:') || /^room\d{2}$/.test(rawType) || rawType === 'ruined_courtyard') {
        const previewId = rawType === 'ruined_courtyard'
          ? 'room04'
          : rawType.startsWith('preview:')
          ? rawType.slice(8)
          : rawType;
        const targetRoomId = SHOWCASE_ROOMS[previewId] ? previewId : 'room04';
        floor = buildSingleShowcaseRoomPlayable(this.grid, targetRoomId, {
          ...this.missionOptions,
          seed: this.missionOptions.seed ?? Math.floor(this.rng() * 100000)
        });
      } else if (rawType.startsWith('landmark:') || rawType === 'fixed_structure' || rawType === 'ancient_fortress') {
        const lmKey = rawType.startsWith('landmark:') ? rawType.slice(9) : rawType;
        const hitKey = Object.keys(LANDMARK_TO_SHOWCASE).find((k) => lmKey.includes(k));
        const pickedRoomId = hitKey ? LANDMARK_TO_SHOWCASE[hitKey] : 'room01';
        floor = buildSingleShowcaseRoomPlayable(this.grid, pickedRoomId, {
          ...this.missionOptions,
          seed: this.missionOptions.seed ?? Math.floor(this.rng() * 100000)
        });
      } else {
        floor = buildShowcaseDungeonFloor(this.grid, {
          ...this.missionOptions,
          floorType: this.missionOptions.floorType || (rawType !== 'dungeon_floor' && rawType !== 'mixed' ? rawType : undefined),
          seed: this.missionOptions.seed ?? Math.floor(this.rng() * 100000)
        });
      }

      if (typeof window !== 'undefined' && this.missionOptions?.seed) {
        try {
          window.history.replaceState(null, '', `#seed=${encodeURIComponent(this.missionOptions.seed)}`);
        } catch {
          // Ignore hash update errors in restricted frames
        }
      }

      this.dungeonFloor = floor;
      for (const term of floor.terminals || []) {
        term.unlocked = true;
        term.claimed = false;
        const rm = floor.rooms.find((r) => r.id === term.roomId);
        if (rm) rm.terminal = term;
      }

      this.dungeonState = {
        keys: 0,
        requiredKeys: floor.requiredKeys ?? 0,
        hasteNextCombat: false,
        armorBonus: 0,
        terminals: floor.terminals || [],
        sealEdges: floor.sealEdges || [],
        sealBroken: (floor.requiredKeys ?? 0) === 0,
        exitPos: floor.exitPos,
        terminalMeshes: new Map(),
        mechanismMeshes: new Map(),
        sealMat: floor.sealEdges?.[0]?.gateMesh?.material || null
      };

      const pickWalkableSlots = (centerPos, needed, minSep = 1.25) => {
        const refY = centerPos?.y ?? 0;
        const cx = centerPos?.x ?? 0;
        const cz = centerPos?.z ?? 0;
        const chosen = [];
        const radii = [0, 1.4, 2.3, 3.2, 4.1];
        for (const rad of radii) {
          const steps = rad === 0 ? 1 : 12;
          for (let k = 0; k < steps && chosen.length < needed; k++) {
            const ang = (k / steps) * Math.PI * 2 + 0.2;
            const tx = cx + Math.cos(ang) * rad;
            const tz = cz + Math.sin(ang) * rad;
            const samp = this.grid.sampleWalkableSurface(tx, tz, refY, 2.2);
            if (!samp || this.grid.isBlockedByObstacle(tx, samp.y, tz, 0.48)) continue;
            if (chosen.some((p) => Math.hypot(p.x - tx, p.z - tz) < minSep)) continue;
            chosen.push({ x: tx, y: samp.y, z: tz });
          }
          if (chosen.length >= needed) break;
        }
        while (chosen.length < needed) {
          const ang = (chosen.length / needed) * Math.PI * 2;
          chosen.push({ x: cx + Math.cos(ang) * 1.4, y: refY, z: cz + Math.sin(ang) * 1.4 });
        }
        return chosen;
      };

      const pSlots = pickWalkableSlots(floor.playerSpawn, playerRoster.length, 1.35);
      playerRoster.forEach((key, idx) => {
        const sp = pSlots[idx] || pSlots[0];
        const u = this._spawnRadiantUnit(`p_${idx}`, key, { ...sp, surfaceId: 'nav3d' });
        u.surfaceId = 'nav3d';
        playerUnits.push(u);
        this.units.push(u);
      });

      const startRoomId = floor.rooms.find((r) => r.role === 'START')?.id;
      let enemyIdx = 0;
      (floor.pods || []).forEach((podSpec, podIdx) => {
        if (!floor.isSingleRoom && startRoomId !== undefined && podSpec.roomId === startRoomId) return;
        let groupKeys;
        if (podSpec.role === 'ANTECHAMBER') {
          groupKeys = this.rng() < 0.5
            ? ['striker_shell', 'aether_fusilier', 'archon_vessel', 'striker_shell', 'aether_fusilier']
            : ['striker_shell', 'aether_fusilier', 'archon_vessel', 'striker_shell'];
        } else if (podSpec.role === 'BONUS') {
          groupKeys = ['striker_shell', 'aether_fusilier', 'archon_vessel'];
        } else {
          const count = 3 + Math.floor(this.rng() * 2);
          const pool = ['striker_shell', 'aether_fusilier', 'archon_vessel'];
          groupKeys = [
            'striker_shell',
            podIdx % 2 === 0 ? 'aether_fusilier' : 'archon_vessel',
            podIdx % 2 === 0 ? 'archon_vessel' : 'aether_fusilier'
          ];
          while (groupKeys.length < count) {
            groupKeys.push(pool[Math.floor(this.rng() * pool.length)]);
          }
        }

        const anchorPt = podSpec.waypoints?.[0] || floor.exitPos;
        const eSlots = pickWalkableSlots(anchorPt, groupKeys.length, 1.35);
        const podUnits = [];
        groupKeys.forEach((key, kIdx) => {
          const sp = eSlots[kIdx] || eSlots[0];
          const u = new UnitController(`e_${enemyIdx}`, UNIT_BLUEPRINTS[key], { ...sp, surfaceId: 'nav3d' }, this.grid, this.scene);
          u.surfaceId = 'nav3d';
          this._applyWaveScalingToEnemy(u);
          if (this.missionOptions.fortifiedEnemies) u.addShield(2);
          if (podSpec.role === 'ANTECHAMBER') {
            u.armor += 1;
            u.addShield(3);
          }
          if (this.missionOptions.acceleratedAT) {
            u.spd = Math.round(u.spd * 1.2);
            u.at = Math.round(1000 / u.spd);
          }
          this.units.push(u);
          podUnits.push(u);
          enemyIdx += 1;
        });

        assignPodThreatTiers(podUnits, podSpec.role || 'COMBAT', this.wave, this.maxWaves, this.activeFloorFaction);
        this.pods.push({
          id: this.pods.length,
          roomId: podSpec.roomId ?? 0,
          role: podSpec.role || 'COMBAT',
          waypoints: podSpec.waypoints || [],
          enemies: podUnits,
          activated: false,
          shattered: false
        });
      });

      const salvageMarkers = this.progression?.salvageMarkers || this.progression?.state?.salvageMarkers || [];
      for (const marker of salvageMarkers) {
        if (!marker?.items?.length) continue;
        if ((marker.wave ?? 1) !== this.wave) continue;
        const anchorPt = floor.exitPos || floor.pods?.[0]?.waypoints?.[0] || floor.playerSpawn;
        if (anchorPt) {
          const gPt = this.grid.worldToGrid(anchorPt);
          this.spawnLootCacheAt(gPt.x, gPt.y, marker.items, 'APEX_BOSS', {
            isSalvageMarker: true,
            markerId: marker.id,
            surfaceId: 'nav3d',
            worldPos: anchorPt
          });
          this._log(`Salvage Recovery Marker detected on Floor ${this.wave} (${marker.items.length} lost stacks)!`, 'crit');
        }
      }

      if (this.wave > 1 && this.persistedSquadState) {
        for (const u of playerUnits) {
          const saved = this.persistedSquadState.get(u.data.archetype);
          if (!saved) continue;
          u.hp = Math.min(u.maxHp, saved.hp);
          u.armor = saved.armor;
          if (saved.shield !== undefined) u.shield = saved.shield;
          if (saved.focus !== undefined) u.focus = saved.focus;
          if (saved.overdrive !== undefined) u.overdrive = saved.overdrive;
          if (saved.revivedWithPhoenix !== undefined) u.revivedWithPhoenix = Boolean(saved.revivedWithPhoenix);
          if (Array.isArray(saved.satchelCharges)) {
            u.satchelCharges = saved.satchelCharges
              .map((c) => u._buildSatchelSlot(c, c.maxStack ?? 2))
              .filter(Boolean);
          }
          if (u.hp <= 0) this.scene.remove(u.mesh);
        }
      }

      this.syncCoverAnchors();
      this._initialHazards = floor.initialHazards || [];
      for (const h of this._initialHazards) {
        const origin = h.origin
          ? h.origin
          : typeof h.z === 'number'
          ? { x: h.x, y: h.y ?? 0, z: h.z }
          : { x: (h.x + 0.5) * 2, y: 0, z: (h.y + 0.5) * 2 };
        this.spawnHazardZone({
          shape: h.shape || 'CIRCLE',
          layer: (h.element === 'SMOKE' || h.element === 'STEAM') ? 'L2' : (h.layer || 'L0'),
          element: h.element || 'OIL',
          origin,
          radiusMeters: h.radiusMeters ?? 3.0,
          volatility: h.volatility ?? 25,
          turnsRemaining: h.turnsRemaining ?? 99,
          surfaceId: 'nav3d'
        });
      }
      this._initialHazards = [];
      this.grid.combatHazardZones = this.hazardZones;
      this.grid.setFogEnabled(!this.fowDisabled);
      this._refreshVisibility();

      this._log(`Floor/Wave ${this.wave}/${this.maxWaves} — Free Roam active across ${floor.rooms.length} 3D room${floor.rooms.length === 1 ? '' : 's'}!`, 'system');
      return { playerUnits, pods: this.pods, floor: this.dungeonFloor, isShowcaseFloor: true };
    }

    if (roomType === 'ancient_fortress') {
      const fortress = buildAncientFortress(this.grid);
      playerRoster.forEach((key, idx) => {
        const sp = fortress.playerSpawns[idx];
        const u = this._spawnRadiantUnit(`p_${idx}`, key, sp);
        playerUnits.push(u);
        this.units.push(u);
      });

      let enemyIdx = 0;
      fortress.pods.forEach((podSpec) => {
        const groupKeys =
          podSpec.role === 'ANTECHAMBER'
            ? ['striker_shell', 'aether_fusilier']
            : ['striker_shell', 'aether_fusilier', 'archon_vessel'];
        const podUnits = [];
        groupKeys.forEach((key, kIdx) => {
          const sp = podSpec.spawns[kIdx % podSpec.spawns.length];
          const u = new UnitController(`e_${enemyIdx}`, UNIT_BLUEPRINTS[key], sp, this.grid, this.scene);
          this._applyWaveScalingToEnemy(u);
          if (this.missionOptions.fortifiedEnemies) u.addShield(2);
          this.units.push(u);
          podUnits.push(u);
          enemyIdx += 1;
        });
        assignPodThreatTiers(podUnits, podSpec.role || 'COMBAT', this.wave, this.maxWaves, this.activeFloorFaction);
        this.pods.push({
          id: podSpec.id,
          roomId: podSpec.roomId,
          role: podSpec.role,
          waypoints: podSpec.waypoints,
          enemies: podUnits,
          activated: false,
          shattered: false
        });
      });
    } else if (roomType === 'fixed_structure' || roomType === 'ruined_courtyard' || roomType.startsWith('landmark:')) {
      const requestedId = roomType === 'ruined_courtyard'
        ? 'ruined_courtyard'
        : roomType.startsWith('landmark:')
        ? roomType.slice(9)
        : (this.missionOptions.landmarkStructure || 'auto');
      const picked = pickLandmarkStructure(requestedId, this.rng);
      this.activeStructureId = picked.id;
      const built = buildStandaloneFixedStructureRoom(this.grid, picked.id, {
        cliffside: Boolean(this.missionOptions.cliffside)
      });
      this._initialHazards = built.initialHazards || [];
      if (built.activeBounds) {
        this.grid.setActiveBounds(built.activeBounds);
      }
      const mappedTheme =
        picked.biome === 'cliffside'
          ? 'cliffside'
          : picked.biome === 'sanctum'
          ? 'sanctum'
          : picked.biome === 'orrery'
          ? 'orrery'
          : 'default';
      this.activeFloorFaction = resolveFloorFaction(roomType, mappedTheme, this.missionOptions.enemyFaction);

      playerRoster.forEach((key, idx) => {
        const sp = built.playerSpawns[idx % built.playerSpawns.length] || { x: 18, y: 34, surfaceId: 'surface_0' };
        const u = this._spawnRadiantUnit(`p_${idx}`, key, sp);
        playerUnits.push(u);
        this.units.push(u);
      });

      let enemyIdx = 0;
      (built.pods || []).forEach((podSpec) => {
        const groupKeys =
          podSpec.keys && podSpec.keys.length > 0
            ? podSpec.keys
            : podSpec.role === 'ANTECHAMBER'
            ? ['archon_vessel', 'striker_shell', 'aether_fusilier']
            : ['striker_shell', 'aether_fusilier', 'archon_vessel'];
        const podUnits = [];
        groupKeys.forEach((key, kIdx) => {
          const sp = podSpec.spawns?.[kIdx % (podSpec.spawns?.length || 1)] || podSpec.waypoints?.[0];
          if (!sp) return;
          const u = new UnitController(`e_${enemyIdx}`, UNIT_BLUEPRINTS[key], sp, this.grid, this.scene);
          this._applyWaveScalingToEnemy(u);
          if (this.missionOptions.fortifiedEnemies) u.addShield(2);
          if (podSpec.role === 'ANTECHAMBER') {
            u.armor += 1;
            u.addShield(3);
          }
          if (this.missionOptions.acceleratedAT) {
            u.spd = Math.round(u.spd * 1.2);
            u.at = Math.round(1000 / u.spd);
          }
          this.units.push(u);
          podUnits.push(u);
          enemyIdx += 1;
        });
        if (podUnits.length > 0) {
          assignPodThreatTiers(podUnits, podSpec.role || 'COMBAT', this.wave, this.maxWaves, this.activeFloorFaction);
          this.pods.push({
            id: this.pods.length,
            roomId: podSpec.roomId ?? 0,
            role: podSpec.role || 'COMBAT',
            waypoints: podSpec.waypoints || podSpec.spawns || [],
            enemies: podUnits,
            activated: false,
            shattered: false
          });
        }
      });

      const chestAnchor = built.objectiveAnchors?.chest;
      if (chestAnchor && !this.damageLabMode) {
        const chestItems = rollPrecursorSupplyChest(this.activeFloorFaction, this.rng);
        if (chestItems.length > 0) {
          this.spawnLootCacheAt(chestAnchor.x, chestAnchor.y, chestItems, 'APEX_BOSS', {
            surfaceId: chestAnchor.surfaceId || 'surface_0'
          });
        }
      }
    } else if (!this.missionOptions.singleArena || roomType.startsWith('preview:')) {
      const isPreview = roomType.startsWith('preview:');
      const floorTheme = roomType === 'dungeon_floor' ? 'mixed' : roomType;
      const sizeSpec = DUNGEON_SIZE_SPECS[this.missionOptions.dungeonSize];
      const targetRooms = sizeSpec ? sizeSpec.rooms : 7;
      const floor = isPreview
        ? generateSingleRoomPreview(roomType.slice(8), this.rng, { cliffside: Boolean(this.missionOptions.cliffside) })
        : generateDungeonFloor(this.rng, targetRooms, floorTheme, this.missionOptions);
      if (typeof window !== 'undefined' && this.missionOptions?.seed) {
        try {
          window.history.replaceState(null, '', `#seed=${encodeURIComponent(this.missionOptions.seed)}`);
        } catch {
          // Ignore hash update errors in restricted frames
        }
      }
      this.dungeonFloor = floor;
      this.grid.initialize(floor.width, floor.height);

      for (let y = 0; y < floor.height; y++) {
        for (let x = 0; x < floor.width; x++) {
          const t = floor.tiles[y][x];
          const cell = this.grid.cells[x][y];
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
            this.grid.setStair(x, y, t.stairDir, true, t.elevation ?? 0);
          }
        }
      }
      const bounds = floor.activeBounds || floor.bounds;
      if (bounds) this.grid.setActiveBounds(bounds);
      const previewBiome = isPreview ? floor.rooms[0]?.biome : null;
      const floorTypeBiome = getDungeonFloorType(floorTheme)?.biome;
      const gridTheme =
        floorTheme === 'cliffside_bridge' || floorTypeBiome === 'cliffside' || previewBiome === 'cliffside'
          ? 'cliffside'
          : floorTheme === 'sunken_orrery' || floorTypeBiome === 'orrery' || previewBiome === 'orrery'
          ? 'orrery'
          : floorTheme === 'relic_sanctum' || floorTypeBiome === 'sanctum' || previewBiome === 'sanctum'
          ? 'sanctum'
          : 'default';
      const roomBiomes = new Map(floor.rooms.map((r) => [r.id, r.biome]));
      this.activeFloorFaction = resolveFloorFaction(roomType, gridTheme, this.missionOptions.enemyFaction);
      this.grid.buildThemedFloor(gridTheme, roomBiomes, { cliffside: Boolean(floor.cliffside) });
      buildPortalFrames(this.grid, floor.edges);

      const mountedByRoomId = new Map();
      for (const room of floor.rooms) {
        if (room.role === 'LANDMARK' && room.rect) {
          const mounted = mountStructureInShell(
            this.grid,
            room.rect.x,
            room.rect.y,
            room.structureId || this.missionOptions.landmarkStructure || 'ziggurat',
            {
              roomId: room.id,
              cliffside: Boolean(floor.cliffside),
              stampCliffParapets: false,
              rng: this.rng
            }
          );
          mountedByRoomId.set(room.id, mounted);
          if (!this.activeStructureId) {
            this.activeStructureId = mounted.structure?.id || room.structureId || 'ziggurat';
          }
          const chestAnchor = mounted.objectiveAnchors?.chest;
          if (chestAnchor && !this.damageLabMode) {
            const chestItems = rollPrecursorSupplyChest(this.activeFloorFaction, this.rng);
            if (chestItems.length > 0) {
              this.spawnLootCacheAt(chestAnchor.x, chestAnchor.y, chestItems, 'APEX_BOSS', {
                surfaceId: chestAnchor.surfaceId || 'surface_0'
              });
            }
          }
        }
      }

      // Signature 3D room props (Orrery Astrolabe, Relic Altar Crystals, & Gatehouse Arch)
      for (const room of floor.rooms) {
        if (room.role === 'LANDMARK') continue;
        if (room.prop === 'orrery') {
          const wp = this.grid.gridToWorld(room.center.x, room.center.y, 0);
          this.grid.spawnOrreryProp(wp.x, wp.z);
        } else if (room.prop === 'relic_altar') {
          const ax = room.center.x - 2;
          const ay = room.center.y - 2;
          const wp = this.grid.gridToWorld(ax, ay, 0);
          this.grid.spawnRelicAltarProp(wp.x, wp.z, wp.y);
        } else if (room.prop === 'gatehouse') {
          const wp = this.grid.gridToWorld(room.center.x, room.rect.y + 1, 1.3);
          const arch = new THREE.Mesh(
            new THREE.PlaneGeometry(3.2, 2.4),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
          );
          arch.position.copy(wp);
          this.grid.geometryGroup.add(arch);
        }
      }

      // Volatile Aether Conduit crystals & Gatehouse Braziers
      const conduitGeo = new THREE.CylinderGeometry(0.22, 0.32, 1.35, 8);
      const conduitMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2, roughness: 0.3
      });
      const flameGeo = new THREE.OctahedronGeometry(0.26, 0);
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      for (let y = 0; y < floor.height; y++) {
        for (let x = 0; x < floor.width; x++) {
          if (floor.tiles[y][x].isConduit) {
            const cMesh = new THREE.Mesh(conduitGeo, conduitMat);
            cMesh.position.copy(this.grid.gridToWorld(x, y, 0.72));
            this.grid.geometryGroup.add(cMesh);
          } else if (floor.tiles[y][x].isBrazier) {
            const fMesh = new THREE.Mesh(flameGeo, flameMat);
            fMesh.position.copy(this.grid.gridToWorld(x, y, 1.05));
            this.grid.geometryGroup.add(fMesh);
          }
        }
      }

      // Aether Seal barrier on ANTECHAMBER -> EXIT doorway
      const sealMat = new THREE.MeshBasicMaterial({
        color: 0xef4444, transparent: true, opacity: 0.55, side: THREE.DoubleSide
      });
      const sealGeo = new THREE.BoxGeometry(this.grid.tileSize * 0.92, 2.4, this.grid.tileSize * 0.35);
      for (const sc of floor.sealCells || []) {
        this.grid.cells[sc.x][sc.y].cover = CoverType.WALL;
        const sm = new THREE.Mesh(sealGeo, sealMat);
        sm.position.copy(this.grid.gridToWorld(sc.x, sc.y, 1.2));
        this.grid.geometryGroup.add(sm);
      }
      this.grid._rebuildCoverInstances();

      // Key & Bonus Pedestal terminals
      const terminalMeshes = new Map();
      const pedGeo = new THREE.RingGeometry(0.45, 0.72, 20);
      for (const room of floor.rooms) {
        if (!room.terminal) continue;
        const colorHex =
          room.terminal.kind === 'KEY'
            ? 0xeab308
            : room.terminal.bonusType === 'aether_reliquary'
            ? 0x22c55e
            : room.terminal.bonusType === 'chrono_spire'
            ? 0x38bdf8
            : 0xf59e0b;
        const pedMat = new THREE.MeshBasicMaterial({
          color: colorHex, transparent: true, opacity: 0.32, side: THREE.DoubleSide
        });
        const ped = new THREE.Mesh(pedGeo, pedMat);
        ped.rotation.x = -Math.PI / 2;
        ped.position.copy(this.grid.gridToWorld(room.terminal.x, room.terminal.y, 0.08));
        this.grid.geometryGroup.add(ped);
        terminalMeshes.set(room.id, ped);
      }

      // Interactive Mechanism Pressure Plates & Retractable Bridges
      const mechanismMeshes = new Map();
      const plateGeo = new THREE.RingGeometry(0.38, 0.65, 4);
      const bridgeDeckGeo = new THREE.BoxGeometry(this.grid.tileSize * 0.96, 0.24, this.grid.tileSize * 0.96);
      const bridgeDeckMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65, metalness: 0.3 });
      for (const room of floor.rooms) {
        if (!room.mechanism) continue;
        const plateMat = new THREE.MeshBasicMaterial({
          color: 0xf59e0b, transparent: true, opacity: 0.85, side: THREE.DoubleSide
        });
        const plate = new THREE.Mesh(plateGeo, plateMat);
        plate.rotation.x = -Math.PI / 2;
        plate.rotation.z = Math.PI / 4;
        plate.position.copy(this.grid.gridToWorld(room.mechanism.plateX, room.mechanism.plateY, 0.08));
        this.grid.geometryGroup.add(plate);

        const bridgeGroup = new THREE.Group();
        bridgeGroup.visible = false;
        for (const bc of room.mechanism.bridgeCells) {
          const deck = new THREE.Mesh(bridgeDeckGeo, bridgeDeckMat);
          deck.position.copy(this.grid.gridToWorld(bc.x, bc.y, -0.12));
          deck.receiveShadow = true;
          bridgeGroup.add(deck);
        }
        this.grid.geometryGroup.add(bridgeGroup);
        mechanismMeshes.set(room.id, { plate, bridgeGroup });
      }

      // Exit portal marker in EXIT room
      const ex = floor.exitCell;
      const exitRing = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.85, 24),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
      );
      exitRing.rotation.x = -Math.PI / 2;
      exitRing.position.copy(this.grid.gridToWorld(ex.x, ex.y, 0.08));
      this.grid.geometryGroup.add(exitRing);

      this.dungeonState = {
        keys: 0,
        armorBonus: 0,
        hasteNextCombat: false,
        sealMat,
        terminalMeshes,
        mechanismMeshes
      };

      const spawnOffsets = [{ x: 0, y: 0 }, { x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
      playerRoster.forEach((key, idx) => {
        const off = spawnOffsets[idx];
        const cand = { x: floor.playerSpawn.x + off.x, y: floor.playerSpawn.y + off.y };
        const sp = !this.grid.inBounds(cand.x, cand.y) || this.grid.isSolid(cand.x, cand.y) ? floor.playerSpawn : cand;
        const u = this._spawnRadiantUnit(`p_${idx}`, key, sp);
        playerUnits.push(u);
        this.units.push(u);
      });

      let enemyIdx = 0;
      const podSpawnOffsets = [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: 0, y: -1 }
      ];
      const mountedPodsHandled = new Set();
      const spawnMountedPods = (roomId, mounted) => {
        if (!mounted || mountedPodsHandled.has(roomId)) return;
        mountedPodsHandled.add(roomId);
        (mounted.pods || []).forEach((mPod) => {
          const groupKeys =
            mPod.keys && mPod.keys.length > 0
              ? mPod.keys
              : mPod.role === 'ANTECHAMBER'
              ? ['archon_vessel', 'striker_shell', 'aether_fusilier']
              : ['striker_shell', 'aether_fusilier', 'archon_vessel'];
          const podUnits = [];
          groupKeys.forEach((key, kIdx) => {
            const sp = mPod.spawns?.[kIdx % (mPod.spawns?.length || 1)] || mPod.waypoints?.[0];
            if (!sp) return;
            const u = new UnitController(`e_${enemyIdx}`, UNIT_BLUEPRINTS[key], sp, this.grid, this.scene);
            this._applyWaveScalingToEnemy(u);
            if (this.missionOptions.fortifiedEnemies) u.addShield(2);
            if (mPod.role === 'ANTECHAMBER') {
              u.armor += 1;
              u.addShield(3);
            }
            if (this.missionOptions.acceleratedAT) {
              u.spd = Math.round(u.spd * 1.2);
              u.at = Math.round(1000 / u.spd);
            }
            this.units.push(u);
            podUnits.push(u);
            enemyIdx += 1;
          });
          if (podUnits.length > 0) {
            assignPodThreatTiers(podUnits, mPod.role || 'COMBAT', this.wave, this.maxWaves, this.activeFloorFaction);
            this.pods.push({
              id: this.pods.length,
              roomId,
              role: mPod.role || 'COMBAT',
              waypoints: mPod.waypoints || mPod.spawns || [],
              enemies: podUnits,
              activated: false,
              shattered: false
            });
          }
        });
      };

      floor.pods.forEach((podSpec, podIdx) => {
        if (mountedByRoomId.has(podSpec.roomId)) {
          spawnMountedPods(podSpec.roomId, mountedByRoomId.get(podSpec.roomId));
          return;
        }
        let groupKeys;
        if (podSpec.role === 'ANTECHAMBER') {
          groupKeys =
            this.rng() < 0.5
              ? ['striker_shell', 'aether_fusilier', 'archon_vessel', 'striker_shell', 'aether_fusilier']
              : ['striker_shell', 'aether_fusilier', 'archon_vessel', 'striker_shell'];
        } else if (podSpec.role === 'BONUS') {
          groupKeys = ['striker_shell', 'aether_fusilier', 'archon_vessel'];
        } else {
          const count = 3 + Math.floor(this.rng() * 3); // 3 to 5 enemies
          const pool = ['striker_shell', 'aether_fusilier', 'archon_vessel'];
          groupKeys = [
            'striker_shell',
            podIdx % 2 === 0 ? 'aether_fusilier' : 'archon_vessel',
            podIdx % 2 === 0 ? 'archon_vessel' : 'aether_fusilier'
          ];
          while (groupKeys.length < count) {
            groupKeys.push(pool[Math.floor(this.rng() * pool.length)]);
          }
        }
        const podUnits = [];
        const wp0 = podSpec.waypoints[0];
        groupKeys.forEach((key, kIdx) => {
          const off = podSpawnOffsets[kIdx % podSpawnOffsets.length];
          const spawn = { x: wp0.x + off.x, y: wp0.y + off.y };
          const safeSpawn =
            this.grid.isSolid(spawn.x, spawn.y) || !this.grid.canStep(wp0.x, wp0.y, spawn.x, spawn.y) ? wp0 : spawn;
          const u = new UnitController(`e_${enemyIdx}`, UNIT_BLUEPRINTS[key], safeSpawn, this.grid, this.scene);
          this._applyWaveScalingToEnemy(u);
          if (this.missionOptions.fortifiedEnemies) u.addShield(2);
          if (podSpec.role === 'ANTECHAMBER') {
            u.armor += 1;
            u.addShield(3);
          }
          if (this.missionOptions.acceleratedAT) {
            u.spd = Math.round(u.spd * 1.2);
            u.at = Math.round(1000 / u.spd);
          }
          this.units.push(u);
          podUnits.push(u);
          enemyIdx += 1;
        });
        assignPodThreatTiers(podUnits, podSpec.role || 'COMBAT', this.wave, this.maxWaves, this.activeFloorFaction);
        this.pods.push({
          id: this.pods.length,
          roomId: podSpec.roomId,
          role: podSpec.role,
          waypoints: podSpec.waypoints,
          enemies: podUnits,
          activated: false,
          shattered: false
        });
      });
      for (const [roomId, mounted] of mountedByRoomId.entries()) {
        spawnMountedPods(roomId, mounted);
      }

      const salvageMarkers = this.progression?.salvageMarkers || this.progression?.state?.salvageMarkers || [];
      for (const marker of salvageMarkers) {
        if (!marker?.items?.length) continue;
        if ((marker.wave ?? 1) !== this.wave) continue;
        if (marker.roomType && this.roomType && marker.roomType !== this.roomType) continue;
        const anchorCell = floor.exitCell || floor.pods?.[0]?.waypoints?.[0] || floor.playerSpawn;
        if (anchorCell) {
          this.spawnLootCacheAt(anchorCell.x, anchorCell.y, marker.items, 'APEX_BOSS', {
            isSalvageMarker: true,
            markerId: marker.id,
            surfaceId: 'surface_0'
          });
          this._log(`Salvage Recovery Marker detected on Floor ${this.wave} (${marker.items.length} lost stacks)!`, 'crit');
        }
      }
    } else {
      const { playerSpawns, enemySpawns } = BSPGenerator.generateArena(this.grid, 24, 24, roomType, this.rng);

      let podBlueprints;
      if (this.missionOptions.enemySquad === 'vanguard') {
        podBlueprints = [['striker_shell', 'aether_fusilier'], ['striker_shell', 'archon_vessel']];
      } else if (this.missionOptions.enemySquad === 'siege') {
        podBlueprints = [['striker_shell', 'aether_fusilier'], ['aether_fusilier', 'archon_vessel']];
      } else if (wave === 1) {
        podBlueprints = [['striker_shell', 'aether_fusilier', 'archon_vessel']];
      } else if (wave === 2) {
        podBlueprints = [['striker_shell', 'aether_fusilier'], ['striker_shell', 'archon_vessel']];
      } else {
        podBlueprints = [['striker_shell', 'aether_fusilier', 'archon_vessel'], ['striker_shell', 'aether_fusilier']];
      }

      playerRoster.forEach((key, idx) => {
        const u = this._spawnRadiantUnit(`p_${idx}`, key, playerSpawns[idx]);
        playerUnits.push(u);
        this.units.push(u);
      });

      let enemyIdx = 0;
      podBlueprints.forEach((groupKeys, podIdx) => {
        const podUnits = [];
        groupKeys.forEach((key) => {
          const spawn = enemySpawns[enemyIdx % enemySpawns.length];
          const u = new UnitController(`e_${enemyIdx}`, UNIT_BLUEPRINTS[key], spawn, this.grid, this.scene);
          this._applyWaveScalingToEnemy(u);
          if (this.missionOptions.fortifiedEnemies) u.addShield(2);
          if (this.missionOptions.acceleratedAT) {
            u.spd = Math.round(u.spd * 1.2);
            u.at = Math.round(1000 / u.spd);
          }
          this.units.push(u);
          podUnits.push(u);
          enemyIdx += 1;
        });
        assignPodThreatTiers(
          podUnits,
          podIdx === 0 ? 'COMBAT' : 'ANTECHAMBER',
          this.wave,
          this.maxWaves,
          this.activeFloorFaction,
          { applyStatBoost: false }
        );
        this.pods.push({ id: podIdx, enemies: podUnits, activated: false });
      });
    }

    this.grid.setFogEnabled(!this.fowDisabled);

    // Strict roguelike persistence: restore squad HP/armor/satchel/dead state across floors (no free heal on Exit)
    if (this.wave > 1 && this.persistedSquadState) {
      for (const u of playerUnits) {
        const saved = this.persistedSquadState.get(u.data.archetype);
        if (!saved) continue;
        u.hp = Math.min(u.maxHp, saved.hp);
        u.armor = saved.armor;
        if (saved.shield !== undefined) u.shield = saved.shield;
        if (saved.focus !== undefined) u.focus = saved.focus;
        if (saved.overdrive !== undefined) u.overdrive = saved.overdrive;
        if (saved.revivedWithPhoenix !== undefined) u.revivedWithPhoenix = Boolean(saved.revivedWithPhoenix);
        if (Array.isArray(saved.satchelCharges)) {
          u.satchelCharges = saved.satchelCharges
            .map((c) => u._buildSatchelSlot(c, c.maxStack ?? 2))
            .filter(Boolean);
        }
        if (u.hp <= 0) {
          this.scene.remove(u.mesh);
        }
      }
    }

    // Clear occupancy during Free Roam so units don't block each other's continuous movement
    for (const u of this.units) {
      this.grid.setOccupant(u.gridPos.x, u.gridPos.y, null, u.surfaceId || 'surface_0');
    }

    this.syncCoverAnchors();
    if (Array.isArray(this._initialHazards) && this._initialHazards.length > 0) {
      for (const h of this._initialHazards) {
        const origin = h.x !== undefined && h.y !== undefined
          ? this.grid.gridToWorld(h.x, h.y, 0.05, h.surfaceId || 'surface_0')
          : h.origin;
        this.spawnHazardZone({
          shape: h.shape || 'CIRCLE',
          layer: (h.element === 'SMOKE' || h.element === 'STEAM') ? 'L2' : (h.layer || 'L0'),
          element: h.element || 'OIL',
          origin,
          radiusMeters: h.radiusMeters ?? 3.0,
          volatility: h.volatility ?? 25,
          turnsRemaining: h.turnsRemaining ?? 99,
          surfaceId: h.surfaceId || 'surface_0'
        });
      }
      this._initialHazards = [];
    }

    this._log(`Floor/Wave ${this.wave}/${this.maxWaves} — Free Roam active. Approach or Field Strike!`, 'system');
    return { playerUnits, pods: this.pods, floor: this.dungeonFloor };
  }

  // --- Live 3D Damage Lab Sandbox ---
  startDamageLab(playerKey = 'knight') {
    if (!this.damageLabMode) {
      this._preLabFowDisabled = this.fowDisabled;
    }
    this.damageLabMode = true;
    this.fowDisabled = true;
    this.isBusy = false;
    this.roomType = 'damage_lab';
    this.wave = 1;
    this.lastAttackReport = null;

    for (const u of this.units) u.dispose();

    this.state = CombatState.BATTLE_START;
    this.activeUnit = null;
    this.pendingSkill = null;
    this._riftCounter = 0;
    this._turnCounter = 0;
    this.logs = [];
    this.winner = null;
    this.pods = [];
    this.units = [];
    this.timeline = [];
    this.tileVolatility.clear();
    this.tileVolatilityPrimers.clear();
    this.clearLingeringZones();
    this.clearDroppedCaches();

    const floor = generateDamageLabRoom();
    this.dungeonFloor = floor;
    this.dungeonState = null;
    this.grid.initialize(floor.width, floor.height);

    for (let y = 0; y < floor.height; y++) {
      for (let x = 0; x < floor.width; x++) {
        const t = floor.tiles[y][x];
        const cell = this.grid.cells[x][y];
        cell.cover = t.cover;
        cell.elevation = t.elevation;
        cell.isBridge = Boolean(t.isBridge);
        cell.isFragileBridge = Boolean(t.isFragileBridge);
        cell.bridgeIntact = t.bridgeIntact !== false;
        cell.isVoid = Boolean(t.isVoid);
        cell.isConduit = Boolean(t.isConduit);
        cell.roomId = t.roomId;
        if (t.isStair && t.stairDir) {
          this.grid.setStair(x, y, t.stairDir, true, t.elevation ?? 0);
        }
      }
    }
    this.grid.setActiveBounds(floor.bounds);
    this.grid.buildThemedFloor('sanctum', new Map([[0, 'sanctum']]));
    this.grid.setFogEnabled(false);

    const conduitGeo = new THREE.CylinderGeometry(0.22, 0.32, 1.35, 8);
    const conduitMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2, roughness: 0.3
    });
    for (let y = 0; y < floor.height; y++) {
      for (let x = 0; x < floor.width; x++) {
        if (floor.tiles[y][x].isConduit) {
          const cMesh = new THREE.Mesh(conduitGeo, conduitMat);
          cMesh.position.copy(this.grid.gridToWorld(x, y, 0.72));
          this.grid.geometryGroup.add(cMesh);
        }
      }
    }
    this.grid._rebuildCoverInstances();

    const playerBp = UNIT_BLUEPRINTS[playerKey] || UNIT_BLUEPRINTS.knight;
    const player = new UnitController('p_0', playerBp, floor.playerSpawn, this.grid, this.scene);
    player.at = 0;
    this.units.push(player);
    this.timeline.push({ kind: 'unit', at: 0, ref: player });

    const dummies = [];
    floor.dummySpawns.forEach((spec, idx) => {
      const bp = DUMMY_BLUEPRINTS[spec.key] || DUMMY_BLUEPRINTS.dummy_neutral;
      const d = new UnitController(`dummy_${idx}`, bp, spec.pos, this.grid, this.scene);
      d.labLabel = spec.label;
      d.at = 100 + idx * 10;
      d.setVisibleInFoW(true);
      this.units.push(d);
      dummies.push(d);
      this.timeline.push({ kind: 'unit', at: d.at, ref: d });
    });

    this.pods.push({ id: 0, roomId: 0, role: 'LAB', enemies: dummies, activated: true, shattered: false });

    if (this.onFocusCell) this.onFocusCell(player.gridPos);
    this._log('Damage Lab ready — tweak stats & strike any dummy.', 'system');
    this._refreshVisibility();
    this.advanceATBar();
    return { player, dummies, floor };
  }

  exitDamageLab() {
    this.damageLabMode = false;
    this.damageLabConfig.forcedRoll = null;
    this.fowDisabled = Boolean(this._preLabFowDisabled);
    this.grid.setFogEnabled(!this.fowDisabled);
  }

  swapLabPlayer(archetypeKey, preserveCustomStats = false) {
    const bp = UNIT_BLUEPRINTS[archetypeKey];
    const oldPlayer = this.units.find((u) => u.data.faction === Faction.RADIANT);
    if (!bp || !oldPlayer) return null;

    const pos = { x: oldPlayer.gridPos.x, y: oldPlayer.gridPos.y, surfaceId: oldPlayer.surfaceId || 'surface_0' };
    const oldAttrs = { ...oldPlayer.attributes };
    const oldOverrides = { ...oldPlayer.statOverrides };
    const oldLoadout = oldPlayer.loadout ? { ...oldPlayer.loadout, themeId: bp.defaultThemeId } : null;
    const oldRank = oldPlayer.rank;
    const oldMastery = oldPlayer.useProgressionMastery;
    const wasActive = this.activeUnit === oldPlayer || this.damageLabMode;

    this.grid.setOccupant(pos.x, pos.y, null, pos.surfaceId);
    oldPlayer.dispose();

    const next = new UnitController(oldPlayer.id, bp, pos, this.grid, this.scene);
    if (preserveCustomStats) {
      next.applyStatUpdate({
        attributes: oldAttrs,
        statOverrides: oldOverrides,
        loadout: oldLoadout,
        rank: oldRank,
        useProgressionMastery: oldMastery,
        resetHp: true
      });
    }
    next.at = 0;
    next.ap = 2;
    next.canMove = true;
    next.canAct = true;

    const uIdx = this.units.indexOf(oldPlayer);
    if (uIdx >= 0) this.units[uIdx] = next;
    for (const entry of this.timeline) {
      if (entry.kind === 'unit' && entry.ref === oldPlayer) entry.ref = next;
    }

    if (wasActive) {
      this.activeUnit = next;
      next.setActiveHighlight(true);
      this.state = CombatState.PLAYER_INPUT;
    }

    this._log(`Damage Lab: switched operative to ${next.data.name}.`, 'player');
    this._refreshVisibility();
    this._notifyHud();
    return next;
  }

  updateLabPlayerLoadout(patch = {}) {
    const player = this.units.find((u) => u.data.faction === Faction.RADIANT);
    if (!player) return null;
    const cur = player.loadout || {
      themeId: player.data.defaultThemeId,
      tier: 1,
      catalystId: null,
      offHandId: 'none',
      armorId: 'medium_carapace',
      trophyId: null,
      consumables: ['cryo_frost_canister', 'grease_oil_flask', 'coagulant_draught', 'adrenaline_injector']
    };
    const nextLoadout = { ...cur, ...patch };
    player.applyOperativeProfile(
      {
        rank: player.rank,
        attributes: player.attributes,
        loadout: nextLoadout
      },
      { preserveHp: false, enableMastery: player.useProgressionMastery }
    );
    player.ap = 2;
    player.canMove = true;
    player.canAct = true;
    player.cooldowns.clear();
    this._notifyHud();
    return player;
  }

  setLabPlayerRank(rank = 7, enableMastery = true) {
    const player = this.units.find((u) => u.data.faction === Faction.RADIANT);
    if (!player) return null;
    player.applyStatUpdate({ rank, useProgressionMastery: enableMastery, resetHp: true });
    this._notifyHud();
    return player;
  }

  healOrRespawnLabDummies() {
    const dummies = this.units.filter((u) => u.isDummy);
    for (const d of dummies) {
      d.clearStatuses();
      d.cooldowns.clear();
      d.armor = d.data.armor ?? 0;
      d.applyStatUpdate({
        resetHp: true,
        shield: d._labTargetShield ?? d.data.startingShield ?? 0
      });
      d.reviveVisuals();
      if (!this.timeline.some((e) => e.kind === 'unit' && e.ref === d)) {
        this.timeline.push({ kind: 'unit', at: 100, ref: d });
      }
    }
    this._log('Damage Lab: all dummies healed & respawned.', 'system');
    this._notifyHud();
    return dummies;
  }

  updateLabDummy(dummyId, patch = {}) {
    const dummy = this.units.find((u) => u.id === dummyId && u.isDummy);
    if (!dummy) return null;

    if (patch.archetypeKey && DUMMY_BLUEPRINTS[patch.archetypeKey]) {
      const bp = DUMMY_BLUEPRINTS[patch.archetypeKey];
      const pos = { x: dummy.gridPos.x, y: dummy.gridPos.y, surfaceId: dummy.surfaceId || 'surface_0' };
      const label = dummy.labLabel;
      const oldAt = dummy.at;
      this.grid.setOccupant(pos.x, pos.y, null, pos.surfaceId);
      dummy.dispose();

      const next = new UnitController(dummy.id, bp, pos, this.grid, this.scene);
      next.labLabel = label;
      next.at = oldAt;
      next.setVisibleInFoW(true);

      const uIdx = this.units.indexOf(dummy);
      if (uIdx >= 0) this.units[uIdx] = next;
      for (const pod of this.pods) {
        const pIdx = pod.enemies.indexOf(dummy);
        if (pIdx >= 0) pod.enemies[pIdx] = next;
      }
      for (const entry of this.timeline) {
        if (entry.kind === 'unit' && entry.ref === dummy) entry.ref = next;
      }
      this._refreshVisibility();
      this._notifyHud();
      return next;
    }

    dummy.applyStatUpdate(patch);
    if (patch.shield !== undefined) {
      dummy._labTargetShield = dummy.shield;
    }
    if (patch.toggleStatus) {
      if (dummy.hasStatus(patch.toggleStatus)) dummy.removeStatus(patch.toggleStatus);
      else dummy.addStatus(patch.toggleStatus, 3, 0, null);
    }
    if (patch.addStatus) dummy.addStatus(patch.addStatus, 3, 0, null);
    if (patch.removeStatus) dummy.removeStatus(patch.removeStatus);
    this._notifyHud();
    return dummy;
  }

  resetLabPlayerTurn() {
    const player = this.units.find((u) => u.data.faction === Faction.RADIANT);
    if (!player) return null;
    player.ap = 2;
    player.canMove = true;
    player.canAct = true;
    player.cooldowns.clear();
    this.activeUnit = player;
    player.setActiveHighlight(true);
    this.state = CombatState.PLAYER_INPUT;
    this._notifyHud();
    return player;
  }

  async beginRoamEncounter({ pod, opening, struckEnemy, striker, extraPods = [] }) {
    for (const u of this.units) {
      if (!u.isDead()) {
        const c = this.grid.worldToGrid(u.mesh.position);
        u.gridPos = { x: c.x, y: c.y };
      }
    }

    const players = this.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    for (const u of players) {
      u.isHiddenInReserve = false;
      if (u.mesh) u.mesh.visible = true;
    }
    if (this.hasRelic('vanguard_plating')) {
      for (const u of players) u.addShield(2);
    }
    const participatingPods = [pod, ...extraPods];
    const podEnemies = [];
    for (const p of participatingPods) {
      const podObj = this.pods.find((po) => po.id === p.id);
      if (podObj) podObj.activated = true;
      const units = (podObj ? podObj.enemies : p.units).filter((e) => !e.isDead());
      for (const e of units) {
        if (!podEnemies.includes(e)) podEnemies.push(e);
      }
    }
    this._ultimateUseCap = Infinity;
    this.syncCoverAnchors();
    for (const player of players) player.ultimateUsesThisEncounter = 0;

    if (this.grid?.isNavWorld3D) {
      for (const u of [...players, ...podEnemies]) {
        if (!u?.mesh?.position) continue;
        const rm = this.grid.getRoomAtWorldPos?.(u.mesh.position);
        if (rm) rm.discovered = true;
      }
      this.grid._syncRoomVisibilityMeshes?.();
    }

    // Snap all participating units to nearest unoccupied positions
    await this._snapUnitsToNearestFreeCells([...players, ...podEnemies]);

    this.timeline = [];
    const relicAtOffset = this.hasRelic('aether_capacitor') ? -10 : 0;
    const hasteOffset = (this.dungeonState?.hasteNextCombat ? -15 : 0) + relicAtOffset;
    if (this.dungeonState) this.dungeonState.hasteNextCombat = false;

    const sortedPlayers = [...players].sort((a, b) => b.spd - a.spd);
    const sortedEnemies = [...podEnemies].sort((a, b) => b.spd - a.spd);

    if (opening === 'PREEMPTIVE') {
      const orderedPlayers = [
        ...(striker && !striker.isDead() ? [striker] : []),
        ...sortedPlayers.filter((u) => u !== striker)
      ];
      orderedPlayers.forEach((u, idx) => {
        const at = idx === 0 ? 0 : idx === 1 ? 4 : 13 + (idx - 2) * 8;
        this.timeline.push({ kind: 'unit', at, ref: u });
      });
    } else if (opening === 'AMBUSH') {
      sortedPlayers.forEach((u, idx) => {
        const spdTerm = Math.max(0, Math.round(1000 / u.spd) - 8);
        const at = Math.max(0, 8 + idx * 8 + spdTerm + hasteOffset);
        this.timeline.push({ kind: 'unit', at, ref: u });
      });
    } else {
      sortedPlayers.forEach((u, idx) => {
        const spdTerm = Math.max(0, Math.round(1000 / u.spd) - 8);
        const at = Math.max(0, idx * 8 + spdTerm + hasteOffset);
        this.timeline.push({ kind: 'unit', at, ref: u });
      });
    }

    if (opening === 'PREEMPTIVE' && struckEnemy && !struckEnemy.isDead()) {
      const dealt = struckEnemy.takeDamage(2, true);
      this._emitFloat(struckEnemy.mesh.position.clone(), `-${dealt} STRIKE`, 'crit');
      if (striker?.data?.archetype === 'stormcaller' && !struckEnemy.isDead()) {
        struckEnemy.addStatus(StatusType.SHOCKED, 1, 0, striker);
        this._emitFloat(struckEnemy.mesh.position.clone(), 'SHOCKED', 'shield');
      }
    }

    const anyShattered = participatingPods.some((p) => this.pods.find((po) => po.id === p.id)?.shattered);
    const shatterPenalty = anyShattered ? 20 : 0;
    sortedEnemies.forEach((e, idx) => {
      if (e.isDead()) return;
      e.inCombat = true;
      e.setVisibleInFoW(true);
      const spdTerm = Math.max(0, Math.round(1000 / e.spd) - 8);
      let at;
      if (opening === 'PREEMPTIVE') {
        at = 9 + idx * 8 + spdTerm + shatterPenalty;
      } else if (opening === 'AMBUSH') {
        at = (idx < 2 ? idx * 4 : 12 + (idx - 2) * 8) + spdTerm + shatterPenalty;
      } else {
        at = 3 + idx * 7 + spdTerm + shatterPenalty;
      }
      this.timeline.push({ kind: 'unit', at, ref: e });
    });

    if (opening === 'PREEMPTIVE') {
      await this._scatterSquadForCover(players, striker, podEnemies);
    } else if (opening === 'STANDARD') {
      await this._triggerPodScampers([{ id: pod.id, enemies: podEnemies }]);
    }

    this._refreshVisibility();
    for (const e of podEnemies) {
      if (!e.isDead()) e.setVisibleInFoW(true);
    }
    this.advanceATBar();
  }

  async _scatterSquadForCover(players, striker, enemies) {
    if (this.grid?.isNavWorld3D) {
      const enemyPos = enemies[0]?.mesh?.position;
      if (!enemyPos) return;
      const anchors = (this.coverAnchors || []).filter((a) => a && !a.destroyed && a.snapPosition);
      if (!anchors.length) return;

      const moves = [];
      const claimedIds = new Set();
      for (const u of players) {
        if (u.isDead() || u === striker || !u.mesh?.position) continue;
        const maxM = Math.min(8.0, u.getMaxMoveMeters?.(this.hazardZones) ?? 8.0);
        let bestAnchor = null;
        let bestScore = -Infinity;
        for (const a of anchors) {
          if (claimedIds.has(a.id)) continue;
          const d = Math.hypot(a.snapPosition.x - u.mesh.position.x, a.snapPosition.z - u.mesh.position.z);
          if (d < 0.8 || d > maxM) continue;
          if (Math.abs((a.snapPosition.y ?? 0) - (u.mesh.position.y - 0.9)) > 2.4) continue;
          const toThreatX = enemyPos.x - a.snapPosition.x;
          const toThreatZ = enemyPos.z - a.snapPosition.z;
          const len = Math.hypot(toThreatX, toThreatZ) || 1;
          const dot = ((a.outwardNormal?.x ?? 0) * toThreatX + (a.outwardNormal?.z ?? 0) * toThreatZ) / len;
          const covBonus = a.coverType === 'HIGH' ? 12 : 8;
          const score = covBonus + dot * 8 - d * 0.4;
          if (score > bestScore) {
            bestScore = score;
            bestAnchor = a;
          }
        }
        if (bestAnchor) {
          const nav = this.grid.findNavPath(u.mesh.position, bestAnchor.snapPosition, {
            maxMeters: maxM,
            unitRadius: u.bodyRadius ?? 0.45
          });
          if (nav.reachable && nav.points.length >= 2) {
            claimedIds.add(bestAnchor.id);
            this._emitFloat(u.mesh.position.clone(), 'COVER!', 'shield');
            moves.push(u.moveAlongWorldPath(nav.points));
          }
        }
      }
      if (moves.length > 0) {
        this._log('Preemptive advantage! Squad scatters for cover.', 'player');
        await Promise.all(moves);
      }
      return;
    }

    const enemyAnchor = enemies[0]?.gridPos;
    if (!enemyAnchor) return;

    const tweens = [];
    for (const u of players) {
      if (u.isDead() || u === striker) continue;
      const reachable = this.grid.getReachableCells({ ...u.gridPos, surfaceId: u.surfaceId }, u.getEffectiveMoveRange());
      let bestCell = null;
      let bestScore = 0;

      for (const c of reachable) {
        if (this.grid.isSolid(c.x, c.y, c.surfaceId)) continue;
        const directional = this.grid.getCoverFacingThreat(
          { x: c.x, y: c.y },
          enemyAnchor
        );
        const adjacent = this.grid.getBestAdjacentCover(c.x, c.y);
        const coverScore = directional * 10 + adjacent * 3;
        if (coverScore <= 0) continue;
        const score = coverScore - c.dist * 0.4;
        if (score > bestScore) {
          bestScore = score;
          bestCell = c;
        }
      }

      if (bestCell) {
        this.grid.setOccupant(u.gridPos.x, u.gridPos.y, null, u.surfaceId);
        u.gridPos = { x: bestCell.x, y: bestCell.y };
        u.surfaceId = bestCell.surfaceId || u.surfaceId;
        this.grid.setOccupant(bestCell.x, bestCell.y, u, u.surfaceId);
        this._emitFloat(u.mesh.position.clone(), 'COVER!', 'shield');
        tweens.push(u.tweenToCell(bestCell, 260));
      }
    }

    if (tweens.length > 0) {
      this._log('Preemptive advantage! Squad scatters for cover.', 'player');
      await Promise.all(tweens);
    }
  }

  async _snapUnitsToNearestFreeCells(unitList) {
    if (this.grid?.isNavWorld3D) {
      const placed = [];
      for (const u of unitList) {
        if (u.isDead() || !u.mesh?.position) continue;
        const cur = { x: u.mesh.position.x, y: Math.max(0, u.mesh.position.y - 0.9), z: u.mesh.position.z };
        const sep = resolveContinuousUnitCollision(cur, u.bodyRadius ?? 0.45, placed, this.grid, 'nav3d');
        const samp = this.grid.sampleWalkableSurface(sep.x, sep.z, cur.y, 2.5);
        const wy = samp ? samp.y : cur.y;
        u.mesh.position.set(sep.x, wy + 0.9, sep.z);
        u.surfaceId = 'nav3d';
        u.gridPos = this.grid.worldToGrid(u.mesh.position);
        placed.push(u);
      }
      return;
    }

    if (typeof this.grid.clearAllOccupants === 'function') {
      this.grid.clearAllOccupants();
    } else {
      for (const surf of this.grid.surfaceRegistry.surfaces.values()) {
        for (const cell of surf.cells.values()) {
          cell.occupant = null;
        }
      }
    }

    const tweens = [];
    for (const u of unitList) {
      if (u.isDead()) continue;
      const surfId = u.surfaceId || 'surface_0';
      const start = this.grid.worldToGrid(u.mesh.position);
      const targetElev = this.grid.getElevation(start.x, start.y, surfId);
      const cell = this._bfsNearestFreeCell(start, targetElev, surfId);
      u.gridPos = { x: cell.x, y: cell.y };
      u.surfaceId = surfId;
      this.grid.setOccupant(cell.x, cell.y, u, surfId);
      tweens.push(u.tweenToCell({ x: cell.x, y: cell.y, surfaceId: surfId }, 200));
    }
    await Promise.all(tweens);
  }

  _bfsNearestFreeCell(origin, targetElev, surfaceId = 'surface_0') {
    const queue = [origin];
    const visited = new Set([`${origin.x},${origin.y}`]);
    const dirs = [
      { x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }
    ];
    while (queue.length > 0) {
      const c = queue.shift();
      if (
        !this.grid.isSolid(c.x, c.y, surfaceId) &&
        this.grid.getElevation(c.x, c.y, surfaceId) === targetElev
      ) {
        return c;
      }
      for (const d of dirs) {
        const nx = c.x + d.x;
        const ny = c.y + d.y;
        const k = `${nx},${ny}`;
        if (!this.grid.getCell(nx, ny, surfaceId) || visited.has(k)) continue;
        visited.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
    return origin;
  }

  startBattle(roomType = this.roomType, options = this.missionOptions, wave = 1) {
    if (this.damageLabMode) this.exitDamageLab();
    this.roomType = roomType;
    this.missionOptions = options || {};
    this.wave = wave;
    this.isBusy = false;
    this.lastAttackReport = null;

    for (const u of this.units) u.dispose();

    this.state = CombatState.BATTLE_START;
    this.activeUnit = null;
    this.pendingSkill = null;
    this._riftCounter = 0;
    this._turnCounter = 0;
    this.logs = [];
    this.winner = null;
    this.pods = [];
    this.clearDroppedCaches();
    this.extractionMode = this.missionOptions.extractionMode || 'standard';
    this.activeFloorFaction = resolveFloorFaction(roomType, null, this.missionOptions.enemyFaction);
    if (wave <= 1) {
      this.expeditionPouch = createEmptyPouch();
      this.pendingOverflowQueue = [];
      this.lastLootSweep = null;
    }

    const { playerSpawns, enemySpawns } = BSPGenerator.generateArena(this.grid, 24, 24, roomType, this.rng);

    const playerRoster = ['knight', 'ranger', 'stormcaller', 'lithomancer'];

    // 6B Escalating Wave Composition (or Mission Menu override)
    let podBlueprints;
    if (this.missionOptions.enemySquad === 'vanguard') {
      podBlueprints = [['striker_shell', 'aether_fusilier'], ['striker_shell', 'archon_vessel']];
    } else if (this.missionOptions.enemySquad === 'siege') {
      podBlueprints = [['striker_shell', 'aether_fusilier'], ['aether_fusilier', 'archon_vessel']];
    } else if (wave === 1) {
      podBlueprints = [['striker_shell', 'aether_fusilier', 'archon_vessel']];
    } else if (wave === 2) {
      podBlueprints = [['striker_shell', 'aether_fusilier'], ['striker_shell', 'archon_vessel']];
    } else {
      podBlueprints = [['striker_shell', 'aether_fusilier', 'archon_vessel'], ['striker_shell', 'aether_fusilier']];
    }

    this.units = [];
    this.timeline = [];

    playerRoster.forEach((key, idx) => {
      const u = new UnitController(`p_${idx}`, UNIT_BLUEPRINTS[key], playerSpawns[idx], this.grid, this.scene);
      if (this.missionOptions.acceleratedAT) {
        u.spd = Math.round(u.spd * 1.2);
        u.at = Math.round(1000 / u.spd);
      }
      u.at += idx;
      this.units.push(u);
      this.timeline.push({ kind: 'unit', at: u.at, ref: u });
    });

    // Spawn dormant enemy pods (3C: kept off AT-Bar until spotted!)
    let enemyIdx = 0;
    podBlueprints.forEach((groupKeys, podIdx) => {
      const podUnits = [];
      groupKeys.forEach((key) => {
        const spawn = enemySpawns[enemyIdx % enemySpawns.length];
        const u = new UnitController(`e_${enemyIdx}`, UNIT_BLUEPRINTS[key], spawn, this.grid, this.scene);
        this._applyWaveScalingToEnemy(u);
        if (this.missionOptions.fortifiedEnemies) u.addShield(2);
        if (this.missionOptions.acceleratedAT) {
          u.spd = Math.round(u.spd * 1.2);
          u.at = Math.round(1000 / u.spd);
        }
        u.setVisibleInFoW(false);
        this.units.push(u);
        podUnits.push(u);
        enemyIdx += 1;
      });
      assignPodThreatTiers(
        podUnits,
        podIdx === 0 ? 'COMBAT' : 'ANTECHAMBER',
        this.wave,
        this.maxWaves,
        this.activeFloorFaction,
        { applyStatBoost: false }
      );
      this.pods.push({ id: podIdx, enemies: podUnits, activated: false });
    });
    this._ultimateUseCap = Infinity;
    this.syncCoverAnchors();
    for (const player of this.units.filter((u) => u.data.faction === Faction.RADIANT)) {
      player.ultimateUsesThisEncounter = 0;
    }

    this._log(`Wave ${this.wave}/${this.maxWaves} — Radiant Squad deployed.`, 'system');
    this._refreshVisibility();

    // Activate any pod immediately visible from spawn (without scampering on turn 0 if desired, or scamper!)
    for (const pod of this.pods) {
      if (pod.enemies.some((e) => this.grid.isCellVisible(e.gridPos.x, e.gridPos.y))) {
        pod.activated = true;
        pod.enemies.forEach((e, idx) => {
          e.setVisibleInFoW(this.fowDisabled || this.grid.isCellVisible(e.gridPos.x, e.gridPos.y));
          this.timeline.push({ kind: 'unit', at: e.at + idx + 4, ref: e });
        });
      }
    }

    this.advanceATBar();
  }

  _getBonusForTurn(turnNum) {
    if (turnNum <= 0 || turnNum % 4 !== 0) return null;
    const livingUnits = this.units.filter((u) => !u.isDead()).length;
    const maxSlots = this.wave <= 1 ? 1 : Math.min(2, Math.max(1, Math.floor(livingUnits / 4)));
    const slotInterval = Math.max(4, Math.ceil(livingUnits / maxSlots));
    if (turnNum % slotInterval !== 0) return null;
    return AT_BONUSES[(Math.floor(turnNum / slotInterval) - 1) % AT_BONUSES.length];
  }

  // --- Trails AT-Bar Advancement ---
  async advanceATBar() {
    if (this._checkBattleEnd()) return;
    this.state = CombatState.AT_ADVANCE;

    this.timeline = this.timeline.filter((e) => e.kind === 'rift' || !e.ref.isDead());
    this.timeline.sort((a, b) => a.at - b.at);

    const next = this.timeline[0];
    if (!next) return;

    const delta = next.at;
    for (const entry of this.timeline) entry.at -= delta;

    // Handle Virtual Rift Detonation Event
    if (next.kind === 'rift') {
      this.timeline.shift();
      this.state = CombatState.EXECUTING_ACTION;
      const riftData = this.grid.activeRifts.get(next.ref);
      const riftCenter = riftData?.center;
      const hits = this.grid.detonateRift(next.ref);
      if (riftCenter) {
        if (this.onFocusCell) this.onFocusCell(riftCenter);
        if (this.onShake) this.onShake(0.22, 160);
        if (this.vfx) {
          this.vfx.spawnRiftDetonation(this.grid.gridToWorld(riftCenter.x, riftCenter.y, 0));
        }
      }
      this._log(`Telegraphed Rift detonates! (${hits.length} hit${hits.length === 1 ? '' : 's'})`, 'rift');
      for (const hit of hits) {
        const pos = hit.unit.mesh.position.clone();
        const dealt = hit.unit.takeDamage(hit.damage, false);
        this._emitFloat(pos, `-${dealt}`, 'crit');
        this._log(`${hit.unit.data.name} takes ${dealt} Rift DMG!`, 'enemy');
      }
      if (riftData?.cells) {
        this.spawnLingeringZone({
          cells: riftData.cells,
          turnsRemaining: 2,
          ownerId: riftData.source?.id ?? null,
          ownerSide: 'ENEMY',
          kind: 'RIFT',
          tickDamage: 2,
          applyStatus: null,
          destroysCoverOnCast: true
        });
      }
      this._notifyHud();
      await sleep(320);
      if (!this._checkBattleEnd()) this.advanceATBar();
      return;
    }

    // Unit Turn Start
    this._turnCounter += 1;
    const slotBonus = this._getBonusForTurn(this._turnCounter);

    for (const u of this.units) u.setActiveHighlight(false);
    this.activeUnit = next.ref;
    this.activeUnit.setActiveHighlight(true);
    if (this.onFocusCell && (this.activeUnit.data.faction === Faction.RADIANT || this.grid.isCellVisible(this.activeUnit.gridPos.x, this.activeUnit.gridPos.y))) {
      this.onFocusCell(this.activeUnit.gridPos);
    }
    this.state = CombatState.UNIT_TURN_START;

    const bleedDmg = this.activeUnit.onTurnStart();
    if (bleedDmg > 0) {
      this._emitFloat(this.activeUnit.mesh.position.clone(), `-${bleedDmg} BLEED`, 'damage');
    }
    this._tickLingeringZonesForUnit(this.activeUnit);
    this.grid.tickBulwarksForOwner(this.activeUnit.id);

    if (this.activeUnit.isDead()) {
      this.activeUnit.setActiveHighlight(false);
      this.advanceATBar();
      return;
    }

    if (this.activeUnit.skipNextTurn) {
      this.activeUnit.skipNextTurn = false;
      this._log(`${this.activeUnit.data.name}'s turn is skipped by Chrono-Snare!`, 'rift');
      this.endActiveUnitTurn();
      return;
    }

    // Apply 1B AT-Bar Turn Bonus
    if (slotBonus === 'HEAL') {
      const rawHeal = Math.max(1, Math.round(this.activeUnit.maxHp * 0.25));
      const healAmt = this.wave <= 1 ? Math.min(2, rawHeal) : rawHeal;
      this.activeUnit.heal(healAmt);
      this._emitFloat(this.activeUnit.mesh.position.clone(), `+${healAmt} HP`, 'heal');
      this._log(`${this.activeUnit.data.name} triggers AT-Bar HEAL (+${healAmt} HP)!`, 'player');
    } else if (slotBonus === 'CRIT') {
      this.activeUnit.hasAtCritBonus = true;
      this._emitFloat(this.activeUnit.mesh.position.clone(), 'CRIT TURN', 'crit');
      this._log(`${this.activeUnit.data.name} gains AT-Bar CRIT BONUS!`, 'player');
    } else if (slotBonus === 'ZERO_AP') {
      this.activeUnit.hasZeroApAvailable = true;
      this._emitFloat(this.activeUnit.mesh.position.clone(), 'ZERO AP', 'shield');
      this._log(`${this.activeUnit.data.name} gains AT-Bar ZERO AP!`, 'player');
    }

    this._log(`${this.activeUnit.data.name}'s turn begins (2 AP).`,
      this.activeUnit.data.faction === Faction.RADIANT ? 'player' : 'enemy'
    );
    this._notifyHud();

    if (this.activeUnit.data.faction === Faction.RADIANT) {
      this.state = CombatState.PLAYER_INPUT;
      this._notifyHud();
    } else {
      this.state = CombatState.AI_THINKING;
      this._notifyHud();
      await sleep(280);
      await this._runEnemyTurn(this.activeUnit);
    }
  }

  endActiveUnitTurn() {
    if (!this.activeUnit) return;
    this.activeUnit.finishTurn(this._turnCounter);
    this.activeUnit.setActiveHighlight(false);
    const entry = this.timeline.find((e) => e.kind === 'unit' && e.ref === this.activeUnit);
    if (entry) {
      entry.at = this.activeUnit.computeNextATDelay();
    }
    this.activeUnit = null;
    this.pendingSkill = null;
    this.advanceATBar();
  }

  // --- Deterministic Preview for Trails AT-Bar UI ---
  getTurnOrderPreview(count = 10) {
    let unitSlotIdx = 0;
    return [...this.timeline]
      .filter((e) => e.kind === 'rift' || !e.ref.isDead())
      .sort((a, b) => a.at - b.at)
      .slice(0, count)
      .map((e) => {
        let bonus = null;
        if (e.kind === 'unit') {
          unitSlotIdx += 1;
          bonus = this._getBonusForTurn(this._turnCounter + unitSlotIdx);
        }
        const isRift = e.kind === 'rift';
        const u = isRift ? null : e.ref;
        const elev = !u
          ? 0
          : (this.grid?.getElevation?.(u.gridPos?.x ?? 0, u.gridPos?.y ?? 0, u.surfaceId) ?? 0);
        return {
          kind: e.kind,
          at: e.at,
          bonus,
          id: isRift ? e.ref : u.id,
          name: isRift ? 'Rift Detonation' : u.data.name,
          archetype: isRift ? 'rift' : u.data.archetype,
          color: isRift ? 0xd926f2 : u.data.color,
          faction: isRift ? Faction.MAGITECH_AI : u.data.faction,
          hp: u ? u.hp : null,
          maxHp: u ? u.maxHp : null,
          shield: u ? (u.shield || 0) : 0,
          elevation: elev,
          isDummy: u ? Boolean(u.isDummy) : false
        };
      });
  }

  previewATOrderWithDelay(unit, extraActionDelay, count = 10) {
    if (!unit) return this.getTurnOrderPreview(count);
    const projectedTurnDelay = Math.max(15, unit.turnActionDelay + extraActionDelay);
    const projectedAT = Math.round(projectedTurnDelay * (100 / unit.spd));

    let unitSlotIdx = 0;
    return this.timeline
      .filter((e) => e.kind === 'rift' || !e.ref.isDead())
      .map((e) => {
        const isRift = e.kind === 'rift';
        const u = isRift ? null : e.ref;
        const isTarget = e.kind === 'unit' && u === unit;
        const elev = !u
          ? 0
          : (this.grid?.getElevation?.(u.gridPos?.x ?? 0, u.gridPos?.y ?? 0, u.surfaceId) ?? 0);
        return {
          kind: e.kind,
          at: isTarget ? projectedAT : e.at,
          isGhost: isTarget,
          id: isRift ? e.ref : u.id,
          name: isRift ? 'Rift Detonation' : u.data.name,
          archetype: isRift ? 'rift' : u.data.archetype,
          color: isRift ? 0xd926f2 : u.data.color,
          faction: isRift ? Faction.MAGITECH_AI : u.data.faction,
          hp: u ? u.hp : null,
          maxHp: u ? u.maxHp : null,
          shield: u ? (u.shield || 0) : 0,
          elevation: elev,
          isDummy: u ? Boolean(u.isDummy) : false
        };
      })
      .sort((a, b) => a.at - b.at)
      .slice(0, count)
      .map((item) => {
        if (item.kind === 'unit') {
          unitSlotIdx += 1;
          item.bonus = this._getBonusForTurn(this._turnCounter + unitSlotIdx);
        } else {
          item.bonus = null;
        }
        return item;
      });
  }

  // --- Action Execution (2C Action-Summed Delays + Hard Input Gate) ---
  async executeAction(unit, action) {
    if (this.isBusy) return;
    this.isBusy = true;
    this.state = CombatState.EXECUTING_ACTION;
    this._notifyHud();
    const actionId = ++this._actionCounter;
    const enemiesBefore = this.units.filter((participant) =>
      participant.data.faction === Faction.MAGITECH_AI && !participant.isDead()
    );
    for (const participant of this.units) participant.beginOverdriveAction?.(actionId);

    try {
      if (action.type === 'move') {
        const moveTarget = action.worldDestination
          ? { worldDestination: action.worldDestination, surfaceId: action.surfaceId }
          : action.path;
        await this._executeMove(unit, moveTarget, false, false, 0);
      } else if (action.type === 'move_and_attack') {
        const moveTarget = action.worldDestination
          ? { worldDestination: action.worldDestination, surfaceId: action.surfaceId }
          : action.path;
        await this._executeMove(unit, moveTarget, false, false, 0);
        if (!unit.isDead() && action.targetUnit && !action.targetUnit.isDead()) {
          if (action.skillId) {
            await this._executeSkill(unit, SKILLS[action.skillId], action.targetUnit.gridPos, action.targetUnit);
          } else {
            unit.spendAp(1, 20);
            const atkDef = action.attackId ? BASIC_ATTACKS[action.attackId] : null;
            await this._resolveAttack(unit, action.targetUnit, {
              ...(atkDef || { damageMult: 1.0 }),
              isProjectile: false
            });
          }
        }
      } else if (action.type === 'basic_attack') {
        unit.spendAp(1, 20);
        const atkDef = action.attackId ? BASIC_ATTACKS[action.attackId] : null;
        if (atkDef) {
          await this._resolveAttack(unit, action.targetUnit, {
            ...atkDef,
            isProjectile: !atkDef.isMelee
          });
        } else {
          await this._resolveAttack(unit, action.targetUnit, {
            damageMult: 1.0,
            isProjectile: unit.data.attackRange > 1
          });
        }
      } else if (action.type === 'take_cover' || action.type === 'TAKE_COVER') {
        if (!this.coverAnchors || this.coverAnchors.length === 0) this.syncCoverAnchors();
        const uPos = unit.mesh?.position || this.grid.gridToWorld(unit.gridPos.x, unit.gridPos.y, 0.9, unit.surfaceId);
        let chosen = action.anchorId
          ? this.coverAnchors.find((a) => a.id === action.anchorId && !a.destroyed)
          : null;
        if (!chosen) {
          let bestDist = Infinity;
          for (const a of this.coverAnchors) {
            if (!a || a.destroyed) continue;
            if ((a.gridPos?.surfaceId || 'surface_0') !== (unit.surfaceId || 'surface_0')) continue;
            const d = Math.hypot(a.snapPosition.x - uPos.x, a.snapPosition.z - uPos.z);
            if (d <= (a.snapRadiusMeters ?? 2.5) && d < bestDist) {
              bestDist = d;
              chosen = a;
            }
          }
        }
        if (chosen) {
          await unit.moveToWorldPosition(chosen.snapPosition, chosen.gridPos.surfaceId, this.grid);
          unit.setFacingAngle(chosen.braceFacingDeg, true);
          unit.coverState = {
            inCover: true,
            coverType: chosen.coverType,
            anchorId: chosen.id,
            isBraced: true
          };
          unit.addStatus(StatusType.BRACED, 1, 0, unit);
          unit.spendAp(1, 10);
          if (unit.mesh?.position) {
            this.vfx?.spawnShieldHexFlash?.(unit.mesh.position);
            this._emitFloat(unit.mesh.position.clone(), `BRACED (${chosen.coverType})`, 'shield');
          }
          this._log(`${unit.data.name} snaps to ${chosen.coverType} Cover and braces (${Math.round(chosen.braceFacingDeg)}° · 1 AP).`, 'player');
        } else {
          // Field brace fallback if no anchor within 2.5m
          unit.coverState = { inCover: false, coverType: 'NONE', anchorId: null, isBraced: true };
          unit.addStatus(StatusType.BRACED, 1, 0, unit);
          unit.spendAp(1, 10);
          if (unit.mesh?.position) this._emitFloat(unit.mesh.position.clone(), 'BRACED', 'shield');
          this._log(`${unit.data.name} braces in open stance (1 AP).`, 'player');
        }
      } else if (action.type === 'overwatch') {
        if (!unit.hasStatus(StatusType.PINNED) && !unit.hasStatus(StatusType.PANICKED) && !unit.isStaggered) {
          unit.isOverwatching = true;
          const resolved = unit.getResolvedStats();
          unit.reactionCharges = resolved.breakpoints?.dex7 ? 2 : 1;
          const originW = unit.mesh?.position
            ? { x: unit.mesh.position.x, y: unit.mesh.position.y, z: unit.mesh.position.z }
            : this.grid.gridToWorld(unit.gridPos.x, unit.gridPos.y, 0.9, unit.surfaceId);
          const aimDeg = action.aimAngleDeg ?? unit.facingAngleDeg ?? 0;
          unit.setFacingAngle(aimDeg, false);
          unit.overwatchCone = {
            origin: originW,
            aimAngleDeg: normalizeDeg(aimDeg),
            halfAngleDeg: action.halfAngleDeg ?? 40,
            rangeMeters: action.rangeMeters ?? 12.0
          };
          unit.spendAp(action.apCost ?? 1, 20);
          this._log(
            `${unit.data.name} sets 360° Overwatch Cone (${Math.round(aimDeg)}°${unit.reactionCharges > 1 ? ' · Shadow Reflex ×2' : ''}).`,
            'player'
          );
        }
      } else if (action.type === 'hunker') {
        unit.addStatus(StatusType.HUNKERED, 1, 0, unit);
        unit.addStatus(StatusType.BRACED, 1, 0, unit);
        unit.addStatus(StatusType.IMMUNE, 1, 0, unit);
        if (unit.coverState) unit.coverState.isBraced = true;
        unit.spendAp(1, 10);
        this._emitFloat(unit.mesh.position.clone(), 'GUARD', 'shield');
        this._log(`${unit.data.name} braces in cover (2× Cover + Status Resist · 1 AP).`, 'player');
      } else if (action.type === 'skill') {
        await this._executeSkill(unit, SKILLS[action.skillId], action.targetCell, action.targetUnit);
      } else if (action.type === 'directional') {
        await this._executeDirectionalArt(unit, action);
      } else if (action.type === 'ultimate') {
        await this._executeUltimate(unit, action);
      } else if (action.type === 'consumable') {
        await this._executeConsumable(unit, action.consumableId, action.targetCell, action.targetUnit);
      } else if (action.type === 'loot_cache') {
        await this._executeLootCachePickup(unit, action.cacheId || action.targetCell);
      } else if (action.type === 'face') {
        const angle =
          action.angleDeg ??
          (action.targetCell ? getAimAngleDeg(unit.gridPos, action.targetCell) : unit.facingAngleDeg ?? 0);
        unit.setFacingAngle(angle, action.animate !== false);
        const dirs = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
        const cardinal = dirs[Math.round((((angle % 360) + 360) % 360) / 45) % 8];
        this._log(`${unit.data.name} faces ${cardinal} (${Math.round(((angle % 360) + 360) % 360)}° · 0 AP).`, 'player');
      } else if (action.type === 'wait') {
        unit.canMove = false;
        unit.hasMovedThisTurn = true;
        unit.canAct = false;
        unit.ap = 0; // Minimum floor of 15 enforced in computeNextATDelay()
        this._log(`${unit.data.name} ends turn.`, 'system');
      }

      for (const enemy of enemiesBefore) {
        if (enemy.isDead()) this._recordEnemyKill(unit, enemy);
      }
      this._refreshVisibility();
    } finally {
      for (const participant of this.units) participant.endOverdriveAction?.(actionId);
      this.isBusy = false;
    }

    if (this.damageLabMode && this.damageLabConfig.sandboxInfiniteAp && unit.data.faction === Faction.RADIANT && action.type !== 'wait' && !unit.isDead()) {
      unit.ap = 2;
      unit.canMove = true;
      unit.hasMovedThisTurn = false;
      unit.remainingMoveMeters = unit.getMaxMoveMeters?.(this.hazardZones) ?? 8.0;
      unit.canAct = true;
      unit.cooldowns.clear();
      unit.coatingUsedThisTurn = false;
      for (const ch of unit.satchelCharges || []) ch.count = ch.maxStack ?? 2;
    }

    this._notifyHud();
    if (this._checkBattleEnd()) return;

    const isCombatAction =
      action.type === 'basic_attack' ||
      action.type === 'move_and_attack' ||
      action.type === 'skill' ||
      action.type === 'directional' ||
      action.type === 'ultimate' ||
      action.type === 'overwatch' ||
      action.type === 'take_cover' ||
      action.type === 'TAKE_COVER' ||
      action.type === 'hunker';
    const isSandboxInfinite =
      this.damageLabMode &&
      this.damageLabConfig.sandboxInfiniteAp &&
      unit.data.faction === Faction.RADIANT;
    const turnDone =
      unit.isDead() ||
      action.type === 'wait' ||
      (!isSandboxInfinite && (isCombatAction || (unit.ap <= 0 && unit.hasMovedThisTurn)));

    if (unit.data.faction !== Faction.RADIANT && !unit.isDead() && turnDone) {
      await sleep(enemyActionPauseMs(action, true));
    }

    if (turnDone) {
      this.endActiveUnitTurn();
    } else if (unit.data.faction === Faction.RADIANT) {
      this.state = CombatState.PLAYER_INPUT;
      this._notifyHud();
    }
  }

  evaluateMagicAttunement(unit, itemOrSkill) {
    const requiresAttunement = Boolean(itemOrSkill?.isTrophy || itemOrSkill?.isMagicRelic);
    if (!requiresAttunement) {
      return {
        requiresAttunement: false,
        isPenalized: false,
        apCost: itemOrSkill?.apCost ?? 1,
        atDelayPenalty: 0,
        potencyMult: 1.0,
        aimPenalty: 0,
        miscastChance: 0,
        selfVolatilityAmount: 0,
        adjacentMagicAlly: false
      };
    }
    if (unit?.isMagicCapable !== false) {
      return {
        requiresAttunement: true,
        isPenalized: false,
        apCost: itemOrSkill?.apCost ?? 1,
        atDelayPenalty: 0,
        potencyMult: 1.0,
        aimPenalty: 0,
        miscastChance: 0,
        selfVolatilityAmount: 0,
        adjacentMagicAlly: false
      };
    }
    const adjacentMagicAlly = this.units.some(
      (ally) =>
        ally &&
        ally !== unit &&
        !ally.isDead() &&
        ally.data.faction === unit.data.faction &&
        ally.isMagicCapable !== false &&
        (ally.surfaceId || 'surface_0') === (unit.surfaceId || 'surface_0') &&
        Math.max(Math.abs(ally.gridPos.x - unit.gridPos.x), Math.abs(ally.gridPos.y - unit.gridPos.y)) <= 1
    );
    const rules = INVENTORY_CONFIG.nonMageScrollRules;
    return {
      requiresAttunement: true,
      isPenalized: true,
      apCost: Math.max(rules.apCost ?? 2, itemOrSkill?.apCost ?? 1),
      atDelayPenalty: rules.atDelayPenalty ?? 15,
      potencyMult: rules.potencyMult ?? rules.potencyMultiplier ?? 0.65,
      aimPenalty: -35,
      miscastChance: (rules.selfVolatilityChance ?? 0.25) * (adjacentMagicAlly ? 0.5 : 1),
      selfVolatilityAmount: rules.selfVolatilityAmount ?? 35,
      adjacentMagicAlly
    };
  }

  isRangedLineBlockedBySmoke(fromPos, toPos) {
    if (!fromPos || !toPos) return false;
    const smokeZones = this.lingeringZones.filter((z) => z.kind === 'SMOKE_CLOUD');
    if (smokeZones.length === 0) return false;
    const isSmokeCell = (cx, cy) =>
      smokeZones.some((z) => z.cells.some((c) => c.x === cx && c.y === cy));
    const dx = toPos.x - fromPos.x;
    const dy = toPos.y - fromPos.y;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sx = Math.round(fromPos.x + dx * t);
      const sy = Math.round(fromPos.y + dy * t);
      if (isSmokeCell(sx, sy)) return true;
    }
    return false;
  }

  getAdjacentLootCaches(unit) {
    if (!unit || !this.droppedCaches?.length) return [];
    if (this.grid?.isNavWorld3D && unit.mesh?.position) {
      const uPos = unit.mesh.position;
      const uFootY = Math.max(0, uPos.y - 0.9);
      return this.droppedCaches.filter((c) => {
        const w = c.worldPos || (c.mesh?.position) || this.grid.gridToWorld(c.x, c.y, 0);
        return Math.hypot(w.x - uPos.x, w.z - uPos.z) <= 2.8 && Math.abs((w.y ?? uFootY) - uFootY) <= 2.2;
      });
    }
    const surf = unit.surfaceId || 'surface_0';
    return this.droppedCaches.filter(
      (c) =>
        (c.surfaceId || 'surface_0') === surf &&
        Math.max(Math.abs(c.x - unit.gridPos.x), Math.abs(c.y - unit.gridPos.y)) <= 1
    );
  }

  spawnLootCacheAt(x, y, items = [], tier = 'STANDARD_MOB', opts = {}) {
    const cleanItems = (items || [])
      .filter((it) => it && it.itemId && (it.count ?? 1) > 0 && getItemDef(it.itemId))
      .map((it) => ({ itemId: it.itemId, count: Math.max(1, it.count || 1), meta: it.meta ? { ...it.meta } : {} }));
    if (cleanItems.length === 0) return null;

    const surfaceId = opts.surfaceId || (this.grid?.isNavWorld3D ? 'nav3d' : 'surface_0');
    const isSalvage = Boolean(opts.isSalvageMarker);
    const id = `cache_${++this._cacheCounter}`;
    const worldPos = opts.worldPos
      ? { x: opts.worldPos.x, y: opts.worldPos.y ?? 0, z: opts.worldPos.z }
      : (this.grid?.gridToWorld ? this.grid.gridToWorld(x, y, 0, surfaceId) : { x: (x + 0.5) * 2, y: 0, z: (y + 0.5) * 2 });
    let mesh = null;
    let geo = null;
    let mat = null;

    if (this.scene?.add) {
      const tierChance = THREAT_TIERS[tier]?.dropChance ?? 0.35;
      const colorHex = isSalvage ? 0xef4444 : tierChance >= 1 ? 0xf59e0b : 0x38bdf8;
      geo = new THREE.OctahedronGeometry(isSalvage ? 0.36 : 0.24, 0);
      mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.45
      });
      mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(worldPos.x, (worldPos.y ?? 0) + 0.38, worldPos.z);
      mesh.userData.cacheId = id;
      this.scene.add(mesh);
    }

    const entry = {
      id,
      x,
      y,
      worldPos: { x: worldPos.x, y: worldPos.y ?? 0, z: worldPos.z },
      surfaceId,
      items: cleanItems,
      tier,
      isSalvageMarker: isSalvage,
      markerId: opts.markerId || null,
      mesh,
      geo,
      mat
    };
    this.droppedCaches.push(entry);
    return entry;
  }

  _collectLootCache(cache, collectorUnit = null, sourceLabel = 'Loot Cache') {
    if (!cache) return null;
    if (cache.isSalvageMarker && cache.markerId && this.progression?.reclaimSalvageMarker) {
      this.progression.reclaimSalvageMarker(cache.markerId, null);
    }
    const deposit = this.depositLootToPouch(cache.items, cache.isSalvageMarker ? 'Salvage Marker Reclaimed' : sourceLabel);
    if (collectorUnit?.mesh && this.onFloatText) {
      this._emitFloat(collectorUnit.mesh.position.clone(), `+${cache.items.length} LOOT`, 'shield');
    }
    if (cache.mesh && this.scene?.remove) this.scene.remove(cache.mesh);
    cache.geo?.dispose?.();
    cache.mat?.dispose?.();
    this.droppedCaches = this.droppedCaches.filter((c) => c.id !== cache.id);
    return deposit;
  }

  async _executeLootCachePickup(unit, cacheRef) {
    const adjacent = this.getAdjacentLootCaches(unit);
    if (adjacent.length === 0) return false;
    const target =
      (typeof cacheRef === 'string' && adjacent.find((c) => c.id === cacheRef)) ||
      (cacheRef && typeof cacheRef === 'object' && adjacent.find((c) => c.x === cacheRef.x && c.y === cacheRef.y)) ||
      adjacent[0];
    unit.spendAp(1, 15);
    this._collectLootCache(target, unit, 'Mid-Combat Pickup');
    this._log(`${unit.data.name} recovers a loot cache (1 AP).`, 'player');
    return true;
  }

  depositLootToPouch(items = [], sourceLabel = 'Loot Sweep') {
    const deposited = [];
    const overflow = [];
    for (const entry of items) {
      if (!entry?.itemId) continue;
      const res = addToPouch(this.expeditionPouch, entry.itemId, entry.count ?? 1, entry.meta || {});
      if (res.added > 0) {
        deposited.push({ itemId: entry.itemId, count: res.added, name: getItemDef(entry.itemId)?.name || entry.itemId });
      }
      if (res.overflow?.length > 0) {
        overflow.push(...res.overflow);
      }
    }
    if (overflow.length > 0) {
      this.pendingOverflowQueue.push(...overflow);
      this.onPouchOverflow?.(this.pendingOverflowQueue, this.expeditionPouch, sourceLabel);
    }
    this._notifyHud();
    return { deposited, overflow };
  }

  resolvePouchOverflow(action = 'discard_incoming', slotIndex = -1) {
    if (!this.pendingOverflowQueue.length) return { ok: false, reason: 'No overflow item pending.' };
    const incoming = this.pendingOverflowQueue[0];
    if (action === 'replace' && slotIndex >= 0) {
      const res = replacePouchSlot(this.expeditionPouch, slotIndex, incoming);
      if (!res.ok) return res;
      this.pendingOverflowQueue.shift();
      this._notifyHud();
      return { ok: true, action: 'replace', incoming, replaced: res.replaced, queueRemaining: this.pendingOverflowQueue.length };
    }
    this.pendingOverflowQueue.shift();
    this._notifyHud();
    return { ok: true, action: 'discard_incoming', discarded: incoming, queueRemaining: this.pendingOverflowQueue.length };
  }

  discardPouchEntry(slotIndex) {
    const res = discardPouchSlot(this.expeditionPouch, slotIndex);
    if (res.ok) this._notifyHud();
    return res;
  }

  sweepRoomLootCaches(reason = 'Room Cleared') {
    if (this.damageLabMode || !this.droppedCaches?.length) return null;
    const sweptItems = [];
    const cachesToSweep = [...this.droppedCaches];
    for (const cache of cachesToSweep) {
      sweptItems.push(...cache.items.map((it) => ({ ...it })));
      if (cache.isSalvageMarker && cache.markerId && this.progression?.reclaimSalvageMarker) {
        this.progression.reclaimSalvageMarker(cache.markerId, null);
      }
      if (cache.mesh && this.scene?.remove) this.scene.remove(cache.mesh);
      cache.geo?.dispose?.();
      cache.mat?.dispose?.();
    }
    this.droppedCaches = [];
    if (sweptItems.length === 0) return null;

    const deposit = this.depositLootToPouch(sweptItems, reason);
    const merged = new Map();
    for (const item of sweptItems) {
      const prev = merged.get(item.itemId) || 0;
      merged.set(item.itemId, prev + (item.count || 1));
    }
    const summaryList = [...merged.entries()].map(([itemId, count]) => ({
      itemId,
      count,
      name: getItemDef(itemId)?.name || itemId
    }));
    const text = summaryList.map((s) => `${s.count}× ${s.name}`).join(', ');
    this.lastLootSweep = { reason, items: summaryList, deposit, text, timestamp: Date.now() };
    this._log(`${reason} — Auto-Loot Sweep: ${text}`, 'player');
    this.onLootSweep?.(this.lastLootSweep);
    this._notifyHud();
    return this.lastLootSweep;
  }

  extractExpeditionToHub(sourceLabel = 'Safe Extraction') {
    this.sweepRoomLootCaches('Pre-Extraction Sweep');
    const summary = this.progression?.bankExpeditionPouch
      ? this.progression.bankExpeditionPouch(this.expeditionPouch)
      : { bankedCount: getPouchSummary(this.expeditionPouch).usedSlots, items: getPouchSummary(this.expeditionPouch).items };
    this.pendingOverflowQueue = [];
    this.expeditionPouch = createEmptyPouch();
    this._log(`${sourceLabel}: Extracted 100% of Expedition Loot Pouch to Hub Stash.`, 'player');
    this.onSoulTetherExtract?.({ source: sourceLabel, banked: summary });
    this._notifyHud();
    return summary;
  }

  async _executeMove(unit, pathOrWorldDest, ignoresOverwatch = false, freeMove = false, _apCost = 0) {
    if (unit.hasStatus(StatusType.IMMOBILIZED)) return;
    unit.clearSuppressionLink();
    if (unit.coverState) {
      unit.coverState.inCover = false;
      unit.coverState.isBraced = false;
      unit.coverState.anchorId = null;
    }
    unit.removeStatus(StatusType.BRACED);

    const startElev = this.grid?.isNavWorld3D
      ? Math.max(0, (unit.mesh?.position?.y ?? 0.9) - 0.9)
      : this.grid.getElevation(unit.gridPos.x, unit.gridPos.y, unit.surfaceId);
    unit._justDropped = false;

    if (!Array.isArray(pathOrWorldDest) && pathOrWorldDest?.worldDestination) {
      if (!freeMove && unit.hasMovedThisTurn) return;
      if (!freeMove) unit.spendMove(10);

      const maxM = Math.max(1.5, unit.getMaxMoveMeters?.(this.hazardZones) ?? 8.0);
      const startW = unit.mesh?.position
        ? { x: unit.mesh.position.x, y: unit.mesh.position.y, z: unit.mesh.position.z }
        : this.grid.gridToWorld(unit.gridPos.x, unit.gridPos.y, 0.9, unit.surfaceId);
      const startFoot = { x: startW.x, y: Math.max(0, startW.y - 0.9), z: startW.z };
      const rawDest = pathOrWorldDest.worldDestination;
      const targetSurface = this.grid?.isNavWorld3D ? 'nav3d' : (pathOrWorldDest.surfaceId || unit.surfaceId || 'surface_0');

      let dest = { x: rawDest.x, y: rawDest.y ?? startFoot.y, z: rawDest.z };
      if (this.grid?.isNavWorld3D) {
        const nav = this.grid.findNavPath(startFoot, dest, {
          maxMeters: maxM,
          unitRadius: unit.bodyRadius ?? 0.45
        });
        const waypoints = (nav.reachable && nav.points.length >= 2) ? [...nav.points] : [startFoot, dest];
        const finalPt = waypoints[waypoints.length - 1];
        const separated = resolveContinuousUnitCollision(
          finalPt,
          unit.bodyRadius ?? 0.45,
          this.units.filter((u) => u !== unit),
          this.grid,
          targetSurface
        );
        waypoints[waypoints.length - 1] = separated;
        if (typeof unit.moveAlongWorldPath === 'function') {
          await unit.moveAlongWorldPath(waypoints);
        } else {
          await unit.moveToWorldPosition(separated, targetSurface, this.grid);
        }
      } else {
        let dx = rawDest.x - startW.x;
        let dz = rawDest.z - startW.z;
        const dist = Math.hypot(dx, dz);
        dest = { x: rawDest.x, y: rawDest.y ?? startW.y, z: rawDest.z };
        if (dist > maxM && dist > 1e-4) {
          dest.x = startW.x + (dx / dist) * maxM;
          dest.z = startW.z + (dz / dist) * maxM;
        }
        dest = resolveContinuousUnitCollision(
          dest,
          unit.bodyRadius ?? 0.45,
          this.units.filter((u) => u !== unit),
          this.grid,
          targetSurface
        );
        await unit.moveToWorldPosition(dest, targetSurface, this.grid);
      }

      let spottedPods = [];
      if (unit.data.faction === Faction.RADIANT) {
        this._refreshVisibility();
        for (const pod of this.pods) {
          const isVisFn = this.grid?.isNavWorld3D
            ? (e) => this.grid.isWorldPosVisible(e.mesh.position)
            : (e) => this.grid.isCellVisible(e.gridPos.x, e.gridPos.y);
          if (!pod.activated && podSpotsPlayers(pod.enemies, this.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead()), isVisFn)) {
            pod.activated = true;
            spottedPods.push(pod);
          }
        }
      } else {
        const canSeeEnemy = this.fowDisabled || (
          this.grid?.isNavWorld3D
            ? this.grid.isWorldPosVisible(unit.mesh.position)
            : this.grid.isCellVisible(unit.gridPos.x, unit.gridPos.y)
        );
        unit.setVisibleInFoW(canSeeEnemy);
      }

      if (!ignoresOverwatch && !unit.isDead()) {
        const watcher = this._findTriggeredWatcher(unit);
        if (watcher) {
          watcher.reactionCharges = Math.max(0, (watcher.reactionCharges ?? 1) - 1);
          if (watcher.reactionCharges <= 0) {
            watcher.isOverwatching = false;
            watcher.overwatchCone = null;
          }
          this._log(`${watcher.data.name} triggers Overwatch reaction on ${unit.data.name}!`, 'system');
          await this._resolveAttack(watcher, unit, { damageMult: 1.0, isReactionShot: true });
        }
      }

      const endElev = this.grid?.isNavWorld3D
        ? Math.max(0, (unit.mesh?.position?.y ?? 0.9) - 0.9)
        : this.grid.getElevation(unit.gridPos.x, unit.gridPos.y, unit.surfaceId);
      if (this.grid?.isNavWorld3D ? (startElev - endElev >= 2.0) : (endElev < startElev)) {
        unit._justDropped = true;
      }
      if (spottedPods.length > 0) await this._triggerPodScampers(spottedPods);
      return;
    }

    const path = Array.isArray(pathOrWorldDest) ? pathOrWorldDest : [];
    if (path.length === 0) return;
    if (!freeMove) {
      const baseRange = unit.getResolvedStats().moveRange;
      if (path.length - 1 > baseRange && unit.getResolvedStats().breakpoints?.dex3) {
        unit.quickStepUsedThisTurn = true;
      }
      unit.spendMove(10);
    }
    this.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, null, unit.surfaceId);

    let spottedPods = [];
    for (let i = 1; i < path.length; i++) {
      const step = path[i];
      unit.faceCell(step);
      await unit.tweenToCell(step);
      unit.gridPos = { x: step.x, y: step.y };
      if (step.surfaceId) unit.surfaceId = step.surfaceId;

      if (unit.data.faction === Faction.RADIANT) {
        this._refreshVisibility();
        for (const pod of this.pods) {
          const isVisFn = this.grid?.isNavWorld3D
            ? (e) => this.grid.isWorldPosVisible(e.mesh.position)
            : (e) => this.grid.isCellVisible(e.gridPos.x, e.gridPos.y);
          if (!pod.activated && podSpotsPlayers(pod.enemies, this.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead()), isVisFn)) {
            pod.activated = true;
            spottedPods.push(pod);
          }
        }
      } else {
        const vis = this.fowDisabled || (this.grid?.isNavWorld3D ? this.grid.isWorldPosVisible(unit.mesh.position) : this.grid.isCellVisible(step.x, step.y));
        unit.setVisibleInFoW(vis);
      }

      if (!ignoresOverwatch) {
        const watcher = this._findTriggeredWatcher(unit);
        if (watcher) {
          watcher.reactionCharges = Math.max(0, (watcher.reactionCharges ?? 1) - 1);
          if (watcher.reactionCharges <= 0) {
            watcher.isOverwatching = false;
            watcher.overwatchCone = null;
          }
          this._log(`${watcher.data.name} triggers reaction shot on ${unit.data.name}!`, 'system');
          await this._resolveAttack(watcher, unit, { damageMult: 1.0, isReactionShot: true });
          if (unit.isDead()) break;
        }
      }
    }

    if (!unit.isDead()) {
      this.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, unit, unit.surfaceId);
      const endElev = this.grid?.isNavWorld3D
        ? Math.max(0, (unit.mesh?.position?.y ?? 0.9) - 0.9)
        : this.grid.getElevation(unit.gridPos.x, unit.gridPos.y, unit.surfaceId);
      if (this.grid?.isNavWorld3D ? (startElev - endElev >= 2.0) : (endElev < startElev)) {
        unit._justDropped = true;
      }
    }

    // Run Pod Scamper & AT-Bar Injection after player finishes move
    if (spottedPods.length > 0) {
      await this._triggerPodScampers(spottedPods);
    }
  }

  async _triggerPodScampers(spottedPods) {
    const players = this.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());

    for (let pIdx = 0; pIdx < spottedPods.length; pIdx++) {
      const pod = spottedPods[pIdx];
      this._log(`Enemy Pod spotted! Magitech-AI scampers for cover!`, 'enemy');
      const lead = pod.enemies.find((e) => !e.isDead());
      if (lead && this.onFocusCell) this.onFocusCell(lead.gridPos);

      for (const enemy of pod.enemies) {
        if (enemy.isDead()) continue;
        const canSee = this.fowDisabled || (
          this.grid?.isNavWorld3D
            ? this.grid.isWorldPosVisible(enemy.mesh.position)
            : this.grid.isCellVisible(enemy.gridPos.x, enemy.gridPos.y)
        );
        enemy.setVisibleInFoW(canSee);
        if (canSee) this._emitFloat(enemy.mesh.position.clone(), 'SPOTTED!', 'crit');

        // Free 1-AP scamper toward best cover
        if (this.grid?.isNavWorld3D && this.enemyAI?._findBestCoverWorldMove) {
          const coverSpot = this.enemyAI._findBestCoverWorldMove(
            enemy,
            players,
            this.grid,
            6.0,
            14.0,
            enemy.getMaxMoveMeters?.(this.hazardZones) ?? 8.0,
            this.units
          );
          if (coverSpot) {
            await this._executeMove(enemy, { worldDestination: coverSpot, surfaceId: 'nav3d' }, true, true, 0);
          }
        } else {
          const coverTile = this.enemyAI._findBestCoverTile(enemy, players, this.grid, 3, 7);
          if (coverTile) {
            const path = this.grid.getMovePath(enemy.gridPos, coverTile, enemy.getEffectiveMoveRange());
            if (path.length > 1) {
              await this._executeMove(enemy, path, true, true, 0);
            }
          }
        }
        // Inject into AT-Bar at currentTick (0) + 25 + (podIndex * 5)
        this.timeline.push({ kind: 'unit', at: 25 + pIdx * 5, ref: enemy });
      }
    }
    this._refreshVisibility();
  }

  async _triggerSanctifiedSurge(caster, target) {
    if (!caster || !target || target.isDead()) return false;
    if (!caster.getResolvedStats?.()?.breakpoints?.fai5) return false;
    const targets = [StatusType.BURNING, StatusType.POISONED, StatusType.BLEEDING];
    const hit = target.statuses?.find((s) => targets.includes(s.type));
    if (!hit) return false;
    target.removeStatus(hit.type);
    if (target.mesh) this._emitFloat(target.mesh.position.clone(), 'PURIFIED', 'heal');
    this._log(`${caster.data.name}'s Sanctified Surge cleanses ${hit.type} from ${target.data.name}!`, 'player');
    return true;
  }

  _onElementalReactionOrRupture(unit) {
    if (!unit || unit.isDead()) return false;
    if (!unit.getResolvedStats?.()?.breakpoints?.int7) return false;
    const sigId = unit.getSignatureSkillId?.();
    let targetSkillId = sigId && (unit.cooldowns.get(sigId) ?? 0) > 0 ? sigId : null;
    if (!targetSkillId) {
      for (const [sid, cd] of unit.cooldowns.entries()) {
        if (cd > 0) {
          targetSkillId = sid;
          break;
        }
      }
    }
    if (!targetSkillId) return false;
    const cur = unit.cooldowns.get(targetSkillId) ?? 0;
    if (cur <= 1) unit.cooldowns.delete(targetSkillId);
    else unit.cooldowns.set(targetSkillId, cur - 1);
    if (unit.mesh) this._emitFloat(unit.mesh.position.clone(), 'OVERCLOCK -1 CD', 'shield');
    this._log(`${unit.data.name}'s Overclocked Mind reduces ${SKILLS[targetSkillId]?.name || targetSkillId} CD by 1!`, 'player');
    return true;
  }

  async addTileVolatility(x, y, amount, sourceUnit = null, element = 'ARCANE') {
    const startCell = this.grid?.getCell?.(x, y);
    if (!this.grid?.inBounds(x, y) || startCell?.isVoid || amount <= 0) return { volatility: 0, ruptured: false };
    const key = `${x},${y}`;
    if (sourceUnit && !this.tileVolatilityPrimers.has(key)) {
      this.tileVolatilityPrimers.set(key, sourceUnit.id);
    }
    const nextVal = (this.tileVolatility.get(key) ?? 0) + amount;
    if (nextVal < 100) {
      this.tileVolatility.set(key, nextVal);
      return { volatility: nextVal, ruptured: false };
    }

    this.tileVolatility.set(key, 0);
    if (this.grid?.isNavWorld3D) {
      const centerW = this.grid.gridToWorld(x, y, 0.1);
      await this.triggerVolatilityRupture(centerW, sourceUnit, element);
      this.tileVolatilityPrimers.delete(key);
      return { volatility: 0, ruptured: true };
    }
    sourceUnit?.gainOverdrive?.(20);
    const primerId = this.tileVolatilityPrimers.get(key);
    if (primerId && primerId !== sourceUnit?.id) {
      this.units.find((unit) => unit.id === primerId)?.gainOverdrive?.(10);
    }
    this.tileVolatilityPrimers.delete(key);
    if (this.vfx) {
      const col = element === 'FIRE' ? 0xf97316 : element === 'ICE' ? 0x38bdf8 : element === 'LIGHTNING' ? 0x22d3ee : 0xa855f7;
      const centerW = this.grid.gridToWorld(x, y, 0.1);
      this.vfx.spawnVolatilityRupture?.(centerW, 5.2);
      this.vfx.spawnShockwave(centerW, col, 3.8, 0.55);
    }
    if (this.onShake) this.onShake(0.2, 130);
    const dmg = 12;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = x + dx;
        const ty = y + dy;
        if (!this.grid.inBounds(tx, ty)) continue;
        const cell = this.grid.getCell(tx, ty);
        if (!cell) continue;
        if (cell.cover === CoverType.HALF) this.grid.destroyCoverAt(tx, ty);
        else if (cell.cover === CoverType.FULL) this.grid.shatterCoverAt(tx, ty);
        const occ = this.grid.getOccupant(tx, ty);
        if (!occ || occ.isDead()) continue;
        const dealt = occ.takeDamage(dmg, true);
        const posture = occ.takePoiseDamage(2);
        if (posture.broke) sourceUnit?.gainOverdrive?.(25);
        if (occ.mesh) this._emitFloat(occ.mesh.position.clone(), `RUPTURE -${dealt}`, 'crit');
      }
    }
    this.syncCoverAnchors();
    for (let index = this.lingeringZones.length - 1; index >= 0; index--) {
      this._stripZoneCells(index, new Set([key]));
    }
    const ruptureW = this.grid.gridToWorld(x, y, 0.1);
    for (let i = (this.hazardZones?.length || 0) - 1; i >= 0; i--) {
      const hz = this.hazardZones[i];
      if (hz && Math.hypot((hz.origin?.x ?? 0) - ruptureW.x, (hz.origin?.z ?? 0) - ruptureW.z) <= 4.0) {
        this._disposeHazardZoneVisual(hz);
        this.hazardZones.splice(i, 1);
      }
    }
    this._log(`VOLATILITY RUPTURE at (${x},${y}) triggers a 3×3 ${element} concussion burst (${dmg} DMG, 2 Poise)!`, 'rift');
    const scorchedCells = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const sx = x + dx;
        const sy = y + dy;
        const sc = this.grid.getCell(sx, sy);
        if (this.grid.inBounds(sx, sy) && sc && !sc.isVoid) scorchedCells.push({ x: sx, y: sy });
      }
    }
    this.spawnLingeringZone({
      cells: scorchedCells,
      turnsRemaining: 3,
      ownerId: sourceUnit?.id ?? null,
      ownerSide: 'RADIANT',
      kind: 'SCORCHED_EARTH',
      tickDamage: 0,
      applyStatus: null
    });
    this._onElementalReactionOrRupture(sourceUnit);
    return { volatility: 0, ruptured: true };
  }

  getUltimateUseCap() {
    return this._ultimateUseCap;
  }

  async _resolveDirectionalHit(attacker, defender, rawDamage, options = {}) {
    if (!defender || defender.isDead() || attacker.isDead()) return { hit: false, blockPct: 0 };
    const poise = Math.max(0, Math.round(
      (options.poiseDamage ?? 1) + (attacker.attributes?.str ?? 0) * (options.strPoiseScale ?? 0.5)
    ));
    const blockPct = getDirectionalBlockPct(attacker, defender, {
      ignoreBlock: options.ignoreBlock,
      maxBlock: options.maxBlock
    });
    const isFullBlock = blockPct >= 0.999;
    const appliedDamage = applyDirectionalBlock(rawDamage, blockPct);
    const pos = defender.mesh?.position?.clone();
    const dealt = appliedDamage > 0
      ? defender.takeDamage(appliedDamage, false, options.element === 'FIRE')
      : 0;

    if (isFullBlock && pos) {
      this.vfx?.spawnShieldHexFlash?.(pos);
    }

    // Posture Damage ALWAYS applies even when block_pct == 1.0
    const poiseResult = poise > 0 && !defender.isDead() ? defender.takePoiseDamage(poise) : { broke: false };

    if (attacker.data.faction === Faction.RADIANT) {
      attacker.gainOverdrive(isFullBlock ? 5 : blockPct === 0 ? 20 : 15);
    }
    if (blockPct > 0) defender.gainOverdrive(10);

    if (options.applyStatus && dealt > 0 && !defender.isDead()) {
      defender.addStatus(options.applyStatus, options.statusDuration ?? 1, 0, attacker, this.rng);
    }
    if (pos && this.onFloatText) {
      const suffix = isFullBlock ? 'BLOCK' : poiseResult.broke ? 'STAGGER' : '';
      this._emitFloat(pos, dealt > 0 ? `-${dealt}${suffix ? ` ${suffix}` : ''}` : suffix || 'BLOCK', isFullBlock ? 'shield' : 'damage');
    }
    this._log(
      `${attacker.data.name}'s ${options.name || 'Directional Art'} strikes ${defender.data.name} for ${dealt} DMG (${Math.round(blockPct * 100)}% blocked${poise > 0 ? `, ${poise} Poise` : ''}).`,
      dealt > 0 ? 'player' : 'system'
    );

    if (poiseResult.broke && !defender.isDead()) {
      attacker.gainOverdrive(25);
      this._log(`${defender.data.name}'s Posture breaks — STAGGERED!`, 'crit');
    }
    if (isFullBlock && !poiseResult.broke && !attacker.isDead()) {
      const braced = defender.coverState?.isBraced ||
        defender.hasStatus(StatusType.BRACED) ||
        defender.hasStatus(StatusType.AEGIS_STANCE) ||
        defender.hasStatus(StatusType.HUNKERED);
      const canRiposte = defender.hasStatus(StatusType.AEGIS_STANCE) ||
        defender.data.counterTrait === true ||
        defender.data.riposteTrait === true;
      if (braced && defender.reactionCharges > 0 && canRiposte) {
        defender.reactionCharges -= 1;
        const counterDamage = Math.max(1, Math.round((defender.data.baseDamage || 2) * 0.5));
        const countered = attacker.takeDamage(counterDamage);
        this._emitFloat(attacker.mesh.position.clone(), `-${countered} RIPOSTE`, 'crit');
        this._log(`${defender.data.name} spends 1 RXN to counter ${attacker.data.name} for ${countered} DMG!`, 'enemy');
      } else if (braced && options.focusFrictionOnFullBlock !== false) {
        attacker.focus = Math.max(0, attacker.focus - 1);
        this._log(`${attacker.data.name} loses 1 Focus striking a braced shield head-on.`, 'system');
      }
    }
    if (defender.isDead()) {
      this._recordEnemyKill(attacker, defender);
      this._log(`${defender.data.name} is defeated by ${attacker.data.name}!`, 'kill');
    }

    if (options.knockback && !defender.isDead() && !defender.isAnchored &&
      !defender.hasStatus(StatusType.BRACED) && !defender.hasStatus(StatusType.AEGIS_STANCE)) {
      const dx = Math.sign(defender.gridPos.x - (options.center?.x ?? attacker.gridPos.x));
      const dy = Math.sign(defender.gridPos.y - (options.center?.y ?? attacker.gridPos.y));
      const pushDir = { x: dx || (Math.abs(defender.gridPos.x - attacker.gridPos.x) > Math.abs(defender.gridPos.y - attacker.gridPos.y) ? 1 : 0), y: dy || 0 };
      const count = options.knockback === true ? 1 : options.knockback;
      for (let step = 0; step < count && !defender.isDead(); step++) {
        const result = this.grid.resolveKnockback(defender.gridPos, pushDir);
        await this._applyKnockbackResult(defender, result, 2, pushDir);
        if (!result.moved) break;
      }
    }
    return { hit: true, dealt, blockPct, poiseBroke: poiseResult.broke };
  }

  async _executeDirectionalArt(unit, action) {
    const tier = DIRECTIONAL_ART_TIERS[action.tier];
    if (!tier || !unit.canUseDirectionalArt(action.tier)) return;
    const originWorld = unit.mesh?.position
      ? { x: unit.mesh.position.x, y: unit.mesh.position.y, z: unit.mesh.position.z }
      : this.grid.gridToWorld(unit.gridPos.x, unit.gridPos.y, 0.9, unit.surfaceId);
    const targetWorld = action.targetWorld || (action.targetCell
      ? this.grid.gridToWorld(action.targetCell.x, action.targetCell.y, 0.9, action.targetCell.surfaceId || unit.surfaceId)
      : null);
    if (!targetWorld && action.aimAngleDeg === undefined) return;
    const angle = action.aimAngleDeg ?? getAimAngleDeg(originWorld, targetWorld);
    unit.setFacingAngle(angle);

    const rangeMeters = tier.rangeMeters || tier.range * 2;
    const widthMeters = tier.widthMeters || (action.tier === 'LIGHT' ? 1.4 : 1.8);
    const enemies = this.units.filter((v) => !v.isDead() && !v.isHiddenInReserve && v.data.faction !== unit.data.faction);
    const beamResult = queryContinuousBeamTargets(originWorld, angle, rangeMeters, widthMeters, enemies, this.grid, {
      stopAtHighCover: true,
      excludeUnitId: unit.id,
      surfaceId: unit.surfaceId
    });

    const cells = getDirectionalRayCells(unit.gridPos, angle, tier.range, this.grid, action.tier === 'LIGHT' ? 0.65 : 1);
    const hitCells = new Set();
    let coverDamaged = false;
    for (const entry of cells) {
      const cell = entry.cell;
      if (isBlockingCover(cell)) break;
      if (cell.cover === CoverType.HALF) {
        if (tier.pierceLowCover) {
          this.grid.destroyCoverAt(entry.x, entry.y);
          coverDamaged = true;
        } else {
          break;
        }
      }
      hitCells.add(`${entry.x},${entry.y}`);
    }
    if (coverDamaged) this.syncCoverAnchors();

    unit.spendAp(tier.apCost, tier.apCost >= 2 ? 35 : 20);
    unit.focus = Math.max(0, unit.focus - tier.focusCost);
    unit.cooldowns.set(`directional_${action.tier.toLowerCase()}`, tier.cooldown);
    const rawDamage = Math.max(1, Math.round(
      (unit.data.baseDamage + (unit.attributes.str ?? 0) + (unit.attributes.int ?? 0) * 0.5) * tier.power
    ));

    const gridTargets = enemies.filter((victim) =>
      victim.surfaceId === unit.surfaceId && hitCells.has(`${victim.gridPos.x},${victim.gridPos.y}`)
    );
    const targetSet = new Set([...beamResult.hitUnits, ...gridTargets]);

    if (this.vfx) {
      if (action.tier === 'EMPOWERED') {
        this.vfx.spawnStormBeam?.(originWorld, beamResult.endPoint, widthMeters);
      } else {
        this.vfx.spawnSlashArc?.(originWorld, angle, Math.min(4.5, rangeMeters * 0.5), 0x38bdf8);
      }
      this.vfx.spawnShockwave(new THREE.Vector3(beamResult.endPoint.x, originWorld.y * 0.1 + 0.1, beamResult.endPoint.z), 0x38bdf8, 2.4, 0.35);
    }

    this._log(`${unit.data.name} fires a ${action.tier.toLowerCase()} 360° Directional Art (${angle.toFixed(1)}°).`, 'player');
    for (const target of targetSet) {
      const hit = await this._resolveDirectionalHit(unit, target, rawDamage, {
        name: `${action.tier} Directional Art`,
        poiseDamage: tier.poise,
        element: action.element,
        focusFrictionOnFullBlock: action.tier !== 'LIGHT'
      });
      if (action.tier === 'EMPOWERED' && hit.hit && !target.isDead()) {
        target.addStatus(StatusType.STAGGERED, 1, 0, unit, this.rng);
      }
    }
  }

  async _executeUltimate(unit, action) {
    const ultimate = CLASS_ULTIMATES[unit.data.archetype];
    if (!ultimate || !unit.canUseUltimate(this._ultimateUseCap)) return;
    const originWorld = unit.mesh?.position
      ? { x: unit.mesh.position.x, y: unit.mesh.position.y, z: unit.mesh.position.z }
      : this.grid.gridToWorld(unit.gridPos.x, unit.gridPos.y, 0.9, unit.surfaceId);
    const targetCell = action.targetCell || (action.targetWorld ? this.grid.worldToGrid(action.targetWorld) : null);
    const targetWorld = action.targetWorld || (targetCell
      ? this.grid.gridToWorld(targetCell.x, targetCell.y, 0.9, targetCell.surfaceId || unit.surfaceId)
      : null);
    if (!targetWorld && action.aimAngleDeg === undefined) return;

    const angle = action.aimAngleDeg ?? getAimAngleDeg(originWorld, targetWorld);
    unit.setFacingAngle(angle);

    unit.spendAp(2, 40);
    if (!unit.hasParagonUltimateCapstone()) unit.focus = Math.max(0, unit.focus - 2);
    unit.overdrive = 0;
    unit.ultimateUsesThisEncounter += 1;
    unit.cooldowns.set(ultimate.id, 4);
    unit.overdriveExhaustionTurns = 1;
    unit._overdriveExhaustionStartId = this._turnCounter;

    const stats = unit.getResolvedStats();
    const str = unit.attributes.str ?? 0;
    const int = unit.attributes.int ?? 0;
    const fai = unit.attributes.fai ?? 0;
    const dex = unit.attributes.dex ?? 0;
    const sameSide = (target) => target.data.faction === unit.data.faction;
    const enemies = this.units.filter((target) => !target.isDead() && !target.isHiddenInReserve && !sameSide(target));
    const origin = { ...unit.gridPos, surfaceId: unit.surfaceId };
    const makeDamage = (base) => Math.max(1, Math.round(base * (stats.abilityMult ?? 1)));
    const setImpactWorldVfx = (pos, color = 0x38bdf8) => {
      if (this.vfx && pos) this.vfx.spawnShockwave(new THREE.Vector3(pos.x, Math.max(0.1, (pos.y ?? 0.9) - 0.8), pos.z), color, 4.0, 0.55);
      if (this.onShake) this.onShake(0.28, 180);
    };

    this._log(`${unit.data.name} unleashes ${ultimate.name}!`, 'crit');

    if (unit.data.archetype === 'knight') {
      const mode = action.ultimateMode === 'HORIZONTAL' ? 'HORIZONTAL' : 'VERTICAL';
      const beamHits = mode === 'VERTICAL'
        ? queryContinuousBeamTargets(originWorld, angle, 10.0, 1.5, enemies, this.grid, {
          stopAtHighCover: true,
          excludeUnitId: unit.id,
          surfaceId: unit.surfaceId
        }).hitUnits
        : queryContinuousArcTargets(originWorld, angle, 8.0, 120, enemies, unit.id);

      const affected = mode === 'VERTICAL'
        ? getDirectionalRayCells(origin, angle, 5, this.grid, 1)
        : getArcCells(origin, angle, 4, 120, this.grid);
      const hitKeys = new Set();
      let coverChanged = false;
      for (const entry of affected) {
        if (mode === 'VERTICAL' && isBlockingCover(entry.cell)) break;
        if (entry.cell.cover === CoverType.HALF) {
          this.grid.destroyCoverAt(entry.x, entry.y);
          coverChanged = true;
        }
        hitKeys.add(`${entry.x},${entry.y}`);
      }
      if (coverChanged) this.syncCoverAnchors();

      const targets = new Set([
        ...beamHits,
        ...enemies.filter((v) => v.surfaceId === unit.surfaceId && hitKeys.has(`${v.gridPos.x},${v.gridPos.y}`))
      ]);
      this.vfx?.spawnAstralSwordSwing?.(originWorld, angle, mode);
      let kills = 0;
      for (const target of targets) {
        const radiantBonus = target.data.weaknesses?.some((w) => ['RADIANT', 'VOID', 'CORRUPTED'].includes(w)) || target.shield > 0 ? fai : 0;
        await this._resolveDirectionalHit(
          unit,
          target,
          makeDamage(8 + str * 2 + fai + radiantBonus),
          { name: `Astral Greatsword ${mode}`, poiseDamage: mode === 'VERTICAL' ? 5 : 3, strPoiseScale: 1 }
        );
        if (target.isDead()) kills += 1;
      }
      if (mode === 'HORIZONTAL' && kills > 0) {
        unit.ap += 1;
        unit.canAct = true;
        for (const ally of this.units) {
          if (ally === unit || ally.isDead() || !sameSide(ally)) continue;
          const allyDist = ally.mesh?.position
            ? Math.hypot(ally.mesh.position.x - originWorld.x, ally.mesh.position.z - originWorld.z)
            : Math.hypot(ally.gridPos.x - unit.gridPos.x, ally.gridPos.y - unit.gridPos.y) * 2;
          if (allyDist <= 8.0) ally.gainFocus(1);
        }
        this._log(`${unit.data.name}'s Horizontal Sweep takedowns refund +1 AP and grant +1 Focus to nearby allies!`, 'player');
      }
      setImpactWorldVfx(targetWorld || originWorld, 0xfacc15);
    } else if (unit.data.archetype === 'pyromancer') {
      const beam = queryContinuousBeamTargets(originWorld, angle, 14.0, 1.4, enemies, this.grid, {
        stopAtHighCover: true,
        excludeUnitId: unit.id,
        surfaceId: unit.surfaceId
      });
      const firstHit = beam.hitUnits[0];
      const impactWorld = firstHit?.mesh?.position
        ? { x: firstHit.mesh.position.x, y: firstHit.mesh.position.y, z: firstHit.mesh.position.z }
        : (beam.blockedByHighCover ? beam.endPoint : (targetWorld || beam.endPoint));
      const impactCell = this.grid.worldToGrid(impactWorld);

      this.vfx?.spawnBijuuDama?.(originWorld, impactWorld, 4.0);
      setImpactWorldVfx(impactWorld, 0xf97316);

      const blastCells = [];
      const wildfireCells = new Map();
      if (this.grid?.isNavWorld3D) {
        this.grid.shatterObstaclesInRadius(impactWorld, 4.2);
        this._handleNav3DBridgeCollapse(impactWorld, 4.2);
        this.syncCoverAnchors();
      } else {
        const ts = this.grid.tileSize || 2;
        for (let dx = -2; dx <= 2; dx++) {
          for (let dy = -2; dy <= 2; dy++) {
            if (Math.hypot(dx * ts, dy * ts) > 4.2) continue;
            const x = impactCell.x + dx;
            const y = impactCell.y + dy;
            const cell = this.grid.getCell(x, y, unit.surfaceId);
            if (!cell || cell.isVoid) continue;
            blastCells.push({ x, y });
            if (cell.cover === CoverType.HALF) this.grid.destroyCoverAt(x, y);
            if (['OIL', 'GREASE', 'GAS', 'OIL_SLICK', 'GAS_CLOUD'].includes(cell.terrain) ||
              ['OIL', 'GREASE', 'GAS'].includes(cell.hazard)) {
              cell.terrain = 'WILDFIRE';
              wildfireCells.set(`${x},${y}`, { x, y });
            }
            for (const zone of this.lingeringZones) {
              if (zone.cells.some((e) => e.x === x && e.y === y) && ['OIL', 'HAZARD', 'MOLTEN_SLAG', 'TOXIC_MIRE', 'WILDFIRE'].includes(zone.kind)) {
                zone.kind = 'WILDFIRE';
                zone.tickDamage = Math.max(3, zone.tickDamage ?? 0);
                zone.turnsRemaining = Math.max(3, zone.turnsRemaining);
                zone.applyStatus = StatusType.BURNING;
              }
            }
          }
        }
        this.syncCoverAnchors();
      }

      const victims = new Set([
        ...queryContinuousCircleTargets(impactWorld, 4.0, enemies, unit.id, this.grid),
        ...enemies.filter((v) => !this.grid?.isNavWorld3D && v.surfaceId === unit.surfaceId && Math.abs(v.gridPos.x - impactCell.x) <= 2 && Math.abs(v.gridPos.y - impactCell.y) <= 2)
      ]);
      for (const target of victims) {
        await this._resolveDirectionalHit(unit, target, makeDamage(9 + int * 2 + fai), {
          name: 'Bijuu-Dama Ignition',
          poiseDamage: 3,
          element: 'FIRE'
        });
      }
      await this.spawnHazardZone({
        shape: 'CIRCLE',
        layer: 'L0',
        element: 'FIRE',
        origin: impactWorld,
        radiusMeters: 4.0,
        volatility: 50,
        turnsRemaining: 3,
        sourceUnitId: unit.id,
        surfaceId: unit.surfaceId
      });
      const volatility = await this.addTileVolatility(impactCell.x, impactCell.y, 50, unit, 'FIRE');
      if (!volatility.ruptured && blastCells.length > 0) {
        this.spawnLingeringZone({
          cells: blastCells,
          turnsRemaining: 3,
          ownerId: unit.id,
          ownerSide: 'RADIANT',
          kind: 'SCORCHED_EARTH',
          tickDamage: 0,
          applyStatus: null
        });
      }
      if (wildfireCells.size > 0) {
        this.spawnLingeringZone({
          cells: [...wildfireCells.values()],
          turnsRemaining: 3,
          ownerId: unit.id,
          ownerSide: 'RADIANT',
          kind: 'WILDFIRE',
          tickDamage: 3,
          applyStatus: StatusType.BURNING
        });
      }
    } else if (unit.data.archetype === 'lithomancer') {
      const ringTargets = queryContinuousCircleTargets(originWorld, 7.0, enemies, unit.id, this.grid);
      const fissureTargets = queryContinuousBeamTargets(originWorld, angle, 10.0, 2.0, enemies, this.grid, {
        stopAtHighCover: false,
        excludeUnitId: unit.id,
        surfaceId: unit.surfaceId
      }).hitUnits;

      const hitCells = [];
      if (this.grid?.isNavWorld3D) {
        this.grid.shatterObstaclesInRadius(originWorld, 7.0);
        this._handleNav3DBridgeCollapse(originWorld, 7.0);
      } else {
        const fault = new Set(getDirectionalRayCells(origin, angle, 5, this.grid, 1).map((cell) => `${cell.x},${cell.y}`));
        for (let x = Math.max(0, unit.gridPos.x - 4); x <= Math.min(this.grid.width - 1, unit.gridPos.x + 4); x++) {
          for (let y = Math.max(0, unit.gridPos.y - 4); y <= Math.min(this.grid.height - 1, unit.gridPos.y + 4); y++) {
            if (Math.hypot(x - unit.gridPos.x, y - unit.gridPos.y) <= 4 || fault.has(`${x},${y}`)) {
              hitCells.push({ x, y });
              const cell = this.grid.getCell(x, y, unit.surfaceId);
              if (!cell) continue;
              if (cell.terrain === 'WATER' || cell.terrain === 'WET_EARTH') cell.terrain = 'MUD';
              else if (!cell.terrain || cell.terrain === 'STONE' || cell.terrain === 'EARTH') cell.terrain = 'ROUGH';
              if (cell.cover === CoverType.HALF || cell.cover === CoverType.FULL) this.grid.destroyCoverAt(x, y);
              if (cell.isFragileBridge && cell.bridgeIntact) this.grid.collapseBridgeAt(x, y);
            }
          }
        }
      }
      this.syncCoverAnchors();

      this.vfx?.spawnSeismicSunder?.(originWorld, angle, 7.0, 10.0);
      await this.spawnHazardZone({
        shape: 'CIRCLE',
        layer: 'L0',
        element: 'ROUGH_TERRAIN',
        origin: originWorld,
        radiusMeters: 7.0,
        volatility: 15,
        turnsRemaining: 3,
        sourceUnitId: unit.id,
        surfaceId: unit.surfaceId
      });

      const hitKeys = new Set(hitCells.map((c) => `${c.x},${c.y}`));
      const targets = new Set([
        ...ringTargets,
        ...fissureTargets,
        ...enemies.filter((v) => !this.grid?.isNavWorld3D && v.surfaceId === unit.surfaceId && hitKeys.has(`${v.gridPos.x},${v.gridPos.y}`))
      ]);
      for (const target of targets) {
        if (target.data.isFlying || target.data.seismicImmune) continue;
        await this._resolveDirectionalHit(unit, target, makeDamage(8 + str * 2 + int), {
          name: 'Hoarah Loux Seismic Sundering',
          poiseDamage: 5 + str,
          strPoiseScale: 1,
          maxBlock: 0.5,
          center: unit.gridPos,
          knockback: str >= 3 ? 2 : 1
        });
        // Non-anchored foes are knocked PRONE!
        const isAnchored = target.isAnchored || target.coverState?.isBraced || target.hasStatus(StatusType.BRACED);
        if (!target.isDead() && !isAnchored) {
          target.addStatus(StatusType.PRONE, 2, 0, unit, this.rng);
        }
      }
      setImpactWorldVfx(originWorld, 0xf59e0b);
    } else if (unit.data.archetype === 'illusionist') {
      const beam = queryContinuousBeamTargets(originWorld, angle, 12.0, 1.4, enemies, this.grid, {
        stopAtHighCover: true,
        excludeUnitId: unit.id,
        surfaceId: unit.surfaceId
      });
      const firstHit = beam.hitUnits[0];
      const centerWorld = firstHit?.mesh?.position
        ? { x: firstHit.mesh.position.x, y: firstHit.mesh.position.y, z: firstHit.mesh.position.z }
        : (beam.blockedByHighCover ? beam.endPoint : (targetWorld || beam.endPoint));
      const center = this.grid.worldToGrid(centerWorld);

      this.vfx?.spawnSingularityPull?.(centerWorld, 5.0);

      // Pull nearby units up to 2.5m inward & rotate their facing
      const pulled = enemies.filter((t) =>
        t.surfaceId === unit.surfaceId &&
        Math.hypot((t.mesh?.position?.x ?? 0) - centerWorld.x, (t.mesh?.position?.z ?? 0) - centerWorld.z) <= 6.5
      );
      for (const target of pulled) {
        const tp = target.mesh?.position || this.grid.gridToWorld(target.gridPos.x, target.gridPos.y, 0.9, target.surfaceId);
        const dx = centerWorld.x - tp.x;
        const dz = centerWorld.z - tp.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.75) {
          const pullDist = Math.min(2.5, Math.max(0.5, dist - 0.75));
          const pulledPos = resolveContinuousUnitCollision(
            { x: tp.x + (dx / dist) * pullDist, y: tp.y, z: tp.z + (dz / dist) * pullDist },
            target.bodyRadius,
            this.units.filter((u) => u !== target),
            this.grid,
            target.surfaceId
          );
          await target.moveToWorldPosition(pulledPos, target.surfaceId, this.grid);
          if (target.coverState) {
            target.coverState.inCover = false;
            target.coverState.isBraced = false;
          }
          target.removeStatus(StatusType.BRACED);
          target.setFacingAngle(getAimAngleDeg(pulledPos, centerWorld));
        }
      }

      // Compress overlapping continuous & lingering hazards into singularity core
      for (const hz of this.hazardZones || []) {
        const d = Math.hypot(hz.origin.x - centerWorld.x, hz.origin.z - centerWorld.z);
        if (d <= 6.5 && d > 0.2) {
          const shift = Math.min(2.5, d);
          hz.origin.x += ((centerWorld.x - hz.origin.x) / d) * shift;
          hz.origin.z += ((centerWorld.z - hz.origin.z) / d) * shift;
          if (hz._mesh) hz._mesh.position.x = hz.origin.x, hz._mesh.position.z = hz.origin.z;
        }
      }
      for (const zone of this.lingeringZones) {
        if (zone.cells.some((c) => Math.hypot(c.x - center.x, c.y - center.y) <= 3)) {
          zone.tickDamage = Math.max(1, zone.tickDamage ?? 1) * 3;
          zone.cells = zone.cells.filter((c) => Math.abs(c.x - center.x) <= 1 && Math.abs(c.y - center.y) <= 1);
        }
      }

      setImpactWorldVfx(centerWorld, 0x818cf8);
      const detonated = queryContinuousCircleTargets(centerWorld, 5.0, enemies, unit.id);
      for (const target of detonated) {
        await this._resolveDirectionalHit(unit, target, makeDamage(8 + int + fai * 2), {
          name: 'Detonating Singularity',
          poiseDamage: 3,
          ignoreBlock: true
        });
      }
    } else if (unit.data.archetype === 'ranger') {
      const beam = queryContinuousBeamTargets(originWorld, angle, 16.0, 1.6, enemies, this.grid, {
        stopAtHighCover: true,
        excludeUnitId: unit.id,
        surfaceId: unit.surfaceId
      });
      this.vfx?.spawnLobbedArc?.(originWorld, beam.hitUnits[0]?.mesh?.position || beam.endPoint, 0x10b981);
      let victim = beam.hitUnits[0] || null;
      if (!victim) {
        const path = getDirectionalRayCells(origin, angle, 8, this.grid, 0.65);
        for (const entry of path) {
          if (isBlockingCover(entry.cell)) break;
          if (entry.cell.cover === CoverType.HALF) this.grid.destroyCoverAt(entry.x, entry.y);
          victim = enemies.find((t) => t.surfaceId === unit.surfaceId && t.gridPos.x === entry.x && t.gridPos.y === entry.y) || null;
          if (victim) break;
        }
      }
      if (victim) {
        const result = await this._resolveDirectionalHit(unit, victim, makeDamage(8 + dex * 2 + int), {
          name: 'Chrono-Snare Volley',
          poiseDamage: 2
        });
        if (result.blockPct >= 0.999) {
          const event = this.timeline.find((e) => e.kind === 'unit' && e.ref === victim);
          if (event) event.at += 15;
        } else if (!victim.isDead()) {
          const isBossTarget = Boolean(
            victim.data.isBoss ||
            victim.data.isMiniBoss ||
            victim.data.isApexBoss ||
            victim.isBoss ||
            victim.threatTier === 'SUB_BOSS' ||
            victim.threatTier === 'APEX_BOSS'
          );
          if (isBossTarget) {
            const event = this.timeline.find((e) => e.kind === 'unit' && e.ref === victim);
            if (event) event.at += 40;
            victim.nextTurnApPenalty = (victim.nextTurnApPenalty || 0) + 1;
            victim.addStatus(StatusType.IMMOBILIZED, 1, 0, unit, this.rng);
          } else {
            victim.skipNextTurn = true;
          }
        }
      }
      setImpactWorldVfx(victim?.mesh?.position || targetWorld || originWorld, 0x10b981);
    } else if (unit.data.archetype === 'stormcaller') {
      const beam = queryContinuousBeamTargets(originWorld, angle, 16.0, 2.0, enemies, this.grid, {
        stopAtHighCover: true,
        excludeUnitId: unit.id,
        surfaceId: unit.surfaceId
      });
      this.vfx?.spawnStormBeam?.(originWorld, beam.endPoint, 2.0);
      setImpactWorldVfx(beam.endPoint, 0x22d3ee);

      const path = getDirectionalRayCells(origin, angle, 8, this.grid, 1.5);
      const shockedCells = new Map();
      for (const entry of path) {
        if (isBlockingCover(entry.cell)) break;
        if (entry.cell.cover === CoverType.HALF) this.grid.destroyCoverAt(entry.x, entry.y);
        const terrain = entry.cell.terrain;
        const conductiveZone = this.lingeringZones.some((zone) =>
          ['WATER', 'STEAM', 'MIST'].includes(zone.kind) && zone.cells.some((cell) => cell.x === entry.x && cell.y === entry.y)
        );
        if (terrain === 'WATER' || terrain === 'STEAM' || conductiveZone) {
          for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
              const x = entry.x + dx;
              const y = entry.y + dy;
              if (this.grid.getCell(x, y, unit.surfaceId)) shockedCells.set(`${x},${y}`, { x, y });
            }
          }
        }
      }

      // Electrify overlapping continuous L0 WATER / L2 STEAM zones along beam
      await this.spawnHazardZone({
        shape: 'CAPSULE_BEAM',
        layer: 'L0',
        element: 'LIGHTNING',
        origin: originWorld,
        endPoint: beam.endPoint,
        widthMeters: 2.0,
        volatility: 30,
        turnsRemaining: 1,
        sourceUnitId: unit.id,
        surfaceId: unit.surfaceId
      });

      const beamTargets = new Set([
        ...beam.hitUnits,
        ...enemies.filter((v) =>
          v.surfaceId === unit.surfaceId &&
          path.some((p) => p.x === v.gridPos.x && p.y === v.gridPos.y)
        )
      ]);
      for (const target of beamTargets) {
        await this._resolveDirectionalHit(unit, target, makeDamage(7 + int * 2 + dex), {
          name: 'Storm-Beam Kamehameha',
          poiseDamage: 2,
          element: 'LIGHTNING'
        });
      }
      if (shockedCells.size > 0) {
        this.spawnLingeringZone({
          cells: [...shockedCells.values()],
          turnsRemaining: 1,
          ownerId: unit.id,
          ownerSide: 'RADIANT',
          kind: 'ELECTRIFIED',
          tickDamage: 3,
          applyStatus: StatusType.SHOCKED
        });
      }
    }
  }

  async _executeConsumable(unit, consumableId, targetCell, targetUnit) {
    const item = CONSUMABLES[consumableId];
    if (!item) return false;
    if (item.isCoating && unit.coatingUsedThisTurn) {
      this._log(`${unit.data.name} has already applied a weapon coating this turn.`, 'system');
      return false;
    }
    if (item.id === 'phoenix_aether_vial' && (!targetUnit || !targetUnit.isDead() || targetUnit.data.faction !== unit.data.faction)) {
      this._log(`${item.name} requires an adjacent downed ally!`, 'system');
      return false;
    }
    const attune = this.evaluateMagicAttunement(unit, item);
    if (attune.apCost > 0 && unit.ap < attune.apCost && !unit.hasZeroApAvailable) {
      this._log(`${unit.data.name} needs ${attune.apCost} AP to use ${item.name}.`, 'system');
      return false;
    }
    if (!unit.consumeSatchelCharge(consumableId)) return false;

    let effectiveApCost = attune.apCost;
    if (effectiveApCost > 0 && unit.hasZeroApAvailable) {
      effectiveApCost = 0;
      unit.hasZeroApAvailable = false;
    }
    if (effectiveApCost >= 2) {
      unit.spendAp(2, 25 + attune.atDelayPenalty);
    } else if (effectiveApCost === 1) {
      unit.spendAction(15 + attune.atDelayPenalty, false);
    } else if (attune.atDelayPenalty > 0) {
      unit.turnActionDelay += attune.atDelayPenalty;
    }

    this._log(
      `${unit.data.name} uses Belt Item: ${item.name}${attune.isPenalized ? ` (Non-Mage Attunement: ${attune.apCost} AP, +${attune.atDelayPenalty} AT)` : ''}.`,
      'player'
    );

    if (attune.isPenalized && attune.miscastChance > 0 && this.rng() < attune.miscastChance) {
      if (unit.mesh) this._emitFloat(unit.mesh.position.clone(), 'MISCAST +35 VOL!', 'crit');
      this._log(
        `${unit.data.name} fumbles ${item.name} — +${attune.selfVolatilityAmount} self-Volatility${attune.adjacentMagicAlly ? ' (chance halved by nearby Mage)' : ''}!`,
        'rift'
      );
      await this.addTileVolatility(unit.gridPos.x, unit.gridPos.y, attune.selfVolatilityAmount, unit, 'ARCANE');
      if (unit.isDead()) return true;
    }

    const anchor = targetUnit?.gridPos || targetCell || unit.gridPos;
    if (targetUnit && targetUnit !== unit) {
      unit.faceTarget(targetUnit);
    } else if (anchor && (anchor.x !== unit.gridPos.x || anchor.y !== unit.gridPos.y)) {
      unit.faceCell(anchor);
    }
    const stats = unit.getResolvedStats();
    const build2x2Cells = (center) => {
      const wMax = (this.grid.width ?? 64) - 2;
      const hMax = (this.grid.height ?? 64) - 2;
      const startX = Math.max(0, Math.min(wMax, center.x));
      const startY = Math.max(0, Math.min(hMax, center.y));
      const cells = [];
      for (let dx = 0; dx <= 1; dx++) {
        for (let dy = 0; dy <= 1; dy++) {
          const cx = startX + dx;
          const cy = startY + dy;
          const c = this.grid.getCell(cx, cy);
          if (this.grid.inBounds(cx, cy) && c && !c.isVoid) {
            cells.push({ x: cx, y: cy });
          }
        }
      }
      return cells;
    };

    if (item.id === 'grease_oil_flask') {
      const zoneCells = build2x2Cells(anchor);
      if (this.vfx) {
        this.vfx.spawnShockwave(this.grid.gridToWorld(anchor.x, anchor.y, 0.1), 0x78552b, 2.6, 0.42);
      }
      this.spawnLingeringZone({
        cells: zoneCells,
        turnsRemaining: item.zoneDuration ?? 3,
        ownerId: unit.id,
        ownerSide: 'PLAYER',
        kind: 'OIL',
        tickDamage: 0,
        applyStatus: null
      });
      if (this.lingeringZones.some((z) => z.kind === 'WILDFIRE' && z.cells.some((c) => zoneCells.some((zc) => zc.x === c.x && zc.y === c.y)))) {
        await this.addTileVolatility(anchor.x, anchor.y, item.volatilityDelta ?? 35, unit, 'FIRE');
      }
      this._log(`${unit.data.name} coats a 2×2 area in Flammable Oil!`, 'player');
      return true;
    }

    if (item.id === 'caustic_acid_vial') {
      const zoneCells = build2x2Cells(anchor);
      const cellKeys = new Set(zoneCells.map((c) => `${c.x},${c.y}`));
      if (this.vfx) {
        this.vfx.spawnShockwave(this.grid.gridToWorld(anchor.x, anchor.y, 0.1), 0x84cc16, 2.6, 0.42);
      }
      for (const victim of this.units) {
        if (victim.isDead() || victim.data.faction === unit.data.faction) continue;
        if (cellKeys.has(`${victim.gridPos.x},${victim.gridPos.y}`)) {
          const dealt = victim.takeDamage(item.baseDamage ?? 2, false, false);
          if (!victim.isDead()) {
            victim.addStatus(StatusType.ACID_CORRODED, 2, item.armorShred ?? 2, unit, this.rng);
          }
          if (victim.mesh) this._emitFloat(victim.mesh.position.clone(), `-${dealt} ACID (-2 ARM)`, 'crit');
          if (victim.isDead()) this._recordEnemyKill(unit, victim);
        }
      }
      this.spawnLingeringZone({
        cells: zoneCells,
        turnsRemaining: item.zoneDuration ?? 2,
        ownerId: unit.id,
        ownerSide: 'PLAYER',
        kind: 'ACID',
        tickDamage: item.baseDamage ?? 2,
        applyStatus: StatusType.ACID_CORRODED
      });
      this._log(`${unit.data.name} floods a 2×2 zone in Caustic Acid (-2 Armor)!`, 'player');
      return true;
    }

    if (item.id === 'cryo_frost_canister') {
      const zoneCells = build2x2Cells(anchor);
      const cellKeys = new Set(zoneCells.map((c) => `${c.x},${c.y}`));
      if (this.vfx) {
        this.vfx.spawnShockwave(this.grid.gridToWorld(anchor.x, anchor.y, 0.1), 0x38bdf8, 2.6, 0.42);
      }
      for (const victim of this.units) {
        if (victim.isDead() || victim.data.faction === unit.data.faction) continue;
        if (cellKeys.has(`${victim.gridPos.x},${victim.gridPos.y}`)) {
          const dealt = victim.takeDamage(item.baseDamage ?? 2, false, true);
          if (!victim.isDead()) {
            victim.addStatus(StatusType.CHILLED, 2, 0, unit, this.rng);
          }
          if (victim.mesh) this._emitFloat(victim.mesh.position.clone(), `-${dealt} CRYO`, 'shield');
          if (victim.isDead()) this._recordEnemyKill(unit, victim);
        }
      }
      this.spawnLingeringZone({
        cells: zoneCells,
        turnsRemaining: item.zoneDuration ?? 2,
        ownerId: unit.id,
        ownerSide: 'PLAYER',
        kind: 'BLACK_ICE',
        tickDamage: 1,
        applyStatus: StatusType.CHILLED
      });
      await this.addTileVolatility(anchor.x, anchor.y, 25, unit, 'ICE');
      this._log(`${unit.data.name} freezes a 2×2 Black Ice zone (Chilled -2 Move)!`, 'player');
      return true;
    }

    if (item.id === 'smoke_steam_bomb') {
      const rad = item.aoeRadius ?? 1;
      const zoneCells = [];
      for (let dx = -rad; dx <= rad; dx++) {
        for (let dy = -rad; dy <= rad; dy++) {
          const sx = anchor.x + dx;
          const sy = anchor.y + dy;
          const sc = this.grid.getCell(sx, sy);
          if (this.grid.inBounds(sx, sy) && sc && !sc.isVoid) {
            zoneCells.push({ x: sx, y: sy });
          }
        }
      }
      if (this.vfx) {
        this.vfx.spawnShockwave(this.grid.gridToWorld(anchor.x, anchor.y, 0.2), 0x94a3b8, 3.2, 0.48);
      }
      this.spawnLingeringZone({
        cells: zoneCells,
        turnsRemaining: item.zoneDuration ?? 2,
        ownerId: unit.id,
        ownerSide: 'PLAYER',
        kind: 'SMOKE_CLOUD',
        tickDamage: 0,
        applyStatus: null
      });
      this._log(`${unit.data.name} deploys a 3×3 L2 Smoke Cloud (-40% Ranged Aim through cloud)!`, 'player');
      return true;
    }

    if (item.isCoating) {
      unit.coatingUsedThisTurn = true;
      unit.activeWeaponCoating = {
        id: item.id,
        name: item.name,
        element: item.coatingElement,
        remainingAttacks: item.coatingAttacks ?? 2
      };
      if (unit.mesh) {
        this._emitFloat(unit.mesh.position.clone(), `COATED: ${item.coatingElement}`, 'shield');
      }
      this._log(`${unit.data.name} coats weapon with ${item.name} (${item.coatingAttacks ?? 2} attacks, 50% ${item.coatingElement}).`, 'player');
      return true;
    }

    if (item.id === 'coagulant_draught') {
      const target = targetUnit || unit;
      const healAmt = scaleSupportAmount(item.healAmount || 8, stats);
      target.heal(healAmt);
      for (const st of item.cleanseStatuses || [StatusType.BLEEDING, StatusType.POISONED]) {
        target.removeStatus(st);
      }
      await this._triggerSanctifiedSurge(unit, target);
      if (target.mesh) this._emitFloat(target.mesh.position.clone(), `+${healAmt} HP CLEANSE`, 'heal');
      this._log(`${target.data.name} restores +${healAmt} HP & cleanses Bleeding/Poisoned!`, 'player');
      return true;
    }

    if (item.id === 'adrenaline_injector') {
      const target = targetUnit || unit;
      target.removeStatus(StatusType.PRONE);
      target.removeStatus(StatusType.IMMOBILIZED);
      target.removeStatus(StatusType.PINNED);
      target.removeStatus(StatusType.STAGGERED);
      if (!target.canAct) target.canAct = true;
      else if (!target.canMove) target.canMove = true;
      else target.hasZeroApAvailable = true;
      target.ap = Math.min(2, Number(target.canMove) + Number(target.canAct));
      target.queueFatigueNextTurn(2);
      if (target.mesh) this._emitFloat(target.mesh.position.clone(), '+1 AP RUSH!', 'shield');
      this._log(`${target.data.name} surges (+1 AP, clears control, Fatigue next turn)!`, 'player');
      return true;
    }

    if (item.id === 'phoenix_aether_vial') {
      const target = targetUnit;
      if (!target || !target.isDead() || target.data.faction !== unit.data.faction) {
        this._log(`${item.name} requires an adjacent downed ally!`, 'system');
        return false;
      }
      const occupied = this.grid.getOccupant(target.gridPos.x, target.gridPos.y, target.surfaceId);
      const reviveCell = occupied
        ? this._bfsNearestFreeCell(
            target.gridPos,
            this.grid.getElevation(target.gridPos.x, target.gridPos.y, target.surfaceId),
            target.surfaceId || 'surface_0'
          )
        : null;
      const hpPct = (item.reviveHpPct ?? 0.25) * attune.potencyMult;
      target.reviveInCombat(hpPct, reviveCell);
      if (!this.timeline.some((e) => e.kind === 'unit' && e.ref === target)) {
        this.timeline.push({ kind: 'unit', at: 25, ref: target });
      }
      if (target.mesh) this._emitFloat(target.mesh.position.clone(), `REVIVED +${target.hp} HP!`, 'heal');
      this._log(`${unit.data.name} revives ${target.data.name} at ${target.hp} HP (${Math.round(hpPct * 100)}% Max HP)!`, 'player');
      return true;
    }

    if (item.id === 'soul_tether_crystal') {
      const summary = this.extractExpeditionToHub('Soul Tether Crystal');
      if (unit.mesh) this._emitFloat(unit.mesh.position.clone(), 'RIFT EXTRACTED!', 'shield');
      return Boolean(summary);
    }

    return false;
  }

  async _executeSkill(unit, skill, targetCell, targetUnit) {
    if (targetUnit && targetUnit !== unit) {
      unit.faceTarget(targetUnit);
    } else if (targetCell && (targetCell.x !== unit.gridPos.x || targetCell.y !== unit.gridPos.y)) {
      unit.faceCell(targetCell);
    }
    const attune = this.evaluateMagicAttunement(unit, skill);
    // 2C: 1-AP Skill = +25, 2-AP Skill = +40; Non-Mage Trophy Tome = 2 AP & +15 AT
    const rawDelay = skill.apCost >= 2 ? 40 : 25;
    const delay = rawDelay + attune.atDelayPenalty;
    let apCost = attune.apCost;
    if (unit.hasZeroApAvailable) {
      apCost = 0;
      unit.hasZeroApAvailable = false;
    }
    if (skill.isSupport && !attune.isPenalized) {
      unit.spendAction(delay, false);
    } else {
      unit.spendAp(apCost, delay);
    }
    unit.triggerCooldown(skill.id);
    this._log(
      `${unit.data.name} uses ${skill.name}${attune.isPenalized ? ` (Non-Mage Attunement: 2 AP, +15 AT, 65% potency)` : ''}.`,
      unit.data.faction === Faction.RADIANT ? 'player' : 'enemy'
    );

    const casterStats = unit.getResolvedStats();
    const effectiveAoe = (skill.aoeRadius ?? 0) + (unit.getEffectiveAoeBonus ? unit.getEffectiveAoeBonus(skill) : 0);
    const hasInt5 = Boolean(casterStats.breakpoints?.int5);
    const hasStr3 = Boolean(casterStats.breakpoints?.str3);
    const volAmount = (hasInt5 ? 50 : 35) + (casterStats.offHand?.volatilityBonus ?? 0);

    if (attune.isPenalized && attune.miscastChance > 0 && this.rng() < attune.miscastChance) {
      if (unit.mesh) this._emitFloat(unit.mesh.position.clone(), 'MISCAST +35 VOL!', 'crit');
      this._log(
        `${unit.data.name}'s Non-Mage attunement miscasts (+${attune.selfVolatilityAmount} self-Volatility${attune.adjacentMagicAlly ? ', halved by adjacent Mage' : ''})!`,
        'rift'
      );
      await this.addTileVolatility(unit.gridPos.x, unit.gridPos.y, attune.selfVolatilityAmount, unit, skill.element || 'ARCANE');
      if (unit.isDead()) return;
    }

    if (!skill.isSupport && casterStats.softFloor?.underInt) {
      await this.addTileVolatility(unit.gridPos.x, unit.gridPos.y, 15, unit, skill.element || 'ARCANE');
      if (unit.isDead()) return;
    }

    const nonMagePenalty = attune.isPenalized;
    const potencyMult = attune.potencyMult;

    switch (skill.effectType) {
      case EffectType.DAMAGE: {
        if (skill.id === 'phase_lunge' && targetUnit) {
          const path = this.grid.getMovePath(unit.gridPos, targetCell, skill.range);
          if (path.length > 1) await this._executeMove(unit, path, true, true, 0);
        }
        if (effectiveAoe > 0) {
          const anchor = targetCell || targetUnit?.gridPos || unit.gridPos;
          if (skill.destroysCoverOnCast) {
            for (let dx = -effectiveAoe; dx <= effectiveAoe; dx++) {
              for (let dy = -effectiveAoe; dy <= effectiveAoe; dy++) {
                this.grid.shatterCoverAt(anchor.x + dx, anchor.y + dy);
              }
            }
          }
          if (this.vfx) {
            const col = skill.element === 'FIRE' ? 0xf97316 : skill.element === 'RADIANT' ? 0xfacc15 : 0x38bdf8;
            this.vfx.spawnShockwave(this.grid.gridToWorld(anchor.x, anchor.y, 0.1), col, 3.2, 0.45);
          }
          const enemiesInAoe = this.units.filter(
            (u) => !u.isDead() && u.data.faction !== unit.data.faction &&
            Math.abs(u.gridPos.x - anchor.x) <= effectiveAoe && Math.abs(u.gridPos.y - anchor.y) <= effectiveAoe
          );
          let idx = 0;
          for (const victim of enemiesInAoe) {
            if (unit.isDead()) break;
            const isPrimary = targetUnit ? victim === targetUnit : idx === 0;
            await this._resolveAttack(unit, victim, {
              ...skill,
              nonMagePenalty,
              skipProjectile: !isPrimary,
              isSecondarySplash: !isPrimary
            });
            idx += 1;
          }
          if (skill.element || casterStats.catalyst) {
            await this.addTileVolatility(anchor.x, anchor.y, volAmount, unit, skill.element || casterStats.catalyst?.element);
          }
        } else if (targetUnit && !unit.isDead()) {
          await this._resolveAttack(unit, targetUnit, { ...skill, nonMagePenalty });
          if ((skill.element || casterStats.catalyst) && targetUnit) {
            await this.addTileVolatility(targetUnit.gridPos.x, targetUnit.gridPos.y, Math.round(volAmount * 0.6), unit, skill.element || casterStats.catalyst?.element);
          }
        }
        break;
      }

      case EffectType.KNOCKBACK: {
        const pushCount = hasStr3 ? 2 : 1;
        if (effectiveAoe > 0) {
          if (this.vfx) {
            this.vfx.spawnShockwave(this.grid.gridToWorld(targetCell.x, targetCell.y, 0), 0x38bdf8, 3.6, 0.55);
          }
          if (skill.destroysCoverOnCast) {
            for (let dx = -effectiveAoe; dx <= effectiveAoe; dx++) {
              for (let dy = -effectiveAoe; dy <= effectiveAoe; dy++) {
                this.grid.shatterCoverAt(targetCell.x + dx, targetCell.y + dy);
              }
            }
          }
          for (let dx = -effectiveAoe; dx <= effectiveAoe; dx++) {
            for (let dy = -effectiveAoe; dy <= effectiveAoe; dy++) {
              const victim = this.grid.getOccupant(targetCell.x + dx, targetCell.y + dy);
              if (victim && victim.data.faction !== unit.data.faction) {
                await this._resolveAttack(unit, victim, { ...skill, nonMagePenalty, skipProjectile: true });
                if (!victim.isDead()) {
                  const victimAnchor = Boolean(victim.getResolvedStats?.()?.breakpoints?.str3);
                  if (victimAnchor && pushCount <= 1) {
                    this._emitFloat(victim.mesh.position.clone(), 'ANCHORED', 'shield');
                  } else {
                    const pDir = { x: dx || Math.sign(victim.gridPos.x - unit.gridPos.x) || 1, y: dy };
                    for (let step = 0; step < pushCount && !victim.isDead(); step++) {
                      const kb = this.grid.resolveKnockback(victim.gridPos, pDir);
                      await this._applyKnockbackResult(victim, kb, skill.flatAmount || 2, pDir);
                      if (!kb.moved) break;
                    }
                  }
                }
              }
            }
          }
          if (skill.id === 'gale_surge') {
            const aoeCells = [];
            for (let dx = -effectiveAoe; dx <= effectiveAoe; dx++) {
              for (let dy = -effectiveAoe; dy <= effectiveAoe; dy++) {
                const ax = targetCell.x + dx;
                const ay = targetCell.y + dy;
                const ac = this.grid.getCell(ax, ay);
                if (this.grid.inBounds(ax, ay) && ac && !ac.isVoid) {
                  aoeCells.push({ x: ax, y: ay });
                }
              }
            }
            this.spawnLingeringZone({
              cells: aoeCells,
              turnsRemaining: 2,
              ownerId: unit.id,
              ownerSide: 'PLAYER',
              kind: 'HAZARD',
              tickDamage: 2,
              applyStatus: StatusType.SHOCKED,
              destroysCoverOnCast: true
            });
          }
        } else if (targetUnit) {
          await this._resolveAttack(unit, targetUnit, { ...skill, nonMagePenalty });
          if (!targetUnit.isDead()) {
            const victimAnchor = Boolean(targetUnit.getResolvedStats?.()?.breakpoints?.str3);
            if (victimAnchor && pushCount <= 1) {
              this._emitFloat(targetUnit.mesh.position.clone(), 'ANCHORED', 'shield');
            } else {
              const dir = { x: targetUnit.gridPos.x - unit.gridPos.x, y: targetUnit.gridPos.y - unit.gridPos.y };
              for (let step = 0; step < pushCount && !targetUnit.isDead(); step++) {
                const kb = this.grid.resolveKnockback(targetUnit.gridPos, dir);
                await this._applyKnockbackResult(targetUnit, kb, skill.flatAmount || 2, dir);
                if (!kb.moved) break;
              }
            }
          }
        }
        break;
      }

      case EffectType.PULL: {
        const pullStepsBase = (skill.pullTiles ?? 2) + (hasStr3 ? 1 : 0);
        const pullOneUnit = async (victim, towardPos, steps) => {
          if (!victim || victim.isDead()) return;
          if (victim.getResolvedStats?.()?.breakpoints?.str3 && steps <= 1) {
            this._emitFloat(victim.mesh.position.clone(), 'ANCHORED', 'shield');
            return;
          }
          for (let s = 0; s < steps && !victim.isDead(); s++) {
            const dx = Math.sign(towardPos.x - victim.gridPos.x);
            const dy = Math.sign(towardPos.y - victim.gridPos.y);
            const candidates = [];
            if (dx !== 0) candidates.push({ x: victim.gridPos.x + dx, y: victim.gridPos.y });
            if (dy !== 0) candidates.push({ x: victim.gridPos.x, y: victim.gridPos.y + dy });
            let movedCell = null;
            for (const cand of candidates) {
              if (
                this.grid.inBounds(cand.x, cand.y) &&
                this.grid.canStep(victim.gridPos.x, victim.gridPos.y, cand.x, cand.y) &&
                !this.grid.getOccupant(cand.x, cand.y)
              ) {
                movedCell = cand;
                break;
              }
            }
            if (!movedCell) break;
            this.grid.setOccupant(victim.gridPos.x, victim.gridPos.y, null);
            victim.gridPos = { x: movedCell.x, y: movedCell.y, surfaceId: victim.surfaceId || 'surface_0' };
            this.grid.setOccupant(movedCell.x, movedCell.y, victim);
            await victim.tweenToCell(movedCell, 100);
            if (!victim.isDead() && this.getLingeringZoneAt(victim.gridPos.x, victim.gridPos.y)) {
              this._tickLingeringZonesForUnit(victim);
            }
          }
        };

        if (effectiveAoe > 0) {
          if (this.vfx) {
            this.vfx.spawnShockwave(this.grid.gridToWorld(targetCell.x, targetCell.y, 0.1), 0x818cf8, 3.6, 0.5);
          }
          const enemiesInPull = this.units.filter(
            (u) => !u.isDead() && u.data.faction !== unit.data.faction &&
            Math.abs(u.gridPos.x - targetCell.x) <= effectiveAoe && Math.abs(u.gridPos.y - targetCell.y) <= effectiveAoe
          );
          for (const victim of enemiesInPull) {
            await this._resolveAttack(unit, victim, { ...skill, nonMagePenalty, skipProjectile: true });
            await pullOneUnit(victim, targetCell, hasStr3 ? 2 : (skill.pullTiles ?? 1));
          }
        } else if (targetUnit) {
          await this._resolveAttack(unit, targetUnit, { ...skill, nonMagePenalty });
          await pullOneUnit(targetUnit, unit.gridPos, pullStepsBase);
        }
        break;
      }

      case EffectType.SWAP_STEP:
        if (targetUnit && targetUnit !== unit && !targetUnit.isDead()) {
          const pA = { ...unit.gridPos };
          const pB = { ...targetUnit.gridPos };
          this.grid.setOccupant(pA.x, pA.y, targetUnit, targetUnit.surfaceId);
          this.grid.setOccupant(pB.x, pB.y, unit, unit.surfaceId);
          unit.gridPos = { x: pB.x, y: pB.y };
          targetUnit.gridPos = { x: pA.x, y: pA.y };
          await Promise.all([unit.tweenToCell(pB, 140), targetUnit.tweenToCell(pA, 140)]);
          if (skill.applyStatus) {
            targetUnit.addStatus(skill.applyStatus, skill.statusDuration ?? 1, 0, unit);
            unit.addStatus(skill.applyStatus, skill.statusDuration ?? 1, 0, unit);
          }
          this._emitFloat(unit.mesh.position.clone(), 'SWAP!', 'shield');
          this._emitFloat(targetUnit.mesh.position.clone(), 'FOCUSED', 'shield');
          this._log(`${unit.data.name} & ${targetUnit.data.name} trade positions cleanly!`, 'player');
        }
        break;

      case EffectType.DECOY: {
        this.grid.spawnFerricBulwark(targetCell.x, targetCell.y, unit.id, 2);
        const decoyShield = scaleSupportAmount(skill.flatAmount || 4, casterStats);
        unit.addShield(decoyShield);
        if (skill.applyStatus) unit.addStatus(skill.applyStatus, skill.statusDuration ?? 1, 0, unit);
        if (this.vfx) {
          this.vfx.spawnShockwave(this.grid.gridToWorld(targetCell.x, targetCell.y, 0.1), 0x818cf8, 2.0, 0.45);
        }
        this._emitFloat(unit.mesh.position.clone(), `+${decoyShield} SHD + DECOY`, 'shield');
        this._log(`${unit.data.name} projects Prismatic Ward-Decoy (+${decoyShield} Shield + Hunkered)!`, 'player');
        break;
      }

      case EffectType.COMPRESS_HAZARD: {
        const anchor = targetCell || targetUnit?.gridPos || unit.gridPos;
        const rad = Math.max(1, effectiveAoe || 1);
        if (this.vfx) {
          this.vfx.spawnShockwave(this.grid.gridToWorld(anchor.x, anchor.y, 0.1), 0xa855f7, 3.6, 0.5);
        }
        const enemies = this.units.filter(
          (u) => !u.isDead() && u.data.faction !== unit.data.faction &&
          Math.abs(u.gridPos.x - anchor.x) <= rad && Math.abs(u.gridPos.y - anchor.y) <= rad
        );
        for (const victim of enemies) {
          await this._resolveAttack(unit, victim, { ...skill, skipProjectile: true });
          const zone = !victim.isDead() ? this.getLingeringZoneAt(victim.gridPos.x, victim.gridPos.y) : null;
          if (zone) {
            for (let t = 0; t < 3 && !victim.isDead(); t++) {
              const compDmg = victim.takeDamage(zone.tickDamage || 2, zone.kind === 'TOXIC_MIRE', zone.kind !== 'TOXIC_MIRE');
              if (victim.mesh) this._emitFloat(victim.mesh.position.clone(), `-${compDmg} COMP`, 'crit');
            }
          }
        }
        await this.addTileVolatility(anchor.x, anchor.y, volAmount, unit, skill.element || 'ARCANE');
        break;
      }

      case EffectType.CHAIN:
        if (targetUnit) {
          if (this.vfx) {
            this.vfx.spawnBolt(unit.mesh.position.clone(), targetUnit.mesh.position.clone(), 0x38bdf8, true, 0.35);
          }
          await this._resolveAttack(unit, targetUnit, { ...skill, nonMagePenalty, skipProjectile: true });
          const maxChains = skill.chainTargets ?? 1;
          const chainHits = this.units
            .filter(
              (u) => !u.isDead() && u !== targetUnit && u.data.faction !== unit.data.faction &&
              Math.abs(u.gridPos.x - targetUnit.gridPos.x) + Math.abs(u.gridPos.y - targetUnit.gridPos.y) <= (skill.chainRadius || 2)
            )
            .slice(0, maxChains);
          let prev = targetUnit;
          for (const sec of chainHits) {
            if (this.vfx) {
              this.vfx.spawnBolt(prev.mesh.position.clone(), sec.mesh.position.clone(), 0x7dd3fc, true, 0.35);
            }
            this._log(`${skill.name} chains to ${sec.data.name}!`, 'player');
            await this._resolveAttack(unit, sec, { ...skill, nonMagePenalty, skipProjectile: true, isSecondarySplash: true });
            prev = sec;
          }
          if (skill.element) {
            await this.addTileVolatility(targetUnit.gridPos.x, targetUnit.gridPos.y, Math.round(volAmount * 0.6), unit, skill.element);
          }
        }
        break;

      case EffectType.SPAWN_COVER:
        this.grid.spawnFerricBulwark(targetCell.x, targetCell.y, unit.id, skill.statusDuration);
        if (this.vfx) {
          this.vfx.spawnShockwave(this.grid.gridToWorld(targetCell.x, targetCell.y, 0), 0x38bdf8, 1.5, 0.42);
        }
        break;

      case EffectType.HEAL_BUFF:
        if (targetUnit) {
          const scaledHeal = Math.max(1, Math.round(scaleSupportAmount(skill.flatAmount, casterStats) * potencyMult));
          targetUnit.heal(scaledHeal);
          targetUnit.addStatus(skill.applyStatus, skill.statusDuration, skill.statusMagnitude, unit);
          await this._triggerSanctifiedSurge(unit, targetUnit);
          this._emitFloat(targetUnit.mesh.position.clone(), `+${scaledHeal} HP`, 'heal');
          if (this.vfx) {
            this.vfx.spawnShockwave(this.grid.gridToWorld(targetUnit.gridPos.x, targetUnit.gridPos.y, 0), 0x10b981, 1.4, 0.4);
          }
          this._log(`${targetUnit.data.name} heals +${scaledHeal} HP & gains +2 Armor.`, 'player');
        }
        break;

      case EffectType.SHIELD:
        if (targetUnit) {
          const shieldAmt = this.wave >= 3 ? Math.min(5, (skill.flatAmount || 3) + 2) : this.wave === 2 ? Math.min(4, (skill.flatAmount || 3) + 1) : Math.min(3, skill.flatAmount || 3);
          targetUnit.addShield(shieldAmt);
          await this._triggerSanctifiedSurge(unit, targetUnit);
          this._emitFloat(targetUnit.mesh.position.clone(), `+${shieldAmt} SHD`, 'shield');
          if (this.vfx) {
            this.vfx.spawnShockwave(this.grid.gridToWorld(targetUnit.gridPos.x, targetUnit.gridPos.y, 0), 0xd946ef, 1.4, 0.4);
          }
          this._log(`${targetUnit.data.name} gains +${shieldAmt} Shield (Wave ${this.wave}).`, 'enemy');
        }
        break;

      case EffectType.STANCE:
        unit.addStatus(skill.applyStatus, skill.statusDuration, 0, unit);
        await this._triggerSanctifiedSurge(unit, unit);
        break;

      case EffectType.SUPPRESS:
        if (targetUnit) {
          if (this.vfx) {
            await this.vfx.spawnProjectile(unit.mesh.position.clone(), targetUnit.mesh.position.clone(), 0xe879f9, 44);
          }
          unit.suppressingTarget = targetUnit;
          const dur = skill.statusDuration ?? 1;
          targetUnit.addStatus(StatusType.SUPPRESSED, dur, 0, unit);
          this._emitFloat(targetUnit.mesh.position.clone(), 'SUPPRESSED', 'miss');
          this._log(`-> ${targetUnit.data.name} (${targetUnit.gridPos.x},${targetUnit.gridPos.y}) afflicted with +SUPPRESSED (${dur}T: -25% Aim, reaction shot on move).`, 'enemy');
        }
        break;

      case EffectType.DEBUFF_ONLY:
        if (targetUnit) {
          if (this.vfx) {
            await this.vfx.spawnProjectile(unit.mesh.position.clone(), targetUnit.mesh.position.clone(), 0xd946ef, 48);
          }
          const dur = skill.statusDuration ?? 2;
          targetUnit.addStatus(skill.applyStatus, dur, 0, unit, this.rng);
          this._emitFloat(targetUnit.mesh.position.clone(), 'MARKED', 'crit');
          this._log(`-> ${targetUnit.data.name} (${targetUnit.gridPos.x},${targetUnit.gridPos.y}) afflicted with +${skill.applyStatus} (${dur}T: +15% Aim, -10% Cover).`, 'enemy');
        }
        break;

      case EffectType.TELEGRAPH_RIFT: {
        const riftId = `rift_${++this._riftCounter}`;
        const riftDmg = this.wave >= 3 ? 7 : this.wave === 2 ? 6 : 5;
        if (this.vfx) {
          await this.vfx.spawnProjectile(unit.mesh.position.clone(), this.grid.gridToWorld(targetCell.x, targetCell.y, 0.4), 0xd946ef, 44);
        }
        this.grid.createTelegraphedRift(riftId, targetCell, skill.aoeRadius, riftDmg, unit);
        this.timeline.push({ kind: 'rift', at: skill.riftDelayAT || 40, ref: riftId });
        this._log(`3×3 Telegraphed Rift placed at (${targetCell.x},${targetCell.y})! Detonates at AT +${skill.riftDelayAT || 40} for ${riftDmg} DMG.`, 'rift');
        break;
      }

      case EffectType.LINGERING_ZONE: {
        const rad = Math.max(1, effectiveAoe || 1);
        const zoneCells = [];
        for (let dx = -rad; dx <= rad; dx++) {
          for (let dy = -rad; dy <= rad; dy++) {
            const ax = targetCell.x + dx;
            const ay = targetCell.y + dy;
            const ac = this.grid.getCell(ax, ay);
            if (this.grid.inBounds(ax, ay) && ac && !ac.isVoid) {
              zoneCells.push({ x: ax, y: ay });
            }
          }
        }
        if (this.vfx) {
          const zCol =
            skill.zoneKind === 'MOLTEN_SLAG' ? 0xf97316
            : skill.zoneKind === 'TOXIC_MIRE' ? 0x22c55e
            : skill.zoneKind === 'CONSECRATED' ? 0xfacc15
            : 0x38bdf8;
          this.vfx.spawnShockwave(this.grid.gridToWorld(targetCell.x, targetCell.y, 0.1), zCol, 3.4, 0.5);
        }
        if (skill.basePower > 0) {
          const enemiesInZone = this.units.filter(
            (u) => !u.isDead() && u.data.faction !== unit.data.faction &&
            Math.abs(u.gridPos.x - targetCell.x) <= rad && Math.abs(u.gridPos.y - targetCell.y) <= rad
          );
          for (const victim of enemiesInZone) {
            await this._resolveAttack(unit, victim, { ...skill, nonMagePenalty, skipProjectile: true });
          }
        }
        const zoneMult = skill.zoneKind === 'CONSECRATED' ? casterStats.supportMult : casterStats.elemMult;
        const scaledTickDmg = Math.max(1, Math.round((skill.tickDamage ?? 2) * zoneMult * potencyMult));
        const scaledHealAmt = skill.healAmount ? Math.max(1, Math.round(scaleSupportAmount(skill.healAmount, casterStats) * potencyMult)) : 2;
        const turns = skill.zoneTurns ?? 2;
        this.spawnLingeringZone({
          cells: zoneCells,
          turnsRemaining: turns,
          ownerId: unit.id,
          ownerSide: unit.data.faction === Faction.RADIANT ? 'PLAYER' : 'ENEMY',
          kind: skill.zoneKind || 'HAZARD',
          tickDamage: scaledTickDmg,
          healAmount: scaledHealAmt,
          applyStatus: skill.applyStatus || null,
          destroysCoverOnCast: Boolean(skill.destroysCoverOnCast)
        });
        if (skill.element && skill.zoneKind !== 'CONSECRATED') {
          await this.addTileVolatility(targetCell.x, targetCell.y, volAmount, unit, skill.element);
        }
        this._log(
          `-> ${skill.name} deployed at (${targetCell.x},${targetCell.y}) [${rad * 2 + 1}x${rad * 2 + 1}, ${turns}T, ${scaledTickDmg} DMG/T${skill.applyStatus ? `, +${skill.applyStatus}` : ''}].`,
          unit.data.faction === Faction.RADIANT ? 'player' : 'enemy'
        );
        break;
      }

      case EffectType.WARD_AOE: {
        const anchor = targetUnit?.gridPos || targetCell || unit.gridPos;
        const rad = skill.aoeRadius ?? 1;
        const scaledShield = Math.max(1, Math.round(scaleSupportAmount(skill.flatAmount || 3, casterStats) * potencyMult));
        for (const ally of this.units) {
          if (ally.isDead() || ally.data.faction !== unit.data.faction) continue;
          if (Math.abs(ally.gridPos.x - anchor.x) <= rad && Math.abs(ally.gridPos.y - anchor.y) <= rad) {
            ally.addShield(scaledShield);
            if (skill.applyStatus) {
              ally.addStatus(skill.applyStatus, skill.statusDuration ?? 1, skill.statusMagnitude ?? 1, unit);
            }
            await this._triggerSanctifiedSurge(unit, ally);
            this._emitFloat(ally.mesh.position.clone(), `+${scaledShield} SHD`, 'shield');
          }
        }
        this._log(`${unit.data.name} casts ${skill.name} — squad warded (+${scaledShield} Shield)!`, 'player');
        break;
      }

      case EffectType.CLEANSE_BUFF: {
        const anchor = targetUnit?.gridPos || targetCell || unit.gridPos;
        const rad = skill.aoeRadius ?? 1;
        for (const ally of this.units) {
          if (ally.isDead() || ally.data.faction !== unit.data.faction) continue;
          if (Math.abs(ally.gridPos.x - anchor.x) <= rad && Math.abs(ally.gridPos.y - anchor.y) <= rad) {
            const cleared = ally.cleanseNegativeStatuses();
            if (skill.applyStatus) ally.addStatus(skill.applyStatus, skill.statusDuration ?? 1, 0, unit);
            this._emitFloat(ally.mesh.position.clone(), cleared > 0 ? 'CLEANSED' : 'IMMUNE', 'heal');
          }
        }
        this._log(`${unit.data.name} pulses Purifying energy (Cleanse + Immunity)!`, 'player');
        break;
      }

      case EffectType.HASTE_BUFF:
        if (targetUnit) {
          const reduction = skill.flatAmount || 20;
          const entry = this.timeline.find((t) => t.kind === 'unit' && t.ref === targetUnit);
          if (entry) entry.at = Math.max(1, entry.at - reduction);
          targetUnit.addStatus(StatusType.HASTED, skill.statusDuration ?? 2, 0, unit);
          this._emitFloat(targetUnit.mesh.position.clone(), `-${reduction} AT`, 'shield');
          this._log(`${targetUnit.data.name} accelerated (-${reduction} AT & +1 Move)!`, 'player');
        }
        break;

      case EffectType.FOCUS_BUFF:
        if (targetUnit) {
          targetUnit.addStatus(StatusType.FOCUSED, skill.statusDuration ?? 1, 0, unit);
          this._emitFloat(targetUnit.mesh.position.clone(), 'FOCUSED', 'shield');
          this._log(`${targetUnit.data.name} gains Guiding Beacon (+15% Aim, +1 Range)!`, 'player');
        }
        break;
    }
  }

  async _applyKnockbackResult(victim, kb, bonusDmg = 2, pushDir = null) {
    if (kb.cliffEdge) {
      const pos = victim.mesh.position.clone();
      const isResistant = victim.data.archetype === 'archon_vessel' || Boolean(victim.getResolvedStats?.()?.breakpoints?.str3);
      if (isResistant) {
        this._emitFloat(pos, 'LEDGE GRIP', 'shield');
        this._log(`${victim.data.name} catches the cliff edge and resists falling!`, 'system');
      } else {
        const fallDmg = victim.takeDamage(4, true);
        victim.takePoiseDamage(3);
        victim.at += 15;
        if (this.onShake) this.onShake(0.22, 140);
        soundManager.playMelee();
        this._emitFloat(pos, `CLIFF FALL -${fallDmg}!`, 'crit');
        this._log(`Cliff-edge knockback! ${victim.data.name} takes ${fallDmg} fall DMG (+3 Poise, +15 AT)!`, 'player');
      }
      return;
    }
    if (kb.hitObstacle) {
      const pos = victim.mesh.position.clone();
      const slamDmg = victim.takeDamage(bonusDmg, true);
      this._emitFloat(pos, `-${slamDmg} SLAM`, 'crit');
      this._log(`Wall slam! ${victim.data.name} takes +${slamDmg} DMG.`, 'player');
    } else if (kb.moved) {
      victim.gridPos = kb.newCell;
      await victim.tweenToCell(kb.newCell, 120);
      // Black Ice extra 1-tile slide
      const iceZone = this.getLingeringZoneAt(victim.gridPos.x, victim.gridPos.y);
      if (iceZone?.kind === 'BLACK_ICE' && pushDir && !victim.isDead()) {
        const slideKb = this.grid.resolveKnockback(victim.gridPos, pushDir);
        if (slideKb.moved) {
          victim.gridPos = slideKb.newCell;
          await victim.tweenToCell(slideKb.newCell, 100);
          this._emitFloat(victim.mesh.position.clone(), 'ICE SLIDE!', 'shield');
        }
      }
      if (kb.ledgeDrop) {
        const pos = victim.mesh.position.clone();
        const dropTiers = kb.dropTiers ?? 1;
        const protectedByBoots =
          victim.data.faction === Faction.RADIANT && this.hasRelic('grapple_boots') && dropTiers <= 2;
        if (protectedByBoots) {
          this._emitFloat(pos, 'GRAPPLE SAFE', 'shield');
          this._log(`${victim.data.name}'s Grapple Boots negate fall damage!`, 'player');
        } else {
          const dmgAmount = dropTiers >= 2 ? Math.max(2, dropTiers) : 2;
          const fallDmg = victim.takeDamage(dmgAmount, true);
          if (dropTiers >= 2) victim.at += 15;
          if (this.onShake) this.onShake(0.16, 120);
          soundManager.playMelee();
          this._emitFloat(pos, `-${fallDmg} FALL`, 'crit');
          this._log(`Ledge drop! ${victim.data.name} takes +${fallDmg} fall DMG.`, 'player');
        }
      }
      if (!victim.isDead() && this.getLingeringZoneAt(victim.gridPos.x, victim.gridPos.y)) {
        this._tickLingeringZonesForUnit(victim);
      }
    }
  }

  async _resolveAttack(attacker, defender, mod = {}) {
    const isNav3D = Boolean(this.grid?.isNavWorld3D);
    const distMeters = isNav3D && attacker.mesh?.position && defender.mesh?.position
      ? Math.hypot(attacker.mesh.position.x - defender.mesh.position.x, attacker.mesh.position.z - defender.mesh.position.z)
      : null;
    const dist = isNav3D
      ? (attacker === defender ? 0 : Math.max(1, Math.round((distMeters ?? 2) / 2.0)))
      : (Math.abs(attacker.gridPos.x - defender.gridPos.x) + Math.abs(attacker.gridPos.y - defender.gridPos.y));
    if (attacker !== defender) {
      attacker.faceTarget(defender);
      attacker.playAttackLunge(defender.mesh.position);
    }
    if (this.vfx && attacker !== defender && !mod.skipProjectile) {
      const boltColor = attacker.data.faction === Faction.RADIANT ? 0x38bdf8 : 0xe879f9;
      if ((isNav3D ? distMeters > 2.65 : dist > 1) || mod.isProjectile) {
        soundManager.playBolt();
        await this.vfx.spawnProjectile(attacker.mesh.position.clone(), defender.mesh.position.clone(), boltColor, 46);
      } else {
        soundManager.playMelee();
        const hitPos = isNav3D ? defender.mesh.position.clone() : this.grid.gridToWorld(defender.gridPos.x, defender.gridPos.y, 0);
        this.vfx.spawnShockwave(hitPos, boltColor, 1.0, 0.25);
      }
    }

    const cover = isNav3D
      ? this.grid.getCoverAgainst3D(attacker.mesh.position, defender.mesh.position)
      : this.grid.getCoverAgainst(attacker.gridPos, defender.gridPos);
    const waveScale = getWaveScaling(this.wave);
    const isEnemyAttacker = attacker.data.faction === Faction.MAGITECH_AI && !this.damageLabMode;
    const isMelee = isNav3D
      ? (!mod.isProjectile && (distMeters ?? 0) <= 2.65 && Math.abs((attacker.mesh.position.y ?? 0) - (defender.mesh.position.y ?? 0)) <= 2.2)
      : (dist <= 1 && !mod.isProjectile);
    const smokeBlocked = !isMelee && (
      isNav3D
        ? !this.grid.hasLineOfSight3D(attacker.mesh.position, defender.mesh.position, this.hazardZones)
        : this.isRangedLineBlockedBySmoke(attacker.gridPos, defender.gridPos)
    );
    const aElev = isNav3D
      ? Math.round(Math.max(0, (attacker.mesh?.position?.y ?? 0.9) - 0.9) / 2.0)
      : this.grid.getElevation(attacker.gridPos.x, attacker.gridPos.y);
    const dElev = isNav3D
      ? Math.round(Math.max(0, (defender.mesh?.position?.y ?? 0.9) - 0.9) / 2.0)
      : this.grid.getElevation(defender.gridPos.x, defender.gridPos.y);
    const context = {
      cover,
      isFlanked: cover === CoverType.NONE,
      isMelee,
      smokeBlocked,
      nonMagePenalty: Boolean(mod.nonMagePenalty),
      coatingElement: attacker.activeWeaponCoating?.element || null,
      isReactionShot: Boolean(mod.isReactionShot),
      isSecondarySplash: Boolean(mod.isSecondarySplash),
      hasAtCritBonus: Boolean(attacker.hasAtCritBonus),
      attackerElevation: aElev,
      defenderElevation: dElev,
      distance: dist,
      waveDmgMult: isEnemyAttacker ? waveScale.dmgMult : 1.0,
      forcedRoll: this.damageLabMode ? this.damageLabConfig.forcedRoll : null
    };
    attacker.hasAtCritBonus = false; // Consumed on first attack

    const isDropStrike = Boolean(attacker._justDropped && isMelee);
    attacker._justDropped = false;
    let effectiveMod = isDropStrike ? { ...mod, flatBonusDamage: (mod.flatBonusDamage || 0) + 1 } : { ...mod };
    if (isEnemyAttacker && waveScale.singleStatusCap && effectiveMod.armorShred > 0 && effectiveMod.applyStatus) {
      effectiveMod.armorShred = 0; // Wave 1: 1 debuff rider per skill
    }
    let result = resolveAttack(attacker, defender, effectiveMod, context, this.rng);
    const bypassMissGraze = !(this.damageLabMode && this.damageLabConfig.forcedRoll);
    if (bypassMissGraze && (result.outcome === 'MISS' || result.outcome === 'GRAZE')) {
      const split = result.preview.normalSplit;
      result = {
        ...result,
        outcome: 'HIT',
        isCrit: false,
        isGraze: false,
        totalDamage: split.totalDamage,
        shieldDamage: split.shieldDamage,
        hpDamage: split.hpDamage,
        armorShred: result.preview.armorShred,
        poiseDamage: result.preview.poiseDamage || 1,
        atDelay: 0,
        grazeStripShield: 0,
        consumedShocked: result.preview.shockedBonus > 0
      };
    }

    const { arc, deltaDeg } = classifyAttackArc(attacker, defender);
    const blockPct = bypassMissGraze
      ? getDirectionalBlockPct(attacker, defender, {
        ignoreBlock: Boolean(effectiveMod.ignoreBlock),
        maxBlock: effectiveMod.maxBlock
      })
      : 0;
    const isFullBlock = blockPct >= 0.999;

    if (blockPct > 0 && bypassMissGraze) {
      const blockedShield = Math.round(result.shieldDamage * (1 - blockPct));
      const blockedHp = Math.round(result.hpDamage * (1 - blockPct));
      result = {
        ...result,
        blockPct,
        arc,
        deltaDeg,
        shieldDamage: blockedShield,
        hpDamage: blockedHp,
        totalDamage: blockedShield + blockedHp
      };
    } else {
      result.blockPct = blockPct;
      result.arc = arc;
      result.deltaDeg = deltaDeg;
    }

    const defPos = defender.mesh.position.clone();
    const atkName = mod.name || (mod.isReactionShot ? 'Overwatch Shot' : dist <= 1 ? 'Melee Strike' : 'Ranged Shot');

    const recordAttackReport = () => {
      this.lastAttackReport = { attacker, defender, skill: effectiveMod, result, context };
      this.onAttackResolved?.(this.lastAttackReport);
    };

    if (result.outcome === 'MISS') {
      soundManager.playMiss();
      this._emitFloat(defPos, 'MISS', 'miss');
      this._log(`${attacker.data.name}'s ${atkName} misses ${defender.data.name} (${result.preview.hitChance}% hit).`, 'miss');
      recordAttackReport();
      return false;
    }

    if (attacker.data.faction === Faction.RADIANT) {
      const odGain = isFullBlock
        ? 5
        : mod.isReactionShot
        ? 15
        : result.isCrit || arc === 'REAR' || arc === 'FLANK' || context.isFlanked
        ? 20
        : 12;
      attacker.gainOverdrive(odGain);
      attacker.gainFocus(1);
    }

    const hadShield = defender.shield > 0;
    if (result.armorShred > 0 && !isFullBlock) defender.shredArmor(result.armorShred);
    if (result.consumedShocked) defender.removeStatus(StatusType.SHOCKED);

    if (isFullBlock) {
      this.vfx?.spawnShieldHexFlash?.(defPos);
    } else {
      defender.applyResolvedDamage(result.shieldDamage, result.hpDamage);
      if (result.grazeStripShield > 0 && defender.shield > 0) {
        defender.shield = Math.max(0, defender.shield - result.grazeStripShield);
      }
      if (hadShield && defender.shield === 0) soundManager.playShieldBreak();
      if (result.isCrit) {
        soundManager.playCrit();
        if (this.onShake) this.onShake(0.18, 120);
      }
    }

    const pushAt = (result.atDelay || 0) + (effectiveMod.atDelayTarget || 0);
    if (pushAt > 0 && !defender.isDead()) {
      const defEntry = this.timeline.find((e) => e.kind === 'unit' && e.ref === defender);
      if (defEntry) defEntry.at += pushAt;
    }

    // Shatter Rounds relic: Radiant basic attacks crack adjacent Full Cover near target
    if (attacker.data.faction === Faction.RADIANT && this.hasRelic('shatter_rounds') && !mod.effectType) {
      for (const d of [
        { x: 1, y: 0 },
        { x: -1, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: -1 }
      ]) {
        if (this.grid.shatterCoverAt(defender.gridPos.x + d.x, defender.gridPos.y + d.y)) {
          this._log('Shatter Rounds cracks Full Cover into Half Cover!', 'player');
          this.syncCoverAnchors();
          break;
        }
      }
    }

    const details = [];
    if (isFullBlock) {
      details.push('100% BLOCK');
    } else {
      if (blockPct > 0) details.push(`${Math.round(blockPct * 100)}% Block`);
      if (result.shieldDamage > 0 && result.hpDamage > 0) {
        details.push(`${result.shieldDamage} Shield, ${result.hpDamage} HP`);
      } else if (result.shieldDamage > 0) {
        details.push(`${result.shieldDamage} Shield`);
      } else {
        details.push(`${result.hpDamage} HP`);
      }
    }
    if (result.grazeStripShield > 0) details.push(`-${result.grazeStripShield} Shield`);
    if (result.armorShred > 0 && !isFullBlock) details.push(`-${result.armorShred} Armor`);
    if (pushAt > 0) details.push(`+${pushAt} AT Delay`);
    if (!isFullBlock && !result.isGraze && !defender.isDead() && effectiveMod.applyStatus) {
      defender.addStatus(effectiveMod.applyStatus, effectiveMod.statusDuration ?? 1, effectiveMod.statusMagnitude ?? 0, attacker, this.rng);
      details.push(`+${effectiveMod.applyStatus}`);
    }

    const atkStats = result.preview?.attackerStats;
    const cat = atkStats?.catalyst;
    if (!isFullBlock && !result.isGraze && cat && !defender.isDead()) {
      if (!effectiveMod.applyStatus && cat.applyStatus) {
        defender.addStatus(cat.applyStatus, cat.statusDuration ?? 1, 2, attacker, this.rng);
        details.push(`+${cat.applyStatus}`);
      }
      const volAmt = (cat.volatilityDelta || 0) + (atkStats.offHand?.volatilityBonus || 0);
      if (volAmt > 0 && !effectiveMod.effectType) {
        await this.addTileVolatility(defender.gridPos.x, defender.gridPos.y, volAmt, attacker, cat.element);
      }
    }

    // Posture Damage ALWAYS applies even on 100% Block
    let poiseBroke = false;
    const effPoise = Math.max(isFullBlock ? 1 : 0, result.poiseDamage || 0);
    if (!defender.isDead() && effPoise > 0) {
      const pRes = defender.takePoiseDamage(effPoise);
      details.push(`${pRes.posture ?? effPoise} Posture`);
      poiseBroke = pRes.broke;
    }

    if (isFullBlock && !poiseBroke && !defender.isDead() && !attacker.isDead()) {
      const braced = Boolean(
        defender.coverState?.isBraced ||
        defender.hasStatus(StatusType.BRACED) ||
        defender.hasStatus(StatusType.AEGIS_STANCE)
      );
      const canRiposte = defender.hasStatus(StatusType.AEGIS_STANCE) || defender.data.counterTrait || defender.data.riposteTrait;
      if (braced && (defender.reactionCharges ?? 0) > 0 && canRiposte) {
        defender.reactionCharges -= 1;
        const cDmg = attacker.takeDamage(Math.max(1, Math.round((defender.data.baseDamage || 2) * 0.5)));
        this._emitFloat(attacker.mesh.position.clone(), `-${cDmg} COUNTER`, 'crit');
        this._log(`${defender.data.name} spends 1 RXN to counter ${attacker.data.name} (${cDmg} DMG)!`, 'enemy');
      } else if (braced && effectiveMod.focusFrictionOnFullBlock && (attacker.focus ?? 0) > 0) {
        attacker.focus -= 1;
        this._log(`${attacker.data.name} suffers -1 Focus firing head-on into braced 100% block.`, 'system');
      }
    }

    this._emitFloat(
      defPos,
      isFullBlock ? 'BLOCKED!' : result.isCrit ? `CRIT -${result.totalDamage}!` : `-${result.totalDamage}`,
      isFullBlock ? 'shield' : result.isCrit ? 'crit' : 'damage'
    );
    this._log(
      `${attacker.data.name}'s ${atkName} ${result.isCrit ? 'CRIT-strikes' : isFullBlock ? 'clangs against' : 'strikes'} ${defender.data.name} [${arc}] for ${result.totalDamage} DMG (${details.join(', ')}).`,
      result.isCrit ? 'crit' : (attacker.data.faction === Faction.RADIANT ? 'player' : 'enemy')
    );

    if (defender.triggeredMiracleLastHit) {
      this._emitFloat(defPos, 'MIRACLE CONDUIT!', 'heal');
      this._log(`${defender.data.name}'s Miracle Conduit prevents defeat (1 HP + Radiant Shield)!`, 'player');
    }

    if (poiseBroke && !defender.isDead()) {
      attacker.gainOverdrive(25);
      attacker.gainFocus(1);
      soundManager.playCrit();
      if (this.onShake) this.onShake(0.18, 120);
      this._emitFloat(defPos, 'STAGGERED!', 'crit');
      this._log(`${defender.data.name}'s Posture BREAKS — STAGGERED (0% Block, 2.25× DMG)!`, 'crit');
    }

    if (
      ['MINI_BOSS', 'SUB_BOSS', 'APEX_BOSS'].includes(defender.threatTier) &&
      !defender.organBroken &&
      (poiseBroke || (result.isCrit && defender.hp < defender.maxHp * 0.6))
    ) {
      defender.organBroken = true;
      if (defender.mesh) this._emitFloat(defPos, 'ORGAN BROKEN!', 'crit');
      this._log(`Anatomical Break! ${defender.data.name}'s rare boss organ is exposed for carve drops!`, 'crit');
    }

    if (attacker.activeWeaponCoating && !mod.isSecondarySplash && (!mod.effectType || mod.effectType === EffectType.DAMAGE)) {
      const coating = attacker.activeWeaponCoating;
      if (coating.element === 'LIGHTNING') {
        const defCell = this.grid.getCell(defender.gridPos.x, defender.gridPos.y, defender.surfaceId);
        const defZone = this.getLingeringZoneAt(defender.gridPos.x, defender.gridPos.y);
        const conductive = Boolean(
          defCell?.isConduit ||
          defCell?.terrain === 'WATER' ||
          defZone?.kind === 'ELECTRIFIED' ||
          defZone?.kind === 'BLACK_ICE'
        );
        if (conductive) {
          const arcTarget = this.units.find(
            (u) =>
              !u.isDead() &&
              u !== defender &&
              u.data.faction !== attacker.data.faction &&
              (u.surfaceId || 'surface_0') === (defender.surfaceId || 'surface_0') &&
              Math.abs(u.gridPos.x - defender.gridPos.x) + Math.abs(u.gridPos.y - defender.gridPos.y) <= 2
          );
          if (arcTarget) {
            const arcDmg = Math.max(2, Math.round(result.totalDamage * 0.5));
            const dealtArc = arcTarget.takeDamage(arcDmg, false, true);
            if (!arcTarget.isDead()) arcTarget.addStatus(StatusType.SHOCKED, 1, 0, attacker, this.rng);
            if (arcTarget.mesh) this._emitFloat(arcTarget.mesh.position.clone(), `ARC -${dealtArc}`, 'crit');
            if (arcTarget.isDead()) this._recordEnemyKill(attacker, arcTarget);
            this._log(`Conductive Blade Oil arcs ${dealtArc} Lightning DMG to ${arcTarget.data.name}!`, 'player');
          }
        }
      } else if (coating.element === 'FIRE') {
        await this._igniteOilZoneAt(defender.gridPos.x, defender.gridPos.y, attacker);
      }
      coating.remainingAttacks -= 1;
      if (coating.remainingAttacks <= 0) {
        attacker.activeWeaponCoating = null;
      }
    } else if (effectiveMod.element === 'FIRE' || cat?.element === 'FIRE') {
      await this._igniteOilZoneAt(defender.gridPos.x, defender.gridPos.y, attacker);
    }

    if (result.isCrit && atkStats?.critElemPulse && !mod.isSecondarySplash) {
      const pulseElem = cat?.element || effectiveMod.element || 'ARCANE';
      const pulseDmg = Math.max(2, Math.round(3 * (atkStats.elemMult ?? 1)));
      if (this.vfx) {
        this.vfx.spawnShockwave(this.grid.gridToWorld(defender.gridPos.x, defender.gridPos.y, 0.1), 0xa855f7, 3.4, 0.5);
      }
      for (const adj of this.units) {
        if (adj.isDead() || adj.data.faction === attacker.data.faction) continue;
        if (Math.abs(adj.gridPos.x - defender.gridPos.x) <= 1 && Math.abs(adj.gridPos.y - defender.gridPos.y) <= 1) {
          const dealtPulse = adj.takeDamage(pulseDmg, false, true);
          adj.takePoiseDamage(2);
          if (adj.mesh) this._emitFloat(adj.mesh.position.clone(), `PULSE -${dealtPulse}`, 'crit');
          if (adj.isDead()) this._recordEnemyKill(attacker, adj);
        }
      }
      this._log(`Primordial Alloy CRIT triggers a 3×3 ${pulseElem} Elemental Pulse!`, 'crit');
      await this.addTileVolatility(defender.gridPos.x, defender.gridPos.y, 40, attacker, pulseElem);
    }

    if (defender.isDead()) {
      this._log(`${defender.data.name} is defeated by ${attacker.data.name}!`, 'kill');
      this._recordEnemyKill(attacker, defender);
      if (effectiveMod.refundApOnKill && !attacker.isDead()) {
        attacker.ap = 2;
        attacker.canAct = true;
        attacker.canMove = true;
        if (attacker.mesh) this._emitFloat(attacker.mesh.position.clone(), 'REAPER CHAIN!', 'crit');
        this._log(`${attacker.data.name}'s Reaper Cleave refunds +1 AP & Move!`, 'player');
      }
    }

    if (this.damageLabMode && this.damageLabConfig.autoHealDummies && defender.isDummy) {
      defender.applyStatUpdate({
        resetHp: true,
        shield: defender._labTargetShield ?? defender.data.startingShield ?? 0
      });
    }

    recordAttackReport();

    if (!defender.isDead() && dist === 1 && defender.hasStatus(StatusType.AEGIS_STANCE)) {
      defender.removeStatus(StatusType.AEGIS_STANCE);
      const atkPos = attacker.mesh.position.clone();
      const counterMeleeId = defender.getBasicMeleeId ? defender.getBasicMeleeId() : defender.data.basicMelee;
      const counterBase = BASIC_ATTACKS[counterMeleeId]?.baseDamageOverride ?? defender.data.baseDamage;
      const counterDmg = attacker.takeDamage(counterBase, false);
      this._emitFloat(atkPos, `-${counterDmg} COUNTER`, 'crit');
      this._log(`${defender.data.name} auto-counters ${attacker.data.name} for ${counterDmg} DMG!`, 'player');
      if (attacker.isDead()) {
        this._log(`${attacker.data.name} is defeated by ${defender.data.name}'s counter!`, 'kill');
      }
    }
    return true;
  }

  async _igniteOilZoneAt(x, y, sourceUnit = null) {
    let ignited = false;
    for (const zone of this.lingeringZones) {
      if (zone.kind === 'OIL' && zone.cells.some((c) => c.x === x && c.y === y)) {
        zone.kind = 'WILDFIRE';
        zone.tickDamage = Math.max(3, zone.tickDamage || 0);
        zone.turnsRemaining = Math.max(3, zone.turnsRemaining);
        zone.applyStatus = StatusType.BURNING;
        this._disposeLingeringZoneVisual(zone);
        Object.assign(zone, this._createLingeringZoneVisual('WILDFIRE', zone.cells));
        ignited = true;
        for (const c of zone.cells) {
          const u = this.grid.getOccupant(c.x, c.y, sourceUnit?.surfaceId || 'surface_0');
          if (u && !u.isDead()) {
            const dmg = u.takeDamage(3, false, true);
            if (!u.isDead()) u.addStatus(StatusType.BURNING, 1, 2, sourceUnit, this.rng);
            if (u.mesh) this._emitFloat(u.mesh.position.clone(), `-${dmg} WILDFIRE!`, 'crit');
          }
        }
      }
    }
    if (ignited) {
      this._log(`WILDFIRE! Flammable Oil ignites (+35 Volatility)!`, 'rift');
      await this.addTileVolatility(x, y, 35, sourceUnit, 'FIRE');
    }
    return ignited;
  }

  _recordEnemyKill(attacker, victim) {
    if (!victim || victim.isDummy || victim.data.faction !== Faction.MAGITECH_AI) return;
    if (victim._countedDead) return;
    victim._countedDead = true;
    attacker?.gainOverdrive?.(20);
    attacker?.gainFocus?.(1);
    this.missionStats.enemiesKilled += 1;
    const arch = victim.data.archetype;
    if (arch && !this.missionStats.bossesDefeated.includes(arch)) {
      const isBossPod = this.pods.some((p) => p.role === 'ANTECHAMBER' && p.enemies.includes(victim));
      if (isBossPod || arch === 'archon_vessel') {
        this.missionStats.bossesDefeated.push(arch);
      }
    }
    if (!this.damageLabMode) {
      const drops = rollEnemyDrops(victim, this.rng, { organBroken: Boolean(victim.organBroken) });
      if (drops.length > 0) {
        this.spawnLootCacheAt(victim.gridPos.x, victim.gridPos.y, drops, victim.threatTier, {
          surfaceId: victim.surfaceId || 'surface_0'
        });
        const label = drops.map((d) => `${d.count}× ${getItemDef(d.itemId)?.name || d.itemId}`).join(', ');
        this._log(`${victim.data.name} drops Loot Cache: ${label}.`, 'player');
      }
    }
  }

  toggleFoW() {
    this.fowDisabled = !this.fowDisabled;
    this.grid.setFogEnabled(!this.fowDisabled);
    this._refreshVisibility();
    this._notifyHud();
    return this.fowDisabled;
  }

  _refreshVisibility() {
    if (this.fowDisabled || !this.grid?.fogEnabled) {
      for (const u of this.units) {
        if (!u.isDead()) u.setVisibleInFoW(true);
      }
      this.onVisibilityChanged?.();
      return;
    }

    const players = this.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    this.grid.recomputeVisibility(players);
    for (const u of this.units) {
      if (u.data.faction === Faction.MAGITECH_AI && !u.isDead()) {
        const visible = u.inCombat || (
          this.grid.isNavWorld3D
            ? this.grid.isWorldPosVisible(u.mesh.position)
            : this.grid.isCellVisible(u.gridPos.x, u.gridPos.y)
        );
        u.setVisibleInFoW(visible);
      }
    }
    this.onVisibilityChanged?.();
  }

  _findTriggeredWatcher(movingUnit) {
    const sup = movingUnit.getStatus(StatusType.SUPPRESSED);
    if (sup && sup.sourceUnit && !sup.sourceUnit.isDead()) {
      movingUnit.removeStatus(StatusType.SUPPRESSED);
      sup.sourceUnit.suppressingTarget = null;
      return sup.sourceUnit;
    }
    return this.units.find((u) => {
      if (u.isDead() || (u.reactionCharges ?? 1) <= 0) return false;
      if (!u.isOverwatching && !u.overwatchCone) return false;
      if (u.data.faction === movingUnit.data.faction) return false;
      if (u.isStaggered || u.hasStatus?.(StatusType.STAGGERED)) return false;

      if (u.overwatchCone && u.mesh?.position && movingUnit.mesh?.position) {
        const oPos = u.overwatchCone.origin || u.mesh.position;
        const mPos = movingUnit.mesh.position;
        const distMeters = Math.hypot(mPos.x - oPos.x, mPos.z - oPos.z);
        if (distMeters > (u.overwatchCone.rangeMeters ?? 11.0)) return false;
        const bearing = normalizeDeg((Math.atan2(mPos.z - oPos.z, mPos.x - oPos.x) * 180) / Math.PI);
        if (angleDiffDeg(u.overwatchCone.aimAngleDeg ?? 0, bearing) > (u.overwatchCone.halfAngleDeg ?? 40)) return false;
        if (isSegmentBlockedByCoverOrSmoke(oPos, mPos, this.grid, this.hazardZones)) return false;
        return true;
      }

      const range = u.data.attackRange + (u.getEffectiveRangeBonus ? u.getEffectiveRangeBonus() : 0);
      return (
        Math.hypot(u.gridPos.x - movingUnit.gridPos.x, u.gridPos.y - movingUnit.gridPos.y) <= range &&
        this.grid.hasLineOfSight(u.gridPos, movingUnit.gridPos)
      );
    }) ?? null;
  }

  async _runEnemyTurn(unit) {
    if (unit.isDummy || this.damageLabMode) {
      await this.executeAction(unit, { type: 'wait' });
      return;
    }
    let endedTurn = false;
    while (!unit.isDead() && unit.ap > 0 && this.activeUnit === unit && this.state !== CombatState.BATTLE_END) {
      const action = this.enemyAI.chooseAction(unit, this.units, this.grid);
      const before = {
        ap: unit.ap,
        canMove: unit.canMove,
        hasMovedThisTurn: unit.hasMovedThisTurn,
        canAct: unit.canAct,
        turnActionDelay: unit.turnActionDelay,
        hasZeroApAvailable: unit.hasZeroApAvailable,
        x: unit.gridPos.x,
        y: unit.gridPos.y,
        wx: unit.mesh?.position?.x ?? 0,
        wz: unit.mesh?.position?.z ?? 0
      };
      await this.executeAction(unit, action);
      if (this.activeUnit !== unit) {
        endedTurn = true;
        break;
      }
      const madeProgress =
        unit.ap !== before.ap ||
        unit.canMove !== before.canMove ||
        unit.hasMovedThisTurn !== before.hasMovedThisTurn ||
        unit.canAct !== before.canAct ||
        unit.turnActionDelay !== before.turnActionDelay ||
        unit.hasZeroApAvailable !== before.hasZeroApAvailable ||
        unit.gridPos.x !== before.x ||
        unit.gridPos.y !== before.y ||
        Math.hypot((unit.mesh?.position?.x ?? 0) - before.wx, (unit.mesh?.position?.z ?? 0) - before.wz) >= 0.2;
      if (!madeProgress && !unit.isDead() && unit.ap > 0 && this.state !== CombatState.BATTLE_END) {
        this._log(`${unit.data.name}'s ${action.type || 'unknown'} action made no progress; ending its turn.`, 'system');
        unit.canMove = false;
        unit.hasMovedThisTurn = true;
        unit.canAct = false;
        unit.ap = 0;
        endedTurn = true;
        this.endActiveUnitTurn();
        break;
      }
      if (action.type === 'wait') {
        endedTurn = true;
        break;
      }
      if (!unit.isDead() && unit.ap > 0 && this.state !== CombatState.BATTLE_END) {
        await sleep(enemyActionPauseMs(action));
      }
    }
    if (!endedTurn && !unit.isDead() && this.activeUnit === unit && unit.ap <= 0 && !unit.hasMovedThisTurn && this.state !== CombatState.BATTLE_END) {
      unit.hasMovedThisTurn = true;
      unit.canMove = false;
      this.endActiveUnitTurn();
    }
  }

  _finalizeMission(victory) {
    if (this.damageLabMode || !this.progression) return null;
    if (this.missionStats.rewardSummary) return this.missionStats.rewardSummary;
    const alliesDowned = this.units.filter((u) => u.data.faction === Faction.RADIANT && u.isDead()).length;
    const rewardSummary = this.progression.awardMissionRewards({
      victory,
      turnsTaken: Math.max(1, this._turnCounter),
      alliesDowned,
      enemiesKilled: this.missionStats.enemiesKilled,
      bossesDefeated: this.missionStats.bossesDefeated
    });
    if (victory) {
      this.sweepRoomLootCaches('Encounter Victory');
      rewardSummary.bankedLoot = this.progression.bankExpeditionPouch(this.expeditionPouch);
      this.pendingOverflowQueue = [];
      this.expeditionPouch = createEmptyPouch();
    } else {
      rewardSummary.wipeSummary = this.progression.applySquadWipe(this.expeditionPouch, this.extractionMode, {
        roomType: this.roomType,
        wave: this.wave,
        factionId: this.activeFloorFaction
      });
    }
    this.missionStats.rewardSummary = rewardSummary;
    this.onMissionCompleted?.(rewardSummary);
    return rewardSummary;
  }

  _checkBattleEnd() {
    if (this.damageLabMode) return false;

    const playersAlive = this.units.some((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    if (!playersAlive) {
      this.state = CombatState.BATTLE_END;
      this.winner = Faction.MAGITECH_AI;
      for (const u of this.units) u.setActiveHighlight(false);
      const rewardSummary = this._finalizeMission(false);
      this._notifyHud({
        winner: Faction.MAGITECH_AI,
        wave: this.wave,
        maxWaves: this.maxWaves,
        rewardSummary
      });
      return true;
    }

    const activeEnemiesAlive = this.pods.some(
      (p) => p.activated && p.enemies.some((e) => !e.isDead())
    );
    const anyEnemiesAlive = this.units.some((u) => u.data.faction === Faction.MAGITECH_AI && !u.isDead());

    if (!anyEnemiesAlive) {
      this.sweepRoomLootCaches('Encounter Victory');
      this.state = CombatState.BATTLE_END;
      this.winner = Faction.RADIANT;
      for (const u of this.units) u.setActiveHighlight(false);
      const rewardSummary = this._finalizeMission(true);
      this._notifyHud({
        winner: Faction.RADIANT,
        wave: this.wave,
        maxWaves: this.maxWaves,
        rewardSummary
      });
      return true;
    }

    if (!activeEnemiesAlive && anyEnemiesAlive && this.onEncounterCleared) {
      for (const u of this.units) {
        u.setActiveHighlight(false);
        this.grid.setOccupant(u.gridPos.x, u.gridPos.y, null);
      }
      const clearedRoomIds = this.pods
        .filter((p) => p.activated && p.enemies.every((e) => e.isDead()) && p.roomId !== undefined)
        .map((p) => p.roomId);
      if (this.dungeonFloor && this.dungeonState) {
        for (const rid of clearedRoomIds) {
          const rm = this.dungeonFloor.rooms.find((r) => r.id === rid);
          if (rm?.terminal && !rm.terminal.unlocked) {
            rm.terminal.unlocked = true;
            const ped = this.dungeonState.terminalMeshes.get(rid);
            if (ped) ped.material.opacity = 0.9;
          }
        }
      }
      this.sweepRoomLootCaches('Room Cleared');
      this.timeline = [];
      this.activeUnit = null;
      this._log('Room cleared! Returning to Free Roam.', 'player');
      this.onEncounterCleared(clearedRoomIds);
      return true;
    }
    return false;
  }

  claimTerminal(room, leaderUnit) {
    if (!room?.terminal || !room.terminal.unlocked || room.terminal.claimed || !this.dungeonState) return null;
    room.terminal.claimed = true;
    const ped = this.dungeonState.terminalMeshes?.get?.(room.id);
    if (ped) ped.material.opacity = 0.15;
    if (room.terminal.mesh) room.terminal.mesh.visible = false;
    if (room.terminal.ringMesh?.material) room.terminal.ringMesh.material.opacity = 0.18;

    const pos = leaderUnit?.mesh?.position?.clone()
      || (room.terminal.pos ? new THREE.Vector3(room.terminal.pos.x, (room.terminal.pos.y ?? 0) + 1.2, room.terminal.pos.z) : null)
      || this.grid.gridToWorld(room.terminal.x ?? 0, room.terminal.y ?? 0, 1);

    if (room.terminal.kind === 'KEY') {
      this.dungeonState.keys += 1;
      const req = this.dungeonState.requiredKeys ?? 2;
      this.updateSealState();
      this._emitFloat(pos, `+1 KEY (${this.dungeonState.keys}/${req})`, 'crit');
      this._log(`Aether Key claimed (${this.dungeonState.keys}/${req})!`, 'player');
      return 'key';
    }

    const bType = room.terminal.bonusType;
    if (bType === 'aether_reliquary') {
      for (const u of this.units) {
        if (u.data.faction === Faction.RADIANT) {
          u.hp = u.maxHp;
          if (u.mesh) u.mesh.visible = true;
        }
      }
      this._emitFloat(pos, 'FULL SQUAD HEAL!', 'heal');
      this._log('Aether Reliquary: Full Squad Heal & Revive!', 'player');
    } else if (bType === 'chrono_spire') {
      this.dungeonState.hasteNextCombat = true;
      this._emitFloat(pos, 'HASTE BLESSING!', 'shield');
      this._log('Chrono Spire: Squad gains -15 AT delay next combat!', 'player');
    } else {
      this.dungeonState.armorBonus += 1;
      for (const u of this.units) {
        if (u.data.faction === Faction.RADIANT && !u.isDead()) u.armor += 1;
      }
      this._emitFloat(pos, '+1 SQUAD ARMOR!', 'shield');
      this._log('Forge Cache: +1 Armor to all Radiant units!', 'player');
    }

    if (!this.damageLabMode) {
      const chestItems = rollPrecursorSupplyChest(this.activeFloorFaction, this.rng);
      if (chestItems.length > 0) {
        this.depositLootToPouch(chestItems, 'Precursor Supply Chest');
        const chestText = chestItems.map((it) => `${it.count}× ${getItemDef(it.itemId)?.name || it.itemId}`).join(', ');
        this._log(`Precursor Supply Chest looted: ${chestText}.`, 'player');
      }
    }
    return bType;
  }

  updateSealState() {
    if (!this.dungeonFloor || !this.dungeonState) return;
    const keys = this.dungeonState.keys;
    const required = this.dungeonState.requiredKeys ?? 2;
    const { sealMat } = this.dungeonState;

    if (this.grid?.isNavWorld3D) {
      if (keys >= required) {
        this.dungeonState.sealBroken = true;
        for (const se of this.dungeonState.sealEdges || []) {
          se.sealed = false;
          if (se.gateMesh) se.gateMesh.visible = false;
        }
        const antePod = this.pods.find((p) => p.role === 'ANTECHAMBER');
        if (antePod && !antePod.shattered) {
          antePod.shattered = true;
          for (const e of antePod.enemies) {
            e.armor = Math.max(0, e.armor - 2);
            e.shield = 0;
          }
        }
        this._log(`${keys}/${required} Keys claimed! Extraction Aether Seal SHATTERED — proceed to EXIT!`, 'player');
      } else {
        if (sealMat) {
          sealMat.color?.setHex?.(0xf59e0b);
          sealMat.opacity = 0.42;
        }
        this._log(`Aether Key (${keys}/${required}) claimed — retrieve remaining Key(s) to break Extraction Seal!`, 'system');
      }
      return;
    }

    if (keys === 1) {
      sealMat.color.setHex(0xf59e0b);
      sealMat.opacity = 0.28;
      for (const sc of this.dungeonFloor.sealCells || []) {
        this.grid.cells[sc.x][sc.y].cover = CoverType.NONE;
      }
      this.grid._rebuildCoverInstances();
      this._log('Aether Seal unlocked (Amber)! Antechamber remains Fortified.', 'system');
    } else if (keys >= 2) {
      sealMat.color.setHex(0x38bdf8);
      sealMat.opacity = 0.18;
      for (const sc of this.dungeonFloor.sealCells || []) {
        this.grid.cells[sc.x][sc.y].cover = CoverType.NONE;
      }
      this.grid._rebuildCoverInstances();

      const antePod = this.pods.find((p) => p.role === 'ANTECHAMBER');
      if (antePod && !antePod.shattered) {
        antePod.shattered = true;
        for (const e of antePod.enemies) {
          e.armor = Math.max(0, e.armor - 2);
          e.shield = 0;
        }
      }
      this._log('2 Keys claimed! Antechamber fortification SHATTERED (Cyan)!', 'player');
    }
  }

  checkFreeRoamWorldInteractions(leaderUnit) {
    if (!this.grid?.isNavWorld3D || !leaderUnit?.mesh?.position || !this.dungeonState) {
      return { claimedAny: false, reachedExit: false };
    }
    const lp = leaderUnit.mesh.position;
    const lFootY = Math.max(0, lp.y - 0.9);
    let claimedAny = false;

    for (const rm of this.dungeonFloor?.rooms || []) {
      const term = rm?.terminal;
      if (!term || !term.unlocked || term.claimed || !term.pos) continue;
      const dist = Math.hypot(lp.x - term.pos.x, lp.z - term.pos.z);
      const dy = Math.abs(lFootY - (term.pos.y ?? 0));
      if (dist <= 2.9 && dy <= 2.4) {
        this.claimTerminal(rm, leaderUnit);
        claimedAny = true;
      }
    }

    const adjCaches = this.getAdjacentLootCaches(leaderUnit);
    for (const cache of adjCaches) {
      this._collectLootCache(cache, leaderUnit, 'Field Loot');
    }

    const ex = this.dungeonState.exitPos;
    let reachedExit = false;
    if (ex && (this.dungeonState.sealBroken || (this.dungeonState.requiredKeys ?? 0) === 0)) {
      if (Math.hypot(lp.x - ex.x, lp.z - ex.z) <= 3.0 && Math.abs(lFootY - (ex.y ?? 0)) <= 2.4) {
        reachedExit = true;
      }
    }
    return { claimedAny, reachedExit };
  }

  activateMechanism(room, leaderUnit) {
    if (!room?.mechanism || room.mechanism.activated || !this.dungeonState) return;
    room.mechanism.activated = true;
    for (const bc of room.mechanism.bridgeCells) {
      this.grid.cells[bc.x][bc.y].isVoid = false;
    }
    const visuals = this.dungeonState.mechanismMeshes?.get(room.id);
    if (visuals) {
      visuals.plate.material.color.setHex(0x38bdf8);
      visuals.plate.material.opacity = 0.35;
      visuals.bridgeGroup.visible = true;
    }
    const pos = leaderUnit?.mesh?.position?.clone() || this.grid.gridToWorld(room.mechanism.plateX, room.mechanism.plateY, 1);
    this._emitFloat(pos, 'BRIDGE EXTENDED!', 'shield');
    this._log('Pressure Plate activated — Retractable Bridge extended!', 'player');
  }

  syncCoverAnchors() {
    this.coverAnchors = buildCoverAnchorNodesFromGrid(this.grid);
    if (this.grid) this.grid.coverAnchors = this.coverAnchors;
    return this.coverAnchors;
  }

  _disposeHazardZoneVisual(hz) {
    if (!hz) return;
    if (hz._mesh && this.grid?.vfxGroup) {
      this.grid.vfxGroup.remove(hz._mesh);
    }
    hz._geo?.dispose?.();
    hz._mat?.dispose?.();
    delete hz._mesh;
    delete hz._geo;
    delete hz._mat;
  }

  _createHazardZoneVisual(hz) {
    if (!this.grid?.vfxGroup) return null;
    const colors = {
      OIL: 0x78552b,
      WATER: 0x0ea5e9,
      SMOKE: 0x94a3b8,
      STEAM: 0xcbd5e1,
      FIRE: 0xf97316,
      WILDFIRE: 0xfb6a22,
      MOLTEN_SLAG: 0xf97316,
      ELECTRIFIED: 0x22d3ee,
      BLACK_ICE: 0x38bdf8,
      SCORCHED_EARTH: 0x57534e,
      ROUGH_TERRAIN: 0x78716c,
      MUD: 0x713f12,
      POISON: 0x84cc16,
      GAS: 0xa3e635
    };
    const color = colors[hz.element] ?? 0x38bdf8;
    const yOff = hz.layer === 'L2' ? 0.92 : 0.08;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: hz.layer === 'L2' ? 0.24 : 0.34,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    let geo;
    const group = new THREE.Group();
    if (hz.shape === 'CAPSULE_BEAM' && hz.endPoint) {
      const len = Math.max(0.5, Math.hypot(hz.endPoint.x - hz.origin.x, hz.endPoint.z - hz.origin.z));
      geo = new THREE.PlaneGeometry(len, hz.widthMeters || 1.6);
      const plane = new THREE.Mesh(geo, mat);
      plane.rotation.x = -Math.PI / 2;
      plane.rotation.z = -Math.atan2(hz.endPoint.z - hz.origin.z, hz.endPoint.x - hz.origin.x);
      plane.position.set(
        (hz.origin.x + hz.endPoint.x) * 0.5,
        (hz.origin.y ?? 0) + yOff,
        (hz.origin.z + hz.endPoint.z) * 0.5
      );
      group.add(plane);
    } else if (hz.shape === 'CONE_ARC') {
      const arcRad = ((hz.arcDeg || 60) * Math.PI) / 180;
      const aimRad = ((hz.aimAngleDeg || 0) * Math.PI) / 180;
      geo = new THREE.CircleGeometry(hz.radiusMeters || 3.5, 18, -aimRad - arcRad * 0.5, arcRad);
      const sector = new THREE.Mesh(geo, mat);
      sector.rotation.x = -Math.PI / 2;
      sector.position.set(hz.origin.x, (hz.origin.y ?? 0) + yOff, hz.origin.z);
      group.add(sector);
    } else {
      geo = new THREE.CircleGeometry(hz.radiusMeters || 2.6, 24);
      const disc = new THREE.Mesh(geo, mat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(hz.origin.x, (hz.origin.y ?? 0) + yOff, hz.origin.z);
      group.add(disc);
    }

    this.grid.vfxGroup.add(group);
    hz._mesh = group;
    hz._geo = geo;
    hz._mat = mat;
    return group;
  }

  async spawnHazardZone(spec = {}) {
    if (!this.hazardZones) this.hazardZones = [];
    const hz = createHazardZoneContract(spec);
    const sourceUnit = hz.sourceUnitId ? this.units.find((u) => u.id === hz.sourceUnitId) : null;

    // Evaluate continuous L0/L2 reactions & accumulate Volatility
    for (let i = this.hazardZones.length - 1; i >= 0; i--) {
      const ex = this.hazardZones[i];
      if (!ex || !doHazardZonesOverlap(hz, ex)) continue;
      const a = hz.element;
      const b = ex.element;
      const pair = new Set([a, b]);
      const isFire = pair.has('FIRE') || pair.has('WILDFIRE') || pair.has('MOLTEN_SLAG');

      if (isFire && (pair.has('OIL') || pair.has('GAS'))) {
        ex.element = 'WILDFIRE';
        ex.volatility = (ex.volatility || 0) + 45;
        ex.turnsRemaining = Math.max(3, ex.turnsRemaining);
        hz.volatility = Math.max(hz.volatility, ex.volatility);
        sourceUnit?.gainOverdrive?.(20);
        if (ex.sourceUnitId && ex.sourceUnitId !== sourceUnit?.id) {
          this.units.find((u) => u.id === ex.sourceUnitId)?.gainOverdrive?.(10);
        }
        this._log('WILDFIRE ignites across overlapping Oil/Gas (+45 Volatility)!', 'rift');
      } else if (pair.has('LIGHTNING') && (pair.has('WATER') || pair.has('STEAM'))) {
        ex.element = 'ELECTRIFIED';
        ex.volatility = (ex.volatility || 0) + 35;
        hz.volatility = Math.max(hz.volatility, ex.volatility);
        sourceUnit?.gainOverdrive?.(20);
        this._log('Storm surge ELECTRIFIES Water/Steam zone (+35 Volatility)!', 'rift');
      } else if (isFire && pair.has('WATER')) {
        hz.element = 'STEAM';
        hz.layer = 'L2';
        hz.volatility = (ex.volatility || 0) + (hz.volatility || 0) + 25;
        sourceUnit?.gainOverdrive?.(20);
        this._log('Boiling STEAM cloud obscures sightlines (+25 Volatility)!', 'rift');
      } else if (pair.has('ICE') && pair.has('WATER')) {
        ex.element = 'BLACK_ICE';
        ex.layer = 'L0';
        ex.volatility = (ex.volatility || 0) + 20;
        sourceUnit?.gainOverdrive?.(20);
      } else if (a !== 'SCORCHED_EARTH' && b !== 'SCORCHED_EARTH') {
        hz.volatility = Math.max(hz.volatility, (ex.volatility || 0) + (spec.volatility || 20));
      }

      if ((ex.volatility || 0) >= 100 || hz.volatility >= 100) {
        const rupture = await this.triggerVolatilityRupture(hz.origin, sourceUnit, hz.element);
        return { hazard: rupture.scorchedHazard || hz, ruptured: true };
      }
    }

    if (hz.volatility >= 100) {
      const rupture = await this.triggerVolatilityRupture(hz.origin, sourceUnit, hz.element);
      return { hazard: rupture.scorchedHazard || hz, ruptured: true };
    }

    this._createHazardZoneVisual(hz);
    this.hazardZones.push(hz);
    if (this.grid) this.grid.combatHazardZones = this.hazardZones;
    return { hazard: hz, ruptured: false };
  }

  async triggerVolatilityRupture(centerWorld, sourceUnit = null, element = 'FIRE') {
    const center = { x: centerWorld?.x ?? 0, y: centerWorld?.y ?? 0, z: centerWorld?.z ?? 0 };
    if (this.vfx?.spawnVolatilityRupture) {
      this.vfx.spawnVolatilityRupture(center, 5.5);
    } else if (this.vfx?.spawnShockwave) {
      this.vfx.spawnShockwave(new THREE.Vector3(center.x, center.y + 0.1, center.z), 0xf43f5e, 5.0, 0.6);
    }
    if (this.onShake) this.onShake(0.25, 160);

    sourceUnit?.gainOverdrive?.(20);
    const victims = queryContinuousCircleTargets(center, 5.5, this.units);
    for (const v of victims) {
      if (v.isDead()) continue;
      const dmg = v.takeDamage(12, true, true);
      const pRes = v.takePostureDamage ? v.takePostureDamage(50) : v.takePoiseDamage(2);
      if (pRes.broke) sourceUnit?.gainOverdrive?.(25);
      if (v.mesh) this._emitFloat(v.mesh.position.clone(), `RUPTURE -${dmg}`, 'crit');
    }

    // Break LOW cover and weaken HIGH cover near rupture core (+ collapse fragile bridges on NavWorld3D)
    if (this.grid?.isNavWorld3D) {
      this.grid.shatterObstaclesInRadius(center, 4.2);
      this._handleNav3DBridgeCollapse(center, 4.2);
    } else {
      const ts = this.grid?.tileSize || 2;
      const gx0 = Math.floor(center.x / ts);
      const gy0 = Math.floor(center.z / ts);
      for (let dx = -2; dx <= 2; dx++) {
        for (let dy = -2; dy <= 2; dy++) {
          const tx = gx0 + dx;
          const ty = gy0 + dy;
          if (!this.grid?.inBounds?.(tx, ty)) continue;
          if (Math.hypot(dx * ts, dy * ts) > 4.2) continue;
          const c = this.grid.cells[tx][ty];
          if (c.cover === CoverType.HALF) this.grid.destroyCoverAt(tx, ty);
          else if (c.cover === CoverType.FULL) this.grid.shatterCoverAt(tx, ty);
        }
      }
    }
    this.syncCoverAnchors();

    // Clear overlapping hazards on the rupture core
    for (let i = (this.hazardZones?.length || 0) - 1; i >= 0; i--) {
      const hz = this.hazardZones[i];
      if (!hz) continue;
      const dist = Math.hypot((hz.origin?.x ?? 0) - center.x, (hz.origin?.z ?? 0) - center.z);
      if (dist <= 4.5 + (hz.radiusMeters || 0) * 0.5) {
        this._disposeHazardZoneVisual(hz);
        this.hazardZones.splice(i, 1);
      }
    }

    const scorchedHazard = createHazardZoneContract({
      shape: 'CIRCLE',
      layer: 'L0',
      element: 'SCORCHED_EARTH',
      origin: center,
      radiusMeters: 3.8,
      volatility: 0,
      turnsRemaining: 3,
      sourceUnitId: sourceUnit?.id ?? null
    });
    this._createHazardZoneVisual(scorchedHazard);
    this.hazardZones.push(scorchedHazard);
    if (this.grid) this.grid.combatHazardZones = this.hazardZones;

    this._log(`VOLATILITY RUPTURE (100+) detonates (${element}) — Cover shattered & Scorched Earth left!`, 'rift');
    this._onElementalReactionOrRupture(sourceUnit);
    return { ruptured: true, scorchedHazard };
  }

  spawnLingeringZone({
    cells = [],
    turnsRemaining = 2,
    ownerId = null,
    ownerSide = 'PLAYER',
    kind = 'HAZARD',
    tickDamage = 2,
    healAmount = 2,
    applyStatus = null,
    destroysCoverOnCast = false
  }) {
    if (!cells.length) return;
    // Sunken Basin Hazard Pooling: flood connected sunken tiles up to 6 extra tiles
    const seenKeys = new Set(cells.map((c) => `${c.x},${c.y}`));
    const poolQueue = [];
    for (const c of cells) {
      if (this.grid.getElevation(c.x, c.y) === -1) poolQueue.push(c);
      for (const d of [
        { x: 1, y: 0 },
        { x: -1, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: -1 }
      ]) {
        const nx = c.x + d.x;
        const ny = c.y + d.y;
        const k = `${nx},${ny}`;
        if (this.grid.inBounds(nx, ny) && !seenKeys.has(k) && this.grid.getElevation(nx, ny) === -1) {
          seenKeys.add(k);
          poolQueue.push({ x: nx, y: ny });
        }
      }
    }
    const pooled = [];
    while (poolQueue.length > 0 && pooled.length < 6) {
      const cur = poolQueue.shift();
      if (!cells.some((c) => c.x === cur.x && c.y === cur.y)) {
        pooled.push(cur);
      }
      for (const d of [
        { x: 1, y: 0 },
        { x: -1, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: -1 }
      ]) {
        const nx = cur.x + d.x;
        const ny = cur.y + d.y;
        const k = `${nx},${ny}`;
        if (this.grid.inBounds(nx, ny) && !seenKeys.has(k) && this.grid.getElevation(nx, ny) === -1) {
          seenKeys.add(k);
          poolQueue.push({ x: nx, y: ny });
        }
      }
    }
    if (pooled.length > 0) {
      cells = [...cells, ...pooled];
      this._log(`Hazard pools across ${pooled.length} sunken basin tile${pooled.length === 1 ? '' : 's'}!`, 'rift');
    }

    if (destroysCoverOnCast) {
      let shatteredAny = false;
      let collapsedAny = false;
      for (const c of cells) {
        if (this.grid.shatterCoverAt(c.x, c.y)) shatteredAny = true;
        const collapsed = this.grid.collapseBridgeAt(c.x, c.y);
        if (collapsed) {
          collapsedAny = true;
          const fellUnit = collapsed.occupant;
          if (fellUnit && !fellUnit.isDead()) {
            const dropTiers = collapsed.dropTiers ?? 2;
            const safeBoots =
              fellUnit.data.faction === Faction.RADIANT && this.hasRelic('grapple_boots') && dropTiers <= 2;
            if (safeBoots) {
              this._emitFloat(fellUnit.mesh.position.clone(), 'GRAPPLE SAFE', 'shield');
            } else {
              const dmgAmount = Math.max(2, dropTiers);
              const fallDmg = fellUnit.takeDamage(dmgAmount, true);
              fellUnit.at += 15;
              this._emitFloat(fellUnit.mesh.position.clone(), `-${fallDmg} FALL`, 'crit');
            }
            if (collapsed.underIsVoid) {
              const safeCell = this._findNearestFreeCell(c, fellUnit.surfaceId || 'surface_0', collapsed.underElev);
              if (safeCell) {
                this.grid.setOccupant(c.x, c.y, null, fellUnit.surfaceId);
                this.grid.setOccupant(safeCell.x, safeCell.y, fellUnit, fellUnit.surfaceId);
                fellUnit.gridPos = { x: safeCell.x, y: safeCell.y };
              }
            }
            fellUnit.tweenToCell(fellUnit.gridPos, 180);
          }
        }
      }
      if (shatteredAny) this._log('Blast shatters Full Cover into Half Cover rubble!', 'system');
      if (collapsedAny) {
        soundManager.playBridgeCollapse();
        this._log('Fragile bridge collapses!', 'enemy');
      }
      this.syncCoverAnchors();
    }

    const overlapResult = this._resolveZoneOverlaps(kind, cells, ownerId);
    if (overlapResult.overrideKind) {
      kind = overlapResult.overrideKind;
      turnsRemaining = overlapResult.overrideTurns ?? turnsRemaining;
      tickDamage = overlapResult.overrideTickDamage ?? tickDamage;
      applyStatus = overlapResult.overrideStatus ?? applyStatus;
    }

    const zoneColors = {
      RIFT: 0xe879f9,
      WARD: 0x22c55e,
      MOLTEN_SLAG: 0xf97316,
      WILDFIRE: 0xfb6a22,
      TOXIC_MIRE: 0x22c55e,
      BLACK_ICE: 0x38bdf8,
      CONSECRATED: 0xfacc15,
      ELECTRIFIED: 0x06b6d4,
      OIL: 0x78552b,
      ACID: 0x84cc16,
      SMOKE_CLOUD: 0x94a3b8,
      HAZARD: 0x38bdf8
    };
    const colorHex = zoneColors[kind] ?? 0x38bdf8;
    const visual = this._createLingeringZoneVisual(kind, cells, colorHex);

    this.lingeringZones.push({
      id: `zone_${Date.now()}_${this.lingeringZones.length}`,
      cells,
      turnsRemaining,
      ownerId,
      ownerSide,
      kind,
      tickDamage,
      healAmount,
      applyStatus,
      ...visual
    });

    // Mirror continuous HazardZoneContract for debug overlay & L2 smoke occlusion
    if (this.hazardZones && cells.length > 0 && kind !== 'WARD' && kind !== 'CONSECRATED') {
      const ts = this.grid?.tileSize || 2;
      let sx = 0, sz = 0;
      for (const c of cells) {
        sx += (c.x + 0.5) * ts;
        sz += (c.y + 0.5) * ts;
      }
      const ox = sx / cells.length;
      const oz = sz / cells.length;
      let maxR = 1.6;
      for (const c of cells) {
        maxR = Math.max(maxR, Math.hypot((c.x + 0.5) * ts - ox, (c.y + 0.5) * ts - oz) + ts * 0.5);
      }
      const elemMap = { SMOKE_CLOUD: 'SMOKE', TOXIC_MIRE: 'POISON', MOLTEN_SLAG: 'FIRE' };
      const mappedElem = elemMap[kind] || kind;
      this.hazardZones.push(createHazardZoneContract({
        shape: 'CIRCLE',
        layer: (mappedElem === 'SMOKE' || mappedElem === 'STEAM') ? 'L2' : 'L0',
        element: mappedElem,
        origin: { x: ox, y: this.grid?.getElevationY?.(cells[0].x, cells[0].y) || 0, z: oz },
        radiusMeters: Math.min(5.0, maxR),
        volatility: kind === 'SCORCHED_EARTH' ? 0 : 25,
        turnsRemaining,
        sourceUnitId: ownerId
      }));
      if (this.grid) this.grid.combatHazardZones = this.hazardZones;
    }
  }

  _createLingeringZoneVisual(kind, cells, colorHex = null) {
    const worldPositions = cells.map((cell) => this.grid.gridToWorld(cell.x, cell.y));
    if (this.vfx?.createLingeringZoneVisual) {
      return { visual: this.vfx.createLingeringZoneVisual(kind, worldPositions, this.grid.tileSize) };
    }

    const zoneColors = {
      RIFT: 0xe879f9,
      WARD: 0x22c55e,
      MOLTEN_SLAG: 0xf97316,
      WILDFIRE: 0xfb6a22,
      TOXIC_MIRE: 0x22c55e,
      BLACK_ICE: 0x38bdf8,
      CONSECRATED: 0xfacc15,
      ELECTRIFIED: 0x06b6d4,
      OIL: 0x78552b,
      ACID: 0x84cc16,
      SMOKE_CLOUD: 0x94a3b8,
      HAZARD: 0x38bdf8
    };
    const group = new THREE.Group();
    const geo = new THREE.PlaneGeometry(this.grid.tileSize * 0.88, this.grid.tileSize * 0.88);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex ?? zoneColors[kind] ?? 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    for (const position of worldPositions) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.copy(position);
      mesh.position.y += 0.05;
      group.add(mesh);
    }
    this.grid.vfxGroup.add(group);
    return { group, geo, mat };
  }

  _disposeLingeringZoneVisual(zone) {
    if (zone.visual) {
      zone.visual.dispose();
      delete zone.visual;
      return;
    }
    if (zone.group) this.grid.vfxGroup.remove(zone.group);
    zone.geo?.dispose();
    zone.mat?.dispose();
    delete zone.group;
    delete zone.geo;
    delete zone.mat;
  }

  _resolveZoneOverlaps(newKind, newCells, ownerId = null) {
    const newKeys = new Set(newCells.map((c) => `${c.x},${c.y}`));
    const assistingOwnerIds = new Set();
    const result = { reactions: [], overrideKind: null, overrideTurns: null, overrideTickDamage: null, overrideStatus: null };

    for (let i = this.lingeringZones.length - 1; i >= 0; i--) {
      const existing = this.lingeringZones[i];
      const overlap = existing.cells.filter((c) => newKeys.has(`${c.x},${c.y}`));
      if (overlap.length === 0) continue;
      if (ownerId && existing.ownerId && existing.ownerId !== ownerId) {
        assistingOwnerIds.add(existing.ownerId);
      }

      const isWildfire =
        (newKind === 'OIL' && ['MOLTEN_SLAG', 'WILDFIRE', 'SCORCHED_EARTH'].includes(existing.kind)) ||
        (['MOLTEN_SLAG', 'WILDFIRE'].includes(newKind) && existing.kind === 'OIL');
      const isIgnition =
        (newKind === 'MOLTEN_SLAG' && existing.kind === 'TOXIC_MIRE') ||
        (newKind === 'TOXIC_MIRE' && existing.kind === 'MOLTEN_SLAG');
      const isPurge =
        newKind === 'CONSECRATED' &&
        (existing.kind === 'RIFT' || existing.kind === 'TOXIC_MIRE' || existing.kind === 'HAZARD');
      const isConductiveFlood =
        ((newKind === 'HAZARD' || newKind === 'ELECTRIFIED') && existing.kind === 'BLACK_ICE') ||
        (newKind === 'BLACK_ICE' && (existing.kind === 'HAZARD' || existing.kind === 'ELECTRIFIED'));
      const isWindDispersal = newKind === 'HAZARD' && existing.kind === 'TOXIC_MIRE';

      if (isWildfire) {
        result.reactions.push('WILDFIRE');
        for (const c of overlap) {
          const u = this.grid.getOccupant(c.x, c.y);
          if (u && !u.isDead()) {
            const burst = u.takeDamage(3, false, true);
            u.addStatus(StatusType.BURNING, 1, 2, null);
            if (u.mesh) this._emitFloat(u.mesh.position.clone(), `-${burst} WILDFIRE!`, 'crit');
          }
        }
        this._stripZoneCells(i, newKeys);
        result.overrideKind = 'WILDFIRE';
        result.overrideTurns = 3;
        result.overrideTickDamage = 3;
        result.overrideStatus = StatusType.BURNING;
        this._log('WILDFIRE! Flammable Oil ignites (+35 Volatility)!', 'rift');
      } else if (isIgnition) {
        result.reactions.push('IGNITION');
        for (const c of overlap) {
          const u = this.grid.getOccupant(c.x, c.y);
          if (u && !u.isDead()) {
            const burst = u.takeDamage(5, true);
            this._emitFloat(u.mesh.position.clone(), `-${burst} IGNITION!`, 'crit');
          }
        }
        this._stripZoneCells(i, newKeys);
        result.overrideKind = 'MOLTEN_SLAG';
        result.overrideTurns = 1;
        this._log('IGNITION! Molten Slag detonates Venomous Cloud!', 'crit');
      } else if (isPurge) {
        result.reactions.push('PURGE');
        this._stripZoneCells(i, newKeys);
        this._log(`Radiant Sanctum purges ${existing.kind}!`, 'player');
      } else if (isConductiveFlood) {
        result.reactions.push('CONDUCTIVE_FLOOD');
        for (const c of overlap) {
          const u = this.grid.getOccupant(c.x, c.y);
          if (u && !u.isDead()) {
            const dealt = u.takeDamage(3, false);
            u.addStatus(StatusType.SHOCKED, 1, 0, null);
            this._emitFloat(u.mesh.position.clone(), `-${dealt} FLOOD!`, 'crit');
          }
        }
        this._stripZoneCells(i, newKeys);
        result.overrideKind = 'ELECTRIFIED';
        result.overrideTurns = 1;
        result.overrideTickDamage = 3;
        result.overrideStatus = StatusType.SHOCKED;
        this._log('CONDUCTIVE FLOOD! Ice melts into electrified water!', 'rift');
      } else if (isWindDispersal) {
        result.reactions.push('WIND_DISPERSAL');
        this._stripZoneCells(i, newKeys);
        this._log('Gale Surge disperses Venomous Cloud!', 'system');
      }
    }

    if (result.reactions.length > 0 && ownerId) {
      const caster = this.units.find((u) => u.id === ownerId && !u.isDead());
      if (caster) {
        const cancellation = result.reactions.some((reaction) => reaction === 'PURGE' || reaction === 'WIND_DISPERSAL');
        caster.gainOverdrive(cancellation ? 15 : 20);
        for (const ownerIdToAssist of assistingOwnerIds) {
          this.units.find((u) => u.id === ownerIdToAssist)?.gainOverdrive?.(10);
        }
        this._onElementalReactionOrRupture(caster);
      }
    }
    return result;
  }

  _stripZoneCells(zoneIndex, removeKeys) {
    const z = this.lingeringZones[zoneIndex];
    if (!z) return;
    z.cells = z.cells.filter((c) => !removeKeys.has(`${c.x},${c.y}`));
    if (z.cells.length === 0) {
      this._disposeLingeringZoneVisual(z);
      this.lingeringZones.splice(zoneIndex, 1);
    } else {
      this._disposeLingeringZoneVisual(z);
      Object.assign(z, this._createLingeringZoneVisual(z.kind, z.cells));
    }
  }

  _tickLingeringZonesForUnit(unit) {
    for (let i = this.lingeringZones.length - 1; i >= 0; i--) {
      const z = this.lingeringZones[i];
      if (z.cells.some((c) => c.x === unit.gridPos.x && c.y === unit.gridPos.y)) {
        if (z.kind === 'SCORCHED_EARTH' || z.kind === 'OIL' || z.kind === 'SMOKE_CLOUD') {
          // Non-damaging surface/concealment zone.
        } else if (z.kind === 'CONSECRATED') {
          if (unit.data.faction === Faction.RADIANT) {
            const healAmt = z.healAmount || 2;
            unit.heal(healAmt);
            this._emitFloat(unit.mesh.position.clone(), `+${healAmt} SANCTUM`, 'heal');
          } else {
            const dealt = unit.takeDamage(z.tickDamage || 2, false, false);
            this._emitFloat(unit.mesh.position.clone(), `-${dealt} RADIANT`, 'crit');
          }
        } else {
          const ignoreArmor = z.kind === 'TOXIC_MIRE';
          const isElemHazard = z.kind !== 'TOXIC_MIRE' && z.kind !== 'ACID';
          const dealt = unit.takeDamage(z.tickDamage || 2, ignoreArmor, isElemHazard);
          this._emitFloat(unit.mesh.position.clone(), `-${dealt} ${z.kind}`, 'crit');
          if (z.kind === 'BLACK_ICE' && !unit.isDead()) {
            unit.at += 15;
          }
          if (z.applyStatus && !unit.isDead()) {
            unit.addStatus(z.applyStatus, z.kind === 'ACID' ? 2 : 1, z.kind === 'ACID' ? 2 : 0, null);
          }
        }
      }

      const ownerAlive = z.ownerId && this.units.some((u) => u.id === z.ownerId && !u.isDead());
      const shouldTick = ownerAlive ? z.ownerId === unit.id : unit.data.faction === Faction.RADIANT;
      if (shouldTick) {
        z.turnsRemaining -= 1;
        if (z.turnsRemaining <= 0) {
          this._disposeLingeringZoneVisual(z);
          this.lingeringZones.splice(i, 1);
        }
      }
    }

    // Continuous L0 / L2 HazardZoneContract ticks
    const unitWorld = unit.mesh?.position;
    for (let i = (this.hazardZones?.length || 0) - 1; i >= 0; i--) {
      const hz = this.hazardZones[i];
      if (!hz) continue;
      if (unitWorld && !unit.isDead() && isPointInHazardZone(unitWorld, hz)) {
        if (['WILDFIRE', 'FIRE', 'MOLTEN_SLAG'].includes(hz.element)) {
          const d = unit.takeDamage(3, false, true);
          unit.addStatus(StatusType.BURNING, 1, 2, null);
          if (d > 0) this._emitFloat(unitWorld.clone(), `-${d} FIRE`, 'crit');
        } else if (hz.element === 'ELECTRIFIED') {
          const d = unit.takeDamage(3, false, true);
          unit.addStatus(StatusType.SHOCKED, 1, 0, null);
          if (d > 0) this._emitFloat(unitWorld.clone(), `-${d} SHOCK`, 'crit');
        } else if (hz.element === 'POISON' || hz.element === 'TOXIC_MIRE') {
          const d = unit.takeDamage(2, true, false);
          unit.addStatus(StatusType.POISONED, 2, 0, null);
          if (d > 0) this._emitFloat(unitWorld.clone(), `-${d} POISON`, 'crit');
        } else if (hz.element === 'BLACK_ICE') {
          unit.addStatus(StatusType.CHILLED, 1, 0, null);
        }
      }
      const ownerAlive = hz.sourceUnitId && this.units.some((u) => u.id === hz.sourceUnitId && !u.isDead());
      const shouldTick = ownerAlive ? hz.sourceUnitId === unit.id : unit.data.faction === Faction.RADIANT;
      if (shouldTick) {
        hz.turnsRemaining -= 1;
        if (hz.turnsRemaining <= 0) {
          this._disposeHazardZoneVisual(hz);
          this.hazardZones.splice(i, 1);
        }
      }
    }
  }

  clearLingeringZones() {
    for (const z of this.lingeringZones) {
      this._disposeLingeringZoneVisual(z);
    }
    this.lingeringZones.length = 0;
    for (const hz of this.hazardZones || []) {
      this._disposeHazardZoneVisual(hz);
    }
    this.hazardZones = [];
    if (this.grid) this.grid.combatHazardZones = this.hazardZones;
  }

  getGameStateContract(roam = null, debugOverlayEnabled = false) {
    return buildGameStateContract(this, roam, debugOverlayEnabled);
  }

  completeDungeonFloor() {
    this.sweepRoomLootCaches('Floor Cleared');
    if (!this.damageLabMode && this.wave < this.maxWaves && this.onSafeHavenReady) {
      this.state = CombatState.BATTLE_END;
      for (const u of this.units) u.setActiveHighlight(false);
      this.saveSquadRunState();
      this._notifyHud();
      this.onSafeHavenReady({
        completedFloor: this.wave,
        nextFloor: this.wave + 1,
        pouch: this.expeditionPouch,
        units: this.units,
        activeFloorFaction: this.activeFloorFaction,
        extractionMode: this.extractionMode
      });
      return;
    }
    this.state = CombatState.BATTLE_END;
    for (const u of this.units) u.setActiveHighlight(false);
    const rewardSummary = this._finalizeMission(true);
    this._notifyHud({
      winner: Faction.RADIANT,
      wave: this.wave,
      maxWaves: this.maxWaves,
      rewardSummary
    });
  }

  _emitFloat(worldPos, text, tone = 'damage') {
    if (this.onFloatText) {
      this.onFloatText(worldPos, text, tone);
    }
  }

  _log(text, tone = 'system') {
    this.logs.unshift({ text, tone, turn: this._turnCounter });
    if (this.logs.length > 500) this.logs.pop();
  }

  getActionLogExport() {
    return buildActionLogExport({
      roomType: this.roomType,
      wave: this.wave,
      maxWaves: this.maxWaves,
      winner: this.winner,
      logs: this.logs
    });
  }

  _notifyHud(extra = {}) {
    if (this.onHudUpdate) {
      this.onHudUpdate({
        state: this.state,
        activeUnit: this.activeUnit,
        turnOrder: this.getTurnOrderPreview(10),
        logs: this.logs,
        wave: this.wave,
        maxWaves: this.maxWaves,
        maxUltimateUses: this._ultimateUseCap,
        damageLabMode: Boolean(this.damageLabMode),
        pouchSummary: getPouchSummary(this.expeditionPouch),
        activeFloorFaction: this.activeFloorFaction,
        extractionMode: this.extractionMode,
        adjacentCaches: this.activeUnit ? this.getAdjacentLootCaches(this.activeUnit) : [],
        coverAnchors: this.coverAnchors || [],
        hazardZones: this.hazardZones || [],
        ...extra
      });
    }
  }
}
