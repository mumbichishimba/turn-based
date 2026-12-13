import * as THREE from 'three';
import { FORMATIONS, updateSmoothHeading, updateFormationFollowers } from '../battle/formationHelper.js';
import { GameMode, resolveContinuousUnitCollision } from '../battle/contracts.js';

const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _step = new THREE.Vector3();
const _wpDelta = new THREE.Vector3();

export class FreeRoamController {
  constructor(grid, units, sceneCtrl, vfxManager, onTriggerCombat) {
    this.grid = grid;
    this.units = units;
    this.sceneCtrl = sceneCtrl;
    this.vfx = vfxManager;
    this.onTriggerCombat = onTriggerCombat;

    this.active = false;
    this.mode = GameMode.FREE_EXPLORE;
    this.singleScoutEnabled = false;
    this.roamStance = 'WALK';
    this.overwatchAmbush = null;
    this.leaderIndex = 0;
    this.moveSpeed = 5.5;
    this.isSprinting = false;
    this.strikeTarget = null;
    this._pulseTime = 0;
    this._dustTimer = 0;
    this.clickWaypoints = [];
    this.breadcrumbs = [];
    this.leaderFacing = new THREE.Vector3(0, 0, -1);
    this.smoothForward = new THREE.Vector3(0, 0, -1);
    this.formation = FORMATIONS.PLAYER_DIAMOND;
    this.ambushSetup = null;

    this.visualGroup = new THREE.Group();
    this.visualGroup.visible = false;
    this.sceneCtrl.scene.add(this.visualGroup);
    this._initVisuals();
  }

  _initVisuals() {
    const destGeo = new THREE.RingGeometry(0.42, 0.62, 24);
    destGeo.rotateX(-Math.PI / 2);
    const destMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false
    });
    this.destMarker = new THREE.Mesh(destGeo, destMat);
    this.destMarker.visible = false;

    const rangeGeo = new THREE.RingGeometry(0.97, 1.0, 48);
    rangeGeo.rotateX(-Math.PI / 2);
    const rangeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false
    });
    this.strikeRangeRing = new THREE.Mesh(rangeGeo, rangeMat);

    const reticleGeo = new THREE.RingGeometry(0.68, 0.9, 24);
    reticleGeo.rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false
    });
    this.targetReticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.targetReticle.visible = false;

    const pathGeo = new THREE.BufferGeometry();
    const pathMat = new THREE.LineDashedMaterial({
      color: 0x38bdf8, dashSize: 0.45, gapSize: 0.25, transparent: true, opacity: 0.85
    });
    this.activePathLine = new THREE.Line(pathGeo, pathMat);
    this.activePathLine.visible = false;
    this.activePathLine.renderOrder = 3;

    this.visualGroup.add(this.destMarker, this.strikeRangeRing, this.targetReticle, this.activePathLine);
  }

  _syncLeaderHighlight() {
    for (let i = 0; i < this.units.length; i++) {
      this.units[i].setActiveHighlight(this.active && i === this.leaderIndex && !this.units[i].isDead());
    }
  }

  get leader() {
    if (!this.units[this.leaderIndex] || this.units[this.leaderIndex].isDead()) {
      const idx = this.units.findIndex((u) => !u.isDead());
      if (idx >= 0) this.leaderIndex = idx;
    }
    return this.units[this.leaderIndex];
  }

  get activeScout() {
    return this.leader;
  }

  setUnits(units) {
    this.units = units;
    this.leaderIndex = 0;
  }

  configureSingleScoutMode(enabled = true) {
    this.singleScoutEnabled = Boolean(enabled);
    const scout = this.leader;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (!u) continue;
      if (this.singleScoutEnabled) {
        const isActive = u === scout && !u.isDead();
        u.isHiddenInReserve = !isActive;
        if (u.mesh) u.mesh.visible = isActive;
      } else {
        u.isHiddenInReserve = false;
        if (u.mesh) u.mesh.visible = !u.isDead();
      }
    }
    this._syncLeaderHighlight();
  }

  setStance(stance = 'WALK') {
    const s = ['CROUCH', 'WALK', 'SPRINT'].includes(stance) ? stance : 'WALK';
    this.roamStance = s;
    this.isSprinting = s === 'SPRINT';
    for (const u of this.units) {
      if (u) u.roamStance = s;
    }
    return s;
  }

  swapActiveScout(slotIndex, maxSuspicionPct = 0) {
    if (!this.active || this.mode !== GameMode.FREE_EXPLORE) return false;
    if (Number(maxSuspicionPct) >= 100) return false;
    if (slotIndex < 0 || slotIndex >= this.units.length) return false;
    const nextScout = this.units[slotIndex];
    if (!nextScout || nextScout.isDead()) return false;
    const curScout = this.leader;
    if (nextScout === curScout) return true;

    if (curScout?.mesh?.position && nextScout.mesh?.position) {
      nextScout.mesh.position.copy(curScout.mesh.position);
      nextScout.gridPos = { ...(curScout.gridPos || { x: 0, y: 0 }) };
      nextScout.surfaceId = curScout.surfaceId || 'surface_0';
      nextScout.setFacingAngle?.(curScout.facingAngleDeg ?? 0, false);
      nextScout.roamStance = this.roamStance;
    }
    this.leaderIndex = slotIndex;
    this.configureSingleScoutMode(this.singleScoutEnabled);
    if (nextScout.mesh?.position && this.vfx) {
      this.vfx.spawnShockwave(nextScout.mesh.position.clone(), 0x38bdf8, 1.4, 0.3);
    }
    return true;
  }

  materializeSquadAroundScout(grid = this.grid) {
    const scout = this.leader;
    if (!scout || !scout.mesh?.position) return [];
    if (grid?.isNavWorld3D) {
      this.singleScoutEnabled = false;
      const aliveUnits = this.units.filter((u) => u && !u.isDead());
      const lp = scout.mesh.position;
      const leaderFoot = { x: lp.x, y: Math.max(0, lp.y - 0.9), z: lp.z };
      scout.isHiddenInReserve = false;
      scout.surfaceId = 'nav3d';
      scout.mesh.visible = true;
      const placed = [{ unit: scout, pos: { ...leaderFoot } }];

      for (const u of aliveUnits) {
        u.isHiddenInReserve = false;
        u.surfaceId = 'nav3d';
        if (u.mesh) u.mesh.visible = true;
        if (u === scout) continue;

        let chosen = null;
        const radii = [2.0, 2.8, 3.6, 4.4];
        outer: for (const r of radii) {
          for (let k = 0; k < 12; k++) {
            const ang = (k / 12) * Math.PI * 2 + 0.35;
            const tx = leaderFoot.x + Math.cos(ang) * r;
            const tz = leaderFoot.z + Math.sin(ang) * r;
            const samp = grid.sampleWalkableSurface(tx, tz, leaderFoot.y, 1.5);
            if (!samp || grid.isBlockedByObstacle(tx, samp.y, tz, u.bodyRadius ?? 0.45)) continue;
            const cand = { x: tx, y: samp.y, z: tz };
            if (!grid.isStraightPathWalkable(leaderFoot, cand, 0.32)) continue;
            const tooClose = placed.some((p) => Math.hypot(p.pos.x - cand.x, p.pos.z - cand.z) < 1.25);
            if (!tooClose) {
              chosen = cand;
              break outer;
            }
          }
        }
        if (!chosen) {
          chosen = grid.resolveContinuousUnitCollision(
            { x: leaderFoot.x + 1.4, y: leaderFoot.y, z: leaderFoot.z },
            u.bodyRadius ?? 0.45,
            placed.map((p) => ({ mesh: { position: { x: p.pos.x, y: p.pos.y + 0.9, z: p.pos.z } }, bodyRadius: 0.45 }))
          );
        }
        if (u.mesh) u.mesh.position.set(chosen.x, chosen.y + 0.9, chosen.z);
        const gp = grid.worldToGrid(chosen);
        u.gridPos = { x: gp.x, y: gp.y };
        u.setFacingAngle?.(scout.facingAngleDeg ?? 0, false);
        placed.push({ unit: u, pos: chosen });
      }
      return aliveUnits;
    }
    const sPos = scout.mesh.position;
    const sSurf = scout.surfaceId || 'surface_0';
    const ts = grid?.tileSize || 2;
    const offsets = [
      { dx: -1.8, dz: -1.3 },
      { dx: 1.8, dz: -1.3 },
      { dx: 0.0, dz: -2.2 },
      { dx: -1.8, dz: 1.3 },
      { dx: 1.8, dz: 1.3 }
    ];
    const placed = [scout];
    let slot = 0;

    for (const u of this.units) {
      if (!u || u === scout || u.isDead()) continue;
      u.isHiddenInReserve = false;
      if (u.mesh) u.mesh.visible = true;

      let chosenPos = null;
      for (let attempt = 0; attempt < offsets.length; attempt++) {
        const off = offsets[(slot + attempt) % offsets.length];
        const cand = { x: sPos.x + off.dx, y: sPos.y, z: sPos.z + off.dz };
        const gx = Math.floor(cand.x / ts);
        const gy = Math.floor(cand.z / ts);
        const cell = grid?.getCell?.(gx, gy, sSurf);
        if (cell && !cell.isVoid && (cell.cover ?? 0) === 0) {
          chosenPos = resolveContinuousUnitCollision(cand, u.bodyRadius ?? 0.45, placed, grid, sSurf);
          break;
        }
      }
      if (!chosenPos) {
        chosenPos = resolveContinuousUnitCollision(
          { x: sPos.x + (slot + 1) * 0.9, y: sPos.y, z: sPos.z },
          u.bodyRadius ?? 0.45,
          placed,
          grid,
          sSurf
        );
      }

      u.mesh.position.set(chosenPos.x, sPos.y, chosenPos.z);
      u.surfaceId = sSurf;
      u.gridPos = grid?.worldToGrid?.(chosenPos) || { x: Math.floor(chosenPos.x / ts), y: Math.floor(chosenPos.z / ts) };
      u.setFacingAngle?.(scout.facingAngleDeg ?? 0, false);
      placed.push(u);
      slot += 1;
    }
    return placed;
  }

  enterFreeRoam(options = {}) {
    this.active = true;
    this.overwatchAmbush = null;
    this.mode = options.isTownHub ? GameMode.TOWN_HUB : GameMode.FREE_EXPLORE;
    this.setStance('WALK');
    this.strikeTarget = null;
    this.clickWaypoints = [];
    this.destMarker.visible = false;
    this.targetReticle.visible = false;
    this.visualGroup.visible = true;
    if (this.leader) {
      this.breadcrumbs = [{ pos: this.leader.mesh.position.clone(), surfaceId: this.leader.surfaceId || 'surface_0' }];
    }
    this.configureSingleScoutMode(options.singleScout ?? !options.isTownHub);
  }

  exitFreeRoam() {
    this.active = false;
    if (this.mode !== GameMode.TOWN_HUB) {
      this.mode = GameMode.TACTICAL_COMBAT;
    }
    this.ambushSetup = null;
    this.overwatchAmbush = null;
    this.isSprinting = false;
    this.strikeTarget = null;
    this.clickWaypoints = [];
    this.destMarker.visible = false;
    this.targetReticle.visible = false;
    this.visualGroup.visible = false;
    this._syncLeaderHighlight();
  }

  beginOverwatchAmbush(encounterPayload) {
    if (!encounterPayload) return false;
    this.mode = GameMode.OVERWATCH_AMBUSH;
    this.active = false;
    this.clickWaypoints = [];
    this.destMarker.visible = false;
    this.targetReticle.visible = false;
    this.materializeSquadAroundScout();

    const firstEnemy = encounterPayload.pod?.units?.find((e) => !e.isDead()) || null;
    for (const u of this.units) {
      if (!u || u.isDead()) continue;
      let aim = u.facingAngleDeg ?? 0;
      if (firstEnemy?.mesh?.position && u.mesh?.position) {
        aim = ((Math.atan2(firstEnemy.mesh.position.z - u.mesh.position.z, firstEnemy.mesh.position.x - u.mesh.position.x) * 180) / Math.PI + 360) % 360;
      }
      u.setFacingAngle?.(aim, false);
      u.overwatchCone = {
        origin: { x: u.mesh.position.x, y: u.mesh.position.y, z: u.mesh.position.z },
        aimAngleDeg: aim,
        halfAngleDeg: 38,
        rangeMeters: 11.0
      };
      u.isOverwatching = true;
    }

    this.overwatchAmbush = {
      ...encounterPayload,
      aimIndex: 0
    };
    return this.overwatchAmbush;
  }

  setAmbushUnitOverwatch(unitOrIndex, aimAngleDeg) {
    const unit = typeof unitOrIndex === 'number' ? this.units[unitOrIndex] : unitOrIndex;
    if (!unit || unit.isDead()) return false;
    const norm = ((aimAngleDeg % 360) + 360) % 360;
    unit.setFacingAngle?.(norm, false);
    unit.isOverwatching = true;
    unit.overwatchCone = {
      origin: unit.mesh?.position
        ? { x: unit.mesh.position.x, y: unit.mesh.position.y, z: unit.mesh.position.z }
        : { x: 0, y: 0, z: 0 },
      aimAngleDeg: norm,
      halfAngleDeg: 38,
      rangeMeters: 11.0
    };
    return true;
  }

  commitOverwatchAmbush() {
    if (!this.overwatchAmbush) return null;
    const payload = { ...this.overwatchAmbush, opening: this.overwatchAmbush.opening || 'PREEMPTIVE' };
    this.mode = GameMode.TACTICAL_COMBAT;
    this.overwatchAmbush = null;
    this.exitFreeRoam();
    this.onTriggerCombat?.(payload);
    return payload;
  }

  beginAmbushSetup() {
    if (!this.active || this.ambushSetup) return false;
    const firstAvailable = this.units.findIndex((unit) => !unit.isDead());
    if (firstAvailable < 0) return false;
    this.ambushSetup = {
      round: 1,
      selectedIndex: firstAvailable,
      actedIds: new Set(),
      busy: false
    };
    this.clickWaypoints = [];
    this.destMarker.visible = false;
    this.targetReticle.visible = false;
    this._syncAmbushSelection();
    return true;
  }

  cancelAmbushSetup() {
    if (!this.ambushSetup) return false;
    this.ambushSetup = null;
    this._syncLeaderHighlight();
    return true;
  }

  selectAmbushUnit(index) {
    if (!this.ambushSetup || this.ambushSetup.busy) return false;
    const unit = this.units[index];
    if (!unit || unit.isDead() || this.ambushSetup.actedIds.has(unit.id)) return false;
    this.ambushSetup.selectedIndex = index;
    this._syncAmbushSelection();
    return true;
  }

  get ambushUnit() {
    return this.ambushSetup ? this.units[this.ambushSetup.selectedIndex] || null : null;
  }

  getAmbushMoveOptions(blockingUnits = []) {
    const unit = this.ambushUnit;
    if (!unit || unit.isDead() || this.ambushSetup.actedIds.has(unit.id)) return [];
    const origin = this.grid.worldToGrid(unit.mesh.position);
    const start = { ...origin, surfaceId: unit.surfaceId || 'surface_0' };
    const blocked = new Set(
      [...this.units, ...blockingUnits]
        .filter((other) => other !== unit && !other.isDead())
        .map((other) => {
          const pos = this.grid.worldToGrid(other.mesh.position);
          return `${other.surfaceId || 'surface_0'}:${pos.x},${pos.y}`;
        })
    );
    return this.grid.getReachableCells(start, unit.getEffectiveMoveRange())
      .filter((cell) => {
        const surfaceId = cell.surfaceId || start.surfaceId;
        if (
          this.grid.isCellExplored &&
          !this.grid.isCellExplored(cell.x, cell.y, surfaceId)
        ) return false;
        if (blocked.has(`${surfaceId}:${cell.x},${cell.y}`)) return false;
        const path = this.grid.getMovePath(start, cell, unit.getEffectiveMoveRange());
        return path.length > 1 && path.slice(1).every((step) =>
          !blocked.has(`${step.surfaceId || start.surfaceId}:${step.x},${step.y}`)
        );
      });
  }

  async moveAmbushUnit(targetCell, blockingUnits = []) {
    const unit = this.ambushUnit;
    if (
      !this.ambushSetup ||
      this.ambushSetup.busy ||
      !unit ||
      unit.isDead() ||
      this.ambushSetup.actedIds.has(unit.id)
    ) return false;

    const options = this.getAmbushMoveOptions(blockingUnits);
    if (!options.some((cell) => cell.x === targetCell.x && cell.y === targetCell.y &&
      (cell.surfaceId || 'surface_0') === (targetCell.surfaceId || unit.surfaceId || 'surface_0'))) return false;

    const origin = this.grid.worldToGrid(unit.mesh.position);
    const path = this.grid.getMovePath(
      { ...origin, surfaceId: unit.surfaceId || 'surface_0' },
      targetCell,
      unit.getEffectiveMoveRange()
    );
    if (path.length <= 1) return false;

    this.ambushSetup.busy = true;
    const dx = targetCell.x - origin.x;
    const dy = targetCell.y - origin.y;
    if (unit === this.leader && (dx !== 0 || dy !== 0)) this.leaderFacing.set(dx, 0, dy).normalize();
    if (dx !== 0 || dy !== 0) {
      if (typeof unit.faceWorldDirection === 'function') unit.faceWorldDirection(dx, dy);
      else if (unit.mesh?.rotation) unit.mesh.rotation.y = Math.atan2(dx, dy);
    }
    try {
      for (let i = 1; i < path.length; i++) {
        await unit.tweenToCell(path[i], 110);
        unit.gridPos = { x: path[i].x, y: path[i].y };
        unit.surfaceId = path[i].surfaceId || unit.surfaceId;
      }
      this.ambushSetup.actedIds.add(unit.id);
      this.ambushSetup.lastMovedUnitId = unit.id;
      this._selectNextAmbushUnit();
      this._syncAmbushSelection();
      return true;
    } finally {
      if (this.ambushSetup) this.ambushSetup.busy = false;
    }
  }

  holdAmbushUnit() {
    const unit = this.ambushUnit;
    if (
      !this.ambushSetup ||
      this.ambushSetup.busy ||
      !unit ||
      unit.isDead() ||
      this.ambushSetup.actedIds.has(unit.id)
    ) return null;
    this.ambushSetup.actedIds.add(unit.id);
    this.ambushSetup.lastMovedUnitId = unit.id;
    this._selectNextAmbushUnit();
    this._syncAmbushSelection();
    return unit;
  }

  attemptAmbushStrike(pods, preferredEnemy = null) {
    const attacker = this.ambushUnit;
    if (
      !this.ambushSetup ||
      this.ambushSetup.busy ||
      !attacker ||
      attacker.isDead() ||
      this.ambushSetup.actedIds.has(attacker.id)
    ) return false;
    return this.attemptFieldStrike(pods, preferredEnemy, attacker);
  }

  _selectNextAmbushUnit() {
    const count = this.units.length;
    for (let offset = 1; offset <= count; offset++) {
      const index = (this.ambushSetup.selectedIndex + offset) % count;
      const unit = this.units[index];
      if (!unit.isDead() && !this.ambushSetup.actedIds.has(unit.id)) {
        this.ambushSetup.selectedIndex = index;
        return;
      }
    }
  }

  isAmbushRoundComplete() {
    return Boolean(this.ambushSetup) &&
      this.units.filter((unit) => !unit.isDead()).every((unit) => this.ambushSetup.actedIds.has(unit.id));
  }

  beginNextAmbushRound() {
    if (!this.isAmbushRoundComplete() || this.ambushSetup.busy) return false;
    this.ambushSetup.round += 1;
    this.ambushSetup.actedIds.clear();
    this.ambushSetup.selectedIndex = this.units.findIndex((unit) => !unit.isDead());
    this._syncAmbushSelection();
    return true;
  }

  _syncAmbushSelection() {
    if (!this.ambushSetup) return;
    this.units.forEach((unit, index) => {
      unit.setActiveHighlight(index === this.ambushSetup.selectedIndex && !unit.isDead());
    });
  }

  setLeader(index) {
    if (index < 0 || index >= this.units.length || this.units[index].isDead()) return;
    this.leaderIndex = index;
    this.clickWaypoints = [];
    this.destMarker.visible = false;
    if (this.leader) {
      this.breadcrumbs = [{ pos: this.leader.mesh.position.clone(), surfaceId: this.leader.surfaceId || 'surface_0' }];
    }
    this._syncLeaderHighlight();
  }

  setClickDestination(targetCell, worldPoint = null) {
    if (!this.active || !this.leader) return;
    if (this.grid?.isNavWorld3D) {
      const lp = this.leader.mesh.position;
      const leaderFoot = { x: lp.x, y: Math.max(0, lp.y - 0.9), z: lp.z };
      const destW = worldPoint
        ? { x: worldPoint.x, y: worldPoint.y ?? leaderFoot.y, z: worldPoint.z }
        : (targetCell?.worldPos || this.grid.gridToWorld(targetCell.x, targetCell.y));
      const nav = this.grid.findNavPath(leaderFoot, destW, { unitRadius: 0.45 });
      if (nav.reachable && nav.points.length >= 2) {
        this.clickWaypoints = nav.points.slice(1).map((p) => ({
          pos: new THREE.Vector3(p.x, p.y + 0.9, p.z),
          groundY: p.y,
          surfaceId: 'nav3d'
        }));
        const last = nav.points[nav.points.length - 1];
        this.destMarker.position.set(last.x, last.y + 0.08, last.z);
        this.destMarker.visible = true;
      } else {
        const samp = this.grid.sampleWalkableSurface(destW.x, destW.z, destW.y ?? leaderFoot.y, 2.0);
        if (samp && !this.grid.isBlockedByObstacle(destW.x, samp.y, destW.z, 0.4) && this.grid.isStraightPathWalkable(leaderFoot, { x: destW.x, y: samp.y, z: destW.z }, 0.35)) {
          this.clickWaypoints = [{
            pos: new THREE.Vector3(destW.x, samp.y + 0.9, destW.z),
            groundY: samp.y,
            surfaceId: 'nav3d'
          }];
          this.destMarker.position.set(destW.x, samp.y + 0.08, destW.z);
          this.destMarker.visible = true;
        }
      }
      return;
    }
    const startCell = {
      ...this.grid.worldToGrid(this.leader.mesh.position),
      surfaceId: this.leader.surfaceId || 'surface_0'
    };
    const path = this.grid.getMovePath(startCell, targetCell);
    if (path.length > 1) {
      this.clickWaypoints = path.slice(1).map((c) => ({
        pos: this.grid.gridToWorld(c.x, c.y, 0.9, c.surfaceId),
        surfaceId: c.surfaceId
      }));
      const last = this.clickWaypoints[this.clickWaypoints.length - 1];
      if (worldPoint && !this.grid.isSolid(targetCell.x, targetCell.y, last.surfaceId)) {
        last.pos.x = worldPoint.x;
        last.pos.z = worldPoint.z;
      }
      const elevY = this.grid.getElevationY(targetCell.x, targetCell.y, last.surfaceId);
      this.destMarker.position.set(last.pos.x, elevY + 0.06, last.pos.z);
      this.destMarker.visible = true;
    } else if (
      worldPoint &&
      !this.grid.isSolid(targetCell.x, targetCell.y, startCell.surfaceId) &&
      Math.hypot(worldPoint.x - this.leader.mesh.position.x, worldPoint.z - this.leader.mesh.position.z) >= 0.25
    ) {
      const surf = targetCell.surfaceId || startCell.surfaceId;
      const elevY = this.grid.getElevationY(targetCell.x, targetCell.y, surf);
      this.clickWaypoints = [{
        pos: new THREE.Vector3(worldPoint.x, elevY + 0.9, worldPoint.z),
        surfaceId: surf
      }];
      this.destMarker.position.set(worldPoint.x, elevY + 0.06, worldPoint.z);
      this.destMarker.visible = true;
    }
  }

  update(dt, keysPressed, pods = []) {
    if (this.ambushSetup) return;
    if (!this.active || !this.leader) return;
    this._pulseTime += dt;

    const shiftHeld = keysPressed.has('shift');
    const moveDir = this._getCameraRelativeWASD(keysPressed);
    let moving = false;

    if (shiftHeld) {
      this.roamStance = 'SPRINT';
    } else if (this.roamStance === 'SPRINT') {
      this.roamStance = 'WALK';
    }
    const speedMult = this.roamStance === 'CROUCH' ? 0.55 : (this.roamStance === 'SPRINT' || shiftHeld ? 1.5 : 1.0);
    this.isSprinting = this.roamStance === 'SPRINT' || shiftHeld;

    if (moveDir.lengthSq() > 0.001) {
      this.clickWaypoints = [];
      this.destMarker.visible = false;
      this._moveLeaderContinuous(moveDir, dt, speedMult);
      moving = true;
    } else if (this.clickWaypoints.length > 0) {
      this._followClickWaypoints(dt, speedMult);
      moving = true;
    } else {
      this.isSprinting = false;
    }

    if (moving && this.isSprinting) {
      this._dustTimer += dt;
      if (this._dustTimer >= 0.18) {
        this._dustTimer = 0;
        this.vfx?.spawnShockwave(this.leader.mesh.position, 0x94a3b8, 0.55, 0.26);
      }
    } else {
      this._dustTimer = 0.12;
    }

    updateSmoothHeading(this.smoothForward, this.leaderFacing, dt, 4.0);
    this._updateFollowers(dt);
    this._updateVisualTelegraphs(pods);
    this.sceneCtrl.desiredTarget.x = this.leader.mesh.position.x;
    this.sceneCtrl.desiredTarget.y = this.leader.mesh.position.y - 0.9;
    this.sceneCtrl.desiredTarget.z = this.leader.mesh.position.z;
  }

  _getStrikeRangeTiles(attacker = this.leader) {
    return attacker?.data?.archetype === 'knight' ? 2.2 : 4.5;
  }

  findBestFieldStrikeTarget(pods, preferredEnemy = null, attacker = this.leader) {
    if (!this.active || !attacker || attacker.isDead()) return null;
    const maxWorldDist = this._getStrikeRangeTiles(attacker) * (this.grid?.tileSize || 2.0);
    const isNav3D = Boolean(this.grid?.isNavWorld3D);
    const attPos = attacker.mesh.position;

    let bestTarget = null;
    let bestPod = null;
    let bestDist = Infinity;

    for (const pod of pods) {
      if (pod.defeated || pod.inCombat) continue;
      for (const enemy of pod.units) {
        if (enemy.isDead()) continue;
        if (preferredEnemy && enemy !== preferredEnemy) continue;
        const dx = enemy.mesh.position.x - attPos.x;
        const dz = enemy.mesh.position.z - attPos.z;
        const dy = Math.abs(enemy.mesh.position.y - attPos.y);
        const horizDist = Math.hypot(dx, dz);
        if (horizDist > maxWorldDist) continue;
        if (isNav3D && dy > 3.5) continue;

        if (isNav3D) {
          const aFoot = { x: attPos.x, y: Math.max(0, attPos.y - 0.9), z: attPos.z };
          const eFoot = { x: enemy.mesh.position.x, y: Math.max(0, enemy.mesh.position.y - 0.9), z: enemy.mesh.position.z };
          if (!this.grid.hasLineOfSight3D(aFoot, eFoot, this.grid.combatHazardZones)) continue;
        } else {
          const attackerCell = this.grid.worldToGrid(attPos);
          const enemyCell = this.grid.worldToGrid(enemy.mesh.position);
          if (!this.grid.hasLineOfSight(attackerCell, enemyCell)) continue;
        }

        if (horizDist < bestDist) {
          bestDist = horizDist;
          bestTarget = enemy;
          bestPod = pod;
        }
      }
    }

    return bestTarget ? { enemy: bestTarget, pod: bestPod, dist: bestDist } : null;
  }

  _updateVisualTelegraphs(pods) {
    const isNav3D = Boolean(this.grid?.isNavWorld3D);
    const leaderY = isNav3D
      ? (this.leader.mesh.position.y - 0.9) + 0.06
      : this.grid.getElevationY(this.grid.worldToGrid(this.leader.mesh.position).x, this.grid.worldToGrid(this.leader.mesh.position).y) + 0.05;
    const rangeWorld = this._getStrikeRangeTiles() * (this.grid?.tileSize || 2.0);

    this.strikeRangeRing.position.set(this.leader.mesh.position.x, leaderY, this.leader.mesh.position.z);
    this.strikeRangeRing.scale.setScalar(rangeWorld);

    if (this.destMarker.visible && this.clickWaypoints.length > 0 && this.leader?.mesh?.position) {
      const pulse = 1 + Math.sin(this._pulseTime * 6) * 0.14;
      this.destMarker.scale.setScalar(pulse);
      if (this.activePathLine) {
        const linePts = [
          new THREE.Vector3(this.leader.mesh.position.x, leaderY + 0.06, this.leader.mesh.position.z)
        ];
        for (const wp of this.clickWaypoints) {
          const p = wp.pos ?? wp;
          let wy;
          if (isNav3D) {
            wy = (wp.groundY ?? Math.max(0, p.y - 0.9)) + 0.14;
          } else {
            const surf = wp.surfaceId || this.leader.surfaceId || 'surface_0';
            const c = this.grid.worldToGrid(p);
            wy = this.grid.getElevationY(c.x, c.y, surf) + 0.09;
          }
          linePts.push(new THREE.Vector3(p.x, wy, p.z));
        }
        this.activePathLine.geometry.dispose();
        this.activePathLine.geometry = new THREE.BufferGeometry().setFromPoints(linePts);
        this.activePathLine.computeLineDistances();
        this.activePathLine.visible = true;
      }
    } else if (this.activePathLine) {
      this.activePathLine.visible = false;
    }

    const match = this.findBestFieldStrikeTarget(pods);
    this.strikeTarget = match?.enemy || null;
    if (match) {
      const eY = isNav3D
        ? (match.enemy.mesh.position.y - 0.9) + 0.08
        : this.grid.getElevationY(this.grid.worldToGrid(match.enemy.mesh.position).x, this.grid.worldToGrid(match.enemy.mesh.position).y) + 0.07;
      this.targetReticle.position.set(match.enemy.mesh.position.x, eY, match.enemy.mesh.position.z);
      const pulse = 1 + Math.sin(this._pulseTime * 8) * 0.12;
      this.targetReticle.scale.setScalar(pulse);
      this.targetReticle.visible = true;
    } else {
      this.targetReticle.visible = false;
    }
  }

  attemptFieldStrike(pods, preferredEnemy = null, attacker = this.leader) {
    const match = this.findBestFieldStrikeTarget(pods, preferredEnemy, attacker);
    if (!match) return false;

    const { enemy: bestTarget, pod: bestPod } = match;
    attacker.faceTarget?.(bestTarget);
    this.vfx?.spawnBolt(attacker.mesh.position.clone(), bestTarget.mesh.position.clone(), 0x38bdf8, false, 0.25);
    this.vfx?.spawnShockwave(bestTarget.mesh.position, 0x38bdf8, 1.5, 0.28);
    bestTarget.flashHit?.();
    this.sceneCtrl.shake?.(0.28, 120);

    const isPreemptive = bestPod.state !== 'ALERT' || !bestPod.isPointInFront(attacker.mesh.position);

    this.exitFreeRoam();
    this.onTriggerCombat({
      pod: bestPod,
      opening: isPreemptive ? 'PREEMPTIVE' : 'STANDARD',
      struckEnemy: bestTarget,
      striker: attacker
    });
    return true;
  }

  _getCameraRelativeWASD(keys) {
    const x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    const z = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    if (x === 0 && z === 0) return _moveDir.set(0, 0, 0);

    this.sceneCtrl.camera.getWorldDirection(_fwd);
    _fwd.y = 0;
    _fwd.normalize();

    _right.crossVectors(_fwd, _up).normalize();
    return _moveDir.copy(_fwd).multiplyScalar(-z).addScaledVector(_right, x).normalize();
  }

  _moveLeaderContinuous(dir, dt, speedMult = 1.0) {
    this.leaderFacing.copy(dir);
    this.leader?.faceWorldDirection?.(dir.x, dir.z);
    _step.copy(dir).multiplyScalar(this.moveSpeed * speedMult * dt);
    const pos = this.leader.mesh.position;

    if (this.grid?.isNavWorld3D) {
      this.grid.moveWorldWithCollision(pos, _step.x, _step.z, this.leader, this.leader.bodyRadius ?? 0.45);
      const gp = this.grid.worldToGrid(pos);
      this.leader.gridPos = { x: gp.x, y: gp.y };
    } else {
      this.grid.moveWorldWithCollision(pos, _step.x, _step.z, this.leader);
      this._syncElevationHeight(this.leader);
    }
    this._recordBreadcrumb(pos);
  }

  _followClickWaypoints(dt, speedMult = 1.0) {
    const wp = this.clickWaypoints[0];
    const target = wp.pos ?? wp;
    const pos = this.leader.mesh.position;
    _wpDelta.set(target.x - pos.x, 0, target.z - pos.z);
    const dist = _wpDelta.length();
    const step = this.moveSpeed * speedMult * dt;

    if (wp.surfaceId) this.leader.surfaceId = wp.surfaceId;

    if (dist <= step) {
      if (dist > 0.01) {
        _wpDelta.normalize();
        this.leaderFacing.copy(_wpDelta);
        this.leader?.faceWorldDirection?.(_wpDelta.x, _wpDelta.z);
      }
      pos.x = target.x;
      pos.z = target.z;
      this.clickWaypoints.shift();
      if (this.clickWaypoints.length === 0) {
        this.destMarker.visible = false;
      }
    } else {
      _wpDelta.normalize();
      this.leaderFacing.copy(_wpDelta);
      this.leader?.faceWorldDirection?.(_wpDelta.x, _wpDelta.z);
      if (this.grid?.isNavWorld3D) {
        const moved = this.grid.moveWorldWithCollision(pos, _wpDelta.x * step, _wpDelta.z * step, this.leader, this.leader.bodyRadius ?? 0.45);
        if (!moved) {
          this.clickWaypoints = [];
          this.destMarker.visible = false;
        }
      } else {
        pos.x += _wpDelta.x * step;
        pos.z += _wpDelta.z * step;
      }
    }

    this._syncElevationHeight(this.leader, wp.groundY);
    if (this.grid?.isNavWorld3D) {
      const gp = this.grid.worldToGrid(pos);
      this.leader.gridPos = { x: gp.x, y: gp.y };
    }
    this._recordBreadcrumb(pos);
  }

  _syncElevationHeight(unit, refGroundY = null) {
    if (this.grid?.isNavWorld3D) {
      const refY = refGroundY ?? Math.max(0, unit.mesh.position.y - 0.9);
      const samp = this.grid.sampleWalkableSurface(unit.mesh.position.x, unit.mesh.position.z, refY, 1.8);
      if (!samp) return;
      const targetY = samp.y + 0.9;
      unit.mesh.position.y += (targetY - unit.mesh.position.y) * 0.35;
      return;
    }
    const c = this.grid.worldToGrid(unit.mesh.position);
    const surfId = unit.surfaceId || 'surface_0';
    const cell = this.grid.getCell(c.x, c.y, surfId);
    if (!cell) return;
    const targetY = this.grid.getElevationY(c.x, c.y, surfId) + 0.9;
    unit.mesh.position.y += (targetY - unit.mesh.position.y) * 0.25;
  }

  _recordBreadcrumb(pos) {
    const last = this.breadcrumbs[0];
    if (!last || last.pos.distanceTo(pos) >= 0.4) {
      this.breadcrumbs.unshift({ pos: pos.clone(), surfaceId: this.leader.surfaceId || 'surface_0' });
      if (this.breadcrumbs.length > 40) this.breadcrumbs.pop();
    }
  }

  _updateFollowers(dt) {
    if (this.singleScoutEnabled) return;
    const followers = [];
    let slot = 1;
    const speedMult = this.isSprinting ? 1.5 : 1.0;
    for (let i = 0; i < this.units.length; i++) {
      if (i === this.leaderIndex || this.units[i].isDead()) continue;
      const crumbIdx = Math.min(this.breadcrumbs.length - 1, slot * 4);
      followers.push({
        unitRef: this.units[i],
        mesh: this.units[i].mesh,
        breadcrumb: this.breadcrumbs[crumbIdx] ?? null,
        speed: this.moveSpeed * speedMult * 1.05
      });
      slot++;
    }

    updateFormationFollowers(
      this.leader.mesh.position,
      this.smoothForward,
      followers,
      this.formation,
      this.grid,
      dt,
      this.leader.surfaceId || 'surface_0'
    );
  }
}
