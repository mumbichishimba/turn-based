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
import { BattleHUD } from './ui/battleHud.js';
import { DebugPanel } from './ui/debugPanel.js';
import { FreeRoamController } from './roam/freeRoamController.js';
import { PatrolManager } from './roam/patrolManager.js';
import { Minimap } from './ui/minimap.js';
import { RoomViewer } from './ui/roomViewer.js';
import { getSessionConfig } from './utils/rng.js';

const session = getSessionConfig();
const canvas = document.getElementById('scene-canvas');

let gameMode = 'FREE_ROAM'; // 'FREE_ROAM' | 'TRANSITION_TO_COMBAT' | 'TURN_BASED_COMBAT'
let inputMode = 'move';
let stagedAction = null;
let latestPayload = null;

const sceneCtrl = new SceneController(canvas, {
  onTileHover: handleTileHover,
  onTileClick: handleTileClick,
  onRightClick: cancelStagedAction
});

const hud = new BattleHUD({
  onActionSelected: handleActionButton,
  onConfirmAction: commitStagedAction,
  onCancelAction: cancelStagedAction,
  onRoomChange: (room, opts) => restartBattle(room, opts, 1),
  onMissionDeploy: (room, opts) => restartBattle(room, opts, 1),
  onRedeploy: (room, opts, wave) => restartBattle(room, opts, wave)
});
hud.setSeed(session.seed);

const enemyAI = new EnemyAI();
const patrolMgr = new PatrolManager(sceneCtrl.grid, sceneCtrl.scene);
const freeRoam = new FreeRoamController(sceneCtrl.grid, [], sceneCtrl, sceneCtrl.vfx, triggerCombatFromRoam);
const minimap = new Minimap(document.getElementById('minimap-canvas'));

const combatManager = new CombatManager(
  sceneCtrl.grid,
  enemyAI,
  sceneCtrl.scene,
  (payload) => {
    latestPayload = payload;
    if (gameMode !== 'TURN_BASED_COMBAT') return;
    if (payload.state === CombatState.PLAYER_INPUT && payload.activeUnit) {
      if (!stagedAction) inputMode = 'move';
      hud.setInputMode(inputMode);
    }
    sceneCtrl.refreshSpatialOverlays(
      payload.activeUnit,
      inputMode,
      combatManager.units,
      payload.state === CombatState.PLAYER_INPUT && !stagedAction
    );
    hud.render(payload);
  },
  sceneCtrl.vfx,
  (worldPos, text, tone) => hud.spawnFloatingNumber(worldPos, text, tone, (p) => sceneCtrl.projectToScreen(p)),
  {
    rng: session.rng,
    onShake: (intensity, ms) => sceneCtrl.shake(intensity, ms),
    onFocusCell: (cell) => sceneCtrl.focusOnCell(cell),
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
        combatManager.state === CombatState.PLAYER_INPUT
      );
    }
  },
  (wave) => restartBattle(hud.selectedRoom, hud.getMissionOptions(), wave),
  sceneCtrl.renderer
);
if (session.debug) debugPanel.show();

function refreshFreeRoamHud() {
  hud.renderFreeRoam(
    freeRoam.leader,
    combatManager.wave,
    combatManager.maxWaves,
    () => freeRoam.attemptFieldStrike(patrolMgr.pods),
    combatManager.dungeonState
  );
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
  gameMode = 'FREE_ROAM';
  sceneCtrl.panKeysEnabled = false;
  sceneCtrl.clearOverlays();
  patrolMgr.setVisible(true);
  freeRoam.enterFreeRoam();
  updateFreeRoamVisibility(true);
  refreshFreeRoamHud();
}

async function triggerCombatFromRoam(encounter) {
  if (gameMode !== 'FREE_ROAM') return;
  gameMode = 'TRANSITION_TO_COMBAT';
  freeRoam.exitFreeRoam();
  encounter.pod.inCombat = true;
  const extraPods = patrolMgr.pods.filter(
    (p) => p !== encounter.pod && !p.defeated && !p.inCombat && p.state === 'ALERT'
  );
  for (const ep of extraPods) ep.inCombat = true;
  patrolMgr.setVisible(false);
  sceneCtrl.panKeysEnabled = true;

  hud.showEncounterBanner(encounter.opening);
  await new Promise((r) => setTimeout(r, 250));

  gameMode = 'TURN_BASED_COMBAT';
  await combatManager.beginRoamEncounter({ ...encounter, extraPods });
}

function restartBattle(room, opts, wave = 1) {
  stagedAction = null;
  hud.setStagedAction(null);
  sceneCtrl.clearOverlays();
  sceneCtrl.vfx.reset();
  const { playerUnits, pods, floor } = combatManager.setupRoamArena(room, opts, wave);
  freeRoam.setUnits(playerUnits);
  patrolMgr.initPods(pods);
  minimap.setFloor(floor);
  minimap.render(floor?.playerSpawn, patrolMgr.pods);
  enterFreeRoamMode();
}

function handleActionButton(act) {
  if (combatManager.isBusy) return;
  if (act === 'move') selectMode('move');
  else if (act === 'projectile') selectMode('projectile');
  else if (act === 'melee') selectMode('melee');
  else if (act === 'overwatch') triggerOverwatch();
  else if (act === 'skill0') triggerSkillIndex(0);
  else if (act === 'skill1') triggerSkillIndex(1);
  else if (act === 'wait') triggerWait();
}

function selectMode(mode) {
  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) return;
  cancelStagedAction();
  inputMode = mode;
  hud.setInputMode(mode);
  sceneCtrl.refreshSpatialOverlays(unit, inputMode, combatManager.units, true);
}

function triggerOverwatch() {
  const unit = combatManager.activeUnit;
  if (!unit || combatManager.isBusy || combatManager.state !== CombatState.PLAYER_INPUT) return;
  if (unit.ap < 1 || unit.hasStatus(StatusType.PINNED)) return;
  cancelStagedAction();
  sceneCtrl.clearOverlays();
  combatManager.executeAction(unit, { type: 'overwatch' });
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
  const skillId = unit.data.skills[idx];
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

  if ((inputMode === 'projectile' || inputMode === 'melee' || (inputMode === 'move' && sceneCtrl.cachedTargets.has(key))) && sceneCtrl.cachedTargets.has(key)) {
    const { unit: targetUnit, movePath } = sceneCtrl.cachedTargets.get(key);
    const useMeleeId = unit.data.basicMelee;
    const attackId = inputMode === 'projectile' ? unit.data.basicProjectile : useMeleeId;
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
    if (movePath) {
      return {
        type: 'move_and_attack',
        path: movePath,
        skillId,
        targetCell,
        targetUnit,
        atDelay: 15 + 25,
        label: `Move + ${skill.name} → ${targetUnit.data.name}`
      };
    }
    return {
      type: 'skill',
      skillId,
      targetCell,
      targetUnit,
      aoeRadius: skill.aoeRadius ?? 0,
      atDelay: skill.apCost >= 2 ? 40 : 25,
      label: `${skill.name}${targetUnit ? ` → ${targetUnit.data.name}` : ''}`
    };
  }
  return null;
}

function handleTileClick(cell) {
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
  if (!cell || stagedAction) return;

  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) return;

  const key = `${cell.x},${cell.y}`;
  if (inputMode === 'move' && sceneCtrl.cachedReachable.has(key)) {
    const info = sceneCtrl.cachedReachable.get(key);
    const isSprint = info.apCost === 2;
    const path = sceneCtrl.grid.getMovePath(unit.gridPos, cell, unit.getEffectiveMoveRange() * (isSprint ? 2 : 1));
    sceneCtrl.showHoverPath(path, isSprint);
    const cov = sceneCtrl.grid.getBestAdjacentCover(cell.x, cell.y);
    const covText = cov === CoverType.FULL ? ' · Full Cover (+40% Def)' : cov === CoverType.HALF ? ' · Half Cover (+20% Def)' : '';
    if (isSprint) hud.showHoverTip(`SPRINT (2 AP · Ends Turn)${covText}`, pointerPos);
    else if (covText) hud.showHoverTip(`Move (1 AP)${covText}`, pointerPos);
    return;
  }

  if ((inputMode === 'projectile' || inputMode === 'melee' || inputMode === 'move' || inputMode.startsWith('skill:')) && sceneCtrl.cachedTargets.has(key)) {
    const target = sceneCtrl.cachedTargets.get(key);
    if (target.unit && target.unit.data.faction !== Faction.RADIANT) {
      const skill = inputMode === 'projectile'
        ? BASIC_ATTACKS[unit.data.basicProjectile]
        : (inputMode === 'melee' || inputMode === 'move')
        ? BASIC_ATTACKS[unit.data.basicMelee]
        : SKILLS[inputMode.slice(6)];
      const attackerPos = target.movePath ? target.movePath[target.movePath.length - 1] : unit.gridPos;
      const dist = Math.abs(attackerPos.x - target.unit.gridPos.x) + Math.abs(attackerPos.y - target.unit.gridPos.y);
      const cover = sceneCtrl.grid.getCoverAgainst(attackerPos, target.unit.gridPos);
      const preview = calculateAttackPreview(unit, target.unit, skill, {
        cover,
        isFlanked: cover === CoverType.NONE,
        isMelee: Boolean(skill?.isMelee) || (dist <= 1 && inputMode !== 'projectile'),
        hasAtCritBonus: Boolean(unit.hasAtCritBonus),
        attackerElevation: sceneCtrl.grid.getElevation(attackerPos.x, attackerPos.y),
        defenderElevation: sceneCtrl.grid.getElevation(target.unit.gridPos.x, target.unit.gridPos.y)
      });
      const dmgStr = preview.minDamage === preview.maxDamage ? `${preview.minDamage} DMG` : `${preview.minDamage}–${preview.maxDamage} DMG`;
      const prefix = target.movePath ? `Move + ${skill.name} (2 AP) · ` : '';
      hud.showHoverTip(`${prefix}${target.unit.data.name} · ${preview.hitChance}% HIT · ${preview.critChance}% CRIT · ${dmgStr}`, pointerPos);
      if (target.movePath) sceneCtrl.showHoverMoveAndTarget(target.movePath, cell);
      else sceneCtrl.showHoverArea(cell, 0);
    } else if (inputMode.startsWith('skill:')) {
      const skill = SKILLS[inputMode.slice(6)];
      sceneCtrl.showHoverArea(cell, skill?.aoeRadius ?? 0);
      hud.showHoverTip(`${skill.name} (${cell.x}, ${cell.y})`, pointerPos);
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
function toggleFogOfWar() {
  const next = !sceneCtrl.grid.fogEnabled;
  sceneCtrl.grid.setFogEnabled(next);
  minimap.revealAll = !next;
  if (btnFowToggle) {
    btnFowToggle.textContent = next ? 'FoW: On' : 'FoW: Off';
  }
  if (gameMode === 'FREE_ROAM') {
    updateFreeRoamVisibility(true);
  } else if (gameMode === 'TURN_BASED_COMBAT') {
    combatManager._refreshVisibility();
    sceneCtrl.refreshSpatialOverlays(
      combatManager.activeUnit,
      inputMode,
      combatManager.units,
      combatManager.state === CombatState.PLAYER_INPUT && !stagedAction
    );
  }
}
btnFowToggle?.addEventListener('click', toggleFogOfWar);

const roomViewer = new RoomViewer((previewRoom) => restartBattle(previewRoom, hud.getMissionOptions(), 1));

window.addEventListener('keydown', (e) => {
  if (roomViewer.isOpen()) {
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
  if (k === 'e') { sceneCtrl.snapRotate(1); return; }
  if (k === 'l') { toggleLayerView(); return; }
  if (k === 'g') { toggleFogOfWar(); return; }

  if (gameMode === 'FREE_ROAM') {
    if (e.key >= '1' && e.key <= '4') {
      freeRoam.setLeader(Number(e.key) - 1);
      refreshFreeRoamHud();
    } else if (e.key === ' ' || k === 'f') {
      e.preventDefault();
      freeRoam.attemptFieldStrike(patrolMgr.pods);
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
  else if (e.key === '4') triggerOverwatch();
  else if (e.key === '5') triggerSkillIndex(0);
  else if (e.key === '6') triggerSkillIndex(1);
  else if (e.key === ' ') {
    e.preventDefault();
    if (stagedAction) commitStagedAction();
    else triggerWait();
  }
});
window.addEventListener('keyup', (e) => sceneCtrl.keysPressed.delete(e.key.toLowerCase()));

const timer = new THREE.Timer();
timer.connect(document);

restartBattle(hud.selectedRoom, hud.getMissionOptions(), 1);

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
      minimap.render(lc, patrolMgr.pods);

      const ex = combatManager.dungeonFloor.exitCell;
      if ((combatManager.dungeonState?.keys ?? 0) >= 1 && lc.x === ex.x && lc.y === ex.y) {
        freeRoam.exitFreeRoam();
        gameMode = 'TURN_BASED_COMBAT';
        combatManager.completeDungeonFloor();
      }
    }
  }

  const focusUnit = gameMode === 'FREE_ROAM' ? freeRoam.leader : combatManager.activeUnit;
  if (focusUnit) {
    const fc = sceneCtrl.grid.worldToGrid(focusUnit.mesh.position);
    const fElev = sceneCtrl.grid.getElevation(fc.x, fc.y, focusUnit.surfaceId);
    sceneCtrl.grid.updateSurfaceFade(focusUnit.mesh.position, fElev, sceneCtrl.layerViewMode || 'auto');
  }

  sceneCtrl.update(delta, elapsed);
  hud.updateUnitPlates(
    combatManager.units,
    sceneCtrl.grid,
    (p) => sceneCtrl.projectToScreen(p),
    gameMode === 'FREE_ROAM' ? patrolMgr.pods : null
  );
  debugPanel.updatePerf();
});
