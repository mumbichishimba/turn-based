import * as THREE from 'three';
import { CoverType, VisibilityState } from './navConstants.js';
import { ShowcasePbrEngine } from '../scene/showcasePbrEngine.js';
import { angleDiffDeg, closestPointOnSegment, normalizeDeg } from '../battle/contracts.js';

export { CoverType, VisibilityState };

class MinHeap {
  constructor(compareFn) {
    this.items = [];
    this.compare = compareFn;
  }
  get size() {
    return this.items.length;
  }
  push(item) {
    this.items.push(item);
    this._bubbleUp(this.items.length - 1);
  }
  pop() {
    if (!this.items.length) return null;
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      this._sinkDown(0);
    }
    return top;
  }
  _bubbleUp(idx) {
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.compare(this.items[idx], this.items[parent]) >= 0) break;
      const tmp = this.items[idx];
      this.items[idx] = this.items[parent];
      this.items[parent] = tmp;
      idx = parent;
    }
  }
  _sinkDown(idx) {
    const n = this.items.length;
    while (true) {
      let best = idx;
      const l = idx * 2 + 1;
      const r = idx * 2 + 2;
      if (l < n && this.compare(this.items[l], this.items[best]) < 0) best = l;
      if (r < n && this.compare(this.items[r], this.items[best]) < 0) best = r;
      if (best === idx) break;
      const tmp = this.items[idx];
      this.items[idx] = this.items[best];
      this.items[best] = tmp;
      idx = best;
    }
  }
}

export function extractWorldFootPos(obj) {
  if (!obj) return { x: 0, y: 0, z: 0 };
  if (obj.mesh?.position) {
    return {
      x: obj.mesh.position.x,
      y: obj.mesh.position.y - 0.9,
      z: obj.mesh.position.z
    };
  }
  if (obj.worldPos) {
    return { x: obj.worldPos.x ?? 0, y: obj.worldPos.y ?? 0, z: obj.worldPos.z ?? 0 };
  }
  if (typeof obj.x === 'number' && typeof obj.z === 'number') {
    return { x: obj.x, y: obj.y ?? 0, z: obj.z };
  }
  if (obj.gridPos) {
    return { x: (obj.gridPos.x + 0.5) * 2, y: 0, z: (obj.gridPos.y + 0.5) * 2 };
  }
  return { x: 0, y: 0, z: 0 };
}

export class NavWorld3D {
  constructor(scene = null, pbrEngine = null) {
    this.isNavWorld3D = true;
    this.scene = scene;
    this.tileSize = 2.0;
    this.pbr = pbrEngine || new ShowcasePbrEngine();

    this.geometryGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    this.routeGroup = new THREE.Group();
    this.navDebugGroup = new THREE.Group();
    this.lightPoolGroup = new THREE.Group();
    this.fogGroup = new THREE.Group();
    this.navDebugEnabled = false;
    this.navDebugGroup.visible = false;

    if (this.scene?.add) {
      this.scene.add(this.geometryGroup, this.vfxGroup, this.routeGroup, this.navDebugGroup, this.lightPoolGroup, this.fogGroup);
    }

    // Shared reusable geometries (kept alive across floor rebuilds for fast stamping & low GC)
    this.sharedGeos = {
      box: new THREE.BoxGeometry(1, 1, 1),
      rock: new THREE.DodecahedronGeometry(1.0, 0),
      brazierPed: new THREE.CylinderGeometry(0.35, 0.5, 0.9, 8),
      brazierBowl: new THREE.CylinderGeometry(0.6, 0.32, 0.36, 8),
      brazierFlame: new THREE.ConeGeometry(0.34, 0.85, 7),
      crystalMain: new THREE.ConeGeometry(0.38, 1.8, 6),
      crystalSideA: new THREE.ConeGeometry(0.25, 1.25, 6),
      crystalSideB: new THREE.ConeGeometry(0.22, 1.15, 6),
      crateA: new THREE.BoxGeometry(1.1, 1.0, 1.1),
      crateB: new THREE.BoxGeometry(0.9, 0.85, 0.9),
      barrel: new THREE.CylinderGeometry(0.4, 0.42, 1.05, 10),
      mossBlade: new THREE.ConeGeometry(0.16, 0.48, 4),
      mossPad: new THREE.CylinderGeometry(1.0, 1.12, 0.04, 7),
      navDot: new THREE.CylinderGeometry(0.24, 0.24, 0.08, 6),
      beaconRing: new THREE.TorusGeometry(0.95, 0.14, 10, 24),
      beaconGem: new THREE.OctahedronGeometry(0.55, 0)
    };
    this._sharedGeoSet = new Set(Object.values(this.sharedGeos));

    // Pooled dynamic PointLights (capped at 6 active lights around cameraTarget for WebGL shader safety)
    this._lightPool = [];
    this._setupLightPool();

    this.fogEnabled = true;
    this.activeSlice = 'all';
    this.worldBounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };

    this.reset();
  }

  _setupLightPool() {
    this._lightPool = [];
    for (let i = 0; i < 6; i++) {
      const pl = new THREE.PointLight(0xfb923c, 0, 22, 1.6);
      pl.visible = false;
      this.lightPoolGroup.add(pl);
      this._lightPool.push(pl);
    }
  }

  reset() {
    this._clearGroup(this.geometryGroup);
    this._clearGroup(this.vfxGroup);
    this._clearGroup(this.routeGroup);
    this._clearGroup(this.navDebugGroup);
    this._clearGroup(this.fogGroup);

    this.decks = [];
    this.discs = [];
    this.bridges = [];
    this.stairs = [];
    this.obstacles = [];
    this.walls = [];
    this.bridgeHeads = [];
    this.portals = [];

    this.nodes = [];
    this.adj = [];
    this._nodeSpatialBins = new Map();
    this._nodeBinSize = 3.2;
    this.reachableSet = new Set();
    this.coveragePct = 100;
    this.cellStep = 2.0;

    this.rooms = [];
    this.roomById = new Map();
    this.edges = [];
    this.edgeById = new Map();
    this.bridgeById = new Map();
    this.coverAnchors = [];
    this.initialHazards = [];
    this.lightAnchors = [];

    this.walkableMeshes = [];
    this.tierBuckets = { 0: [], 4: [], 8: [], 12: [] };
    this.animatedFlames = [];
    this.animatedBeacons = [];
    this.animatedRiftVeins = [];
    this.animatedWaterfalls = [];
    this.animatedWheels = [];
    this.animatedFns = [];
    this.dynamicRockOutcrops = [];
    this.dynamicMossPatches = [];

    this.activeRifts = new Map();
    this.activeBulwarks = [];
    this.combatHazardZones = [];
    this.activeSlice = 'all';

    for (const pl of this._lightPool) {
      pl.intensity = 0;
      pl.visible = false;
    }
  }

  _clearGroup(group) {
    if (!group) return;
    const managedMats = new Set([
      ...Object.values(this.pbr?.mats || {}),
      ...(this.pbr?.cliffVariants || [])
    ]);
    while (group.children.length > 0) {
      const child = group.children.pop();
      child.traverse?.((node) => {
        if (node.geometry && !this._sharedGeoSet.has(node.geometry)) {
          node.geometry.dispose?.();
        }
        if (node.material) {
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          for (const m of mats) {
            if (m && !managedMats.has(m)) m.dispose?.();
          }
        }
      });
    }
  }

  registerToTier(obj, heightVal = 0) {
    if (!obj) return;
    const b = heightVal >= 10 ? 12 : heightVal >= 6.5 ? 8 : heightVal >= 2.5 ? 4 : 0;
    this.tierBuckets[b].push(obj);
  }

  applyTierSlice(sliceVal = 'all') {
    this.activeSlice = String(sliceVal);
    for (const tier of [0, 4, 8, 12]) {
      const vis = this.activeSlice === 'all' || Number(this.activeSlice) === tier;
      for (const obj of this.tierBuckets[tier]) {
        if (obj) obj.visible = vis;
      }
    }
  }

  addLightAnchor(x, y, z, color = 0xfb923c, intensity = 1.4, distance = 18) {
    this.lightAnchors.push({ x, y, z, color, intensity, distance });
  }

  updateLightsForCamera(targetVec3) {
    if (!this._lightPool.length) return;
    if (!this.lightAnchors.length || !targetVec3) {
      for (const pl of this._lightPool) {
        pl.visible = false;
        pl.intensity = 0;
      }
      return;
    }

    const tx = targetVec3.x ?? 0;
    const tz = targetVec3.z ?? 0;
    const candidates = [];
    for (let i = 0; i < this.lightAnchors.length; i++) {
      const la = this.lightAnchors[i];
      const dSq = (la.x - tx) * (la.x - tx) + (la.z - tz) * (la.z - tz);
      if (dSq <= 75 * 75) {
        candidates.push({ la, dSq });
      }
    }
    candidates.sort((a, b) => a.dSq - b.dSq);

    for (let i = 0; i < this._lightPool.length; i++) {
      const pl = this._lightPool[i];
      const pick = candidates[i]?.la;
      if (pick) {
        pl.position.set(pick.x, pick.y, pick.z);
        pl.color.setHex(pick.color);
        pl.intensity = pick.intensity;
        pl.distance = pick.distance;
        pl.visible = true;
      } else {
        pl.intensity = 0;
        pl.visible = false;
      }
    }
  }

  registerObstacle(x, z, hw, hd, yMin, yMax, optsOrShape = 'box') {
    const opts = typeof optsOrShape === 'string' ? { shape: optsOrShape } : (optsOrShape || {});
    const ob = {
      id: opts.id || `ob_${this.obstacles.length}`,
      x,
      z,
      hw,
      hd,
      yMin,
      yMax,
      shape: opts.shape || 'box',
      tier: opts.tier || ((yMax - yMin) >= 1.85 ? 'HIGH' : 'LOW'),
      destructible: opts.destructible ?? ((yMax - yMin) < 1.85),
      destroyed: false,
      mesh: opts.mesh || null,
      roomId: opts.roomId ?? -1
    };
    this.obstacles.push(ob);
    return ob;
  }

  registerWall(x1, z1, x2, z2, y, h, opts = {}) {
    const wall = {
      x1,
      z1,
      x2,
      z2,
      y,
      h,
      tier: h >= 1.8 ? 'HIGH' : 'LOW',
      mesh: opts.mesh || null,
      roomId: opts.roomId ?? -1
    };
    this.walls.push(wall);
    return wall;
  }

  // -------------------------------------------------------------------------
  // Continuous 3D Surface Sampling & Spatial Queries
  // -------------------------------------------------------------------------
  sampleWalkableSurface(x, z, refY = null, maxStepDelta = 2.4) {
    let best = null;
    let bestDiff = Infinity;

    const consider = (surf, sy, kind, bonus = 0) => {
      if (refY === null) {
        if (!best || sy > best.y + 0.001) {
          best = {
            kind,
            y: sy,
            roomId: surf.roomId ?? -1,
            bridgeId: kind === 'bridge' ? surf.id : null,
            isFragile: Boolean(surf.isFragile),
            splintered: Boolean(surf.splintered),
            surface: surf
          };
        }
      } else {
        const diff = Math.abs(sy - refY) - bonus;
        if (Math.abs(sy - refY) <= maxStepDelta && diff < bestDiff) {
          bestDiff = diff;
          best = {
            kind,
            y: sy,
            roomId: surf.roomId ?? -1,
            bridgeId: kind === 'bridge' ? surf.id : null,
            isFragile: Boolean(surf.isFragile),
            splintered: Boolean(surf.splintered),
            surface: surf
          };
        }
      }
    };

    for (let i = 0; i < this.stairs.length; i++) {
      const st = this.stairs[i];
      const dx = st.x2 - st.x1;
      const dz = st.z2 - st.z1;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 1e-4) continue;
      const len = Math.sqrt(lenSq);
      const t = ((x - st.x1) * dx + (z - st.z1) * dz) / lenSq;
      if (t < -0.15 / len || t > 1 + 0.15 / len) continue;
      const perp = Math.abs((x - st.x1) * (-dz / len) + (z - st.z1) * (dx / len));
      if (perp > (st.width || 2.8) * 0.55 + 0.12) continue;
      const tc = Math.max(0, Math.min(1, t));
      const sy = st.y1 + (st.y2 - st.y1) * tc;
      consider(st, sy, 'stair', 0.08);
    }

    for (let i = 0; i < this.bridges.length; i++) {
      const br = this.bridges[i];
      if (br.intact === false) continue;
      if (br.edgeId) {
        const edge = this.edgeById.get(br.edgeId);
        if (edge?.sealed) {
          // Allow standing up to bridge approach, block stepping far into sealed barrier
        }
      }
      const dx = br.x2 - br.x1;
      const dz = br.z2 - br.z1;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 1e-4) continue;
      const len = Math.sqrt(lenSq);
      const t = ((x - br.x1) * dx + (z - br.z1) * dz) / lenSq;
      if (t < -0.45 / len || t > 1 + 0.45 / len) continue;
      const perp = Math.abs((x - br.x1) * (-dz / len) + (z - br.z1) * (dx / len));
      if (perp > (br.width || 2.8) * 0.52 + 0.14) continue;
      consider(br, br.y, 'bridge', 0.04);
    }

    for (let i = 0; i < this.decks.length; i++) {
      const dk = this.decks[i];
      const hw = dk.w * 0.5 + 0.14;
      const hd = dk.d * 0.5 + 0.14;
      if (Math.abs(x - dk.x) <= hw && Math.abs(z - dk.z) <= hd) {
        consider(dk, dk.y, 'deck', 0);
      }
    }

    for (let i = 0; i < this.discs.length; i++) {
      const dc = this.discs[i];
      if (Math.hypot(x - dc.x, z - dc.z) <= dc.r + 0.14) {
        consider(dc, dc.y, 'disc', 0);
      }
    }

    return best;
  }

  getGroundHeightAt(x, z, refY = null) {
    const samp = this.sampleWalkableSurface(x, z, refY, 3.0);
    if (samp) return samp.y;
    const any = this.sampleWalkableSurface(x, z, null);
    if (any) return any.y;
    const nearId = this.findNearestNavNode({ x, y: refY ?? 0, z });
    return nearId >= 0 ? this.nodes[nearId].y : 0;
  }

  isNearBridgeHead(x, y, z) {
    for (let i = 0; i < this.bridgeHeads.length; i++) {
      const bh = this.bridgeHeads[i];
      if (Math.abs(y - bh.y) <= 1.6 && Math.hypot(x - bh.x, z - bh.z) < (bh.r ?? 2.6)) {
        return true;
      }
    }
    return false;
  }

  segIntersectsWall(ax, az, bx, bz, yMid, ignoreBridgeHeads = false) {
    if (!ignoreBridgeHeads) {
      for (let i = 0; i < this.bridgeHeads.length; i++) {
        const bh = this.bridgeHeads[i];
        if (Math.abs(yMid - bh.y) <= 2.4 && (Math.hypot(ax - bh.x, az - bh.z) < bh.r || Math.hypot(bx - bh.x, bz - bh.z) < bh.r)) {
          return false;
        }
      }
    }
    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      if (yMid < w.y - 0.6 || yMid > w.y + w.h + 0.4) continue;
      const x1 = ax, y1 = az, x2 = bx, y2 = bz;
      const x3 = w.x1, y3 = w.z1, x4 = w.x2, y4 = w.z2;
      const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
      if (Math.abs(denom) < 1e-6) continue;
      const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
      const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
      if (t > 0.04 && t < 0.96 && u > 0.01 && u < 0.99) return true;
    }
    return false;
  }

  isBlockedByObstacle(x, y, z, radius = 0.0, ignoreBridgeHeads = false) {
    if (!ignoreBridgeHeads) {
      for (let i = 0; i < this.bridgeHeads.length; i++) {
        const bh = this.bridgeHeads[i];
        if (Math.abs(y - bh.y) <= 1.4 && Math.hypot(x - bh.x, z - bh.z) < 2.2) return false;
      }
    }
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.destroyed) continue;
      if (y < o.yMin - 0.28 || y > o.yMax + 0.25) continue;
      if (o.shape === 'circle') {
        if (Math.hypot(x - o.x, z - o.z) < o.hw + radius) return true;
      } else {
        if (Math.abs(x - o.x) < o.hw + radius && Math.abs(z - o.z) < o.hd + radius) return true;
      }
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // Unified 3D A* NavGraph Construction & Verification
  // -------------------------------------------------------------------------
  buildNavGraph(stepSize = 2.0) {
    this.cellStep = stepSize;
    this.nodes = [];
    this.adj = [];
    this._nodeSpatialBins = new Map();
    const binSize = Math.max(2.6, stepSize * 1.62);
    this._nodeBinSize = binSize;

    const nodeMap = new Map();
    const endpointNodeIds = [];

    const addNode = (x, y, z, kind, meta = {}) => {
      const key = `${Math.round(x * 2)}_${Math.round(y * 2)}_${Math.round(z * 2)}`;
      if (nodeMap.has(key)) {
        const existingId = nodeMap.get(key);
        const existing = this.nodes[existingId];
        if (existing && meta.bridgeId && !existing.bridgeId) existing.bridgeId = meta.bridgeId;
        if (existing && meta.edgeId && !existing.edgeId) existing.edgeId = meta.edgeId;
        if (existing && (existing.roomId === undefined || existing.roomId < 0) && meta.roomId >= 0) existing.roomId = meta.roomId;
        return existingId;
      }
      const id = this.nodes.length;
      const node = {
        id,
        x,
        y,
        z,
        kind,
        roomId: meta.roomId ?? -1,
        bridgeId: meta.bridgeId ?? null,
        edgeId: meta.edgeId ?? null
      };
      this.nodes.push(node);
      this.adj.push([]);
      nodeMap.set(key, id);

      const bx = Math.floor(x / binSize);
      const bz = Math.floor(z / binSize);
      const bk = `${bx}_${bz}`;
      let list = this._nodeSpatialBins.get(bk);
      if (!list) {
        list = [];
        this._nodeSpatialBins.set(bk, list);
      }
      list.push(id);
      return id;
    };

    const linkBidirectional = (aId, bId, weightMult = 1.0) => {
      if (aId < 0 || bId < 0 || aId === bId) return;
      if (this.adj[aId].some((e) => e.to === bId)) return;
      const a = this.nodes[aId];
      const b = this.nodes[bId];
      const cost = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * weightMult;
      const bridgeId = a.bridgeId || b.bridgeId || null;
      const edgeId = a.edgeId || b.edgeId || null;
      this.adj[aId].push({ to: bId, cost, bridgeId, edgeId });
      this.adj[bId].push({ to: aId, cost, bridgeId, edgeId });
    };

    // 1. Sample decks
    for (const dk of this.decks) {
      const x0 = dk.x - dk.w * 0.5 + 0.8;
      const x1 = dk.x + dk.w * 0.5 - 0.8;
      const z0 = dk.z - dk.d * 0.5 + 0.8;
      const z1 = dk.z + dk.d * 0.5 - 0.8;
      for (let gx = x0; gx <= x1 + 0.01; gx += stepSize) {
        for (let gz = z0; gz <= z1 + 0.01; gz += stepSize) {
          if (!this.isBlockedByObstacle(gx, dk.y, gz, 0.15)) {
            addNode(gx, dk.y, gz, 'floor', { roomId: dk.roomId ?? -1 });
          }
        }
      }
    }

    // 2. Sample circular discs
    for (const dc of this.discs) {
      const rMax = Math.max(0.5, dc.r - 0.65);
      for (let gx = dc.x - rMax; gx <= dc.x + rMax; gx += stepSize) {
        for (let gz = dc.z - rMax; gz <= dc.z + rMax; gz += stepSize) {
          if (Math.hypot(gx - dc.x, gz - dc.z) <= rMax && !this.isBlockedByObstacle(gx, dc.y, gz, 0.15)) {
            addNode(gx, dc.y, gz, 'floor', { roomId: dc.roomId ?? -1 });
          }
        }
      }
    }

    // 3. Sample bridges
    for (const br of this.bridges) {
      const len = Math.hypot(br.x2 - br.x1, br.z2 - br.z1);
      const segs = Math.max(3, Math.ceil(len / (stepSize * 0.8)));
      let prev = -1;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const id = addNode(
          br.x1 + (br.x2 - br.x1) * t,
          br.y,
          br.z1 + (br.z2 - br.z1) * t,
          'bridge',
          { roomId: br.roomId ?? -1, bridgeId: br.id, edgeId: br.edgeId ?? null }
        );
        if (i === 0 || i === segs) endpointNodeIds.push(id);
        if (prev >= 0 && prev !== id) linkBidirectional(prev, id, 1.0);
        prev = id;
      }
    }

    // 4. Sample stairs & ladders
    for (const st of this.stairs) {
      const len = Math.hypot(st.x2 - st.x1, st.y2 - st.y1, st.z2 - st.z1);
      const segs = Math.max(4, Math.ceil(len / (stepSize * 0.75)));
      let prev = -1;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const id = addNode(
          st.x1 + (st.x2 - st.x1) * t,
          st.y1 + (st.y2 - st.y1) * t,
          st.z1 + (st.z2 - st.z1) * t,
          'stair',
          { roomId: st.roomId ?? -1, edgeId: st.edgeId ?? null }
        );
        if (i === 0 || i === segs) endpointNodeIds.push(id);
        if (prev >= 0 && prev !== id) linkBidirectional(prev, id, 1.1);
        prev = id;
      }
    }

    // 5. Add explicit portal nodes
    for (const p of this.portals) {
      p.nodeId = addNode(p.x, p.y, p.z, 'portal', { roomId: p.roomId ?? -1 });
      endpointNodeIds.push(p.nodeId);
    }

    // 6. Connect nearby nodes via spatial hash
    const maxLink = stepSize * 1.62;
    for (let i = 0; i < this.nodes.length; i++) {
      const a = this.nodes[i];
      const bx = Math.floor(a.x / binSize);
      const bz = Math.floor(a.z / binSize);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const bucket = this._nodeSpatialBins.get(`${bx + ox}_${bz + oz}`);
          if (!bucket) continue;
          for (let j = 0; j < bucket.length; j++) {
            const bi = bucket[j];
            if (bi <= i) continue;
            const b = this.nodes[bi];
            const dy = Math.abs(b.y - a.y);
            const maxDy = (a.kind === 'stair' || b.kind === 'stair') ? 1.75 : 1.05;
            if (dy > maxDy) continue;
            const dist = Math.hypot(b.x - a.x, b.z - a.z);
            if (dist > maxLink) continue;
            if (
              a.kind !== 'bridge' && b.kind !== 'bridge' &&
              a.kind !== 'stair' && b.kind !== 'stair' &&
              this.segIntersectsWall(a.x, a.z, b.x, b.z, (a.y + b.y) * 0.5)
            ) {
              continue;
            }
            linkBidirectional(i, bi, 1.0);
          }
        }
      }
    }

    // 6b. Snap bridge, stair, and portal endpoints to nearest floor landings
    const snapRadius = stepSize * 2.15;
    for (const eid of endpointNodeIds) {
      const ep = this.nodes[eid];
      const bx = Math.floor(ep.x / binSize);
      const bz = Math.floor(ep.z / binSize);
      const candidates = [];
      for (let ox = -2; ox <= 2; ox++) {
        for (let oz = -2; oz <= 2; oz++) {
          const bucket = this._nodeSpatialBins.get(`${bx + ox}_${bz + oz}`);
          if (!bucket) continue;
          for (const i of bucket) {
            if (i === eid) continue;
            const n = this.nodes[i];
            const dy = Math.abs(n.y - ep.y);
            if (dy > 1.35) continue;
            const dist = Math.hypot(n.x - ep.x, n.z - ep.z);
            if (dist <= snapRadius) candidates.push({ id: i, d: dist + dy * 1.5 });
          }
        }
      }
      candidates.sort((a, b) => a.d - b.d);
      for (let c = 0; c < Math.min(3, candidates.length); c++) {
        linkBidirectional(eid, candidates[c].id, 1.0);
      }
    }

    // 6c. Connected-Components Reachability Audit & Fast Spatial Micro-Gap Repair
    const entNode = this.portals.find((p) => p.type === 'entrance')?.nodeId ?? 0;
    const computeReachable = (startId) => {
      const vis = new Set();
      if (startId < 0 || startId >= this.nodes.length) return vis;
      const q = [startId];
      vis.add(startId);
      let head = 0;
      while (head < q.length) {
        const u = q[head++];
        const edges = this.adj[u];
        for (let i = 0; i < edges.length; i++) {
          const v = edges[i].to;
          if (!vis.has(v)) {
            vis.add(v);
            q.push(v);
          }
        }
      }
      return vis;
    };

    let reachable = computeReachable(entNode);
    const maxStitch = stepSize * 2.75;
    for (let pass = 0; pass < 4 && reachable.size < this.nodes.length; pass++) {
      let bestA = -1;
      let bestB = -1;
      let bestD = maxStitch;
      for (let i = 0; i < this.nodes.length; i++) {
        if (reachable.has(i)) continue;
        const a = this.nodes[i];
        const bx = Math.floor(a.x / binSize);
        const bz = Math.floor(a.z / binSize);
        for (let ox = -2; ox <= 2; ox++) {
          for (let oz = -2; oz <= 2; oz++) {
            const bucket = this._nodeSpatialBins.get(`${bx + ox}_${bz + oz}`);
            if (!bucket) continue;
            for (const rId of bucket) {
              if (!reachable.has(rId)) continue;
              const b = this.nodes[rId];
              const dy = Math.abs(b.y - a.y);
              if (dy > 1.85) continue;
              const d = Math.hypot(b.x - a.x, b.z - a.z);
              if (d < bestD) {
                bestD = d;
                bestA = i;
                bestB = rId;
              }
            }
          }
        }
      }
      if (bestA !== -1 && bestB !== -1) {
        linkBidirectional(bestA, bestB, 1.15);
        reachable = computeReachable(entNode);
      } else {
        break;
      }
    }

    this.reachableSet = reachable;
    this.coveragePct = this.nodes.length ? Math.round((reachable.size / this.nodes.length) * 100) : 0;
    this.rebuildNavDebugVisual();
    return { nodeCount: this.nodes.length, coveragePct: this.coveragePct, reachableCount: reachable.size };
  }

  rebuildNavDebugVisual() {
    this._clearGroup(this.navDebugGroup);
    if (!this.nodes.length) return;
    const matByKind = {
      floor: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      bridge: new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
      stair: new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      portal: new THREE.MeshBasicMaterial({ color: 0xc084fc }),
      isolated: new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    };
    const counts = { floor: 0, bridge: 0, stair: 0, portal: 0, isolated: 0 };
    for (const n of this.nodes) {
      const k = this.reachableSet.has(n.id) ? n.kind : 'isolated';
      counts[k] = (counts[k] || 0) + 1;
    }
    const dummy = new THREE.Object3D();
    for (const k of Object.keys(counts)) {
      if (!counts[k]) continue;
      const im = new THREE.InstancedMesh(this.sharedGeos.navDot, matByKind[k], counts[k]);
      let idx = 0;
      for (const n of this.nodes) {
        const nk = this.reachableSet.has(n.id) ? n.kind : 'isolated';
        if (nk !== k) continue;
        dummy.position.set(n.x, n.y + 0.16, n.z);
        dummy.updateMatrix();
        im.setMatrixAt(idx++, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      this.navDebugGroup.add(im);
    }
  }

  _isNodeBlockedByState(node, opts = {}) {
    if (!node) return true;
    if (node.bridgeId && !opts.ignoreCollapsed) {
      const br = this.bridgeById.get(node.bridgeId);
      if (br && !br.intact) return true;
    }
    if (node.edgeId && !opts.ignoreSeals) {
      const edge = this.edgeById.get(node.edgeId);
      if (edge && edge.sealed) return true;
    }
    return false;
  }

  _isEdgeBlockedByState(edgeObj, opts = {}) {
    if (!edgeObj) return false;
    if (edgeObj.bridgeId && !opts.ignoreCollapsed) {
      const br = this.bridgeById.get(edgeObj.bridgeId);
      if (br && !br.intact) return true;
    }
    if (edgeObj.edgeId && !opts.ignoreSeals) {
      const floorEdge = this.edgeById.get(edgeObj.edgeId);
      if (floorEdge && floorEdge.sealed) return true;
    }
    return false;
  }

  findNearestNavNode(pos, opts = {}) {
    if (!this.nodes.length || !pos) return -1;
    const px = pos.x ?? 0;
    const pz = pos.z ?? 0;
    const py = opts.refY ?? pos.y ?? 0;
    const requireReachable = Boolean(opts.requireReachable);

    const bx = Math.floor(px / this._nodeBinSize);
    const bz = Math.floor(pz / this._nodeBinSize);
    let best = -1;
    let bestD = Infinity;

    for (let ox = -2; ox <= 2; ox++) {
      for (let oz = -2; oz <= 2; oz++) {
        const bucket = this._nodeSpatialBins.get(`${bx + ox}_${bz + oz}`);
        if (!bucket) continue;
        for (let j = 0; j < bucket.length; j++) {
          const i = bucket[j];
          if (requireReachable && !this.reachableSet.has(i)) continue;
          const n = this.nodes[i];
          if (this._isNodeBlockedByState(n, opts)) continue;
          const d = Math.hypot(n.x - px, (n.y - py) * 2.2, n.z - pz);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
    }

    if (best !== -1) return best;

    for (let i = 0; i < this.nodes.length; i++) {
      if (requireReachable && !this.reachableSet.has(i)) continue;
      const n = this.nodes[i];
      if (this._isNodeBlockedByState(n, opts)) continue;
      const d = Math.hypot(n.x - px, (n.y - py) * 2.2, n.z - pz);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  findPathAStar(startIdx, goalIdx, opts = {}) {
    const N = this.nodes.length;
    if (startIdx < 0 || goalIdx < 0 || startIdx >= N || goalIdx >= N) return [];
    if (startIdx === goalIdx) return [this.nodes[startIdx]];

    const goal = this.nodes[goalIdx];
    const gScore = new Float32Array(N).fill(Infinity);
    const fScore = new Float32Array(N).fill(Infinity);
    const cameFrom = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);

    gScore[startIdx] = 0;
    fScore[startIdx] = Math.hypot(
      goal.x - this.nodes[startIdx].x,
      goal.y - this.nodes[startIdx].y,
      goal.z - this.nodes[startIdx].z
    );

    const heap = new MinHeap((a, b) => a.f - b.f);
    heap.push({ id: startIdx, f: fScore[startIdx] });

    while (heap.size > 0) {
      const top = heap.pop();
      const cur = top.id;
      if (closed[cur]) continue;
      if (cur === goalIdx) {
        const path = [];
        let p = cur;
        while (p !== -1) {
          path.push(this.nodes[p]);
          p = cameFrom[p];
        }
        return path.reverse();
      }
      closed[cur] = 1;

      const edges = this.adj[cur];
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const nb = e.to;
        if (closed[nb]) continue;
        if (this._isEdgeBlockedByState(e, opts) || this._isNodeBlockedByState(this.nodes[nb], opts)) continue;

        let mult = 1.0;
        if (e.bridgeId) {
          const br = this.bridgeById.get(e.bridgeId);
          if (br?.isFragile && br.intact) mult = 1.45;
        }
        const tent = gScore[cur] + e.cost * mult;
        if (tent < gScore[nb]) {
          cameFrom[nb] = cur;
          gScore[nb] = tent;
          const nn = this.nodes[nb];
          const f = tent + Math.hypot(goal.x - nn.x, goal.y - nn.y, goal.z - nn.z);
          fScore[nb] = f;
          heap.push({ id: nb, f });
        }
      }
    }
    return [];
  }

  isStraightPathWalkable(a, b, radius = 0.36, opts = {}) {
    const ax = a.x ?? 0;
    const ay = a.y ?? 0;
    const az = a.z ?? 0;
    const bx = b.x ?? 0;
    const by = b.y ?? 0;
    const bz = b.z ?? 0;
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(dist / 0.55));
    let prevY = ay;

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      const samp = this.sampleWalkableSurface(px, pz, prevY, 0.95);
      if (!samp) return false;
      if (samp.bridgeId) {
        const br = this.bridgeById.get(samp.bridgeId);
        if (br && !br.intact) return false;
        if (br?.edgeId && !opts.ignoreSeals) {
          const flEdge = this.edgeById.get(br.edgeId);
          if (flEdge?.sealed) return false;
        }
      }
      if (this.isBlockedByObstacle(px, samp.y, pz, radius)) return false;
      if (this.segIntersectsWall(ax, az, bx, bz, (ay + by) * 0.5)) return false;
      prevY = samp.y;
    }
    return Math.abs(prevY - by) <= 0.95;
  }

  measurePathMeters(points) {
    if (!points || points.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      total += Math.hypot(
        points[i].x - points[i - 1].x,
        (points[i].y - points[i - 1].y) * 0.5,
        points[i].z - points[i - 1].z
      );
    }
    return total;
  }

  clampPathToMeters(points, maxMeters) {
    if (!points || points.length < 2 || !Number.isFinite(maxMeters)) return points || [];
    const out = [new THREE.Vector3(points[0].x, points[0].y, points[0].z)];
    let rem = Math.max(0, maxMeters);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const seg = Math.hypot(b.x - a.x, (b.y - a.y) * 0.5, b.z - a.z);
      if (seg <= rem + 1e-4) {
        out.push(new THREE.Vector3(b.x, b.y, b.z));
        rem -= seg;
      } else {
        if (rem > 0.05) {
          const t = rem / Math.max(0.0001, seg);
          const nx = a.x + (b.x - a.x) * t;
          const nz = a.z + (b.z - a.z) * t;
          const ny = this.getGroundHeightAt(nx, nz, a.y + (b.y - a.y) * t);
          out.push(new THREE.Vector3(nx, ny, nz));
        }
        break;
      }
    }
    return out;
  }

  findNavPath(startPos, endPos, opts = {}) {
    const startFoot = extractWorldFootPos(startPos);
    const endFoot = extractWorldFootPos(endPos);
    const radius = opts.unitRadius ?? 0.35;

    const startSamp = this.sampleWalkableSurface(startFoot.x, startFoot.z, startFoot.y, 1.5);
    const endSamp = this.sampleWalkableSurface(endFoot.x, endFoot.z, opts.endRefY ?? endFoot.y, 2.2)
      || this.sampleWalkableSurface(endFoot.x, endFoot.z, null);
    if (!endSamp) {
      return { points: [], lengthMeters: 0, reachable: false, nodes: [] };
    }

    const sVec = new THREE.Vector3(startFoot.x, startSamp ? startSamp.y : startFoot.y, startFoot.z);
    const eVec = new THREE.Vector3(endFoot.x, endSamp.y, endFoot.z);

    if (Math.hypot(eVec.x - sVec.x, eVec.z - sVec.z) <= 0.12 && Math.abs(eVec.y - sVec.y) <= 0.5) {
      return { points: [sVec, eVec], lengthMeters: 0, reachable: true, nodes: [] };
    }

    if (
      !this.isBlockedByObstacle(eVec.x, eVec.y, eVec.z, radius * 0.5) &&
      this.isStraightPathWalkable(sVec, eVec, radius, opts)
    ) {
      let pts = [sVec, eVec];
      let len = this.measurePathMeters(pts);
      if (opts.maxMeters !== undefined && len > opts.maxMeters) {
        pts = this.clampPathToMeters(pts, opts.maxMeters);
        len = this.measurePathMeters(pts);
      }
      return { points: pts, lengthMeters: len, reachable: true, nodes: [] };
    }

    const startId = this.findNearestNavNode(sVec, { ...opts, refY: sVec.y });
    const goalId = this.findNearestNavNode(eVec, { ...opts, refY: eVec.y });
    if (startId < 0 || goalId < 0) {
      return { points: [], lengthMeters: 0, reachable: false, nodes: [] };
    }

    const rawNodes = this.findPathAStar(startId, goalId, opts);
    if (!rawNodes.length) {
      return { points: [], lengthMeters: 0, reachable: false, nodes: [] };
    }

    const rawPts = [sVec];
    for (const n of rawNodes) rawPts.push(new THREE.Vector3(n.x, n.y, n.z));
    if (!this.isBlockedByObstacle(eVec.x, eVec.y, eVec.z, radius * 0.5)) {
      rawPts.push(eVec);
    }

    // String-pull smoothing for crisp gridless movement lines
    const smoothed = [rawPts[0]];
    let anchor = 0;
    while (anchor < rawPts.length - 1) {
      let far = rawPts.length - 1;
      while (far > anchor + 1) {
        if (this.isStraightPathWalkable(rawPts[anchor], rawPts[far], radius, opts)) break;
        far--;
      }
      smoothed.push(rawPts[far]);
      anchor = far;
    }

    let pts = smoothed;
    let len = this.measurePathMeters(pts);
    if (opts.maxMeters !== undefined && len > opts.maxMeters) {
      pts = this.clampPathToMeters(pts, opts.maxMeters);
      len = this.measurePathMeters(pts);
    }

    return {
      points: pts,
      lengthMeters: len,
      reachable: true,
      nodes: rawNodes.map((n) => n.id)
    };
  }

  getReachableNodes(originPos, maxMeters = 8.0, opts = {}) {
    const startFoot = extractWorldFootPos(originPos);
    const startId = this.findNearestNavNode(startFoot, { ...opts, refY: startFoot.y });
    if (startId < 0) return [];

    const N = this.nodes.length;
    const dist = new Float32Array(N).fill(Infinity);
    dist[startId] = 0;
    const heap = new MinHeap((a, b) => a.d - b.d);
    heap.push({ id: startId, d: 0 });
    const out = [];

    while (heap.size > 0) {
      const top = heap.pop();
      if (top.d > dist[top.id] + 1e-5) continue;
      const node = this.nodes[top.id];
      out.push({ node, distMeters: top.d });
      if (top.d >= maxMeters) continue;

      const edges = this.adj[top.id];
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        if (this._isEdgeBlockedByState(e, opts) || this._isNodeBlockedByState(this.nodes[e.to], opts)) continue;
        const nd = top.d + e.cost;
        if (nd <= maxMeters && nd < dist[e.to]) {
          dist[e.to] = nd;
          heap.push({ id: e.to, d: nd });
        }
      }
    }
    return out;
  }

  moveWorldWithCollision(pos, dx, dz, unit = null, radius = 0.45, otherUnits = []) {
    const minX = this.worldBounds.minX + 0.5;
    const maxX = this.worldBounds.maxX - 0.5;
    const minZ = this.worldBounds.minZ + 0.5;
    const maxZ = this.worldBounds.maxZ - 0.5;

    const footY = (unit?.mesh?.position ? pos.y - 0.9 : pos.y) ?? 0;
    let nextX = Math.max(minX, Math.min(maxX, pos.x + dx));
    let nextZ = Math.max(minZ, Math.min(maxZ, pos.z + dz));
    let hitWall = false;

    const surfBoth = this.sampleWalkableSurface(nextX, nextZ, footY, 1.15);
    if (!surfBoth) {
      const tryX = this.sampleWalkableSurface(nextX, pos.z, footY, 1.15);
      const tryZ = this.sampleWalkableSurface(pos.x, nextZ, footY, 1.15);
      if (tryX && Math.abs(dx) > 1e-6) {
        nextZ = pos.z;
      } else if (tryZ && Math.abs(dz) > 1e-6) {
        nextX = pos.x;
      } else {
        nextX = pos.x;
        nextZ = pos.z;
      }
      hitWall = true;
    }

    const curSamp = this.sampleWalkableSurface(nextX, nextZ, footY, 1.15);
    const curY = curSamp ? curSamp.y : footY;

    // Obstacle & wall resolution
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.obstacles.length; i++) {
        const o = this.obstacles[i];
        if (o.destroyed) continue;
        if (curY < o.yMin - 0.4 || curY > o.yMax + 0.25) continue;
        if (o.shape === 'circle') {
          const minR = o.hw + radius;
          const ox = nextX - o.x;
          const oz = nextZ - o.z;
          const d = Math.hypot(ox, oz);
          if (d < minR) {
            hitWall = true;
            const ux = d > 1e-4 ? ox / d : 1;
            const uz = d > 1e-4 ? oz / d : 0;
            nextX = o.x + ux * minR;
            nextZ = o.z + uz * minR;
          }
        } else {
          const hw = o.hw + radius;
          const hd = o.hd + radius;
          if (Math.abs(nextX - o.x) < hw && Math.abs(nextZ - o.z) < hd) {
            hitWall = true;
            const pushX = hw - Math.abs(nextX - o.x);
            const pushZ = hd - Math.abs(nextZ - o.z);
            if (pushX < pushZ) nextX += nextX < o.x ? -pushX : pushX;
            else nextZ += nextZ < o.z ? -pushZ : pushZ;
          }
        }
      }

      if (this.segIntersectsWall(pos.x, pos.z, nextX, nextZ, curY + 0.5)) {
        const tryOnlyX = !this.segIntersectsWall(pos.x, pos.z, nextX, pos.z, curY + 0.5);
        const tryOnlyZ = !this.segIntersectsWall(pos.x, pos.z, pos.x, nextZ, curY + 0.5);
        if (tryOnlyX) nextZ = pos.z;
        else if (tryOnlyZ) nextX = pos.x;
        else {
          nextX = pos.x;
          nextZ = pos.z;
        }
        hitWall = true;
      }

      for (let i = 0; i < otherUnits.length; i++) {
        const other = otherUnits[i];
        if (!other || other === unit || other.isDead?.() || other.isHiddenInReserve) continue;
        const op = extractWorldFootPos(other);
        if (Math.abs(op.y - curY) > 1.3) continue;
        const minSep = radius + (other.bodyRadius ?? 0.45);
        const ox = nextX - op.x;
        const oz = nextZ - op.z;
        const d = Math.hypot(ox, oz);
        if (d < minSep) {
          const ux = d > 1e-4 ? ox / d : 1;
          const uz = d > 1e-4 ? oz / d : 0;
          nextX = op.x + ux * minSep;
          nextZ = op.z + uz * minSep;
        }
      }
    }

    // Check sealed Aether edges
    for (const edge of this.edges) {
      if (!edge.sealed || !edge.sealPos) continue;
      if (Math.abs(edge.sealPos.y - curY) > 1.5) continue;
      const distSeal = Math.hypot(nextX - edge.sealPos.x, nextZ - edge.sealPos.z);
      if (distSeal < 2.2) {
        const prevDist = Math.hypot(pos.x - edge.sealPos.x, pos.z - edge.sealPos.z);
        if (distSeal < prevDist) {
          nextX = pos.x;
          nextZ = pos.z;
          hitWall = true;
        }
      }
    }

    const finalSamp = this.sampleWalkableSurface(nextX, nextZ, footY, 1.25);
    if (!finalSamp) {
      return false;
    }

    pos.x = nextX;
    pos.z = nextZ;
    if (unit?.mesh?.position === pos) {
      pos.y = finalSamp.y + 0.9;
    } else if (typeof pos.y === 'number') {
      pos.y = finalSamp.y;
    }
    return !hitWall || Math.hypot(pos.x, pos.z) > 0;
  }

  resolveContinuousUnitCollision(pos, unitRadius = 0.45, otherUnits = []) {
    const out = {
      x: Math.max(this.worldBounds.minX + 0.5, Math.min(this.worldBounds.maxX - 0.5, Number(pos.x ?? 0))),
      y: Number(pos.y ?? 0),
      z: Math.max(this.worldBounds.minZ + 0.5, Math.min(this.worldBounds.maxZ - 0.5, Number(pos.z ?? 0)))
    };

    for (let pass = 0; pass < 3; pass++) {
      for (const other of otherUnits || []) {
        if (!other || other.isDead?.() || other.isHiddenInReserve) continue;
        const op = extractWorldFootPos(other);
        if (Math.abs(op.y - out.y) > 1.6) continue;
        const minSep = unitRadius + (other.bodyRadius ?? 0.45) + 0.08;
        let dx = out.x - op.x;
        let dz = out.z - op.z;
        let dist = Math.hypot(dx, dz);
        if (dist < minSep) {
          if (dist < 1e-4) {
            dx = 1;
            dz = 0;
            dist = 1;
          }
          const push = minSep - dist;
          out.x += (dx / dist) * push;
          out.z += (dz / dist) * push;
        }
      }
    }

    const samp = this.sampleWalkableSurface(out.x, out.z, out.y, 1.6);
    if (!samp || this.isBlockedByObstacle(out.x, samp.y, out.z, unitRadius)) {
      const origSamp = this.sampleWalkableSurface(Number(pos.x ?? 0), Number(pos.z ?? 0), out.y, 1.6);
      if (origSamp) {
        out.x = Number(pos.x ?? out.x);
        out.y = origSamp.y;
        out.z = Number(pos.z ?? out.z);
      }
    } else {
      out.y = samp.y;
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // CoverAnchorNodes, 3D Line of Sight, Vision Rays & Destructibles
  // -------------------------------------------------------------------------
  buildCoverAnchors() {
    this.coverAnchors = [];
    const seen = [];

    const addAnchor = (ax, ay, az, dx, dz, coverType, tier, ob = null) => {
      const samp = this.sampleWalkableSurface(ax, az, ay, 0.85);
      if (!samp) return;
      if (this.isBlockedByObstacle(ax, samp.y, az, 0.2, false)) return;
      // Avoid duplicate anchors packed too tightly on the same wall side
      for (const existing of seen) {
        if (
          Math.abs(existing.y - samp.y) <= 0.9 &&
          Math.hypot(existing.x - ax, existing.z - az) < 1.35 &&
          existing.nx * dx + existing.nz * dz > 0.7
        ) {
          return;
        }
      }
      const braceFacingDeg = normalizeDeg((Math.atan2(-dz, -dx) * 180) / Math.PI);
      const anchor = {
        id: `cov_${this.coverAnchors.length}`,
        obstacleId: ob?.id || null,
        obstacle: ob,
        coverType,
        tier,
        snapPosition: { x: ax, y: samp.y, z: az },
        braceFacingDeg,
        outwardNormal: { x: dx, z: dz },
        snapRadiusMeters: 2.5,
        hp: coverType === 'LOW' ? 40 : 90,
        maxHp: coverType === 'LOW' ? 40 : 90,
        destroyed: false
      };
      this.coverAnchors.push(anchor);
      seen.push({ x: ax, y: samp.y, z: az, nx: dx, nz: dz });
    };

    const cardinals = [
      { dx: 0, dz: 1 },
      { dx: 0, dz: -1 },
      { dx: 1, dz: 0 },
      { dx: -1, dz: 0 }
    ];

    for (const ob of this.obstacles) {
      if (ob.destroyed) continue;
      if (Math.max(ob.hw, ob.hd) > 4.5) continue; // skip huge structural monument cores
      const tier = ob.tier === 'HIGH' ? 'HIGH' : 'LOW';
      for (const d of cardinals) {
        const ax = ob.x + d.dx * (ob.hw + 0.72);
        const az = ob.z + d.dz * (ob.hd + 0.72);
        addAnchor(ax, ob.yMin, az, d.dx, d.dz, tier, tier, ob);
      }
    }

    for (const w of this.walls) {
      if (w.h < 0.8) continue;
      const dx = w.x2 - w.x1;
      const dz = w.z2 - w.z1;
      const len = Math.hypot(dx, dz);
      if (len < 1.5) continue;
      const nx = -dz / len;
      const nz = dx / len;
      const tier = w.h >= 1.8 ? 'HIGH' : 'LOW';
      const steps = Math.max(1, Math.min(4, Math.floor(len / 3.2)));
      for (let i = 1; i <= steps; i++) {
        const t = i / (steps + 1);
        const mx = w.x1 + dx * t;
        const mz = w.z1 + dz * t;
        addAnchor(mx + nx * 0.95, w.y, mz + nz * 0.95, nx, nz, tier, tier, null);
        addAnchor(mx - nx * 0.95, w.y, mz - nz * 0.95, -nx, -nz, tier, tier, null);
      }
    }

    return this.coverAnchors;
  }

  hasLineOfSight3D(fromPos, toPos, hazardZones = this.combatHazardZones) {
    const f = extractWorldFootPos(fromPos);
    const t = extractWorldFootPos(toPos);
    const dx = t.x - f.x;
    const dz = t.z - f.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.3) return true;

    const steps = Math.max(4, Math.ceil(dist / 0.55));
    for (let i = 1; i < steps; i++) {
      const ratio = i / steps;
      const sx = f.x + dx * ratio;
      const sy = f.y + (t.y - f.y) * ratio + 1.15;
      const sz = f.z + dz * ratio;

      // HIGH cover obstacles
      for (let oi = 0; oi < this.obstacles.length; oi++) {
        const ob = this.obstacles[oi];
        if (ob.destroyed || ob.tier !== 'HIGH') continue;
        if (sy < ob.yMin || sy > ob.yMax) continue;
        if (ob.shape === 'circle') {
          if (Math.hypot(sx - ob.x, sz - ob.z) <= ob.hw * 0.92) return false;
        } else {
          if (Math.abs(sx - ob.x) <= ob.hw * 0.92 && Math.abs(sz - ob.z) <= ob.hd * 0.92) return false;
        }
      }

      // L2 Smoke / Blinding Steam zones
      if (Array.isArray(hazardZones)) {
        for (let hi = 0; hi < hazardZones.length; hi++) {
          const hz = hazardZones[hi];
          if (!hz || hz.layer !== 'L2') continue;
          if (hz.element !== 'SMOKE' && hz.element !== 'STEAM') continue;
          if (Math.abs(sy - ((hz.origin?.y ?? 0) + 1.1)) <= 2.4) {
            const rad = hz.radiusMeters ?? hz.radius ?? 2.6;
            if (Math.hypot(sx - hz.origin.x, sz - hz.origin.z) <= rad) return false;
          }
        }
      }
    }

    // Tall parapet walls
    for (let wi = 0; wi < this.walls.length; wi++) {
      const w = this.walls[wi];
      if (w.h < 1.8) continue;
      const midY = (f.y + t.y) * 0.5 + 1.15;
      if (midY < w.y || midY > w.y + w.h + 0.25) continue;
      const denom = (f.x - t.x) * (w.z1 - w.z2) - (f.z - t.z) * (w.x1 - w.x2);
      if (Math.abs(denom) < 1e-6) continue;
      const uT = ((f.x - w.x1) * (w.z1 - w.z2) - (f.z - w.z1) * (w.x1 - w.x2)) / denom;
      const uW = -((f.x - t.x) * (f.z - w.z1) - (f.z - t.z) * (f.x - w.x1)) / denom;
      if (uT > 0.04 && uT < 0.96 && uW > 0.02 && uW < 0.98) return false;
    }

    return true;
  }

  castVisionRay3D(ox, oy, oz, angleRad, maxDist, hazardZones = this.combatHazardZones) {
    const steps = 16;
    const dx = Math.sin(angleRad);
    const dz = Math.cos(angleRad);
    const probeY = oy + 1.15;

    for (let i = 1; i <= steps; i++) {
      const d = (i / steps) * maxDist;
      const px = ox + dx * d;
      const pz = oz + dz * d;

      for (let oi = 0; oi < this.obstacles.length; oi++) {
        const ob = this.obstacles[oi];
        if (ob.destroyed || ob.tier !== 'HIGH') continue;
        if (probeY < ob.yMin || probeY > ob.yMax) continue;
        if (ob.shape === 'circle') {
          if (Math.hypot(px - ob.x, pz - ob.z) <= ob.hw) return d;
        } else {
          if (Math.abs(px - ob.x) <= ob.hw && Math.abs(pz - ob.z) <= ob.hd) return d;
        }
      }

      if (Array.isArray(hazardZones)) {
        for (let hi = 0; hi < hazardZones.length; hi++) {
          const hz = hazardZones[hi];
          if (!hz || hz.layer !== 'L2') continue;
          if (hz.element !== 'SMOKE' && hz.element !== 'STEAM') continue;
          if (Math.abs(probeY - ((hz.origin?.y ?? 0) + 1.1)) <= 2.4) {
            if (Math.hypot(px - hz.origin.x, pz - hz.origin.z) <= (hz.radiusMeters ?? hz.radius ?? 2.6)) {
              return d;
            }
          }
        }
      }

      for (let wi = 0; wi < this.walls.length; wi++) {
        const w = this.walls[wi];
        if (w.h < 1.8) continue;
        if (probeY < w.y || probeY > w.y + w.h + 0.2) continue;
        const distWall = closestPointOnSegment(px, pz, w.x1, w.z1, w.x2, w.z2).dist;
        if (distWall < 0.4) return d;
      }
    }
    return maxDist;
  }

  getCoverAgainst3D(attackerOrPos, defenderOrPos) {
    const a = extractWorldFootPos(attackerOrPos);
    const d = extractWorldFootPos(defenderOrPos);
    const dist = Math.hypot(a.x - d.x, a.z - d.z);
    if (dist <= 2.15 && Math.abs(a.y - d.y) <= 1.8) return CoverType.NONE; // Melee ignores cover

    const vx = (a.x - d.x) / Math.max(0.001, dist);
    const vz = (a.z - d.z) / Math.max(0.001, dist);
    let best = CoverType.NONE;

    for (let i = 0; i < this.coverAnchors.length; i++) {
      const anch = this.coverAnchors[i];
      if (anch.destroyed) continue;
      if (Math.abs(anch.snapPosition.y - d.y) > 1.2) continue;
      const distAnchor = Math.hypot(d.x - anch.snapPosition.x, d.z - anch.snapPosition.z);
      if (distAnchor > 1.9) continue;
      // Cover wall lies along -outwardNormal from the anchor
      const dot = vx * (-anch.outwardNormal.x) + vz * (-anch.outwardNormal.z);
      if (dot >= 0.3) {
        const cov = anch.coverType === 'HIGH' ? CoverType.FULL : CoverType.HALF;
        if (cov > best) best = cov;
      }
    }

    // Check intervening cover props near defender along threat vector
    const probeX = d.x + vx * 1.4;
    const probeZ = d.z + vz * 1.4;
    for (let oi = 0; oi < this.obstacles.length; oi++) {
      const ob = this.obstacles[oi];
      if (ob.destroyed) continue;
      if (d.y < ob.yMin - 0.3 || d.y > ob.yMax + 0.2) continue;
      const hit = ob.shape === 'circle'
        ? Math.hypot(probeX - ob.x, probeZ - ob.z) <= ob.hw + 0.55
        : Math.abs(probeX - ob.x) <= ob.hw + 0.55 && Math.abs(probeZ - ob.z) <= ob.hd + 0.55;
      if (hit) {
        const cov = ob.tier === 'HIGH' ? CoverType.FULL : CoverType.HALF;
        if (cov > best) best = cov;
      }
    }
    return best;
  }

  getBestAdjacentCover3D(pos) {
    const p = extractWorldFootPos(pos);
    let best = CoverType.NONE;
    for (const anch of this.coverAnchors) {
      if (anch.destroyed) continue;
      if (Math.abs(anch.snapPosition.y - p.y) > 1.2) continue;
      if (Math.hypot(p.x - anch.snapPosition.x, p.z - anch.snapPosition.z) <= 1.9) {
        const cov = anch.coverType === 'HIGH' ? CoverType.FULL : CoverType.HALF;
        if (cov > best) best = cov;
      }
    }
    return best;
  }

  getElevationAimBonus3D(attackerOrPos, defenderOrPos) {
    const a = extractWorldFootPos(attackerOrPos);
    const d = extractWorldFootPos(defenderOrPos);
    const dy = a.y - d.y;
    if (dy >= 2.0) return 15;
    if (dy <= -2.0) return -15;
    return 0;
  }

  getElevationScaledRangeMeters(baseRangeM, fromPos, toPos) {
    if (baseRangeM <= 2.6) return baseRangeM;
    const a = extractWorldFootPos(fromPos);
    const b = extractWorldFootPos(toPos);
    const dy = a.y - b.y;
    if (dy >= 2.0) return baseRangeM + 2.0;
    if (dy <= -4.0) return Math.max(4.0, baseRangeM - 2.0);
    return baseRangeM;
  }

  shatterObstaclesInRadius(origin, radiusMeters = 3.5) {
    const o = extractWorldFootPos(origin);
    const shattered = [];
    for (const ob of this.obstacles) {
      if (ob.destroyed || !ob.destructible || ob.tier === 'HIGH') continue;
      if (Math.abs(ob.yMin - o.y) > 2.6) continue;
      if (Math.hypot(ob.x - o.x, ob.z - o.z) <= radiusMeters + Math.max(ob.hw, ob.hd)) {
        ob.destroyed = true;
        if (ob.mesh) ob.mesh.visible = false;
        shattered.push(ob);
      }
    }
    if (shattered.length > 0) {
      const obIds = new Set(shattered.map((s) => s.id));
      for (const anch of this.coverAnchors) {
        if (obIds.has(anch.obstacleId)) anch.destroyed = true;
      }
    }
    return shattered;
  }

  collapseFragileBridgesInRadius(origin, radiusMeters = 3.5, units = []) {
    const o = extractWorldFootPos(origin);
    const collapsed = [];
    const splintered = [];
    const fallenUnits = [];

    for (const br of this.bridges) {
      if (!br.isFragile || !br.intact) continue;
      if (Math.abs(br.y - o.y) > 2.6) continue;
      const closest = closestPointOnSegment(o.x, o.z, br.x1, br.z1, br.x2, br.z2);
      if (closest.dist > radiusMeters + (br.width || 2.8) * 0.5) continue;

      if (br.isCutEdge) {
        // Critical bridge: splinter into rough footing rather than soft-locking the dungeon floor!
        if (!br.splintered) {
          br.splintered = true;
          splintered.push(br);
        }
        continue;
      }

      br.intact = false;
      if (br.mesh) br.mesh.visible = false;
      collapsed.push(br);

      for (const u of units || []) {
        if (!u || u.isDead?.() || u.isHiddenInReserve) continue;
        const up = extractWorldFootPos(u);
        if (Math.abs(up.y - br.y) > 1.4) continue;
        const uSeg = closestPointOnSegment(up.x, up.z, br.x1, br.z1, br.x2, br.z2);
        if (uSeg.dist <= (br.width || 2.8) * 0.65) {
          const d1 = Math.hypot(up.x - br.x1, up.z - br.z1);
          const d2 = Math.hypot(up.x - br.x2, up.z - br.z2);
          const dx = br.x2 - br.x1;
          const dz = br.z2 - br.z1;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          const ux = dx / len;
          const uz = dz / len;
          const rx = d1 <= d2 ? br.x1 - ux * 0.9 : br.x2 + ux * 0.9;
          const rz = d1 <= d2 ? br.z1 - uz * 0.9 : br.z2 + uz * 0.9;
          const res = this.resolveContinuousUnitCollision({ x: rx, y: br.y, z: rz }, u.bodyRadius ?? 0.45, units);
          if (u.mesh?.position) {
            u.mesh.position.set(res.x, res.y + 0.9, res.z);
          }
          u.gridPos = this.worldToGrid(res);
          fallenUnits.push({ unit: u, rescuePos: res, damage: 6, atDelay: 20 });
        }
      }
    }

    return { collapsed, splintered, fallenUnits };
  }

  // -------------------------------------------------------------------------
  // Room-Based Discovery Fog of War
  // -------------------------------------------------------------------------
  setFogEnabled(enabled) {
    this.fogEnabled = Boolean(enabled);
    this._syncRoomVisibilityMeshes();
  }

  getRoomAtWorldPos(pos) {
    const p = extractWorldFootPos(pos);
    const samp = this.sampleWalkableSurface(p.x, p.z, p.y, 2.5);
    if (samp && samp.roomId >= 0 && this.roomById.has(samp.roomId)) {
      return this.roomById.get(samp.roomId);
    }
    let best = null;
    let bestD = Infinity;
    for (const r of this.rooms) {
      const d = Math.hypot(p.x - r.ox, p.z - r.oz);
      if (d < (r.footprintRadius ?? 34) && d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  recomputeVisibility(playerUnits = []) {
    if (!this.rooms.length) return;
    const alive = (playerUnits || []).filter((u) => u && !u.isDead?.() && !u.isHiddenInReserve);
    for (const u of alive) {
      const up = extractWorldFootPos(u);
      const curRoom = this.getRoomAtWorldPos(up);
      if (curRoom) curRoom.discovered = true;

      for (const rm of this.rooms) {
        if (rm.discovered) continue;
        const dCenter = Math.hypot(up.x - rm.ox, up.z - rm.oz);
        if (dCenter <= Math.max(12, (rm.footprintRadius ?? 28) * 0.85)) {
          rm.discovered = true;
        }
      }
    }

    // Also keep 1-hop connected rooms visible as architectural silhouette neighbors while shrouding undiscovered rooms in 3D Fog of War
    this._syncRoomVisibilityMeshes();
  }

  _ensureRoomFogShroud(r) {
    if (r.fogShroudMesh) return r.fogShroudMesh;
    const roomDecks = this.decks.filter((d) => d.roomId === r.id);
    let minY = r.baseY ?? 0;
    let maxY = minY + 8;
    for (const d of roomDecks) {
      if (d.y < minY) minY = d.y;
      if (d.y + 8 > maxY) maxY = d.y + 8;
    }
    const rad = Math.max(22, (r.footprintRadius ?? 30) * 1.05);
    const height = Math.max(12, maxY - minY + 4);
    const midY = (minY + maxY) * 0.5;
    const geo = new THREE.CylinderGeometry(rad * 0.94, rad * 1.04, height, 20);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0b1324,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(r.ox, midY, r.oz);
    mesh.renderOrder = 2;
    this.fogGroup.add(mesh);
    r.fogShroudMesh = mesh;
    return mesh;
  }

  _syncRoomVisibilityMeshes() {
    if (!this.rooms.length) {
      if (this.fogGroup) this.fogGroup.visible = false;
      return;
    }
    if (this.fogGroup) this.fogGroup.visible = Boolean(this.fogEnabled);
    const discoveredSet = new Set(this.rooms.filter((r) => r.discovered).map((r) => r.id));
    const neighborSet = new Set();
    for (const e of this.edges) {
      if (discoveredSet.has(e.a)) neighborSet.add(e.b);
      if (discoveredSet.has(e.b)) neighborSet.add(e.a);
    }
    for (const r of this.rooms) {
      if (!this.fogEnabled) {
        if (r.group) r.group.visible = true;
        if (r.fogShroudMesh) r.fogShroudMesh.visible = false;
      } else {
        const isNeighbor = neighborSet.has(r.id);
        if (r.group) r.group.visible = r.discovered || isNeighbor;
        const shroud = this._ensureRoomFogShroud(r);
        if (r.discovered) {
          shroud.visible = false;
        } else {
          shroud.visible = true;
          shroud.material.opacity = isNeighbor ? 0.68 : 0.92;
        }
      }
    }
  }

  isWorldPosVisible(pos) {
    if (!this.fogEnabled || !this.rooms.length) return true;
    const rm = this.getRoomAtWorldPos(pos);
    if (!rm) return true; // bridge or open chasm near player
    return Boolean(rm.discovered);
  }

  isWorldPosExplored(pos) {
    return this.isWorldPosVisible(pos);
  }

  // -------------------------------------------------------------------------
  // Compatibility & Combat Surface Helpers
  // -------------------------------------------------------------------------
  worldToGrid(vec3, out = null) {
    const x = Math.floor((vec3?.x ?? 0) / this.tileSize);
    const y = Math.floor((vec3?.z ?? 0) / this.tileSize);
    if (out) {
      out.x = x;
      out.y = y;
      return out;
    }
    return { x, y };
  }

  gridToWorld(gx, gy, yOffset = 0) {
    const wx = (gx + 0.5) * this.tileSize;
    const wz = (gy + 0.5) * this.tileSize;
    return new THREE.Vector3(wx, this.getGroundHeightAt(wx, wz, null) + yOffset, wz);
  }

  getElevation(x, y) {
    const wx = (x + 0.5) * this.tileSize;
    const wz = (y + 0.5) * this.tileSize;
    return Math.round(this.getGroundHeightAt(wx, wz, null) / 3.0);
  }

  getElevationY(x, y) {
    const wx = (x + 0.5) * this.tileSize;
    const wz = (y + 0.5) * this.tileSize;
    return this.getGroundHeightAt(wx, wz, null);
  }

  isCellVisible(x, y) {
    return this.isWorldPosVisible({ x: (x + 0.5) * this.tileSize, z: (y + 0.5) * this.tileSize });
  }

  isCellExplored(x, y) {
    return this.isWorldPosExplored({ x: (x + 0.5) * this.tileSize, z: (y + 0.5) * this.tileSize });
  }

  isSolid(x, y) {
    const wx = (x + 0.5) * this.tileSize;
    const wz = (y + 0.5) * this.tileSize;
    const s = this.sampleWalkableSurface(wx, wz, null);
    if (!s) return true;
    return this.isBlockedByObstacle(wx, s.y, wz, 0.2);
  }

  getCell(x, y) {
    const wx = (x + 0.5) * this.tileSize;
    const wz = (y + 0.5) * this.tileSize;
    const s = this.sampleWalkableSurface(wx, wz, null);
    if (!s) return { x, y, cover: CoverType.WALL, isVoid: true, elevation: 0, worldY: 0, surfaceId: 'surface_0' };
    return {
      x,
      y,
      cover: this.isBlockedByObstacle(wx, s.y, wz, 0.2) ? CoverType.FULL : CoverType.NONE,
      isVoid: false,
      elevation: Math.round(s.y / 3.0),
      worldY: s.y,
      surfaceId: 'surface_0',
      roomId: s.roomId
    };
  }

  setOccupant() {}
  clearAllOccupants() {}
  setCover() {}
  inBounds(x, y) {
    const wx = (x + 0.5) * this.tileSize;
    const wz = (y + 0.5) * this.tileSize;
    return wx >= this.worldBounds.minX && wx <= this.worldBounds.maxX && wz >= this.worldBounds.minZ && wz <= this.worldBounds.maxZ;
  }

  getOccupant() {
    return null;
  }

  canMoveWorldPos(fromPosOrX, toPosOrZ, unitOrRadius = 0.45, maybeRadius = 0.35) {
    if (fromPosOrX && typeof fromPosOrX === 'object' && toPosOrZ && typeof toPosOrZ === 'object') {
      const f = extractWorldFootPos(fromPosOrX);
      const t = extractWorldFootPos(toPosOrZ);
      const r = Number(maybeRadius || (typeof unitOrRadius === 'number' ? unitOrRadius : (unitOrRadius?.bodyRadius ?? 0.38)));
      const samp = this.sampleWalkableSurface(t.x, t.z, f.y, 1.8);
      if (!samp) return false;
      return !this.isBlockedByObstacle(t.x, samp.y, t.z, r);
    }
    const x = Number(fromPosOrX ?? 0);
    const z = Number(toPosOrZ ?? 0);
    const radius = typeof unitOrRadius === 'number' ? unitOrRadius : 0.45;
    const refY = typeof maybeRadius === 'number' ? maybeRadius : null;
    const s = this.sampleWalkableSurface(x, z, refY, 1.5);
    if (!s) return false;
    return !this.isBlockedByObstacle(x, s.y, z, radius);
  }

  canStep(a, b) {
    const ax = typeof a.z === 'number' ? a.x : (a.x + 0.5) * this.tileSize;
    const az = typeof a.z === 'number' ? a.z : (a.y + 0.5) * this.tileSize;
    const bx = typeof b.z === 'number' ? b.x : (b.x + 0.5) * this.tileSize;
    const bz = typeof b.z === 'number' ? b.z : (b.y + 0.5) * this.tileSize;
    const ay = typeof a.z === 'number' && a.y !== undefined ? a.y : this.getGroundHeightAt(ax, az, null);
    const by = typeof b.z === 'number' && b.y !== undefined ? b.y : this.getGroundHeightAt(bx, bz, null);
    return this.isStraightPathWalkable({ x: ax, y: ay, z: az }, { x: bx, y: by, z: bz }, 0.36);
  }

  getCoverAgainst(aPos, dPos) {
    return this.getCoverAgainst3D(aPos, dPos);
  }

  getCoverFacingThreat(defenderPosOrCell, attackerPosOrCell) {
    return this.getCoverAgainst3D(attackerPosOrCell, defenderPosOrCell);
  }

  getBestAdjacentCover(posOrX, maybeY) {
    if (typeof posOrX === 'object' && posOrX) {
      return this.getBestAdjacentCover3D(posOrX);
    }
    return this.getBestAdjacentCover3D({ x: (posOrX + 0.5) * this.tileSize, z: (maybeY + 0.5) * this.tileSize });
  }

  isFlanked(attackerOrPos, defenderOrPos) {
    return this.getCoverAgainst3D(attackerOrPos, defenderOrPos) === CoverType.NONE;
  }

  hasLineOfSight(a, b, hazardZones = this.combatHazardZones) {
    const ax = typeof a.z === 'number' ? a.x : (a.x + 0.5) * this.tileSize;
    const az = typeof a.z === 'number' ? a.z : (a.y + 0.5) * this.tileSize;
    const bx = typeof b.z === 'number' ? b.x : (b.x + 0.5) * this.tileSize;
    const bz = typeof b.z === 'number' ? b.z : (b.y + 0.5) * this.tileSize;
    const ay = a.y !== undefined && typeof a.z === 'number' ? a.y : this.getGroundHeightAt(ax, az, null);
    const by = b.y !== undefined && typeof b.z === 'number' ? b.y : this.getGroundHeightAt(bx, bz, null);
    return this.hasLineOfSight3D({ x: ax, y: ay, z: az }, { x: bx, y: by, z: bz }, hazardZones);
  }

  resolveKnockback(originOrCell, pushDirOrX, dirZOrY, distMetersMaybe, unit = null, units = []) {
    const start = extractWorldFootPos(originOrCell);
    const startCell = originOrCell?.x !== undefined && originOrCell?.z === undefined
      ? originOrCell
      : this.worldToGrid(start);

    let dx = 0;
    let dz = 0;
    let totalM = Number(distMetersMaybe ?? 2.0);
    if (pushDirOrX && typeof pushDirOrX === 'object') {
      dx = Number(pushDirOrX.x ?? 0);
      dz = Number(pushDirOrX.z ?? pushDirOrX.y ?? 0);
      totalM = Number(dirZOrY ?? 2.0);
    } else {
      dx = Number(pushDirOrX ?? 0);
      dz = Number(dirZOrY ?? 0);
    }

    const len = Math.hypot(dx, dz);
    if (len < 1e-4) {
      return { moved: false, newCell: startCell, newWorldPos: start, hitObstacle: false, cliffEdge: false, ledgeDrop: false, dropLevels: 0 };
    }
    const nx = dx / len;
    const nz = dz / len;
    const radius = unit?.bodyRadius ?? 0.45;
    const targetX = start.x + nx * totalM;
    const targetZ = start.z + nz * totalM;

    if (this.isBlockedByObstacle(targetX, start.y, targetZ, radius)) {
      return { moved: false, newCell: startCell, newWorldPos: start, hitObstacle: true, cliffEdge: false, ledgeDrop: false, dropLevels: 0 };
    }

    const cur = { x: start.x, y: start.y, z: start.z };
    const steps = Math.max(1, Math.ceil(totalM / 0.5));
    const stepM = totalM / steps;
    for (let i = 0; i < steps; i++) {
      const moved = this.moveWorldWithCollision(cur, nx * stepM, nz * stepM, unit, radius, units);
      if (!moved) break;
    }

    const distMoved = Math.hypot(cur.x - start.x, cur.z - start.z);
    if (distMoved < 0.35) {
      // Check whether blocked by a lower drop ledge vs solid obstacle
      const lower = this.sampleWalkableSurface(targetX, targetZ, start.y - 6.0, 20.0);
      if (lower && lower.y < start.y - 1.8 && !this.isBlockedByObstacle(targetX, lower.y, targetZ, radius)) {
        const dropLevels = Math.max(1, Math.round((start.y - lower.y) / 3.0));
        const newWorldPos = { x: targetX, y: lower.y, z: targetZ };
        const newCell = { ...this.worldToGrid(newWorldPos), worldPos: newWorldPos, surfaceId: 'nav3d' };
        return { moved: true, newCell, newWorldPos, hitObstacle: false, cliffEdge: true, ledgeDrop: true, dropLevels };
      }
      const noGround = !this.sampleWalkableSurface(targetX, targetZ, start.y, 1.5);
      return {
        moved: false,
        newCell: startCell,
        newWorldPos: start,
        hitObstacle: !noGround,
        cliffEdge: noGround,
        ledgeDrop: false,
        dropLevels: 0
      };
    }

    const dropDelta = start.y - cur.y;
    const ledgeDrop = dropDelta >= 2.0;
    const dropLevels = ledgeDrop ? Math.max(1, Math.round(dropDelta / 3.0)) : 0;
    const newWorldPos = { x: cur.x, y: cur.y, z: cur.z };
    const newCell = { ...this.worldToGrid(newWorldPos), worldPos: newWorldPos, surfaceId: 'nav3d' };
    return {
      moved: true,
      newCell,
      newWorldPos,
      hitObstacle: false,
      cliffEdge: false,
      ledgeDrop,
      dropLevels
    };
  }

  destroyCoverAt(x, y) {
    const wx = (x + 0.5) * this.tileSize;
    const wz = (y + 0.5) * this.tileSize;
    const wy = this.getGroundHeightAt(wx, wz, null);
    return this.shatterObstaclesInRadius({ x: wx, y: wy, z: wz }, 2.4);
  }

  shatterCoverAt(x, y) {
    return this.destroyCoverAt(x, y);
  }

  collapseBridgeAt(x, y, units = []) {
    const wx = (x + 0.5) * this.tileSize;
    const wz = (y + 0.5) * this.tileSize;
    const wy = this.getGroundHeightAt(wx, wz, null);
    return this.collapseFragileBridgesInRadius({ x: wx, y: wy, z: wz }, 3.2, units);
  }

  getMovePath(a, b, maxMeters = Infinity) {
    const ax = typeof a.z === 'number' ? a.x : (a.x + 0.5) * this.tileSize;
    const az = typeof a.z === 'number' ? a.z : (a.y + 0.5) * this.tileSize;
    const bx = typeof b.z === 'number' ? b.x : (b.x + 0.5) * this.tileSize;
    const bz = typeof b.z === 'number' ? b.z : (b.y + 0.5) * this.tileSize;
    const ay = typeof a.z === 'number' && a.y !== undefined ? a.y : this.getGroundHeightAt(ax, az, null);
    const by = typeof b.z === 'number' && b.y !== undefined ? b.y : this.getGroundHeightAt(bx, bz, null);
    const nav = this.findNavPath({ x: ax, y: ay, z: az }, { x: bx, y: by, z: bz }, { maxMeters });
    if (!nav.reachable) return [];
    return nav.points.map((p) => ({
      ...this.worldToGrid(p),
      xWorld: p.x,
      yWorld: p.y,
      zWorld: p.z,
      worldPos: { x: p.x, y: p.y, z: p.z },
      surfaceId: 'nav3d'
    }));
  }

  getReachableCells(origin, rangeTiles = 4) {
    const ox = typeof origin.z === 'number' ? origin.x : (origin.x + 0.5) * this.tileSize;
    const oz = typeof origin.z === 'number' ? origin.z : (origin.y + 0.5) * this.tileSize;
    const oy = typeof origin.z === 'number' && origin.y !== undefined ? origin.y : this.getGroundHeightAt(ox, oz, null);
    const reach = this.getReachableNodes({ x: ox, y: oy, z: oz }, rangeTiles * this.tileSize);
    return reach.map((r) => ({ ...this.worldToGrid(r.node), worldPos: { x: r.node.x, y: r.node.y, z: r.node.z }, surfaceId: 'nav3d', distMeters: r.distMeters }));
  }

  getElevationScaledRange(baseRangeTiles, aPos, bPos) {
    return Math.round(this.getElevationScaledRangeMeters((baseRangeTiles ?? 1) * this.tileSize, aPos, bPos) / this.tileSize);
  }

  findDirectionalMeleeApproach(originPos, targetPos, maxRangeTiles = 4, preferredDir = null) {
    const o = extractWorldFootPos(originPos);
    const t = extractWorldFootPos(targetPos);
    const maxM = (maxRangeTiles ?? 4) * this.tileSize;
    const dirs = preferredDir
      ? [{ x: preferredDir.x, z: preferredDir.z ?? preferredDir.y ?? 0 }, { x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }]
      : [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }];

    let best = null;
    for (const d of dirs) {
      const len = Math.hypot(d.x, d.z) || 1;
      const sx = t.x + (d.x / len) * 1.65;
      const sz = t.z + (d.z / len) * 1.65;
      const samp = this.sampleWalkableSurface(sx, sz, t.y, 1.5);
      if (!samp || this.isBlockedByObstacle(sx, samp.y, sz, 0.44)) continue;
      const nav = this.findNavPath(o, { x: sx, y: samp.y, z: sz }, { maxMeters: maxM });
      if (!nav.reachable) continue;
      if (!best || nav.lengthMeters < best.lengthMeters) {
        best = {
          lengthMeters: nav.lengthMeters,
          stopWorldPos: { x: sx, y: samp.y, z: sz },
          stopCell: { ...this.worldToGrid({ x: sx, z: sz }), worldPos: { x: sx, y: samp.y, z: sz }, surfaceId: 'nav3d' },
          path: nav.points.map((p) => ({ ...this.worldToGrid(p), xWorld: p.x, yWorld: p.y, zWorld: p.z, worldPos: p, surfaceId: 'nav3d' }))
        };
      }
      if (preferredDir) break;
    }
    return best;
  }

  createTelegraphedRift(riftId, centerOrWorld, radiusUnits = 1, damage = 6, source = null) {
    const c = extractWorldFootPos(centerOrWorld);
    const samp = this.sampleWalkableSurface(c.x, c.z, c.y, 2.0);
    const wy = samp ? samp.y : c.y;
    const radiusMeters = radiusUnits <= 2 ? radiusUnits * 2.2 : radiusUnits;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, radiusMeters, 28),
      new THREE.MeshBasicMaterial({ color: 0xd926f2, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(c.x, wy + 0.08, c.z);
    this.vfxGroup.add(ring);

    const rift = {
      id: riftId,
      center: { ...this.worldToGrid({ x: c.x, z: c.z }), xWorld: c.x, yWorld: wy, zWorld: c.z },
      worldCenter: { x: c.x, y: wy, z: c.z },
      radiusMeters,
      damage,
      source,
      visuals: [ring]
    };
    this.activeRifts.set(riftId, rift);
    return [rift.center];
  }

  isInRiftWorld(pos) {
    const p = extractWorldFootPos(pos);
    for (const rift of this.activeRifts.values()) {
      const wc = rift.worldCenter;
      if (Math.abs(wc.y - p.y) > 2.2) continue;
      if (Math.hypot(p.x - wc.x, p.z - wc.z) <= rift.radiusMeters + 0.25) return true;
    }
    return false;
  }

  isInRift(x, y) {
    return this.isInRiftWorld({ x: (x + 0.5) * this.tileSize, z: (y + 0.5) * this.tileSize });
  }

  detonateRift(riftId, units = []) {
    const rift = this.activeRifts.get(riftId);
    if (!rift) return [];
    this.activeRifts.delete(riftId);
    for (const v of rift.visuals || []) this.vfxGroup.remove(v);

    this.shatterObstaclesInRadius(rift.worldCenter, rift.radiusMeters);
    const hits = [];
    for (const u of units || []) {
      if (!u || u.isDead?.() || u.isHiddenInReserve) continue;
      const up = extractWorldFootPos(u);
      if (Math.abs(up.y - rift.worldCenter.y) > 2.2) continue;
      if (Math.hypot(up.x - rift.worldCenter.x, up.z - rift.worldCenter.z) <= rift.radiusMeters + (u.bodyRadius ?? 0.45)) {
        hits.push({ unit: u, cell: u.gridPos, damage: rift.damage, source: rift.source });
      }
    }
    return hits;
  }

  spawnFerricBulwark(posOrX, yOrOwner, ownerIdOrTurns, maybeTurns = 3) {
    let pos, ownerId, durationTurns;
    if (typeof posOrX === 'object') {
      pos = extractWorldFootPos(posOrX);
      ownerId = yOrOwner;
      durationTurns = ownerIdOrTurns ?? 3;
    } else {
      pos = { x: (posOrX + 0.5) * this.tileSize, y: this.getGroundHeightAt((posOrX + 0.5) * 2, (yOrOwner + 0.5) * 2), z: (yOrOwner + 0.5) * this.tileSize };
      ownerId = ownerIdOrTurns;
      durationTurns = maybeTurns;
    }

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 1.05, 0.55),
      this.pbr.mats.crystalCyan
    );
    mesh.position.set(pos.x, pos.y + 0.52, pos.z);
    mesh.castShadow = true;
    this.geometryGroup.add(mesh);

    const ob = this.registerObstacle(pos.x, pos.z, 0.9, 0.35, pos.y, pos.y + 1.1, {
      tier: 'LOW',
      destructible: true,
      mesh
    });
    this.buildCoverAnchors();
    this.activeBulwarks.push({ ob, mesh, ownerId, turnsLeft: durationTurns });
    return true;
  }

  tickBulwarksForOwner(ownerId) {
    for (let i = this.activeBulwarks.length - 1; i >= 0; i--) {
      if (this.activeBulwarks[i].ownerId !== ownerId) continue;
      this.activeBulwarks[i].turnsLeft -= 1;
      if (this.activeBulwarks[i].turnsLeft <= 0) {
        const entry = this.activeBulwarks[i];
        this.activeBulwarks.splice(i, 1);
        entry.ob.destroyed = true;
        if (entry.mesh) entry.mesh.visible = false;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Animation Loop Tick
  // -------------------------------------------------------------------------
  updateVfx(t = 0, dt = 0.016, cameraTarget = null) {
    for (let i = 0; i < this.animatedFlames.length; i++) {
      this.animatedFlames[i].scale.set(1, 0.92 + Math.sin(t * 11 + i * 1.9) * 0.14, 1);
    }
    for (let i = 0; i < this.animatedBeacons.length; i++) {
      this.animatedBeacons[i].rotation.y += dt * 1.15;
    }
    for (let i = 0; i < this.animatedWheels.length; i++) {
      this.animatedWheels[i].rotation.z -= dt * 0.85;
    }
    for (let i = 0; i < this.animatedFns.length; i++) {
      this.animatedFns[i](t, dt);
    }
    const pulse = 0.34 + Math.sin(t * 4.5) * 0.14;
    for (const rift of this.activeRifts.values()) {
      for (const m of rift.visuals || []) {
        if (m?.material) m.material.opacity = pulse;
      }
    }
    this.pbr?.updateScrollingNormals?.(t);
    if (cameraTarget) this.updateLightsForCamera(cameraTarget);
  }

  applyDynamicRockTransforms() {
    const rs = this.pbr.state.rockSize;
    const crag = this.pbr.state.rockCrag;
    for (let i = 0; i < this.dynamicRockOutcrops.length; i++) {
      const rock = this.dynamicRockOutcrops[i];
      const b = rock.userData.baseRockScale;
      if (!b) continue;
      rock.visible = crag > 0.04;
      const horiz = rs * (0.45 + crag * 0.55);
      const vert = 0.65 + rs * 0.35;
      rock.scale.set(b.x * horiz, b.y * vert, b.z * horiz);
    }
    this.pbr.applyNormalScaleToAll();
  }

  applyMossTransforms() {
    const ma = this.pbr.state.mossAmount;
    const ms = 0.55 + ma * 0.75;
    for (let i = 0; i < this.dynamicMossPatches.length; i++) {
      const mp = this.dynamicMossPatches[i];
      mp.visible = ma > (mp.userData.mossThreshold || 0) && ma > 0.04;
      mp.scale.set(ms, ms, ms);
    }
  }
}
