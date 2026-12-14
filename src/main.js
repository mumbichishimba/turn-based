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
import { calculateAttackPreview, calculateDirectionalAttackPreview } from './battle/damageCalculator.js';
import { SceneController } from './scene/sceneController.js';
import { DebugOverlay } from './scene/debugOverlay.js';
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
  buildGameStateContract,
  isPointInHazardZone
} from './battle/contracts.js';
import {
  CLASS_ULTIMATES,
  DIRECTIONAL_ART_TIERS,
  shouldShowDirectionalAimIndicator,
  getAimAngleDeg,
  classifyAttackArc,
  getDirectionalBlockPct,
  queryContinuousBeamTargets,
  queryContinuousArcTargets,
  queryContinuousCircleTargets
} from './battle/directionalCombat.js';

const session = getSessionConfig();
const canvas = document.getElementById('scene-canvas');
const progression = new CampaignProgression();

let gameMode = 'TOWN_HUB'; // 'TOWN_HUB' | 'FREE_ROAM' | 'OVERWATCH_AMBUSH' | 'AMBUSH_SETUP' | 'TRANSITION_TO_COMBAT' | 'TURN_BASED_COMBAT'
let inputMode = 'move';
let stagedAction = null;
let latestPayload = null;
let meleeApproachDirection = null;
let ambushTurnBusy = false;
let debugOverlay = null;

const sceneCtrl = new SceneController(canvas, {
  onTileHover: handleTileHover,
  onTileClick: handleTileClick,
  onRightClick: cancelStagedAction
});

function syncWorldMode(mode = 'nav3d') {
  const world = sceneCtrl.useWorldMode(mode);
  if (typeof combatManager !== 'undefined' && combatManager) combatManager.setWorld(world);
  if (typeof freeRoam !== 'undefined' && freeRoam) freeRoam.grid = world;
  if (typeof patrolMgr !== 'undefined' && patrolMgr) patrolMgr.grid = world;
  return world;
}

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
  onToggleDebug: () => debugOverlay?.toggle(),
  onSwapScout: (idx) => {
    if (gameMode === 'FREE_ROAM') {
      freeRoam.swapActiveScout(idx, patrolMgr.getMaxSuspicionPct());
      refreshFreeRoamHud();
    }
  },
  onCycleStealthStance: () => {
    if (gameMode === 'FREE_ROAM') {
      const next = freeRoam.roamStance === 'CROUCH' ? 'WALK' : freeRoam.roamStance === 'WALK' ? 'SPRINT' : 'CROUCH';
      freeRoam.setStance(next);
      refreshFreeRoamHud();
    }
  },
  onLaunchAmbush: () => commitOverwatchAmbushMode(),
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
    const isInput = payload.state === CombatState.PLAYER_INPUT && !stagedAction;
    sceneCtrl.refreshSpatialOverlays(
      payload.activeUnit,
      inputMode,
      combatManager.units,
      isInput,
      meleeApproachDirection,
      { adjacentCaches: payload.adjacentCaches || [], gridless: true }
    );
    if (isInput && payload.activeUnit?.data?.faction === Faction.RADIANT) {
      if (inputMode === 'move') debugOverlay?.renderMoveBounds(payload.activeUnit);
      else debugOverlay?.clearMoveAndAim();
      debugOverlay?.renderCoverAnchorMarkers(combatManager.coverAnchors || [], null, false);
      debugOverlay?.renderOverwatchCones(combatManager.units);
    } else {
      debugOverlay?.clearMoveAndAim();
    }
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

debugOverlay = new DebugOverlay(sceneCtrl.scene, combatManager, freeRoam, {
  onToggle: (enabled) => {
    hud.setF1DebugActive(enabled);
    for (const u of combatManager.units) u.setDebugRingsVisible?.(enabled);
  },
  onDebugAction: async (actionId) => {
    const anchor = combatManager.activeUnit || freeRoam.activeScout || freeRoam.leader;
    const originPos = anchor?.mesh?.position || { x: 36, y: 0.9, z: 36 };
    if (actionId === 'fill_overdrive') {
      for (const u of combatManager.units) {
        if (u.data.faction === Faction.RADIANT && !u.isDead()) {
          u.overdrive = 100;
          u.focus = 5;
          u.ap = 2;
          u.canMove = true;
          u.hasMovedThisTurn = false;
        }
      }
      refreshCombatOverlaysOnly();
    } else if (actionId === 'spawn_hazards') {
      await combatManager.spawnHazardZone({
        id: `dbg_oil_${Date.now()}`,
        shape: 'CIRCLE',
        layer: 'L0',
        element: 'OIL',
        origin: { x: originPos.x + 2.6, y: (originPos.y ?? 0.9) - 0.9, z: originPos.z },
        radiusMeters: 2.8,
        volatility: 40,
        turnsRemaining: 3
      });
      await combatManager.spawnHazardZone({
        id: `dbg_water_${Date.now()}`,
        shape: 'CIRCLE',
        layer: 'L0',
        element: 'WATER',
        origin: { x: originPos.x - 2.6, y: (originPos.y ?? 0.9) - 0.9, z: originPos.z },
        radiusMeters: 2.6,
        volatility: 15,
        turnsRemaining: 3
      });
      await combatManager.spawnHazardZone({
        id: `dbg_smoke_${Date.now()}`,
        shape: 'CIRCLE',
        layer: 'L2',
        element: 'SMOKE',
        origin: { x: originPos.x, y: (originPos.y ?? 0.9) - 0.9, z: originPos.z + 3.2 },
        radiusMeters: 2.8,
        volatility: 0,
        turnsRemaining: 3
      });
      debugOverlay?._rebuildDebugGeometry?.();
    } else if (actionId === 'trigger_rupture') {
      const firstHz = combatManager.hazardZones?.[0];
      const pt = firstHz?.origin || { x: originPos.x, y: (originPos.y ?? 0.9) - 0.9, z: originPos.z };
      if (firstHz) firstHz.volatility = 100;
      await combatManager.triggerVolatilityRupture(pt, anchor, firstHz?.element || 'FIRE');
      debugOverlay?._rebuildDebugGeometry?.();
      refreshCombatOverlaysOnly();
    } else if (actionId === 'load_courtyard') {
      restartBattle('preview:room04', hud.getMissionOptions(), 1);
    }
  }
});
sceneCtrl.debugOverlay = debugOverlay;

const refreshCombatOverlaysOnly = () => {
  cancelStagedAction();
  if (gameMode === 'TURN_BASED_COMBAT') {
    const adjacentCaches = combatManager.activeUnit ? combatManager.getAdjacentLootCaches(combatManager.activeUnit) : [];
    const isInput = combatManager.state === CombatState.PLAYER_INPUT && !stagedAction;
    sceneCtrl.refreshSpatialOverlays(
      combatManager.activeUnit,
      inputMode,
      combatManager.units,
      isInput,
      meleeApproachDirection,
      { adjacentCaches, gridless: true }
    );
    if (isInput && combatManager.activeUnit?.data?.faction === Faction.RADIANT) {
      if (inputMode === 'move') debugOverlay?.renderMoveBounds(combatManager.activeUnit);
      else debugOverlay?.clearMoveAndAim();
      debugOverlay?.renderCoverAnchorMarkers(combatManager.coverAnchors || [], null, false);
      debugOverlay?.renderOverwatchCones(combatManager.units);
    } else {
      debugOverlay?.clearMoveAndAim();
    }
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
  const pbrDrawer = document.getElementById('pbr-studio-drawer');
  if (pbrDrawer) pbrDrawer.hidden = true;
  document.getElementById('btn-pbr-studio')?.classList.remove('is-active');
  hud.setLiveStructureControl(false);
  hud.setStagedAction(null);
  hud.clearGhostTargetBadges();
  hud.updateStealthBar({ visible: false });
  hud.updateOverwatchAmbushBar({ visible: false });
  hud.updatePointerTooltip(null);
  sceneCtrl.clearOverlays();
  syncWorldMode('lab_grid');
  debugOverlay?.clearTactical();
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
  sceneCtrl.setLightingPreset('dungeon');
  sceneCtrl.desiredRadius = 42;
  sceneCtrl.currentRadius = 42;
  sceneCtrl.desiredPitch = Math.atan(1 / Math.SQRT2);
  sceneCtrl.cameraPitch = sceneCtrl.desiredPitch;
  hud.setFloorReadout('DAMAGE LAB', '1-ROOM');

  sceneCtrl.panKeysEnabled = true;
  gameMode = 'TURN_BASED_COMBAT';
  inputMode = 'move';
  combatManager.startDamageLab(playerKey);
  syncFowButtons(false);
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
    syncWorldMode('nav3d');
    syncFowButtons(!combatManager.fowDisabled);
  }
  if (reloadDungeon) {
    restartBattle(hud.selectedRoom, hud.getMissionOptions(), 1);
  }
}

function syncStealthHudBar() {
  if (gameMode !== 'FREE_ROAM') {
    hud.updateStealthBar({ visible: false });
    return;
  }
  const maxSus = patrolMgr.getMaxSuspicionPct();
  const alertState =
    maxSus >= 100
      ? 'COMBAT'
      : maxSus >= 60
      ? 'ALERTED'
      : maxSus > 0
      ? 'INVESTIGATING'
      : 'UNAWARE';
  hud.updateStealthBar({
    visible: true,
    units: combatManager.units.filter((u) => u.data.faction === Faction.RADIANT),
    activeScoutId: freeRoam.activeScout?.id || freeRoam.leader?.id || null,
    stance: freeRoam.roamStance || 'WALK',
    suspicionPct: maxSus,
    alertState
  });
}

function refreshFreeRoamHud() {
  if (gameMode === 'AMBUSH_SETUP') {
    hud.updateStealthBar({ visible: false });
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
  syncStealthHudBar();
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
  const lp = leader.mesh.position;
  const key = sceneCtrl.grid?.isNavWorld3D
    ? `${Math.round(lp.x)},${Math.round(lp.z)}`
    : (() => {
        const lc = sceneCtrl.grid.worldToGrid(lp);
        return `${lc.x},${lc.y}`;
      })();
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
  sceneCtrl.setLightingPreset('dungeon');
  sceneCtrl.clearOverlays();
  debugOverlay?.clearTactical();
  patrolMgr.setVisible(true);
  freeRoam.strikeRangeRing.visible = true;
  freeRoam.enterFreeRoam({ isTownHub: false, singleScout: true });
  updateFreeRoamVisibility(true);
  refreshFreeRoamHud();
  syncStealthHudBar();
}

function getNearbyTownStation(maxDistance = 5.2) {
  const leader = freeRoam.leader;
  if (!leader || !townHubLayout) return null;
  let nearest = null;
  let nearestDistance = maxDistance;
  const lFootY = leader.mesh.position.y - 0.9;
  for (const station of townHubLayout.stations) {
    const worldPos = sceneCtrl.grid?.isNavWorld3D && station.pos
      ? station.pos
      : sceneCtrl.grid.gridToWorld(station.cell.x, station.cell.y);
    if (Math.abs(lFootY - (worldPos.y ?? 0)) > 2.4) continue;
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
  if (townHubLayout.isVeridianHaven || sceneCtrl.grid?.isNavWorld3D) {
    const x = leader.mesh.position.x;
    const z = leader.mesh.position.z;
    const match = townHubLayout.districts.find((d) => {
      const b = d.bounds;
      return b && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
    });
    const id = match?.id || 'veridian_haven';
    if (id !== _lastTownDistrictId) {
      _lastTownDistrictId = id;
      hud.setFloorReadout(match?.name || 'VERIDIAN HAVEN', match?.subtitle || 'GRAND HUB TOWN');
    }
    return;
  }
  const lc = sceneCtrl.grid.worldToGrid(leader.mesh.position);
  const match = townHubLayout.districts.find(
    (d) => d.rect && lc.x >= d.rect.x1 && lc.x <= d.rect.x2 && lc.y >= d.rect.y1 && lc.y <= d.rect.y2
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
  const players = combatManager.units.filter((u) => u.data.faction === Faction.RADIANT);
  const leader = freeRoam.leader;

  if (grid?.isNavWorld3D) {
    const sp = station.pos || { x: 0, y: 0, z: 0 };
    const offsets = [
      [0, 0],
      [-1.8, 1.5],
      [1.8, 1.5],
      [0, 2.4]
    ];
    let followerIdx = 1;
    for (const unit of players) {
      const off = unit === leader ? offsets[0] : (offsets[followerIdx++] || offsets[0]);
      const wx = sp.x + off[0];
      const wz = sp.z + off[1];
      const samp = grid.sampleWalkableSurface?.(wx, wz, sp.y ?? 0, 2.4);
      const wy = samp?.y ?? (sp.y ?? 0);
      unit.mesh.position.set(wx, wy + 0.9, wz);
      unit.surfaceId = 'nav3d';
      unit.gridPos = grid.worldToGrid(unit.mesh.position);
    }
    freeRoam.clickWaypoints = [];
    freeRoam.destMarker.visible = false;
    if (leader) {
      freeRoam.breadcrumbs = [{ pos: leader.mesh.position.clone(), surfaceId: 'nav3d' }];
      sceneCtrl.snapCameraTarget(new THREE.Vector3(sp.x, sp.y ?? 0, sp.z));
      sceneCtrl.vfx.spawnShockwave(leader.mesh.position, station.color || 0x38bdf8, 1.8, 0.42);
      hud.renderUnitCard(leader);
    }
    _lastTownMapKey = `${Math.round(sp.x)},${Math.round(sp.z)}`;
    _lastTownElev = Math.round(sp.y ?? 0);
    updateTownHubDistrictReadout();
    updateTownHubPrompt();
    minimap.renderTownHub(sp, grid);
    return;
  }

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
  const position = sceneCtrl.grid?.isNavWorld3D && station.pos
    ? new THREE.Vector3(station.pos.x, (station.pos.y ?? 0) + 3.5, station.pos.z)
    : sceneCtrl.grid.gridToWorld(station.cell.x, station.cell.y, 3.5);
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

  const spawnList = townHubLayout.spawnPoints || townHubLayout.spawnCells;
  let players;
  if (!rosterMatches) {
    for (const unit of existingRadiants) {
      if (unit.gridPos) sceneCtrl.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, null, unit.surfaceId || 'surface_0');
      unit.dispose();
    }
    players = combatManager.createHubParty(spawnList);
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
    if (sceneCtrl.grid?.isNavWorld3D && townHubLayout.spawnPoints?.length) {
      const sp = townHubLayout.spawnPoints[index] || townHubLayout.spawnPoints[0];
      unit.mesh.position.set(sp.x, (sp.y ?? 0) + 0.9, sp.z);
      unit.surfaceId = 'nav3d';
      unit.gridPos = sceneCtrl.grid.worldToGrid(unit.mesh.position);
      unit.mesh.visible = true;
    } else {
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
    }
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
  syncWorldMode('nav3d');

  for (const unit of combatManager.units) {
    if (unit.data.faction !== Faction.RADIANT) unit.dispose();
  }
  combatManager.units = combatManager.units.filter((unit) => unit.data.faction === Faction.RADIANT);

  townHubLayout = buildTownHub(sceneCtrl.grid);
  const players = syncTownHubParty(false);
  combatManager.tileVolatility.clear();

  freeRoam.moveSpeed = 8.0;
  freeRoam.strikeRangeRing.visible = false;
  freeRoam.enterFreeRoam({ isTownHub: true, singleScout: false });
  sceneCtrl.setLightingPreset('town_hub');
  debugOverlay?.clearTactical();
  hud.updateStealthBar({ visible: false });
  hud.updateOverwatchAmbushBar({ visible: false });
  hud.updatePointerTooltip(null);
  sceneCtrl.panKeysEnabled = false;
  const sp = townHubLayout.spawnPoints?.[0];
  const spawn = townHubLayout.spawnCells?.[0] || { x: 0, y: 7 };
  const camFocus = sp ? new THREE.Vector3(sp.x, sp.y ?? 0, sp.z) : sceneCtrl.grid.gridToWorld(spawn.x, spawn.y, 0);
  sceneCtrl.desiredTarget.copy(camFocus);
  sceneCtrl.cameraTarget.copy(camFocus);
  sceneCtrl.desiredRadius = townHubLayout.isVeridianHaven ? 62 : 56;
  sceneCtrl.currentRadius = sceneCtrl.desiredRadius;
  sceneCtrl.desiredPitch = Math.PI * 38 / 180;
  sceneCtrl.cameraPitch = sceneCtrl.desiredPitch;
  minimap.setTownHub(townHubLayout);
  minimap.renderTownHub(sp || spawn, sceneCtrl.grid);
  document.getElementById('app')?.classList.remove('has-ambush-dock');
  document.getElementById('app')?.classList.add('is-town-hub');
  if (townInteractionPrompt) townInteractionPrompt.hidden = true;
  hud.renderRelicPills([]);
  hud.renderTownHub(freeRoam.leader, players, townHubLayout.stations, fastTravelToTownStation);
  syncPbrStudioFromWorld();
  _lastTownDistrictId = '';
  _lastTownMapKey = sp ? `${Math.round(sp.x)},${Math.round(sp.z)}` : `${spawn.x},${spawn.y}`;
  _lastTownElev = sp ? Math.round(sp.y ?? 0) : sceneCtrl.grid.getElevation(spawn.x, spawn.y);
  gameMode = 'TOWN_HUB';
  updateTownHubDistrictReadout();
}

function commitOverwatchAmbushMode() {
  if (gameMode !== 'OVERWATCH_AMBUSH' || !freeRoam.overwatchAmbush) return;
  freeRoam.overwatchAmbush.skipOverwatchAmbush = true;
  hud.updateOverwatchAmbushBar({ visible: false });
  debugOverlay?.clearMoveAndAim();
  freeRoam.commitOverwatchAmbush();
}

async function triggerCombatFromRoam(encounter) {
  if (gameMode !== 'FREE_ROAM' && gameMode !== 'AMBUSH_SETUP' && gameMode !== 'OVERWATCH_AMBUSH') return;
  if (gameMode === 'FREE_ROAM' && encounter.opening === 'PREEMPTIVE' && !encounter.skipOverwatchAmbush && !freeRoam.overwatchAmbush) {
    const entered = freeRoam.beginOverwatchAmbush(encounter);
    if (entered) {
      gameMode = 'OVERWATCH_AMBUSH';
      hud.updateStealthBar({ visible: false });
      const radiants = combatManager.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());
      hud.updateOverwatchAmbushBar({
        visible: true,
        unitCount: radiants.length,
        selectedName: radiants[0]?.data?.name || ''
      });
      debugOverlay?.renderOverwatchCones(combatManager.units);
      return;
    }
  }
  gameMode = 'TRANSITION_TO_COMBAT';
  hud.updateStealthBar({ visible: false });
  hud.updateOverwatchAmbushBar({ visible: false });
  hud.updatePointerTooltip(null);
  document.getElementById('app')?.classList.remove('has-ambush-dock');
  const leaderPos = encounter.striker?.mesh?.position || freeRoam.leader?.mesh?.position;
  freeRoam.materializeSquadAroundScout(sceneCtrl.grid);
  freeRoam.exitFreeRoam();
  patrolMgr.setAmbushSetup(false);
  encounter.pod.inCombat = true;

  // Hard 2-pod active combat cap: merge at most 1 nearest other ALERT pod; disengage any 3rd+
  // Only nearby ALERT pods (those that also noticed the player) join; far-away pods never do.
  const tileM = sceneCtrl.grid?.isNavWorld3D ? 2.0 : (sceneCtrl.grid.tileSize || 2.0);
  const otherAlert = selectMergePods(patrolMgr.pods, encounter.pod, leaderPos, MERGE_RADIUS_TILES * tileM, 99);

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
  if (room === 'town_hub') {
    enterTownHub();
    return;
  }
  const isFixedLandmark = room === 'fixed_structure' || (typeof room === 'string' && room.startsWith('landmark:'));
  const isShowcaseSingle = typeof room === 'string' && room.startsWith('preview:');
  exitDamageLabMode(false);
  stagedAction = null;
  hud.setStagedAction(null);
  hud.clearGhostTargetBadges();
  hud.updateOverwatchAmbushBar({ visible: false });
  hud.updatePointerTooltip(null);
  sceneCtrl.clearOverlays();
  debugOverlay?.clearTactical();
  sceneCtrl.vfx.reset();
  syncWorldMode('nav3d');
  document.getElementById('app')?.classList.remove('is-town-hub');
  if (townInteractionPrompt) townInteractionPrompt.hidden = true;
  sceneCtrl.setLightingPreset('dungeon');
  sceneCtrl.desiredRadius = opts?.dungeonSize === '500x500'
    ? 58
    : opts?.dungeonSize === '300x300'
    ? 52
    : (isFixedLandmark || room === 'ruined_courtyard' || isShowcaseSingle)
    ? 48
    : 44;
  sceneCtrl.currentRadius = sceneCtrl.desiredRadius;
  sceneCtrl.desiredPitch = Math.atan(1 / Math.SQRT2);
  sceneCtrl.cameraPitch = sceneCtrl.desiredPitch;
  const { playerUnits, pods, floor } = combatManager.setupRoamArena(room, opts, wave);
  hud.setLiveStructureControl(isFixedLandmark, combatManager.activeStructureId || 'ziggurat');
  if (hud.selectRoomType) {
    const syncVal = isFixedLandmark ? 'fixed_structure' : room;
    if ([...hud.selectRoomType.options].some((o) => o.value === syncVal)) {
      hud.selectRoomType.value = syncVal;
      hud.selectedRoom = syncVal;
    }
  }
  hud.updatePouchPill(combatManager.expeditionPouch);
  minimap.revealAll = Boolean(combatManager.fowDisabled);
  syncFowButtons(!combatManager.fowDisabled);
  hud.renderRelicPills(combatManager.runRelics.map(getRelicById).filter(Boolean));
  freeRoam.setUnits(playerUnits);
  patrolMgr.initPods(pods);
  minimap.setFloor(floor);
  minimap.render(floor?.playerSpawn, patrolMgr.pods, sceneCtrl.grid);
  syncPbrStudioFromWorld();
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
  else if (act === 'take_cover' || act === 'hunker') triggerTakeCover();
  else if (act === 'trophy') triggerTrophySkill();
  else if (act.startsWith('directional:')) triggerDirectionalArt(act.slice(12));
  else if (act.startsWith('ultimate:')) {
    const mode = act.slice(9);
    if (mode) hud.paladinUltimateMode = mode;
    triggerUltimate(mode);
  }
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
  hud.updatePointerTooltip(null);
  hud.hideHoverTip();
  if (!debugOverlay?.enabled) {
    for (const u of combatManager.units) {
      if (u && u.data.faction !== Faction.RADIANT) u.setBlockArcVisible?.(false);
    }
  }
  sceneCtrl.refreshSpatialOverlays(unit, inputMode, combatManager.units, true, meleeApproachDirection, {
    adjacentCaches: combatManager.getAdjacentLootCaches(unit),
    gridless: true
  });
  if (mode === 'move') debugOverlay?.renderMoveBounds(unit);
  else debugOverlay?.clearMoveAndAim();
  debugOverlay?.renderCoverAnchorMarkers(combatManager.coverAnchors || [], null, false);
  debugOverlay?.renderOverwatchCones(combatManager.units);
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
  selectMode(mode ? `ultimate:${mode}` : 'ultimate');
}

function setMeleeApproachDirection(direction) {
  meleeApproachDirection = direction === 'auto' || meleeApproachDirection === direction ? null : direction;
  const unit = combatManager.activeUnit;
  if (!unit) return;
  sceneCtrl.refreshSpatialOverlays(unit, 'melee', combatManager.units, true, meleeApproachDirection, {
    adjacentCaches: combatManager.getAdjacentLootCaches(unit),
    gridless: true
  });
  hud.setInputMode('melee');
}

function triggerOverwatch() {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT) return;
  if (unit.ap < 1 || unit.hasStatus(StatusType.PINNED) || unit.hasStatus(StatusType.PANICKED)) return;
  cancelStagedAction();
  sceneCtrl.clearOverlays();
  debugOverlay?.clearMoveAndAim();
  combatManager.executeAction(unit, { type: 'overwatch' });
}

function triggerTakeCover() {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT || unit.ap < 1) return;
  cancelStagedAction();
  sceneCtrl.clearOverlays();
  debugOverlay?.clearMoveAndAim();
  combatManager.executeAction(unit, { type: 'take_cover' });
}

function triggerHunker() {
  triggerTakeCover();
}

function triggerWait() {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT) return;
  cancelStagedAction();
  sceneCtrl.clearOverlays();
  debugOverlay?.clearMoveAndAim();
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

function findCachedTarget(cell, worldPoint = null) {
  if (!cell) return null;
  const exact = sceneCtrl.cachedTargets.get(`${cell.x},${cell.y}`);
  if (exact) return exact;
  if (!sceneCtrl.grid?.isNavWorld3D || !worldPoint) return null;
  let best = null;
  let bestDist = 1.85;
  for (const entry of sceneCtrl.cachedTargets.values()) {
    const p = entry?.unit?.mesh?.position;
    if (!p) continue;
    const d = Math.hypot(p.x - worldPoint.x, p.z - worldPoint.z);
    const dy = Math.abs(p.y - worldPoint.y);
    if (d <= bestDist && dy <= 2.6) {
      bestDist = d;
      best = entry;
    }
  }
  return best;
}

function buildCandidateAction(cell, worldPoint = null) {
  const unit = combatManager.activeUnit;
  if (!unit) return null;
  const key = `${cell.x},${cell.y}`;
  const isNav3D = Boolean(sceneCtrl.grid?.isNavWorld3D);
  const originW = unit.mesh?.position || sceneCtrl.grid.gridToWorld(unit.gridPos.x, unit.gridPos.y, 0.9, unit.surfaceId);
  const cachedHit = findCachedTarget(cell, worldPoint);

  if (inputMode === 'move' && unit.canMove && !unit.hasMovedThisTurn && !unit.hasStatus(StatusType.IMMOBILIZED) && !cachedHit) {
    if (isNav3D && worldPoint) {
      const distMeters = Math.hypot(worldPoint.x - originW.x, worldPoint.z - originW.z);
      const maxMeters = unit.getMaxMoveMeters ? unit.getMaxMoveMeters(combatManager.hazardZones) : Number(unit.maxMoveMeters ?? 8.0);
      const walkable = sceneCtrl.grid.canMoveWorldPos(originW, worldPoint, unit.bodyRadius ?? 0.45);
      if (walkable && distMeters >= 0.25 && distMeters <= maxMeters + 0.35) {
        const nav = sceneCtrl.grid.findNavPath(originW, worldPoint, {
          maxMeters: maxMeters + 0.25,
          unitRadius: unit.bodyRadius ?? 0.45
        });
        if (nav.reachable && nav.points.length >= 2) {
          return {
            type: 'move',
            originWorld: { x: originW.x, y: originW.y - 0.9, z: originW.z },
            worldPath: nav.points,
            worldDestination: { x: worldPoint.x, y: worldPoint.y, z: worldPoint.z },
            surfaceId: 'nav3d',
            apCost: 0,
            targetCell: { ...cell },
            atDelay: 0,
            label: `Move ${nav.lengthMeters.toFixed(1)}m (0 AP)`
          };
        }
      }
    } else if (worldPoint) {
      const distMeters = Math.hypot(worldPoint.x - originW.x, worldPoint.z - originW.z);
      const maxMeters = unit.getMaxMoveMeters ? unit.getMaxMoveMeters(combatManager.hazardZones) : Number(unit.maxMoveMeters ?? 8.0);
      const gCell = sceneCtrl.grid.getCell(cell.x, cell.y, cell.surfaceId || unit.surfaceId);
      const walkable = gCell && !gCell.isVoid && gCell.cover !== CoverType.WALL && gCell.cover !== CoverType.FULL;
      if (distMeters >= 0.25 && distMeters <= maxMeters + 0.15 && walkable) {
        return {
          type: 'move',
          worldDestination: { x: worldPoint.x, y: worldPoint.y, z: worldPoint.z },
          targetWorld: { x: worldPoint.x, y: worldPoint.y, z: worldPoint.z },
          surfaceId: cell.surfaceId || unit.surfaceId,
          apCost: 0,
          targetCell: { ...cell },
          atDelay: 0,
          label: `Move ${distMeters.toFixed(1)}m (0 AP)`
        };
      }
    }
    if (!isNav3D && sceneCtrl.cachedReachable.has(key)) {
      const path = sceneCtrl.grid.getMovePath(unit.gridPos, cell, unit.getEffectiveMoveRange());
      if (path.length <= 1) return null;
      return {
        type: 'move',
        path,
        apCost: 0,
        targetCell: { ...cell },
        atDelay: 0,
        label: `Move (${path.length - 1} steps · 0 AP)`
      };
    }
  }

  if (inputMode.startsWith('directional:') || inputMode.startsWith('ultimate:') || inputMode === 'ultimate') {
    const isUltimate = inputMode.startsWith('ultimate:') || inputMode === 'ultimate';
    const tier = isUltimate
      ? (inputMode.startsWith('ultimate:') ? inputMode.slice('ultimate:'.length) : '')
      : inputMode.slice('directional:'.length);
    const ability = isUltimate ? CLASS_ULTIMATES[unit.data.archetype] : DIRECTIONAL_ART_TIERS[tier];
    if (!ability) return null;
    if (!worldPoint && !sceneCtrl.cachedTargets.has(key)) return null;
    if (isUltimate && !unit.canUseUltimate(combatManager.getUltimateUseCap())) return null;
    if (!isUltimate && !unit.canUseDirectionalArt(tier)) return null;
    const wp = worldPoint || sceneCtrl.grid.gridToWorld(cell.x, cell.y, 0.9, cell.surfaceId || unit.surfaceId);
    const aimAngleDeg = ((Math.atan2(wp.z - originW.z, wp.x - originW.x) * 180) / Math.PI + 360) % 360;
    const chosenMode = isUltimate ? (tier || hud.paladinUltimateMode || 'VERTICAL') : undefined;
    return {
      type: isUltimate ? 'ultimate' : 'directional',
      tier: isUltimate ? undefined : tier,
      ultimateMode: chosenMode,
      targetCell: { ...cell, surfaceId: unit.surfaceId },
      targetWorld: { x: wp.x, y: wp.y, z: wp.z },
      aimAngleDeg,
      atDelay: isUltimate || ability.apCost >= 2 ? 40 : 25,
      label: isUltimate
        ? `${ability.name}${unit.data.archetype === 'knight' ? ` (${chosenMode})` : ''}`
        : `${tier} Directional Art → ${aimAngleDeg.toFixed(1)}°`
    };
  }

  if ((inputMode === 'projectile' || inputMode === 'melee' || (inputMode === 'move' && cachedHit)) && cachedHit) {
    const { unit: targetUnit, movePath } = cachedHit;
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

  if (inputMode.startsWith('skill:')) {
    const skillId = inputMode.slice(6);
    const skill = SKILLS[skillId];
    if (skill && cachedHit) {
      const { unit: targetUnit, cell: targetCell, movePath } = cachedHit;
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
    if (skill && isNav3D && worldPoint && (skill.targetType === TargetType.GROUND_AOE || skill.targetType === TargetType.EMPTY_TILE)) {
      const rangeBonus = unit.getEffectiveRangeBonus ? unit.getEffectiveRangeBonus(skill) : 0;
      const maxR = (skill.range + rangeBonus) * 2.0 + 0.6;
      const distM = Math.hypot(worldPoint.x - originW.x, worldPoint.z - originW.z);
      const okSurface = skill.targetType !== TargetType.EMPTY_TILE || sceneCtrl.grid.canMoveWorldPos(originW, worldPoint, unit.bodyRadius ?? 0.45);
      const okLos = !skill.requiresLos || sceneCtrl.grid.hasLineOfSight3D(originW, worldPoint, combatManager.hazardZones);
      if (distM <= maxR && distM >= 0.4 && okSurface && okLos) {
        const effAoe = (skill.aoeRadius ?? 0) + (unit.getEffectiveAoeBonus ? unit.getEffectiveAoeBonus(skill) : 0);
        const nonMageAt = Boolean(skill.isTrophy && !unit.isMagicCapable) ? 15 : 0;
        return {
          type: 'skill',
          skillId,
          targetCell: { ...cell },
          targetWorld: { x: worldPoint.x, y: worldPoint.y, z: worldPoint.z },
          targetUnit: null,
          aoeRadius: effAoe,
          atDelay: (skill.apCost >= 2 ? 40 : 25) + nonMageAt,
          label: `${skill.name}`
        };
      }
    }
  }

  if (inputMode.startsWith('consumable:')) {
    const cid = inputMode.slice(11);
    const item = CONSUMABLES[cid];
    if (!item) return null;
    if (cachedHit) {
      const { unit: targetUnit, cell: targetCell } = cachedHit;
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
    if (
      isNav3D &&
      worldPoint &&
      item.targetType !== 'ALLY' &&
      item.targetType !== 'DOWNED_ALLY' &&
      item.targetType !== 'SELF' &&
      item.targetType !== 'OUT_OF_COMBAT'
    ) {
      const distM = Math.hypot(worldPoint.x - originW.x, worldPoint.z - originW.z);
      if (distM <= (item.range ?? 3) * 2.0 + 0.6 && distM >= 0.4) {
        const apCost = unit.getConsumableApCost ? unit.getConsumableApCost(cid) : (item.apCost ?? 1);
        const nonMageAt = Boolean(item.isMagicRelic && !unit.isMagicCapable) ? 15 : 0;
        return {
          type: 'consumable',
          consumableId: cid,
          targetCell: { ...cell },
          targetWorld: { x: worldPoint.x, y: worldPoint.y, z: worldPoint.z },
          targetUnit: null,
          aoeRadius: item.aoeRadius ?? 0,
          atDelay: (apCost >= 2 ? 25 : apCost === 0 ? 0 : 15) + nonMageAt,
          label: `${item.name}`
        };
      }
    }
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

function handleTileClick(cell, worldPoint = null) {
  if (gameMode === 'TOWN_HUB') {
    const station = sceneCtrl.grid?.isNavWorld3D && worldPoint
      ? townHubLayout?.stations.find((item) =>
          item.pos &&
          Math.hypot(item.pos.x - worldPoint.x, item.pos.z - worldPoint.z) <= 2.8 &&
          Math.abs((item.pos.y ?? 0) - ((worldPoint.y ?? 0.9) - 0.9)) <= 2.4
        )
      : townHubLayout?.stations.find((item) =>
          item.cell.x === cell.x && item.cell.y === cell.y
        );
    if (station && getNearbyTownStation()?.id === station.id) {
      interactWithTownStation(station);
      return;
    }
    freeRoam.setClickDestination(cell, worldPoint);
    return;
  }

  if (gameMode === 'OVERWATCH_AMBUSH') {
    const radiants = combatManager.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    const wp = worldPoint || sceneCtrl.grid.gridToWorld(cell.x, cell.y, 0.9, cell.surfaceId);
    const clickedIdx = radiants.findIndex(
      (u) => u.mesh?.position && Math.hypot(u.mesh.position.x - wp.x, u.mesh.position.z - wp.z) <= 1.35
    );
    if (clickedIdx >= 0) {
      if (freeRoam.overwatchAmbush) freeRoam.overwatchAmbush.aimIndex = clickedIdx;
      freeRoam.ambushUnit = radiants[clickedIdx];
      hud.updateOverwatchAmbushBar({
        visible: true,
        unitCount: radiants.length,
        selectedName: radiants[clickedIdx].data.name
      });
      return;
    }
    const idx = freeRoam.overwatchAmbush?.aimIndex ?? 0;
    const selected = freeRoam.ambushUnit && !freeRoam.ambushUnit.isDead() ? freeRoam.ambushUnit : radiants[idx];
    if (selected?.mesh?.position) {
      const aimDeg = ((Math.atan2(wp.z - selected.mesh.position.z, wp.x - selected.mesh.position.x) * 180) / Math.PI + 360) % 360;
      freeRoam.setAmbushUnitOverwatch(selected, aimDeg);
      if (freeRoam.overwatchAmbush && radiants.length > 0) {
        const nextIdx = (idx + 1) % radiants.length;
        freeRoam.overwatchAmbush.aimIndex = nextIdx;
        freeRoam.ambushUnit = radiants[nextIdx];
        hud.updateOverwatchAmbushBar({
          visible: true,
          unitCount: radiants.length,
          selectedName: radiants[nextIdx].data.name
        });
      }
      debugOverlay?.renderOverwatchCones(combatManager.units);
    }
    return;
  }

  if (gameMode === 'AMBUSH_SETUP') {
    if (ambushTurnBusy) return;
    for (const pod of patrolMgr.pods) {
      if (pod.defeated || pod.inCombat) continue;
      for (const enemy of pod.units) {
        if (enemy.isDead()) continue;
        if (sceneCtrl.grid?.isNavWorld3D && worldPoint && enemy.mesh?.position) {
          if (
            Math.hypot(enemy.mesh.position.x - worldPoint.x, enemy.mesh.position.z - worldPoint.z) <= 1.85 &&
            Math.abs(enemy.mesh.position.y - worldPoint.y) <= 2.6
          ) {
            if (freeRoam.attemptAmbushStrike(patrolMgr.pods, enemy)) return;
          }
        }
        const enemyCell = sceneCtrl.grid.worldToGrid(enemy.mesh.position);
        if (
          enemyCell.x === cell.x &&
          enemyCell.y === cell.y &&
          (sceneCtrl.grid?.isNavWorld3D || (enemy.surfaceId || 'surface_0') === (cell.surfaceId || 'surface_0'))
        ) {
          if (freeRoam.attemptAmbushStrike(patrolMgr.pods, enemy)) return;
        }
      }
    }
    runAmbushAction(() => freeRoam.moveAmbushUnit(
      worldPoint && sceneCtrl.grid?.isNavWorld3D
        ? { x: worldPoint.x, y: worldPoint.y, z: worldPoint.z, surfaceId: 'nav3d' }
        : { x: cell.x, y: cell.y, surfaceId: cell.surfaceId || freeRoam.ambushUnit?.surfaceId },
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
        if (sceneCtrl.grid?.isNavWorld3D && worldPoint && enemy.mesh?.position) {
          if (
            Math.hypot(enemy.mesh.position.x - worldPoint.x, enemy.mesh.position.z - worldPoint.z) <= 1.85 &&
            Math.abs(enemy.mesh.position.y - worldPoint.y) <= 2.6
          ) {
            if (freeRoam.attemptFieldStrike(patrolMgr.pods, enemy)) return;
          }
        }
        const ec = sceneCtrl.grid.worldToGrid(enemy.mesh.position);
        if (ec.x === cell.x && ec.y === cell.y) {
          if (freeRoam.attemptFieldStrike(patrolMgr.pods, enemy)) return;
        }
      }
    }
    freeRoam.setClickDestination(cell, worldPoint);
    return;
  }

  if (gameMode !== 'TURN_BASED_COMBAT') return;
  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT || combatManager.isBusy) return;

  if (inputMode === 'face') {
    const wp = worldPoint || sceneCtrl.grid.gridToWorld(cell.x, cell.y, 0.9, cell.surfaceId || unit.surfaceId);
    const originW = unit.mesh?.position || sceneCtrl.grid.gridToWorld(unit.gridPos.x, unit.gridPos.y, 0.9, unit.surfaceId);
    if (Math.hypot(wp.x - originW.x, wp.z - originW.z) < 0.25) return;
    const angleDeg = ((Math.atan2(wp.z - originW.z, wp.x - originW.x) * 180) / Math.PI + 360) % 360;
    combatManager.executeAction(unit, { type: 'face', angleDeg, targetCell: { ...cell } }).then(() => {
      if (combatManager.state === CombatState.PLAYER_INPUT && combatManager.activeUnit === unit) {
        selectMode('move');
      }
    });
    return;
  }

  if (
    stagedAction &&
    ((stagedAction.targetCell.x === cell.x && stagedAction.targetCell.y === cell.y) ||
      ((stagedAction.targetWorld || stagedAction.worldDestination) &&
        worldPoint &&
        Math.hypot(
          (stagedAction.targetWorld || stagedAction.worldDestination).x - worldPoint.x,
          (stagedAction.targetWorld || stagedAction.worldDestination).z - worldPoint.z
        ) < 1.5))
  ) {
    commitStagedAction();
    return;
  }

  const candidate = buildCandidateAction(cell, worldPoint);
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
  debugOverlay?.clearMoveAndAim();
  hud.hideHoverTip();
  hud.updatePointerTooltip(null);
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

function handleTileHover(cell, pointerPos, worldPoint = null) {
  sceneCtrl.clearHover();
  hud.hideHoverTip();
  hud.clearGhostTargetBadges();
  hud.updatePointerTooltip(null);
  if (!debugOverlay?.enabled) {
    for (const u of combatManager.units) {
      if (u && u.data.faction !== Faction.RADIANT) u.setBlockArcVisible?.(false);
    }
  }

  if (!cell || stagedAction) {
    damageLabPanel.clearPreview();
    return;
  }

  const isNav3D = Boolean(sceneCtrl.grid?.isNavWorld3D);

  if (gameMode === 'OVERWATCH_AMBUSH') {
    const radiants = combatManager.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    const idx = freeRoam.overwatchAmbush?.aimIndex ?? 0;
    const selected = freeRoam.ambushUnit && !freeRoam.ambushUnit.isDead() ? freeRoam.ambushUnit : radiants[idx];
    if (selected?.mesh?.position) {
      const wp = worldPoint || sceneCtrl.grid.gridToWorld(cell.x, cell.y, 0.9, cell.surfaceId);
      const aimDeg = ((Math.atan2(wp.z - selected.mesh.position.z, wp.x - selected.mesh.position.x) * 180) / Math.PI + 360) % 360;
      freeRoam.setAmbushUnitOverwatch(selected, aimDeg);
      debugOverlay?.renderOverwatchCones(combatManager.units);
      hud.updatePointerTooltip({
        summary: `Overwatch Aim ${Math.round(aimDeg)}° (${selected.data.name}) · Click unit to switch, Space to launch`
      });
    }
    return;
  }

  if (gameMode === 'AMBUSH_SETUP') {
    const unit = freeRoam.ambushUnit;
    if (!unit || ambushTurnBusy || freeRoam.ambushSetup.actedIds.has(unit.id)) return;
    const wp = worldPoint || sceneCtrl.grid.gridToWorld(cell.x, cell.y, 0.9, cell.surfaceId || unit.surfaceId || 'surface_0');
    if (isNav3D) {
      const maxM = unit.getEffectiveMoveRange() * 2.0;
      const nav = sceneCtrl.grid.findNavPath(unit.mesh.position, wp, { maxMeters: maxM, unitRadius: unit.bodyRadius ?? 0.38 });
      if (nav.reachable && nav.points.length >= 2) {
        sceneCtrl.showHoverWorldLinePath(nav.points);
      }
      return;
    }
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
    if (path.length > 1) {
      sceneCtrl.showHoverPath(path, false, { startPoint: unit.mesh.position, endPoint: wp });
    } else if (Math.hypot(wp.x - unit.mesh.position.x, wp.z - unit.mesh.position.z) >= 0.3) {
      sceneCtrl.showHoverWorldLinePath([unit.mesh.position, wp]);
    }
    return;
  }

  if (gameMode === 'FREE_ROAM') {
    damageLabPanel.clearPreview();
    const wp = worldPoint || sceneCtrl.grid.gridToWorld(cell.x, cell.y, 0.9, cell.surfaceId);
    const haz = (combatManager.hazardZones || []).find((z) => isPointInHazardZone(wp, z));
    const hazStr = haz ? `${haz.layer} ${haz.element} (Vol ${Math.round(haz.volatility || 0)}%)` : '';
    hud.updatePointerTooltip({
      hazardSummary: hazStr || undefined,
      summary: `FREE EXPLORE · (${wp.x.toFixed(1)}m, ${wp.z.toFixed(1)}m) · Suspicion ${patrolMgr.getMaxSuspicionPct()}%`
    });
    const leader = freeRoam.leader;
    const isExplored = isNav3D ? sceneCtrl.grid.isWorldPosExplored(wp) : sceneCtrl.grid.isCellExplored(cell.x, cell.y);
    if (!leader || !isExplored) {
      sceneCtrl.clearHover();
      return;
    }
    const surf = leader.surfaceId || 'surface_0';
    const wpFootY = (wp.y ?? leader.mesh.position.y) - 0.9;
    let nearestSnap = null;
    let bestSnapDist = 2.5;
    for (const a of combatManager.coverAnchors || []) {
      if (!a || a.destroyed) continue;
      if (isNav3D) {
        if (Math.abs((a.snapPosition?.y ?? 0) - wpFootY) > 2.4) continue;
      } else if ((a.gridPos?.surfaceId || 'surface_0') !== surf) {
        continue;
      }
      const d = Math.hypot(a.snapPosition.x - wp.x, a.snapPosition.z - wp.z);
      if (d <= (a.snapRadiusMeters ?? 2.5) && d < bestSnapDist) {
        bestSnapDist = d;
        nearestSnap = a;
      }
    }
    const endWp = nearestSnap?.snapPosition || wp;
    if (isNav3D) {
      const nav = sceneCtrl.grid.findNavPath(leader.mesh.position, endWp, { unitRadius: leader.bodyRadius ?? 0.38 });
      if (nav.reachable && nav.points.length >= 2) {
        sceneCtrl.showHoverWorldLinePath(nav.points, { snapAnchor: nearestSnap });
      } else if (
        sceneCtrl.grid.canMoveWorldPos(leader.mesh.position, wp, leader.bodyRadius ?? 0.38) &&
        Math.hypot(endWp.x - leader.mesh.position.x, endWp.z - leader.mesh.position.z) >= 0.35
      ) {
        sceneCtrl.showHoverWorldLinePath([leader.mesh.position, endWp], { snapAnchor: nearestSnap });
      } else {
        sceneCtrl.clearHover();
      }
      return;
    }
    const startCell = {
      ...sceneCtrl.grid.worldToGrid(leader.mesh.position),
      surfaceId: surf
    };
    const path = sceneCtrl.grid.getMovePath(startCell, cell);
    if (path.length > 1) {
      sceneCtrl.showHoverPath(path, false, {
        startPoint: leader.mesh.position,
        endPoint: endWp,
        snapAnchor: nearestSnap
      });
    } else if (
      !sceneCtrl.grid.isSolid(cell.x, cell.y, cell.surfaceId || surf) &&
      Math.hypot(endWp.x - leader.mesh.position.x, endWp.z - leader.mesh.position.z) >= 0.35
    ) {
      sceneCtrl.showHoverWorldLinePath([leader.mesh.position, endWp], { snapAnchor: nearestSnap });
    } else {
      sceneCtrl.clearHover();
    }
    return;
  }

  if (gameMode === 'TOWN_HUB') {
    const leader = freeRoam.leader;
    if (!leader) return;
    const wp = worldPoint || sceneCtrl.grid.gridToWorld(cell.x, cell.y, 0.9, cell.surfaceId || leader.surfaceId || 'surface_0');
    if (isNav3D) {
      const nav = sceneCtrl.grid.findNavPath(leader.mesh.position, wp, { unitRadius: leader.bodyRadius ?? 0.38 });
      if (nav.reachable && nav.points.length >= 2) {
        sceneCtrl.showHoverWorldLinePath(nav.points);
      } else if (
        sceneCtrl.grid.canMoveWorldPos(leader.mesh.position, wp, leader.bodyRadius ?? 0.38) &&
        Math.hypot(wp.x - leader.mesh.position.x, wp.z - leader.mesh.position.z) >= 0.35
      ) {
        sceneCtrl.showHoverWorldLinePath([leader.mesh.position, wp]);
      } else {
        sceneCtrl.clearHover();
      }
      return;
    }
    const start = {
      ...sceneCtrl.grid.worldToGrid(leader.mesh.position),
      surfaceId: leader.surfaceId || 'surface_0'
    };
    const path = sceneCtrl.grid.getMovePath(start, cell);
    if (path.length > 1) {
      sceneCtrl.showHoverPath(path, false, { startPoint: leader.mesh.position, endPoint: wp });
    } else if (
      !sceneCtrl.grid.isSolid(cell.x, cell.y, cell.surfaceId || start.surfaceId) &&
      Math.hypot(wp.x - leader.mesh.position.x, wp.z - leader.mesh.position.z) >= 0.35
    ) {
      sceneCtrl.showHoverWorldLinePath([leader.mesh.position, wp]);
    } else {
      sceneCtrl.clearHover();
    }
    return;
  }

  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) return;

  const wp = worldPoint || sceneCtrl.grid.gridToWorld(cell.x, cell.y, 0.9, cell.surfaceId || unit.surfaceId);
  const originW = unit.mesh?.position || sceneCtrl.grid.gridToWorld(unit.gridPos.x, unit.gridPos.y, 0.9, unit.surfaceId);
  const aimAngleDeg = ((Math.atan2(wp.z - originW.z, wp.x - originW.x) * 180) / Math.PI + 360) % 360;

  const haz = (combatManager.hazardZones || []).find((z) => isPointInHazardZone(wp, z));
  const hazardSummary = haz ? `${haz.layer} ${haz.element} Vol ${Math.round(haz.volatility || 0)}%` : undefined;

  let nearestAnchor = null;
  let nearestAnchorDist = 2.5;
  for (const a of combatManager.coverAnchors || []) {
    if (!a || a.destroyed) continue;
    if (isNav3D) {
      if (Math.abs((a.snapPosition?.y ?? 0) - (originW.y - 0.9)) > 3.0) continue;
    } else if ((a.gridPos?.surfaceId || 'surface_0') !== (unit.surfaceId || 'surface_0')) {
      continue;
    }
    const d = Math.hypot(a.snapPosition.x - wp.x, a.snapPosition.z - wp.z);
    if (d <= (a.snapRadiusMeters ?? 2.5) && d < nearestAnchorDist) {
      nearestAnchorDist = d;
      nearestAnchor = a;
    }
  }
  const coverSummary = nearestAnchor ? `${nearestAnchor.coverType} COVER SNAP` : undefined;

  const hoveredEnemy = combatManager.units.find(
    (e) =>
      e &&
      !e.isDead() &&
      e.data.faction !== Faction.RADIANT &&
      e.mesh?.position &&
      Math.hypot(e.mesh.position.x - wp.x, e.mesh.position.z - wp.z) <= 1.55
  ) || null;
  if (hoveredEnemy) {
    hoveredEnemy.setBlockArcVisible?.(true);
  }

  if (inputMode === 'face') {
    damageLabPanel.clearPreview();
    debugOverlay?.clearMoveAndAim();
    sceneCtrl.previewFaceDirection(unit, cell, wp);
    const dirs = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
    const cardinal = dirs[Math.round(aimAngleDeg / 45) % 8];
    hud.showHoverTip(`Face ${cardinal} (${Math.round(aimAngleDeg)}°) · 0 AP · Frontal Shield Block ±60°`, pointerPos);
    hud.updatePointerTooltip({ summary: `Face ${cardinal} (${Math.round(aimAngleDeg)}°) · 0 AP` });
    return;
  }

  if (
    inputMode.startsWith('directional:') ||
    inputMode.startsWith('ultimate:') ||
    inputMode === 'ultimate'
  ) {
    const isUltimate = inputMode.startsWith('ultimate:') || inputMode === 'ultimate';
    const subMode = inputMode.startsWith('ultimate:')
      ? inputMode.slice('ultimate:'.length)
      : inputMode.startsWith('directional:')
      ? inputMode.slice('directional:'.length)
      : '';
    const ult = isUltimate ? CLASS_ULTIMATES[unit.data.archetype] : null;
    const dirTier = !isUltimate ? DIRECTIONAL_ART_TIERS[subMode] : null;

    let previewSpec = { shape: 'BEAM', lengthMeters: 12.0, widthMeters: 1.2, colorHex: 0x38bdf8 };
    let stopAtFirstUnit = false;
    let piercesUnits = true;
    let struckList = [];
    if (dirTier) {
      const lenM = (dirTier.range ?? 5) * 2.0;
      previewSpec = { shape: 'BEAM', lengthMeters: lenM, widthMeters: dirTier.widthMeters ?? 1.4, colorHex: 0x38bdf8 };
      stopAtFirstUnit = false;
      piercesUnits = true;
      const beam = queryContinuousBeamTargets(originW, aimAngleDeg, lenM, dirTier.widthMeters ?? 1.4, combatManager.units, sceneCtrl.grid, {
        stopAtHighCover: true,
        stopAtFirstUnit: false,
        excludeUnitId: unit.id,
        hazardZones: combatManager.hazardZones
      });
      struckList = beam.hitUnits || [];
    } else if (ult) {
      const arch = unit.data.archetype;
      const distToPtr = Math.hypot(wp.x - originW.x, wp.z - originW.z);
      const rad = (aimAngleDeg * Math.PI) / 180;
      if (arch === 'knight') {
        const pMode = subMode || hud.paladinUltimateMode || 'VERTICAL';
        if (pMode === 'HORIZONTAL') {
          previewSpec = { shape: 'ARC', radiusMeters: 8.0, arcDeg: 120, colorHex: 0xfacc15 };
          struckList = queryContinuousArcTargets(originW, aimAngleDeg, 8.0, 120, combatManager.units, unit.id);
        } else {
          previewSpec = { shape: 'BEAM', lengthMeters: 10.0, widthMeters: 1.5, colorHex: 0xfacc15 };
          stopAtFirstUnit = false;
          piercesUnits = true;
          struckList = queryContinuousBeamTargets(originW, aimAngleDeg, 10.0, 1.5, combatManager.units, sceneCtrl.grid, {
            stopAtHighCover: true,
            stopAtFirstUnit: false,
            excludeUnitId: unit.id,
            hazardZones: combatManager.hazardZones
          }).hitUnits || [];
        }
      } else if (arch === 'pyromancer') {
        const clamped = Math.min(14.0, Math.max(2.0, distToPtr));
        const endPoint = { x: originW.x + Math.cos(rad) * clamped, y: wp.y, z: originW.z + Math.sin(rad) * clamped };
        previewSpec = { shape: 'CIRCLE', radiusMeters: 4.0, endPoint, colorHex: 0xf97316 };
        struckList = queryContinuousCircleTargets(endPoint, 4.0, combatManager.units, unit.id);
      } else if (arch === 'lithomancer') {
        previewSpec = { shape: 'CIRCLE', radiusMeters: 7.0, endPoint: originW, colorHex: 0xd97706 };
        struckList = queryContinuousCircleTargets(originW, 7.0, combatManager.units, unit.id);
      } else if (arch === 'illusionist') {
        const clamped = Math.min(12.0, Math.max(2.0, distToPtr));
        const endPoint = { x: originW.x + Math.cos(rad) * clamped, y: wp.y, z: originW.z + Math.sin(rad) * clamped };
        previewSpec = { shape: 'CIRCLE', radiusMeters: 5.0, endPoint, colorHex: 0xc084fc };
        struckList = queryContinuousCircleTargets(endPoint, 5.0, combatManager.units, unit.id);
      } else if (arch === 'ranger' || arch === 'trapper') {
        previewSpec = { shape: 'BEAM', lengthMeters: 16.0, widthMeters: 1.2, colorHex: 0x34d399 };
        stopAtFirstUnit = true;
        piercesUnits = false;
        struckList = queryContinuousBeamTargets(originW, aimAngleDeg, 16.0, 1.2, combatManager.units, sceneCtrl.grid, {
          stopAtHighCover: true,
          stopAtFirstUnit: true,
          excludeUnitId: unit.id,
          hazardZones: combatManager.hazardZones
        }).hitUnits || [];
      } else {
        previewSpec = { shape: 'BEAM', lengthMeters: 16.0, widthMeters: 2.0, colorHex: 0x60a5fa };
        stopAtFirstUnit = false;
        piercesUnits = true;
        struckList = queryContinuousBeamTargets(originW, aimAngleDeg, 16.0, 2.0, combatManager.units, sceneCtrl.grid, {
          stopAtHighCover: true,
          stopAtFirstUnit: false,
          excludeUnitId: unit.id,
          hazardZones: combatManager.hazardZones
        }).hitUnits || [];
      }
    }

    if (shouldShowDirectionalAimIndicator({ shape: previewSpec.shape, stopAtFirstUnit, piercesUnits })) {
      debugOverlay?.renderAimPreview({ origin: originW, aimAngleDeg, ...previewSpec });
    } else {
      debugOverlay?.clearMoveAndAim();
    }

    const foeTargets = struckList.filter((u) => u.data.faction !== Faction.RADIANT);
    for (const foe of foeTargets) foe.setBlockArcVisible?.(true);
    const primaryTarget = hoveredEnemy || foeTargets[0] || null;
    if (primaryTarget) {
      const arcInfo = classifyAttackArc(originW, primaryTarget);
      const blockPct = getDirectionalBlockPct(unit, primaryTarget, { attackerPos: originW });
      const dirPreview = calculateDirectionalAttackPreview(unit, primaryTarget, sceneCtrl.grid, {
        attackerPos: originW,
        baseDamage: ult?.basePower ?? dirTier?.baseDamage ?? unit.data.baseDamage
      });
      damageLabPanel.showPreview(primaryTarget, ult, dirPreview);
      const label = ult ? ult.name : dirTier ? `${subMode} Art` : 'Directional';
      hud.updatePointerTooltip({
        arc: arcInfo.arc,
        blockPct,
        hazardSummary,
        summary: `${label} ${Math.round(aimAngleDeg)}° → ${primaryTarget.data.name} · 100% HIT · ~${dirPreview.unblockedDamage ?? dirPreview.minDamage} DMG (${foeTargets.length} in line)`
      });
      hud.showHoverTip(`${label} · ${Math.round(aimAngleDeg)}° · ${arcInfo.arc} (${Math.round(blockPct * 100)}% Block) · 100% HIT`, pointerPos);
    } else {
      damageLabPanel.clearPreview();
      const label = ult ? ult.name : dirTier ? `${subMode} Directional` : 'Directional';
      hud.updatePointerTooltip({
        hazardSummary,
        summary: `${label} · 360° Aim ${Math.round(aimAngleDeg)}° · Guaranteed Hit (No Miss)`
      });
    }
    return;
  }

  const key = `${cell.x},${cell.y}`;
  const surfSamp = isNav3D ? sceneCtrl.grid.sampleWalkableSurface(wp.x, wp.z, originW.y - 0.9, 2.4) : null;
  const gridCell = isNav3D ? null : sceneCtrl.grid.getCell(cell.x, cell.y);
  const elev = surfSamp ? Math.round(surfSamp.y / 3.0) : sceneCtrl.grid.getElevation(cell.x, cell.y);
  const elevTag = elev !== 0 ? ` · Elev ${elev > 0 ? '+' : ''}${elev}` : '';
  const isFragile = surfSamp
    ? Boolean(surfSamp.isFragile && !surfSamp.splintered)
    : Boolean(gridCell?.isBridge && gridCell?.isFragileBridge && gridCell?.bridgeIntact);
  const fragileTag = isFragile ? ' · [Fragile Bridge]' : '';
  const zone = combatManager.getLingeringZoneAt(cell.x, cell.y);
  const zoneTag = zone ? ` · ${zone.kind} (${zone.turnsRemaining}T)` : '';
  const volatility = combatManager.getTileVolatility(cell.x, cell.y);
  const volTag = volatility > 0 ? ` · Vol ${volatility}%` : '';

  if (inputMode === 'move') {
    damageLabPanel.clearPreview();
    debugOverlay?.renderMoveBounds(unit);
    debugOverlay?.renderCoverAnchorMarkers(combatManager.coverAnchors || [], nearestAnchor, false);

    const distMeters = Math.hypot(wp.x - originW.x, wp.z - originW.z);
    const maxMeters = unit.getMaxMoveMeters ? unit.getMaxMoveMeters(combatManager.hazardZones) : Number(unit.maxMoveMeters ?? 8.0);
    const walkable = isNav3D
      ? sceneCtrl.grid.canMoveWorldPos(originW, wp, unit.bodyRadius ?? 0.45)
      : (gridCell && !gridCell.isVoid && gridCell.cover !== CoverType.WALL && gridCell.cover !== CoverType.FULL);

    let arc = null;
    let blockPct = null;
    if (hoveredEnemy) {
      arc = classifyAttackArc(originW, hoveredEnemy);
      blockPct = getDirectionalBlockPct(unit, hoveredEnemy, { attackerPos: originW });
    }

    if (hoveredEnemy) {
      hud.updatePointerTooltip({
        arc: arc?.arc,
        blockPct,
        coverSummary,
        hazardSummary,
        summary: `${hoveredEnemy.data.name} · ${distMeters.toFixed(1)}m away · HP ${hoveredEnemy.hp}/${hoveredEnemy.maxHp}`
      });
    } else if (unit.canMove && !unit.hasMovedThisTurn && distMeters <= maxMeters && walkable) {
      hud.updatePointerTooltip({
        coverSummary,
        hazardSummary,
        summary: `Move ${distMeters.toFixed(1)}m / ${maxMeters.toFixed(1)}m (0 AP)${elevTag}${fragileTag}`
      });
    } else if (hazardSummary || coverSummary) {
      hud.updatePointerTooltip({
        coverSummary,
        hazardSummary,
        summary: `${distMeters.toFixed(1)}m (Max ${maxMeters.toFixed(1)}m)`
      });
    }

    const targetSnapWp = nearestAnchor?.snapPosition || wp;
    if (isNav3D) {
      if (unit.canMove && !unit.hasMovedThisTurn && walkable && distMeters <= maxMeters + 0.35 && distMeters >= 0.25) {
        const nav = sceneCtrl.grid.findNavPath(originW, targetSnapWp, {
          maxMeters: maxMeters + 0.25,
          unitRadius: unit.bodyRadius ?? 0.45
        });
        if (nav.reachable && nav.points.length >= 2) {
          sceneCtrl.showHoverWorldLinePath(nav.points, { snapAnchor: nearestAnchor });
        } else {
          sceneCtrl.showHoverWorldLinePath([originW, wp], { blocked: true });
        }
      } else if (unit.canMove && !unit.hasMovedThisTurn && (!walkable || distMeters > maxMeters)) {
        sceneCtrl.showHoverWorldLinePath([originW, wp], { blocked: true });
      } else {
        sceneCtrl.clearHover();
      }
    } else if (
      sceneCtrl.cachedReachable.has(key) ||
      (cell.x === unit.gridPos.x && cell.y === unit.gridPos.y && walkable && distMeters <= maxMeters)
    ) {
      const path = sceneCtrl.grid.getMovePath(unit.gridPos, cell, unit.getEffectiveMoveRange());
      if (path.length > 1) {
        sceneCtrl.showHoverPath(path, false, {
          startPoint: unit.mesh?.position || originW,
          endPoint: targetSnapWp,
          snapAnchor: nearestAnchor
        });
      } else if (Math.hypot(targetSnapWp.x - originW.x, targetSnapWp.z - originW.z) >= 0.3) {
        sceneCtrl.showHoverWorldLinePath([originW, targetSnapWp], { snapAnchor: nearestAnchor });
      } else {
        sceneCtrl.clearHover();
      }
    } else if (unit.canMove && !unit.hasMovedThisTurn && (!walkable || distMeters > maxMeters)) {
      sceneCtrl.showHoverWorldLinePath([originW, wp], { blocked: true });
    } else {
      sceneCtrl.clearHover();
    }
    if (nearestAnchor || elevTag || fragileTag || zoneTag || volTag) {
      hud.showHoverTip(`Move ${distMeters.toFixed(1)}m (0 AP)${coverSummary ? ` · ${coverSummary}` : ''}${elevTag}${fragileTag}${zoneTag}${volTag}`, pointerPos);
    }
    return;
  }

  const target = findCachedTarget(cell, worldPoint);
  if (
    (inputMode === 'projectile' ||
      inputMode === 'melee' ||
      inputMode === 'loot_cache' ||
      inputMode.startsWith('skill:') ||
      inputMode.startsWith('consumable:')) &&
    target
  ) {
    if (inputMode === 'projectile') debugOverlay?.clearMoveAndAim();
    if (inputMode === 'loot_cache') {
      damageLabPanel.clearPreview();
      const cache = target.cache;
      const previewList = (cache?.items || []).map((i) => `${i.count}× ${i.itemId}`).join(', ');
      hud.showHoverTip(`Recover Loot Cache (1 AP) — ${previewList}`, pointerPos);
    } else if (inputMode.startsWith('consumable:')) {
      damageLabPanel.clearPreview();
      const item = CONSUMABLES[inputMode.slice(11)];
      if (item) {
        sceneCtrl.showHoverArea(cell, item.aoeRadius ?? 0, wp);
        const tLabel = target.unit ? target.unit.data.name : `(${cell.x}, ${cell.y})`;
        const attuneTag = item.isMagicRelic && !unit.isMagicCapable ? ' · ⚠ Non-Mage (2AP, +15AT, Miscast)' : '';
        hud.showHoverTip(`${item.name} → ${tLabel}${attuneTag}${fragileTag}${zoneTag}${volTag}`, pointerPos);
      }
    } else if (target.unit && target.unit.data.faction !== Faction.RADIANT) {
      target.unit.setBlockArcVisible?.(true);
      const skill = inputMode === 'projectile'
        ? BASIC_ATTACKS[unit.getBasicProjectileId()]
        : inputMode === 'melee'
          ? BASIC_ATTACKS[unit.getBasicMeleeId()]
          : SKILLS[inputMode.slice(6)];
      const arcInfo = classifyAttackArc(originW, target.unit);
      const blockPct = getDirectionalBlockPct(unit, target.unit, { attackerPos: originW });
      const preview = calculateDirectionalAttackPreview(unit, target.unit, sceneCtrl.grid, {
        attackerPos: originW,
        baseDamage: skill?.basePower ?? skill?.baseDamageOverride ?? unit.data.baseDamage
      });
      damageLabPanel.showPreview(target.unit, skill, preview);
      const dmgStr = `${preview.unblockedDamage ?? preview.minDamage} DMG`;
      hud.updatePointerTooltip({
        arc: arcInfo.arc,
        blockPct,
        hazardSummary,
        summary: `${skill?.name || 'Strike'} → ${target.unit.data.name} · 100% HIT · ${dmgStr}`
      });
      hud.showHoverTip(`${skill?.name || 'Strike'} → ${target.unit.data.name} · 100% HIT · ${dmgStr}${volTag}`, pointerPos);
      if (target.movePath) {
        sceneCtrl.showHoverMoveAndTarget(target.movePath, cell, {
          startPoint: originW,
          targetRingPoint: target.unit.mesh?.position,
          targetMode: 'enemy'
        });
      } else if (inputMode === 'projectile') {
        sceneCtrl.clearHover();
      } else {
        const hoverRad = inputMode.startsWith('skill:')
          ? (skill?.aoeRadius ?? 0) + (unit.getEffectiveAoeBonus ? unit.getEffectiveAoeBonus(skill) : 0)
          : 0;
        sceneCtrl.showHoverArea(cell, hoverRad, target.unit.mesh?.position || wp);
      }
    } else if (inputMode.startsWith('skill:')) {
      damageLabPanel.clearPreview();
      const skill = SKILLS[inputMode.slice(6)];
      const effAoe = (skill?.aoeRadius ?? 0) + (unit.getEffectiveAoeBonus ? unit.getEffectiveAoeBonus(skill) : 0);
      sceneCtrl.showHoverArea(cell, effAoe, wp);
      hud.showHoverTip(`${skill.name} (${wp.x.toFixed(1)}m, ${wp.z.toFixed(1)}m)${fragileTag}${zoneTag}${volTag}`, pointerPos);
    }
  } else if (isNav3D && worldPoint && inputMode.startsWith('skill:')) {
    damageLabPanel.clearPreview();
    const skill = SKILLS[inputMode.slice(6)];
    if (skill && (skill.targetType === TargetType.GROUND_AOE || skill.targetType === TargetType.EMPTY_TILE)) {
      const rangeBonus = unit.getEffectiveRangeBonus ? unit.getEffectiveRangeBonus(skill) : 0;
      const distM = Math.hypot(wp.x - originW.x, wp.z - originW.z);
      if (distM <= (skill.range + rangeBonus) * 2.0 + 0.6) {
        const effAoe = (skill?.aoeRadius ?? 0) + (unit.getEffectiveAoeBonus ? unit.getEffectiveAoeBonus(skill) : 0);
        sceneCtrl.showHoverArea(cell, effAoe, wp);
        hud.showHoverTip(`${skill.name} (${wp.x.toFixed(1)}m, ${wp.z.toFixed(1)}m)${fragileTag}${zoneTag}${volTag}`, pointerPos);
      }
    }
  } else if (isNav3D && worldPoint && inputMode.startsWith('consumable:')) {
    damageLabPanel.clearPreview();
    const item = CONSUMABLES[inputMode.slice(11)];
    if (item && item.targetType !== 'ALLY' && item.targetType !== 'DOWNED_ALLY' && item.targetType !== 'SELF' && item.targetType !== 'OUT_OF_COMBAT') {
      const distM = Math.hypot(wp.x - originW.x, wp.z - originW.z);
      if (distM <= (item.range ?? 3) * 2.0 + 0.6) {
        sceneCtrl.showHoverArea(cell, item.aoeRadius ?? 0, wp);
        hud.showHoverTip(`${item.name} (${wp.x.toFixed(1)}m, ${wp.z.toFixed(1)}m)${fragileTag}${zoneTag}${volTag}`, pointerPos);
      }
    }
  } else {
    if (inputMode === 'projectile') debugOverlay?.clearMoveAndAim();
    damageLabPanel.clearPreview();
    if (hazardSummary || volTag || zoneTag) {
      hud.updatePointerTooltip({ hazardSummary, coverSummary, summary: `(${wp.x.toFixed(1)}m, ${wp.z.toFixed(1)}m)` });
      hud.showHoverTip(`(${wp.x.toFixed(1)}m, ${wp.z.toFixed(1)}m)${zoneTag}${volTag}`, pointerPos);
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
const btnFowTopbar = document.getElementById('btn-fow-topbar');
function renderCombatMinimap() {
  const focus = combatManager.activeUnit || freeRoam.leader;
  const pos = focus
    ? (sceneCtrl.grid?.isNavWorld3D ? focus.mesh.position : sceneCtrl.grid.worldToGrid(focus.mesh.position))
    : combatManager.dungeonFloor?.playerSpawn;
  const pods = gameMode === 'TURN_BASED_COMBAT' ? combatManager.pods : patrolMgr.pods;
  minimap.render(pos, pods, sceneCtrl.grid);
}
combatManager.onVisibilityChanged = () => {
  renderCombatMinimap();
};

function syncFowButtons(enabled) {
  const txt = enabled ? 'FoW: On' : 'FoW: Off';
  if (btnFowToggle) {
    btnFowToggle.textContent = txt;
    btnFowToggle.classList.toggle('is-active', !enabled);
  }
  if (btnFowTopbar) {
    btnFowTopbar.textContent = txt;
    btnFowTopbar.classList.toggle('is-active', !enabled);
  }
}

function toggleFogOfWar(forceState = null) {
  if (gameMode === 'TOWN_HUB') return;
  const next = forceState !== null ? Boolean(forceState) : !sceneCtrl.grid.fogEnabled;
  sceneCtrl.grid.setFogEnabled(next);
  combatManager.fowDisabled = !next;
  minimap.revealAll = !next;
  syncFowButtons(next);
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
btnFowToggle?.addEventListener('click', () => toggleFogOfWar());
btnFowTopbar?.addEventListener('click', () => toggleFogOfWar());

const pbrStudioDrawer = document.getElementById('pbr-studio-drawer');
const btnPbrStudio = document.getElementById('btn-pbr-studio');
const btnPbrStudioDrawer = document.getElementById('btn-pbr-studio-drawer');
const btnTexturesToggle = document.getElementById('btn-textures-toggle');
const chkPbrTextures = document.getElementById('pbr-textures-enabled');
let texturesEnabled = true;

function setTexturesEnabled(next) {
  texturesEnabled = Boolean(next);
  sceneCtrl.navWorld?.pbr?.setTexturesEnabled?.(texturesEnabled);
  roomViewer?.pbr?.setTexturesEnabled?.(texturesEnabled);
  if (btnTexturesToggle) {
    btnTexturesToggle.textContent = `Textures: ${texturesEnabled ? 'On' : 'Off'}`;
    btnTexturesToggle.classList.toggle('is-active', !texturesEnabled);
  }
  if (chkPbrTextures) chkPbrTextures.checked = texturesEnabled;
}

btnTexturesToggle?.addEventListener('click', () => setTexturesEnabled(!texturesEnabled));
chkPbrTextures?.addEventListener('change', (e) => setTexturesEnabled(Boolean(e.target.checked)));

function syncPbrStudioFromWorld() {
  const world = sceneCtrl.navWorld;
  const st = world?.pbr?.state;
  if (!st || !pbrStudioDrawer) return;
  const themeEl = document.getElementById('pbr-theme-select');
  if (themeEl && st.theme) themeEl.value = st.theme;
  const activeSlice = String(world.activeSlice ?? 'all');
  pbrStudioDrawer.querySelectorAll('[data-tier-slice]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.tierSlice === activeSlice);
  });
  pbrStudioDrawer.querySelectorAll('[data-pbr-view]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.pbrView === (st.viewMode || 'pbr'));
  });
  const texOn = st.texturesEnabled !== false;
  if (chkPbrTextures) chkPbrTextures.checked = texOn;
  if (btnTexturesToggle) {
    btnTexturesToggle.textContent = `Textures: ${texOn ? 'On' : 'Off'}`;
    btnTexturesToggle.classList.toggle('is-active', !texOn);
  }
  const setSlider = (id, valId, val, fixed = 2) => {
    const el = document.getElementById(id);
    const vEl = document.getElementById(valId);
    if (el) el.value = String(val);
    if (vEl) vEl.textContent = Number(val).toFixed(fixed);
  };
  setSlider('pbr-normal', 'pbr-normal-val', st.normalStrength ?? 2.0, 1);
  setSlider('pbr-moss', 'pbr-moss-val', st.mossAmount ?? 0.45, 2);
  setSlider('pbr-rock-size', 'pbr-rock-size-val', st.rockSize ?? 1.0, 2);
  setSlider('pbr-rock-crag', 'pbr-rock-crag-val', st.rockCrag ?? 1.0, 2);
  const navChk = document.getElementById('pbr-show-nav');
  if (navChk) navChk.checked = Boolean(world.navDebugGroup?.visible);
}

function togglePbrStudio(forceState = null) {
  if (!pbrStudioDrawer) return;
  hud.closeMenuDrawer();
  const nextOpen = forceState !== null ? Boolean(forceState) : pbrStudioDrawer.hidden;
  pbrStudioDrawer.hidden = !nextOpen;
  btnPbrStudio?.classList.toggle('is-active', nextOpen);
  if (nextOpen) syncPbrStudioFromWorld();
}

btnPbrStudio?.addEventListener('click', () => togglePbrStudio());
btnPbrStudioDrawer?.addEventListener('click', () => togglePbrStudio());
document.getElementById('btn-close-pbr-studio')?.addEventListener('click', () => togglePbrStudio(false));

pbrStudioDrawer?.querySelectorAll('[data-tier-slice]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const slice = btn.dataset.tierSlice || 'all';
    sceneCtrl.navWorld?.applyTierSlice?.(slice);
    syncPbrStudioFromWorld();
  });
});

document.getElementById('pbr-theme-select')?.addEventListener('change', (e) => {
  const world = sceneCtrl.navWorld;
  if (!world?.pbr) return;
  world.pbr.rebuildTextures(e.target.value, world.pbr.state.seed);
  world.applyMossTransforms?.();
  syncPbrStudioFromWorld();
});

pbrStudioDrawer?.querySelectorAll('[data-pbr-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const world = sceneCtrl.navWorld;
    world?.pbr?.applyViewMode?.(btn.dataset.pbrView || 'pbr');
    syncPbrStudioFromWorld();
  });
});

document.getElementById('pbr-normal')?.addEventListener('input', (e) => {
  const world = sceneCtrl.navWorld;
  if (!world?.pbr) return;
  world.pbr.state.normalStrength = Number(e.target.value);
  world.pbr.applyNormalScaleToAll();
  const valEl = document.getElementById('pbr-normal-val');
  if (valEl) valEl.textContent = world.pbr.state.normalStrength.toFixed(1);
});

document.getElementById('pbr-moss')?.addEventListener('input', (e) => {
  const world = sceneCtrl.navWorld;
  if (!world?.pbr) return;
  world.pbr.state.mossAmount = Number(e.target.value);
  world.pbr.rebuildTextures(world.pbr.state.theme, world.pbr.state.seed);
  world.applyMossTransforms?.();
  const valEl = document.getElementById('pbr-moss-val');
  if (valEl) valEl.textContent = world.pbr.state.mossAmount.toFixed(2);
});

document.getElementById('pbr-rock-size')?.addEventListener('input', (e) => {
  const world = sceneCtrl.navWorld;
  if (!world?.pbr) return;
  world.pbr.state.rockSize = Number(e.target.value);
  world.applyDynamicRockTransforms?.();
  const valEl = document.getElementById('pbr-rock-size-val');
  if (valEl) valEl.textContent = world.pbr.state.rockSize.toFixed(2);
});

document.getElementById('pbr-rock-crag')?.addEventListener('input', (e) => {
  const world = sceneCtrl.navWorld;
  if (!world?.pbr) return;
  world.pbr.state.rockCrag = Number(e.target.value);
  world.applyDynamicRockTransforms?.();
  world.pbr.applyNormalScaleToAll();
  const valEl = document.getElementById('pbr-rock-crag-val');
  if (valEl) valEl.textContent = world.pbr.state.rockCrag.toFixed(2);
});

document.getElementById('pbr-show-nav')?.addEventListener('change', (e) => {
  const world = sceneCtrl.navWorld;
  if (world?.navDebugGroup) {
    world.navDebugEnabled = Boolean(e.target.checked);
    world.navDebugGroup.visible = world.navDebugEnabled;
  }
});

document.getElementById('btn-pbr-reseed')?.addEventListener('click', () => {
  const world = sceneCtrl.navWorld;
  if (!world?.pbr) return;
  const nextSeed = Math.floor(Math.random() * 89999) + 1000;
  world.pbr.rebuildTextures(world.pbr.state.theme, nextSeed);
  world.applyMossTransforms?.();
});

let roomViewer = null;
const openRoomViewer = (openOpts = {}) => {
  hud.closeMenuDrawer();
  if (!roomViewer) {
    roomViewer = new RoomViewer(
      (previewRoom, roomOpts = {}) => restartBattle(previewRoom, { ...hud.getMissionOptions(), ...roomOpts }, 1),
      {
        getMissionOptions: () => hud.getMissionOptions(),
        onDeployFloor: (floorOpts) => restartBattle(hud.selectedRoom || 'standard_patrol', { ...hud.getMissionOptions(), ...floorOpts }, 1)
      }
    );
  }
  roomViewer.open({ theme: sceneCtrl.navWorld?.pbr?.state?.theme, ...openOpts });
};
document.getElementById('btn-room-viewer')?.addEventListener('click', () => openRoomViewer());
document.getElementById('btn-room-viewer-drawer')?.addEventListener('click', () => openRoomViewer());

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

  if (e.key === 'F1') {
    e.preventDefault();
    debugOverlay?.toggle();
    return;
  }
  if (e.key === 'F9') {
    e.preventDefault();
    debugPanel.toggle();
    return;
  }
  if (k === 'q') { sceneCtrl.snapRotate(-1); return; }
  if (k === 'e' && gameMode !== 'TOWN_HUB') { sceneCtrl.snapRotate(1); return; }
  if (k === 'l') { toggleLayerView(); return; }
  if (k === 'g') { toggleFogOfWar(); return; }

  if (gameMode === 'OVERWATCH_AMBUSH') {
    const radiants = combatManager.units.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    if (e.key >= '1' && e.key <= '4') {
      const idx = Number(e.key) - 1;
      if (freeRoam.overwatchAmbush && radiants[idx]) {
        freeRoam.overwatchAmbush.aimIndex = idx;
        freeRoam.ambushUnit = radiants[idx];
        hud.updateOverwatchAmbushBar({
          visible: true,
          unitCount: radiants.length,
          selectedName: radiants[idx].data.name
        });
      }
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      commitOverwatchAmbushMode();
    }
    return;
  }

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
      freeRoam.swapActiveScout(Number(e.key) - 1, patrolMgr.getMaxSuspicionPct());
      refreshFreeRoamHud();
    } else if (k === 'c') {
      const next = freeRoam.roamStance === 'CROUCH' ? 'WALK' : 'CROUCH';
      freeRoam.setStance(next);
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
  else if ((k === 'v' || k === 'h') && inputMode.startsWith('ultimate') && combatManager.activeUnit?.data?.archetype === 'knight') {
    const mode = k === 'v' ? 'VERTICAL' : 'HORIZONTAL';
    hud.paladinUltimateMode = mode;
    selectMode(`ultimate:${mode}`);
  }
  else if (k === 'h') triggerTakeCover();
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
    syncStealthHudBar();

    if (combatManager.dungeonFloor && freeRoam.leader) {
      if (sceneCtrl.grid?.isNavWorld3D) {
        const lp = freeRoam.leader.mesh.position;
        const samp = sceneCtrl.grid.sampleWalkableSurface(lp.x, lp.z, lp.y - 0.9, 2.5);
        if (samp && samp.roomId >= 0) {
          minimap.markDiscovered(samp.roomId);
        }
        const res = combatManager.checkFreeRoamWorldInteractions(freeRoam.leader);
        if (res?.claimedAny) refreshFreeRoamHud();
        hud.updatePouchPill(combatManager.expeditionPouch);
        minimap.render(lp, patrolMgr.pods, sceneCtrl.grid);
        if (res?.reachedExit) {
          freeRoam.exitFreeRoam();
          gameMode = 'TURN_BASED_COMBAT';
          combatManager.completeDungeonFloor();
        }
      } else {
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
    }
  } else if (gameMode === 'OVERWATCH_AMBUSH') {
    debugOverlay?.renderOverwatchCones(combatManager.units);
  } else if (gameMode === 'TOWN_HUB') {
    freeRoam.update(delta, sceneCtrl.keysPressed, []);
    updateTownHubDistrictReadout();
    if (freeRoam.leader) {
      if (sceneCtrl.grid?.isNavWorld3D) {
        const lp = freeRoam.leader.mesh.position;
        const mapKey = `${Math.round(lp.x)},${Math.round(lp.z)}`;
        if (mapKey !== _lastTownMapKey) {
          _lastTownMapKey = mapKey;
          minimap.renderTownHub(lp, sceneCtrl.grid);
        }
        const curElev = Math.round(lp.y - 0.9);
        if (curElev !== _lastTownElev) {
          _lastTownElev = curElev;
          hud.renderUnitCard(freeRoam.leader);
        }
      } else {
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
    }
  } else if (gameMode === 'AMBUSH_SETUP') {
    hud.updateAmbushSetupAvailability(false);
  }

  for (const u of combatManager.units) {
    u.updateRigAnimation?.(delta, elapsed);
  }
  for (const pod of patrolMgr.pods || []) {
    for (const eu of pod.units || []) {
      eu.updateRigAnimation?.(delta, elapsed);
    }
  }

  const focusUnit = gameMode === 'FREE_ROAM'
    ? freeRoam.leader
    : gameMode === 'AMBUSH_SETUP' || gameMode === 'OVERWATCH_AMBUSH'
    ? freeRoam.ambushUnit || freeRoam.leader
    : gameMode === 'TOWN_HUB'
    ? freeRoam.leader
    : combatManager.activeUnit;
  if (focusUnit) {
    if (!sceneCtrl.grid?.isNavWorld3D) {
      const fc = sceneCtrl.grid.worldToGrid(focusUnit.mesh.position);
      const fElev = sceneCtrl.grid.getElevation(fc.x, fc.y, focusUnit.surfaceId);
      sceneCtrl.grid.updateSurfaceFade(focusUnit.mesh.position, fElev, sceneCtrl.layerViewMode || 'auto');
    }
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
    gameMode === 'FREE_ROAM' || gameMode === 'AMBUSH_SETUP' || gameMode === 'OVERWATCH_AMBUSH' ? patrolMgr.pods : null
  );
  debugPanel.updatePerf();
});

if (typeof window !== 'undefined') {
  window.__AETHER_DEBUG__ = {
    getMode: () => gameMode,
    getStateContract: () => buildGameStateContract(combatManager, freeRoam, Boolean(debugOverlay?.enabled)),
    enterTownHub,
    loadRoom: (room, opts = null) => restartBattle(room, { ...hud.getMissionOptions(), ...(opts || {}) }, 1),
    openRoomViewer: (opts = {}) => openRoomViewer(opts),
    closeRoomViewer: () => roomViewer?.close(),
    getRoomViewer: () => roomViewer,
    setTierSlice: (slice = 'all') => {
      sceneCtrl.navWorld?.applyTierSlice?.(slice);
      syncPbrStudioFromWorld();
    },
    setPbrTheme: (theme = 'classic') => {
      if (!sceneCtrl.navWorld?.pbr) return;
      sceneCtrl.navWorld.pbr.rebuildTextures(theme, sceneCtrl.navWorld.pbr.state.seed);
      sceneCtrl.navWorld.applyMossTransforms?.();
      syncPbrStudioFromWorld();
    },
    swapScout: (idx) => {
      const ok = freeRoam.swapActiveScout(idx, patrolMgr.getMaxSuspicionPct());
      refreshFreeRoamHud();
      return ok;
    },
    setStance: (stance) => {
      freeRoam.setStance(stance);
      refreshFreeRoamHud();
    },
    toggleDebug: (val) => (val === undefined ? debugOverlay?.toggle() : debugOverlay?.setEnabled(Boolean(val))),
    toggleFogOfWar: (val) => toggleFogOfWar(val),
    setTexturesEnabled: (val) => setTexturesEnabled(val === undefined ? !texturesEnabled : val),
    selectActionMode: (mode) => selectMode(mode),
    startCombatNow: async (opening = 'PREEMPTIVE', skipOverwatch = true) => {
      const lp = freeRoam.leader?.mesh?.position || { x: 0, z: 0 };
      const candidates = patrolMgr.pods.filter((p) => !p.defeated && p.units?.some((u) => !u.isDead()));
      candidates.sort((a, b) => {
        const ua = a.units.find((u) => !u.isDead())?.mesh?.position || lp;
        const ub = b.units.find((u) => !u.isDead())?.mesh?.position || lp;
        return Math.hypot(ua.x - lp.x, ua.z - lp.z) - Math.hypot(ub.x - lp.x, ub.z - lp.z);
      });
      const pod = candidates[0];
      if (!pod) return false;
      await triggerCombatFromRoam({
        pod,
        opening,
        struckEnemy: pod.units.find((u) => !u.isDead()) || null,
        striker: freeRoam.activeScout || freeRoam.leader,
        skipOverwatchAmbush: skipOverwatch
      });
      return true;
    },
    launchOverwatchAmbush: () => commitOverwatchAmbushMode(),
    previewAim: (angleDeg = 0, mode = null) => {
      const unit = combatManager.activeUnit;
      if (!unit) return null;
      if (mode) selectMode(mode);
      const rad = (angleDeg * Math.PI) / 180;
      const origin = unit.mesh?.position || sceneCtrl.grid.gridToWorld(unit.gridPos.x, unit.gridPos.y, 0.9, unit.surfaceId);
      const wp = new THREE.Vector3(origin.x + Math.cos(rad) * 10, origin.y, origin.z + Math.sin(rad) * 10);
      const cell = sceneCtrl.grid.worldToGrid(wp);
      handleTileHover(cell, { x: 720, y: 450 }, wp);
      return wp;
    },
    setOverdrive100: () => {
      for (const u of combatManager.units) {
        if (u.data.faction === Faction.RADIANT && !u.isDead()) {
          u.overdrive = 100;
          u.focus = 5;
          u.ap = 2;
          u.canMove = true;
          u.hasMovedThisTurn = false;
        }
      }
      refreshCombatOverlaysOnly();
    },
    spawnShowcaseHazards: async () => {
      const anchor = freeRoam.activeScout || freeRoam.leader || combatManager.activeUnit;
      const p = anchor?.mesh?.position || (sceneCtrl.grid?.isNavWorld3D ? { x: 0, y: 0.9, z: 0 } : { x: 36, y: 0.9, z: 36 });
      await combatManager.spawnHazardZone({ id: 'dbg_oil', shape: 'CIRCLE', layer: 'L0', element: 'OIL', origin: { x: p.x + 3, y: p.y - 0.9, z: p.z }, radiusMeters: 2.8, volatility: 30, turnsRemaining: 3 });
      await combatManager.spawnHazardZone({ id: 'dbg_water', shape: 'CIRCLE', layer: 'L0', element: 'WATER', origin: { x: p.x - 3, y: p.y - 0.9, z: p.z }, radiusMeters: 2.6, volatility: 15, turnsRemaining: 3 });
      await combatManager.spawnHazardZone({ id: 'dbg_smoke', shape: 'CIRCLE', layer: 'L2', element: 'SMOKE', origin: { x: p.x, y: p.y - 0.9, z: p.z + 3.5 }, radiusMeters: 2.8, volatility: 0, turnsRemaining: 3 });
      debugOverlay?._rebuildDebugGeometry?.();
    },
    sceneCtrl,
    combatManager,
    freeRoam,
    patrolMgr,
    get debugOverlay() { return debugOverlay; },
    hud
  };
}


