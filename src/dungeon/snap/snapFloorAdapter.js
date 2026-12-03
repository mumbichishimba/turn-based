import { CoverType, ELEVATION_HEIGHT } from '../../battle/gridManager.js';
import { isCellNonTraversableWaterOrHazard } from './roomCatalog.js';
import { generateSnapDungeon } from './snapDungeonBuilder.js';

const THEME_TO_FACTION = {
  mixed: 'hegemony',
  cliffside_bridge: 'hegemony',
  sunken_orrery: 'conclave',
  relic_sanctum: 'covenant',
  dungeon_floor: 'hegemony'
};

const FACTION_TO_BIOME = {
  hegemony: 'cliffside',
  conclave: 'orrery',
  covenant: 'sanctum'
};

function createVoidTile() {
  return {
    isVoid: true,
    cover: CoverType.NONE,
    elevation: 0,
    roomId: -1,
    isStair: false,
    stairDir: null,
    isBridge: false,
    isFragileBridge: false,
    bridgeIntact: true,
    isConduit: false,
    isBrazier: false,
    role: null,
    portalId: null
  };
}

function classifyItemCover(item) {
  if (!item) return CoverType.NONE;
  const k = String(item.kind || item.shape || item.type || '').toLowerCase();
  if (
    k.includes('stair') ||
    k.includes('ladder') ||
    k.includes('pad') ||
    k.includes('plate') ||
    k.includes('rune') ||
    k.includes('circle') ||
    k.includes('carpet') ||
    k.includes('rug') ||
    k.includes('grate') ||
    k.includes('vent') ||
    k.includes('trap') ||
    k.includes('spike') ||
    k.includes('portal') ||
    k.includes('torch') ||
    k.includes('sconce')
  ) {
    return CoverType.NONE;
  }
  if (
    k.includes('pillar') ||
    k.includes('column') ||
    k.includes('monolith') ||
    k.includes('obelisk') ||
    k.includes('statue') ||
    k.includes('wall') ||
    k.includes('boiler') ||
    k.includes('furnace') ||
    k.includes('generator') ||
    k.includes('dynamo') ||
    k.includes('altar') ||
    k.includes('crystal') ||
    k.includes('sarcophagus') ||
    k.includes('tall') ||
    k.includes('full')
  ) {
    return CoverType.FULL;
  }
  if (
    item.type === 'cover' ||
    k.includes('crate') ||
    k.includes('barrel') ||
    k.includes('barricade') ||
    k.includes('sandbag') ||
    k.includes('chest') ||
    k.includes('brazier') ||
    k.includes('table') ||
    k.includes('bench') ||
    k.includes('rubble') ||
    k.includes('rock') ||
    k.includes('boulder') ||
    k.includes('low') ||
    k.includes('half')
  ) {
    return CoverType.HALF;
  }
  return CoverType.NONE;
}

function findWalkableInRoom(tiles, width, height, room, preferCenter = true) {
  const candidates = [];
  const { x: rx, y: ry, w: rw, h: rh } = room.rect;
  for (let y = Math.max(0, ry); y < Math.min(height, ry + rh); y++) {
    for (let x = Math.max(0, rx); x < Math.min(width, rx + rw); x++) {
      const t = tiles[y][x];
      if (!t.isVoid && t.cover === CoverType.NONE && t.roomId === room.id) {
        candidates.push({ x, y });
      }
    }
  }
  if (!candidates.length) {
    // Relax roomId check inside rect
    for (let y = Math.max(0, ry); y < Math.min(height, ry + rh); y++) {
      for (let x = Math.max(0, rx); x < Math.min(width, rx + rw); x++) {
        const t = tiles[y][x];
        if (!t.isVoid && t.cover === CoverType.NONE) {
          candidates.push({ x, y });
        }
      }
    }
  }
  if (preferCenter && candidates.length > 0) {
    const cx = room.center.x;
    const cy = room.center.y;
    candidates.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
  }
  return candidates;
}

const NEIGHBORS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
];

function isWalkableTile(t) {
  return !t.isVoid && t.cover === CoverType.NONE;
}

// Mirrors GridManager.canStep (+ solid checks) so repair matches in-game movement rules.
function tileCanStep(a, b) {
  if (!isWalkableTile(a) || !isWalkableTile(b)) return false;
  if (a.isStair || b.isStair) return Math.abs(a.elevation - b.elevation) <= 1;
  return a.elevation === b.elevation;
}

function floodReach(tiles, width, height, start) {
  const seen = new Set([start.y * width + start.x]);
  const q = [start];
  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    for (const [dx, dy] of NEIGHBORS) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const k = ny * width + nx;
      if (seen.has(k) || !tileCanStep(tiles[c.y][c.x], tiles[ny][nx])) continue;
      seen.add(k);
      q.push({ x: nx, y: ny });
    }
  }
  return seen;
}

/**
 * Safety net: guarantees every walkable room/bridge tile is reachable from the start tile under
 * GridManager movement rules by carving short stepped bridges to any stranded region.
 */
function repairConnectivity(tiles, width, height, start) {
  for (let guard = 0; guard < 400; guard++) {
    const seen = floodReach(tiles, width, height, start);
    // Multi-source BFS from the reached set across ANY tile until an unreached walkable tile is hit.
    const parent = new Map();
    const q = [];
    for (const k of seen) {
      parent.set(k, -1);
      q.push(k);
    }
    let target = -1;
    for (let i = 0; i < q.length && target < 0; i++) {
      const k = q[i];
      const cx = k % width;
      const cy = (k - cx) / width;
      for (const [dx, dy] of NEIGHBORS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const nk = ny * width + nx;
        if (parent.has(nk)) continue;
        parent.set(nk, k);
        if (isWalkableTile(tiles[ny][nx])) {
          target = nk;
          break;
        }
        q.push(nk);
      }
    }
    if (target < 0) return guard; // nothing stranded
    const path = [];
    for (let k = target; k !== -1; k = parent.get(k)) path.push(k);
    path.reverse(); // path[0] reached tile ... path[n] stranded tile
    const toT = (k) => tiles[Math.floor(k / width)][k % width];
    const e0 = toT(path[0]).elevation;
    const e1 = toT(path[path.length - 1]).elevation;
    const n = path.length - 1;
    if (Math.abs(e1 - e0) > Math.max(1, n)) {
      // Elevation gap too steep to ramp over this distance: entomb the stranded pocket as solid.
      const comp = new Set([path[n]]);
      const cq = [path[n]];
      for (let ci = 0; ci < cq.length; ci++) {
        const ck = cq[ci];
        const ccx = ck % width;
        const ccy = (ck - ccx) / width;
        for (const [dx, dy] of NEIGHBORS) {
          const nx = ccx + dx;
          const ny = ccy + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const nk = ny * width + nx;
          if (comp.has(nk) || seen.has(nk) || !tileCanStep(tiles[ccy][ccx], tiles[ny][nx])) continue;
          comp.add(nk);
          cq.push(nk);
        }
      }
      for (const ck of comp) {
        const t = tiles[Math.floor(ck / width)][ck % width];
        t.cover = CoverType.FULL;
        t.isStair = false;
      }
      continue;
    }
    for (let i = 1; i < n; i++) {
      const t = toT(path[i]);
      if (t.isVoid) t.isBridge = true;
      t.isVoid = false;
      t.cover = CoverType.NONE;
      t.elevation = Math.round(e0 + ((e1 - e0) * i) / n);
      if (t.roomId < 0) t.roomId = toT(path[n]).roomId;
    }
    for (let i = 0; i <= n; i++) {
      const a = toT(path[i]);
      const b = i < n ? toT(path[i + 1]) : null;
      const prev = i > 0 ? toT(path[i - 1]) : null;
      for (const o of [b, prev]) {
        if (o && o.elevation !== a.elevation) {
          a.isStair = true;
          if (!a.stairDir) {
            const ak = path[i];
            const ok = o === b ? path[i + 1] : path[i - 1];
            a.stairDir = { x: Math.sign((ok % width) - (ak % width)), y: Math.sign(Math.floor(ok / width) - Math.floor(ak / width)) };
          }
        }
      }
    }
  }
  return -1;
}

function pickEnemyKeys(role, rng) {
  if (role === 'EXIT' || role === 'ANTECHAMBER') {
    return ['archon_vessel', 'striker_shell', 'aether_fusilier'];
  }
  if (role === 'KEY_A' || role === 'KEY_B') {
    return rng() < 0.5
      ? ['archon_vessel', 'striker_shell']
      : ['striker_shell', 'aether_fusilier', 'striker_shell'];
  }
  const r = rng();
  if (r < 0.4) return ['striker_shell', 'aether_fusilier'];
  if (r < 0.75) return ['striker_shell', 'striker_shell', 'aether_fusilier'];
  return ['aether_fusilier', 'aether_fusilier'];
}

/**
 * Generates a Snap Dungeon v2 floor and adapts it into the exact tactical floor contract
 * expected by GridManager, CombatManager.setupRoamArena(), and Minimap.
 */
export function generateSnapCombatFloor(rng = Math.random, targetRooms = 7, theme = 'mixed', config = {}) {
  const count = Math.max(4, Math.min(14, targetRooms));
  const canvasDim = count >= 12 ? 96 : count >= 9 ? 84 : 72;
  const faction = THEME_TO_FACTION[theme] || 'hegemony';
  const seedStr =
    config.seed ||
    `snap-${Math.floor(rng() * 1e9).toString(36)}`;

  const snapDungeon = generateSnapDungeon({
    seed: seedStr,
    count,
    mix: config.snapMix || 'single_plane',
    spacing: config.snapSpacing || 'mixed',
    canvasW: canvasDim,
    canvasH: canvasDim,
    storyH: ELEVATION_HEIGHT, // Matches GridManager ELEVATION_HEIGHT
    wallH: 4.6,
    faction
  });

  const width = snapDungeon.canvasW;
  const height = snapDungeon.canvasH;
  const tiles = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => createVoidTile())
  );

  // Map string room.id -> integer roomIdx (0..N-1)
  const roomIdxById = new Map();
  snapDungeon.rooms.forEach((r, idx) => roomIdxById.set(r.id, idx));

  // 1. Rasterize all compiled rooms into tiles[y][x]
  const rooms = snapDungeon.rooms.map((r, idx) => {
    const comp = snapDungeon.compiledById.get(r.id);
    const w = comp.w;
    const h = comp.h;

    // comp.z / comp.elev are flat row-major typed arrays (index = lz * w + lx).
    // Codes: 0 = floor, 1 = wall/blocked, 2 = portal/path floor, 6 = outside footprint.
    for (let lz = 0; lz < h; lz++) {
      for (let lx = 0; lx < w; lx++) {
        const cellCode = comp.z[lz * w + lx];
        if (cellCode === 1 || cellCode === 6) continue;
        const gx = r.gx + lx;
        const gz = r.gz + lz;
        if (gx < 0 || gz < 0 || gx >= width || gz >= height) continue;

        const t = tiles[gz][gx];
        t.isVoid = false;
        t.roomId = idx;
        t.cover = CoverType.NONE;
        t.elevation = Math.round(r.baseY + (comp.elev?.[lz * w + lx] ?? 0));
      }
    }

    // Stamp cover, hazards & internal stairs from comp.items (items use x,y = local col,row; k = kind)
    for (const item of comp.items || []) {
      const lx = Math.round(item.x ?? -1);
      const lz = Math.round(item.y ?? -1);
      const gx = r.gx + lx;
      const gz = r.gz + lz;
      if (gx < 0 || gz < 0 || gx >= width || gz >= height) continue;
      const t = tiles[gz][gx];
      if (t.isVoid) continue;
      const k = String(item.k || item.kind || item.type || '').toLowerCase();
      if (k === 'hazard' || item.r === 'haz') {
        t.isVoid = true;
      } else if (k.includes('stair') || k.includes('ladder')) {
        t.isStair = true;
        t.cover = CoverType.NONE;
      } else if (k === 'high') {
        t.cover = CoverType.FULL;
      } else if (k === 'low') {
        t.cover = CoverType.HALF;
      }
    }

    // Ensure every portal cell and its immediate interior neighbor is clear & walkable
    for (const p of comp.portals || []) {
      const gx = r.gx + p.lx;
      const gz = r.gz + p.lz;
      if (gx >= 0 && gz >= 0 && gx < width && gz < height) {
        tiles[gz][gx].isVoid = false;
        tiles[gz][gx].cover = CoverType.NONE;
        tiles[gz][gx].roomId = idx;
        tiles[gz][gx].elevation = Math.round(r.baseY + (p.localY ?? 0));
      }
      const inX = gx - (p.dx || 0);
      const inZ = gz - (p.dz || 0);
      if (inX >= 0 && inZ >= 0 && inX < width && inZ < height && !tiles[inZ][inX].isVoid) {
        tiles[inZ][inX].cover = CoverType.NONE;
      }
    }

    return {
      id: idx,
      snapRoomId: r.id,
      archetype: r.type,
      role: 'COMBAT',
      biome: FACTION_TO_BIOME[faction] || 'cliffside',
      elevation: Math.round(r.baseY),
      rect: { x: r.gx, y: r.gz, w, h },
      center: { x: r.gx + Math.floor(w / 2), y: r.gz + Math.floor(h / 2) },
      terminal: null,
      prop: null
    };
  });

  // 2. Rasterize standalone connector nodes (junction, overpass, gatehouse, lift_tower)
  for (const n of snapDungeon.nodes || []) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const gx = n.gx + dx;
        const gz = n.gz + dz;
        if (gx < 0 || gz < 0 || gx >= width || gz >= height) continue;
        const t = tiles[gz][gx];
        t.isVoid = false;
        t.cover = CoverType.NONE;
        t.elevation = Math.round(n.baseY ?? 0);
        t.isBridge = true;
      }
    }
  }

  // 3. Rasterize routed connections (corridors, bridges, stairs)
  const edges = [];
  const adj = new Map(rooms.map((r) => [r.id, new Set()]));

  for (const conn of snapDungeon.connections || []) {
    const idA = roomIdxById.get(conn.fromRoomId);
    const idB = roomIdxById.get(conn.toRoomId);
    if (idA !== undefined && idB !== undefined) {
      adj.get(idA)?.add(idB);
      adj.get(idB)?.add(idA);
    }

    const path = conn.path || [];
    let hasStair = false;
    for (let i = 0; i < path.length; i++) {
      const pt = path[i];
      const gx = Math.round(pt.x);
      const gz = Math.round(pt.z);
      if (gx < 0 || gz < 0 || gx >= width || gz >= height) continue;
      const t = tiles[gz][gx];
      const ptElev = Math.round(pt.y ?? 0);
      if (t.isVoid) {
        t.isVoid = false;
        t.cover = CoverType.NONE;
        t.elevation = ptElev;
        t.isBridge = true;
      } else {
        t.cover = CoverType.NONE;
      }

      if (i > 0) {
        const prev = path[i - 1];
        const prevElev = Math.round(prev.y ?? 0);
        if (prevElev !== ptElev) {
          hasStair = true;
          const dx = Math.sign(gx - Math.round(prev.x));
          const dz = Math.sign(gz - Math.round(prev.z));
          t.isStair = true;
          t.stairDir = { x: dx, y: dz };
          const px = Math.round(prev.x);
          const pz = Math.round(prev.z);
          if (px >= 0 && pz >= 0 && px < width && pz < height) {
            tiles[pz][px].isStair = true;
            tiles[pz][px].stairDir = { x: dx, y: dz };
          }
        }
      }
    }

    if (idA !== undefined && idB !== undefined) {
      const startPt = path[0] ? { x: Math.round(path[0].x), y: Math.round(path[0].z) } : rooms[idA].center;
      const endPt = path[path.length - 1]
        ? { x: Math.round(path[path.length - 1].x), y: Math.round(path[path.length - 1].z) }
        : rooms[idB].center;
      edges.push({
        a: idA,
        b: idB,
        hasStair,
        portals: [{ a: startPt, b: endPt }]
      });
    }
  }

  // 4. Smooth any 1-tier elevation transitions inside rooms/corridors with stair flags
  // so GridManager.canStep allows seamless navigation across stepped snap-room interiors
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = tiles[y][x];
      if (t.isVoid || t.cover !== CoverType.NONE) continue;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const nt = tiles[ny][nx];
        if (nt.isVoid || nt.cover !== CoverType.NONE) continue;
        const diff = nt.elevation - t.elevation;
        if (diff === 1 && !t.isStair) {
          t.isStair = true;
          t.stairDir = { x: dx, y: dy };
        }
      }
    }
  }

  // 5. Assign progression roles via BFS distance from room 0 (START)
  const dist = new Map([[0, 0]]);
  const queue = [0];
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = dist.get(cur);
    for (const nb of adj.get(cur) || []) {
      if (!dist.has(nb)) {
        dist.set(nb, d + 1);
        queue.push(nb);
      }
    }
  }

  rooms[0].role = 'START';
  let exitIdx = rooms.length - 1;
  let maxDist = -1;
  for (const r of rooms) {
    const d = dist.get(r.id) ?? 0;
    if (r.id !== 0 && d >= maxDist) {
      maxDist = d;
      exitIdx = r.id;
    }
  }
  if (exitIdx > 0) rooms[exitIdx].role = 'EXIT';

  // Pick KEY_A room (highest distance room that isn't START or EXIT)
  const midRooms = rooms
    .filter((r) => r.id !== 0 && r.id !== exitIdx)
    .sort((a, b) => (dist.get(b.id) ?? 0) - (dist.get(a.id) ?? 0));

  if (midRooms.length >= 1) {
    const keyRoom = midRooms[0];
    keyRoom.role = 'KEY_A';
    const kc = findWalkableInRoom(tiles, width, height, keyRoom, true)[0] || keyRoom.center;
    keyRoom.terminal = { kind: 'KEY', x: kc.x, y: kc.y, claimed: false };
  }
  if (midRooms.length >= 3) {
    const bonusRoom = midRooms[midRooms.length - 1];
    bonusRoom.role = 'BONUS';
    const bc = findWalkableInRoom(tiles, width, height, bonusRoom, true)[0] || bonusRoom.center;
    bonusRoom.terminal = { kind: 'RELIC', x: bc.x, y: bc.y, claimed: false };
  }

  // 6. Player spawn & Exit cell
  const startWalkables = findWalkableInRoom(tiles, width, height, rooms[0], true);
  const playerSpawn = startWalkables[0] || rooms[0].center;
  const exitWalkables = findWalkableInRoom(tiles, width, height, rooms[exitIdx], true);
  let exitCell = exitWalkables[0] || rooms[exitIdx].center;

  // 6a. GridManager only registers stairs that carry a direction: give every stair flag one
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = tiles[y][x];
      if (!t.isStair || t.stairDir) continue;
      let best = null;
      for (const [dx, dy] of NEIGHBORS) {
        const nt = tiles[y + dy]?.[x + dx];
        if (nt && !nt.isVoid && (!best || nt.elevation > best.e)) best = { e: nt.elevation, dx, dy };
      }
      t.stairDir = best ? { x: best.dx, y: best.dy } : { x: 0, y: 1 };
    }
  }

  // 6b. Guarantee full connectivity from the player spawn
  repairConnectivity(tiles, width, height, playerSpawn);

  // 6b2. Repair may have entombed the exit tile: re-pick a reachable one in the exit room
  {
    const reached = floodReach(tiles, width, height, playerSpawn);
    if (!reached.has(exitCell.y * width + exitCell.x)) {
      const alt = findWalkableInRoom(tiles, width, height, rooms[exitIdx], true).find((c) => reached.has(c.y * width + c.x));
      if (alt) exitCell = alt;
    }
  }

  // 6c. Relocate any terminal that sits on a blocked/unreachable tile
  {
    const reached = floodReach(tiles, width, height, playerSpawn);
    for (const room of rooms) {
      const term = room.terminal;
      if (!term || reached.has(term.y * width + term.x)) continue;
      let alt = findWalkableInRoom(tiles, width, height, room, true).find((c) => reached.has(c.y * width + c.x));
      if (!alt) {
        let bestD = Infinity;
        for (const k of reached) {
          const x = k % width;
          const y = (k - x) / width;
          const d = Math.hypot(x - room.center.x, y - room.center.y);
          if (d < bestD) {
            bestD = d;
            alt = { x, y };
          }
        }
      }
      if (alt) {
        term.x = alt.x;
        term.y = alt.y;
      }
    }
  }

  // 7. Spawn enemy pods in non-START rooms
  const pods = [];
  for (const room of rooms) {
    if (room.role === 'START' || room.role === 'BONUS') continue;
    const walkables = findWalkableInRoom(tiles, width, height, room, true).filter(
      (c) =>
        !(c.x === playerSpawn.x && c.y === playerSpawn.y) &&
        !(c.x === exitCell.x && c.y === exitCell.y) &&
        !(room.terminal && c.x === room.terminal.x && c.y === room.terminal.y)
    );
    if (walkables.length < 2) continue;

    const enemyKeys = pickEnemyKeys(room.role, rng);
    const spawns = [];
    for (let i = 0; i < Math.min(enemyKeys.length, walkables.length); i++) {
      // Spread out spawns slightly
      const pick = walkables[Math.min(walkables.length - 1, i * 2)];
      spawns.push(pick);
    }
    const waypoints = [
      walkables[0],
      walkables[Math.floor(walkables.length / 2)],
      walkables[walkables.length - 1]
    ];

    pods.push({
      roomId: room.id,
      role: room.role,
      enemyKeys: enemyKeys.slice(0, spawns.length),
      spawns,
      waypoints
    });
  }

  // 8. Compute tight active bounds around non-void tiles
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!tiles[y][x].isVoid) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const bounds =
    minX <= maxX
      ? {
          minX: Math.max(0, minX - 2),
          maxX: Math.min(width - 1, maxX + 2),
          minY: Math.max(0, minY - 2),
          maxY: Math.min(height - 1, maxY + 2)
        }
      : { minX: 0, maxX: width - 1, minY: 0, maxY: height - 1 };

  return {
    width,
    height,
    bounds,
    tiles,
    rooms,
    edges,
    pods,
    sealCells: [],
    playerSpawn,
    exitCell,
    theme,
    generator: 'snap_v2',
    snapDungeon
  };
}
