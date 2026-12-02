import * as THREE from 'three';
import './style.css';
import { SKILLS, TargetType } from './data/skills.js';
import { BASIC_ATTACKS } from './data/basicAttacks.js';
import { Faction, UNIT_BLUEPRINTS } from './data/units.js';
import { StatusType } from './data/statuses.js';
import { GridManager, CoverType } from './battle/gridManager.js';
import { CombatManager, CombatState } from './battle/combatManager.js';
import { EnemyAI } from './battle/enemyAI.js';
import { VfxManager } from './battle/vfxManager.js';
import { calculateAttackPreview } from './battle/damageCalculator.js';

// --- DOM Elements ---
const canvas = document.getElementById('scene-canvas');
const unitPlatesEl = document.getElementById('unit-plates');
const floatingNumbersEl = document.getElementById('floating-numbers');
const atBarEl = document.getElementById('hud-at-bar');
const actionBarEl = document.getElementById('hud-action-bar');
const unitCardEl = document.getElementById('hud-unit-card');
const combatLogEl = document.getElementById('hud-combat-log');
const hoverTipEl = document.getElementById('hud-hover-tip');

const academyModalEl = document.getElementById('hud-academy-modal');
const academyContentEl = document.getElementById('academy-content');
const btnAcademy = document.getElementById('btn-academy');
const btnCloseAcademy = document.getElementById('btn-close-academy');
const btnNewMap = document.getElementById('btn-new-map');

const battleEndEl = document.getElementById('hud-battle-end');
const battleEndTitleEl = document.getElementById('battle-end-title');
const battleEndSubtitleEl = document.getElementById('battle-end-subtitle');
const btnRedeploy = document.getElementById('btn-redeploy');

// --- Three.js Scene & Renderer ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1118);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// --- Isometric Perspective Camera (45° Y / -35.264° X default, rotatable) ---
const camera = new THREE.PerspectiveCamera(
  36,
  window.innerWidth / window.innerHeight,
  0.5,
  220
);

let currentRadius = 42;
let desiredRadius = 42;
let cameraYaw = Math.PI / 4;
let desiredYaw = Math.PI / 4;
let cameraPitch = Math.atan(1 / Math.SQRT2); // 35.264°
let desiredPitch = cameraPitch;
const cameraTarget = new THREE.Vector3(24, 0, 24);
const desiredTarget = new THREE.Vector3(24, 0, 24);

function syncCameraTransform() {
  const horiz = currentRadius * Math.cos(cameraPitch);
  camera.position.set(
    cameraTarget.x + horiz * Math.sin(cameraYaw),
    cameraTarget.y + currentRadius * Math.sin(cameraPitch),
    cameraTarget.z + horiz * Math.cos(cameraYaw)
  );
  camera.lookAt(cameraTarget);
}
syncCameraTransform();

// --- Lighting ---
const ambientLight = new THREE.AmbientLight(0xcbd5e1, 0.72);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.55);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.85);
dirLight.position.set(42, 54, 30);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 5;
dirLight.shadow.camera.far = 140;
const dShadow = 34;
dirLight.shadow.camera.left = -dShadow;
dirLight.shadow.camera.right = dShadow;
dirLight.shadow.camera.top = dShadow;
dirLight.shadow.camera.bottom = -dShadow;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);
scene.add(dirLight.target);
dirLight.target.position.set(24, 0, 24);

// --- Shield Icon CanvasTexture for XCOM Cover Feedback ---
function createShieldTexture(isFull) {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(32, 6);
  ctx.lineTo(54, 14);
  ctx.lineTo(52, 34);
  ctx.quadraticCurveTo(46, 50, 32, 58);
  ctx.quadraticCurveTo(18, 50, 12, 34);
  ctx.lineTo(10, 14);
  ctx.closePath();

  ctx.fillStyle = isFull ? 'rgba(56, 189, 248, 0.92)' : 'rgba(15, 23, 42, 0.75)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#38bdf8';
  ctx.stroke();

  if (!isFull) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.92)';
    ctx.fillRect(0, 0, 32, size);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const halfShieldTex = createShieldTexture(false);
const fullShieldTex = createShieldTexture(true);

// --- Spatial Feedback Overlay Groups ---
const overlayGroup = new THREE.Group();
const hoverGroup = new THREE.Group();
scene.add(overlayGroup);
scene.add(hoverGroup);

const tilePlaneGeo = new THREE.PlaneGeometry(1.82, 1.82);
const tileEdgeGeo = new THREE.EdgesGeometry(tilePlaneGeo);

const moveTileMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false
});
const moveEdgeMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 });

const sprintTileMat = new THREE.MeshBasicMaterial({
  color: 0xf59e0b, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false
});
const sprintEdgeMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.72 });

const pathTileMat = new THREE.MeshBasicMaterial({
  color: 0x7dd3fc, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false
});
const sprintPathTileMat = new THREE.MeshBasicMaterial({
  color: 0xfcd34d, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false
});

const attackTileMat = new THREE.MeshBasicMaterial({
  color: 0xef4444, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false
});
const attackEdgeMat = new THREE.LineBasicMaterial({ color: 0xf87171 });

const allyTileMat = new THREE.MeshBasicMaterial({
  color: 0x10b981, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false
});
const allyEdgeMat = new THREE.LineBasicMaterial({ color: 0x34d399 });

const skillAreaTileMat = new THREE.MeshBasicMaterial({
  color: 0xf59e0b, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false
});
const skillAreaEdgeMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.7 });

const hoverCursorMat = new THREE.MeshBasicMaterial({
  color: 0xffffff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false
});

function clearGroup(group) {
  while (group.children.length > 0) group.remove(group.children[0]);
}

function addTileOverlay(group, x, y, fillMat, edgeMat = null, yOffset = 0.03) {
  const cell = grid.cells[x]?.[y];
  const tile = new THREE.Mesh(tilePlaneGeo, fillMat);
  tile.rotation.x = -Math.PI / 2;
  tile.position.copy(grid.gridToWorld(x, y, yOffset));

  if (cell?.isStair && cell.stairDir) {
    const slope = Math.atan2(2.2, grid.tileSize);
    tile.rotation.order = 'YXZ';
    tile.rotation.y = Math.atan2(cell.stairDir.x, cell.stairDir.y);
    tile.rotation.x = -Math.PI / 2 - slope;
    tile.position.y += 0.08;
  }
  group.add(tile);

  if (edgeMat) {
    const border = new THREE.LineSegments(tileEdgeGeo, edgeMat);
    border.rotation.copy(tile.rotation);
    border.position.copy(tile.position);
    border.position.y += 0.005;
    group.add(border);
  }
}

function addShieldSprite(group, x, y, coverType) {
  const mat = new THREE.SpriteMaterial({
    map: coverType === CoverType.FULL ? fullShieldTex : halfShieldTex,
    transparent: true,
    depthTest: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.62, 0.62, 1);
  sprite.position.copy(grid.gridToWorld(x, y, 0.55));
  group.add(sprite);
}

// --- Core Game Instances ---
const grid = new GridManager(scene, 24, 24, 2.0);
const enemyAI = new EnemyAI();
const vfx = new VfxManager(scene);

let inputMode = 'move';
let cachedReachable = new Map();
let cachedTargets = new Map();
let hoveredCell = null;
let latestHudPayload = null;

function spawnFloatingNumber(worldPos, text, tone = 'damage') {
  const proj = worldPos.clone();
  proj.y += 1.65;
  proj.project(camera);

  const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;

  const el = document.createElement('span');
  el.className = `float-num ${tone}`;
  el.textContent = text;
  el.style.left = `${sx.toFixed(1)}px`;
  el.style.top = `${sy.toFixed(1)}px`;
  floatingNumbersEl.appendChild(el);
  setTimeout(() => el.remove(), 980);
}

const combatManager = new CombatManager(grid, enemyAI, scene, (payload) => {
  latestHudPayload = payload;
  if (payload.state === CombatState.PLAYER_INPUT && payload.activeUnit) {
    if (!inputMode || inputMode === 'move' || payload.state !== CombatState.TARGETING) {
      inputMode = 'move';
    }
    focusCameraOnCell(payload.activeUnit.gridPos);
  }
  refreshSpatialOverlays();
  renderHud(payload);
}, vfx, spawnFloatingNumber);

function focusCameraOnCell(cell) {
  const pos = grid.gridToWorld(cell.x, cell.y, 0);
  desiredTarget.copy(pos);
}

function refreshSpatialOverlays() {
  clearGroup(overlayGroup);
  cachedReachable.clear();
  cachedTargets.clear();

  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) {
    return;
  }

  if (inputMode === 'move' && unit.ap >= 1) {
    const moveRange = unit.getEffectiveMoveRange();
    const maxRange = unit.ap >= 2 ? moveRange * 2 : moveRange;
    const cells = grid.getReachableCells(unit.gridPos, maxRange);
    for (const c of cells) {
      const isSprint = c.dist > moveRange;
      const apCost = isSprint ? 2 : 1;
      cachedReachable.set(`${c.x},${c.y}`, { ...c, apCost });
      addTileOverlay(
        overlayGroup,
        c.x,
        c.y,
        isSprint ? sprintTileMat : moveTileMat,
        isSprint ? sprintEdgeMat : moveEdgeMat,
        0.03
      );
      const cov = grid.getBestAdjacentCover(c.x, c.y);
      if (cov !== CoverType.NONE) {
        addShieldSprite(overlayGroup, c.x, c.y, cov);
      }
    }
    return;
  }

  if ((inputMode === 'projectile' || inputMode === 'melee') && unit.ap >= 1) {
    const atkId = inputMode === 'projectile' ? unit.data.basicProjectile : unit.data.basicMelee;
    const atk = BASIC_ATTACKS[atkId];
    if (!atk) return;
    for (const u of combatManager.units) {
      if (u.isDead() || u.data.faction === Faction.RADIANT) continue;
      if (!grid.isCellVisible(u.gridPos.x, u.gridPos.y)) continue;
      const dist = Math.abs(u.gridPos.x - unit.gridPos.x) + Math.abs(u.gridPos.y - unit.gridPos.y);
      if (dist <= atk.range && (!atk.requiresLos || grid.hasLineOfSight(unit.gridPos, u.gridPos))) {
        cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos });
        addTileOverlay(overlayGroup, u.gridPos.x, u.gridPos.y, attackTileMat, attackEdgeMat, 0.04);
      }
    }
    return;
  }

  if (inputMode.startsWith('skill:')) {
    const skillId = inputMode.slice(6);
    const skill = SKILLS[skillId];
    if (!skill || !unit.canUseSkill(skillId)) return;

    if (skill.targetType === TargetType.ENEMY) {
      for (const u of combatManager.units) {
        if (u.isDead() || u.data.faction === Faction.RADIANT) continue;
        if (!grid.isCellVisible(u.gridPos.x, u.gridPos.y)) continue;
        const dist = Math.abs(u.gridPos.x - unit.gridPos.x) + Math.abs(u.gridPos.y - unit.gridPos.y);
        if (dist <= skill.range && (!skill.requiresLos || grid.hasLineOfSight(unit.gridPos, u.gridPos))) {
          cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos });
          addTileOverlay(overlayGroup, u.gridPos.x, u.gridPos.y, attackTileMat, attackEdgeMat, 0.04);
        }
      }
    } else if (skill.targetType === TargetType.ALLY) {
      for (const u of combatManager.units) {
        if (u.isDead() || u.data.faction !== Faction.RADIANT) continue;
        const dist = Math.abs(u.gridPos.x - unit.gridPos.x) + Math.abs(u.gridPos.y - unit.gridPos.y);
        if (dist <= skill.range) {
          cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos });
          addTileOverlay(overlayGroup, u.gridPos.x, u.gridPos.y, allyTileMat, allyEdgeMat, 0.04);
        }
      }
    } else if (skill.targetType === TargetType.EMPTY_TILE || skill.targetType === TargetType.GROUND_AOE) {
      for (let x = 0; x < grid.width; x++) {
        for (let y = 0; y < grid.height; y++) {
          const dist = Math.abs(x - unit.gridPos.x) + Math.abs(y - unit.gridPos.y);
          if (dist > skill.range || dist === 0) continue;
          if (skill.targetType === TargetType.EMPTY_TILE && grid.isSolid(x, y)) continue;
          if (skill.requiresLos && !grid.hasLineOfSight(unit.gridPos, { x, y })) continue;
          cachedTargets.set(`${x},${y}`, { unit: null, cell: { x, y } });
          addTileOverlay(overlayGroup, x, y, skillAreaTileMat, skillAreaEdgeMat, 0.032);
        }
      }
    }
  }
}

function refreshHoverPreview() {
  clearGroup(hoverGroup);
  hoverTipEl.hidden = true;

  if (!hoveredCell || !grid.inBounds(hoveredCell.x, hoveredCell.y)) return;
  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) {
    return;
  }

  const key = `${hoveredCell.x},${hoveredCell.y}`;

  if (inputMode === 'move' && cachedReachable.has(key)) {
    const targetInfo = cachedReachable.get(key);
    const isSprint = targetInfo.apCost === 2;
    const maxRange = unit.getEffectiveMoveRange() * (isSprint ? 2 : 1);
    const path = grid.getMovePath(unit.gridPos, hoveredCell, maxRange);
    for (let i = 1; i < path.length; i++) {
      addTileOverlay(hoverGroup, path[i].x, path[i].y, isSprint ? sprintPathTileMat : pathTileMat, null, 0.045);
    }
    const cov = grid.getBestAdjacentCover(hoveredCell.x, hoveredCell.y);
    const covText = cov === CoverType.FULL ? ' · Full Cover (+40% Def)' : cov === CoverType.HALF ? ' · Half Cover (+20% Def)' : '';
    if (isSprint) {
      showHoverTip(`SPRINT (2 AP · Ends Turn)${covText}`);
    } else if (covText) {
      showHoverTip(`Move (1 AP)${covText}`);
    }
    return;
  }

  if ((inputMode === 'projectile' || inputMode === 'melee' || inputMode.startsWith('skill:')) && cachedTargets.has(key)) {
    const target = cachedTargets.get(key);
    if (target.unit && target.unit.data.faction !== Faction.RADIANT) {
      let skill = null;
      if (inputMode === 'projectile') skill = BASIC_ATTACKS[unit.data.basicProjectile];
      else if (inputMode === 'melee') skill = BASIC_ATTACKS[unit.data.basicMelee];
      else skill = SKILLS[inputMode.slice(6)];

      const dist = Math.abs(unit.gridPos.x - target.unit.gridPos.x) + Math.abs(unit.gridPos.y - target.unit.gridPos.y);
      const cover = grid.getCoverAgainst(unit.gridPos, target.unit.gridPos);
      const attackerElevation = grid.getElevation(unit.gridPos.x, unit.gridPos.y);
      const defenderElevation = grid.getElevation(target.unit.gridPos.x, target.unit.gridPos.y);

      const preview = calculateAttackPreview(unit, target.unit, skill, {
        cover,
        isFlanked: cover === CoverType.NONE,
        isMelee: Boolean(skill?.isMelee) || (dist <= 1 && inputMode !== 'projectile'),
        hasAtCritBonus: Boolean(unit.hasAtCritBonus),
        attackerElevation,
        defenderElevation
      });

      const dmgStr =
        preview.minDamage === preview.maxDamage
          ? `${preview.minDamage} DMG`
          : `${preview.minDamage}–${preview.maxDamage} DMG`;
      const tags = [];
      if (preview.isFlanked) tags.push('FLANKED');
      else if (cover === CoverType.FULL) tags.push('Full Cover');
      else if (cover === CoverType.HALF) tags.push('Half Cover');
      if (attackerElevation > defenderElevation && !skill?.isProjectile) tags.push('High Ground');
      if (attackerElevation > defenderElevation && dist > 1) tags.push('High Ground');

      showHoverTip(
        `${target.unit.data.name} · ${preview.hitChance}% HIT · ${preview.critChance}% CRIT · ${dmgStr}${tags.length ? ' · ' + tags[0] : ''}`
      );
      addTileOverlay(hoverGroup, hoveredCell.x, hoveredCell.y, hoverCursorMat, null, 0.05);
    } else if (inputMode.startsWith('skill:')) {
      const skill = SKILLS[inputMode.slice(6)];
      const rad = skill?.aoeRadius ?? 0;
      for (let dx = -rad; dx <= rad; dx++) {
        for (let dy = -rad; dy <= rad; dy++) {
          const ax = hoveredCell.x + dx;
          const ay = hoveredCell.y + dy;
          if (grid.inBounds(ax, ay)) {
            addTileOverlay(hoverGroup, ax, ay, hoverCursorMat, attackEdgeMat, 0.05);
          }
        }
      }
      showHoverTip(`${skill.name} (${hoveredCell.x}, ${hoveredCell.y})`);
    }
  }
}

let lastPointerClient = { x: 0, y: 0 };
function showHoverTip(text) {
  hoverTipEl.textContent = text;
  hoverTipEl.style.left = `${lastPointerClient.x + 14}px`;
  hoverTipEl.style.top = `${lastPointerClient.y - 12}px`;
  hoverTipEl.hidden = false;
}

// --- Raycasting & Camera Orbit/Pan/Zoom ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let isPanning = false;
let isRotating = false;
let dragLast = { x: 0, y: 0 };
let pointerDown = { x: 0, y: 0 };

function updatePointerNDC(e) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  lastPointerClient = { x: e.clientX, y: e.clientY };
}

function raycastFloor() {
  if (!grid.walkableMeshes.length) return null;
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(grid.walkableMeshes, false);
  if (hits.length === 0) return null;
  const hit = hits[0];
  const cell = hit.object.userData?.gridCell ?? grid.worldToGrid(hit.point);
  if (!grid.inBounds(cell.x, cell.y)) return null;
  if (grid.cells[cell.x][cell.y].isVoid) return null;
  return cell;
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointerdown', (e) => {
  pointerDown = { x: e.clientX, y: e.clientY };
  dragLast = { x: e.clientX, y: e.clientY };
  if (e.button === 0) {
    isRotating = true;
  } else if (e.button === 1 || e.button === 2) {
    isPanning = true;
  }
});

canvas.addEventListener('pointermove', (e) => {
  const dx = e.clientX - dragLast.x;
  const dy = e.clientY - dragLast.y;
  dragLast = { x: e.clientX, y: e.clientY };

  if (isRotating && Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) > 4) {
    desiredYaw -= dx * 0.0065;
    desiredPitch = THREE.MathUtils.clamp(desiredPitch + dy * 0.0055, 0.35, 1.32);
    hoverTipEl.hidden = true;
    return;
  }

  if (isPanning) {
    const scale = (currentRadius * 0.72) / window.innerHeight;
    const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    desiredTarget.addScaledVector(right, -dx * scale);
    desiredTarget.addScaledVector(forward, dy * scale * 1.4);
    return;
  }

  updatePointerNDC(e);
  const cell = raycastFloor();
  if (!cell && hoveredCell) {
    hoveredCell = null;
    refreshHoverPreview();
  } else if (cell && (!hoveredCell || cell.x !== hoveredCell.x || cell.y !== hoveredCell.y)) {
    hoveredCell = cell;
    refreshHoverPreview();
  } else if (cell && !hoverTipEl.hidden) {
    hoverTipEl.style.left = `${lastPointerClient.x + 14}px`;
    hoverTipEl.style.top = `${lastPointerClient.y - 12}px`;
  }
});

canvas.addEventListener('pointerup', async (e) => {
  if (e.button === 0) isRotating = false;
  if (e.button === 1 || e.button === 2) {
    isPanning = false;
    return;
  }
  if (e.button !== 0) return;
  if (Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) > 6) return;

  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) {
    return;
  }

  updatePointerNDC(e);
  const cell = raycastFloor();
  if (!cell) return;

  const key = `${cell.x},${cell.y}`;

  if (inputMode === 'move' && cachedReachable.has(key)) {
    const targetInfo = cachedReachable.get(key);
    const apCost = targetInfo.apCost ?? 1;
    const maxRange = unit.getEffectiveMoveRange() * apCost;
    const path = grid.getMovePath(unit.gridPos, cell, maxRange);
    if (path.length > 1) {
      clearGroup(overlayGroup);
      clearGroup(hoverGroup);
      hoverTipEl.hidden = true;
      await combatManager.executeAction(unit, { type: 'move', path, apCost });
    }
    return;
  }

  if ((inputMode === 'projectile' || inputMode === 'melee') && cachedTargets.has(key)) {
    const { unit: targetUnit } = cachedTargets.get(key);
    const attackId = inputMode === 'projectile' ? unit.data.basicProjectile : unit.data.basicMelee;
    clearGroup(overlayGroup);
    clearGroup(hoverGroup);
    hoverTipEl.hidden = true;
    inputMode = 'move';
    await combatManager.executeAction(unit, { type: 'basic_attack', attackId, targetUnit });
    return;
  }

  if (inputMode.startsWith('skill:') && cachedTargets.has(key)) {
    const skillId = inputMode.slice(6);
    const { unit: targetUnit, cell: targetCell } = cachedTargets.get(key);
    clearGroup(overlayGroup);
    clearGroup(hoverGroup);
    hoverTipEl.hidden = true;
    inputMode = 'move';
    await combatManager.executeAction(unit, {
      type: 'skill',
      skillId,
      targetCell,
      targetUnit
    });
  }
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = e.deltaY > 0 ? 1.1 : 0.9;
  desiredRadius = THREE.MathUtils.clamp(desiredRadius * factor, 20, 82);
}, { passive: false });

// --- Keyboard Shortcuts & Panning ---
const keysPressed = new Set();
window.addEventListener('keydown', (e) => {
  if (!academyModalEl.hidden) {
    if (e.key === 'Escape') academyModalEl.hidden = true;
    return;
  }
  keysPressed.add(e.key.toLowerCase());

  if (e.key === 'Escape') {
    inputMode = 'move';
    refreshSpatialOverlays();
    refreshHoverPreview();
    if (latestHudPayload) renderHud(latestHudPayload);
  } else if (e.key === '1') selectActionMode('move');
  else if (e.key === '2') selectActionMode('projectile');
  else if (e.key === '3') selectActionMode('melee');
  else if (e.key === '4') triggerOverwatch();
  else if (e.key === '5') triggerSkillIndex(0);
  else if (e.key === '6') triggerSkillIndex(1);
  else if (e.key === ' ') {
    e.preventDefault();
    triggerWait();
  }
});
window.addEventListener('keyup', (e) => keysPressed.delete(e.key.toLowerCase()));

function selectActionMode(mode) {
  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) return;
  inputMode = mode;
  refreshSpatialOverlays();
  refreshHoverPreview();
  if (latestHudPayload) renderHud(latestHudPayload);
}

function triggerOverwatch() {
  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) return;
  if (unit.ap < 1 || unit.hasStatus(StatusType.PINNED)) return;
  clearGroup(overlayGroup);
  clearGroup(hoverGroup);
  combatManager.executeAction(unit, { type: 'overwatch' });
}

function triggerWait() {
  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) return;
  clearGroup(overlayGroup);
  clearGroup(hoverGroup);
  combatManager.executeAction(unit, { type: 'wait' });
}

function triggerSkillIndex(idx) {
  const unit = combatManager.activeUnit;
  if (!unit || unit.data.faction !== Faction.RADIANT || combatManager.state !== CombatState.PLAYER_INPUT) return;
  const skillId = unit.data.skills[idx];
  const skill = SKILLS[skillId];
  if (!skill || !unit.canUseSkill(skillId)) return;

  if (skill.targetType === TargetType.SELF) {
    clearGroup(overlayGroup);
    clearGroup(hoverGroup);
    combatManager.executeAction(unit, {
      type: 'skill',
      skillId,
      targetCell: unit.gridPos,
      targetUnit: unit
    });
  } else {
    selectActionMode(`skill:${skillId}`);
  }
}

// --- HUD Rendering ---
function renderHud(payload) {
  renderATBar(payload.turnOrder || [], payload.wave || 1, payload.maxWaves || 3);
  renderActionBar(payload.activeUnit, payload.state);
  renderUnitCard(payload.activeUnit);
  renderCombatLog(payload.logs || []);

  if (payload.state === CombatState.BATTLE_END) {
    const won = payload.winner === Faction.RADIANT;
    const wave = payload.wave || 1;
    const maxWaves = payload.maxWaves || 3;
    if (won && wave < maxWaves) {
      battleEndTitleEl.textContent = `Wave ${wave} Cleared!`;
      battleEndSubtitleEl.textContent = `Radiant Squad auto-revived & cooldowns reset. Ready for Wave ${wave + 1}/${maxWaves}.`;
      btnRedeploy.textContent = `Next Skirmish (Wave ${wave + 1})`;
      btnRedeploy.dataset.nextWave = String(wave + 1);
    } else if (won) {
      battleEndTitleEl.textContent = 'Skirmish Series Complete!';
      battleEndSubtitleEl.textContent = 'All 3 escalating Magitech-AI waves neutralized.';
      btnRedeploy.textContent = 'Start New Wave 1';
      btnRedeploy.dataset.nextWave = '1';
    } else {
      battleEndTitleEl.textContent = `Wave ${wave} Failed`;
      battleEndSubtitleEl.textContent = 'The Radiant squad fell in combat. Retry this wave.';
      btnRedeploy.textContent = `Retry Wave ${wave}`;
      btnRedeploy.dataset.nextWave = String(wave);
    }
    battleEndEl.hidden = false;
  } else {
    battleEndEl.hidden = true;
  }
}

function renderATBar(turnOrder, wave = 1, maxWaves = 3) {
  const bonusLabels = {
    CRIT: 'CRIT',
    HEAL: 'HEAL +25%',
    ZERO_AP: 'ZERO AP'
  };
  const rows = turnOrder
    .map((entry, i) => {
      const cls = [
        'at-slot',
        i === 0 ? 'is-current' : '',
        entry.kind === 'rift' ? 'is-rift' : entry.faction === Faction.MAGITECH_AI ? 'is-enemy' : ''
      ]
        .filter(Boolean)
        .join(' ');
      const hex = `#${entry.color.toString(16).padStart(6, '0')}`;
      const badge = entry.bonus
        ? `<span class="at-bonus-badge ${entry.bonus.toLowerCase()}">${bonusLabels[entry.bonus]}</span>`
        : '';
      return `
        <div class="${cls}">
          <span class="at-dot" style="background:${hex}; box-shadow:0 0 8px ${hex}"></span>
          <div class="at-info">
            <span class="at-name">${entry.name}</span>
            <span class="at-meta">${entry.kind === 'rift' ? '3×3 BLAST' : 'UNIT'} · AT ${entry.at}</span>
          </div>
          ${badge}
        </div>
      `;
    })
    .join('');

  atBarEl.innerHTML = `<div class="at-header">AT Timeline · Wave ${wave}/${maxWaves}</div>${rows}`;
}

function renderActionBar(unit, state) {
  const isPlayerTurn =
    unit && unit.data.faction === Faction.RADIANT && state === CombatState.PLAYER_INPUT;

  if (!isPlayerTurn) {
    const msg =
      state === CombatState.AI_THINKING
        ? 'Magitech-AI executing turn…'
        : state === CombatState.EXECUTING_ACTION
        ? 'Resolving action…'
        : 'Advancing AT Timeline…';
    actionBarEl.innerHTML = `<div class="action-label" style="padding:8px 16px;color:var(--ink-secondary)">${msg}</div>`;
    return;
  }

  const proj = BASIC_ATTACKS[unit.data.basicProjectile];
  const melee = BASIC_ATTACKS[unit.data.basicMelee];
  const s1 = SKILLS[unit.data.skills[0]];
  const s2 = SKILLS[unit.data.skills[1]];
  const cd1 = unit.cooldowns.get(s1.id) ?? 0;
  const cd2 = unit.cooldowns.get(s2.id) ?? 0;
  const pinned = unit.hasStatus(StatusType.PINNED);
  const freeLabel = unit.hasZeroApAvailable ? '0 AP (FREE)' : null;

  const moveRng = unit.getEffectiveMoveRange();
  actionBarEl.innerHTML = `
    <button class="action-btn ${inputMode === 'move' ? 'is-active' : ''}" data-act="move" ${unit.ap < 1 ? 'disabled' : ''}>
      <span class="action-key">[1] MOVE</span>
      <span class="action-label">${unit.ap >= 2 ? 'Move / Sprint' : 'Move'}</span>
      <span class="action-meta">${unit.ap >= 2 ? `1 AP: ${moveRng} · 2 AP: ${moveRng * 2}` : `1 AP · ${moveRng} tiles`}</span>
    </button>
    <button class="action-btn ${inputMode === 'projectile' ? 'is-active' : ''}" data-act="projectile" title="${proj.desc}" ${unit.ap < 1 ? 'disabled' : ''}>
      <span class="action-key">[2] RANGED</span>
      <span class="action-label">${proj.name}</span>
      <span class="action-meta">1 AP · ${proj.baseDamageOverride} DMG · Rng ${proj.range}</span>
    </button>
    <button class="action-btn ${inputMode === 'melee' ? 'is-active' : ''}" data-act="melee" title="${melee.desc}" ${unit.ap < 1 ? 'disabled' : ''}>
      <span class="action-key">[3] MELEE</span>
      <span class="action-label">${melee.name}</span>
      <span class="action-meta">1 AP · ${melee.baseDamageOverride} DMG · Rng 1</span>
    </button>
    <button class="action-btn" data-act="overwatch" ${unit.ap < 1 || pinned ? 'disabled' : ''}>
      <span class="action-key">[4] GUARD</span>
      <span class="action-label">Overwatch</span>
      <span class="action-meta">${pinned ? 'PINNED' : 'Ends Turn'}</span>
    </button>
    <button class="action-btn ${inputMode === `skill:${s1.id}` ? 'is-active' : ''}" data-act="skill0" title="${s1.desc}" ${!unit.canUseSkill(s1.id) ? 'disabled' : ''}>
      <span class="action-key">[5] SKILL 1</span>
      <span class="action-label">${s1.name}</span>
      <span class="action-meta ${cd1 > 0 ? 'cd' : ''}">${cd1 > 0 ? `CD ${cd1}` : (freeLabel ?? `${s1.apCost} AP`)}</span>
    </button>
    <button class="action-btn ${inputMode === `skill:${s2.id}` ? 'is-active' : ''}" data-act="skill1" title="${s2.desc}" ${!unit.canUseSkill(s2.id) ? 'disabled' : ''}>
      <span class="action-key">[6] SKILL 2</span>
      <span class="action-label">${s2.name}</span>
      <span class="action-meta ${cd2 > 0 ? 'cd' : ''}">${cd2 > 0 ? `CD ${cd2}` : (freeLabel ?? `${s2.apCost} AP`)}</span>
    </button>
    <button class="action-btn" data-act="wait" style="min-width:68px">
      <span class="action-key">[SPC]</span>
      <span class="action-label">Wait</span>
      <span class="action-meta">+15 AT</span>
    </button>
  `;

  actionBarEl.querySelectorAll('.action-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'move') selectActionMode('move');
      else if (act === 'projectile') selectActionMode('projectile');
      else if (act === 'melee') selectActionMode('melee');
      else if (act === 'overwatch') triggerOverwatch();
      else if (act === 'skill0') triggerSkillIndex(0);
      else if (act === 'skill1') triggerSkillIndex(1);
      else if (act === 'wait') triggerWait();
    });
  });
}

function renderUnitCard(unit) {
  if (!unit) {
    unitCardEl.innerHTML = `<div class="ap-label">Advancing timeline…</div>`;
    return;
  }
  const isEnemy = unit.data.faction === Faction.MAGITECH_AI;
  const pips = [0, 1]
    .map((i) => `<span class="ap-pip ${i < unit.ap ? 'filled' : ''}"></span>`)
    .join('');

  const statusTags = unit.statuses
    .map((s) => `<span class="plate-tag debuff">${s.type.replace('_', ' ')} (${s.turnsLeft})</span>`)
    .join('');

  unitCardEl.innerHTML = `
    <div class="unit-card-head">
      <span class="unit-card-name">${unit.data.name}</span>
      <span class="unit-card-faction ${isEnemy ? 'enemy' : ''}">${isEnemy ? 'Magitech-AI' : 'Radiant'}</span>
    </div>
    <div class="ap-row">
      <span class="ap-label">ACTION POINTS</span>
      <div class="ap-pips">${pips}</div>
    </div>
    <div class="unit-stats-grid">
      <div class="unit-stat">HP <strong>${unit.hp}/${unit.maxHp}</strong></div>
      <div class="unit-stat">ARM <strong>${unit.getEffectiveArmor()}</strong></div>
      <div class="unit-stat">SHD <strong>${unit.shield}</strong></div>
      <div class="unit-stat">AIM <strong>${unit.getEffectiveAim()}%</strong></div>
      <div class="unit-stat">MOV <strong>${unit.getEffectiveMoveRange()}</strong></div>
      <div class="unit-stat">SPD <strong>${unit.spd}</strong></div>
    </div>
    ${statusTags ? `<div class="unit-statuses">${statusTags}</div>` : ''}
  `;
}

function renderCombatLog(logs) {
  combatLogEl.innerHTML = logs
    .slice(0, 4)
    .map((l) => `<div class="log-line ${l.tone}">${l.text}</div>`)
    .join('');
}

// --- World-to-Screen Unit Plates ---
const tmpVec = new THREE.Vector3();
function updateUnitPlates() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  let html = '';

  for (const u of combatManager.units) {
    if (u.isDead()) continue;
    if (u.data.faction === Faction.MAGITECH_AI && !grid.isCellVisible(u.gridPos.x, u.gridPos.y)) continue;
    tmpVec.copy(u.mesh.position);
    tmpVec.y += 1.45;
    tmpVec.project(camera);

    const sx = (tmpVec.x * 0.5 + 0.5) * width;
    const sy = (-tmpVec.y * 0.5 + 0.5) * height;
    const pct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
    const factionCls = u.data.faction === Faction.RADIANT ? 'radiant' : 'enemy';

    const tags = [];
    if (u.isOverwatching) tags.push('<span class="plate-tag overwatch">OW</span>');
    for (const st of u.statuses) {
      tags.push(`<span class="plate-tag debuff">${st.type.slice(0, 4)}</span>`);
    }

    html += `
      <div class="unit-plate" style="left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px;">
        <span class="plate-name">${u.data.name}</span>
        <div class="plate-bars">
          <div class="plate-hp-track"><div class="plate-hp-fill ${factionCls}" style="width:${pct}%"></div></div>
          ${u.shield > 0 ? `<span class="plate-shield-badge">+${u.shield}</span>` : ''}
        </div>
        ${tags.length ? `<div class="plate-tags">${tags.join('')}</div>` : ''}
      </div>
    `;
  }

  unitPlatesEl.innerHTML = html;
}

// --- 4-Tab Academy Hub Overlay ---
let activeAcademyTab = 'squad';

function renderAcademyTab(tab) {
  activeAcademyTab = tab;
  academyModalEl.querySelectorAll('.academy-tab').forEach((t) => {
    t.classList.toggle('is-active', t.dataset.tab === tab);
  });

  if (tab === 'squad') {
    const radiants = Object.values(UNIT_BLUEPRINTS).filter((b) => b.faction === Faction.RADIANT);
    academyContentEl.innerHTML = `<div class="academy-grid">${radiants
      .map(
        (u) => `
      <div class="academy-card">
        <h3>${u.name}</h3>
        <div>HP ${u.maxHp} · Armor ${u.armor} · SPD ${u.spd} · Move ${u.moveRange}</div>
        <div>Aim ${u.aim}% · DMG ${u.baseDamage} · Range ${u.attackRange}</div>
        <div style="margin-top:6px;color:var(--ink-secondary)">
          <strong>Skills:</strong> ${u.skills.map((id) => SKILLS[id].name).join(', ')}
        </div>
      </div>`
      )
      .join('')}</div>`;
  } else if (tab === 'armory') {
    academyContentEl.innerHTML = `
      <div class="academy-grid">
        <div class="academy-card"><h3>Standard Radiant Kit</h3><div>V1 Blueprint Roster locked for balanced tactical testing.</div></div>
        <div class="academy-card"><h3>Cover & Flanking Rules</h3><div>Half Cover +20% Def · Full Cover +40% Def · Flanked 0% Def & +25% Crit.</div></div>
      </div>`;
  } else if (tab === 'research') {
    academyContentEl.innerHTML = `
      <div class="academy-grid">
        <div class="academy-card"><h3>Magitech-AI: Striker-Shell</h3><div>SPD 120 · Phase Lunge (ignores Overwatch) & Rending Slash (-2 Armor, Bleed).</div></div>
        <div class="academy-card"><h3>Magitech-AI: Aether-Fusilier</h3><div>SPD 100 · Suppressive Beam (reaction shot on move) & Arcane Mark (+15% Hit).</div></div>
        <div class="academy-card"><h3>Magitech-AI: Archon-Vessel</h3><div>SPD 85 · Telegraphed Rift (3×3 blast at AT +40, destroys cover) & Siphon Ward (+3 Shield).</div></div>
      </div>`;
  } else {
    academyContentEl.innerHTML = `
      <div class="academy-card">
        <h3>Flat 24×24 BSP Tactical Arena</h3>
        <p>Generates connected rooms with 2-tile flanking corridors and a 30% Full / 40% Half / 30% Open cover mix.</p>
        <button id="btn-academy-deploy" class="action-btn is-primary" type="button">Generate New Battle</button>
      </div>`;
    document.getElementById('btn-academy-deploy')?.addEventListener('click', () => {
      academyModalEl.hidden = true;
      combatManager.startBattle();
    });
  }
}

btnAcademy.addEventListener('click', () => {
  renderAcademyTab(activeAcademyTab);
  academyModalEl.hidden = false;
});
btnCloseAcademy.addEventListener('click', () => {
  academyModalEl.hidden = true;
});
academyModalEl.querySelectorAll('.academy-tab').forEach((btn) => {
  btn.addEventListener('click', () => renderAcademyTab(btn.dataset.tab));
});

const selectRoomType = document.getElementById('select-room-type');
const missionModalEl = document.getElementById('hud-mission-modal');
const btnMissionSetup = document.getElementById('btn-mission-setup');
const btnCloseMission = document.getElementById('btn-close-mission');
const btnDeployMission = document.getElementById('btn-deploy-mission');
const modFortifiedEl = document.getElementById('mod-fortified');
const modAcceleratedEl = document.getElementById('mod-accelerated');

let selectedRoom = selectRoomType.value;
let selectedSquad = 'standard';

function getMissionOptions() {
  return {
    enemySquad: selectedSquad,
    fortifiedEnemies: modFortifiedEl.checked,
    acceleratedAT: modAcceleratedEl.checked
  };
}

btnMissionSetup.addEventListener('click', () => {
  selectedRoom = selectRoomType.value;
  missionModalEl.querySelectorAll('#mission-room-grid .mission-card').forEach((c) => {
    c.classList.toggle('is-selected', c.dataset.room === selectedRoom);
  });
  missionModalEl.hidden = false;
});

btnCloseMission.addEventListener('click', () => {
  missionModalEl.hidden = true;
});

missionModalEl.querySelectorAll('#mission-room-grid .mission-card').forEach((card) => {
  card.addEventListener('click', () => {
    selectedRoom = card.dataset.room;
    missionModalEl.querySelectorAll('#mission-room-grid .mission-card').forEach((c) => c.classList.remove('is-selected'));
    card.classList.add('is-selected');
  });
});

missionModalEl.querySelectorAll('#mission-squad-grid .mission-card').forEach((card) => {
  card.addEventListener('click', () => {
    selectedSquad = card.dataset.squad;
    missionModalEl.querySelectorAll('#mission-squad-grid .mission-card').forEach((c) => c.classList.remove('is-selected'));
    card.classList.add('is-selected');
  });
});

btnDeployMission.addEventListener('click', () => {
  missionModalEl.hidden = true;
  selectRoomType.value = selectedRoom;
  clearGroup(overlayGroup);
  clearGroup(hoverGroup);
  combatManager.startBattle(selectedRoom, getMissionOptions());
});

selectRoomType.addEventListener('change', () => {
  selectedRoom = selectRoomType.value;
  clearGroup(overlayGroup);
  clearGroup(hoverGroup);
  combatManager.startBattle(selectedRoom, getMissionOptions());
});

btnNewMap.addEventListener('click', () => {
  clearGroup(overlayGroup);
  clearGroup(hoverGroup);
  combatManager.startBattle(selectRoomType.value, getMissionOptions());
});

btnRedeploy.addEventListener('click', () => {
  battleEndEl.hidden = true;
  clearGroup(overlayGroup);
  clearGroup(hoverGroup);
  const nextWave = Number(btnRedeploy.dataset.nextWave || 1);
  combatManager.startBattle(selectRoomType.value, getMissionOptions(), nextWave);
});

// --- Resize & Render Loop ---
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(w, h, false);
});

const timer = new THREE.Timer();
timer.connect(document);

function animate(timestamp) {
  timer.update(timestamp);
  const delta = Math.min(timer.getDelta(), 0.1);
  const elapsed = timer.getElapsed();

  const panSpeed = 18 * delta;
  const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
  const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
  if (keysPressed.has('w') || keysPressed.has('arrowup')) desiredTarget.addScaledVector(forward, panSpeed);
  if (keysPressed.has('s') || keysPressed.has('arrowdown')) desiredTarget.addScaledVector(forward, -panSpeed);
  if (keysPressed.has('a') || keysPressed.has('arrowleft')) desiredTarget.addScaledVector(right, -panSpeed);
  if (keysPressed.has('d') || keysPressed.has('arrowright')) desiredTarget.addScaledVector(right, panSpeed);

  desiredTarget.x = THREE.MathUtils.clamp(desiredTarget.x, 4, 44);
  desiredTarget.z = THREE.MathUtils.clamp(desiredTarget.z, 4, 44);

  const smooth = Math.min(1, delta * 10);
  currentRadius = THREE.MathUtils.lerp(currentRadius, desiredRadius, smooth);
  cameraYaw = THREE.MathUtils.lerp(cameraYaw, desiredYaw, smooth);
  cameraPitch = THREE.MathUtils.lerp(cameraPitch, desiredPitch, smooth);
  cameraTarget.lerp(desiredTarget, Math.min(1, delta * 8));
  syncCameraTransform();

  grid.updateVfx(elapsed);
  vfx.update(delta);
  updateUnitPlates();
  renderer.render(scene, camera);
}

// Start V1 Battle!
combatManager.startBattle();
renderer.setAnimationLoop(animate);
