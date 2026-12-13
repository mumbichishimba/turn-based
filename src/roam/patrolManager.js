import * as THREE from 'three';
import { CARDINAL_DIRS, CoverType } from '../battle/gridManager.js';
import { updateSmoothHeading, updateFormationFollowers, getPodFormation } from '../battle/formationHelper.js';
import { AlertState, isPointInHazardZone, isSegmentBlockedByCoverOrSmoke } from '../battle/contracts.js';

const CONE_SLICES = 24;
const _v2A = new THREE.Vector2();
const _v2B = new THREE.Vector2();
const _v3Tmp = new THREE.Vector3();

function isAdjacentToHigherElevation(cell, grid) {
  const elev = grid.getElevation(cell.x, cell.y);
  for (const d of CARDINAL_DIRS) {
    const nx = cell.x + d.x;
    const ny = cell.y + d.y;
    if (grid.inBounds(nx, ny) && grid.getElevation(nx, ny) > elev) return true;
  }
  return false;
}

function isOnLedgeEdge(cell, grid) {
  const elev = grid.getElevation(cell.x, cell.y);
  if (elev === 0) return false;
  for (const d of CARDINAL_DIRS) {
    const nx = cell.x + d.x;
    const ny = cell.y + d.y;
    if (grid.inBounds(nx, ny) && grid.getElevation(nx, ny) < elev) return true;
  }
  return false;
}

export function canEnemySeePlayer(enemy, player, grid, patrolFacing) {
  const eCell = grid.worldToGrid(enemy.mesh.position);
  const pCell = grid.worldToGrid(player.mesh.position);
  const eElev = grid.getElevation(eCell.x, eCell.y, enemy.surfaceId);
  const pElev = grid.getElevation(pCell.x, pCell.y, player.surfaceId);

  const dx = pCell.x - eCell.x;
  const dy = pCell.y - eCell.y;

  let maxRange = 7;
  let halfAngleRad = THREE.MathUtils.degToRad(35);
  let fillSeconds = 1.2;

  if (eElev > pElev) {
    maxRange = 9;
    halfAngleRad = THREE.MathUtils.degToRad(40);
    fillSeconds = 1.0;
    if (isAdjacentToHigherElevation(pCell, grid)) {
      return { visible: false, fillSeconds };
    }
  } else if (pElev > eElev) {
    maxRange = 4;
    halfAngleRad = THREE.MathUtils.degToRad(25);
    fillSeconds = 2.2;
    if (!isOnLedgeEdge(pCell, grid) || grid.getCoverAgainst(eCell, pCell) !== 0) {
      return { visible: false, fillSeconds };
    }
  }

  if (dx * dx + dy * dy > maxRange * maxRange) return { visible: false, fillSeconds };
  if (enemy?.mesh?.position && player?.mesh?.position) {
    const mDist = Math.hypot(player.mesh.position.x - enemy.mesh.position.x, player.mesh.position.z - enemy.mesh.position.z);
    const coneRangeM = enemy.visionCone?.rangeMeters ?? maxRange * (grid.tileSize || 2);
    if (mDist > coneRangeM) return { visible: false, fillSeconds };
    if (mDist < 0.8) return { visible: true, fillSeconds };
  } else if (dx * dx + dy * dy < 0.25) {
    return { visible: true, fillSeconds };
  }

  const toPlayer = _v2A.set(dx, dy).normalize();
  const facing = _v2B.set(patrolFacing.x, patrolFacing.z);
  if (facing.lengthSq() < 0.001) facing.set(0, 1);
  else facing.normalize();

  const angle = Math.acos(THREE.MathUtils.clamp(facing.dot(toPlayer), -1, 1));
  if (angle > halfAngleRad) return { visible: false, fillSeconds };

  const losOk = grid?.isNavWorld3D
    ? grid.hasLineOfSight3D(enemy.mesh.position, player.mesh.position, grid.combatHazardZones)
    : grid.hasLineOfSight(eCell, pCell);
  if (!losOk) return { visible: false, fillSeconds };
  if (isSegmentBlockedByCoverOrSmoke(enemy, player, grid, grid?.combatHazardZones || [], {
    blockByHighCover: enemy?.visionCone?.blockedByHighCover !== false,
    blockBySmoke: true
  })) {
    return { visible: false, fillSeconds };
  }
  return { visible: true, fillSeconds };
}

export class PatrolManager {
  constructor(grid, scene) {
    this.grid = grid;
    this.scene = scene;
    this.pods = [];
    this._visionAccum = 0;
    this.setupMode = false;
    this.visualGroup = new THREE.Group();
    this.scene.add(this.visualGroup);
  }

  getMaxSuspicionPct() {
    let max = 0;
    for (const pod of this.pods) {
      if (!pod || pod.defeated || pod.inCombat) continue;
      const pct = Math.round((pod.alertMeter || 0) * 100);
      if (pct > max) max = pct;
    }
    return max;
  }

  initPods(pods) {
    this.clearVisuals();
    this.setupMode = false;
    this.pods = pods.map((pod) => {
      const lead = pod.enemies[0];
      const waypoints = pod.waypoints?.length >= 2 ? pod.waypoints : this._buildPatrolWaypoints(lead.gridPos);
      const cone = this._createVisionCone(7, 70);
      this.visualGroup.add(cone);

      const subCone = this._createVisionCone(9, 80, 0.12);
      subCone.visible = false;
      this.visualGroup.add(subCone);

      const initDir =
        waypoints.length >= 2
          ? new THREE.Vector3(waypoints[1].x - waypoints[0].x, 0, (waypoints[1].z ?? waypoints[1].y) - (waypoints[0].z ?? waypoints[0].y)).normalize()
          : new THREE.Vector3(0, 0, 1);

      const homeWp = waypoints[0] || lead.gridPos;
      const homeCenter = (this.grid?.isNavWorld3D && typeof homeWp?.z === 'number')
        ? new THREE.Vector3(homeWp.x, (homeWp.y ?? 0) + 0.9, homeWp.z)
        : this.grid.gridToWorld(homeWp.x, homeWp.y, 0.9, lead.surfaceId || 'surface_0');

      const podObj = {
        id: pod.id,
        roomId: pod.roomId ?? -1,
        units: pod.enemies,
        defeated: false,
        inCombat: false,
        state: 'PATROL', // 'PATROL' | 'SUSPICIOUS' | 'ALERT' | 'SEARCH' | 'RETURN'
        alertMeter: 0,
        homeCenter,
        searchTimer: 0,
        waypoints,
        wpIndex: waypoints.length >= 2 ? 1 : 0,
        wpDir: Math.random() < 0.5 ? 1 : -1,
        path: [],
        chasePath: [],
        chasePathTimer: 0,
        pauseTimer: 0.2 + Math.random() * 1.4,
        patrolFacing: initDir.clone(),
        smoothForward: initDir.clone(),
        breadcrumbs: [lead.mesh.position.clone()],
        lastSeenPos: null,
        coneMesh: cone,
        subConeMesh: subCone,
        unitCones: new Map(),
        unitFacing: new Map(),
        isPointInFront: (pt) => {
          const toPt = _v3Tmp.set(pt.x - lead.mesh.position.x, 0, pt.z - lead.mesh.position.z);
          if (toPt.lengthSq() < 0.01) return true;
          toPt.normalize();
          return toPt.dot(podObj.patrolFacing) > 0.2;
        }
      };
      for (const unit of pod.enemies) {
        const unitCone = this._createVisionCone(7, 70, 0.2);
        unitCone.visible = false;
        this.visualGroup.add(unitCone);
        podObj.unitCones.set(unit, unitCone);
        podObj.unitFacing.set(unit, initDir.clone());
        unit.faceWorldDirection?.(initDir.x, initDir.z);
      }
      return podObj;
    });
  }

  canStartAmbushSetup() {
    const activePods = this.pods.filter((pod) => !pod.defeated && !pod.inCombat &&
      pod.units.some((unit) => !unit.isDead()));
    return activePods.length > 0 && activePods.every((pod) => pod.state === 'PATROL');
  }

  setAmbushSetup(enabled) {
    this.setupMode = enabled;
    if (enabled) {
      if (typeof this.grid.clearAllOccupants === 'function') {
        this.grid.clearAllOccupants();
      } else {
        for (const surface of this.grid.surfaceRegistry.surfaces.values()) {
          for (const cell of surface.cells.values()) cell.occupant = null;
        }
      }
    }
    for (const pod of this.pods) {
      const lead = pod.units.find((unit) => !unit.isDead());
      if (lead) this._updateConeVisual(pod, lead, true);
    }
  }

  getSetupEnemies() {
    return this.pods.flatMap((pod) => pod.units.filter((unit) => !unit.isDead()));
  }

  refreshAmbushVision() {
    if (!this.setupMode) return;
    for (const pod of this.pods) {
      for (const unit of pod.units) {
        if (unit.isDead()) continue;
        const cell = this.grid.worldToGrid(unit.mesh.position);
        unit.setVisibleInFoW(this.grid.isCellVisible(cell.x, cell.y, unit.surfaceId));
      }
      const lead = pod.units.find((unit) => !unit.isDead());
      if (lead) this._updateConeVisual(pod, lead, true);
    }
  }

  async advanceAmbushTurn(playerUnits) {
    if (!this.setupMode) return null;
    const players = playerUnits.filter((unit) => !unit.isDead());
    const playerCells = new Set(players.map((unit) => this._unitCellKey(unit)));
    const reservedEnemyCells = new Set(this.getSetupEnemies().map((unit) => this._unitCellKey(unit)));

    for (const pod of this.pods) {
      if (pod.defeated || pod.inCombat || pod.state !== 'PATROL') continue;
      const lead = pod.units.find((unit) => !unit.isDead());
      if (!lead || pod.waypoints.length < 2) continue;

      const leadCell = this.grid.worldToGrid(lead.mesh.position);
      const waypoint = pod.waypoints[pod.wpIndex];
      if (leadCell.x === waypoint.x && leadCell.y === waypoint.y) this._advanceWaypoint(pod);
      const target = pod.waypoints[pod.wpIndex];

      for (const enemy of pod.units) {
        if (enemy.isDead()) continue;
        const start = this.grid.worldToGrid(enemy.mesh.position);
        const startSurface = enemy.surfaceId || 'surface_0';
        const startKey = `${startSurface}:${start.x},${start.y}`;
        reservedEnemyCells.delete(startKey);
        const targetSurface = target.surfaceId || startSurface;
        const path = this.grid.getMovePath(
          { ...start, surfaceId: startSurface },
          { x: target.x, y: target.y, surfaceId: targetSurface }
        );
        let next = path.length > 1 ? path[1] : null;
        const isBlocked = (cell) => {
          const key = `${cell.surfaceId || startSurface}:${cell.x},${cell.y}`;
          return playerCells.has(key) || reservedEnemyCells.has(key);
        };
        if (!next || isBlocked(next)) {
          const alternatives = this.grid.getReachableCells(
            { ...start, surfaceId: startSurface },
            1
          ).filter((cell) => !isBlocked(cell));
          alternatives.sort((a, b) => {
            const da = Math.abs(target.x - a.x) + Math.abs(target.y - a.y);
            const db = Math.abs(target.x - b.x) + Math.abs(target.y - b.y);
            return da - db;
          });
          next = alternatives[0] || null;
        }

        if (next) {
          const direction = new THREE.Vector3(next.x - start.x, 0, next.y - start.y);
          if (direction.lengthSq() > 0) {
            direction.normalize();
            pod.unitFacing.get(enemy)?.copy(direction);
            enemy.faceWorldDirection?.(direction.x, direction.z);
          }
          await enemy.tweenToCell(next, 120);
          enemy.gridPos = { x: next.x, y: next.y };
          enemy.surfaceId = next.surfaceId || startSurface;
        }
        reservedEnemyCells.add(this._unitCellKey(enemy));
      }
    }

    for (const pod of this.pods) {
      if (pod.defeated || pod.inCombat || pod.state !== 'PATROL') continue;
      for (const enemy of pod.units) {
        if (enemy.isDead()) continue;
        const facing = pod.unitFacing.get(enemy) || pod.patrolFacing;
        for (const player of players) {
          if (!canEnemySeePlayer(enemy, player, this.grid, facing).visible) continue;
          pod.state = 'ALERT';
          pod.lastSeenPos = player.mesh.position.clone();
          pod.alertMeter = 1;
          this._updateConeVisual(pod, enemy, true);
          return { pod, striker: player, opening: 'STANDARD' };
        }
      }
    }

    for (const pod of this.pods) {
      const lead = pod.units.find((unit) => !unit.isDead());
      if (lead) this._updateConeVisual(pod, lead, true);
    }
    return null;
  }

  _unitCellKey(unit) {
    const cell = this.grid.worldToGrid(unit.mesh.position);
    return `${unit.surfaceId || 'surface_0'}:${cell.x},${cell.y}`;
  }

  disengagePod(pod) {
    if (!pod) return;
    pod.inCombat = false;
    pod.state = 'RETURN';
    pod.alertMeter = 0;
    pod.searchTimer = 0;
    pod.lastSeenPos = null;
    pod.chasePath = [];
    pod.path = [];
  }

  clearVisuals() {
    while (this.visualGroup.children.length > 0) {
      const child = this.visualGroup.children[0];
      this.visualGroup.remove(child);
      child.geometry?.dispose();
      child.material?.dispose();
    }
  }

  setVisible(visible) {
    this.visualGroup.visible = visible;
  }

  update(dt, leader, leaderFacing, onEncounter, isSprinting = false) {
    if (this.setupMode) return;
    if (!leader || leader.isDead()) return;

    this._visionAccum += dt;
    const runVisionTick = this._visionAccum >= 0.1;
    const visionDt = runVisionTick ? this._visionAccum : 0;
    if (runVisionTick) this._visionAccum = 0;

    const maxTetherDist = 12 * this.grid.tileSize;

    for (const pod of this.pods) {
      const lead = pod.units.find((u) => !u.isDead());
      if (!lead) {
        pod.defeated = true;
        pod.coneMesh.visible = false;
        pod.subConeMesh.visible = false;
        continue;
      }
      if (pod.inCombat) {
        pod.coneMesh.visible = false;
        pod.subConeMesh.visible = false;
        continue;
      }

      for (const u of pod.units) {
        if (u.isDead()) continue;
        if (this.grid?.isNavWorld3D) {
          u.setVisibleInFoW(this.grid.isWorldPosVisible(u.mesh.position));
        } else {
          const uc = this.grid.worldToGrid(u.mesh.position);
          u.setVisibleInFoW(this.grid.isCellVisible(uc.x, uc.y));
        }
      }

      const distFromHome = Math.hypot(
        lead.mesh.position.x - pod.homeCenter.x,
        lead.mesh.position.z - pod.homeCenter.z
      );

      if (runVisionTick) {
        const vision = canEnemySeePlayer(lead, leader, this.grid, pod.patrolFacing);
        pod._lastVisible = vision.visible;
        if (vision.visible && distFromHome <= maxTetherDist) {
          pod.lastSeenPos = leader.mesh.position.clone();
          const stance = leader.roamStance || (isSprinting ? 'SPRINT' : 'WALK');
          const rateMult = stance === 'CROUCH' ? 0.45 : stance === 'SPRINT' ? 1.85 : 1.0;
          pod.alertMeter = Math.min(1, pod.alertMeter + (visionDt * rateMult) / vision.fillSeconds);
          pod.state = pod.alertMeter >= 1 ? 'ALERT' : 'SUSPICIOUS';
          pod.searchTimer = 0;
          const dir = _v3Tmp.set(
            leader.mesh.position.x - lead.mesh.position.x,
            0,
            leader.mesh.position.z - lead.mesh.position.z
          );
          if (dir.lengthSq() > 0.01) pod.patrolFacing.copy(dir.normalize());
        } else if (pod.state === 'ALERT') {
          if (distFromHome > maxTetherDist || !vision.visible) {
            pod.alertMeter = Math.max(0, pod.alertMeter - visionDt * 0.45);
            if (distFromHome > maxTetherDist || pod.alertMeter <= 0.35) {
              pod.state = 'SEARCH';
              pod.searchTimer = 3.5;
              pod.chasePath = [];
            }
          }
        } else if (pod.state === 'SUSPICIOUS') {
          pod.alertMeter = Math.max(0, pod.alertMeter - visionDt * 0.5);
          if (pod.alertMeter <= 0) pod.state = 'PATROL';
        }
      }

      const pct = Math.round((pod.alertMeter || 0) * 100);
      const mappedAlert = pod.inCombat
        ? AlertState.COMBAT
        : pod.state === 'ALERT'
        ? AlertState.ALERTED
        : pod.state === 'SUSPICIOUS'
        ? AlertState.INVESTIGATING
        : AlertState.UNAWARE;
      for (const u of pod.units) {
        if (!u) continue;
        u.suspicionPct = pct;
        u.alertState = mappedAlert;
      }

      if (pod.state === 'PATROL') {
        this._stepPatrol(pod, lead, dt);
      } else if (pod.state === 'ALERT' && pod.lastSeenPos) {
        this._stepChase(pod, lead, dt);
        if (pct >= 100 && pod._lastVisible) {
          onEncounter({
            pod,
            opening: 'STANDARD',
            struckEnemy: null,
            striker: leader
          });
          return;
        }
      } else if (pod.state === 'SEARCH') {
        pod.searchTimer -= dt;
        const sweepAngle = Math.sin(pod.searchTimer * 2.2) * 1.4 * dt;
        const cosA = Math.cos(sweepAngle);
        const sinA = Math.sin(sweepAngle);
        const fx = pod.patrolFacing.x;
        const fz = pod.patrolFacing.z;
        pod.patrolFacing.set(fx * cosA - fz * sinA, 0, fx * sinA + fz * cosA).normalize();
        if (pod.searchTimer <= 0) {
          pod.state = 'RETURN';
          pod.alertMeter = 0;
          pod.path = [];
        }
      } else if (pod.state === 'RETURN') {
        pod.wpIndex = 0;
        this._stepPatrol(pod, lead, dt);
        if (distFromHome <= this.grid.tileSize * 1.5) {
          pod.state = 'PATROL';
          pod.path = [];
        }
      }

      const lastCrumb = pod.breadcrumbs[0];
      if (!lastCrumb || lastCrumb.distanceTo(lead.mesh.position) >= 0.4) {
        pod.breadcrumbs.unshift(lead.mesh.position.clone());
        if (pod.breadcrumbs.length > 24) pod.breadcrumbs.pop();
      }

      updateSmoothHeading(pod.smoothForward, pod.patrolFacing, dt, 4.0);
      const podFollowers = [];
      let pSlot = 1;
      for (const u of pod.units) {
        if (u === lead || u.isDead()) continue;
        const crumbIdx = Math.min(pod.breadcrumbs.length - 1, pSlot * 4);
        podFollowers.push({
          unitRef: u,
          mesh: u.mesh,
          breadcrumbPos: pod.breadcrumbs[crumbIdx] ?? null,
          speed: (pod.state === 'ALERT' ? 3.2 : 1.35) * this.grid.tileSize
        });
        pSlot++;
      }
      if (podFollowers.length > 0) {
        updateFormationFollowers(
          lead.mesh.position,
          pod.smoothForward,
          podFollowers,
          getPodFormation(podFollowers.length + 1),
          this.grid,
          dt,
          lead.surfaceId || 'surface_0'
        );
      }

      this._updateConeVisual(pod, lead, runVisionTick || !pod._coneInitialized);
      pod._coneInitialized = true;

      const dx = lead.mesh.position.x - leader.mesh.position.x;
      const dz = lead.mesh.position.z - leader.mesh.position.z;
      const triggerR = 1.4 * this.grid.tileSize;
      if (dx * dx + dz * dz <= triggerR * triggerR && (pod.state === 'ALERT' || pod._lastVisible)) {
        const toLead = new THREE.Vector3(dx, 0, dz).normalize();
        const isBehindLeader = toLead.dot(leaderFacing) < -0.2;
        onEncounter({
          pod,
          opening: isBehindLeader ? 'AMBUSH' : 'STANDARD',
          struckEnemy: null,
          striker: leader
        });
        return;
      }
    }
  }

  _advanceWaypoint(pod) {
    const n = pod.waypoints.length;
    if (n < 2) return;
    if (n >= 3 && Math.random() < 0.2) {
      pod.wpDir *= -1;
    }
    pod.wpIndex = (pod.wpIndex + pod.wpDir + n) % n;
    pod.path = [];
    pod.pauseTimer = 0.7 + Math.random() * 1.5;
  }

  _syncLeadElevation(lead) {
    if (this.grid?.isNavWorld3D) {
      const fY = Math.max(0, lead.mesh.position.y - 0.9);
      const samp = this.grid.sampleWalkableSurface(lead.mesh.position.x, lead.mesh.position.z, fY, 1.8);
      if (samp) {
        lead.mesh.position.y += (samp.y + 0.9 - lead.mesh.position.y) * 0.35;
      }
      const gp = this.grid.worldToGrid(lead.mesh.position);
      lead.gridPos = { x: gp.x, y: gp.y };
      lead.surfaceId = 'nav3d';
      return;
    }
    const c = this.grid.worldToGrid(lead.mesh.position);
    const surfId = lead.surfaceId || 'surface_0';
    const targetY = this.grid.getElevationY(c.x, c.y, surfId) + 0.9;
    lead.mesh.position.y += (targetY - lead.mesh.position.y) * 0.3;
  }

  _stepPatrol(pod, lead, dt) {
    if (pod.waypoints.length < 2) return;
    if (pod.pauseTimer > 0) {
      pod.pauseTimer -= dt;
      return;
    }

    if (this.grid?.isNavWorld3D) {
      const wp = pod.waypoints[pod.wpIndex];
      const wpWorld = typeof wp?.z === 'number'
        ? wp
        : this.grid.gridToWorld(wp.x, wp.y, 0);
      const leadFoot = {
        x: lead.mesh.position.x,
        y: Math.max(0, lead.mesh.position.y - 0.9),
        z: lead.mesh.position.z
      };

      if (!pod.path || pod.path.length === 0) {
        if (Math.hypot(leadFoot.x - wpWorld.x, leadFoot.z - wpWorld.z) < 0.85) {
          this._advanceWaypoint(pod);
          return;
        }
        const nav = this.grid.findNavPath(leadFoot, wpWorld, { unitRadius: 0.45 });
        if (!nav.reachable || nav.points.length <= 1) {
          this._advanceWaypoint(pod);
          return;
        }
        pod.path = nav.points.slice(1);
      }

      const nextPt = pod.path[0];
      const dx = nextPt.x - lead.mesh.position.x;
      const dz = nextPt.z - lead.mesh.position.z;
      const dist = Math.hypot(dx, dz);
      const step = 2.4 * dt;

      if (dist <= step) {
        lead.mesh.position.x = nextPt.x;
        lead.mesh.position.z = nextPt.z;
        pod.path.shift();
        if (pod.path.length === 0) this._advanceWaypoint(pod);
      } else {
        const dirX = dx / dist;
        const dirZ = dz / dist;
        pod.patrolFacing.set(dirX, 0, dirZ);
        const moved = this.grid.moveWorldWithCollision(
          lead.mesh.position,
          dirX * step,
          dirZ * step,
          lead,
          lead.bodyRadius ?? 0.44
        );
        if (!moved) pod.path = [];
      }
      this._syncLeadElevation(lead);
      return;
    }

    const leadCell = this.grid.worldToGrid(lead.mesh.position);
    const leadSurf = lead.surfaceId || 'surface_0';
    const wp = pod.waypoints[pod.wpIndex];

    if (!pod.path || pod.path.length === 0) {
      if (leadCell.x === wp.x && leadCell.y === wp.y) {
        this._advanceWaypoint(pod);
        return;
      }
      const computed = this.grid.getMovePath(
        { x: leadCell.x, y: leadCell.y, surfaceId: leadSurf },
        { x: wp.x, y: wp.y, surfaceId: wp.surfaceId || leadSurf }
      );
      if (computed.length <= 1) {
        this._advanceWaypoint(pod);
        return;
      }
      pod.path = computed.slice(1);
    }

    const nextNode = pod.path[0];
    const targetWorld = this.grid.gridToWorld(nextNode.x, nextNode.y, 0.9, nextNode.surfaceId || leadSurf);
    const dx = targetWorld.x - lead.mesh.position.x;
    const dz = targetWorld.z - lead.mesh.position.z;
    const dist = Math.hypot(dx, dz);
    const speed = 1.2 * this.grid.tileSize;
    const step = speed * dt;

    if (dist <= step) {
      if (this.grid.canMoveWorldPos(lead.mesh.position, targetWorld, lead, 0)) {
        lead.mesh.position.x = targetWorld.x;
        lead.mesh.position.z = targetWorld.z;
        if (nextNode.surfaceId) lead.surfaceId = nextNode.surfaceId;
      }
      pod.path.shift();
      if (pod.path.length === 0) {
        this._advanceWaypoint(pod);
      }
    } else {
      const dirX = dx / dist;
      const dirZ = dz / dist;
      pod.patrolFacing.set(dirX, 0, dirZ);
      const moved = this.grid.moveWorldWithCollision(
        lead.mesh.position,
        dirX * step,
        dirZ * step,
        lead,
        this.grid.tileSize * 0.22
      );
      if (!moved) {
        pod.path = [];
      }
    }
    this._syncLeadElevation(lead);
  }

  _stepChase(pod, lead, dt) {
    const target = pod.lastSeenPos;
    const dx = target.x - lead.mesh.position.x;
    const dz = target.z - lead.mesh.position.z;
    const dist = Math.hypot(dx, dz);
    const speed = 3.2 * (this.grid?.tileSize || 2.0);
    if (dist < 0.25) return;

    const step = speed * dt;
    const dirX = dx / dist;
    const dirZ = dz / dist;
    pod.patrolFacing.set(dirX, 0, dirZ);

    if (this.grid?.isNavWorld3D) {
      let moved = false;
      if (!pod.chasePath || pod.chasePath.length === 0) {
        moved = this.grid.moveWorldWithCollision(
          lead.mesh.position,
          dirX * step,
          dirZ * step,
          lead,
          lead.bodyRadius ?? 0.44
        );
      }
      if (!moved) {
        pod.chasePathTimer -= dt;
        if (!pod.chasePath || pod.chasePath.length === 0 || pod.chasePathTimer <= 0) {
          pod.chasePathTimer = 0.35;
          const nav = this.grid.findNavPath(
            { x: lead.mesh.position.x, y: Math.max(0, lead.mesh.position.y - 0.9), z: lead.mesh.position.z },
            { x: target.x, y: Math.max(0, target.y - 0.9), z: target.z },
            { unitRadius: 0.45 }
          );
          pod.chasePath = nav.reachable && nav.points.length > 1 ? nav.points.slice(1) : [];
        }
        if (pod.chasePath.length > 0) {
          const nextPt = pod.chasePath[0];
          const ndx = nextPt.x - lead.mesh.position.x;
          const ndz = nextPt.z - lead.mesh.position.z;
          const ndist = Math.hypot(ndx, ndz);
          if (ndist <= step) {
            lead.mesh.position.x = nextPt.x;
            lead.mesh.position.z = nextPt.z;
            pod.chasePath.shift();
          } else {
            const ndirX = ndx / ndist;
            const ndirZ = ndz / ndist;
            pod.patrolFacing.set(ndirX, 0, ndirZ);
            this.grid.moveWorldWithCollision(
              lead.mesh.position,
              ndirX * step,
              ndirZ * step,
              lead,
              lead.bodyRadius ?? 0.44
            );
          }
        }
      } else {
        pod.chasePath = [];
      }
      this._syncLeadElevation(lead);
      return;
    }

    const leadCell = this.grid.worldToGrid(lead.mesh.position);
    const targetCell = this.grid.worldToGrid(target);
    const leadSurf = lead.surfaceId || 'surface_0';

    let moved = false;
    if (!pod.chasePath || pod.chasePath.length === 0) {
      moved = this.grid.moveWorldWithCollision(
        lead.mesh.position,
        dirX * step,
        dirZ * step,
        lead,
        this.grid.tileSize * 0.22
      );
    }

    if (!moved) {
      pod.chasePathTimer -= dt;
      if (!pod.chasePath || pod.chasePath.length === 0 || pod.chasePathTimer <= 0) {
        pod.chasePathTimer = 0.35;
        const computed = this.grid.getMovePath(
          { x: leadCell.x, y: leadCell.y, surfaceId: leadSurf },
          { x: targetCell.x, y: targetCell.y, surfaceId: leadSurf }
        );
        pod.chasePath = computed.length > 1 ? computed.slice(1) : [];
      }

      if (pod.chasePath.length > 0) {
        const nextNode = pod.chasePath[0];
        const nodeWorld = this.grid.gridToWorld(nextNode.x, nextNode.y, 0.9, nextNode.surfaceId || leadSurf);
        const ndx = nodeWorld.x - lead.mesh.position.x;
        const ndz = nodeWorld.z - lead.mesh.position.z;
        const ndist = Math.hypot(ndx, ndz);
        if (ndist <= step) {
          if (this.grid.canMoveWorldPos(lead.mesh.position, nodeWorld, lead, 0)) {
            lead.mesh.position.x = nodeWorld.x;
            lead.mesh.position.z = nodeWorld.z;
            if (nextNode.surfaceId) lead.surfaceId = nextNode.surfaceId;
          }
          pod.chasePath.shift();
        } else {
          const ndirX = ndx / ndist;
          const ndirZ = ndz / ndist;
          pod.patrolFacing.set(ndirX, 0, ndirZ);
          this.grid.moveWorldWithCollision(
            lead.mesh.position,
            ndirX * step,
            ndirZ * step,
            lead,
            this.grid.tileSize * 0.22
          );
        }
      }
    } else {
      pod.chasePath = [];
    }

    this._syncLeadElevation(lead);
  }

  _buildPatrolWaypoints(origin) {
    if (this.grid?.isNavWorld3D) {
      const originW = typeof origin?.z === 'number' ? origin : this.grid.gridToWorld(origin.x, origin.y, 0);
      const pts = [{ x: originW.x, y: originW.y ?? 0, z: originW.z }];
      const near = this.grid.getReachableNodes(originW, 8.0);
      for (let i = 0; i < near.length && pts.length < 4; i += Math.max(1, Math.floor(near.length / 4))) {
        const n = near[i].node;
        if (Math.hypot(n.x - originW.x, n.z - originW.z) >= 2.5) {
          pts.push({ x: n.x, y: n.y, z: n.z });
        }
      }
      return pts;
    }
    const elev = this.grid.getElevation(origin.x, origin.y);
    const pts = [{ ...origin }];
    const dirs = [...CARDINAL_DIRS].sort(() => Math.random() - 0.5);
    for (const d of dirs) {
      const dist = 2 + Math.floor(Math.random() * 2);
      const nx = origin.x + d.x * dist;
      const ny = origin.y + d.y * dist;
      const c = this.grid.getCell(nx, ny);
      if (
        this.grid.inBounds(nx, ny) &&
        c && !c.isVoid && c.cover === 0 &&
        this.grid.getElevation(nx, ny) === elev
      ) {
        pts.push({ x: nx, y: ny });
        if (pts.length >= 4) break;
      }
    }
    return pts;
  }

  _createVisionCone(rangeTiles, angleDeg, opacity = 0.22) {
    const vertCount = CONE_SLICES + 2;
    const positions = new Float32Array(vertCount * 3);
    const indices = [];
    for (let i = 1; i <= CONE_SLICES; i++) {
      indices.push(0, i, i + 1);
    }

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData = {
      rangeTiles,
      angleRad: THREE.MathUtils.degToRad(angleDeg)
    };
    return mesh;
  }

  _updateClippedConeGeometry(mesh, originWorld, facing, sourceElev, surfaceId = 'surface_0') {
    const { rangeTiles, angleRad } = mesh.userData;
    const tileSize = this.grid?.tileSize || 2.0;
    const stepTiles = 0.35;
    const baseAngle = Math.atan2(facing.z, facing.x);
    const halfAngle = angleRad * 0.5;
    const posAttr = mesh.geometry.getAttribute('position');
    const arr = posAttr.array;

    arr[0] = 0;
    arr[1] = 0;
    arr[2] = 0;

    if (this.grid?.isNavWorld3D) {
      const oyFoot = Math.max(0, originWorld.y - 0.9);
      const maxDistM = rangeTiles * tileSize;
      for (let i = 0; i <= CONE_SLICES; i++) {
        const a = baseAngle - halfAngle + (i / CONE_SLICES) * angleRad;
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        const rayAngle = Math.atan2(dx, dz);
        const hitDistM = this.grid.castVisionRay3D(
          originWorld.x,
          oyFoot,
          originWorld.z,
          rayAngle,
          maxDistM,
          this.grid.combatHazardZones
        );
        const idx = (i + 1) * 3;
        arr[idx] = dx * hitDistM;
        arr[idx + 1] = 0;
        arr[idx + 2] = dz * hitDistM;
      }
      posAttr.needsUpdate = true;
      mesh.geometry.computeBoundingSphere();
      return;
    }

    for (let i = 0; i <= CONE_SLICES; i++) {
      const a = baseAngle - halfAngle + (i / CONE_SLICES) * angleRad;
      const dx = Math.cos(a);
      const dz = Math.sin(a);

      let hitDistTiles = 0;
      for (let d = stepTiles; d <= rangeTiles; d += stepTiles) {
        const wx = originWorld.x + dx * d * tileSize;
        const wz = originWorld.z + dz * d * tileSize;
        const cx = Math.floor(wx / tileSize);
        const cy = Math.floor(wz / tileSize);

        const cell = this.grid.getCell(cx, cy, surfaceId);
        if (!cell || cell.isVoid || cell.cover === CoverType.FULL || cell.cover === CoverType.WALL) break;
        if (cell.elevation > sourceElev) break;
        const zones = this.grid?.combatHazardZones || [];
        let blockedBySmoke = false;
        for (const hz of zones) {
          if (hz?.layer === 'L2' && (hz.element === 'SMOKE' || hz.element === 'STEAM')) {
            if (isPointInHazardZone({ x: wx, y: originWorld.y, z: wz }, hz)) {
              blockedBySmoke = true;
              break;
            }
          }
        }
        if (blockedBySmoke) break;
        hitDistTiles = d;
      }

      const idx = (i + 1) * 3;
      arr[idx] = dx * hitDistTiles * tileSize;
      arr[idx + 1] = 0;
      arr[idx + 2] = dz * hitDistTiles * tileSize;
    }

    posAttr.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
  }

  _updateConeVisual(pod, lead, rebuildGeometry = true) {
    const isNav3D = Boolean(this.grid?.isNavWorld3D);
    if (this.setupMode) {
      pod.coneMesh.visible = false;
      pod.subConeMesh.visible = false;
      for (const unit of pod.units) {
        const cone = pod.unitCones.get(unit);
        if (!cone || unit.isDead() || pod.inCombat) {
          if (cone) cone.visible = false;
          continue;
        }
        const surfId = unit.surfaceId || 'surface_0';
        const visible = isNav3D
          ? this.grid.isWorldPosVisible(unit.mesh.position)
          : (() => {
              const cell = this.grid.worldToGrid(unit.mesh.position);
              return this.grid.isCellVisible(cell.x, cell.y, surfId);
            })();
        if (!visible) {
          cone.visible = false;
          continue;
        }
        let elev = 0;
        let y = 0.08;
        if (isNav3D) {
          y = Math.max(0, unit.mesh.position.y - 0.9) + 0.08;
          elev = Math.round(y / 3.0);
        } else {
          const cell = this.grid.worldToGrid(unit.mesh.position);
          elev = this.grid.getElevation(cell.x, cell.y, surfId);
          y = this.grid.getElevationY(cell.x, cell.y, surfId) + 0.06;
        }
        cone.material.color.setHex(pod.state === 'ALERT' ? 0xef4444 : pod.state === 'SUSPICIOUS' ? 0xf59e0b : 0x38bdf8);
        cone.visible = true;
        cone.position.set(unit.mesh.position.x, y, unit.mesh.position.z);
        if (rebuildGeometry) {
          this._updateClippedConeGeometry(
            cone,
            unit.mesh.position,
            pod.unitFacing.get(unit) || pod.patrolFacing,
            elev,
            surfId
          );
        }
      }
      return;
    }

    for (const cone of pod.unitCones.values()) cone.visible = false;
    const surfId = lead.surfaceId || 'surface_0';
    const visible = isNav3D
      ? this.grid.isWorldPosVisible(lead.mesh.position)
      : (() => {
          const cell = this.grid.worldToGrid(lead.mesh.position);
          return this.grid.isCellVisible(cell.x, cell.y, surfId);
        })();
    if (!visible) {
      pod.coneMesh.visible = false;
      pod.subConeMesh.visible = false;
      return;
    }
    let elev = 0;
    let y = 0.08;
    if (isNav3D) {
      y = Math.max(0, lead.mesh.position.y - 0.9) + 0.08;
      elev = Math.round(y / 3.0);
    } else {
      const cell = this.grid.worldToGrid(lead.mesh.position);
      elev = this.grid.getElevation(cell.x, cell.y, surfId);
      y = this.grid.getElevationY(cell.x, cell.y, surfId) + 0.06;
    }

    const color = pod.state === 'ALERT' ? 0xef4444 : pod.state === 'SUSPICIOUS' ? 0xf59e0b : 0x38bdf8;
    pod.coneMesh.material.color.setHex(color);
    pod.coneMesh.material.opacity = pod.state === 'ALERT' ? 0.32 : pod.state === 'SUSPICIOUS' ? 0.28 : 0.18;
    pod.coneMesh.visible = true;
    pod.coneMesh.position.set(lead.mesh.position.x, y, lead.mesh.position.z);
    if (rebuildGeometry) {
      this._updateClippedConeGeometry(pod.coneMesh, lead.mesh.position, pod.patrolFacing, elev, surfId);
    }

    if (!isNav3D && elev > 0 && surfId === 'surface_0') {
      pod.subConeMesh.visible = true;
      pod.subConeMesh.material.color.setHex(color);
      pod.subConeMesh.position.set(lead.mesh.position.x, 0.06, lead.mesh.position.z);
      if (rebuildGeometry) {
        this._updateClippedConeGeometry(pod.subConeMesh, lead.mesh.position, pod.patrolFacing, 0, 'surface_0');
      }
    } else {
      pod.subConeMesh.visible = false;
    }
  }
}
