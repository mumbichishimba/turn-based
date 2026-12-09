import { selectMergePods, MERGE_RADIUS_TILES } from './roam/engagement.js';
import * as THREE from 'three';
import './style.css';
import { SKILLS, TargetType } from './data/skills.js';
import { BASIC_ATTACKS } from './data/basicAttacks.js';
import { Faction } from './data/units.js';
import { StatusType } from './data/statuses.js';
import { CoverType } from './battle/gridManager.js';
import { CombatManager, CombatState } from './battle/combatManager.js';
import { EnemyAI } from './battle/enemyAI.js';
import { calculateAttackPreview } from './battle/damageCalculator.js';
import { SceneController } from './scene/sceneController.js';
import { buildTownHub } from './scene/townHubBuilder.js';
import { BattleHUD } from './ui/battleHud.js';
import { DebugPanel } from './ui/debugPanel.js';
import { FreeRoamController } from './roam/freeRoamController.js';
import { PatrolManager } from './roam/patrolManager.js';
import { Minimap } from './ui/minimap.js';
import { RoomViewer } from './ui/roomViewer.js';
import { DamageLabPanel } from './ui/damageLabPanel.js';
import { getSessionConfig } from './utils/rng.js';
import { soundManager } from './audio/soundManager.js';
import { getRelicById } from './data/relics.js';
import { CampaignProgression } from './data/progression.js';
import { CONSUMABLES } from './data/equipment.js';
import { consumeFromContainer } from './data/inventoryManager.js';
import {
  CLASS_ULTIMATES,
  DIRECTIONAL_ART_TIERS,
  getAimAngleDeg
} from './battle/directionalCombat.js';

const session = getSessionConfig();
const canvas = document.getElementById('scene-canvas');
const progression = new CampaignProgression();

let gameMode = 'TOWN_HUB'; // 'TOWN_HUB' | 'FREE_ROAM' | 'AMBUSH_SETUP' | 'TRANSITION_TO_COMBAT' | 'TURN_BASED_COMBAT'
let inputMode = 'move';
let stagedAction = null;
let latestPayload = null;
let meleeApproachDirection = null;
let ambushTurnBusy = false;

const sceneCtrl = new SceneController(canvas, {
  onTileHover: handleTileHover,
  onTileClick: handleTileClick,
  onRightClick: cancelStagedAction
});

function triggerFreeRoamSoulTether() {
  if (gameMode !== 'FREE_ROAM') return false;
  const beltCarrier = combatManager.units.find(
    (u) => u.data.faction === Faction.RADIANT && !u.isDead() && u.hasConsumableCharge?.('soul_tether_crystal')
  );
  let consumed = false;
  if (beltCarrier) {
    consumed = beltCarrier.consumeSatchelCharge('soul_tether_crystal');
  } else {
    consumed = consumeFromContainer(combatManager.expeditionPouch, 'soul_tether_crystal', 1);
  }
  if (!consumed) return false;
  combatManager.extractExpeditionToHub('Soul Tether Crystal');
  hud.showLootSweepBanner({
    reason: 'SOUL TETHER RIFT',
    text: '100% of Expedition Loot Pouch extracted safely to Hub Stash!'
  });
  enterTownHub();
  return true;
}

function openPouchInspector() {
  const canSoulTether = gameMode === 'FREE_ROAM';
  const hasBeltCrystal = combatManager.units.some(
    (u) => u.data.faction === Faction.RADIANT && !u.isDead() && u.hasConsumableCharge?.('soul_tether_crystal')
  );
  const hasPouchCrystal = combatManager.expeditionPouch.some(
    (s) => s?.itemId === 'soul_tether_crystal' && s.count > 0
  );
  hud.openPouchModal(combatManager.expeditionPouch, {
    canSoulTether,
    hasSoulTether: hasBeltCrystal || hasPouchCrystal,
    onDiscard: (slotIdx) => {
      combatManager.discardPouchEntry(slotIdx);
      hud.updatePouchPill(combatManager.expeditionPouch);
    },
    onSoulTether: () => triggerFreeRoamSoulTether()
  });
}

const hud = new BattleHUD({
  progression,
  onOpenPouch: openPouchInspector,
  onActionSelected: handleActionButton,
  onConfirmAction: commitStagedAction,
  onCancelAction: cancelStagedAction,
  onExportActionLog: () => combatManager.getActionLogExport(),
  onMeleeDirection: setMeleeApproachDirection,
  onRoomChange: (room, opts) => restartBattle(room, opts, 1),
  onLiveStructureSwap: (structureId) => {
    const opts = hud.getMissionOptions();
    opts.landmarkStructure = structureId;
    restartBattle(`landmark:${structureId}`, opts, 1);
  },
  onMissionDeploy: (room, opts) => restartBattle(room, opts, 1),
  onReturnToHub: () => enterTownHub(),
  onProgressionChanged: () => {
    if (!combatManager.damageLabMode) {
      if (gameMode === 'TOWN_HUB') {
        syncTownHubParty(true);
        hud.renderTownHub(
          freeRoam.leader,
          combatManager.units,
          townHubLayout?.stations || [],
          fastTravelToTownStation
        );
        return;
      }
      for (const u of combatManager.units) {
        if (u.data.faction === Faction.RADIANT && !u.isDead()) {
          const profile = progression.getOperativeCombatProfile(u.data.archetype);
          if (profile) u.applyOperativeProfile(profile, { preserveHp: true });
        }
      }
      if (gameMode === 'TURN_BASED_COMBAT') {
        refreshCombatOverlaysOnly();
      } else {
        refreshFreeRoamHud();
      }
    }
  },
  onDeployActiveSquad: () => {
    exitDamageLabMode(false);
    restartBattle(hud.selectedRoom, hud.getMissionOptions(), 1);
  },
  onRedeploy: (room, opts, wave) => {
    if (wave > 1) {
      combatManager.saveSquadRunState();
      const choices = combatManager.getRelicDraftChoices();
      if (choices.length > 0) {
        hud.showRelicDraft(choices, (relicId) => {
          if (relicId) combatManager.grantRelic(relicId);
          soundManager.playClick();
          restartBattle(room, opts, wave);
        });
        return;
      }
    }
    restartBattle(room, opts, wave);
  }
});
hud.setSeed(session.seed);
hud.setSfxMuted(soundManager.muted);
if (typeof window !== 'undefined' && session.seed) {
  try {
    window.history.replaceState(null, '', `#seed=${encodeURIComponent(session.seed)}`);
  } catch {
    // Ignore restricted frame hash errors
  }
}
hud.btnSfxToggle?.addEventListener('click', () => {
  const muted = soundManager.toggleMute();
  hud.setSfxMuted(muted);
  if (!muted) soundManager.playClick();
});
hud.seedBadgeEl?.addEventListener('click', () => {
  const url = `${window.location.origin}${window.location.pathname}#seed=${encodeURIComponent(session.seed)}`;
  navigator.clipboard?.writeText(url).catch(() => {});
  soundManager.playClick();
  const prev = hud.seedBadgeEl.textContent;
  hud.seedBadgeEl.textContent = 'COPIED SEED URL!';
  setTimeout(() => {
    if (hud.seedBadgeEl) hud.seedBadgeEl.textContent = prev;
  }, 1100);
});

const enemyAI = new EnemyAI();
const patrolMgr = new PatrolManager(sceneCtrl.grid, sceneCtrl.scene);
const freeRoam = new FreeRoamController(sceneCtrl.grid, [], sceneCtrl, sceneCtrl.vfx, triggerCombatFromRoam);
const minimap = new Minimap(document.getElementById('minimap-canvas'));
const townInteractionPrompt = document.getElementById('town-interaction-prompt');
let townHubLayout = null;

function openOverflowPrompt() {
  hud.openOverflowModal(combatManager.pendingOverflowQueue, combatManager.expeditionPouch, (action, slotIdx) => {
    combatManager.resolvePouchOverflow(action, slotIdx);
    hud.updatePouchPill(combatManager.expeditionPouch);
    openOverflowPrompt();
  });
}

const combatManager = new CombatManager(
  sceneCtrl.grid,
  enemyAI,
  sceneCtrl.scene,
  (payload) => {
    latestPayload = payload;
    if (payload.pouchSummary) hud.updatePouchPill(payload.pouchSummary);
    if (gameMode !== 'TURN_BASED_COMBAT') return;
    if (payload.state === CombatState.PLAYER_INPUT && payload.activeUnit) {
      if (!stagedAction) inputMode = 'move';
      hud.setInputMode(inputMode);
    }
    sceneCtrl.refreshSpatialOverlays(
      payload.activeUnit,
      inputMode,
      combatManager.units,
      payload.state === CombatState.PLAYER_INPUT && !stagedAction,
      meleeApproachDirection,
      { adjacentCaches: payload.adjacentCaches || [] }
    );
    hud.render(payload);
  },
  sceneCtrl.vfx,
  (worldPos, text, tone) => hud.spawnFloatingNumber(worldPos, text, tone, (p) => sceneCtrl.projectToScreen(p)),
  {
    rng: session.rng,
    progression,
    onShake: (intensity, ms) => sceneCtrl.shake(intensity, ms),
    onFocusCell: (cell) => sceneCtrl.focusOnCell(cell),
    onLootSweep: (sweep) => {
      hud.showLootSweepBanner(sweep);
      hud.updatePouchPill(combatManager.expeditionPouch);
    },
    onPouchOverflow: () => openOverflowPrompt(),
    onSoulTetherExtract: () => hud.updatePouchPill(combatManager.expeditionPouch),
    onSafeHavenReady: ({ completedFloor, nextFloor, pouch }) => {
      hud.openSafeHavenModal({
        completedFloor,
        nextFloor,
        pouch,
        progression,
        onBrew: (recipeId, classKey) => {
          const res = progression.craftRecipe(recipeId, { targetClassKey: classKey, pouch, isSafeHaven: true });
          if (res.ok) {
            const liveUnit = combatManager.units.find((u) => u.data.faction === Faction.RADIANT && u.data.archetype === classKey);
            const op = progression.getOperative(classKey);
            if (liveUnit && op?.loadout?.beltSlots) {
              liveUnit.satchelCharges = op.loadout.beltSlots
                .slice(0, liveUnit.getResolvedStats().satchelCapacity ?? 2)
                .map((s) => liveUnit._buildSatchelSlot(s, 2))
                .filter(Boolean);
              combatManager.saveSquadRunState();
            }
          }
          return res;
        },
        onDonate: (itemId) => progression.donateToOutpost(itemId, 1, pouch),
        onExtractNow: () => {
          combatManager.extractExpeditionToHub('Safe Haven Extraction');
          combatManager._finalizeMission(true);
          enterTownHub();
        },
        onPressDeeper: () => {
          combatManager.saveSquadRunState();
          const choices = combatManager.getRelicDraftChoices();
          if (choices.length > 0) {
            hud.showRelicDraft(choices, (relicId) => {
              if (relicId) combatManager.grantRelic(relicId);
              soundManager.playClick();
              restartBattle(hud.selectedRoom, hud.getMissionOptions(), nextFloor);
            });
          } else {
            restartBattle(hud.selectedRoom, hud.getMissionOptions(), nextFloor);
          }
        }
      });
    },
    onEncounterCleared: (clearedRoomIds = []) => {
      for (const rid of clearedRoomIds) minimap.markCleared(rid);
      enterFreeRoamMode();
    }
  }
);

const debugPanel = new DebugPanel(
  combatManager,
  () => ({ room: hud.selectedRoom, options: hud.getMissionOptions() }),
  () => {
    cancelStagedAction();
    if (gameMode === 'TURN_BASED_COMBAT') {
      sceneCtrl.refreshSpatialOverlays(
        combatManager.activeUnit,
        inputMode,
        combatManager.units,
        combatManager.state === CombatState.PLAYER_INPUT,
        meleeApproachDirection,
        { adjacentCaches: combatManager.activeUnit ? combatManager.getAdjacentLootCaches(combatManager.activeUnit) : [] }
      );
    }
  },
  (wave) => restartBattle(hud.selectedRoom, hud.getMissionOptions(), wave),
  sceneCtrl.renderer
);
if (session.debug) debugPanel.show();

const refreshCombatOverlaysOnly = () => {
  cancelStagedAction();
  if (gameMode === 'TURN_BASED_COMBAT') {
    const adjacentCaches = combatManager.activeUnit ? combatManager.getAdjacentLootCaches(combatManager.activeUnit) : [];
    sceneCtrl.refreshSpatialOverlays(
      combatManager.activeUnit,
      inputMode,
      combatManager.units,
      combatManager.state === CombatState.PLAYER_INPUT && !stagedAction,
      meleeApproachDirection,
      { adjacentCaches }
    );
    hud.render({
      state: combatManager.state,
      activeUnit: combatManager.activeUnit,
      turnOrder: combatManager.getTurnOrderPreview(10),
      logs: combatManager.logs,
      wave: combatManager.wave,
      maxWaves: combatManager.maxWaves,
      maxUltimateUses: combatManager.getUltimateUseCap(),
      damageLabMode: Boolean(combatManager.damageLabMode),
      adjacentCaches
    });
  }
};

const damageLabPanel = new DamageLabPanel(combatManager, {
  onRefreshOverlays: refreshCombatOverlaysOnly,
  onExitLab: () => exitDamageLabMode(true)
});
combatManager.onAttackResolved = (report) => {
  damageLabPanel.showLastResult(report);
};

function enterDamageLabMode(playerKey = 'knight') {
  stagedAction = null;
  hud.closeMenuDrawer();
  hud.setLiveStructureControl(false);
  hud.setStagedAction(null);
  hud.clearGhostTargetBadges();
  sceneCtrl.clearOverlays();
  sceneCtrl.vfx.reset();
  freeRoam.exitFreeRoam();
  patrolMgr.initPods([]);
  patrolMgr.setVisible(false);
  minimap.setFloor(null);
  const atBar = document.getElementById('hud-at-bar');
  if (atBar) atBar.hidden = true;
  document.getElementById('app')?.classList.remove('is-town-hub');
  if (townInteractionPrompt) townInteractionPrompt.hidden = true;
  document.getElementById('app')?.classList.add('is-damage-lab');
  document.getElementById('btn-damage-lab')?.classList.add('is-active');
  sceneCtrl.scene.background.setHex(0x0d1118);
  sceneCtrl.desiredRadius = 42;
  sceneCtrl.currentRadius = 42;
  sceneCtrl.desiredPitch = Math.atan(1 / Math.SQRT2);
  sceneCtrl.cameraPitch = sceneCtrl.desiredPitch;
  hud.setFloorReadout('DAMAGE LAB', '1-ROOM');

  sceneCtrl.panKeysEnabled = true;
  gameMode = 'TURN_BASED_COMBAT';
  inputMode = 'move';
  combatManager.startDamageLab(playerKey);
  if (btnFowToggle) btnFowToggle.textContent = 'FoW: Off';
  damageLabPanel.open();
}

function exitDamageLabMode(reloadDungeon = false) {
  damageLabPanel.close();
  const atBar = document.getElementById('hud-at-bar');
  if (atBar) atBar.hidden = false;
  document.getElementById('app')?.classList.remove('is-damage-lab');
  document.getElementById('btn-damage-lab')?.classList.remove('is-active');
  if (combatManager.damageLabMode) {
    combatManager.exitDamageLab();
    if (btnFowToggle) btnFowToggle.textContent = combatManager.fowDisabled ? 'FoW: Off' : 'FoW: On';
  }
  if (reloadDungeon) {
    restartBattle(hud.selectedRoom, hud.getMissionOptions(), 1);
  }
}

function refreshFreeRoamHud() {
  if (gameMode === 'AMBUSH_SETUP') {
    const setup = freeRoam.ambushSetup;
    if (!setup) return;
    hud.renderAmbushSetup({
      units: combatManager.units.filter((unit) => unit.data.faction === Faction.RADIANT),
      selectedUnit: freeRoam.ambushUnit,
      round: setup.round,
      actedIds: setup.actedIds,
      busy: ambushTurnBusy || setup.busy,
      onSelect: (index) => {
        freeRoam.selectAmbushUnit(index);
        refreshFreeRoamHud();
      },
      onHold: () => runAmbushAction(() => freeRoam.holdAmbushUnit()),
      onCancel: cancelAmbushSetup,
      onCommit: commitAmbushSetup,
      onNextRound: () => {
        if (freeRoam.beginNextAmbushRound()) refreshFreeRoamHud();
      }
    });
    updateAmbushMovePreview();
    return;
  }

  hud.renderFreeRoam(
    freeRoam.leader,
    combatManager.wave,
    combatManager.maxWaves,
    () => freeRoam.attemptFieldStrike(patrolMgr.pods),
    combatManager.dungeonState,
    startAmbushSetup,
    patrolMgr.canStartAmbushSetup()
  );
}

function refreshAmbushVisibility() {
  const players = combatManager.units.filter((unit) =>
    unit.data.faction === Faction.RADIANT && !unit.isDead()
  );
  sceneCtrl.grid.recomputeVisibility(players);
  patrolMgr.refreshAmbushVision();
  const focus = freeRoam.ambushUnit || freeRoam.leader;
  const cell = focus ? sceneCtrl.grid.worldToGrid(focus.mesh.position) : null;
  minimap.render(cell, patrolMgr.pods, sceneCtrl.grid);
}

function updateAmbushMovePreview() {
  sceneCtrl.clearOverlays();
  const unit = freeRoam.ambushUnit;
  if (!unit || !freeRoam.ambushSetup || freeRoam.ambushSetup.actedIds.has(unit.id)) return;
  sceneCtrl.showReachableCells(freeRoam.getAmbushMoveOptions(patrolMgr.getSetupEnemies()));
}

function startAmbushSetup() {
  if (gameMode !== 'FREE_ROAM' || !patrolMgr.canStartAmbushSetup()) return;
  if (!freeRoam.beginAmbushSetup()) return;
  gameMode = 'AMBUSH_SETUP';
  document.getElementById('app')?.classList.add('has-ambush-dock');
  ambushTurnBusy = false;
  sceneCtrl.panKeysEnabled = true;
  sceneCtrl.clearOverlays();
  patrolMgr.setAmbushSetup(true);
  refreshAmbushVisibility();
  refreshFreeRoamHud();
}

function cancelAmbushSetup() {
  if (gameMode !== 'AMBUSH_SETUP' || ambushTurnBusy) return;
  freeRoam.cancelAmbushSetup();
  document.getElementById('app')?.classList.remove('has-ambush-dock');
  patrolMgr.setAmbushSetup(false);
  gameMode = 'FREE_ROAM';
  sceneCtrl.panKeysEnabled = false;
  sceneCtrl.clearOverlays();
  updateFreeRoamVisibility(true);
  refreshFreeRoamHud();
}

async function runAmbushAction(action) {
  if (gameMode !== 'AMBUSH_SETUP' || ambushTurnBusy) return;
  ambushTurnBusy = true;
  refreshFreeRoamHud();
  try {
    const actedUnit = await action();
    if (!actedUnit) return;
    refreshAmbushVisibility();
    const encounter = await patrolMgr.advanceAmbushTurn(
      combatManager.units.filter((unit) => unit.data.faction === Faction.RADIANT)
    );
    if (encounter) {
      const lastMovingUnit = combatManager.units.find((unit) =>
        unit.id === freeRoam.ambushSetup?.lastMovedUnitId
      );
      await triggerCombatFromRoam({ ...encounter, striker: lastMovingUnit || freeRoam.ambushUnit || encounter.striker });
      return;
    }
    refreshAmbushVisibility();
  } finally {
    ambushTurnBusy = false;
    if (gameMode === 'AMBUSH_SETUP') refreshFreeRoamHud();
  }
}

function commitAmbushSetup() {
  if (
    gameMode !== 'AMBUSH_SETUP' ||
    ambushTurnBusy ||
    !freeRoam.isAmbushRoundComplete()
  ) return;
  const setup = freeRoam.ambushSetup;
  const striker = combatManager.units.find((unit) => unit.id === setup.lastMovedUnitId) ||
    freeRoam.ambushUnit ||
    freeRoam.leader;
  const availablePods = patrolMgr.pods.filter((pod) =>
    !pod.defeated && !pod.inCombat && pod.state === 'PATROL' &&
    pod.units.some((unit) => !unit.isDead())
  );
  if (!striker || availablePods.length === 0) return;
  const pod = availablePods.reduce((nearest, candidate) => {
    const candidateDistance = Math.min(...candidate.units.filter((unit) => !unit.isDead()).map((unit) =>
      unit.mesh.position.distanceTo(striker.mesh.position)
    ));
    if (!nearest || candidateDistance < nearest.distance) return { pod: candidate, distance: candidateDistance };
    return nearest;
  }, null)?.pod;
  if (!pod) return;
  triggerCombatFromRoam({ pod, opening: 'AMBUSH', struckEnemy: null, striker });
}

let _lastFoWCellKey = '';
function updateFreeRoamVisibility(force = false) {
  const leader = freeRoam.leader;
  if (!leader) return;
  const lc = sceneCtrl.grid.worldToGrid(leader.mesh.position);
  const key = `${lc.x},${lc.y}`;
  if (!force && key === _lastFoWCellKey) return;
  _lastFoWCellKey = key;
  const players = combatManager.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());
  sceneCtrl.grid.recomputeVisibility(players);
}

function enterFreeRoamMode() {
  document.getElementById('app')?.classList.remove('is-town-hub');
  if (townInteractionPrompt) townInteractionPrompt.hidden = true;
  document.getElementById('app')?.classList.remove('has-ambush-dock');
  patrolMgr.setAmbushSetup(false);
  gameMode = 'FREE_ROAM';
  freeRoam.moveSpeed = 5.5;
  sceneCtrl.panKeysEnabled = false;
  sceneCtrl.clearOverlays();
  patrolMgr.setVisible(true);
  freeRoam.strikeRangeRing.visible = true;
  freeRoam.enterFreeRoam();
  updateFreeRoamVisibility(true);
  refreshFreeRoamHud();
}

function getNearbyTownStation(maxDistance = 5.2) {
  const leader = freeRoam.leader;
  if (!leader || !townHubLayout) return null;
  let nearest = null;
  let nearestDistance = maxDistance;
  for (const station of townHubLayout.stations) {
    const worldPos = sceneCtrl.grid.gridToWorld(station.cell.x, station.cell.y);
    if (Math.abs((leader.mesh.position.y - 0.9) - worldPos.y) > 1.5) continue;
    const distance = Math.hypot(
      leader.mesh.position.x - worldPos.x,
      leader.mesh.position.z - worldPos.z
    );
    if (distance < nearestDistance) {
      nearest = station;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function interactWithTownStation(station) {
  if (!station || gameMode !== 'TOWN_HUB') return;
  if (station.action === 'missions') hud.openMissionSetup();
  else if (station.action === 'damage_lab') enterDamageLabMode();
  else hud.openAcademy(station.action);
}

let _lastTownDistrictId = '';
let _lastTownMapKey = '';
let _lastTownElev = null;
function updateTownHubDistrictReadout() {
  const leader = freeRoam.leader;
  if (!leader || !townHubLayout?.districts || gameMode !== 'TOWN_HUB') return;
  const lc = sceneCtrl.grid.worldToGrid(leader.mesh.position);
  const match = townHubLayout.districts.find(
    (d) => lc.x >= d.rect.x1 && lc.x <= d.rect.x2 && lc.y >= d.rect.y1 && lc.y <= d.rect.y2
  );
  const id = match?.id || 'commons';
  if (id !== _lastTownDistrictId) {
    _lastTownDistrictId = id;
    hud.setFloorReadout(match?.name || 'AETHERHOLD', match?.subtitle || 'CITY HUB');
  }
}

function fastTravelToTownStation(station) {
  if (!station || !townHubLayout || gameMode !== 'TOWN_HUB') return;
  const grid = sceneCtrl.grid;
  const targetElev = grid.getElevation(station.cell.x, station.cell.y);
  const offsets = [
    [0, 0],
    [-1, 0],
    [1, 0],
    [0, 1],
    [0, -1],
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1]
  ];
  const validCells = [];
  for (const [dx, dy] of offsets) {
    const cx = station.cell.x + dx;
    const cy = station.cell.y + dy;
    if (!grid.inBounds(cx, cy)) continue;
    if (grid.isSolid(cx, cy)) continue;
    if (grid.getElevation(cx, cy) !== targetElev) continue;
    validCells.push({ x: cx, y: cy });
  }
  if (validCells.length === 0) validCells.push({ x: station.cell.x, y: station.cell.y });

  const players = combatManager.units.filter((u) => u.data.faction === Faction.RADIANT);
  const leader = freeRoam.leader;
  let followerIdx = 1;
  for (const unit of players) {
    if (unit.gridPos && grid.inBounds(unit.gridPos.x, unit.gridPos.y)) {
      if (grid.getOccupant(unit.gridPos.x, unit.gridPos.y, unit.surfaceId) === unit) {
        grid.setOccupant(unit.gridPos.x, unit.gridPos.y, null, unit.surfaceId);
      }
    }
    const cell = unit === leader ? validCells[0] : (validCells[followerIdx++] || validCells[0]);
    unit.gridPos = { x: cell.x, y: cell.y };
    unit.surfaceId = 'surface_0';
    unit.mesh.position.copy(grid.gridToWorld(cell.x, cell.y, 0.9));
    grid.setOccupant(cell.x, cell.y, unit);
  }

  freeRoam.clickWaypoints = [];
  freeRoam.destMarker.visible = false;
  if (leader) {
    freeRoam.breadcrumbs = [{ pos: leader.mesh.position.clone(), surfaceId: 'surface_0' }];
    const camPos = grid.gridToWorld(station.cell.x, station.cell.y, 0);
    sceneCtrl.snapCameraTarget(camPos);
    sceneCtrl.vfx.spawnShockwave(leader.mesh.position, station.color || 0x38bdf8, 1.8, 0.42);
    hud.renderUnitCard(leader);
  }
  _lastTownMapKey = `${station.cell.x},${station.cell.y}`;
  _lastTownElev = targetElev;
  updateTownHubDistrictReadout();
  updateTownHubPrompt();
  minimap.renderTownHub(station.cell, grid);
}

function updateTownHubPrompt() {
  if (!townInteractionPrompt || gameMode !== 'TOWN_HUB') return;
  const station = getNearbyTownStation();
  if (!station) {
    townInteractionPrompt.hidden = true;
    return;
  }
  const position = sceneCtrl.grid.gridToWorld(station.cell.x, station.cell.y, 3.5);
  const screen = sceneCtrl.projectToScreen(position);
  townInteractionPrompt.textContent = `[E] ${station.title}`;
  townInteractionPrompt.style.left = `${Math.max(140, Math.min(window.innerWidth - 140, screen.x))}px`;
  townInteractionPrompt.style.top = `${Math.max(74, screen.y)}px`;
  townInteractionPrompt.hidden = false;
}

function syncTownHubParty(preserveHp = false) {
  if (!townHubLayout) return [];
  const desiredKeys = progression.getActiveSquadKeys();
  const existingRadiants = combatManager.units.filter((u) => u.data.faction === Faction.RADIANT);
  for (const unit of combatManager.units) {
    if (unit.data.faction !== Faction.RADIANT) {
      if (unit.gridPos) sceneCtrl.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, null, unit.surfaceId || 'surface_0');
      unit.dispose();
    }
  }

  const rosterMatches =
    existingRadiants.length === desiredKeys.length &&
    existingRadiants.every((u, idx) => u.data.archetype === desiredKeys[idx]);

  let players;
  if (!rosterMatches) {
    for (const unit of existingRadiants) {
      if (unit.gridPos) sceneCtrl.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, null, unit.surfaceId || 'surface_0');
      unit.dispose();
    }
    players = combatManager.createHubParty(townHubLayout.spawnCells);
  } else {
    players = existingRadiants;
    combatManager.units = players;
    combatManager.pods = [];
    combatManager.timeline = [];
    combatManager.activeUnit = null;
    combatManager.dungeonFloor = null;
    combatManager.dungeonState = null;
    combatManager.state = CombatState.BATTLE_START;
    for (const unit of players) {
      unit.clearStatuses?.();
      const profile = progression.getOperativeCombatProfile(unit.data.archetype);
      if (profile) unit.applyOperativeProfile(profile, { preserveHp });
      if (unit.isDead()) unit.applyStatUpdate({ resetHp: true });
      unit.reviveVisuals?.();
      unit.setActiveHighlight(false);
    }
  }

  players.forEach((unit, index) => {
    const spawn = townHubLayout.spawnCells[index] || townHubLayout.spawnCells[0];
    if (unit.gridPos && sceneCtrl.grid.inBounds(unit.gridPos.x, unit.gridPos.y)) {
      if (sceneCtrl.grid.getOccupant(unit.gridPos.x, unit.gridPos.y, unit.surfaceId) === unit) {
        sceneCtrl.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, null, unit.surfaceId);
      }
    }
    unit.gridPos = { x: spawn.x, y: spawn.y };
    unit.surfaceId = 'surface_0';
    unit.mesh.position.copy(sceneCtrl.grid.gridToWorld(spawn.x, spawn.y, 0.9));
    unit.mesh.visible = true;
    sceneCtrl.grid.setOccupant(spawn.x, spawn.y, unit);
  });

  freeRoam.setUnits(players);
  return players;
}

function enterTownHub() {
  exitDamageLabMode(false);
  hud.setLiveStructureControl(false);
  combatManager.resetExpeditionResources();
  cancelStagedAction();
  hud.closeModals();
  freeRoam.exitFreeRoam();
  patrolMgr.setAmbushSetup(false);
  patrolMgr.setVisible(false);
  patrolMgr.initPods([]);
  combatManager.clearLingeringZones();
  combatManager.clearDroppedCaches();
  hud.updatePouchPill(combatManager.expeditionPouch);
  sceneCtrl.vfx.reset();
  sceneCtrl.clearOverlays();

  for (const unit of combatManager.units) {
    if (unit.data.faction !== Faction.RADIANT) unit.dispose();
  }
  combatManager.units = combatManager.units.filter((unit) => unit.data.faction === Faction.RADIANT);

  townHubLayout = buildTownHub(sceneCtrl.grid);
  const players = syncTownHubParty(false);
  combatManager.tileVolatility.clear();

  freeRoam.moveSpeed = 8.0;
  freeRoam.strikeRangeRing.visible = false;
  freeRoam.enterFreeRoam();
  sceneCtrl.panKeysEnabled = false;
  const spawn = townHubLayout.spawnCells[0];
  const camFocus = sceneCtrl.grid.gridToWorld(spawn.x, spawn.y, 0);
  sceneCtrl.desiredTarget.copy(camFocus);
  sceneCtrl.cameraTarget.copy(camFocus);
  sceneCtrl.desiredRadius = 56;
  sceneCtrl.currentRadius = 56;
  sceneCtrl.desiredPitch = Math.PI * 38 / 180;
  sceneCtrl.cameraPitch = sceneCtrl.desiredPitch;
  sceneCtrl.scene.background.setHex(0x9eb7bc);
  minimap.setTownHub(townHubLayout);
  minimap.renderTownHub(spawn, sceneCtrl.grid);
  document.getElementById('app')?.classList.remove('has-ambush-dock');
  document.getElementById('app')?.classList.add('is-town-hub');
  if (townInteractionPrompt) townInteractionPrompt.hidden = true;
  hud.renderRelicPills([]);
  hud.renderTownHub(freeRoam.leader, players, townHubLayout.stations, fastTravelToTownStation);
  _lastTownDistrictId = '';
  _lastTownMapKey = `${spawn.x},${spawn.y}`;
  _lastTownElev = sceneCtrl.grid.getElevation(spawn.x, spawn.y);
  gameMode = 'TOWN_HUB';
  updateTownHubDistrictReadout();
}

async function triggerCombatFromRoam(encounter) {
  if (gameMode !== 'FREE_ROAM' && gameMode !== 'AMBUSH_SETUP') return;
  gameMode = 'TRANSITION_TO_COMBAT';
  document.getElementById('app')?.classList.remove('has-ambush-dock');
  const leaderPos = encounter.striker?.mesh?.position || freeRoam.leader?.mesh?.position;
  freeRoam.exitFreeRoam();
  patrolMgr.setAmbushSetup(false);
  encounter.pod.inCombat = true;

  // Hard 2-pod active combat cap: merge at most 1 nearest other ALERT pod; disengage any 3rd+
  // Only nearby ALERT pods (those that also noticed the player) join; far-away pods never do.
  const otherAlert = selectMergePods(patrolMgr.pods, encounter.pod, leaderPos, MERGE_RADIUS_TILES * sceneCtrl.grid.tileSize, 99);

  const extraPods = otherAlert.slice(0, 1);
  for (const ep of extraPods) ep.inCombat = true;
  for (const overflow of otherAlert.slice(1)) {
    patrolMgr.disengagePod(overflow);
  }

  patrolMgr.setVisible(false);
  sceneCtrl.panKeysEnabled = true;

  hud.showEncounterBanner(encounter.opening);
  await new Promise((r) => setTimeout(r, 250));

  gameMode = 'TURN_BASED_COMBAT';
  await combatManager.beginRoamEncounter({ ...encounter, extraPods });
}

function restartBattle(room, opts, wave = 1) {
  const isFixedLandmark = room === 'fixed_structure' || (typeof room === 'string' && room.startsWith('landmark:'));
  exitDamageLabMode(false);
  stagedAction = null;
  hud.setStagedAction(null);
  hud.clearGhostTargetBadges();
  sceneCtrl.clearOverlays();
  sceneCtrl.vfx.reset();
  document.getElementById('app')?.classList.remove('is-town-hub');
  if (townInteractionPrompt) townInteractionPrompt.hidden = true;
  sceneCtrl.scene.background.setHex(0x0d1118);
  sceneCtrl.desiredRadius = isFixedLandmark ? 52 : 42;
  sceneCtrl.currentRadius = sceneCtrl.desiredRadius;
  sceneCtrl.desiredPitch = Math.atan(1 / Math.SQRT2);
  sceneCtrl.cameraPitch = sceneCtrl.desiredPitch;
  const { playerUnits, pods, floor } = combatManager.setupRoamArena(room, opts, wave);
  hud.setLiveStructureControl(isFixedLandmark, combatManager.activeStructureId || 'ziggurat');
  if (isFixedLandmark && hud.selectRoomType) {
    hud.selectRoomType.value = 'fixed_structure';
    hud.selectedRoom = 'fixed_structure';
  }
  hud.updatePouchPill(combatManager.expeditionPouch);
  minimap.revealAll = Boolean(combatManager.fowDisabled);
  if (btnFowToggle) btnFowToggle.textContent = combatManager.fowDisabled ? 'FoW: Off' : 'FoW: On';
  hud.renderRelicPills(combatManager.runRelics.map(getRelicById).filter(Boolean));
  freeRoam.setUnits(playerUnits);
  patrolMgr.initPods(pods);
  minimap.setFloor(floor);
  minimap.render(floor?.playerSpawn, patrolMgr.pods, sceneCtrl.grid);
  enterFreeRoamMode();
}

function handleActionButton(act) {
  if (combatManager.isBusy) return;
  if (act.startsWith('melee-direction:')) setMeleeApproachDirection(act.slice(16));
  else if (act === 'move') selectMode('move');
  else if (act === 'face') selectMode(inputMode === 'face' ? 'move' : 'face');
  else if (act === 'projectile') selectMode('projectile');
  else if (act === 'melee') selectMode('melee');
  else if (act === 'loot_cache') selectMode('loot_cache');
  else if (act === 'overwatch') triggerOverwatch();
  else if (act === 'hunker') triggerHunker();
  else if (act === 'trophy') triggerTrophySkill();
  else if (act.startsWith('directional:')) triggerDirectionalArt(act.slice(12));
  else if (act.startsWith('ultimate:')) triggerUltimate(act.slice(9));
  else if (act === 'ultimate') triggerUltimate();
  else if (act.startsWith('consumable:')) triggerConsumable(act.slice(11));
  else if (act.startsWith('skill')) triggerSkillIndex(Number(act.slice(5)));
  else if (act === 'wait') triggerWait();
}

function selectMode(mode) {
  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) return;
  cancelStagedAction();
  inputMode = mode;
  if (mode !== 'melee') meleeApproachDirection = null;
  hud.setInputMode(mode);
  sceneCtrl.refreshSpatialOverlays(unit, inputMode, combatManager.units, true, meleeApproachDirection, {
    adjacentCaches: combatManager.getAdjacentLootCaches(unit)
  });
}

function triggerDirectionalArt(tier) {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT) return;
  if (!unit.canUseDirectionalArt(tier)) return;
  selectMode(`directional:${tier}`);
}

function triggerUltimate(mode = '') {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT) return;
  if (!unit.canUseUltimate(combatManager.getUltimateUseCap())) return;
  selectMode(`ultimate:${mode}`);
}

function setMeleeApproachDirection(direction) {
  meleeApproachDirection = direction === 'auto' || meleeApproachDirection === direction ? null : direction;
  const unit = combatManager.activeUnit;
  if (!unit) return;
  sceneCtrl.refreshSpatialOverlays(unit, 'melee', combatManager.units, true, meleeApproachDirection, {
    adjacentCaches: combatManager.getAdjacentLootCaches(unit)
  });
  hud.setInputMode('melee');
}

function triggerOverwatch() {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT) return;
  if (unit.ap < 1 || unit.hasStatus(StatusType.PINNED) || unit.hasStatus(StatusType.PANICKED)) return;
  cancelStagedAction();
  sceneCtrl.clearOverlays();
  combatManager.executeAction(unit, { type: 'overwatch' });
}

function triggerHunker() {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT || !unit.canAct) return;
  cancelStagedAction();
  sceneCtrl.clearOverlays();
  combatManager.executeAction(unit, { type: 'hunker' });
}

function triggerWait() {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT) return;
  cancelStagedAction();
  sceneCtrl.clearOverlays();
  combatManager.executeAction(unit, { type: 'wait' });
}

function triggerSkillIndex(idx) {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT) return;
  const skillId = unit.getSkillIds()[idx];
  const skill = SKILLS[skillId];
  if (!skill || !unit.canUseSkill(skillId)) return;

  if (skill.targetType === TargetType.SELF) {
    cancelStagedAction();
    sceneCtrl.clearOverlays();
    combatManager.executeAction(unit, { type: 'skill', skillId, targetCell: unit.gridPos, targetUnit: unit });
  } else {
    selectMode(`skill:${skillId}`);
  }
}

function triggerTrophySkill() {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT) return;
  const trophyId = unit.getTrophySkillId?.();
  const skill = trophyId ? SKILLS[trophyId] : null;
  if (!skill || !unit.canUseSkill(trophyId)) return;
  if (skill.targetType === TargetType.SELF) {
    cancelStagedAction();
    sceneCtrl.clearOverlays();
    combatManager.executeAction(unit, { type: 'skill', skillId: trophyId, targetCell: unit.gridPos, targetUnit: unit });
  } else {
    selectMode(`skill:${trophyId}`);
  }
}

function triggerConsumable(cid = null) {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT) return;
  const charges = unit.satchelCharges || [];
  let chosenId = cid;
  if (!chosenId) {
    const first = charges.find((c) => {
      const it = CONSUMABLES[c.id];
      if (!it || !unit.hasConsumableCharge(c.id)) return false;
      if (it.isCoating && unit.coatingUsedThisTurn) return false;
      const cost = unit.getConsumableApCost(c.id);
      return unit.ap >= cost || (cost > 0 && unit.hasZeroApAvailable);
    });
    chosenId = first?.id || null;
  }
  if (!chosenId) return;
  const item = CONSUMABLES[chosenId];
  const apCost = unit.getConsumableApCost ? unit.getConsumableApCost(chosenId) : (item?.apCost ?? 1);
  if (!item || !unit.hasConsumableCharge(chosenId) || (unit.ap < apCost && !unit.hasZeroApAvailable)) return;
  if (item.isCoating) {
    if (unit.coatingUsedThisTurn) return;
    cancelStagedAction();
    sceneCtrl.clearOverlays();
    combatManager.executeAction(unit, { type: 'consumable', consumableId: chosenId, targetCell: unit.gridPos, targetUnit: unit });
    return;
  }
  if (item.id === 'soul_tether_crystal') {
    cancelStagedAction();
    sceneCtrl.clearOverlays();
    combatManager.executeAction(unit, { type: 'consumable', consumableId: chosenId, targetCell: unit.gridPos, targetUnit: unit });
    return;
  }
  selectMode(`consumable:${chosenId}`);
}

function buildCandidateAction(cell) {
  const unit = combatManager.activeUnit;
  if (!unit) return null;
  const key = `${cell.x},${cell.y}`;

  if (inputMode === 'move' && sceneCtrl.cachedReachable.has(key)) {
    const info = sceneCtrl.cachedReachable.get(key);
    const apCost = info.apCost ?? 1;
    const path = sceneCtrl.grid.getMovePath(unit.gridPos, cell, unit.getEffectiveMoveRange() * apCost);
    if (path.length <= 1) return null;
    return {
      type: 'move',
      path,
      apCost,
      targetCell: { ...cell },
      atDelay: apCost * 15,
      label: apCost === 2 ? `Sprint (${path.length - 1} tiles)` : `Move (${path.length - 1} tiles)`
    };
  }

  if (inputMode.startsWith('directional:') || inputMode.startsWith('ultimate:')) {
    const isUltimate = inputMode.startsWith('ultimate:');
    const tier = inputMode.slice(isUltimate ? 'ultimate:'.length : 'directional:'.length);
    const ability = isUltimate ? CLASS_ULTIMATES[unit.data.archetype] : DIRECTIONAL_ART_TIERS[tier];
    if (!ability || !sceneCtrl.cachedTargets.has(key)) return null;
    if (isUltimate && !unit.canUseUltimate(combatManager.getUltimateUseCap())) return null;
    if (!isUltimate && !unit.canUseDirectionalArt(tier)) return null;
    return {
      type: isUltimate ? 'ultimate' : 'directional',
      tier: isUltimate ? undefined : tier,
      ultimateMode: isUltimate ? tier || 'VERTICAL' : undefined,
      targetCell: { ...cell, surfaceId: unit.surfaceId },
      aimAngleDeg: getAimAngleDeg(unit.gridPos, cell),
      atDelay: isUltimate || ability.apCost >= 2 ? 40 : 25,
      label: isUltimate
        ? `${ability.name}${unit.data.archetype === 'knight' ? ` (${tier || 'VERTICAL'})` : ''}`
        : `${tier} Directional Art → ${getAimAngleDeg(unit.gridPos, cell).toFixed(1)}°`
    };
  }

  if ((inputMode === 'projectile' || inputMode === 'melee' || (inputMode === 'move' && sceneCtrl.cachedTargets.has(key))) && sceneCtrl.cachedTargets.has(key)) {
    const { unit: targetUnit, movePath } = sceneCtrl.cachedTargets.get(key);
    const useMeleeId = unit.getBasicMeleeId();
    const attackId = inputMode === 'projectile' ? unit.getBasicProjectileId() : useMeleeId;
    const atk = BASIC_ATTACKS[attackId];
    if (movePath) {
      return {
        type: 'move_and_attack',
        path: movePath,
        attackId: useMeleeId,
        targetUnit,
        targetCell: { ...cell },
        atDelay: 15 + 20,
        label: `Move + ${atk.name} → ${targetUnit.data.name}`
      };
    }
    return {
      type: 'basic_attack',
      attackId,
      targetUnit,
      targetCell: { ...cell },
      atDelay: 20,
      label: `${atk.name} → ${targetUnit.data.name}`
    };
  }

  if (inputMode.startsWith('skill:') && sceneCtrl.cachedTargets.has(key)) {
    const skillId = inputMode.slice(6);
    const skill = SKILLS[skillId];
    const { unit: targetUnit, cell: targetCell, movePath } = sceneCtrl.cachedTargets.get(key);
    const effAoe = (skill.aoeRadius ?? 0) + (unit.getEffectiveAoeBonus ? unit.getEffectiveAoeBonus(skill) : 0);
    const nonMageAt = Boolean(skill.isTrophy && !unit.isMagicCapable) ? 15 : 0;
    if (movePath) {
      return {
        type: 'move_and_attack',
        path: movePath,
        skillId,
        targetCell,
        targetUnit,
        atDelay: 15 + 25 + nonMageAt,
        label: `Move + ${skill.name} → ${targetUnit.data.name}`
      };
    }
    return {
      type: 'skill',
      skillId,
      targetCell,
      targetUnit,
      aoeRadius: effAoe,
      atDelay: (skill.apCost >= 2 ? 40 : 25) + nonMageAt,
      label: `${skill.name}${targetUnit ? ` → ${targetUnit.data.name}` : ''}`
    };
  }

  if (inputMode.startsWith('consumable:') && sceneCtrl.cachedTargets.has(key)) {
    const cid = inputMode.slice(11);
    const item = CONSUMABLES[cid];
    if (!item) return null;
    const { unit: targetUnit, cell: targetCell } = sceneCtrl.cachedTargets.get(key);
    const apCost = unit.getConsumableApCost ? unit.getConsumableApCost(cid) : (item.apCost ?? 1);
    const nonMageAt = Boolean(item.isMagicRelic && !unit.isMagicCapable) ? 15 : 0;
    return {
      type: 'consumable',
      consumableId: cid,
      targetCell,
      targetUnit,
      aoeRadius: item.aoeRadius ?? 0,
      atDelay: (apCost >= 2 ? 25 : apCost === 0 ? 0 : 15) + nonMageAt,
      label: `${item.name}${targetUnit ? ` → ${targetUnit.data.name}` : ` (${targetCell.x}, ${targetCell.y})`}`
    };
  }

  if (inputMode === 'loot_cache' && sceneCtrl.cachedTargets.has(key)) {
    const { cache, cell: targetCell } = sceneCtrl.cachedTargets.get(key);
    return {
      type: 'loot_cache',
      cacheId: cache.id,
      targetCell,
      atDelay: 15,
      label: `Recover Loot Cache (${cache.items?.length || 1} stack)`
    };
  }
  return null;
}

function handleTileClick(cell) {
  if (gameMode === 'TOWN_HUB') {
    const station = townHubLayout?.stations.find((item) =>
      item.cell.x === cell.x && item.cell.y === cell.y
    );
    if (station && getNearbyTownStation()?.id === station.id) {
      interactWithTownStation(station);
      return;
    }
    freeRoam.setClickDestination(cell);
    return;
  }

  if (gameMode === 'AMBUSH_SETUP') {
    if (ambushTurnBusy) return;
    for (const pod of patrolMgr.pods) {
      if (pod.defeated || pod.inCombat) continue;
      for (const enemy of pod.units) {
        if (enemy.isDead()) continue;
        const enemyCell = sceneCtrl.grid.worldToGrid(enemy.mesh.position);
        if (
          enemyCell.x === cell.x &&
          enemyCell.y === cell.y &&
          (enemy.surfaceId || 'surface_0') === (cell.surfaceId || 'surface_0')
        ) {
          if (freeRoam.attemptAmbushStrike(patrolMgr.pods, enemy)) return;
        }
      }
    }
    runAmbushAction(() => freeRoam.moveAmbushUnit(
      { x: cell.x, y: cell.y, surfaceId: cell.surfaceId || freeRoam.ambushUnit?.surfaceId },
      patrolMgr.getSetupEnemies()
    ));
    return;
  }

  if (gameMode === 'FREE_ROAM') {
    // Check if clicking near a patrolling enemy to Field Strike
    for (const pod of patrolMgr.pods) {
      if (pod.defeated) continue;
      for (const enemy of pod.units) {
        if (enemy.isDead()) continue;
        const ec = sceneCtrl.grid.worldToGrid(enemy.mesh.position);
        if (ec.x === cell.x && ec.y === cell.y) {
          if (freeRoam.attemptFieldStrike(patrolMgr.pods, enemy)) return;
        }
      }
    }
    freeRoam.setClickDestination(cell);
    return;
  }

  if (gameMode !== 'TURN_BASED_COMBAT') return;
  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT || combatManager.isBusy) return;

  if (inputMode === 'face') {
    if (cell.x === unit.gridPos.x && cell.y === unit.gridPos.y) return;
    const angleDeg = getAimAngleDeg(unit.gridPos, cell);
    combatManager.executeAction(unit, { type: 'face', angleDeg, targetCell: { ...cell } }).then(() => {
      if (combatManager.state === CombatState.PLAYER_INPUT && combatManager.activeUnit === unit) {
        selectMode('move');
      }
    });
    return;
  }

  if (stagedAction && stagedAction.targetCell.x === cell.x && stagedAction.targetCell.y === cell.y) {
    commitStagedAction();
    return;
  }

  const candidate = buildCandidateAction(cell);
  if (!candidate) return;

  stagedAction = candidate;
  sceneCtrl.showLockedPreview(stagedAction);
  hud.setStagedAction(stagedAction);
  const ghostOrder = combatManager.previewATOrderWithDelay(unit, stagedAction.atDelay, 10);
  hud.renderATBar(ghostOrder, combatManager.wave, combatManager.maxWaves);
}

async function commitStagedAction() {
  if (!stagedAction || combatManager.isBusy) return;
  const action = stagedAction;
  const unit = combatManager.activeUnit;
  stagedAction = null;
  hud.setStagedAction(null);
  sceneCtrl.clearOverlays();
  hud.hideHoverTip();
  inputMode = 'move';
  await combatManager.executeAction(unit, action);
}

function cancelStagedAction() {
  if (!stagedAction) return;
  stagedAction = null;
  hud.setStagedAction(null);
  sceneCtrl.clearLockedPreview();
  if (latestPayload) hud.renderATBar(latestPayload.turnOrder || [], combatManager.wave, combatManager.maxWaves);
}

function handleTileHover(cell, pointerPos) {
  sceneCtrl.clearHover();
  hud.hideHoverTip();
  hud.clearGhostTargetBadges();
  if (!cell || stagedAction) {
    damageLabPanel.clearPreview();
    return;
  }

  if (gameMode === 'AMBUSH_SETUP') {
    const unit = freeRoam.ambushUnit;
    if (!unit || ambushTurnBusy || freeRoam.ambushSetup.actedIds.has(unit.id)) return;
    const options = freeRoam.getAmbushMoveOptions(patrolMgr.getSetupEnemies());
    if (!options.some((candidate) =>
      candidate.x === cell.x &&
      candidate.y === cell.y &&
      (candidate.surfaceId || 'surface_0') === (cell.surfaceId || unit.surfaceId || 'surface_0')
    )) return;
    const start = {
      ...sceneCtrl.grid.worldToGrid(unit.mesh.position),
      surfaceId: unit.surfaceId || 'surface_0'
    };
    const path = sceneCtrl.grid.getMovePath(start, cell, unit.getEffectiveMoveRange());
    if (path.length > 1) sceneCtrl.showHoverMoveAndTarget(path, cell);
    return;
  }

  if (gameMode === 'FREE_ROAM') {
    damageLabPanel.clearPreview();
    // Free-roam: preview the click-to-move route from the leader to the hovered tile
    const leader = freeRoam.leader;
    if (!leader || !sceneCtrl.grid.isCellExplored(cell.x, cell.y)) return;
    const startCell = {
      ...sceneCtrl.grid.worldToGrid(leader.mesh.position),
      surfaceId: leader.surfaceId || 'surface_0'
    };
    const path = sceneCtrl.grid.getMovePath(startCell, cell);
    if (path.length > 1) sceneCtrl.showHoverMoveAndTarget(path, cell);
    return;
  }

  if (gameMode === 'TOWN_HUB') {
    const leader = freeRoam.leader;
    if (!leader) return;
    const start = {
      ...sceneCtrl.grid.worldToGrid(leader.mesh.position),
      surfaceId: leader.surfaceId || 'surface_0'
    };
    const path = sceneCtrl.grid.getMovePath(start, cell);
    if (path.length > 1) sceneCtrl.showHoverMoveAndTarget(path, cell);
    return;
  }

  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) return;

  if (inputMode === 'face') {
    damageLabPanel.clearPreview();
    sceneCtrl.previewFaceDirection(unit, cell);
    if (cell.x === unit.gridPos.x && cell.y === unit.gridPos.y) {
      hud.showHoverTip('Face Direction · Hover an outer tile to aim frontal ±45° block (0 AP)', pointerPos);
    } else {
      const deg = getAimAngleDeg(unit.gridPos, cell);
      const dirs = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
      const cardinal = dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
      hud.showHoverTip(`Face ${cardinal} (${Math.round(deg)}°) · 0 AP · Frontal Shield Block ±45°`, pointerPos);
    }
    return;
  }

  if (inputMode.startsWith('directional:') || inputMode.startsWith('ultimate:')) {
    const isUltimate = inputMode.startsWith('ultimate:');
    const tier = inputMode.slice(isUltimate ? 'ultimate:'.length : 'directional:'.length);
    const range = isUltimate
      ? CLASS_ULTIMATES[unit.data.archetype]?.range
      : DIRECTIONAL_ART_TIERS[tier]?.range;
    const distance = Math.hypot(cell.x - unit.gridPos.x, cell.y - unit.gridPos.y);
    if (!range || distance <= 0 || distance > range || !sceneCtrl.cachedTargets.has(`${cell.x},${cell.y}`)) return;
    const angle = getAimAngleDeg(unit.gridPos, cell);
    hud.showHoverTip(`${isUltimate ? 'ULTIMATE' : `${tier} DIRECTIONAL ART`} · ${distance.toFixed(1)} tiles · ${angle.toFixed(1)}°`, pointerPos);
    return;
  }

  const key = `${cell.x},${cell.y}`;
  const gridCell = sceneCtrl.grid.getCell(cell.x, cell.y);
  const elev = sceneCtrl.grid.getElevation(cell.x, cell.y);
  const elevTag = elev !== 0 ? ` · Elev ${elev > 0 ? '+' : ''}${elev}` : '';
  const fragileTag = gridCell?.isBridge && gridCell?.isFragileBridge && gridCell?.bridgeIntact ? ' · [Fragile Bridge]' : '';
  const zone = combatManager.getLingeringZoneAt(cell.x, cell.y);
  const zoneTag = zone ? ` · ${zone.kind} (${zone.turnsRemaining}T)` : '';
  const volatility = combatManager.getTileVolatility(cell.x, cell.y);
  const volTag = volatility > 0 ? ` · Vol ${volatility}%` : '';

  if (inputMode === 'move' && sceneCtrl.cachedReachable.has(key)) {
    damageLabPanel.clearPreview();
    const info = sceneCtrl.cachedReachable.get(key);
    const isSprint = info.apCost === 2;
    const path = sceneCtrl.grid.getMovePath(unit.gridPos, cell, unit.getEffectiveMoveRange() * (isSprint ? 2 : 1));
    sceneCtrl.showHoverPath(path, isSprint);

    // Ghost LoS & per-enemy hit/cover badges from hovered destination tile
    const projAtk = BASIC_ATTACKS[unit.getBasicProjectileId()];
    if (projAtk) {
      const ghostMatches = [];
      const projRange = projAtk.range + (unit.getEffectiveRangeBonus ? unit.getEffectiveRangeBonus(projAtk) : 0);
      for (const e of combatManager.units) {
        if (e.isDead() || e.data.faction === Faction.RADIANT) continue;
        if (!sceneCtrl.grid.isCellVisible(e.gridPos.x, e.gridPos.y)) continue;
        const dist = Math.abs(e.gridPos.x - cell.x) + Math.abs(e.gridPos.y - cell.y);
        const effRange = sceneCtrl.grid.getElevationScaledRange(projRange, cell, e.gridPos);
        if (dist <= effRange && sceneCtrl.grid.hasLineOfSight(cell, e.gridPos)) {
          const eCov = sceneCtrl.grid.getCoverAgainst(cell, e.gridPos);
          const prev = calculateAttackPreview(unit, e, projAtk, {
            cover: eCov,
            isFlanked: eCov === CoverType.NONE,
            isMelee: false,
            hasAtCritBonus: Boolean(unit.hasAtCritBonus),
            attackerElevation: elev,
            defenderElevation: sceneCtrl.grid.getElevation(e.gridPos.x, e.gridPos.y),
            distance: dist
          });
          ghostMatches.push({
            unit: e,
            hitChance: prev.hitChance,
            flanked: eCov === CoverType.NONE,
            coverLabel: eCov === CoverType.FULL ? 'FULL' : 'HALF'
          });
        }
      }
      if (ghostMatches.length > 0) {
        sceneCtrl.showGhostSightlines(cell, ghostMatches);
        hud.showGhostTargetBadges(ghostMatches, (p) => sceneCtrl.projectToScreen(p));
      }
    }

    const cov = sceneCtrl.grid.getBestAdjacentCover(cell.x, cell.y);
    const covText = cov === CoverType.FULL ? ' · Full Cover (+40% Def)' : cov === CoverType.HALF ? ' · Half Cover (+20% Def)' : '';
    const extraTags = `${covText}${elevTag}${fragileTag}${zoneTag}${volTag}`;
    if (isSprint) hud.showHoverTip(`SPRINT (2 AP · Ends Turn)${extraTags}`, pointerPos);
    else if (extraTags) hud.showHoverTip(`Move (1 AP)${extraTags}`, pointerPos);
    return;
  }

  if (
    (inputMode === 'projectile' ||
      inputMode === 'melee' ||
      inputMode === 'move' ||
      inputMode === 'loot_cache' ||
      inputMode.startsWith('skill:') ||
      inputMode.startsWith('consumable:')) &&
    sceneCtrl.cachedTargets.has(key)
  ) {
    const target = sceneCtrl.cachedTargets.get(key);
    if (inputMode === 'loot_cache') {
      damageLabPanel.clearPreview();
      const cache = target.cache;
      const previewList = (cache?.items || []).map((i) => `${i.count}× ${i.itemId}`).join(', ');
      hud.showHoverTip(`Recover Loot Cache (1 AP) — ${previewList}`, pointerPos);
    } else if (inputMode.startsWith('consumable:')) {
      damageLabPanel.clearPreview();
      const item = CONSUMABLES[inputMode.slice(11)];
      if (item) {
        sceneCtrl.showHoverArea(cell, item.aoeRadius ?? 0);
        const tLabel = target.unit ? target.unit.data.name : `(${cell.x}, ${cell.y})`;
        const attuneTag = item.isMagicRelic && !unit.isMagicCapable ? ' · ⚠ Non-Mage (2AP, +15AT, Miscast)' : '';
        hud.showHoverTip(`${item.name} → ${tLabel}${attuneTag}${fragileTag}${zoneTag}${volTag}`, pointerPos);
      }
    } else if (target.unit && target.unit.data.faction !== Faction.RADIANT) {
      const skill = inputMode === 'projectile'
        ? BASIC_ATTACKS[unit.getBasicProjectileId()]
        : (inputMode === 'melee' || inputMode === 'move')
        ? BASIC_ATTACKS[unit.getBasicMeleeId()]
        : SKILLS[inputMode.slice(6)];
      const attackerPos = target.movePath ? target.movePath[target.movePath.length - 1] : unit.gridPos;
      const dist = Math.abs(attackerPos.x - target.unit.gridPos.x) + Math.abs(attackerPos.y - target.unit.gridPos.y);
      const cover = sceneCtrl.grid.getCoverAgainst(attackerPos, target.unit.gridPos);
      const isMeleeAtk = Boolean(skill?.isMelee) || (dist <= 1 && inputMode !== 'projectile');
      const preview = calculateAttackPreview(unit, target.unit, skill, {
        cover,
        isFlanked: cover === CoverType.NONE,
        isMelee: isMeleeAtk,
        smokeBlocked: !isMeleeAtk && combatManager.isRangedLineBlockedBySmoke(attackerPos, target.unit.gridPos),
        nonMagePenalty: Boolean(skill?.isTrophy && !unit.isMagicCapable),
        coatingElement: unit.activeWeaponCoating?.element || null,
        hasAtCritBonus: Boolean(unit.hasAtCritBonus),
        attackerElevation: sceneCtrl.grid.getElevation(attackerPos.x, attackerPos.y),
        defenderElevation: sceneCtrl.grid.getElevation(target.unit.gridPos.x, target.unit.gridPos.y),
        distance: dist
      });
      damageLabPanel.showPreview(target.unit, skill, preview);
      const dmgStr = preview.minDamage === preview.maxDamage ? `${preview.minDamage} DMG` : `${preview.minDamage}–${preview.maxDamage} DMG`;
      const prefix = target.movePath ? `Move + ${skill.name} (2 AP) · ` : '';

      let distTag = '';
      if (preview.distanceLabel && (preview.distanceAimMod !== 0 || preview.distanceDamageMod !== 0)) {
        const parts = [];
        if (preview.distanceAimMod !== 0) parts.push(`${preview.distanceAimMod > 0 ? '+' : ''}${preview.distanceAimMod}%`);
        if (preview.distanceDamageMod !== 0) parts.push(`${preview.distanceDamageMod > 0 ? '+' : ''}${preview.distanceDamageMod} DMG`);
        distTag = ` · ${preview.distanceLabel} (${parts.join(' / ')})`;
      }

      const affTag =
        preview.affinity?.label === 'WEAK'
          ? ' · WEAK 1.3×'
          : preview.affinity?.label === 'RESIST'
          ? ' · RESIST 0.75×'
          : '';
      const evaTag = preview.evasion > 0 ? ` · EVA -${preview.evasion}%` : '';
      const capTag = preview.capApplied ? ` · CAP ${preview.multCap.toFixed(2)}×` : '';

      // Knockback landing & fall-damage preview for displacement skills
      let kbTag = '';
      if (skill?.id === 'shield_bash') {
        const dx = Math.sign(target.unit.gridPos.x - attackerPos.x);
        const dy = Math.sign(target.unit.gridPos.y - attackerPos.y);
        const land = { x: target.unit.gridPos.x + dx, y: target.unit.gridPos.y + dy };
        const blocked = !sceneCtrl.grid.inBounds(land.x, land.y) || sceneCtrl.grid.isSolid(land.x, land.y);
        if (blocked) {
          kbTag = ` · → Wall Slam (+${skill.flatAmount || 2} DMG)`;
          sceneCtrl.showKnockbackPreview(target.unit.gridPos, true, 0);
        } else {
          const dropTiers = Math.max(
            0,
            sceneCtrl.grid.getElevation(target.unit.gridPos.x, target.unit.gridPos.y) - sceneCtrl.grid.getElevation(land.x, land.y)
          );
          sceneCtrl.showKnockbackPreview(land, false, dropTiers);
          if (dropTiers >= 2) kbTag = ` · → Drop -${dropTiers} FALL (+15 AT)`;
          else if (dropTiers === 1) kbTag = ' · → Ledge Drop (-2 FALL)';
        }
      }

      hud.showHoverTip(`${prefix}${target.unit.data.name} · ${preview.hitChance}% HIT · ${preview.critChance}% CRIT · ${dmgStr}${affTag}${evaTag}${capTag}${distTag}${kbTag}${volTag}`, pointerPos);
      if (target.movePath) sceneCtrl.showHoverMoveAndTarget(target.movePath, cell);
      else {
        const hoverRad = inputMode.startsWith('skill:')
          ? (skill?.aoeRadius ?? 0) + (unit.getEffectiveAoeBonus ? unit.getEffectiveAoeBonus(skill) : 0)
          : 0;
        sceneCtrl.showHoverArea(cell, hoverRad);
      }
    } else if (inputMode.startsWith('skill:')) {
      damageLabPanel.clearPreview();
      const skill = SKILLS[inputMode.slice(6)];
      const effAoe = (skill?.aoeRadius ?? 0) + (unit.getEffectiveAoeBonus ? unit.getEffectiveAoeBonus(skill) : 0);
      sceneCtrl.showHoverArea(cell, effAoe);
      hud.showHoverTip(`${skill.name} (${cell.x}, ${cell.y})${fragileTag}${zoneTag}${volTag}`, pointerPos);
    }
  } else {
    damageLabPanel.clearPreview();
    if (volTag || zoneTag) {
      hud.showHoverTip(`Tile (${cell.x}, ${cell.y})${zoneTag}${volTag}`, pointerPos);
    }
  }
}

const btnLayerView = document.getElementById('btn-layer-view');
function toggleLayerView() {
  const order = ['auto', 'below', 'all'];
  const next = order[(order.indexOf(sceneCtrl.layerViewMode || 'auto') + 1) % order.length];
  sceneCtrl.layerViewMode = next;
  if (btnLayerView) {
    btnLayerView.textContent = next === 'auto' ? 'Layer: Auto' : next === 'below' ? 'Layer: Below' : 'Layer: All';
  }
}
btnLayerView?.addEventListener('click', toggleLayerView);

const btnFowToggle = document.getElementById('btn-fow-toggle');
function renderCombatMinimap() {
  const focus = combatManager.activeUnit || freeRoam.leader;
  const pos = focus ? sceneCtrl.grid.worldToGrid(focus.mesh.position) : combatManager.dungeonFloor?.playerSpawn;
  const pods = gameMode === 'TURN_BASED_COMBAT' ? combatManager.pods : patrolMgr.pods;
  minimap.render(pos, pods, sceneCtrl.grid);
}
combatManager.onVisibilityChanged = () => {
  renderCombatMinimap();
};

function toggleFogOfWar() {
  if (gameMode === 'TOWN_HUB') return;
  const next = !sceneCtrl.grid.fogEnabled;
  sceneCtrl.grid.setFogEnabled(next);
  combatManager.fowDisabled = !next;
  minimap.revealAll = !next;
  if (btnFowToggle) {
    btnFowToggle.textContent = next ? 'FoW: On' : 'FoW: Off';
  }
  if (gameMode === 'AMBUSH_SETUP') {
    refreshAmbushVisibility();
  } else if (gameMode === 'FREE_ROAM') {
    updateFreeRoamVisibility(true);
    renderCombatMinimap();
  } else if (gameMode === 'TURN_BASED_COMBAT') {
    combatManager._refreshVisibility();
    sceneCtrl.refreshSpatialOverlays(
      combatManager.activeUnit,
      inputMode,
      combatManager.units,
      combatManager.state === CombatState.PLAYER_INPUT && !stagedAction,
      meleeApproachDirection
    );
  }
}
btnFowToggle?.addEventListener('click', toggleFogOfWar);

let roomViewer = null;
const openRoomViewer = () => {
  hud.closeMenuDrawer();
  if (!roomViewer) {
    roomViewer = new RoomViewer((previewRoom) => restartBattle(previewRoom, hud.getMissionOptions(), 1), {
      getCliffside: () => hud.getMissionOptions().cliffside,
      onToggleCliffside: (val) => hud.setExteriorMode(val ? 'cliffside' : 'walled')
    });
  }
  roomViewer.open();
};
document.getElementById('btn-room-viewer')?.addEventListener('click', openRoomViewer);
document.getElementById('btn-room-viewer-drawer')?.addEventListener('click', openRoomViewer);

document.getElementById('btn-damage-lab')?.addEventListener('click', () => {
  if (combatManager.damageLabMode) exitDamageLabMode(true);
  else enterDamageLabMode('knight');
});

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) {
    return;
  }
  if (hud.isMenuDrawerOpen() && e.key === 'Escape') {
    hud.closeMenuDrawer();
    return;
  }
  if (roomViewer?.isOpen()) {
    if (e.key === 'Escape') roomViewer.close();
    return;
  }
  if (hud.isModalOpen()) {
    if (e.key === 'Escape') hud.closeModals();
    return;
  }
  const k = e.key.toLowerCase();
  sceneCtrl.keysPressed.add(k);

  if (e.key === 'F9') {
    e.preventDefault();
    debugPanel.toggle();
    return;
  }
  if (k === 'q') { sceneCtrl.snapRotate(-1); return; }
  if (k === 'e' && gameMode !== 'TOWN_HUB') { sceneCtrl.snapRotate(1); return; }
  if (k === 'l') { toggleLayerView(); return; }
  if (k === 'g') { toggleFogOfWar(); return; }

  if (gameMode === 'AMBUSH_SETUP') {
    if (e.key === 'Escape') cancelAmbushSetup();
    else if (e.key === 'Enter' && freeRoam.isAmbushRoundComplete()) commitAmbushSetup();
    else if (e.key.toLowerCase() === 'h') runAmbushAction(() => freeRoam.holdAmbushUnit());
    else if (k === 'f') freeRoam.attemptAmbushStrike(patrolMgr.pods);
    else if (e.key >= '1' && e.key <= '4') {
      freeRoam.selectAmbushUnit(Number(e.key) - 1);
      refreshFreeRoamHud();
    }
    return;
  }

  if (gameMode === 'FREE_ROAM') {
    if (e.key >= '1' && e.key <= '4') {
      freeRoam.setLeader(Number(e.key) - 1);
      refreshFreeRoamHud();
    } else if (e.key === ' ' || k === 'f') {
      e.preventDefault();
      freeRoam.attemptFieldStrike(patrolMgr.pods);
    } else if (k === 'p') {
      startAmbushSetup();
    }
    return;
  }

  if (gameMode === 'TOWN_HUB') {
    if (e.key >= '1' && e.key <= '4') {
      freeRoam.setLeader(Number(e.key) - 1);
      hud.renderTownHub(
        freeRoam.leader,
        combatManager.units,
        townHubLayout?.stations || [],
        fastTravelToTownStation
      );
      _lastTownDistrictId = '';
      updateTownHubDistrictReadout();
    } else if (k === 'e') {
      interactWithTownStation(getNearbyTownStation());
    }
    return;
  }

  if (gameMode !== 'TURN_BASED_COMBAT') return;

  if (e.key === 'Escape') {
    if (stagedAction) cancelStagedAction();
    else selectMode('move');
  } else if (e.key === '1') selectMode('move');
  else if (e.key === '2') selectMode('projectile');
  else if (e.key === '3') selectMode('melee');
  else if (k === 'r') selectMode(inputMode === 'face' ? 'move' : 'face');
  else if (e.key === '4') triggerOverwatch();
  else if (k === 'h') triggerHunker();
  else if (k === 't') triggerTrophySkill();
  else if (k === 'c') triggerConsumable();
  else if (e.key === '5') triggerSkillIndex(0);
  else if (e.key === '6') triggerSkillIndex(1);
  else if (e.key === '7') triggerSkillIndex(2);
  else if (e.key === '8') triggerSkillIndex(3);
  else if (e.key === ' ') {
    e.preventDefault();
    if (stagedAction) commitStagedAction();
    else triggerWait();
  }
});
window.addEventListener('keyup', (e) => sceneCtrl.keysPressed.delete(e.key.toLowerCase()));

const timer = new THREE.Timer();
timer.connect(document);

enterTownHub();

sceneCtrl.renderer.setAnimationLoop((timestamp) => {
  timer.update(timestamp);
  if (document.hidden) return;
  const delta = Math.min(timer.getDelta(), 0.1);
  const elapsed = timer.getElapsed();

  sceneCtrl.raycastLocked = combatManager.isBusy;

  if (gameMode === 'FREE_ROAM') {
    freeRoam.update(delta, sceneCtrl.keysPressed, patrolMgr.pods);
    updateFreeRoamVisibility();
    patrolMgr.update(delta, freeRoam.leader, freeRoam.leaderFacing, triggerCombatFromRoam, freeRoam.isSprinting);
    hud.updateFreeRoamStrikeReady(freeRoam.strikeTarget);
    hud.updateAmbushSetupAvailability(patrolMgr.canStartAmbushSetup());

    if (combatManager.dungeonFloor && freeRoam.leader) {
      const lc = sceneCtrl.grid.worldToGrid(freeRoam.leader.mesh.position);
      const cell = sceneCtrl.grid.inBounds(lc.x, lc.y) ? sceneCtrl.grid.cells[lc.x][lc.y] : null;
      if (cell && cell.roomId >= 0) {
        minimap.markDiscovered(cell.roomId);
        const curRoom = combatManager.dungeonFloor.rooms[cell.roomId];
        if (
          curRoom?.terminal?.unlocked &&
          !curRoom.terminal.claimed &&
          Math.abs(lc.x - curRoom.terminal.x) <= 1 &&
          Math.abs(lc.y - curRoom.terminal.y) <= 1
        ) {
          combatManager.claimTerminal(curRoom, freeRoam.leader);
          refreshFreeRoamHud();
        }
        if (
          curRoom?.mechanism &&
          !curRoom.mechanism.activated &&
          lc.x === curRoom.mechanism.plateX &&
          lc.y === curRoom.mechanism.plateY
        ) {
          combatManager.activateMechanism(curRoom, freeRoam.leader);
        }
      }
      minimap.render(lc, patrolMgr.pods, sceneCtrl.grid);

      const nearbyMarker = (combatManager.droppedCaches || []).find(
        (c) => Math.max(Math.abs(c.x - lc.x), Math.abs(c.y - lc.y)) <= 1
      );
      if (nearbyMarker) {
        combatManager._collectLootCache(nearbyMarker, freeRoam.leader, nearbyMarker.isSalvageMarker ? 'Salvage Marker Reclaimed' : 'Loot Cache');
        hud.updatePouchPill(combatManager.expeditionPouch);
        hud.showLootSweepBanner({
          reason: nearbyMarker.isSalvageMarker ? 'SALVAGE RECLAIMED' : 'CACHE RECOVERED',
          text: `${nearbyMarker.items.length} item stack(s) returned to Expedition Loot Pouch`
        });
      }

      const ex = combatManager.dungeonFloor.exitCell;
      if ((combatManager.dungeonState?.keys ?? 0) >= 1 && lc.x === ex.x && lc.y === ex.y) {
        freeRoam.exitFreeRoam();
        gameMode = 'TURN_BASED_COMBAT';
        combatManager.completeDungeonFloor();
      }
    }
  } else if (gameMode === 'TOWN_HUB') {
    freeRoam.update(delta, sceneCtrl.keysPressed, []);
    updateTownHubDistrictReadout();
    if (freeRoam.leader) {
      const lc = sceneCtrl.grid.worldToGrid(freeRoam.leader.mesh.position);
      const mapKey = `${lc.x},${lc.y}`;
      if (mapKey !== _lastTownMapKey) {
        _lastTownMapKey = mapKey;
        minimap.renderTownHub(lc, sceneCtrl.grid);
      }
      const curElev = sceneCtrl.grid.getElevation(lc.x, lc.y);
      if (curElev !== _lastTownElev) {
        _lastTownElev = curElev;
        hud.renderUnitCard(freeRoam.leader);
      }
    }
  } else if (gameMode === 'AMBUSH_SETUP') {
    hud.updateAmbushSetupAvailability(false);
  }

  const focusUnit = gameMode === 'FREE_ROAM'
    ? freeRoam.leader
    : gameMode === 'AMBUSH_SETUP'
    ? freeRoam.ambushUnit || freeRoam.leader
    : gameMode === 'TOWN_HUB'
    ? freeRoam.leader
    : combatManager.activeUnit;
  if (focusUnit) {
    const fc = sceneCtrl.grid.worldToGrid(focusUnit.mesh.position);
    const fElev = sceneCtrl.grid.getElevation(fc.x, fc.y, focusUnit.surfaceId);
    sceneCtrl.grid.updateSurfaceFade(focusUnit.mesh.position, fElev, sceneCtrl.layerViewMode || 'auto');
    if (gameMode === 'AMBUSH_SETUP') {
      sceneCtrl.desiredTarget.set(
        focusUnit.mesh.position.x,
        focusUnit.mesh.position.y - 0.9,
        focusUnit.mesh.position.z
      );
    }
  }

  sceneCtrl.update(delta, elapsed);
  if (gameMode === 'TOWN_HUB') updateTownHubPrompt();
  hud.updateUnitPlates(
    combatManager.units,
    sceneCtrl.grid,
    (p) => sceneCtrl.projectToScreen(p),
    gameMode === 'FREE_ROAM' || gameMode === 'AMBUSH_SETUP' ? patrolMgr.pods : null
  );
  debugPanel.updatePerf();
});
