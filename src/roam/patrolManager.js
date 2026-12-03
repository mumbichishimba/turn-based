import * as THREE from 'three';
import { CARDINAL_DIRS, CoverType } from '../battle/gridManager.js';
import { updateSmoothHeading, updateFormationFollowers, getPodFormation } from '../battle/formationHelper.js';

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
  if (dx * dx + dy * dy < 0.25) return { visible: true, fillSeconds };

  const toPlayer = _v2A.set(dx, dy).normalize();
  const facing = _v2B.set(patrolFacing.x, patrolFacing.z);
  if (facing.lengthSq() < 0.001) facing.set(0, 1);
  else facing.normalize();

  const angle = Math.acos(THREE.MathUtils.clamp(facing.dot(toPlayer), -1, 1));
  if (angle > halfAngleRad) return { visible: false, fillSeconds };

  if (!grid.hasLineOfSight(eCell, pCell)) return { visible: false, fillSeconds };
  return { visible: true, fillSeconds };
}

export class PatrolManager {
  constructor(grid, scene) {
    this.grid = grid;
    this.scene = scene;
    this.pods = [];
    this._visionAccum = 0;
    this.visualGroup = new THREE.Group();
    this.scene.add(this.visualGroup);
  }

  initPods(pods) {
    this.clearVisuals();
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
          ? new THREE.Vector3(waypoints[1].x - waypoints[0].x, 0, waypoints[1].y - waypoints[0].y).normalize()
          : new THREE.Vector3(0, 0, 1);

      const homeWp = waypoints[0] || lead.gridPos;
      const homeCenter = this.grid.gridToWorld(homeWp.x, homeWp.y, 0.9, lead.surfaceId || 'surface_0');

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
        isPointInFront: (pt) => {
          const toPt = _v3Tmp.set(pt.x - lead.mesh.position.x, 0, pt.z - lead.mesh.position.z);
          if (toPt.lengthSq() < 0.01) return true;
          toPt.normalize();
          return toPt.dot(podObj.patrolFacing) > 0.2;
        }
      };
      return podObj;
    });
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
        const uc = this.grid.worldToGrid(u.mesh.position);
        u.setVisibleInFoW(this.grid.isCellVisible(uc.x, uc.y));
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
          const rateMult = isSprinting ? 2.0 : 1.0;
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

      if (pod.state === 'PATROL') {
        this._stepPatrol(pod, lead, dt);
      } else if (pod.state === 'ALERT' && pod.lastSeenPos) {
        this._stepChase(pod, lead, dt);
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
    const speed = 3.2 * this.grid.tileSize;
    if (dist < 0.25) return;

    const step = speed * dt;
    const dirX = dx / dist;
    const dirZ = dz / dist;
    pod.patrolFacing.set(dirX, 0, dirZ);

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
    const elev = this.grid.getElevation(origin.x, origin.y);
    const pts = [{ ...origin }];
    const dirs = [...CARDINAL_DIRS].sort(() => Math.random() - 0.5);
    for (const d of dirs) {
      const dist = 2 + Math.floor(Math.random() * 2);
      const nx = origin.x + d.x * dist;
      const ny = origin.y + d.y * dist;
      if (
        this.grid.inBounds(nx, ny) &&
        !this.grid.cells[nx][ny].isVoid &&
        this.grid.cells[nx][ny].cover === 0 &&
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
    const tileSize = this.grid.tileSize;
    const stepTiles = 0.35;
    const baseAngle = Math.atan2(facing.z, facing.x);
    const halfAngle = angleRad * 0.5;
    const posAttr = mesh.geometry.getAttribute('position');
    const arr = posAttr.array;

    arr[0] = 0;
    arr[1] = 0;
    arr[2] = 0;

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
    const surfId = lead.surfaceId || 'surface_0';
    const cell = this.grid.worldToGrid(lead.mesh.position);
    if (!this.grid.isCellVisible(cell.x, cell.y, surfId)) {
      pod.coneMesh.visible = false;
      pod.subConeMesh.visible = false;
      return;
    }
    const elev = this.grid.getElevation(cell.x, cell.y, surfId);
    const y = this.grid.getElevationY(cell.x, cell.y, surfId) + 0.06;

    const color = pod.state === 'ALERT' ? 0xef4444 : pod.state === 'SUSPICIOUS' ? 0xfacc15 : 0xf59e0b;
    pod.coneMesh.material.color.setHex(color);
    pod.coneMesh.visible = true;
    pod.coneMesh.position.set(lead.mesh.position.x, y, lead.mesh.position.z);
    if (rebuildGeometry) {
      this._updateClippedConeGeometry(pod.coneMesh, lead.mesh.position, pod.patrolFacing, elev, surfId);
    }

    if (elev > 0 && surfId === 'surface_0') {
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
