import * as THREE from 'three';
import { disposeGroup, sharedAssets } from '../scene/assetCache.js';
import { ENV_TEXTURES, ENV_MATS, createRisingMistField } from '../scene/proceduralMaterials.js';
import { SurfaceRegistry, surfaceCellKey, STOREY_HEIGHT } from '../dungeon/navigation/surfaceRegistry.js';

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

export const ELEVATION_HEIGHT = STOREY_HEIGHT;

export const VisibilityState = Object.freeze({
  UNSEEN: 0,
  EXPLORED: 1,
  VISIBLE: 2
});

export function isVisibleBorderWall(tiles, x, y, width, height) {
  if (tiles[y][x].cover !== CoverType.WALL) return false;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (tiles[ny][nx].cover !== CoverType.WALL) {
        return true;
      }
    }
  }
  return false;
}

const _dummy = new THREE.Object3D();

export class GridManager {
  constructor(scene, width = 24, height = 24, tileSize = 2.0) {
    this.scene = scene;
    this.width = width;
    this.height = height;
    this.tileSize = tileSize;

    this.cells = [];
    this.activeBulwarks = []; // { x, y, turnsLeft, ownerId }
    this.activeRifts = new Map(); // riftId -> { id, center, cells, damage, source, visuals }

    this.geometryGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    this.scene.add(this.geometryGroup);
    this.scene.add(this.vfxGroup);

    this.floorMesh = null;
    this.walkableMeshes = [];
    this.floorInstanced = null;
    this.fogInstanced = null;
    this.fogUnseenInstanced = null;
    this.fogExploredInstanced = null;
    this.platformInstanced = null;
    this.bridgeInstanced = null;
    this.coverInstanced = { half: null, full: null, wall: null };
    this.abyssPlane = null;
    this.animatedProps = [];
    this.cutawayGroups = [];
    this.fogEnabled = true;
    this.surfaceRegistry = new SurfaceRegistry(tileSize);

    this.initialize(width, height);
  }

  initialize(width = 24, height = 24) {
    this.width = width;
    this.height = height;
    this.activeBulwarks = [];
    this.activeRifts.clear();
    this.walkableMeshes = [];
    this.cutawayGroups = [];
    this.floorInstanced = null;
    this.fogInstanced = null;
    this.fogUnseenInstanced = null;
    this.fogExploredInstanced = null;
    this._lastFogVis = null;
    this.platformInstanced = null;
    this.bridgeInstanced = null;
    this.cliffRockInstanced = null;
    this.bridgePierInstanced = null;
    this.coverInstanced = { half: null, full: null, wall: null };
    this.abyssPlane = null;
    this.abyssMistPlane = null;
    this.cliffsideMode = false;
    this.animatedProps = [];
    this._clearGroup(this.geometryGroup);
    this._clearGroup(this.vfxGroup);

    if (!this.surfaceRegistry) this.surfaceRegistry = new SurfaceRegistry(this.tileSize);
    this.surfaceRegistry.clear();
    const baseSurf = this.surfaceRegistry.registerSurface({
      id: 'surface_0',
      roomId: -1,
      elevation: 0,
      worldY: 0,
      bounds: { x: 0, y: 0, w: width, h: height },
      surfaceType: 'floor'
    });

    this.activeBounds = { minX: 0, maxX: width - 1, minY: 0, maxY: height - 1 };
    this._visibleBaseCells = [];
    this._roomCells = new Map();
    this._fogCells = [];
    this._fogIndex = null;
    this._lastFogVis = null;
    this.cells = Array.from({ length: width }, (_, x) =>
      Array.from({ length: height }, (_, y) => ({
        x, y, cover: CoverType.NONE, occupant: null, visual: null,
        elevation: 0, worldY: 0, surfaceId: 'surface_0',
        isStair: false, stairDir: null, ladderTo: null,
        isBridge: false, isFragileBridge: false, bridgeIntact: true,
        isVoid: false, visibility: VisibilityState.UNSEEN, roomId: -1,
        role: null, portalId: null, terrain: null
      }))
    );
    this.surfaceRegistry.attachBaseGrid(this.cells, width, height, baseSurf);

    this._buildFloorCollider();
  }

  inBounds(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  _hasNonWallNeighbor8(x, y) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
          const n = this.cells[nx][ny];
          if (n && !n.isVoid && n.cover !== CoverType.WALL) return true;
        }
      }
    }
    return false;
  }

  clearAllOccupants() {
    for (let x = 0; x < this.width; x++) {
      const col = this.cells[x];
      if (!col) continue;
      for (let y = 0; y < this.height; y++) {
        if (col[y]) col[y].occupant = null;
      }
    }
    if (this.surfaceRegistry?.surfaces) {
      for (const surf of this.surfaceRegistry.surfaces.values()) {
        if (surf.id === 'surface_0') continue;
        for (const cell of surf.cells.values()) cell.occupant = null;
      }
    }
  }

  getTile(x, y) {
    return this.inBounds(x, y) ? this.cells[x][y] : null;
  }

  getCell(x, y, surfaceId = null) {
    if (surfaceId && surfaceId !== 'surface_0') {
      return this.surfaceRegistry.getCell(x, y, surfaceId);
    }
    return this.getTile(x, y);
  }

  getElevation(x, y, surfaceId = null) {
    if (surfaceId && surfaceId !== 'surface_0') {
      return this.surfaceRegistry.getCell(x, y, surfaceId)?.elevation ?? 0;
    }
    return this.inBounds(x, y) ? this.cells[x][y].elevation : 0;
  }

  getElevationY(x, y, surfaceId = null) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (surfaceId && surfaceId !== 'surface_0') {
      const cell = this.surfaceRegistry.getCell(ix, iy, surfaceId);
      if (!cell) return 0;
      if (cell.isStair) return cell.worldY + ELEVATION_HEIGHT * 0.5;
      return cell.worldY;
    }
    if (!this.inBounds(ix, iy)) return 0;
    const cell = this.cells[ix]?.[iy];
    if (!cell) return 0;
    if (cell.isStair) return (cell.elevation + 0.5) * ELEVATION_HEIGHT;
    return cell.elevation * ELEVATION_HEIGHT;
  }

  gridToWorld(x, y, yOffset = 0, surfaceId = null) {
    return new THREE.Vector3(
      (x + 0.5) * this.tileSize,
      this.getElevationY(x, y, surfaceId) + yOffset,
      (y + 0.5) * this.tileSize
    );
  }

  worldToGrid(vec3, out = null) {
    const x = Math.floor(vec3.x / this.tileSize);
    const y = Math.floor(vec3.z / this.tileSize);
    if (out) {
      out.x = x;
      out.y = y;
      return out;
    }
    return { x, y };
  }

  shatterCoverAt(x, y, surfaceId = null) {
    const cell = this.getCell(x, y, surfaceId);
    if (!cell || cell.cover !== CoverType.FULL) return false;
    cell.cover = CoverType.HALF;
    if (this.coverInstanced.half) {
      this._rebuildCoverInstances();
    }
    return true;
  }

  collapseBridgeAt(x, y) {
    if (!this.inBounds(x, y)) return null;
    const cell = this.cells[x][y];
    if (!cell.isBridge || !cell.isFragileBridge || !cell.bridgeIntact) return null;
    const oldElev = cell.elevation;
    const underElev = cell.underElevation ?? 0;
    const underIsVoid = Boolean(cell.underIsVoid);
    cell.bridgeIntact = false;
    cell.isBridge = false;
    cell.elevation = underElev;
    if (underIsVoid) {
      cell.isVoid = true;
      cell.cover = CoverType.WALL;
    } else {
      cell.cover = CoverType.NONE;
    }
    this._rebuildPlatformInstances();
    return {
      occupant: cell.occupant,
      dropTiers: Math.max(1, oldElev - underElev),
      underElev,
      underIsVoid
    };
  }

  isSolid(x, y, surfaceId = null) {
    const c = this.getCell(x, y, surfaceId);
    if (!c) return true;
    return c.isVoid || c.cover !== CoverType.NONE || c.occupant !== null;
  }

  setVoid(x, y, isVoid = true) {
    if (!this.inBounds(x, y)) return;
    this.cells[x][y].isVoid = isVoid;
    if (isVoid) {
      this.cells[x][y].elevation = 0;
      this.cells[x][y].isStair = false;
      this.cells[x][y].cover = CoverType.NONE;
    }
  }

  setCover(x, y, coverType, spawnMesh = true) {
    if (!this.inBounds(x, y)) return;
    const cell = this.cells[x][y];
    if (cell.visual) {
      this.geometryGroup.remove(cell.visual);
      cell.visual = null;
    }
    cell.cover = coverType;
    if (spawnMesh && this.coverInstanced.half) {
      this._rebuildCoverInstances();
    }
  }

  setOccupant(x, y, unit, surfaceId = null) {
    const c = this.getCell(x, y, surfaceId);
    if (c) c.occupant = unit;
  }

  getOccupant(x, y, surfaceId = null) {
    return this.getCell(x, y, surfaceId)?.occupant ?? null;
  }

  setElevation(x, y, elevation = 1, spawnMesh = true) {
    if (!this.inBounds(x, y)) return;
    const cell = this.cells[x][y];
    cell.elevation = elevation;
    cell.isStair = false;
    cell.stairDir = null;
    if (spawnMesh && this.platformInstanced) {
      this._rebuildPlatformInstances();
    }
  }

  setStair(x, y, dir, spawnMesh = true, baseElevation = 0, stairColor = 0x94a3b8) {
    if (!this.inBounds(x, y)) return;
    const cell = this.cells[x][y];
    cell.elevation = baseElevation;
    cell.isStair = true;
    cell.stairDir = { ...dir }; // points toward upper elevation
    if (spawnMesh) {
      this._spawnStairMesh(x, y, dir, baseElevation, stairColor);
    }
  }

  setLadder(x1, y1, x2, y2, spawnMesh = true) {
    if (!this.inBounds(x1, y1) || !this.inBounds(x2, y2)) return;
    this.cells[x1][y1].ladderTo = { x: x2, y: y2 };
    this.cells[x2][y2].ladderTo = { x: x1, y: y1 };
    if (spawnMesh) {
      const lower = this.cells[x1][y1].elevation < this.cells[x2][y2].elevation ? { x: x1, y: y1 } : { x: x2, y: y2 };
      const upper = lower.x === x1 && lower.y === y1 ? { x: x2, y: y2 } : { x: x1, y: y1 };
      this._spawnLadderMesh(lower, upper);
    }
  }

  canStep(ax, ay, bx, by) {
    if (!this.inBounds(ax, ay) || !this.inBounds(bx, by)) return false;
    const a = this.cells[ax][ay];
    const b = this.cells[bx][by];
    if (a.ladderTo && a.ladderTo.x === bx && a.ladderTo.y === by) return true;
    if (a.isStair || b.isStair) return Math.abs(a.elevation - b.elevation) <= 1;
    return a.elevation === b.elevation;
  }

  canMoveWorldPos(fromPos, toPos, unit = null, radius = this.tileSize * 0.24) {
    const fromCell = this.worldToGrid(fromPos);
    const toCell = this.worldToGrid(toPos);
    const curSurf = unit?.surfaceId || 'surface_0';
    const targetCell = this.getCell(toCell.x, toCell.y, curSurf);

    let switchedSurface = false;
    if (fromCell.x !== toCell.x || fromCell.y !== toCell.y) {
      const conns = this.surfaceRegistry.getConnectorsFrom(fromCell.x, fromCell.y, curSurf);
      for (const c of conns) {
        if (c.toCell.x === toCell.x && c.toCell.y === toCell.y && !this.isSolid(toCell.x, toCell.y, c.toSurfaceId)) {
          if (unit) unit.surfaceId = c.toSurfaceId;
          switchedSurface = true;
          break;
        }
      }
      if (!switchedSurface) {
        if (targetCell && !targetCell.isVoid && targetCell.cover === CoverType.NONE) {
          if (curSurf === 'surface_0' && !this.canStep(fromCell.x, fromCell.y, toCell.x, toCell.y)) {
            return false;
          }
        } else {
          return false;
        }
      }
    } else if (!targetCell || targetCell.isVoid || targetCell.cover !== CoverType.NONE) {
      return false;
    }

    if (switchedSurface || radius <= 0) return true;

    const ts = this.tileSize;
    const r2 = radius * radius;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        if (ox === 0 && oz === 0) continue;
        const nx = toCell.x + ox;
        const ny = toCell.y + oz;
        const nc = this.getCell(nx, ny, curSurf);
        const blocked =
          !nc ||
          nc.isVoid ||
          nc.cover !== CoverType.NONE ||
          (curSurf === 'surface_0' && !this.canStep(toCell.x, toCell.y, nx, ny));
        if (!blocked) continue;

        const minX = nx * ts;
        const maxX = minX + ts;
        const minZ = ny * ts;
        const maxZ = minZ + ts;
        const cx = Math.max(minX, Math.min(toPos.x, maxX));
        const cz = Math.max(minZ, Math.min(toPos.z, maxZ));
        const dx = toPos.x - cx;
        const dz = toPos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r2) {
          const fdx = fromPos.x - cx;
          const fdz = fromPos.z - cz;
          if (d2 < fdx * fdx + fdz * fdz) return false;
        }
      }
    }
    return true;
  }

  moveWorldWithCollision(pos, dx, dz, unit = null, radius = this.tileSize * 0.24) {
    let movedX = false;
    let movedZ = false;
    const tryPos = new THREE.Vector3(pos.x + dx, pos.y, pos.z);
    if (Math.abs(dx) > 1e-6 && this.canMoveWorldPos(pos, tryPos, unit, radius)) {
      pos.x = tryPos.x;
      movedX = true;
    }
    tryPos.set(pos.x, pos.y, pos.z + dz);
    if (Math.abs(dz) > 1e-6 && this.canMoveWorldPos(pos, tryPos, unit, radius)) {
      pos.z = tryPos.z;
      movedZ = true;
    }
    return movedX || movedZ;
  }

  // --- A* Pathfinding (Surface-Aware + Multi-Level Vertical Connectors) ---
  getMovePath(start, goal, maxSteps = Infinity) {
    const startSurf = start.surfaceId || 'surface_0';
    const goalSurf = goal.surfaceId || startSurf;
    if (this.isSolid(goal.x, goal.y, goalSurf)) return [];
    if (start.x === goal.x && start.y === goal.y && startSurf === goalSurf) return [];

    const key = (p) => surfaceCellKey(p.surfaceId, p.x, p.y);
    const open = [{ x: start.x, y: start.y, surfaceId: startSurf, g: 0, f: Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y) }];
    const cameFrom = new Map();
    const gScore = new Map([[key(open[0]), 0]]);

    while (open.length > 0) {
      open.sort((a, b) => a.f - b.f);
      const curr = open.shift();
      if (curr.x === goal.x && curr.y === goal.y && curr.surfaceId === goalSurf) {
        const path = [];
        let node = curr;
        while (node) {
          path.unshift({ x: node.x, y: node.y, surfaceId: node.surfaceId });
          node = cameFrom.get(key(node));
        }
        return (gScore.get(key(curr)) ?? path.length - 1) <= maxSteps ? path : [];
      }

      const neighbors = [];
      for (const dir of ALL_DIRS) {
        const nx = curr.x + dir.x;
        const ny = curr.y + dir.y;
        const nCell = this.getCell(nx, ny, curr.surfaceId);
        if (!nCell) continue;
        if (curr.surfaceId === 'surface_0' && !this.canStep(curr.x, curr.y, nx, ny)) continue;
        if (this.isSolid(nx, ny, curr.surfaceId) && !(nx === goal.x && ny === goal.y && curr.surfaceId === goalSurf)) continue;

        if (dir.x !== 0 && dir.y !== 0) {
          if (
            this.isSolid(curr.x + dir.x, curr.y, curr.surfaceId) ||
            this.isSolid(curr.x, curr.y + dir.y, curr.surfaceId)
          ) {
            continue;
          }
          if (
            curr.surfaceId === 'surface_0' &&
            (!this.canStep(curr.x, curr.y, curr.x + dir.x, curr.y) ||
              !this.canStep(curr.x, curr.y, curr.x, curr.y + dir.y))
          ) {
            continue;
          }
        }
        let stepCost = 1;
        if (nCell.terrain === 'ROUGH' || nCell.terrain === 'MUD') stepCost += 1;
        if (this.isInRift(nx, ny)) stepCost += 15;
        if (nCell.isBridge && nCell.isFragileBridge && nCell.bridgeIntact) stepCost += 10;
        neighbors.push({ x: nx, y: ny, surfaceId: curr.surfaceId, cost: stepCost });
      }

      // Expand registered vertical connectors (stairs, ramps, bridges, one-way drops)
      const conns = this.surfaceRegistry.getConnectorsFrom(curr.x, curr.y, curr.surfaceId);
      for (const c of conns) {
        const isGoalCell = c.toCell.x === goal.x && c.toCell.y === goal.y && c.toSurfaceId === goalSurf;
        if (!this.isSolid(c.toCell.x, c.toCell.y, c.toSurfaceId) || isGoalCell) {
          neighbors.push({ x: c.toCell.x, y: c.toCell.y, surfaceId: c.toSurfaceId, cost: c.cost ?? 1 });
        }
      }

      for (const nb of neighbors) {
        const tentativeG = curr.g + nb.cost;
        const nk = surfaceCellKey(nb.surfaceId, nb.x, nb.y);
        if (tentativeG < (gScore.get(nk) ?? Infinity)) {
          cameFrom.set(nk, curr);
          gScore.set(nk, tentativeG);
          const h = Math.abs(goal.x - nb.x) + Math.abs(goal.y - nb.y);
          open.push({ x: nb.x, y: nb.y, surfaceId: nb.surfaceId, g: tentativeG, f: tentativeG + h });
        }
      }
    }
    return [];
  }

  getReachableCells(origin, moveRange) {
    const startSurf = origin.surfaceId || 'surface_0';
    const reachable = new Map();
    const visited = new Map([[surfaceCellKey(startSurf, origin.x, origin.y), 0]]);
    const queue = [{ x: origin.x, y: origin.y, surfaceId: startSurf, dist: 0 }];

    while (queue.length > 0) {
      queue.sort((a, b) => a.dist - b.dist);
      const curr = queue.shift();
      const currKey = surfaceCellKey(curr.surfaceId, curr.x, curr.y);
      if (curr.dist !== visited.get(currKey)) continue;
      const dist = curr.dist;
      if (dist >= moveRange) continue;

      for (const dir of CARDINAL_DIRS) {
        const nx = curr.x + dir.x;
        const ny = curr.y + dir.y;
        const k = surfaceCellKey(curr.surfaceId, nx, ny);
        if (this.isSolid(nx, ny, curr.surfaceId)) continue;
        if (curr.surfaceId === 'surface_0' && !this.canStep(curr.x, curr.y, nx, ny)) continue;
        const nextCell = this.getCell(nx, ny, curr.surfaceId);
        const terrainCost = nextCell?.terrain === 'ROUGH' || nextCell?.terrain === 'MUD' ? 2 : 1;
        const bridgeCost = nextCell?.isBridge && nextCell?.isFragileBridge && nextCell?.bridgeIntact ? 10 : 0;
        const nextDist = dist + terrainCost + bridgeCost + (this.isInRift(nx, ny) ? 15 : 0);
        if (nextDist > moveRange || nextDist >= (visited.get(k) ?? Infinity)) continue;
        visited.set(k, nextDist);
        reachable.set(k, { x: nx, y: ny, surfaceId: curr.surfaceId, dist: nextDist });
        queue.push({ x: nx, y: ny, surfaceId: curr.surfaceId, dist: nextDist });
      }

      const conns = this.surfaceRegistry.getConnectorsFrom(curr.x, curr.y, curr.surfaceId);
      for (const c of conns) {
        const k = surfaceCellKey(c.toSurfaceId, c.toCell.x, c.toCell.y);
        const nextDist = dist + (c.cost ?? 1);
        if (nextDist > moveRange || nextDist >= (visited.get(k) ?? Infinity) ||
          this.isSolid(c.toCell.x, c.toCell.y, c.toSurfaceId)) continue;
        visited.set(k, nextDist);
        reachable.set(k, { x: c.toCell.x, y: c.toCell.y, surfaceId: c.toSurfaceId, dist: nextDist });
        queue.push({ x: c.toCell.x, y: c.toCell.y, surfaceId: c.toSurfaceId, dist: nextDist });
      }
    }
    return [...reachable.values()];
  }

  registerCutawayGroup({ id = null, bounds, elevation = 1, group, materials = [], hideWhenUnder = false }) {
    if (!group || !bounds) return null;
    const entry = {
      id: id || `cut_${this.cutawayGroups.length}`,
      bounds,
      elevation,
      group,
      materials,
      hideWhenUnder: Boolean(hideWhenUnder)
    };
    this.cutawayGroups.push(entry);
    return entry;
  }

  updateSurfaceFade(viewerWorldPos, viewerElevation, mode = 'auto') {
    if (!viewerWorldPos) return;
    const gx = Math.floor(viewerWorldPos.x / this.tileSize);
    const gy = Math.floor(viewerWorldPos.z / this.tileSize);

    for (const surface of this.surfaceRegistry.surfaces.values()) {
      if (!surface.material) continue;
      if (mode === 'below' && surface.elevation > 0) {
        surface.material.transparent = true;
        surface.material.opacity = 0.2;
      } else if (mode === 'auto' && surface.elevation > viewerElevation) {
        const b = surface.bounds;
        const under = gx >= b.x - 1 && gx <= b.x + b.w && gy >= b.y - 1 && gy <= b.y + b.h;
        surface.material.transparent = under;
        surface.material.opacity = under ? 0.22 : 1.0;
      } else {
        surface.material.transparent = false;
        surface.material.opacity = 1.0;
      }
    }

    for (const entry of this.cutawayGroups) {
      const b = entry.bounds;
      const under = gx >= b.x - 2 && gx <= b.x + b.w + 1 && gy >= b.y - 2 && gy <= b.y + b.h + 1;
      const shouldCut =
        (mode === 'below' && entry.elevation > 0) ||
        (mode === 'auto' && entry.elevation > viewerElevation && under);

      if (entry.hideWhenUnder) {
        entry.group.visible = !shouldCut;
      } else {
        entry.group.visible = true;
        for (const mat of entry.materials) {
          if (!mat) continue;
          mat.transparent = shouldCut;
          mat.opacity = shouldCut ? 0.16 : 1.0;
          mat.depthWrite = !shouldCut;
        }
      }
    }
  }

  findBestMeleeApproach(origin, targetPos, moveRange) {
    let best = null;
    for (const dir of CARDINAL_DIRS) {
      const nx = targetPos.x + dir.x;
      const ny = targetPos.y + dir.y;
      if (!this.inBounds(nx, ny) || this.isSolid(nx, ny)) continue;
      if (!this.canStep(nx, ny, targetPos.x, targetPos.y)) continue;
      const path = this.getMovePath(origin, { x: nx, y: ny }, moveRange);
      if (path.length <= 1) continue;
      const cov = this.getBestAdjacentCover(nx, ny);
      if (
        !best ||
        path.length < best.path.length ||
        (path.length === best.path.length && cov > best.cover)
      ) {
        best = { cell: { x: nx, y: ny }, path, cover: cov };
      }
    }
    return best;
  }

  getMeleeApproaches(origin, targetPos, moveRange) {
    const approaches = [];
    for (const dir of CARDINAL_DIRS) {
      const nx = targetPos.x + dir.x;
      const ny = targetPos.y + dir.y;
      if (!this.inBounds(nx, ny) || this.isSolid(nx, ny)) continue;
      if (!this.canStep(nx, ny, targetPos.x, targetPos.y)) continue;
      const path = this.getMovePath(origin, { x: nx, y: ny }, moveRange);
      if (path.length <= 1) continue;
      approaches.push({
        direction: dir,
        cell: { x: nx, y: ny },
        path,
        cover: this.getBestAdjacentCover(nx, ny)
      });
    }
    return approaches;
  }

  findDirectionalMeleeApproach(origin, targetPos, moveRange, preferredDirection) {
    const approaches = this.getMeleeApproaches(origin, targetPos, moveRange);
    if (preferredDirection) {
      const selected = approaches.find((approach) => {
        const directionName =
          approach.direction.y < 0 ? 'N'
          : approach.direction.y > 0 ? 'S'
          : approach.direction.x < 0 ? 'W'
          : 'E';
        return directionName === preferredDirection;
      });
      if (selected) return selected;
    }
    return approaches.sort((a, b) =>
      a.path.length - b.path.length ||
      b.cover - a.cover
    )[0] || null;
  }

  getCoverFacingThreat(position, threat) {
    const dx = Math.sign(threat.x - position.x);
    const dy = Math.sign(threat.y - position.y);
    let best = CoverType.NONE;

    for (const dir of [{ x: dx, y: 0 }, { x: 0, y: dy }]) {
      if (dir.x === 0 && dir.y === 0) continue;
      const tx = position.x + dir.x;
      const ty = position.y + dir.y;
      if (!this.inBounds(tx, ty)) continue;
      if (this.getElevation(tx, ty) < this.getElevation(position.x, position.y)) continue;
      const cover = this.cells[tx][ty].cover;
      const effective = cover === CoverType.WALL ? CoverType.FULL : cover;
      if (effective > best) best = effective;
    }
    return best;
  }

  // --- Cover, Flanking, High Ground & Bresenham LoS ---
  getElevationAimBonus(attacker, defender) {
    const aElev = this.getElevation(attacker.x, attacker.y);
    const dElev = this.getElevation(defender.x, defender.y);
    return aElev > dElev ? 15 : 0;
  }

  getElevationScaledRange(baseRange, fromCell, toCell) {
    if (baseRange <= 1) return baseRange;
    const dy = this.getElevation(fromCell.x, fromCell.y) - this.getElevation(toCell.x, toCell.y);
    if (dy > 0) return baseRange + Math.min(2, dy);
    if (dy <= -2) return Math.max(2, baseRange - 1);
    return baseRange;
  }

  getBestAdjacentCover(x, y) {
    let best = CoverType.NONE;
    const myElev = this.getElevation(x, y);
    for (const dir of CARDINAL_DIRS) {
      const nx = x + dir.x;
      const ny = y + dir.y;
      if (!this.inBounds(nx, ny)) continue;
      if (this.getElevation(nx, ny) < myElev) continue;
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

    const defElev = this.getElevation(defender.x, defender.y);
    let best = CoverType.NONE;
    for (const dir of CARDINAL_DIRS) {
      const nx = defender.x + dir.x;
      const ny = defender.y + dir.y;
      if (!this.inBounds(nx, ny)) continue;
      if (this.getElevation(nx, ny) < defElev) continue;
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

    const minElev = Math.min(this.getElevation(a.x, a.y), this.getElevation(b.x, b.y));
    const maxElev = Math.max(this.getElevation(a.x, a.y), this.getElevation(b.x, b.y));

    for (let i = 1; i < line.length - 1; i++) {
      const c = line[i];
      const cell = this.cells[c.x][c.y];
      const cover = cell.cover;
      if (cover === CoverType.NONE) continue;

      // High ground shoots cleanly over lower-tier cover
      if (cell.elevation < maxElev && cover !== CoverType.WALL) continue;
      if (cell.elevation < minElev) continue;

      if (cover === CoverType.WALL) return false;
      if (cover === CoverType.FULL) {
        const adjStart = Math.abs(c.x - a.x) + Math.abs(c.y - a.y) === 1;
        const adjEnd = Math.abs(c.x - b.x) + Math.abs(c.y - b.y) === 1;
        if (!adjStart && !adjEnd) return false;
      }
    }
    return true;
  }

  // --- Knockback (Shield Bash, Gale Surge & 4B Ledge Drops) ---
  resolveKnockback(targetCell, pushDir) {
    const stepX = Math.sign(pushDir.x);
    const stepY = Math.sign(pushDir.y);
    const dest = { x: targetCell.x + stepX, y: targetCell.y + stepY };

    if (!this.inBounds(dest.x, dest.y)) {
      return { moved: false, newCell: targetCell, hitObstacle: true, cliffEdge: false, ledgeDrop: false };
    }
    const destCell = this.cells[dest.x][dest.y];
    if (destCell.isVoid && destCell.cover === CoverType.NONE) {
      return { moved: false, newCell: targetCell, hitObstacle: false, cliffEdge: true, ledgeDrop: false };
    }
    if (this.isSolid(dest.x, dest.y)) {
      return { moved: false, newCell: targetCell, hitObstacle: true, cliffEdge: false, ledgeDrop: false };
    }

    const srcElev = this.getElevation(targetCell.x, targetCell.y);
    const dstElev = this.getElevation(dest.x, dest.y);

    // Cannot knock a unit UP a cliff without stairs
    if (dstElev > srcElev && !this.cells[dest.x][dest.y].isStair) {
      return { moved: false, newCell: targetCell, hitObstacle: true, ledgeDrop: false };
    }

    const ledgeDrop = srcElev > dstElev && !this.cells[dest.x][dest.y].isStair;
    const dropTiers = ledgeDrop ? srcElev - dstElev : 0;
    const unit = this.getOccupant(targetCell.x, targetCell.y);
    if (unit) {
      this.setOccupant(targetCell.x, targetCell.y, null);
      this.setOccupant(dest.x, dest.y, unit);
    }
    return { moved: true, newCell: dest, hitObstacle: false, ledgeDrop, dropTiers };
  }

  // --- Fog of War (3C) ---
  recomputeVisibility(playerUnits) {
    const dirty = new Set();

    if (this._visibleBaseCells && this._visibleBaseCells.length > 0) {
      for (const cell of this._visibleBaseCells) {
        if (cell.visibility === VisibilityState.VISIBLE) {
          cell.visibility = VisibilityState.EXPLORED;
          dirty.add(cell);
        }
      }
      this._visibleBaseCells = [];
    } else {
      for (let x = 0; x < this.width; x++) {
        for (let y = 0; y < this.height; y++) {
          const cell = this.cells[x][y];
          if (cell.visibility === VisibilityState.VISIBLE) {
            cell.visibility = VisibilityState.EXPLORED;
            dirty.add(cell);
          }
        }
      }
    }

    for (const surf of this.surfaceRegistry.surfaces.values()) {
      if (surf.id === 'surface_0') continue;
      for (const cell of surf.cells.values()) {
        if (cell.visibility === VisibilityState.VISIBLE) {
          cell.visibility = VisibilityState.EXPLORED;
        }
      }
    }

    for (const u of playerUnits) {
      if (u.isDead()) continue;
      const uCell = u.mesh ? this.worldToGrid(u.mesh.position) : u.gridPos;
      const radius = 9 + (this.getElevation(uCell.x, uCell.y, u.surfaceId) > 0 ? 1 : 0);
      const minX = Math.max(0, uCell.x - radius);
      const maxX = Math.min(this.width - 1, uCell.x + radius);
      const minY = Math.max(0, uCell.y - radius);
      const maxY = Math.min(this.height - 1, uCell.y + radius);

      for (let x = minX; x <= maxX; x++) {
        const col = this.cells[x];
        if (!col) continue;
        for (let y = minY; y <= maxY; y++) {
          const cell = col[y];
          if (!cell) continue;
          if (cell.visibility === VisibilityState.VISIBLE) {
            // Still ensure tracked in _visibleBaseCells if newly kept visible by another observer
            continue;
          }
          const dist = Math.hypot(x - uCell.x, y - uCell.y);
          if (dist <= radius && this.hasLineOfSight(uCell, cell)) {
            cell.visibility = VisibilityState.VISIBLE;
            this._visibleBaseCells.push(cell);
            dirty.add(cell);
          }
        }
      }

      for (const surf of this.surfaceRegistry.surfaces.values()) {
        if (surf.id === 'surface_0') continue;
        for (const cell of surf.cells.values()) {
          if (cell.visibility === VisibilityState.VISIBLE) continue;
          const dist = Math.hypot(cell.x - uCell.x, cell.y - uCell.y);
          if (dist <= radius && this.hasLineOfSight(uCell, cell)) {
            cell.visibility = VisibilityState.VISIBLE;
          }
        }
      }
    }

    // Entering a room reveals its whole footprint as EXPLORED (stage 1) immediately
    const enteredRooms = new Set();
    for (const u of playerUnits) {
      if (u.isDead() || (u.surfaceId && u.surfaceId !== 'surface_0')) continue;
      const uCell = u.mesh ? this.worldToGrid(u.mesh.position) : u.gridPos;
      const rid = this.inBounds(uCell.x, uCell.y) ? this.cells[uCell.x][uCell.y].roomId : -1;
      if (rid !== undefined && rid >= 0) enteredRooms.add(rid);
    }
    if (enteredRooms.size) {
      if (this._roomCells && this._roomCells.size > 0) {
        for (const rid of enteredRooms) {
          const roomList = this._roomCells.get(rid);
          if (!roomList) continue;
          for (const c of roomList) {
            if (c.visibility === VisibilityState.UNSEEN) {
              c.visibility = VisibilityState.EXPLORED;
              dirty.add(c);
            }
          }
        }
      } else {
        for (let x = 0; x < this.width; x++) {
          for (let y = 0; y < this.height; y++) {
            const c = this.cells[x][y];
            if (enteredRooms.has(c.roomId) && c.visibility === VisibilityState.UNSEEN) {
              c.visibility = VisibilityState.EXPLORED;
              dirty.add(c);
            }
          }
        }
      }
    }

    this._updateFogOverlay(dirty);
  }

  setFogEnabled(enabled) {
    this.fogEnabled = Boolean(enabled);
    if (this.fogUnseenInstanced) {
      this.fogUnseenInstanced.visible = this.fogEnabled;
    }
    if (this.fogExploredInstanced) {
      this.fogExploredInstanced.visible = this.fogEnabled;
    }
  }

  getCellVisibility(x, y, surfaceId = null) {
    const cell = this.getCell(x, y, surfaceId);
    if (!cell) return VisibilityState.UNSEEN;
    if (!this.fogEnabled) return VisibilityState.VISIBLE;
    return cell.visibility;
  }

  isCellExplored(x, y, surfaceId = null) {
    if (!this.fogEnabled) return Boolean(this.getCell(x, y, surfaceId));
    const cell = this.getCell(x, y, surfaceId);
    return Boolean(cell && cell.visibility >= VisibilityState.EXPLORED);
  }

  isCellVisible(x, y, surfaceId = null) {
    if (!this.fogEnabled) return Boolean(this.getCell(x, y, surfaceId));
    const cell = this.getCell(x, y, surfaceId);
    return Boolean(cell && cell.visibility === VisibilityState.VISIBLE);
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
    this.updateAnimatedProps(elapsed);
  }

  updateAnimatedProps(elapsed) {
    for (const prop of this.animatedProps) {
      if (typeof prop === 'function') prop(elapsed);
      else prop?.update?.(elapsed);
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

  _buildFloorCollider() {
    // Invisible raycast plane for ground-level tiles (visible tiles built via buildThemedFloor)
    const geo = new THREE.PlaneGeometry(this.width * this.tileSize, this.height * this.tileSize);
    const mat = new THREE.MeshBasicMaterial({ visible: false });
    const floor = new THREE.Mesh(geo, mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(this.width * this.tileSize * 0.5, 0, this.height * this.tileSize * 0.5);
    floor.name = 'TacticalFloor';
    this.floorMesh = floor;
    this.walkableMeshes.push(floor);
    this.geometryGroup.add(floor);
  }

  buildThemedFloor(theme = 'default', roomBiomes = null, opts = {}) {
    this.cliffsideMode = Boolean(opts.cliffside);
    if (this.floorInstanced) this.geometryGroup.remove(this.floorInstanced);
    if (this.abyssPlane) this.geometryGroup.remove(this.abyssPlane);
    if (this.abyssMistPlane) this.geometryGroup.remove(this.abyssMistPlane);

    const floorColors = {
      default: 0xe8eef6,
      cliffside: 0xedf2f8,
      orrery: 0xd2e4f5,
      sanctum: 0xe2daf0
    };
    const biomeTints = {
      ruins: 0xeef3f9,
      cliffside: 0xf1f5fa,
      orrery: 0xd4edfe,
      sanctum: 0xf5e8ff
    };
    const abyssColors = {
      default: 0x18253a,
      cliffside: 0x1b2b44,
      orrery: 0x162d47,
      sanctum: 0x221d3d
    };

    // Thematic abyss / water plane beneath chasms and sunken basins
    const abyssGeo = new THREE.PlaneGeometry(this.width * this.tileSize * 1.8, this.height * this.tileSize * 1.8);
    const abyssMat = new THREE.MeshBasicMaterial({
      color: this.cliffsideMode ? 0x18253a : (abyssColors[theme] ?? abyssColors.default)
    });
    const abyss = new THREE.Mesh(abyssGeo, abyssMat);
    abyss.rotation.x = -Math.PI / 2;
    abyss.position.set(
      this.width * this.tileSize * 0.5,
      this.cliffsideMode ? -8.8 : -3.4,
      this.height * this.tileSize * 0.5
    );
    this.abyssPlane = abyss;
    this.geometryGroup.add(abyss);

    if (this.cliffsideMode) {
      const mistGeo = new THREE.PlaneGeometry(this.width * this.tileSize * 1.8, this.height * this.tileSize * 1.8);
      const mistMat = new THREE.MeshBasicMaterial({
        color: 0x1e3a5f,
        transparent: true,
        opacity: 0.28,
        depthWrite: false
      });
      const mist = new THREE.Mesh(mistGeo, mistMat);
      mist.rotation.x = -Math.PI / 2;
      mist.position.set(this.width * this.tileSize * 0.5, -5.4, this.height * this.tileSize * 0.5);
      this.abyssMistPlane = mist;
      this.geometryGroup.add(mist);

      const mistPts = createRisingMistField({
        xMin: 0,
        xMax: this.width * this.tileSize,
        zMin: 0,
        zMax: this.height * this.tileSize,
        yMin: -6.0,
        yMax: 0.8,
        count: 90,
        colorHex: 0x67e8f9,
        animatedProps: this.animatedProps
      });
      this.geometryGroup.add(mistPts);
    } else {
      this.abyssMistPlane = null;
    }

    // Build room lookup cache + instanced floor tiles (culling deep uncarved exterior rock on large maps)
    this._roomCells = new Map();
    const nonVoid = [];
    for (let x = 0; x < this.width; x++) {
      const col = this.cells[x];
      if (!col) continue;
      for (let y = 0; y < this.height; y++) {
        const c = col[y];
        if (!c) continue;
        if (c.roomId !== undefined && c.roomId >= 0) {
          let rList = this._roomCells.get(c.roomId);
          if (!rList) {
            rList = [];
            this._roomCells.set(c.roomId, rList);
          }
          rList.push(c);
        }
        if (!c.isVoid && !(this.cliffsideMode && c.isBridge) && (c.cover !== CoverType.WALL || this._hasNonWallNeighbor8(x, y))) {
          nonVoid.push({ x, y });
        }
      }
    }

    const tileGeo = new THREE.BoxGeometry(this.tileSize * 0.99, 0.24, this.tileSize * 0.99);
    const tileMat = new THREE.MeshStandardMaterial({
      color: floorColors[theme] ?? floorColors.default,
      map: ENV_TEXTURES.flagstone,
      bumpMap: ENV_TEXTURES.flagstone,
      bumpScale: 0.14,
      roughness: 0.82,
      metalness: 0.08
    });
    const inst = new THREE.InstancedMesh(tileGeo, tileMat, Math.max(1, nonVoid.length));
    inst.receiveShadow = true;

    const tintColor = new THREE.Color();
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    nonVoid.forEach((c, idx) => {
      const cell = this.cells[c.x][c.y];
      const floorY = cell.elevation === -1 ? -ELEVATION_HEIGHT - 0.12 : -0.12;
      _dummy.position.set((c.x + 0.5) * this.tileSize, floorY, (c.y + 0.5) * this.tileSize);
      _dummy.updateMatrix();
      inst.setMatrixAt(idx, _dummy.matrix);
      const rid = cell.roomId;
      const biome = roomBiomes && rid >= 0 ? roomBiomes.get(rid) : null;
      if (cell.elevation === -1) {
        tintColor.setHex(0x8899b0);
      } else {
        tintColor.setHex(biomeTints[biome] ?? 0xffffff);
      }
      inst.setColorAt(idx, tintColor);
    });
    inst.count = nonVoid.length;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.frustumCulled = false;
    this.floorInstanced = inst;
    this.geometryGroup.add(inst);

    this._initFogMeshes();

    // Pre-counted Instanced Platform & Cover Buckets
    this._initInstancedBuckets();
  }

  _initFogMeshes() {
    if (this.fogUnseenInstanced) this.geometryGroup.remove(this.fogUnseenInstanced);
    if (this.fogExploredInstanced) this.geometryGroup.remove(this.fogExploredInstanced);

    const total = this.width * this.height;
    this._fogCells = [];
    this._fogIndex = new Int32Array(total).fill(-1);
    const keepAll = total <= 20000;
    for (let x = 0; x < this.width; x++) {
      const col = this.cells[x];
      if (!col) continue;
      for (let y = 0; y < this.height; y++) {
        const c = col[y];
        if (!c) continue;
        if (keepAll || c.roomId >= 0 || (!c.isVoid && c.cover !== CoverType.WALL) || this._hasNonWallNeighbor8(x, y)) {
          this._fogIndex[x * this.height + y] = this._fogCells.length;
          this._fogCells.push(c);
        }
      }
    }
    const fogCount = Math.max(1, this._fogCells.length);

    // 3-Stage Fog of War:
    // Stage 0 (UNSEEN): Pitch-black opaque shroud concealing unexplored rooms, walls, and towers
    const unseenGeo = new THREE.BoxGeometry(this.tileSize * 1.01, 9.0, this.tileSize * 1.01);
    const unseenMat = new THREE.MeshBasicMaterial({
      color: 0x05070e,
      transparent: false,
      opacity: 1.0,
      depthWrite: true
    });
    const fogUnseen = new THREE.InstancedMesh(unseenGeo, unseenMat, fogCount);
    fogUnseen.count = this._fogCells.length;
    fogUnseen.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    fogUnseen.visible = this.fogEnabled;
    fogUnseen.frustumCulled = false;
    this.fogUnseenInstanced = fogUnseen;
    this.fogInstanced = fogUnseen;
    this.geometryGroup.add(fogUnseen);

    // Stage 1 (EXPLORED, not visible): ~52% translucent cool dark-slate veil over explored floor & cover
    const exploredGeo = new THREE.BoxGeometry(this.tileSize * 1.005, 1.0, this.tileSize * 1.005);
    const exploredMat = new THREE.MeshBasicMaterial({
      color: 0x1e2c44,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    const fogExplored = new THREE.InstancedMesh(exploredGeo, exploredMat, fogCount);
    fogExplored.count = this._fogCells.length;
    fogExplored.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    fogExplored.visible = this.fogEnabled;
    fogExplored.frustumCulled = false;
    fogExplored.renderOrder = 3;
    this.fogExploredInstanced = fogExplored;
    this.geometryGroup.add(fogExplored);

    this._lastFogVis = new Int8Array(this._fogCells.length).fill(-1);
    this._updateFogOverlay(null);
  }

  _countBucketNeeds() {
    let plat = 0;
    let bridge = 0;
    let cliffRock = 0;
    let pier = 0;
    let half = 0;
    let full = 0;
    let wall = 0;

    for (let x = 0; x < this.width; x++) {
      const col = this.cells[x];
      if (!col) continue;
      for (let y = 0; y < this.height; y++) {
        const c = col[y];
        if (!c) continue;
        if (c.isBridge) {
          bridge++;
          if (this.cliffsideMode) pier++;
        } else if (this.cliffsideMode && !c.isVoid) {
          plat++;
          for (const d of CARDINAL_DIRS) {
            const nx = x + d.x;
            const ny = y + d.y;
            if (!this.inBounds(nx, ny) || this.cells[nx][ny].isVoid) {
              cliffRock++;
              break;
            }
          }
        } else if (c.elevation > 0 || (c.elevation === 0 && !c.isVoid && !c.isStair)) {
          if (c.elevation > 0) {
            plat++;
          } else {
            for (const d of CARDINAL_DIRS) {
              const nx = x + d.x;
              const ny = y + d.y;
              if (this.inBounds(nx, ny) && this.cells[nx][ny].elevation === -1) {
                plat++;
                break;
              }
            }
          }
        }
        if (c.cover === CoverType.NONE || c.visual) continue;
        if (c.cover === CoverType.HALF) half++;
        else if (c.cover === CoverType.FULL) full++;
        else if (c.cover === CoverType.WALL) {
          let exposed = 0;
          for (const d of CARDINAL_DIRS) {
            const nx = x + d.x;
            const ny = y + d.y;
            if (this.inBounds(nx, ny) && this.cells[nx][ny].cover !== CoverType.WALL) exposed++;
          }
          wall += exposed > 0 ? exposed : (this._hasNonWallNeighbor8(x, y) ? 1 : 0);
        }
      }
    }

    if (this.surfaceRegistry?.surfaces) {
      for (const surf of this.surfaceRegistry.surfaces.values()) {
        if (surf.id === 'surface_0') continue;
        for (const cell of surf.cells.values()) {
          if (cell.cover === CoverType.NONE || cell.visual) continue;
          if (cell.cover === CoverType.HALF) half++;
          else if (cell.cover === CoverType.FULL) full++;
        }
      }
    }

    return {
      plat: Math.max(64, plat + 64),
      bridge: Math.max(16, bridge + 32),
      cliffRock: this.cliffsideMode ? Math.max(32, cliffRock + 64) : 1,
      pier: this.cliffsideMode ? Math.max(16, pier + 32) : 1,
      half: Math.max(64, half + 64),
      full: Math.max(64, full + 64),
      wall: Math.max(64, wall + 128)
    };
  }

  _initInstancedBuckets() {
    const cap = this._countBucketNeeds();

    const platGeo = new THREE.BoxGeometry(this.tileSize * 0.99, ELEVATION_HEIGHT, this.tileSize * 0.99);
    const platMat = new THREE.MeshStandardMaterial({
      color: 0xf4f7fb,
      map: ENV_TEXTURES.flagstone,
      bumpMap: ENV_TEXTURES.flagstone,
      bumpScale: 0.14,
      roughness: 0.8,
      metalness: 0.1
    });
    const platInst = new THREE.InstancedMesh(platGeo, platMat, cap.plat);
    platInst.castShadow = true;
    platInst.receiveShadow = true;
    platInst.frustumCulled = false;
    platInst.count = 0;
    this.platformInstanced = platInst;
    this.walkableMeshes.push(platInst);
    this.geometryGroup.add(platInst);

    const bridgeGeo = new THREE.BoxGeometry(this.tileSize * 0.98, 0.28, this.tileSize * 0.98);
    const bridgeMat = new THREE.MeshStandardMaterial({
      color: 0xf2cfa5,
      map: ENV_TEXTURES.wood,
      bumpMap: ENV_TEXTURES.wood,
      bumpScale: 0.08,
      roughness: 0.76,
      metalness: 0.06
    });
    const bridgeInst = new THREE.InstancedMesh(bridgeGeo, bridgeMat, cap.bridge);
    bridgeInst.castShadow = true;
    bridgeInst.receiveShadow = true;
    bridgeInst.frustumCulled = false;
    bridgeInst.count = 0;
    this.bridgeInstanced = bridgeInst;
    this.walkableMeshes.push(bridgeInst);
    this.geometryGroup.add(bridgeInst);

    const cliffRockGeo = new THREE.DodecahedronGeometry(this.tileSize * 0.46, 0);
    const cliffRockMat = new THREE.MeshStandardMaterial({
      color: 0xd6dfe9,
      map: ENV_TEXTURES.wall,
      roughness: 0.88,
      metalness: 0.06
    });
    const cliffRockInst = new THREE.InstancedMesh(cliffRockGeo, cliffRockMat, cap.cliffRock);
    cliffRockInst.castShadow = true;
    cliffRockInst.receiveShadow = true;
    cliffRockInst.frustumCulled = false;
    cliffRockInst.count = 0;
    this.cliffRockInstanced = cliffRockInst;
    this.geometryGroup.add(cliffRockInst);

    const pierGeo = new THREE.BoxGeometry(this.tileSize * 0.38, 1, this.tileSize * 0.38);
    const pierMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: ENV_TEXTURES.wall,
      bumpMap: ENV_TEXTURES.wall,
      bumpScale: 0.14,
      roughness: 0.78,
      metalness: 0.1
    });
    const pierInst = new THREE.InstancedMesh(pierGeo, pierMat, cap.pier);
    pierInst.castShadow = true;
    pierInst.receiveShadow = true;
    pierInst.frustumCulled = false;
    pierInst.count = 0;
    this.bridgePierInstanced = pierInst;
    this.geometryGroup.add(pierInst);

    const halfGeo = new THREE.BoxGeometry(this.tileSize * 0.86, 0.88, this.tileSize * 0.42);
    const halfMat = new THREE.MeshStandardMaterial({
      color: 0xeac59c,
      map: ENV_TEXTURES.wood,
      bumpMap: ENV_TEXTURES.wood,
      bumpScale: 0.08,
      roughness: 0.8,
      metalness: 0.05
    });
    const halfInst = new THREE.InstancedMesh(halfGeo, halfMat, cap.half);
    halfInst.castShadow = true;
    halfInst.receiveShadow = true;
    halfInst.count = 0;

    const fullGeo = new THREE.BoxGeometry(this.tileSize * 0.62, 2.35, this.tileSize * 0.62);
    const fullMat = new THREE.MeshStandardMaterial({
      color: 0xd8e1ec,
      map: ENV_TEXTURES.wall,
      bumpMap: ENV_TEXTURES.wall,
      bumpScale: 0.16,
      roughness: 0.8,
      metalness: 0.08
    });
    const fullInst = new THREE.InstancedMesh(fullGeo, fullMat, cap.full);
    fullInst.castShadow = true;
    fullInst.receiveShadow = true;
    fullInst.count = 0;

    const wallGeo = new THREE.BoxGeometry(this.tileSize * 1.16, 2.75, this.tileSize * 0.24);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xd6e0ec,
      map: ENV_TEXTURES.wall,
      bumpMap: ENV_TEXTURES.wall,
      bumpScale: 0.18,
      roughness: 0.82,
      metalness: 0.1
    });
    const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, cap.wall);
    wallInst.castShadow = true;
    wallInst.receiveShadow = true;
    wallInst.count = 0;

    this.coverInstanced = { half: halfInst, full: fullInst, wall: wallInst };
    this.geometryGroup.add(halfInst, fullInst, wallInst);

    this._rebuildPlatformInstances();
    this._rebuildCoverInstances();
  }

  setActiveBounds(bounds) {
    if (!bounds) {
      this.activeBounds = { minX: 0, maxX: this.width - 1, minY: 0, maxY: this.height - 1 };
      return;
    }
    this.activeBounds = {
      minX: Math.max(0, (bounds.minX ?? 0) - 2),
      maxX: Math.min(this.width - 1, (bounds.maxX ?? this.width - 1) + 2),
      minY: Math.max(0, (bounds.minY ?? 0) - 2),
      maxY: Math.min(this.height - 1, (bounds.maxY ?? this.height - 1) + 2)
    };
  }

  _rebuildPlatformInstances() {
    if (!this.platformInstanced) return;
    let count = 0;
    let bCount = 0;
    let rockCount = 0;
    let pierCount = 0;
    const tierColor = new THREE.Color();
    const { minX, maxX, minY, maxY } = this.activeBounds || { minX: 0, maxX: this.width - 1, minY: 0, maxY: this.height - 1 };
    const cliffBottomY = -7.0;

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        const cell = this.cells[x][y];
        if (cell.isBridge && cell.bridgeIntact && this.bridgeInstanced) {
          const bridgeTopY = cell.elevation * ELEVATION_HEIGHT - 0.14;
          _dummy.position.set((x + 0.5) * this.tileSize, bridgeTopY, (y + 0.5) * this.tileSize);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          tierColor.setHex(cell.isFragileBridge ? 0x927858 : 0x64748b);
          this.bridgeInstanced.setColorAt(bCount, tierColor);
          this.bridgeInstanced.setMatrixAt(bCount++, _dummy.matrix);

          if (this.cliffsideMode && this.bridgePierInstanced && pierCount < this.bridgePierInstanced.instanceMatrix.count) {
            const isOuterBridgeEdge = CARDINAL_DIRS.some((d) => {
              const nx = x + d.x;
              const ny = y + d.y;
              return this.inBounds(nx, ny) && this.cells[nx][ny].isVoid;
            });
            if (isOuterBridgeEdge && (x + y) % 3 === 0) {
              const pierH = Math.max(1.5, bridgeTopY - cliffBottomY);
              _dummy.position.set(
                (x + 0.5) * this.tileSize,
                cliffBottomY + pierH * 0.5,
                (y + 0.5) * this.tileSize
              );
              _dummy.rotation.set(0, 0, 0);
              _dummy.scale.set(1, pierH, 1);
              _dummy.updateMatrix();
              this.bridgePierInstanced.setMatrixAt(pierCount++, _dummy.matrix);
            }
          }
        } else if (this.cliffsideMode && !cell.isVoid) {
          const floorTopY = cell.elevation * ELEVATION_HEIGHT;
          const plinthTopY = cell.elevation <= 0 ? floorTopY - 0.24 : floorTopY;
          const totalHeight = Math.max(0.5, plinthTopY - cliffBottomY);
          const scaleY = totalHeight / ELEVATION_HEIGHT;
          _dummy.position.set(
            (x + 0.5) * this.tileSize,
            cliffBottomY + totalHeight * 0.5,
            (y + 0.5) * this.tileSize
          );
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(1, scaleY, 1);
          _dummy.updateMatrix();
          tierColor.setHex(cell.elevation >= 3 ? 0x94a3b8 : cell.elevation === 2 ? 0x64748b : cell.elevation === 1 ? 0x475569 : 0x3b3836);
          this.platformInstanced.setColorAt(count, tierColor);
          this.platformInstanced.setMatrixAt(count++, _dummy.matrix);

          // Spawn craggy cliff-rock skirts tucked cleanly below the floor rim along outer void edges
          if (this.cliffRockInstanced && rockCount < this.cliffRockInstanced.instanceMatrix.count) {
            let edgeDir = null;
            for (const d of CARDINAL_DIRS) {
              const nx = x + d.x;
              const ny = y + d.y;
              if (!this.inBounds(nx, ny) || this.cells[nx][ny].isVoid) {
                edgeDir = d;
                break;
              }
            }
            if (edgeDir) {
              const hash = ((x * 73856093) ^ (y * 19349663)) >>> 0;
              const rockRadius = this.tileSize * 0.46;
              const rockScaleY = 1.6 + (hash % 3) * 0.4;
              const rockCenterY = floorTopY - 0.36 - rockRadius * rockScaleY;
              const rockPalette = [0x3c3734, 0x4a433e, 0x2f2d2c];
              _dummy.position.set(
                (x + 0.5 + edgeDir.x * 0.42) * this.tileSize,
                rockCenterY,
                (y + 0.5 + edgeDir.y * 0.42) * this.tileSize
              );
              _dummy.rotation.set(0, (hash % 7) * 0.55, 0);
              _dummy.scale.set(0.95 + (hash % 3) * 0.12, rockScaleY, 0.95 + ((hash >> 2) % 3) * 0.12);
              _dummy.updateMatrix();
              tierColor.setHex(rockPalette[hash % rockPalette.length]);
              this.cliffRockInstanced.setColorAt(rockCount, tierColor);
              this.cliffRockInstanced.setMatrixAt(rockCount++, _dummy.matrix);
            }
          }
        } else if (cell.elevation > 0) {
          const tiers = cell.elevation + 1; // Full-depth plinth down to y = -1
          _dummy.position.set(
            (x + 0.5) * this.tileSize,
            (cell.elevation - 1) * ELEVATION_HEIGHT * 0.5,
            (y + 0.5) * this.tileSize
          );
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(1, tiers, 1);
          _dummy.updateMatrix();
          tierColor.setHex(cell.elevation >= 3 ? 0x94a3b8 : cell.elevation === 2 ? 0x64748b : 0x475569);
          this.platformInstanced.setColorAt(count, tierColor);
          this.platformInstanced.setMatrixAt(count++, _dummy.matrix);
        } else if (cell.elevation === 0 && !cell.isVoid && !cell.isStair) {
          // Retaining wall plinth when bordering a sunken (-1) trench
          let nearSunken = false;
          for (const d of CARDINAL_DIRS) {
            const nx = x + d.x;
            const ny = y + d.y;
            if (this.inBounds(nx, ny) && this.cells[nx][ny].elevation === -1) {
              nearSunken = true;
              break;
            }
          }
          if (nearSunken) {
            _dummy.position.set((x + 0.5) * this.tileSize, -ELEVATION_HEIGHT * 0.5, (y + 0.5) * this.tileSize);
            _dummy.rotation.set(0, 0, 0);
            _dummy.scale.set(1, 1, 1);
            _dummy.updateMatrix();
            tierColor.setHex(0x334155);
            this.platformInstanced.setColorAt(count, tierColor);
            this.platformInstanced.setMatrixAt(count++, _dummy.matrix);
          }
        }
      }
    }
    this.platformInstanced.count = count;
    this.platformInstanced.instanceMatrix.needsUpdate = true;
    if (this.platformInstanced.instanceColor) this.platformInstanced.instanceColor.needsUpdate = true;
    this.platformInstanced.computeBoundingSphere();
    if (this.bridgeInstanced) {
      this.bridgeInstanced.count = bCount;
      this.bridgeInstanced.instanceMatrix.needsUpdate = true;
      if (this.bridgeInstanced.instanceColor) this.bridgeInstanced.instanceColor.needsUpdate = true;
      this.bridgeInstanced.computeBoundingSphere();
    }
    if (this.cliffRockInstanced) {
      this.cliffRockInstanced.count = rockCount;
      this.cliffRockInstanced.instanceMatrix.needsUpdate = true;
      if (rockCount > 0 && this.cliffRockInstanced.instanceColor) {
        this.cliffRockInstanced.instanceColor.needsUpdate = true;
      }
      this.cliffRockInstanced.computeBoundingSphere();
    }
    if (this.bridgePierInstanced) {
      this.bridgePierInstanced.count = pierCount;
      this.bridgePierInstanced.instanceMatrix.needsUpdate = true;
      this.bridgePierInstanced.computeBoundingSphere();
    }
  }

  _rebuildCoverInstances() {
    const { half, full, wall } = this.coverInstanced;
    if (!half || !full || !wall) return;
    let cHalf = 0, cFull = 0, cWall = 0;

    for (let x = 0; x < this.width; x++) {
      for (let y = 0; y < this.height; y++) {
        const cell = this.cells[x][y];
        if (cell.cover === CoverType.NONE || cell.visual) continue;
        const elevY = this.getElevationY(x, y);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);

        if (cell.cover === CoverType.HALF) {
          _dummy.position.set((x + 0.5) * this.tileSize, elevY + 0.44, (y + 0.5) * this.tileSize);
          _dummy.updateMatrix();
          half.setMatrixAt(cHalf++, _dummy.matrix);
        } else if (cell.cover === CoverType.FULL) {
          _dummy.position.set((x + 0.5) * this.tileSize, elevY + 1.175, (y + 0.5) * this.tileSize);
          _dummy.updateMatrix();
          full.setMatrixAt(cFull++, _dummy.matrix);
        } else if (cell.cover === CoverType.WALL) {
          const ts = this.tileSize;
          const cx = (x + 0.5) * ts;
          const cz = (y + 0.5) * ts;
          let placedEdge = false;

          const edges = [
            { dx: 0, dy: -1, ox: 0, oz: -0.42 * ts, ry: 0 },
            { dx: 0, dy: 1,  ox: 0, oz:  0.42 * ts, ry: 0 },
            { dx: -1, dy: 0, ox: -0.42 * ts, oz: 0, ry: Math.PI / 2 },
            { dx: 1, dy: 0,  ox:  0.42 * ts, oz: 0, ry: Math.PI / 2 }
          ];

          for (const e of edges) {
            const nx = x + e.dx;
            const ny = y + e.dy;
            if (this.inBounds(nx, ny) && this.cells[nx][ny].cover !== CoverType.WALL) {
              const nElevY = this.getElevationY(nx, ny);
              _dummy.position.set(cx + e.ox, nElevY + 1.375, cz + e.oz);
              _dummy.rotation.set(0, e.ry, 0);
              _dummy.scale.set(1, 1, 1);
              _dummy.updateMatrix();
              wall.setMatrixAt(cWall++, _dummy.matrix);
              placedEdge = true;
            }
          }

          if (!placedEdge) {
            const diags = [
              { dx: -1, dy: -1 }, { dx: 1, dy: -1 }, { dx: -1, dy: 1 }, { dx: 1, dy: 1 }
            ];
            for (const d of diags) {
              const nx = x + d.dx;
              const ny = y + d.dy;
              if (this.inBounds(nx, ny) && this.cells[nx][ny].cover !== CoverType.WALL) {
                const nElevY = this.getElevationY(nx, ny);
                _dummy.position.set(cx + d.dx * 0.42 * ts, nElevY + 1.375, cz + d.dy * 0.42 * ts);
                _dummy.rotation.set(0, 0, 0);
                _dummy.scale.set(0.22, 1, 1.1);
                _dummy.updateMatrix();
                wall.setMatrixAt(cWall++, _dummy.matrix);
                break;
              }
            }
          }
        }
      }
    }

    for (const surf of this.surfaceRegistry.surfaces.values()) {
      if (surf.id === 'surface_0') continue;
      for (const cell of surf.cells.values()) {
        if (cell.cover === CoverType.NONE || cell.visual) continue;
        const elevY = cell.worldY;
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        if (cell.cover === CoverType.HALF) {
          _dummy.position.set((cell.x + 0.5) * this.tileSize, elevY + 0.44, (cell.y + 0.5) * this.tileSize);
          _dummy.updateMatrix();
          half.setMatrixAt(cHalf++, _dummy.matrix);
        } else if (cell.cover === CoverType.FULL) {
          _dummy.position.set((cell.x + 0.5) * this.tileSize, elevY + 1.175, (cell.y + 0.5) * this.tileSize);
          _dummy.updateMatrix();
          full.setMatrixAt(cFull++, _dummy.matrix);
        }
      }
    }

    half.count = cHalf;
    full.count = cFull;
    wall.count = cWall;
    half.instanceMatrix.needsUpdate = true;
    full.instanceMatrix.needsUpdate = true;
    wall.instanceMatrix.needsUpdate = true;
  }

  _updateFogOverlay() {
    if (!this.fogUnseenInstanced || !this.fogExploredInstanced) return;
    const total = this.width * this.height;
    if (!this._lastFogVis || this._lastFogVis.length !== total) {
      this._lastFogVis = new Int8Array(total).fill(-1);
    }
    let idx = 0;
    let dirtyUnseen = false;
    let dirtyExplored = false;
    _dummy.rotation.set(0, 0, 0);

    for (let x = 0; x < this.width; x++) {
      for (let y = 0; y < this.height; y++) {
        const cell = this.cells[x][y];
        const vis = cell.visibility;
        if (this._lastFogVis[idx] === vis) {
          idx++;
          continue;
        }
        this._lastFogVis[idx] = vis;
        dirtyUnseen = true;
        dirtyExplored = true;

        const wx = (x + 0.5) * this.tileSize;
        const wz = (y + 0.5) * this.tileSize;
        const elevY = this.getElevationY(x, y);

        if (vis === VisibilityState.UNSEEN) {
          // Stage 0: Pitch-black opaque shroud (keep void tiles low in cliffside mode)
          if (this.cliffsideMode && cell.isVoid) {
            _dummy.position.set(wx, -6.5, wz);
            _dummy.scale.set(1, 0.35, 1);
          } else {
            _dummy.position.set(wx, elevY + 1.4, wz);
            _dummy.scale.set(1, 1, 1);
          }
          _dummy.updateMatrix();
          this.fogUnseenInstanced.setMatrixAt(idx, _dummy.matrix);

          _dummy.position.set(0, -100, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          this.fogExploredInstanced.setMatrixAt(idx, _dummy.matrix);
        } else if (vis === VisibilityState.EXPLORED) {
          // Stage 1: Explored, not currently visible -> ~52% translucent cool dark-slate veil
          _dummy.position.set(0, -100, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          this.fogUnseenInstanced.setMatrixAt(idx, _dummy.matrix);

          if (cell.isVoid) {
            _dummy.position.set(0, -100, 0);
            _dummy.scale.setScalar(0.001);
          } else {
            let veilHeight = 0.22;
            if (cell.cover === CoverType.WALL) veilHeight = 2.65;
            else if (cell.cover === CoverType.FULL) veilHeight = 2.25;
            else if (cell.cover === CoverType.HALF) veilHeight = 1.15;
            _dummy.position.set(wx, elevY + veilHeight * 0.5, wz);
            _dummy.scale.set(1, veilHeight, 1);
          }
          _dummy.updateMatrix();
          this.fogExploredInstanced.setMatrixAt(idx, _dummy.matrix);
        } else {
          // Stage 2: Explored & Visible -> completely clear
          _dummy.position.set(0, -100, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          this.fogUnseenInstanced.setMatrixAt(idx, _dummy.matrix);
          this.fogExploredInstanced.setMatrixAt(idx, _dummy.matrix);
        }
        idx++;
      }
    }
    if (dirtyUnseen) this.fogUnseenInstanced.instanceMatrix.needsUpdate = true;
    if (dirtyExplored) this.fogExploredInstanced.instanceMatrix.needsUpdate = true;
  }

  _spawnLadderMesh(lower, upper) {
    const dx = upper.x - lower.x;
    const dy = upper.y - lower.y;
    const group = new THREE.Group();
    const railMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.55, roughness: 0.35 });

    const railGeo = new THREE.BoxGeometry(0.1, ELEVATION_HEIGHT + 0.2, 0.1);
    const leftRail = new THREE.Mesh(railGeo, railMat);
    leftRail.position.set(-0.35, ELEVATION_HEIGHT * 0.5, this.tileSize * 0.42);
    const rightRail = new THREE.Mesh(railGeo, railMat);
    rightRail.position.set(0.35, ELEVATION_HEIGHT * 0.5, this.tileSize * 0.42);
    group.add(leftRail, rightRail);

    const rungGeo = new THREE.BoxGeometry(0.75, 0.08, 0.08);
    for (let i = 1; i <= 5; i++) {
      const rung = new THREE.Mesh(rungGeo, railMat);
      rung.position.set(0, (i / 6) * ELEVATION_HEIGHT, this.tileSize * 0.42);
      group.add(rung);
    }

    group.rotation.y = Math.atan2(dx, dy);
    group.position.set((lower.x + 0.5) * this.tileSize, 0, (lower.y + 0.5) * this.tileSize);
    this.geometryGroup.add(group);
  }

  spawnOrreryProp(worldX, worldZ) {
    const group = new THREE.Group();
    group.position.set(worldX, 0.2, worldZ);

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a34f,
      metalness: 0.85,
      roughness: 0.24
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.3
    });

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), coreMat);
    core.position.y = 2.4;
    group.add(core);

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.08, 12, 48), brassMat);
    ring1.position.y = 2.4;
    group.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.07, 12, 48), brassMat);
    ring2.position.y = 2.4;
    ring2.rotation.x = Math.PI / 3;
    group.add(ring2);

    this.geometryGroup.add(group);
    this.animatedProps.push({
      update: (t) => {
        core.rotation.y = t * 0.9;
        ring1.rotation.y = t * 0.6;
        ring1.rotation.x = Math.sin(t * 0.5) * 0.4;
        ring2.rotation.z = -t * 0.45;
      }
    });
  }

  spawnRelicAltarProp(worldX, worldZ, yOffset = ELEVATION_HEIGHT) {
    const group = new THREE.Group();
    group.position.set(worldX, yOffset, worldZ);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b334d, roughness: 0.75 });
    const runeMat = new THREE.MeshStandardMaterial({
      color: 0xd946ef,
      emissive: 0xa21caf,
      emissiveIntensity: 1.4
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.45, 8), stoneMat);
    base.position.y = 0.22;
    group.add(base);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), runeMat);
    crystal.position.y = 1.35;
    group.add(crystal);

    this.geometryGroup.add(group);
    this.animatedProps.push({
      update: (t) => {
        crystal.rotation.y = t * 0.85;
        crystal.position.y = 1.35 + Math.sin(t * 2.2) * 0.14;
      }
    });
  }

  _spawnPlatformMesh(x, y, elevation) {
    const h = elevation * ELEVATION_HEIGHT;
    const baseGeo = new THREE.BoxGeometry(this.tileSize, h, this.tileSize);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x2d3342,
      roughness: 0.8,
      metalness: 0.18
    });
    const block = new THREE.Mesh(baseGeo, baseMat);
    block.position.set((x + 0.5) * this.tileSize, h * 0.5, (y + 0.5) * this.tileSize);
    block.castShadow = true;
    block.receiveShadow = true;
    block.userData.gridCell = { x, y };
    this.walkableMeshes.push(block);
    this.geometryGroup.add(block);

    // Subtle glowing cyan grid border on top of elevated platform
    const topGeo = new THREE.PlaneGeometry(this.tileSize * 0.96, this.tileSize * 0.96);
    const edges = new THREE.EdgesGeometry(topGeo);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45
    });
    const border = new THREE.LineSegments(edges, lineMat);
    border.rotation.x = -Math.PI / 2;
    border.position.set((x + 0.5) * this.tileSize, h + 0.01, (y + 0.5) * this.tileSize);
    this.geometryGroup.add(border);
  }

  _spawnStairMesh(x, y, dir, baseElevation = 0, stairColor = 0x3b4254) {
    const group = new THREE.Group();
    const steps = 6;
    const stepH = ELEVATION_HEIGHT / steps;
    const stepD = this.tileSize / steps;
    const mat = new THREE.MeshStandardMaterial({
      color: stairColor,
      roughness: 0.78,
      metalness: 0.15
    });

    for (let i = 0; i < steps; i++) {
      const h = (i + 1) * stepH;
      const stepGeo = new THREE.BoxGeometry(this.tileSize * 0.96, h, stepD);
      const step = new THREE.Mesh(stepGeo, mat);
      step.position.set(0, h * 0.5, -this.tileSize * 0.5 + (i + 0.5) * stepD);
      step.castShadow = true;
      step.receiveShadow = true;
      group.add(step);
    }

    // Invisible sloped ramp collider for crisp raycasting on stairs
    const rampLen = Math.hypot(this.tileSize, ELEVATION_HEIGHT);
    const rampGeo = new THREE.PlaneGeometry(this.tileSize, rampLen);
    const rampMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
    const ramp = new THREE.Mesh(rampGeo, rampMat);
    ramp.rotation.x = -Math.PI / 2 - Math.atan2(ELEVATION_HEIGHT, this.tileSize);
    ramp.position.set(0, ELEVATION_HEIGHT * 0.5 + 0.05, 0);
    ramp.userData.gridCell = { x, y };

    // Orient group so +Z points in `dir` (toward upper terrace)
    const angle = Math.atan2(dir.x, dir.y);
    group.rotation.y = angle;
    group.position.set((x + 0.5) * this.tileSize, baseElevation * ELEVATION_HEIGHT, (y + 0.5) * this.tileSize);
    group.add(ramp);

    this.walkableMeshes.push(ramp);
    this.geometryGroup.add(group);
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
    disposeGroup(group, sharedAssets);
  }
}
