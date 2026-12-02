import * as THREE from 'three';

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
    this.clickWaypoints = [];
    this.breadcrumbs = [];
    this.leaderFacing = new THREE.Vector3(0, 0, -1);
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
    this.clickWaypoints = [];
    if (this.leader) {
      this.breadcrumbs = [this.leader.mesh.position.clone()];
    }
  }

  exitFreeRoam() {
    this.active = false;
    this.clickWaypoints = [];
  }

  setLeader(index) {
    if (index < 0 || index >= this.units.length || this.units[index].isDead()) return;
    this.leaderIndex = index;
    this.clickWaypoints = [];
    if (this.leader) {
      this.breadcrumbs = [this.leader.mesh.position.clone()];
    }
  }

  setClickDestination(targetCell) {
    if (!this.active || !this.leader) return;
    const startCell = this.grid.worldToGrid(this.leader.mesh.position);
    // Allow walking onto cells even if another follower is standing there during Free Roam
    const path = this.grid.getMovePath(startCell, targetCell);
    if (path.length > 1) {
      this.clickWaypoints = path.slice(1).map((c) => this.grid.gridToWorld(c.x, c.y, 0.9));
    }
  }

  update(dt, keysPressed) {
    if (!this.active || !this.leader) return;

    const moveDir = this._getCameraRelativeWASD(keysPressed);
    if (moveDir.lengthSq() > 0.001) {
      this.clickWaypoints = [];
      this._moveLeaderContinuous(moveDir, dt);
    } else if (this.clickWaypoints.length > 0) {
      this._followClickWaypoints(dt);
    }

    this._updateFollowers(dt);
    this.sceneCtrl.desiredTarget.x = this.leader.mesh.position.x;
    this.sceneCtrl.desiredTarget.z = this.leader.mesh.position.z;
  }

  attemptFieldStrike(pods, preferredEnemy = null) {
    if (!this.active || !this.leader) return false;
    const isMeleeLeader = this.leader.data.archetype === 'knight';
    const strikeRangeTiles = isMeleeLeader ? 2.2 : 4.5;
    const maxWorldDist = strikeRangeTiles * this.grid.tileSize;

    let bestTarget = null;
    let bestPod = null;
    let bestDist = Infinity;

    for (const pod of pods) {
      if (pod.defeated) continue;
      for (const enemy of pod.units) {
        if (enemy.isDead()) continue;
        if (preferredEnemy && enemy !== preferredEnemy) continue;
        const toEnemy = enemy.mesh.position.clone().sub(this.leader.mesh.position);
        const horizDist = Math.hypot(toEnemy.x, toEnemy.z);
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

    if (!bestTarget) return false;

    this.vfx?.spawnBolt(this.leader.mesh.position.clone(), bestTarget.mesh.position.clone(), 0x38bdf8, false, 0.25);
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
    if (x === 0 && z === 0) return new THREE.Vector3();

    const forward = new THREE.Vector3();
    this.sceneCtrl.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();

    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    return forward.multiplyScalar(-z).add(right.multiplyScalar(x)).normalize();
  }

  _moveLeaderContinuous(dir, dt) {
    this.leaderFacing.copy(dir);
    const step = dir.clone().multiplyScalar(this.moveSpeed * dt);
    const pos = this.leader.mesh.position;

    const tryX = new THREE.Vector3(pos.x + step.x, pos.y, pos.z);
    if (this._isWalkableWorldPos(pos, tryX)) pos.x = tryX.x;

    const tryZ = new THREE.Vector3(pos.x, pos.y, pos.z + step.z);
    if (this._isWalkableWorldPos(pos, tryZ)) pos.z = tryZ.z;

    this._syncElevationHeight(this.leader);
    this._recordBreadcrumb(pos);
  }

  _followClickWaypoints(dt) {
    const target = this.clickWaypoints[0];
    const pos = this.leader.mesh.position;
    const delta = new THREE.Vector3(target.x - pos.x, 0, target.z - pos.z);
    const dist = delta.length();
    const step = this.moveSpeed * dt;

    if (dist <= step) {
      pos.x = target.x;
      pos.z = target.z;
      this.clickWaypoints.shift();
    } else {
      delta.normalize();
      this.leaderFacing.copy(delta);
      pos.x += delta.x * step;
      pos.z += delta.z * step;
    }

    this._syncElevationHeight(this.leader);
    this._recordBreadcrumb(pos);
  }

  _isWalkableWorldPos(fromPos, toPos) {
    const fromCell = this.grid.worldToGrid(fromPos);
    const toCell = this.grid.worldToGrid(toPos);
    if (!this.grid.inBounds(toCell.x, toCell.y)) return false;
    const targetCell = this.grid.cells[toCell.x][toCell.y];
    if (targetCell.isVoid || targetCell.cover !== 0) return false;

    const fromElev = this.grid.getElevation(fromCell.x, fromCell.y);
    const toElev = this.grid.getElevation(toCell.x, toCell.y);
    if (fromElev !== toElev) {
      return this.grid.canStep(fromCell.x, fromCell.y, toCell.x, toCell.y);
    }
    return true;
  }

  _syncElevationHeight(unit) {
    const c = this.grid.worldToGrid(unit.mesh.position);
    if (!this.grid.inBounds(c.x, c.y)) return;
    const targetY = this.grid.getElevationY(c.x, c.y) + 0.9;
    unit.mesh.position.y += (targetY - unit.mesh.position.y) * 0.25;
  }

  _recordBreadcrumb(pos) {
    const last = this.breadcrumbs[0];
    if (!last || last.distanceTo(pos) >= 0.4) {
      this.breadcrumbs.unshift(pos.clone());
      if (this.breadcrumbs.length > 40) this.breadcrumbs.pop();
    }
  }

  _updateFollowers(dt) {
    let slot = 1;
    for (let i = 0; i < this.units.length; i++) {
      if (i === this.leaderIndex || this.units[i].isDead()) continue;
      const crumbIdx = Math.min(this.breadcrumbs.length - 1, slot * 4);
      const target = this.breadcrumbs[crumbIdx];
      if (target) {
        this.units[i].mesh.position.lerp(target, Math.min(1, dt * 6));
      }
      slot++;
    }
  }
}
