import * as THREE from 'three';

export const CoverType = Object.freeze({
  NONE: 0,
  HALF: 1, // +20% def, blocks flanking, allows LoS
  FULL: 2, // +40% def, blocks flanking, blocks LoS unless adjacent
  WALL: 3  // Indestructible full cover + blocks LoS
});

export const CARDINAL_DIRS = [
  { x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }
];

const ALL_DIRS = [
  ...CARDINAL_DIRS,
  { x: -1, y: -1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: 1, y: 1 }
];

export class GridManager {
  constructor(scene, width = 24, height = 24, tileSize = 2.0) {
    this.scene = scene;
    this.width = width;
    this.height = height;
    this.tileSize = tileSize;

    this.cells = [];
    this.activeBulwarks = []; // { x, y, turnsLeft, ownerId }
    this.activeRifts = new Map(); // riftId -> { id, cells, damage, source, visuals }

    this.geometryGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    this.scene.add(this.geometryGroup);
    this.scene.add(this.vfxGroup);

    this.floorMesh = null;

    this.initialize(width, height);
  }

  initialize(width = 24, height = 24) {
    this.width = width;
    this.height = height;
    this.activeBulwarks = [];
    this.activeRifts.clear();
    this._clearGroup(this.geometryGroup);
    this._clearGroup(this.vfxGroup);

    this.cells = Array.from({ length: width }, (_, x) =>
      Array.from({ length: height }, (_, y) => ({
        x, y, cover: CoverType.NONE, occupant: null, visual: null
      }))
    );

    this._buildFloorMesh();
  }

  inBounds(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  gridToWorld(x, y, yOffset = 0) {
    return new THREE.Vector3(
      (x + 0.5) * this.tileSize,
      yOffset,
      (y + 0.5) * this.tileSize
    );
  }

  worldToGrid(vec3) {
    return {
      x: Math.floor(vec3.x / this.tileSize),
      y: Math.floor(vec3.z / this.tileSize)
    };
  }

  isSolid(x, y) {
    if (!this.inBounds(x, y)) return true;
    const c = this.cells[x][y];
    return c.cover !== CoverType.NONE || c.occupant !== null;
  }

  setCover(x, y, coverType, spawnMesh = true) {
    if (!this.inBounds(x, y)) return;
    const cell = this.cells[x][y];
    if (cell.visual) {
      this.geometryGroup.remove(cell.visual);
      cell.visual = null;
    }
    cell.cover = coverType;
    if (spawnMesh && coverType !== CoverType.NONE) {
      cell.visual = this._spawnCoverMesh(x, y, coverType);
    }
  }

  setOccupant(x, y, unit) {
    if (!this.inBounds(x, y)) return;
    this.cells[x][y].occupant = unit;
  }

  getOccupant(x, y) {
    return this.inBounds(x, y) ? this.cells[x][y].occupant : null;
  }

  // --- A* Pathfinding (No Diagonal Corner-Cutting) ---
  getMovePath(start, goal, maxSteps = Infinity) {
    if (!this.inBounds(goal.x, goal.y) || this.isSolid(goal.x, goal.y)) return [];
    if (start.x === goal.x && start.y === goal.y) return [];

    const key = (p) => `${p.x},${p.y}`;
    const open = [{ ...start, g: 0, f: Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y) }];
    const cameFrom = new Map();
    const gScore = new Map([[key(start), 0]]);

    while (open.length > 0) {
      open.sort((a, b) => a.f - b.f);
      const curr = open.shift();
      if (curr.x === goal.x && curr.y === goal.y) {
        const path = [];
        let node = curr;
        while (node) {
          path.unshift({ x: node.x, y: node.y });
          node = cameFrom.get(key(node));
        }
        return path.length - 1 <= maxSteps ? path : [];
      }

      for (const dir of ALL_DIRS) {
        const nx = curr.x + dir.x;
        const ny = curr.y + dir.y;
        if (!this.inBounds(nx, ny)) continue;
        if (this.isSolid(nx, ny) && !(nx === goal.x && ny === goal.y)) continue;

        // Prevent diagonal clipping past corners
        if (dir.x !== 0 && dir.y !== 0) {
          if (this.isSolid(curr.x + dir.x, curr.y) || this.isSolid(curr.x, curr.y + dir.y)) {
            continue;
          }
        }

        const tentativeG = curr.g + 1;
        const nk = `${nx},${ny}`;
        if (tentativeG < (gScore.get(nk) ?? Infinity)) {
          cameFrom.set(nk, curr);
          gScore.set(nk, tentativeG);
          const h = Math.abs(goal.x - nx) + Math.abs(goal.y - ny);
          open.push({ x: nx, y: ny, g: tentativeG, f: tentativeG + h });
        }
      }
    }
    return [];
  }

  getReachableCells(origin, moveRange) {
    const reachable = [];
    const visited = new Map([[`${origin.x},${origin.y}`, 0]]);
    const queue = [origin];

    while (queue.length > 0) {
      const curr = queue.shift();
      const dist = visited.get(`${curr.x},${curr.y}`);
      if (dist >= moveRange) continue;

      for (const dir of CARDINAL_DIRS) {
        const nx = curr.x + dir.x;
        const ny = curr.y + dir.y;
        const k = `${nx},${ny}`;
        if (!this.inBounds(nx, ny) || visited.has(k) || this.isSolid(nx, ny)) continue;
        visited.set(k, dist + 1);
        reachable.push({ x: nx, y: ny, dist: dist + 1 });
        queue.push({ x: nx, y: ny });
      }
    }
    return reachable;
  }

  // --- Cover, Flanking & Bresenham LoS ---
  getBestAdjacentCover(x, y) {
    let best = CoverType.NONE;
    for (const dir of CARDINAL_DIRS) {
      const nx = x + dir.x;
      const ny = y + dir.y;
      if (!this.inBounds(nx, ny)) continue;
      const c = this.cells[nx][ny].cover;
      if (c === CoverType.NONE) continue;
      const eff = c === CoverType.WALL ? CoverType.FULL : c;
      if (eff > best) best = eff;
    }
    return best;
  }

  getCoverAgainst(attacker, defender) {
    const dx = attacker.x - defender.x;
    const dy = attacker.y - defender.y;
    if (dx * dx + dy * dy <= 1) return CoverType.NONE; // Melee ignores cover

    let best = CoverType.NONE;
    for (const dir of CARDINAL_DIRS) {
      const nx = defender.x + dir.x;
      const ny = defender.y + dir.y;
      if (!this.inBounds(nx, ny)) continue;
      const c = this.cells[nx][ny].cover;
      if (c === CoverType.NONE) continue;

      if (dx * dir.x + dy * dir.y > 0) {
        const eff = c === CoverType.WALL ? CoverType.FULL : c;
        if (eff > best) best = eff;
      }
    }
    return best;
  }

  isFlanked(attacker, defender) {
    return this.getCoverAgainst(attacker, defender) === CoverType.NONE;
  }

  getCoverDefenseBonus(cover) {
    if (cover === CoverType.HALF) return 20;
    if (cover === CoverType.FULL || cover === CoverType.WALL) return 40;
    return 0;
  }

  hasLineOfSight(a, b) {
    const line = this._bresenham(a, b);
    if (line.length <= 2) return true;

    for (let i = 1; i < line.length - 1; i++) {
      const c = line[i];
      const cover = this.cells[c.x][c.y].cover;
      if (cover === CoverType.WALL) return false;
      if (cover === CoverType.FULL) {
        const adjStart = Math.abs(c.x - a.x) + Math.abs(c.y - a.y) === 1;
        const adjEnd = Math.abs(c.x - b.x) + Math.abs(c.y - b.y) === 1;
        if (!adjStart && !adjEnd) return false;
      }
    }
    return true;
  }

  // --- Knockback (Shield Bash & Gale Surge) ---
  resolveKnockback(targetCell, pushDir) {
    const stepX = Math.sign(pushDir.x);
    const stepY = Math.sign(pushDir.y);
    const dest = { x: targetCell.x + stepX, y: targetCell.y + stepY };

    if (!this.inBounds(dest.x, dest.y) || this.isSolid(dest.x, dest.y)) {
      return { moved: false, newCell: targetCell, hitObstacle: true };
    }

    const unit = this.getOccupant(targetCell.x, targetCell.y);
    if (unit) {
      this.setOccupant(targetCell.x, targetCell.y, null);
      this.setOccupant(dest.x, dest.y, unit);
    }
    return { moved: true, newCell: dest, hitObstacle: false };
  }

  // --- Cell Mutations: Ferric Bulwark & Telegraphed Rift ---
  spawnFerricBulwark(x, y, ownerId, durationTurns = 3) {
    if (this.isSolid(x, y)) return false;
    this.setCover(x, y, CoverType.HALF, false);

    const group = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x598cb8,
      metalness: 0.78,
      roughness: 0.25
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.95,
      transparent: true,
      opacity: 0.85,
      roughness: 0.15
    });

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(this.tileSize * 0.88, 0.24, this.tileSize * 0.45),
      frameMat
    );
    base.position.y = 0.12;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const core = new THREE.Mesh(
      new THREE.BoxGeometry(this.tileSize * 0.78, 0.72, this.tileSize * 0.16),
      coreMat
    );
    core.position.y = 0.6;
    core.castShadow = true;
    group.add(core);

    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(this.tileSize * 0.88, 0.12, this.tileSize * 0.26),
      frameMat
    );
    topRail.position.y = 0.98;
    topRail.castShadow = true;
    group.add(topRail);

    group.position.copy(this.gridToWorld(x, y, 0));
    this.geometryGroup.add(group);
    this.cells[x][y].visual = group;

    this.activeBulwarks.push({ x, y, ownerId, turnsLeft: durationTurns });
    return true;
  }

  tickBulwarksForOwner(ownerId) {
    for (let i = this.activeBulwarks.length - 1; i >= 0; i--) {
      if (this.activeBulwarks[i].ownerId !== ownerId) continue;
      this.activeBulwarks[i].turnsLeft -= 1;
      if (this.activeBulwarks[i].turnsLeft <= 0) {
        const { x, y } = this.activeBulwarks[i];
        this.activeBulwarks.splice(i, 1);
        if (this.cells[x][y].cover === CoverType.HALF) {
          this.setCover(x, y, CoverType.NONE);
        }
      }
    }
  }

  createTelegraphedRift(riftId, center, radius = 1, damage = 6, source = null) {
    const affected = [];
    const visuals = [];
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        const x = center.x + dx;
        const y = center.y + dy;
        if (!this.inBounds(x, y) || this.cells[x][y].cover === CoverType.WALL) continue;
        affected.push({ x, y });
        visuals.push(this._spawnRiftWarning(x, y));
      }
    }
    this.activeRifts.set(riftId, { id: riftId, center: { ...center }, cells: affected, damage, source, visuals });
    return affected;
  }

  isInRift(x, y) {
    for (const rift of this.activeRifts.values()) {
      if (rift.cells.some((c) => c.x === x && c.y === y)) return true;
    }
    return false;
  }

  detonateRift(riftId) {
    const rift = this.activeRifts.get(riftId);
    if (!rift) return [];
    this.activeRifts.delete(riftId);

    for (const v of rift.visuals) this.vfxGroup.remove(v);

    const hits = [];
    for (const { x, y } of rift.cells) {
      const cov = this.cells[x][y].cover;
      if (cov === CoverType.HALF || cov === CoverType.FULL) {
        this.destroyCoverAt(x, y);
      }
      const occupant = this.getOccupant(x, y);
      if (occupant) {
        hits.push({ unit: occupant, cell: { x, y }, damage: rift.damage, source: rift.source });
      }
    }
    return hits;
  }

  destroyCoverAt(x, y) {
    if (!this.inBounds(x, y)) return;
    const cov = this.cells[x][y].cover;
    if (cov === CoverType.NONE || cov === CoverType.WALL) return;
    this.activeBulwarks = this.activeBulwarks.filter((b) => !(b.x === x && b.y === y));
    this.setCover(x, y, CoverType.NONE);
  }

  updateVfx(elapsed) {
    const pulse = 0.34 + Math.sin(elapsed * 4.5) * 0.14;
    for (const rift of this.activeRifts.values()) {
      for (const group of rift.visuals) {
        const fill = group.children[0];
        if (fill?.material) fill.material.opacity = pulse;
      }
    }
  }

  // --- Helpers & Greybox Meshes ---
  _bresenham(a, b) {
    const pts = [];
    let x0 = a.x, y0 = a.y;
    const dx = Math.abs(b.x - x0), dy = -Math.abs(b.y - y0);
    const sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1;
    let err = dx + dy;
    while (true) {
      pts.push({ x: x0, y: y0 });
      if (x0 === b.x && y0 === b.y) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return pts;
  }

  _buildFloorMesh() {
    const geo = new THREE.BoxGeometry(this.width * this.tileSize, 0.2, this.height * this.tileSize);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x222630,
      roughness: 0.88,
      metalness: 0.12
    });
    const floor = new THREE.Mesh(geo, mat);
    floor.position.set(this.width * this.tileSize * 0.5, -0.1, this.height * this.tileSize * 0.5);
    floor.receiveShadow = true;
    floor.name = 'TacticalFloor';
    this.floorMesh = floor;
    this.geometryGroup.add(floor);

    const gridHelper = new THREE.GridHelper(
      this.width * this.tileSize, this.width, 0x3b4454, 0x2d3340
    );
    gridHelper.position.set(this.width * this.tileSize * 0.5, 0.01, this.height * this.tileSize * 0.5);
    this.geometryGroup.add(gridHelper);
  }

  _spawnCoverMesh(x, y, coverType) {
    if (coverType === CoverType.HALF) {
      const height = 0.88;
      const geo = new THREE.BoxGeometry(this.tileSize * 0.88, height, this.tileSize * 0.62);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x8c8573,
        roughness: 0.78,
        metalness: 0.08
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(this.gridToWorld(x, y, height * 0.5));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.geometryGroup.add(mesh);
      return mesh;
    }

    if (coverType === CoverType.FULL) {
      const height = 2.05;
      const group = new THREE.Group();
      const pillarMat = new THREE.MeshStandardMaterial({
        color: 0x5c5852,
        roughness: 0.72,
        metalness: 0.12
      });
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(this.tileSize * 0.86, 0.22, this.tileSize * 0.86),
        pillarMat
      );
      plinth.position.y = 0.11;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);

      const shaft = new THREE.Mesh(
        new THREE.BoxGeometry(this.tileSize * 0.72, height - 0.34, this.tileSize * 0.72),
        pillarMat
      );
      shaft.position.y = 0.22 + (height - 0.34) * 0.5;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      group.add(shaft);

      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(this.tileSize * 0.84, 0.14, this.tileSize * 0.84),
        pillarMat
      );
      cap.position.y = height - 0.07;
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);

      group.position.copy(this.gridToWorld(x, y, 0));
      this.geometryGroup.add(group);
      return group;
    }

    // Perimeter / interior WALL
    const height = 2.6;
    const geo = new THREE.BoxGeometry(this.tileSize * 0.96, height, this.tileSize * 0.96);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x333742,
      roughness: 0.82,
      metalness: 0.15
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(this.gridToWorld(x, y, height * 0.5));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.geometryGroup.add(mesh);
    return mesh;
  }

  _spawnRiftWarning(x, y) {
    const group = new THREE.Group();
    const fillGeo = new THREE.PlaneGeometry(this.tileSize * 0.9, this.tileSize * 0.9);
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xd926f2, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false
    });
    const plane = new THREE.Mesh(fillGeo, fillMat);
    plane.rotation.x = -Math.PI / 2;
    group.add(plane);

    const edges = new THREE.EdgesGeometry(fillGeo);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xf472ff });
    const border = new THREE.LineSegments(edges, lineMat);
    border.rotation.x = -Math.PI / 2;
    border.position.y = 0.005;
    group.add(border);

    group.position.copy(this.gridToWorld(x, y, 0.055));
    this.vfxGroup.add(group);
    return group;
  }

  _clearGroup(group) {
    while (group.children.length > 0) group.remove(group.children[0]);
  }
}
