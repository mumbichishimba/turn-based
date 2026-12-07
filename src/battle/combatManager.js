import { podSpotsPlayers } from '../roam/engagement.js';
import * as THREE from 'three';
import { Faction, UNIT_BLUEPRINTS, DUMMY_BLUEPRINTS } from '../data/units.js';
import { SKILLS, EffectType } from '../data/skills.js';
import { BASIC_ATTACKS } from '../data/basicAttacks.js';
import { StatusType } from '../data/statuses.js';
import { CoverType } from './gridManager.js';
import { BSPGenerator } from './bspGenerator.js';
import { generateDungeonFloor, generateSingleRoomPreview } from './dungeonGenerator.js';
import { getDungeonFloorType } from '../data/floorTypes.js';
import { generateDamageLabRoom } from './damageLabRoom.js';
import { buildAncientFortress } from '../dungeon/ancientFortress.js';
import { UnitController } from './unitController.js';
import { resolveAttack } from './damageCalculator.js';
import { getWaveScaling, scaleSupportAmount } from './statResolver.js';
import { TimeScale } from '../utils/rng.js';
import { soundManager } from '../audio/soundManager.js';
import { TACTICAL_RELICS, getRelicById } from '../data/relics.js';
import { buildPortalFrames } from '../scene/roomBuilder3D.js';
import { buildActionLogExport } from '../utils/actionLog.js';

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

    this.state = CombatState.BATTLE_START;
    this.isBusy = false;
    this.fowDisabled = false;
    this.units = [];
    this.pods = []; // { id, enemies: UnitController[], activated: boolean }
    this.timeline = []; // { kind: 'unit'|'rift', at: number, ref: UnitController|string }
    this.lingeringZones = [];
    this.activeUnit = null;
    this.pendingSkill = null;
    this._riftCounter = 0;
    this._turnCounter = 0;
    this.logs = [];
    this.roomType = null;
    this.missionOptions = {};
    this.wave = 1;
    this.maxWaves = 3;
    this.runRelics = [];
    this.persistedSquadState = null;
    this.winner = null;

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
      radiant.map((u) => [u.data.archetype, { hp: u.hp, armor: u.armor }])
    );
  }

  getLingeringZoneAt(x, y) {
    for (const z of this.lingeringZones) {
      if (z.cells.some((c) => c.x === x && c.y === y)) return z;
    }
    return null;
  }

  setupRoamArena(roomType = this.roomType, options = this.missionOptions, wave = 1) {
    if (this.damageLabMode) {
      this.exitDamageLab();
    }
    this.roomType = roomType;
    this.missionOptions = options || {};
    this.wave = wave;
    this.isBusy = false;
    this.lastAttackReport = null;
    if (wave <= 1) {
      this.runRelics = [];
      this.persistedSquadState = null;
    }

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
    this.clearLingeringZones();

    this.dungeonFloor = null;
    this.dungeonState = null;
    const playerRoster = ['knight', 'ranger', 'stormcaller', 'lithomancer'];
    const playerUnits = [];

    if (roomType === 'ancient_fortress') {
      const fortress = buildAncientFortress(this.grid);
      playerRoster.forEach((key, idx) => {
        const sp = fortress.playerSpawns[idx];
        const u = new UnitController(`p_${idx}`, UNIT_BLUEPRINTS[key], sp, this.grid, this.scene);
        if (this.missionOptions.acceleratedAT) {
          u.spd = Math.round(u.spd * 1.2);
          u.at = Math.round(1000 / u.spd);
        }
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
    } else if (!this.missionOptions.singleArena || roomType.startsWith('preview:')) {
      const isPreview = roomType.startsWith('preview:');
      const floorTheme = roomType === 'dungeon_floor' ? 'mixed' : roomType;
      const targetRooms =
        this.missionOptions.dungeonSize === '5x5' ? 14 : this.missionOptions.dungeonSize === '4x4' ? 10 : 7;
      const floor = isPreview
        ? generateSingleRoomPreview(roomType.slice(8), this.rng)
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
      if (floor.bounds) this.grid.setActiveBounds(floor.bounds);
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
      this.grid.buildThemedFloor(gridTheme, roomBiomes);
      buildPortalFrames(this.grid, floor.edges);

      // Signature 3D room props (Orrery Astrolabe, Relic Altar Crystals, & Gatehouse Arch)
      for (const room of floor.rooms) {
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
        const u = new UnitController(`p_${idx}`, UNIT_BLUEPRINTS[key], sp, this.grid, this.scene);
        if (this.missionOptions.acceleratedAT) {
          u.spd = Math.round(u.spd * 1.2);
          u.at = Math.round(1000 / u.spd);
        }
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
      floor.pods.forEach((podSpec, podIdx) => {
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
        this.pods.push({
          id: podIdx,
          roomId: podSpec.roomId,
          role: podSpec.role,
          waypoints: podSpec.waypoints,
          enemies: podUnits,
          activated: false,
          shattered: false
        });
      });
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
        const u = new UnitController(`p_${idx}`, UNIT_BLUEPRINTS[key], playerSpawns[idx], this.grid, this.scene);
        if (this.missionOptions.acceleratedAT) {
          u.spd = Math.round(u.spd * 1.2);
          u.at = Math.round(1000 / u.spd);
        }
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
        this.pods.push({ id: podIdx, enemies: podUnits, activated: false });
      });
    }

    // Strict roguelike persistence: restore squad HP/armor/dead state across floors (no free heal on Exit)
    if (this.wave > 1 && this.persistedSquadState) {
      for (const u of playerUnits) {
        const saved = this.persistedSquadState.get(u.data.archetype);
        if (!saved) continue;
        u.hp = Math.min(u.maxHp, saved.hp);
        u.armor = saved.armor;
        if (u.hp <= 0) {
          this.scene.remove(u.mesh);
        }
      }
    }

    // Clear occupancy during Free Roam so units don't block each other's continuous movement
    for (const u of this.units) {
      this.grid.setOccupant(u.gridPos.x, u.gridPos.y, null);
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
    this.clearLingeringZones();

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
    const wasActive = this.activeUnit === oldPlayer || this.damageLabMode;

    this.grid.setOccupant(pos.x, pos.y, null, pos.surfaceId);
    oldPlayer.dispose();

    const next = new UnitController(oldPlayer.id, bp, pos, this.grid, this.scene);
    if (preserveCustomStats) {
      next.applyStatUpdate({ attributes: oldAttrs, statOverrides: oldOverrides, resetHp: true });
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

  healOrRespawnLabDummies() {
    const dummies = this.units.filter((u) => u.isDummy);
    for (const d of dummies) {
      d.statuses = [];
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

    // Snap all participating units to nearest unoccupied same-elevation grid cells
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
      e.setVisibleInFoW(this.fowDisabled || this.grid.isCellVisible(e.gridPos.x, e.gridPos.y));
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
    this.advanceATBar();
  }

  async _scatterSquadForCover(players, striker, enemies) {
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
    for (const surf of this.grid.surfaceRegistry.surfaces.values()) {
      for (const cell of surf.cells.values()) {
        cell.occupant = null;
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
      this.pods.push({ id: podIdx, enemies: podUnits, activated: false });
    });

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

    try {
      if (action.type === 'move') {
        await this._executeMove(unit, action.path, false, false, action.apCost ?? 1);
      } else if (action.type === 'move_and_attack') {
        await this._executeMove(unit, action.path, false, false, 1);
        if (!unit.isDead() && action.targetUnit && !action.targetUnit.isDead()) {
          if (action.skillId) {
            await this._executeSkill(unit, SKILLS[action.skillId], action.targetUnit.gridPos, action.targetUnit);
          } else {
            unit.spendAction(20);
            const atkDef = action.attackId ? BASIC_ATTACKS[action.attackId] : null;
            await this._resolveAttack(unit, action.targetUnit, {
              ...(atkDef || { damageMult: 1.0 }),
              isProjectile: false
            });
          }
        }
      } else if (action.type === 'basic_attack') {
        unit.spendAction(20); // 2C: Basic Attack = +20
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
      } else if (action.type === 'overwatch') {
        if (!unit.hasStatus(StatusType.PINNED)) {
          unit.isOverwatching = true;
          unit.spendAp(unit.ap, 20); // 2C: Overwatch = +20
          this._log(`${unit.data.name} enters Overwatch.`, 'player');
        }
      } else if (action.type === 'hunker') {
        unit.addStatus(StatusType.HUNKERED, 1, 0, unit);
        unit.addStatus(StatusType.IMMUNE, 1, 0, unit);
        unit.spendAction(10, true);
        this._emitFloat(unit.mesh.position.clone(), 'GUARD', 'shield');
        this._log(`${unit.data.name} hunkers down (2× Cover + Status Resist).`, 'player');
      } else if (action.type === 'skill') {
        await this._executeSkill(unit, SKILLS[action.skillId], action.targetCell, action.targetUnit);
      } else if (action.type === 'wait') {
        unit.canMove = false;
        unit.canAct = false;
        unit.ap = 0; // Minimum floor of 15 enforced in computeNextATDelay()
        this._log(`${unit.data.name} waits.`, 'system');
      }

      this._refreshVisibility();
    } finally {
      this.isBusy = false;
    }

    if (this.damageLabMode && this.damageLabConfig.sandboxInfiniteAp && unit.data.faction === Faction.RADIANT && action.type !== 'wait' && !unit.isDead()) {
      unit.ap = 2;
      unit.canMove = true;
      unit.canAct = true;
      unit.cooldowns.clear();
    }

    this._notifyHud();
    if (this._checkBattleEnd()) return;

    if (
      unit.data.faction !== Faction.RADIANT &&
      !unit.isDead() &&
      !unit.canMove &&
      !unit.canAct
    ) {
      await sleep(enemyActionPauseMs(action, true));
    }

    if (unit.isDead() || (!unit.canMove && !unit.canAct)) {
      this.endActiveUnitTurn();
    } else if (unit.data.faction === Faction.RADIANT) {
      this.state = CombatState.PLAYER_INPUT;
      this._notifyHud();
    }
  }

  async _executeMove(unit, path, ignoresOverwatch = false, freeMove = false, apCost = 1) {
    unit.clearSuppressionLink();
    if (!freeMove) unit.spendMove(apCost * 15, apCost >= 2);
    const startElev = this.grid.getElevation(unit.gridPos.x, unit.gridPos.y);
    unit._justDropped = false;
    this.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, null);

    let spottedPods = [];
    for (let i = 1; i < path.length; i++) {
      const step = path[i];
      await unit.tweenToCell(step);
      unit.gridPos = { ...step };

      if (unit.data.faction === Faction.RADIANT) {
        this._refreshVisibility();
        for (const pod of this.pods) {
          if (!pod.activated && podSpotsPlayers(pod.enemies, this.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead()), (e) => this.grid.isCellVisible(e.gridPos.x, e.gridPos.y))) {
            pod.activated = true;
            spottedPods.push(pod);
          }
        }
      } else {
        unit.setVisibleInFoW(this.fowDisabled || this.grid.isCellVisible(step.x, step.y));
      }

      if (!ignoresOverwatch) {
        const watcher = this._findTriggeredWatcher(unit);
        if (watcher) {
          watcher.isOverwatching = false;
          this._log(`${watcher.data.name} triggers reaction shot on ${unit.data.name}!`, 'system');
          await this._resolveAttack(watcher, unit, { damageMult: 1.0, isReactionShot: true });
          if (unit.isDead()) break;
        }
      }
    }

    if (!unit.isDead()) {
      this.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, unit);
      const endElev = this.grid.getElevation(unit.gridPos.x, unit.gridPos.y);
      if (endElev < startElev) unit._justDropped = true;
    }

    // 3C: Run Pod Scamper & AT-Bar Injection after player finishes move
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
        const canSee = this.fowDisabled || this.grid.isCellVisible(enemy.gridPos.x, enemy.gridPos.y);
        enemy.setVisibleInFoW(canSee);
        if (canSee) this._emitFloat(enemy.mesh.position.clone(), 'SPOTTED!', 'crit');

        // Free 1-AP scamper toward best cover
        const coverTile = this.enemyAI._findBestCoverTile(enemy, players, this.grid, 3, 7);
        if (coverTile) {
          const path = this.grid.getMovePath(enemy.gridPos, coverTile, enemy.getEffectiveMoveRange());
          if (path.length > 1) {
            await this._executeMove(enemy, path, true, true, 0);
          }
        }
        // Inject into AT-Bar at currentTick (0) + 25 + (podIndex * 5)
        this.timeline.push({ kind: 'unit', at: 25 + pIdx * 5, ref: enemy });
      }
    }
    this._refreshVisibility();
  }

  async _executeSkill(unit, skill, targetCell, targetUnit) {
    // 2C: 1-AP Skill = +25, 2-AP Skill = +40; 1B: ZERO AP makes first skill cost 0 AP
    const delay = skill.apCost >= 2 ? 40 : 25;
    let apCost = skill.apCost;
    if (unit.hasZeroApAvailable) {
      apCost = 0;
      unit.hasZeroApAvailable = false;
    }
    if (skill.isSupport) {
      unit.spendAction(delay, false);
    } else {
      unit.spendAp(apCost, delay);
      unit.canMove = false;
      unit.canAct = false;
      unit.ap = 0;
    }
    unit.triggerCooldown(skill.id);
    this._log(`${unit.data.name} uses ${skill.name}.`,
      unit.data.faction === Faction.RADIANT ? 'player' : 'enemy'
    );

    switch (skill.effectType) {
      case EffectType.DAMAGE:
        if (skill.id === 'phase_lunge' && targetUnit) {
          const path = this.grid.getMovePath(unit.gridPos, targetCell, skill.range);
          if (path.length > 1) await this._executeMove(unit, path, true, true, 0);
        }
        if (targetUnit && !unit.isDead()) {
          await this._resolveAttack(unit, targetUnit, skill);
        }
        break;

      case EffectType.KNOCKBACK:
        if (skill.aoeRadius > 0) {
          if (this.vfx) {
            this.vfx.spawnShockwave(this.grid.gridToWorld(targetCell.x, targetCell.y, 0), 0x38bdf8, 3.6, 0.55);
          }
          for (let dx = -skill.aoeRadius; dx <= skill.aoeRadius; dx++) {
            for (let dy = -skill.aoeRadius; dy <= skill.aoeRadius; dy++) {
              const victim = this.grid.getOccupant(targetCell.x + dx, targetCell.y + dy);
              if (victim && victim.data.faction !== unit.data.faction) {
                await this._resolveAttack(unit, victim, { ...skill, skipProjectile: true });
                if (!victim.isDead()) {
                  const kb = this.grid.resolveKnockback(victim.gridPos, { x: dx || 1, y: dy });
                  await this._applyKnockbackResult(victim, kb, 2);
                }
              }
            }
          }
          if (skill.id === 'gale_surge') {
            const rad = skill.aoeRadius;
            const aoeCells = [];
            for (let dx = -rad; dx <= rad; dx++) {
              for (let dy = -rad; dy <= rad; dy++) {
                const ax = targetCell.x + dx;
                const ay = targetCell.y + dy;
                if (this.grid.inBounds(ax, ay) && !this.grid.cells[ax][ay].isVoid) {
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
          await this._resolveAttack(unit, targetUnit, skill);
          if (!targetUnit.isDead()) {
            const dir = { x: targetUnit.gridPos.x - unit.gridPos.x, y: targetUnit.gridPos.y - unit.gridPos.y };
            const kb = this.grid.resolveKnockback(targetUnit.gridPos, dir);
            await this._applyKnockbackResult(targetUnit, kb, skill.flatAmount || 2);
          }
        }
        break;

      case EffectType.CHAIN:
        if (targetUnit) {
          if (this.vfx) {
            this.vfx.spawnBolt(unit.mesh.position.clone(), targetUnit.mesh.position.clone(), 0x38bdf8, true, 0.35);
          }
          await this._resolveAttack(unit, targetUnit, { ...skill, skipProjectile: true });
          const secondary = this.units.find(
            (u) => !u.isDead() && u !== targetUnit && u.data.faction !== unit.data.faction &&
            Math.abs(u.gridPos.x - targetUnit.gridPos.x) + Math.abs(u.gridPos.y - targetUnit.gridPos.y) <= skill.chainRadius
          );
          if (secondary) {
            if (this.vfx) {
              this.vfx.spawnBolt(targetUnit.mesh.position.clone(), secondary.mesh.position.clone(), 0x7dd3fc, true, 0.35);
            }
            this._log(`Arc Bolt chains to ${secondary.data.name}!`, 'player');
            await this._resolveAttack(unit, secondary, { ...skill, skipProjectile: true, isSecondarySplash: true });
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
          const scaledHeal = scaleSupportAmount(skill.flatAmount, unit.getResolvedStats());
          targetUnit.heal(scaledHeal);
          targetUnit.addStatus(skill.applyStatus, skill.statusDuration, skill.statusMagnitude, unit);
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
          this._emitFloat(targetUnit.mesh.position.clone(), `+${shieldAmt} SHD`, 'shield');
          if (this.vfx) {
            this.vfx.spawnShockwave(this.grid.gridToWorld(targetUnit.gridPos.x, targetUnit.gridPos.y, 0), 0xd946ef, 1.4, 0.4);
          }
          this._log(`${targetUnit.data.name} gains +${shieldAmt} Shield (Wave ${this.wave}).`, 'enemy');
        }
        break;

      case EffectType.STANCE:
        unit.addStatus(skill.applyStatus, skill.statusDuration, 0, unit);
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
          targetUnit.addStatus(skill.applyStatus, dur, 0, unit);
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
        const rad = skill.aoeRadius ?? 1;
        const zoneCells = [];
        for (let dx = -rad; dx <= rad; dx++) {
          for (let dy = -rad; dy <= rad; dy++) {
            const ax = targetCell.x + dx;
            const ay = targetCell.y + dy;
            if (this.grid.inBounds(ax, ay) && !this.grid.cells[ax][ay].isVoid) {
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
        const casterStats = unit.getResolvedStats();
        const zoneMult = skill.zoneKind === 'CONSECRATED' ? casterStats.supportMult : casterStats.elemMult;
        const scaledTickDmg = Math.max(1, Math.round((skill.tickDamage ?? 2) * zoneMult));
        const scaledHealAmt = skill.healAmount ? scaleSupportAmount(skill.healAmount, casterStats) : 2;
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
        this._log(
          `-> ${skill.name} deployed at (${targetCell.x},${targetCell.y}) [${rad * 2 + 1}x${rad * 2 + 1}, ${turns}T, ${scaledTickDmg} DMG/T${skill.applyStatus ? `, +${skill.applyStatus}` : ''}].`,
          unit.data.faction === Faction.RADIANT ? 'player' : 'enemy'
        );
        break;
      }

      case EffectType.WARD_AOE: {
        const anchor = targetUnit?.gridPos || targetCell || unit.gridPos;
        const rad = skill.aoeRadius ?? 1;
        const scaledShield = scaleSupportAmount(skill.flatAmount || 3, unit.getResolvedStats());
        for (const ally of this.units) {
          if (ally.isDead() || ally.data.faction !== unit.data.faction) continue;
          if (Math.abs(ally.gridPos.x - anchor.x) <= rad && Math.abs(ally.gridPos.y - anchor.y) <= rad) {
            ally.addShield(scaledShield);
            if (skill.applyStatus) {
              ally.addStatus(skill.applyStatus, skill.statusDuration ?? 1, skill.statusMagnitude ?? 1, unit);
            }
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
    const dist = Math.abs(attacker.gridPos.x - defender.gridPos.x) + Math.abs(attacker.gridPos.y - defender.gridPos.y);
    if (attacker !== defender) {
      attacker.playAttackLunge(defender.mesh.position);
    }
    if (this.vfx && attacker !== defender && !mod.skipProjectile) {
      const boltColor = attacker.data.faction === Faction.RADIANT ? 0x38bdf8 : 0xe879f9;
      if (dist > 1 || mod.isProjectile) {
        soundManager.playBolt();
        await this.vfx.spawnProjectile(attacker.mesh.position.clone(), defender.mesh.position.clone(), boltColor, 46);
      } else {
        soundManager.playMelee();
        this.vfx.spawnShockwave(this.grid.gridToWorld(defender.gridPos.x, defender.gridPos.y, 0), boltColor, 1.0, 0.25);
      }
    }

    const cover = this.grid.getCoverAgainst(attacker.gridPos, defender.gridPos);
    const waveScale = getWaveScaling(this.wave);
    const isEnemyAttacker = attacker.data.faction === Faction.MAGITECH_AI && !this.damageLabMode;
    const context = {
      cover,
      isFlanked: cover === CoverType.NONE,
      isMelee: dist <= 1 && !mod.isProjectile,
      isReactionShot: Boolean(mod.isReactionShot),
      isSecondarySplash: Boolean(mod.isSecondarySplash),
      hasAtCritBonus: Boolean(attacker.hasAtCritBonus),
      attackerElevation: this.grid.getElevation(attacker.gridPos.x, attacker.gridPos.y),
      defenderElevation: this.grid.getElevation(defender.gridPos.x, defender.gridPos.y),
      distance: dist,
      waveDmgMult: isEnemyAttacker ? waveScale.dmgMult : 1.0,
      forcedRoll: this.damageLabMode ? this.damageLabConfig.forcedRoll : null
    };
    attacker.hasAtCritBonus = false; // Consumed on first attack

    const isDropStrike = Boolean(attacker._justDropped && dist <= 1 && !mod.isProjectile);
    attacker._justDropped = false;
    let effectiveMod = isDropStrike ? { ...mod, flatBonusDamage: (mod.flatBonusDamage || 0) + 1 } : { ...mod };
    if (isEnemyAttacker && waveScale.singleStatusCap && effectiveMod.armorShred > 0 && effectiveMod.applyStatus) {
      effectiveMod.armorShred = 0; // Wave 1: 1 debuff rider per skill
    }
    const result = resolveAttack(attacker, defender, effectiveMod, context, this.rng);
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

    const hadShield = defender.shield > 0;
    if (result.armorShred > 0) defender.shredArmor(result.armorShred);
    if (result.consumedShocked) defender.removeStatus(StatusType.SHOCKED);

    defender.applyResolvedDamage(result.shieldDamage, result.hpDamage);
    if (result.grazeStripShield > 0 && defender.shield > 0) {
      defender.shield = Math.max(0, defender.shield - result.grazeStripShield);
    }
    if (hadShield && defender.shield === 0) soundManager.playShieldBreak();
    if (result.isCrit) {
      soundManager.playCrit();
      if (this.onShake) this.onShake(0.18, 120);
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
          break;
        }
      }
    }

    const details = [];
    if (result.shieldDamage > 0 && result.hpDamage > 0) {
      details.push(`${result.shieldDamage} Shield, ${result.hpDamage} HP`);
    } else if (result.shieldDamage > 0) {
      details.push(`${result.shieldDamage} Shield`);
    } else {
      details.push(`${result.hpDamage} HP`);
    }
    if (result.grazeStripShield > 0) details.push(`-${result.grazeStripShield} Shield`);
    if (result.armorShred > 0) details.push(`-${result.armorShred} Armor`);
    if (pushAt > 0) details.push(`+${pushAt} AT Delay`);
    if (!result.isGraze && !defender.isDead() && effectiveMod.applyStatus) {
      defender.addStatus(effectiveMod.applyStatus, effectiveMod.statusDuration ?? 1, effectiveMod.statusMagnitude ?? 0, attacker);
      details.push(`+${effectiveMod.applyStatus}`);
    }

    this._emitFloat(
      defPos,
      result.isCrit ? `CRIT -${result.totalDamage}!` : result.isGraze ? `GRAZE -${result.totalDamage}` : `-${result.totalDamage}`,
      result.isCrit ? 'crit' : result.isGraze ? 'miss' : 'damage'
    );
    this._log(
      `${attacker.data.name}'s ${atkName} ${result.isCrit ? 'CRIT-hits' : result.isGraze ? 'grazes' : 'hits'} ${defender.data.name} for ${result.totalDamage} DMG (${details.join(', ')}).`,
      result.isCrit ? 'crit' : (attacker.data.faction === Faction.RADIANT ? 'player' : 'enemy')
    );

    if (defender.isDead()) {
      this._log(`${defender.data.name} is defeated by ${attacker.data.name}!`, 'kill');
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
      const counterBase = BASIC_ATTACKS[defender.data.basicMelee]?.baseDamageOverride ?? defender.data.baseDamage;
      const counterDmg = attacker.takeDamage(counterBase, false);
      this._emitFloat(atkPos, `-${counterDmg} COUNTER`, 'crit');
      this._log(`${defender.data.name} auto-counters ${attacker.data.name} for ${counterDmg} DMG!`, 'player');
      if (attacker.isDead()) {
        this._log(`${attacker.data.name} is defeated by ${defender.data.name}'s counter!`, 'kill');
      }
    }
    return true;
  }

  toggleFoW() {
    this.fowDisabled = !this.fowDisabled;
    this.grid.setFogEnabled(!this.fowDisabled);
    this._refreshVisibility();
    this._notifyHud();
    return this.fowDisabled;
  }

  _refreshVisibility() {
    if (this.fowDisabled || !this.grid.fogEnabled) {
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
        u.setVisibleInFoW(this.grid.isCellVisible(u.gridPos.x, u.gridPos.y));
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
    return this.units.find(
      (u) => !u.isDead() && u.isOverwatching && u.data.faction !== movingUnit.data.faction &&
      Math.hypot(u.gridPos.x - movingUnit.gridPos.x, u.gridPos.y - movingUnit.gridPos.y) <= u.data.attackRange &&
      this.grid.hasLineOfSight(u.gridPos, movingUnit.gridPos)
    ) ?? null;
  }

  async _runEnemyTurn(unit) {
    if (unit.isDummy || this.damageLabMode) {
      await this.executeAction(unit, { type: 'wait' });
      return;
    }
    while (!unit.isDead() && unit.ap > 0 && this.state !== CombatState.BATTLE_END) {
      const action = this.enemyAI.chooseAction(unit, this.units, this.grid);
      const before = {
        ap: unit.ap,
        canMove: unit.canMove,
        canAct: unit.canAct,
        turnActionDelay: unit.turnActionDelay,
        hasZeroApAvailable: unit.hasZeroApAvailable,
        x: unit.gridPos.x,
        y: unit.gridPos.y
      };
      await this.executeAction(unit, action);
      const madeProgress =
        unit.ap !== before.ap ||
        unit.canMove !== before.canMove ||
        unit.canAct !== before.canAct ||
        unit.turnActionDelay !== before.turnActionDelay ||
        unit.hasZeroApAvailable !== before.hasZeroApAvailable ||
        unit.gridPos.x !== before.x ||
        unit.gridPos.y !== before.y;
      if (!madeProgress && !unit.isDead() && unit.ap > 0 && this.state !== CombatState.BATTLE_END) {
        this._log(`${unit.data.name}'s ${action.type || 'unknown'} action made no progress; ending its turn.`, 'system');
        unit.canMove = false;
        unit.canAct = false;
        unit.ap = 0;
        this.endActiveUnitTurn();
        break;
      }
      if (action.type === 'wait') break;
      if (!unit.isDead() && unit.ap > 0 && this.state !== CombatState.BATTLE_END) {
        await sleep(enemyActionPauseMs(action));
      }
    }
  }

  _checkBattleEnd() {
    if (this.damageLabMode) return false;

    const playersAlive = this.units.some((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    if (!playersAlive) {
      this.state = CombatState.BATTLE_END;
      this.winner = Faction.MAGITECH_AI;
      for (const u of this.units) u.setActiveHighlight(false);
      this._notifyHud({
        winner: Faction.MAGITECH_AI,
        wave: this.wave,
        maxWaves: this.maxWaves
      });
      return true;
    }

    const activeEnemiesAlive = this.pods.some(
      (p) => p.activated && p.enemies.some((e) => !e.isDead())
    );
    const anyEnemiesAlive = this.units.some((u) => u.data.faction === Faction.MAGITECH_AI && !u.isDead());

    if (!anyEnemiesAlive) {
      this.state = CombatState.BATTLE_END;
      this.winner = Faction.RADIANT;
      for (const u of this.units) u.setActiveHighlight(false);
      this._notifyHud({
        winner: Faction.RADIANT,
        wave: this.wave,
        maxWaves: this.maxWaves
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
    const ped = this.dungeonState.terminalMeshes.get(room.id);
    if (ped) ped.material.opacity = 0.15;

    const pos = leaderUnit?.mesh?.position?.clone() || this.grid.gridToWorld(room.terminal.x, room.terminal.y, 1);

    if (room.terminal.kind === 'KEY') {
      this.dungeonState.keys += 1;
      this.updateSealState();
      this._emitFloat(pos, `+1 KEY (${this.dungeonState.keys}/2)`, 'crit');
      this._log(`Aether Key claimed (${this.dungeonState.keys}/2)!`, 'player');
      return 'key';
    }

    const bType = room.terminal.bonusType;
    if (bType === 'aether_reliquary') {
      for (const u of this.units) {
        if (u.data.faction === Faction.RADIANT) {
          u.hp = u.maxHp;
          u.mesh.visible = true;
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
    return bType;
  }

  updateSealState() {
    if (!this.dungeonFloor || !this.dungeonState) return;
    const keys = this.dungeonState.keys;
    const { sealMat } = this.dungeonState;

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
    // Sunken Basin (y = -1) Hazard Pooling: flood connected sunken tiles up to 6 extra tiles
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
    }

    const overlapResult = this._resolveZoneOverlaps(kind, cells);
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
      TOXIC_MIRE: 0x22c55e,
      BLACK_ICE: 0x38bdf8,
      CONSECRATED: 0xfacc15,
      ELECTRIFIED: 0x06b6d4,
      HAZARD: 0x38bdf8
    };
    const colorHex = zoneColors[kind] ?? 0x38bdf8;
    const group = new THREE.Group();
    const geo = new THREE.PlaneGeometry(this.grid.tileSize * 0.88, this.grid.tileSize * 0.88);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false
    });
    for (const c of cells) {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.copy(this.grid.gridToWorld(c.x, c.y, 0.05));
      group.add(m);
    }
    this.grid.vfxGroup.add(group);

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
      group,
      geo,
      mat
    });
  }

  _resolveZoneOverlaps(newKind, newCells) {
    const newKeys = new Set(newCells.map((c) => `${c.x},${c.y}`));
    const result = { reactions: [], overrideKind: null, overrideTurns: null, overrideTickDamage: null, overrideStatus: null };

    for (let i = this.lingeringZones.length - 1; i >= 0; i--) {
      const existing = this.lingeringZones[i];
      const overlap = existing.cells.filter((c) => newKeys.has(`${c.x},${c.y}`));
      if (overlap.length === 0) continue;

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

      if (isIgnition) {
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
    return result;
  }

  _stripZoneCells(zoneIndex, removeKeys) {
    const z = this.lingeringZones[zoneIndex];
    if (!z) return;
    z.cells = z.cells.filter((c) => !removeKeys.has(`${c.x},${c.y}`));
    if (z.cells.length === 0) {
      if (z.group) this.grid.vfxGroup.remove(z.group);
      z.geo?.dispose();
      z.mat?.dispose();
      this.lingeringZones.splice(zoneIndex, 1);
    }
  }

  _tickLingeringZonesForUnit(unit) {
    for (let i = this.lingeringZones.length - 1; i >= 0; i--) {
      const z = this.lingeringZones[i];
      if (z.cells.some((c) => c.x === unit.gridPos.x && c.y === unit.gridPos.y)) {
        if (z.kind === 'CONSECRATED') {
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
          const isElemHazard = z.kind !== 'TOXIC_MIRE';
          const dealt = unit.takeDamage(z.tickDamage || 2, ignoreArmor, isElemHazard);
          this._emitFloat(unit.mesh.position.clone(), `-${dealt} ${z.kind}`, 'crit');
          if (z.kind === 'BLACK_ICE' && !unit.isDead()) {
            unit.at += 15;
          }
          if (z.applyStatus && !unit.isDead()) {
            unit.addStatus(z.applyStatus, 1, 0, null);
          }
        }
      }

      const ownerAlive = z.ownerId && this.units.some((u) => u.id === z.ownerId && !u.isDead());
      const shouldTick = ownerAlive ? z.ownerId === unit.id : unit.data.faction === Faction.RADIANT;
      if (shouldTick) {
        z.turnsRemaining -= 1;
        if (z.turnsRemaining <= 0) {
          this.grid.vfxGroup.remove(z.group);
          z.geo.dispose();
          z.mat.dispose();
          this.lingeringZones.splice(i, 1);
        }
      }
    }
  }

  clearLingeringZones() {
    for (const z of this.lingeringZones) {
      this.grid.vfxGroup.remove(z.group);
      z.geo.dispose();
      z.mat.dispose();
    }
    this.lingeringZones.length = 0;
  }

  completeDungeonFloor() {
    this.state = CombatState.BATTLE_END;
    for (const u of this.units) u.setActiveHighlight(false);
    this._notifyHud({
      winner: Faction.RADIANT,
      wave: this.wave,
      maxWaves: this.maxWaves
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
        damageLabMode: Boolean(this.damageLabMode),
        ...extra
      });
    }
  }
}
