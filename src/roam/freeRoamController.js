import * as THREE from 'three';
import { FORMATIONS, updateSmoothHeading, updateFormationFollowers } from '../battle/formationHelper.js';

const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _step = new THREE.Vector3();
const _tryPos = new THREE.Vector3();
const _wpDelta = new THREE.Vector3();

export class FreeRoamController {
  constructor(grid, units, sceneCtrl, vfxManager, onTriggerCombat) {
    this.grid = grid;
    this.units = units;
    this.sceneCtrl = sceneCtrl;
    this.vfx = vfxManager;
    this.onTriggerCombat = onTriggerCombat;

    this.active = false;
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

    this.visualGroup.add(this.destMarker, this.strikeRangeRing, this.targetReticle);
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

  setUnits(units) {
    this.units = units;
    this.leaderIndex = 0;
  }

  enterFreeRoam() {
    this.active = true;
    this.isSprinting = false;
    this.strikeTarget = null;
    this.clickWaypoints = [];
    this.destMarker.visible = false;
    this.targetReticle.visible = false;
    this.visualGroup.visible = true;
    if (this.leader) {
      this.breadcrumbs = [{ pos: this.leader.mesh.position.clone(), surfaceId: this.leader.surfaceId || 'surface_0' }];
    }
    this._syncLeaderHighlight();
  }

  exitFreeRoam() {
    this.active = false;
    this.isSprinting = false;
    this.strikeTarget = null;
    this.clickWaypoints = [];
    this.destMarker.visible = false;
    this.targetReticle.visible = false;
    this.visualGroup.visible = false;
    this._syncLeaderHighlight();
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

  setClickDestination(targetCell) {
    if (!this.active || !this.leader) return;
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
      const dest = this.clickWaypoints[this.clickWaypoints.length - 1];
      const elevY = this.grid.getElevationY(targetCell.x, targetCell.y, dest.surfaceId);
      this.destMarker.position.set(dest.pos.x, elevY + 0.06, dest.pos.z);
      this.destMarker.visible = true;
    }
  }

  update(dt, keysPressed, pods = []) {
    if (!this.active || !this.leader) return;
    this._pulseTime += dt;

    const shiftHeld = keysPressed.has('shift');
    const moveDir = this._getCameraRelativeWASD(keysPressed);
    let moving = false;

    if (moveDir.lengthSq() > 0.001) {
      this.clickWaypoints = [];
      this.destMarker.visible = false;
      this.isSprinting = shiftHeld;
      this._moveLeaderContinuous(moveDir, dt, this.isSprinting ? 1.5 : 1.0);
      moving = true;
    } else if (this.clickWaypoints.length > 0) {
      this.isSprinting = shiftHeld;
      this._followClickWaypoints(dt, this.isSprinting ? 1.5 : 1.0);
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

  _getStrikeRangeTiles() {
    return this.leader?.data?.archetype === 'knight' ? 2.2 : 4.5;
  }

  findBestFieldStrikeTarget(pods, preferredEnemy = null) {
    if (!this.active || !this.leader) return null;
    const maxWorldDist = this._getStrikeRangeTiles() * this.grid.tileSize;

    let bestTarget = null;
    let bestPod = null;
    let bestDist = Infinity;

    for (const pod of pods) {
      if (pod.defeated || pod.inCombat) continue;
      for (const enemy of pod.units) {
        if (enemy.isDead()) continue;
        if (preferredEnemy && enemy !== preferredEnemy) continue;
        const dx = enemy.mesh.position.x - this.leader.mesh.position.x;
        const dz = enemy.mesh.position.z - this.leader.mesh.position.z;
        const horizDist = Math.hypot(dx, dz);
        if (horizDist > maxWorldDist) continue;

        const leaderCell = this.grid.worldToGrid(this.leader.mesh.position);
        const enemyCell = this.grid.worldToGrid(enemy.mesh.position);
        if (!this.grid.hasLineOfSight(leaderCell, enemyCell)) continue;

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
    const leaderCell = this.grid.worldToGrid(this.leader.mesh.position);
    const leaderY = this.grid.getElevationY(leaderCell.x, leaderCell.y) + 0.05;
    const rangeWorld = this._getStrikeRangeTiles() * this.grid.tileSize;

    this.strikeRangeRing.position.set(this.leader.mesh.position.x, leaderY, this.leader.mesh.position.z);
    this.strikeRangeRing.scale.setScalar(rangeWorld);

    if (this.destMarker.visible) {
      const pulse = 1 + Math.sin(this._pulseTime * 6) * 0.14;
      this.destMarker.scale.setScalar(pulse);
    }

    const match = this.findBestFieldStrikeTarget(pods);
    this.strikeTarget = match?.enemy || null;
    if (match) {
      const eCell = this.grid.worldToGrid(match.enemy.mesh.position);
      const eY = this.grid.getElevationY(eCell.x, eCell.y) + 0.07;
      this.targetReticle.position.set(match.enemy.mesh.position.x, eY, match.enemy.mesh.position.z);
      const pulse = 1 + Math.sin(this._pulseTime * 8) * 0.12;
      this.targetReticle.scale.setScalar(pulse);
      this.targetReticle.visible = true;
    } else {
      this.targetReticle.visible = false;
    }
  }

  attemptFieldStrike(pods, preferredEnemy = null) {
    const match = this.findBestFieldStrikeTarget(pods, preferredEnemy);
    if (!match) return false;

    const { enemy: bestTarget, pod: bestPod } = match;
    this.vfx?.spawnBolt(this.leader.mesh.position.clone(), bestTarget.mesh.position.clone(), 0x38bdf8, false, 0.25);
    this.vfx?.spawnShockwave(bestTarget.mesh.position, 0x38bdf8, 1.5, 0.28);
    bestTarget.flashHit?.();
    this.sceneCtrl.shake?.(0.28, 120);

    const isPreemptive = bestPod.state !== 'ALERT' || !bestPod.isPointInFront(this.leader.mesh.position);

    this.exitFreeRoam();
    this.onTriggerCombat({
      pod: bestPod,
      opening: isPreemptive ? 'PREEMPTIVE' : 'STANDARD',
      struckEnemy: bestTarget,
      striker: this.leader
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
    _step.copy(dir).multiplyScalar(this.moveSpeed * speedMult * dt);
    const pos = this.leader.mesh.position;

    _tryPos.set(pos.x + _step.x, pos.y, pos.z);
    if (this._isWalkableWorldPos(pos, _tryPos)) pos.x = _tryPos.x;

    _tryPos.set(pos.x, pos.y, pos.z + _step.z);
    if (this._isWalkableWorldPos(pos, _tryPos)) pos.z = _tryPos.z;

    this._syncElevationHeight(this.leader);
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
      pos.x = target.x;
      pos.z = target.z;
      this.clickWaypoints.shift();
      if (this.clickWaypoints.length === 0) {
        this.destMarker.visible = false;
      }
    } else {
      _wpDelta.normalize();
      this.leaderFacing.copy(_wpDelta);
      pos.x += _wpDelta.x * step;
      pos.z += _wpDelta.z * step;
    }

    this._syncElevationHeight(this.leader);
    this._recordBreadcrumb(pos);
  }

  _isWalkableWorldPos(fromPos, toPos) {
    const fromCell = this.grid.worldToGrid(fromPos);
    const toCell = this.grid.worldToGrid(toPos);
    if (fromCell.x === toCell.x && fromCell.y === toCell.y) return true;

    const curSurf = this.leader.surfaceId || 'surface_0';
    const targetCell = this.grid.getCell(toCell.x, toCell.y, curSurf);
    if (targetCell && !targetCell.isVoid && targetCell.cover === 0) {
      if (curSurf === 'surface_0') {
        const fromElev = this.grid.getElevation(fromCell.x, fromCell.y);
        const toElev = this.grid.getElevation(toCell.x, toCell.y);
        if (fromElev !== toElev) {
          return this.grid.canStep(fromCell.x, fromCell.y, toCell.x, toCell.y);
        }
      }
      return true;
    }

    const conns = this.grid.surfaceRegistry.getConnectorsFrom(fromCell.x, fromCell.y, curSurf);
    for (const c of conns) {
      if (c.toCell.x === toCell.x && c.toCell.y === toCell.y && !this.grid.isSolid(toCell.x, toCell.y, c.toSurfaceId)) {
        this.leader.surfaceId = c.toSurfaceId;
        return true;
      }
    }
    return false;
  }

  _syncElevationHeight(unit) {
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
    const followers = [];
    let slot = 1;
    const speedMult = this.isSprinting ? 1.5 : 1.0;
    for (let i = 0; i < this.units.length; i++) {
      if (i === this.leaderIndex || this.units[i].isDead()) continue;
      const crumbIdx = Math.min(this.breadcrumbs.length - 1, slot * 4);
      followers.push({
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
