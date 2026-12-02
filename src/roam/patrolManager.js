import * as THREE from 'three';
import { CARDINAL_DIRS, ELEVATION_HEIGHT } from '../battle/gridManager.js';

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
  const eElev = grid.getElevation(eCell.x, eCell.y);
  const pElev = grid.getElevation(pCell.x, pCell.y);

  const dx = pCell.x - eCell.x;
  const dy = pCell.y - eCell.y;
  const distTiles = Math.hypot(dx, dy);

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

  if (distTiles > maxRange) return { visible: false, fillSeconds };
  if (distTiles < 0.5) return { visible: true, fillSeconds };

  const toPlayer = new THREE.Vector2(dx, dy).normalize();
  const facing = new THREE.Vector2(patrolFacing.x, patrolFacing.z);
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
    this.visualGroup = new THREE.Group();
    this.scene.add(this.visualGroup);
  }

  initPods(pods) {
    this.clearVisuals();
    this.pods = pods.map((pod) => {
      const lead = pod.enemies[0];
      const waypoints = this._buildPatrolWaypoints(lead.gridPos);
      const cone = this._createVisionCone(7, 70);
      this.visualGroup.add(cone);

      const subCone = this._createVisionCone(9, 80, 0.12);
      subCone.visible = false;
      this.visualGroup.add(subCone);

      return {
        id: pod.id,
        units: pod.enemies,
        defeated: false,
        inCombat: false,
        state: 'PATROL', // 'PATROL' | 'SUSPICIOUS' | 'ALERT'
        alertMeter: 0,
        waypoints,
        wpIndex: 0,
        pauseTimer: 0.6,
        patrolFacing: new THREE.Vector3(0, 0, 1),
        lastSeenPos: null,
        coneMesh: cone,
        subConeMesh: subCone,
        isPointInFront: (pt) => {
          const toPt = new THREE.Vector3(pt.x - lead.mesh.position.x, 0, pt.z - lead.mesh.position.z);
          if (toPt.lengthSq() < 0.01) return true;
          toPt.normalize();
          return toPt.dot(this._getPodFacing(pod.id)) > 0.2;
        }
      };
    });
  }

  _getPodFacing(podId) {
    return this.pods.find((p) => p.id === podId)?.patrolFacing ?? new THREE.Vector3(0, 0, 1);
  }

  clearVisuals() {
    while (this.visualGroup.children.length > 0) {
      this.visualGroup.remove(this.visualGroup.children[0]);
    }
  }

  setVisible(visible) {
    this.visualGroup.visible = visible;
  }

  update(dt, leader, leaderFacing, onEncounter) {
    if (!leader || leader.isDead()) return;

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

      // Ensure pod units are visible during free roam
      for (const u of pod.units) {
        if (!u.isDead()) u.setVisibleInFoW(true);
      }

      const vision = canEnemySeePlayer(lead, leader, this.grid, pod.patrolFacing);
      if (vision.visible) {
        pod.lastSeenPos = leader.mesh.position.clone();
        pod.alertMeter = Math.min(1, pod.alertMeter + dt / vision.fillSeconds);
        pod.state = pod.alertMeter >= 1 ? 'ALERT' : 'SUSPICIOUS';
        // Turn toward player
        const dir = new THREE.Vector3(
          leader.mesh.position.x - lead.mesh.position.x,
          0,
          leader.mesh.position.z - lead.mesh.position.z
        );
        if (dir.lengthSq() > 0.01) pod.patrolFacing.copy(dir.normalize());
      } else {
        pod.alertMeter = Math.max(0, pod.alertMeter - dt * 0.5);
        if (pod.alertMeter <= 0) pod.state = 'PATROL';
        else if (pod.state === 'ALERT' && pod.lastSeenPos) {
          // Keep chasing last seen pos until reached or decayed
        }
      }

      // Movement by state
      if (pod.state === 'PATROL') {
        this._stepPatrol(pod, lead, dt);
      } else if (pod.state === 'ALERT' && pod.lastSeenPos) {
        this._stepChase(pod, lead, dt);
      }

      // Followers in pod trail behind lead
      for (let i = 1; i < pod.units.length; i++) {
        const u = pod.units[i];
        if (u.isDead()) continue;
        const offset = pod.patrolFacing.clone().multiplyScalar(-1.4 * i);
        const desired = new THREE.Vector3(lead.mesh.position.x + offset.x, lead.mesh.position.y, lead.mesh.position.z + offset.z);
        const c = this.grid.worldToGrid(desired);
        if (this.grid.inBounds(c.x, c.y) && !this.grid.cells[c.x][c.y].isVoid && this.grid.cells[c.x][c.y].cover === 0) {
          u.mesh.position.lerp(desired, Math.min(1, dt * 4.5));
        }
      }

      this._updateConeVisual(pod, lead);

      // Check contact trigger (within 1.4 tiles)
      const distToLeader = Math.hypot(
        lead.mesh.position.x - leader.mesh.position.x,
        lead.mesh.position.z - leader.mesh.position.z
      );
      if (distToLeader <= 1.4 * this.grid.tileSize && (pod.state === 'ALERT' || vision.visible)) {
        const toLead = new THREE.Vector3(
          lead.mesh.position.x - leader.mesh.position.x,
          0,
          lead.mesh.position.z - leader.mesh.position.z
        ).normalize();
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

  _stepPatrol(pod, lead, dt) {
    if (pod.waypoints.length < 2) return;
    if (pod.pauseTimer > 0) {
      pod.pauseTimer -= dt;
      return;
    }

    const wp = pod.waypoints[pod.wpIndex];
    const targetWorld = this.grid.gridToWorld(wp.x, wp.y, 0.9);
    const delta = new THREE.Vector3(targetWorld.x - lead.mesh.position.x, 0, targetWorld.z - lead.mesh.position.z);
    const dist = delta.length();
    const speed = 1.2 * this.grid.tileSize;

    if (dist <= speed * dt) {
      lead.mesh.position.copy(targetWorld);
      pod.wpIndex = (pod.wpIndex + 1) % pod.waypoints.length;
      pod.pauseTimer = 1.5;
    } else {
      delta.normalize();
      pod.patrolFacing.copy(delta);
      lead.mesh.position.x += delta.x * speed * dt;
      lead.mesh.position.z += delta.z * speed * dt;
      lead.mesh.position.y = targetWorld.y;
    }
  }

  _stepChase(pod, lead, dt) {
    const target = pod.lastSeenPos;
    const delta = new THREE.Vector3(target.x - lead.mesh.position.x, 0, target.z - lead.mesh.position.z);
    const dist = delta.length();
    const speed = 3.2 * this.grid.tileSize;
    if (dist < 0.25) return;

    delta.normalize();
    pod.patrolFacing.copy(delta);
    const nextPos = new THREE.Vector3(
      lead.mesh.position.x + delta.x * speed * dt,
      lead.mesh.position.y,
      lead.mesh.position.z + delta.z * speed * dt
    );
    const c = this.grid.worldToGrid(nextPos);
    if (this.grid.inBounds(c.x, c.y) && !this.grid.cells[c.x][c.y].isVoid && this.grid.cells[c.x][c.y].cover === 0) {
      lead.mesh.position.x = nextPos.x;
      lead.mesh.position.z = nextPos.z;
      lead.mesh.position.y = this.grid.getElevationY(c.x, c.y) + 0.9;
    }
  }

  _buildPatrolWaypoints(origin) {
    const elev = this.grid.getElevation(origin.x, origin.y);
    const pts = [{ ...origin }];
    for (const d of CARDINAL_DIRS) {
      const nx = origin.x + d.x * 2;
      const ny = origin.y + d.y * 2;
      if (
        this.grid.inBounds(nx, ny) &&
        !this.grid.cells[nx][ny].isVoid &&
        this.grid.cells[nx][ny].cover === 0 &&
        this.grid.getElevation(nx, ny) === elev
      ) {
        pts.push({ x: nx, y: ny });
        if (pts.length >= 3) break;
      }
    }
    return pts;
  }

  _createVisionCone(rangeTiles, angleDeg, opacity = 0.22) {
    const radius = rangeTiles * this.grid.tileSize;
    const angleRad = THREE.MathUtils.degToRad(angleDeg);
    const geo = new THREE.CircleGeometry(radius, 24, -angleRad / 2, angleRad);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    return new THREE.Mesh(geo, mat);
  }

  _updateConeVisual(pod, lead) {
    const cell = this.grid.worldToGrid(lead.mesh.position);
    const elev = this.grid.getElevation(cell.x, cell.y);
    const y = elev * ELEVATION_HEIGHT + 0.06;

    const color = pod.state === 'ALERT' ? 0xef4444 : pod.state === 'SUSPICIOUS' ? 0xfacc15 : 0xf59e0b;
    pod.coneMesh.material.color.setHex(color);
    pod.coneMesh.visible = true;
    pod.coneMesh.position.set(lead.mesh.position.x, y, lead.mesh.position.z);
    pod.coneMesh.rotation.y = Math.atan2(-pod.patrolFacing.z, pod.patrolFacing.x);

    if (elev > 0) {
      pod.subConeMesh.visible = true;
      pod.subConeMesh.material.color.setHex(color);
      pod.subConeMesh.position.set(lead.mesh.position.x, 0.06, lead.mesh.position.z);
      pod.subConeMesh.rotation.y = pod.coneMesh.rotation.y;
    } else {
      pod.subConeMesh.visible = false;
    }
  }
}
