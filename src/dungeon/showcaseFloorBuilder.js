import * as THREE from 'three';
import { getDungeonFloorType, DUNGEON_FLOOR_TYPES } from '../data/floorTypes.js';
import { FLOOR_TYPE_TO_PBR_THEME } from '../scene/showcasePbrEngine.js';
import { SHOWCASE_ROOMS, FLOOR_ROOM_POOLS, stampRoomIntoWorld } from './showcaseRooms.js';

export const FLOOR_SIZE_SPECS = Object.freeze({
  '3x3': { label: 'Compact (4 Rooms)', rooms: 4, extraLoops: 1 },
  '4x4': { label: 'Standard (6 Rooms)', rooms: 6, extraLoops: 2 },
  '5x5': { label: 'Large (8 Rooms)', rooms: 8, extraLoops: 2 },
  '200x200': { label: 'Vast ~260m (10 Rooms)', rooms: 10, extraLoops: 3 },
  '300x300': { label: 'Colossal ~360m (12 Rooms)', rooms: 12, extraLoops: 3 },
  '500x500': { label: 'Grand Citadel ~500m (16 Rooms)', rooms: 16, extraLoops: 4 }
});

function makeNumericRng(seedInput) {
  let s = 1042;
  if (typeof seedInput === 'number' && Number.isFinite(seedInput)) {
    s = Math.abs(Math.floor(seedInput)) % 2147483647 || 1042;
  } else if (typeof seedInput === 'string' && seedInput.length > 0) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seedInput.length; i++) {
      h ^= seedInput.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    s = (h % 2147483646) + 1;
  }
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function generateFloorTopologySlots(count, topology = 'branching', extraLoops = 2, rng = Math.random) {
  const n = Math.max(2, Math.min(24, Number(count) || 6));
  const slots = [];
  const edges = [];
  const edgeSet = new Set();

  const addEdge = (a, b) => {
    if (a === b || a < 0 || b < 0 || a >= slots.length || b >= slots.length) return false;
    const k = `${Math.min(a, b)}-${Math.max(a, b)}`;
    if (edgeSet.has(k)) return false;
    edgeSet.add(k);
    edges.push([a, b]);
    return true;
  };

  if (topology === 'linear') {
    let gx = 0;
    let gz = 0;
    const occupied = new Set(['0,0']);
    slots.push({ gx, gz });
    let dirZ = 1;
    for (let i = 1; i < n; i++) {
      if (i % 3 === 0) {
        const nz = gz + (rng() > 0.35 ? dirZ : -dirZ);
        if (!occupied.has(`${gx},${nz}`)) gz = nz;
        else gx += 1;
      } else {
        gx += 1;
      }
      occupied.add(`${gx},${gz}`);
      slots.push({ gx, gz });
      addEdge(i - 1, i);
    }
  } else if (topology === 'hub') {
    slots.push({ gx: 0, gz: 0 });
    const occupied = new Map([['0,0', 0]]);
    // Inner 4 spokes + orthogonal spoke extensions / outer cross arms so bridges stay crisp & clear
    const ringCoords = [
      [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0],
      [2, 0, 1], [-2, 0, 2], [0, 2, 3], [0, -2, 4],
      [1, 1, 1], [-1, -1, 2], [-1, 1, 3], [1, -1, 4],
      [2, 1, 5], [-2, -1, 6], [-1, 2, 7], [1, -2, 8]
    ];
    for (let i = 1; i < n; i++) {
      if (i - 1 < ringCoords.length) {
        const [gx, gz, parent] = ringCoords[i - 1];
        const k = `${gx},${gz}`;
        if (!occupied.has(k)) {
          occupied.set(k, slots.length);
          slots.push({ gx, gz });
          addEdge(Math.min(parent, slots.length - 2), slots.length - 1);
          continue;
        }
      }
      // Overflow BFS expansion if > 17
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      let placed = false;
      for (let baseIdx = 0; baseIdx < slots.length && !placed; baseIdx++) {
        for (const [dx, dz] of dirs) {
          const nx = slots[baseIdx].gx + dx;
          const nz = slots[baseIdx].gz + dz;
          const k = `${nx},${nz}`;
          if (!occupied.has(k)) {
            occupied.set(k, slots.length);
            slots.push({ gx: nx, gz: nz });
            addEdge(baseIdx, slots.length - 1);
            placed = true;
            break;
          }
        }
      }
    }
  } else if (topology === 'diamond') {
    const coords = [
      [0, 2], [-1, 1], [0, 1], [1, 1],
      [0, 0], [-1, 0], [1, 0], [0, -1],
      [-1, -1], [1, -1], [-2, 0], [2, 0],
      [-2, 1], [2, 1], [-2, -1], [2, -1], [0, -2]
    ];
    for (let i = 0; i < Math.min(n, coords.length); i++) {
      slots.push({ gx: coords[i][0], gz: coords[i][1] });
    }
    if (slots.length >= 2) addEdge(0, 1);
    if (slots.length >= 3) addEdge(0, 2);
    if (slots.length >= 4) addEdge(0, 3);
    if (slots.length >= 5) { addEdge(1, 4); addEdge(2, 4); addEdge(3, 4); }
    for (let i = 5; i < slots.length; i++) {
      // Connect to closest Manhattan neighbor already placed
      let bestP = i - 1;
      let bestDist = Infinity;
      for (let j = 0; j < i; j++) {
        const md = Math.abs(slots[i].gx - slots[j].gx) + Math.abs(slots[i].gz - slots[j].gz);
        if (md < bestDist) {
          bestDist = md;
          bestP = j;
        }
      }
      addEdge(bestP, i);
    }
  } else if (topology === 'grid') {
    const cols = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i++) {
      slots.push({ gx: i % cols, gz: Math.floor(i / cols) });
    }
    for (let i = 0; i < n; i++) {
      const x = slots[i].gx;
      const z = slots[i].gz;
      const right = slots.findIndex((s) => s.gx === x + 1 && s.gz === z);
      const down = slots.findIndex((s) => s.gx === x && s.gz === z + 1);
      if (right !== -1) addEdge(i, right);
      if (down !== -1) addEdge(i, down);
    }
  } else {
    // Branching random walk
    slots.push({ gx: 0, gz: 0 });
    const slotMap = new Map([['0,0', 0]]);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let safety = 0;
    while (slots.length < n && safety++ < 450) {
      const baseIdx = Math.floor(rng() * slots.length);
      const base = slots[baseIdx];
      const [dx, dz] = dirs[Math.floor(rng() * dirs.length)];
      const nx = base.gx + dx;
      const nz = base.gz + dz;
      const k = `${nx},${nz}`;
      if (!slotMap.has(k)) {
        const newIdx = slots.length;
        slots.push({ gx: nx, gz: nz });
        slotMap.set(k, newIdx);
        addEdge(baseIdx, newIdx);
      }
    }
  }

  // Add requested flanking loop bridges between adjacent slots
  let added = 0;
  for (let i = 0; i < slots.length && added < extraLoops; i++) {
    for (let j = i + 1; j < slots.length && added < extraLoops; j++) {
      const md = Math.abs(slots[i].gx - slots[j].gx) + Math.abs(slots[i].gz - slots[j].gz);
      if (md === 1 && addEdge(i, j)) added++;
    }
  }

  return { slots, edges };
}

export function findGraphCutEdges(nodeCount, edges) {
  const adj = Array.from({ length: nodeCount }, () => []);
  edges.forEach(([a, b], idx) => {
    adj[a].push({ to: b, idx });
    adj[b].push({ to: a, idx });
  });

  const tin = new Int32Array(nodeCount).fill(-1);
  const low = new Int32Array(nodeCount).fill(-1);
  const cutEdges = new Set();
  let timer = 0;

  const dfs = (u, parentEdgeIdx = -1) => {
    tin[u] = low[u] = timer++;
    for (const { to, idx } of adj[u]) {
      if (idx === parentEdgeIdx) continue;
      if (tin[to] !== -1) {
        low[u] = Math.min(low[u], tin[to]);
      } else {
        dfs(to, idx);
        low[u] = Math.min(low[u], low[to]);
        if (low[to] > tin[u]) cutEdges.add(idx);
      }
    }
  };

  for (let i = 0; i < nodeCount; i++) {
    if (tin[i] === -1) dfs(i, -1);
  }
  return cutEdges;
}

function findFacingEdgeAnchor(world, roomA, roomB) {
  const dx = roomB.ox - roomA.ox;
  const dz = roomB.oz - roomA.oz;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  const ux = dx / len;
  const uz = dz / len;

  let best = null;
  let bestScore = -Infinity;

  const consider = (px, py, pz, bonus = 0) => {
    if (world.isBlockedByObstacle(px, py, pz, 0.25, true)) return;
    const proj = (px - roomA.ox) * ux + (pz - roomA.oz) * uz;
    const lat = Math.abs((px - roomA.ox) * (-uz) + (pz - roomA.oz) * ux);
    const score = proj - lat * 0.25 + bonus;
    if (score > bestScore) {
      bestScore = score;
      best = { x: px, y: py, z: pz };
    }
  };

  for (const dk of roomA.decks) {
    const facingX = Math.abs(ux) >= Math.abs(uz);
    if (facingX) {
      const ex = dk.x + Math.sign(ux) * (dk.w * 0.48);
      for (const f of [-0.32, 0, 0.32]) consider(ex, dk.y, dk.z + f * dk.d);
    } else {
      const ez = dk.z + Math.sign(uz) * (dk.d * 0.48);
      for (const f of [-0.32, 0, 0.32]) consider(dk.x + f * dk.w, dk.y, ez);
    }
  }

  for (const dc of roomA.discs) {
    for (const angOff of [-0.35, 0, 0.35]) {
      const c = Math.cos(angOff);
      const s = Math.sin(angOff);
      const rx = ux * c - uz * s;
      const rz = ux * s + uz * c;
      consider(dc.x + rx * (dc.r * 0.88), dc.y, dc.z + rz * (dc.r * 0.88));
    }
  }

  for (const p of roomA.portals) {
    consider(p.x, p.y, p.z, 2.0);
  }

  return best || { x: roomA.ox + ux * 16, y: 4 + roomA.oy, z: roomA.oz + uz * 16 };
}

function addInterBridgeGeometry(world, a, b, style, edgeMeta) {
  const MATS = world.pbr.mats;
  const boxG = world.sharedGeos.box;
  const group = world.geometryGroup;

  world.bridgeHeads.push({ x: a.x, y: a.y, z: a.z, r: 4.8 });
  world.bridgeHeads.push({ x: b.x, y: b.y, z: b.z, r: 4.8 });

  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l = Math.max(0.01, Math.hypot(dx, dz));
  const ux = dx / l;
  const uz = dz / l;

  const addLandingPad = (px, py, pz, roomId) => {
    const pad = new THREE.Mesh(boxG, MATS.trim);
    pad.scale.set(4.4, 1.0, 4.4);
    pad.position.set(px, py - 0.54, pz);
    pad.castShadow = true;
    pad.receiveShadow = true;
    pad.userData.navSurface = { kind: 'deck', roomId };
    world.walkableMeshes.push(pad);
    group.add(pad);
    world.registerToTier(pad, py);
    world.decks.push({ x: px, y: py, z: pz, w: 4.4, d: 4.4, roomId });
  };

  addLandingPad(a.x + ux * 1.3, a.y, a.z + uz * 1.3, edgeMeta.a);
  addLandingPad(b.x - ux * 1.3, b.y, b.z - uz * 1.3, edgeMeta.b);

  const addBridgeSegment = (sx1, sz1, sx2, sz2, sy, isFragile) => {
    const brGroup = new THREE.Group();
    const sdx = sx2 - sx1;
    const sdz = sz2 - sz1;
    const len = Math.max(0.1, Math.hypot(sdx, sdz));
    const ang = -Math.atan2(sdz, sdx);
    const cx = (sx1 + sx2) * 0.5;
    const cz = (sz1 + sz2) * 0.5;
    const bridgeId = `inter_br_${world.bridges.length}`;

    const matDeck = style === 'wood' ? MATS.wood : style === 'glow' ? MATS.waterChannel : MATS.flagstone;
    const matRail = style === 'wood' ? MATS.woodDark : MATS.trim;
    const width = 3.6;

    const deck = new THREE.Mesh(boxG, matDeck);
    deck.scale.set(len, 0.38, width);
    deck.position.set(cx, sy - 0.15, cz);
    deck.rotation.y = ang;
    deck.castShadow = true;
    deck.receiveShadow = true;
    deck.userData.navSurface = { kind: 'bridge', roomId: -1, bridgeId };
    brGroup.add(deck);
    world.walkableMeshes.push(deck);

    const pUx = -sdz / len;
    const pUz = sdx / len;
    for (const off of [-width * 0.46, width * 0.46]) {
      const r = new THREE.Mesh(boxG, matRail);
      r.scale.set(len, 0.72, 0.22);
      r.position.set(cx + pUx * off, sy + 0.4, cz + pUz * off);
      r.rotation.y = ang;
      r.castShadow = true;
      brGroup.add(r);
    }

    if (style !== 'glow' && len >= 3.5) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(len * 0.42, 0.24, 8, 16, Math.PI),
        style === 'wood' ? MATS.woodDark : MATS.wall
      );
      arch.position.set(cx, sy - len * 0.32, cz);
      arch.rotation.y = ang;
      brGroup.add(arch);
    }

    const brObj = {
      id: bridgeId,
      x1: sx1,
      z1: sz1,
      x2: sx2,
      z2: sz2,
      y: sy,
      width,
      style,
      roomId: -1,
      edgeId: edgeMeta.id,
      isFragile,
      isCutEdge: edgeMeta.isCutEdge,
      intact: true,
      splintered: false,
      mesh: brGroup,
      deckMesh: deck
    };
    world.bridges.push(brObj);
    world.bridgeById.set(bridgeId, brObj);
    group.add(brGroup);
    world.registerToTier(brGroup, sy);
    return brObj;
  };

  const dy = Math.abs(b.y - a.y);
  const midX = (a.x + b.x) * 0.5;
  const midZ = (a.z + b.z) * 0.5;
  const isFragile = !edgeMeta.isCutEdge && style === 'wood';

  if (dy <= 0.65) {
    const ySpan = (a.y + b.y) * 0.5 + 0.04;
    const br = addBridgeSegment(a.x, a.z, b.x, b.z, ySpan, isFragile);
    edgeMeta.bridgeId = br.id;
    const pierH = Math.max(4, ySpan + 4.8);
    const pier = new THREE.Mesh(boxG, MATS.wall);
    pier.scale.set(2.4, pierH, 2.4);
    pier.position.set(midX, ySpan - pierH * 0.5 - 0.2, midZ);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);
    world.registerToTier(pier, 0);
  } else {
    // Stepped Ramp-Bridge resolving room-to-room elevation delta cleanly
    const splitT = 0.58;
    const sx = a.x + (b.x - a.x) * splitT;
    const sz = a.z + (b.z - a.z) * splitT;
    const br = addBridgeSegment(a.x, a.z, sx, sz, a.y + 0.04, isFragile);
    edgeMeta.bridgeId = br.id;
    addLandingPad(sx, a.y, sz, -1);

    const steps = Math.max(6, Math.round(dy * 2.2));
    const stDx = b.x - sx;
    const stDy = b.y - a.y;
    const stDz = b.z - sz;
    const stAng = -Math.atan2(stDz, stDx);
    const run = Math.hypot(stDx, stDz) / steps;
    const rise = stDy / steps;
    const stairGrp = new THREE.Group();
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sy = a.y + rise * (i + 0.5);
      const sh = Math.abs(rise) + 0.44;
      const tread = new THREE.Mesh(boxG, MATS.trim);
      tread.scale.set(run + 0.14, sh, 3.4);
      tread.position.set(sx + stDx * t, sy - sh * 0.25, sz + stDz * t);
      tread.rotation.y = stAng;
      tread.castShadow = true;
      tread.receiveShadow = true;
      tread.userData.navSurface = { kind: 'stair', roomId: -1 };
      world.walkableMeshes.push(tread);
      stairGrp.add(tread);
    }
    group.add(stairGrp);
    world.registerToTier(stairGrp, Math.max(a.y, b.y));
    world.stairs.push({ x1: sx, y1: a.y, z1: sz, x2: b.x, y2: b.y, z2: b.z, width: 3.4, roomId: -1, edgeId: edgeMeta.id });
  }

  // Aether Seal Barrier across EXIT bridge approaches (unlocks once Keys are claimed)
  if (edgeMeta.isExitSeal) {
    const isBExit = edgeMeta.b === edgeMeta.exitRoomId;
    const sealPos = isBExit
      ? { x: b.x - ux * 1.2, y: b.y, z: b.z - uz * 1.2 }
      : { x: a.x + ux * 1.2, y: a.y, z: a.z + uz * 1.2 };
    const sealMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide
    });
    const sealMesh = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.0, 0.45), sealMat);
    sealMesh.position.set(sealPos.x, sealPos.y + 1.5, sealPos.z);
    sealMesh.rotation.y = Math.atan2(ux, uz);
    group.add(sealMesh);
    edgeMeta.sealed = true;
    edgeMeta.sealMesh = sealMesh;
    edgeMeta.sealPos = sealPos;
  }

  // Flanking bridgehead torches
  const px = -uz * 2.4;
  const pz = ux * 2.4;
  for (const [bx, by, bz] of [[a.x + ux * 1.3 + px, a.y, a.z + uz * 1.3 + pz], [b.x - ux * 1.3 - px, b.y, b.z - uz * 1.3 - pz]]) {
    const fl = new THREE.Mesh(world.sharedGeos.brazierFlame, MATS.flame);
    fl.position.set(bx, by + 1.3, bz);
    group.add(fl);
    world.animatedFlames.push(fl);
  }

  return {
    id: edgeMeta.id,
    from: edgeMeta.a,
    to: edgeMeta.b,
    style,
    fromPos: a,
    toPos: b,
    isCutEdge: edgeMeta.isCutEdge
  };
}

function assignRolesAndObjectives(stampedRooms, edgeMetas) {
  const n = stampedRooms.length;
  const adj = Array.from({ length: n }, () => []);
  for (const e of edgeMetas) {
    adj[e.a].push(e.b);
    adj[e.b].push(e.a);
  }

  const dist = new Int32Array(n).fill(-1);
  const parent = new Int32Array(n).fill(-1);
  dist[0] = 0;
  const q = [0];
  let exitIdx = 0;

  for (let i = 0; i < q.length; i++) {
    const u = q[i];
    if (dist[u] > dist[exitIdx]) exitIdx = u;
    for (const v of adj[u]) {
      if (dist[v] === -1) {
        dist[v] = dist[u] + 1;
        parent[v] = u;
        q.push(v);
      }
    }
  }

  stampedRooms[0].role = 'START';
  stampedRooms[exitIdx].role = 'EXIT';

  const anteIdx = parent[exitIdx] > 0 ? parent[exitIdx] : -1;
  if (anteIdx > 0 && anteIdx !== exitIdx) {
    stampedRooms[anteIdx].role = 'ANTECHAMBER';
  }

  const remaining = stampedRooms
    .filter((r) => !r.role)
    .sort((a, b) => dist[b.id] - dist[a.id] || adj[a.id].length - adj[b.id].length);

  const neededKeys = n >= 4 ? 2 : 1;
  let assignedKeys = 0;
  for (const rm of remaining) {
    if (assignedKeys < neededKeys) {
      rm.role = assignedKeys === 0 ? 'KEY_A' : 'KEY_B';
      assignedKeys++;
    } else {
      break;
    }
  }

  const bonusCand = remaining.find((r) => !r.role);
  if (bonusCand) bonusCand.role = 'BONUS';

  for (const rm of stampedRooms) {
    if (!rm.role) rm.role = 'COMBAT';
  }

  for (const e of edgeMetas) {
    e.exitRoomId = exitIdx;
    if (e.a === exitIdx || e.b === exitIdx) {
      e.isExitSeal = true;
    }
  }

  return { exitIdx, anteIdx, requiredKeys: assignedKeys };
}

function pickReachableNodesInRoom(world, room, desiredCount = 3, excludePts = []) {
  const candidates = [];
  for (const n of world.nodes) {
    if (n.roomId !== room.id || !world.reachableSet.has(n.id)) continue;
    if (n.kind === 'bridge') continue;
    if (world.isBlockedByObstacle(n.x, n.y, n.z, 0.55, false)) continue;
    if (world.isNearBridgeHead(n.x, n.y, n.z)) continue;
    if (excludePts.some((p) => Math.hypot(p.x - n.x, p.z - n.z) < 3.6 && Math.abs((p.y ?? n.y) - n.y) < 1.6)) continue;
    candidates.push(n);
  }

  if (!candidates.length) {
    const portal = room.portals?.[0];
    if (portal) return [{ x: portal.x, y: portal.y, z: portal.z }];
    return [{ x: room.ox, y: room.oy + 4, z: room.oz }];
  }

  const chosen = [];
  const usedElevBands = new Set();
  for (const pass of [0, 1]) {
    for (const c of candidates) {
      if (chosen.length >= desiredCount) break;
      const band = Math.round(c.y * 0.5);
      if (pass === 0 && usedElevBands.has(band)) continue;
      if (chosen.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 4.5 && Math.abs(p.y - c.y) < 1.6)) continue;
      usedElevBands.add(band);
      chosen.push({ x: c.x, y: c.y, z: c.z });
    }
  }
  return chosen.length ? chosen : [{ x: candidates[0].x, y: candidates[0].y, z: candidates[0].z }];
}

function renderFloorPortalsAndMarkers(world, portals, terminals, exitPos) {
  const MATS = world.pbr.mats;
  for (const p of portals) {
    const isIn = p.type === 'entrance';
    const mat = isIn ? MATS.beaconIn : MATS.beaconOut;
    const ring = new THREE.Mesh(world.sharedGeos.beaconRing, mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(p.x, p.y + 0.18, p.z);
    world.routeGroup.add(ring);

    const gem = new THREE.Mesh(world.sharedGeos.beaconGem, mat);
    gem.position.set(p.x, p.y + 1.8, p.z);
    world.routeGroup.add(gem);
    world.animatedBeacons.push(gem);
  }

  for (const term of terminals) {
    const colHex =
      term.kind === 'KEY'
        ? 0xeab308
        : term.bonusType === 'aether_reliquary'
        ? 0x22c55e
        : term.bonusType === 'chrono_spire'
        ? 0x38bdf8
        : 0xf59e0b;
    const tMat = new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(world.sharedGeos.beaconRing, tMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(term.pos.x, term.pos.y + 0.16, term.pos.z);
    world.geometryGroup.add(ring);

    const orb = new THREE.Mesh(world.sharedGeos.beaconGem, new THREE.MeshBasicMaterial({ color: colHex }));
    orb.position.set(term.pos.x, term.pos.y + 1.45, term.pos.z);
    world.geometryGroup.add(orb);
    world.animatedBeacons.push(orb);
    term.mesh = orb;
    term.ringMesh = ring;
  }

  if (exitPos) {
    const exitMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const exitRing = new THREE.Mesh(world.sharedGeos.beaconRing, exitMat);
    exitRing.rotation.x = Math.PI / 2;
    exitRing.position.set(exitPos.x, exitPos.y + 0.15, exitPos.z);
    world.geometryGroup.add(exitRing);
  }
}

export function buildShowcaseDungeonFloor(world, options = {}) {
  world.reset();
  const rng = makeNumericRng(options.seed ?? 1042);

  const floorType = getDungeonFloorType(options.floorType) || DUNGEON_FLOOR_TYPES[1];
  const sizeSpec = FLOOR_SIZE_SPECS[options.dungeonSize] || FLOOR_SIZE_SPECS['4x4'];
  const roomCount = Math.max(3, Math.min(20, Number(options.roomCount ?? sizeSpec.rooms)));
  const topology = options.topology && options.topology !== 'auto'
    ? options.topology
    : (floorType.defaultTopology || 'branching');
  const bridgeStyle = options.bridgeStyle && options.bridgeStyle !== 'auto'
    ? options.bridgeStyle
    : (floorType.defaultBridgeStyle || 'stone');
  const extraLoops = Number(options.extraLoops ?? sizeSpec.extraLoops ?? 2);
  const elevVariance = Number(options.elevVariance ?? 2);

  const resolvedTheme = options.pbrTheme && options.pbrTheme !== 'auto'
    ? options.pbrTheme
    : (floorType.pbrTheme || FLOOR_TYPE_TO_PBR_THEME[floorType.id] || 'classic');
  world.pbr.rebuildTextures(resolvedTheme, Math.floor(rng() * 10000) + 101);

  const poolKey = options.roomPool || 'all';
  const rawPool = poolKey !== 'all' && FLOOR_ROOM_POOLS[poolKey]
    ? FLOOR_ROOM_POOLS[poolKey]
    : (floorType.showcaseRooms || FLOOR_ROOM_POOLS.all);
  const pool = rawPool.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Ensure sufficient spacing pitch so enlarged 1.5x rooms (e.g. Ziggurat ~86m / Observatory ~93m) never overlap adjacent slots
  const roomScale = options.roomScale ?? 1.5;
  const chosenRoomIds = Array.from({ length: roomCount }, (_, idx) => (
    options.customOverrides?.[idx] || pool[idx % pool.length]
  ));
  const maxFootprintR = Math.max(...chosenRoomIds.map((id) => Math.round((SHOWCASE_ROOMS[id]?.footprintRadius || 25) * roomScale)));
  const pitch = Math.max(Number(options.pitch ?? 102), maxFootprintR * 2 + 16);

  const { slots, edges } = generateFloorTopologySlots(roomCount, topology, extraLoops, rng);
  let sumX = 0;
  let sumZ = 0;
  for (const s of slots) {
    sumX += s.gx;
    sumZ += s.gz;
  }
  const avgX = sumX / slots.length;
  const avgZ = sumZ / slots.length;

  const stampedRooms = slots.map((s, idx) => {
    const ox = Math.round((s.gx - avgX) * pitch);
    const oz = Math.round((s.gz - avgZ) * pitch);
    const oy = elevVariance > 0 && idx > 0
      ? (Math.floor(rng() * 3) - 1) * (elevVariance * 0.5)
      : 0;
    const room = stampRoomIntoWorld(world, chosenRoomIds[idx], ox, oy, oz, idx, { isStamp: true, xzScale: roomScale });
    world.rooms.push(room);
    world.roomById.set(room.id, room);
    return room;
  });

  // Compute world bounds
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const rm of stampedRooms) {
    const r = (rm.footprintRadius || 26) + 8;
    minX = Math.min(minX, rm.ox - r);
    maxX = Math.max(maxX, rm.ox + r);
    minZ = Math.min(minZ, rm.oz - r);
    maxZ = Math.max(maxZ, rm.oz + r);
  }
  world.worldBounds = { minX, maxX, minZ, maxZ };

  const macroSpanX = maxX - minX + 40;
  const macroSpanZ = maxZ - minZ + 40;
  const macroCenterX = (minX + maxX) * 0.5;
  const macroCenterZ = (minZ + maxZ) * 0.5;

  // Subterranean chasm floor + glowing violet rift veins beneath inter-room bridges
  const MATS = world.pbr.mats;
  const abyss = new THREE.Mesh(world.sharedGeos.box, MATS.abyss);
  abyss.scale.set(macroSpanX, 1.2, macroSpanZ);
  abyss.position.set(macroCenterX, -6.2, macroCenterZ);
  abyss.receiveShadow = true;
  world.geometryGroup.add(abyss);

  // Assign progression roles & identify articulation cut edges
  const cutEdges = findGraphCutEdges(stampedRooms.length, edges);
  const edgeMetas = edges.map(([a, b], idx) => ({
    id: `edge_${idx}`,
    index: idx,
    a,
    b,
    isCutEdge: cutEdges.has(idx),
    isExitSeal: false,
    sealed: false,
    sealMesh: null,
    sealPos: null,
    bridgeId: null,
    exitRoomId: -1
  }));

  const roleSummary = assignRolesAndObjectives(stampedRooms, edgeMetas);

  // Stamp inter-room bridges + ramp-bridges + rift fissures
  const bridgeSpecs = [];
  for (const eMeta of edgeMetas) {
    const rA = stampedRooms[eMeta.a];
    const rB = stampedRooms[eMeta.b];
    const mx = (rA.ox + rB.ox) * 0.5;
    const mz = (rA.oz + rB.oz) * 0.5;
    const ang = -Math.atan2(rB.oz - rA.oz, rB.ox - rA.ox);

    const vein = new THREE.Mesh(world.sharedGeos.box, MATS.riftViolet);
    vein.scale.set(1.2, 0.25, 22);
    vein.position.set(mx, -5.4, mz);
    vein.rotation.y = ang;
    world.geometryGroup.add(vein);
    world.animatedRiftVeins.push(vein);

    const a = findFacingEdgeAnchor(world, rA, rB);
    const b = findFacingEdgeAnchor(world, rB, rA);
    const style = bridgeStyle === 'mixed'
      ? ['stone', 'wood', 'glow'][Math.floor(rng() * 3)]
      : bridgeStyle;
    const brSpec = addInterBridgeGeometry(world, a, b, style, eMeta);
    bridgeSpecs.push(brSpec);
    world.edges.push(eMeta);
    world.edgeById.set(eMeta.id, eMeta);
  }

  // Seal state temporarily open during NavGraph architectural connectivity audit
  const sealEdges = edgeMetas.filter((e) => e.isExitSeal);
  for (const se of sealEdges) se.sealed = false;

  const startRoom = stampedRooms[0];
  const exitRoom = stampedRooms[roleSummary.exitIdx];
  const entP = startRoom.portals.find((p) => p.type === 'entrance') || startRoom.portals[0] || {
    x: startRoom.ox, y: 4 + startRoom.oy, z: startRoom.oz, roomId: 0
  };
  const extP = exitRoom.portals.find((p) => p.type === 'exit') || exitRoom.portals[exitRoom.portals.length - 1] || {
    x: exitRoom.ox, y: 4 + exitRoom.oy, z: exitRoom.oz, roomId: exitRoom.id
  };

  world.portals = [
    { type: 'entrance', label: `Floor Start (${startRoom.roomId.toUpperCase()})`, x: entP.x, y: entP.y, z: entP.z, roomId: 0 },
    { type: 'exit', label: `Floor Exit (${exitRoom.roomId.toUpperCase()})`, x: extP.x, y: extP.y, z: extP.z, roomId: exitRoom.id }
  ];

  const stepSize = roomCount >= 12 ? 2.6 : 2.4;
  world.buildNavGraph(stepSize);

  // Snap portals cleanly to nearest reachable nodes if slightly offset
  const playerSpawnNodeIdx = world.findNearestNavNode(world.portals[0], { requireReachable: true });
  const playerSpawn = playerSpawnNodeIdx >= 0
    ? { x: world.nodes[playerSpawnNodeIdx].x, y: world.nodes[playerSpawnNodeIdx].y, z: world.nodes[playerSpawnNodeIdx].z }
    : { x: entP.x, y: entP.y, z: entP.z };

  const exitNodeIdx = world.findNearestNavNode(world.portals[1], { requireReachable: true });
  const exitPos = exitNodeIdx >= 0
    ? { x: world.nodes[exitNodeIdx].x, y: world.nodes[exitNodeIdx].y, z: world.nodes[exitNodeIdx].z }
    : { x: extP.x, y: extP.y, z: extP.z };

  // Enable Aether Seals on EXIT approaches AFTER architectural NavGraph verification
  for (const se of sealEdges) se.sealed = true;

  // Populate Key & Bonus Terminals + Multi-Tier Patrol Pods on reachable nodes
  const terminals = [];
  const bonusTypes = ['aether_reliquary', 'chrono_spire', 'forge_cache'];
  const pods = [];
  const initialHazards = [];

  for (const rm of stampedRooms) {
    initialHazards.push(...rm.initialHazards);
    if (rm.role === 'KEY_A' || rm.role === 'KEY_B' || rm.role === 'BONUS') {
      const termPosList = pickReachableNodesInRoom(world, rm, 1, [playerSpawn, exitPos]);
      const tPos = termPosList[0];
      terminals.push({
        id: `term_${rm.id}`,
        roomId: rm.id,
        kind: rm.role === 'BONUS' ? 'BONUS' : 'KEY',
        bonusType: rm.role === 'BONUS' ? bonusTypes[rm.id % bonusTypes.length] : 'key',
        pos: tPos,
        claimed: false
      });
    }
  }

  // Cap active enemy pods at 14 on colossal 16-room floors while preserving KEY/ANTECHAMBER/BONUS rooms
  const podCap = roomCount >= 14 ? 14 : 99;
  const podRooms = stampedRooms.filter((r) => r.role !== 'START' && r.role !== 'EXIT');
  podRooms.sort((a, b) => {
    const prio = (r) => (r.role === 'ANTECHAMBER' ? 0 : r.role.startsWith('KEY') ? 1 : r.role === 'BONUS' ? 2 : 3);
    return prio(a) - prio(b);
  });

  for (const rm of podRooms.slice(0, podCap)) {
    const wps = pickReachableNodesInRoom(world, rm, 3, [playerSpawn, exitPos]);
    if (wps.length > 0) {
      pods.push({
        id: pods.length,
        roomId: rm.id,
        role: rm.role,
        waypoints: wps,
        spawns: wps
      });
    }
  }

  // Render beacons + terminals
  renderFloorPortalsAndMarkers(world, world.portals, terminals, exitPos);

  // Build CoverAnchorNodes & Project world-space PBR UVs
  world.buildCoverAnchors();
  world.pbr.applyWorldSpaceUVs(world.geometryGroup, world.sharedGeos.box);

  // Discover starting room immediately
  stampedRooms[0].discovered = true;
  world.initialHazards = initialHazards;

  return {
    isShowcaseFloor: true,
    width: Math.round(macroSpanX),
    height: Math.round(macroSpanZ),
    worldBounds: world.worldBounds,
    rooms: stampedRooms,
    edges: edgeMetas,
    bridges: bridgeSpecs,
    sealEdges,
    requiredKeys: roleSummary.requiredKeys,
    terminals,
    pods,
    initialHazards,
    playerSpawn,
    exitPos,
    navCoveragePct: world.coveragePct,
    navNodeCount: world.nodes.length,
    pbrTheme: resolvedTheme,
    topology,
    bridgeStyle
  };
}

export function buildSingleShowcaseRoomPlayable(world, roomId = 'room01', options = {}) {
  world.reset();
  const entry = SHOWCASE_ROOMS[roomId] || SHOWCASE_ROOMS.room01;
  const rng = makeNumericRng(options.seed ?? 1042);

  const floorType = getDungeonFloorType(options.floorType);
  const resolvedTheme = options.pbrTheme && options.pbrTheme !== 'auto'
    ? options.pbrTheme
    : (floorType?.pbrTheme || 'classic');
  world.pbr.rebuildTextures(resolvedTheme, Math.floor(rng() * 10000) + 101);

  const roomScale = options.roomScale ?? 1.5;
  const room = stampRoomIntoWorld(world, entry.id, 0, 0, 0, 0, { isStamp: false, xzScale: roomScale });
  room.role = 'START';
  room.discovered = true;
  world.rooms.push(room);
  world.roomById.set(0, room);

  const r = (room.footprintRadius || 38) + 8;
  world.worldBounds = { minX: -r, maxX: r, minZ: -r, maxZ: r };

  world.portals = room.portals.map((p) => ({ ...p }));
  world.buildNavGraph(room.stepSize || 2.0);

  const ent = world.portals.find((p) => p.type === 'entrance') || world.portals[0] || { x: 0, y: 4, z: 12 };
  const ext = world.portals.find((p) => p.type === 'exit') || world.portals[world.portals.length - 1] || { x: 0, y: 4, z: -12 };

  const spIdx = world.findNearestNavNode(ent, { requireReachable: true });
  const playerSpawn = spIdx >= 0
    ? { x: world.nodes[spIdx].x, y: world.nodes[spIdx].y, z: world.nodes[spIdx].z }
    : { x: ent.x, y: ent.y, z: ent.z };

  const exIdx = world.findNearestNavNode(ext, { requireReachable: true });
  const exitPos = exIdx >= 0
    ? { x: world.nodes[exIdx].x, y: world.nodes[exIdx].y, z: world.nodes[exIdx].z }
    : { x: ext.x, y: ext.y, z: ext.z };

  const podNodes = pickReachableNodesInRoom(world, room, 4, [playerSpawn, exitPos])
    .filter((p) => Math.hypot(p.x - playerSpawn.x, p.z - playerSpawn.z) >= 8.0);
  const wps = podNodes.length ? podNodes : [exitPos];

  const pods = [{
    id: 0,
    roomId: 0,
    role: 'COMBAT',
    waypoints: wps,
    spawns: wps
  }];

  renderFloorPortalsAndMarkers(world, world.portals, [], exitPos);
  world.buildCoverAnchors();
  world.pbr.applyWorldSpaceUVs(world.geometryGroup, world.sharedGeos.box);
  world.initialHazards = room.initialHazards;

  return {
    isShowcaseFloor: true,
    isSingleRoom: true,
    roomId: entry.id,
    width: Math.round(r * 2),
    height: Math.round(r * 2),
    worldBounds: world.worldBounds,
    rooms: [room],
    edges: [],
    bridges: [],
    sealEdges: [],
    requiredKeys: 0,
    terminals: [],
    pods,
    initialHazards: room.initialHazards,
    playerSpawn,
    exitPos,
    navCoveragePct: world.coveragePct,
    navNodeCount: world.nodes.length,
    pbrTheme: resolvedTheme
  };
}
