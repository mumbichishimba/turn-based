import { CoverType } from './gridManager.js';

const SLOT_SIZE = 16;
const MACRO_SIZE = 3; // 3x3 slots = 48x48 tiles
const GRID_SIZE = SLOT_SIZE * MACRO_SIZE;
const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 }
];

export function generateDungeonFloor(rng = Math.random, roomCount = 5) {
  // 1. Initialize solid wall grid
  const tiles = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => ({
      cover: CoverType.WALL,
      elevation: 0,
      isStair: false,
      stairDir: null,
      roomId: -1
    }))
  );

  // 2. Claim connected slots on the 3x3 macro-grid
  const slots = [];
  const slotMap = new Map();
  const edges = [];

  const startSlot = { gx: Math.floor(rng() * MACRO_SIZE), gy: MACRO_SIZE - 1 };
  const addSlot = (gx, gy, role) => {
    const id = slots.length;
    const slot = { id, gx, gy, role, rect: null, center: null, doors: [], platform: null };
    slots.push(slot);
    slotMap.set(`${gx},${gy}`, slot);
    return slot;
  };

  let current = addSlot(startSlot.gx, startSlot.gy, 'ENTRY');

  while (slots.length < roomCount) {
    const candidates = DIRS
      .map((d) => ({ gx: current.gx + d.dx, gy: current.gy + d.dy }))
      .filter(
        (p) =>
          p.gx >= 0 &&
          p.gx < MACRO_SIZE &&
          p.gy >= 0 &&
          p.gy < MACRO_SIZE &&
          !slotMap.has(`${p.gx},${p.gy}`)
      );

    if (candidates.length === 0) {
      current = slots[Math.floor(rng() * slots.length)];
      continue;
    }

    const nextPos = candidates[Math.floor(rng() * candidates.length)];
    const role = slots.length === roomCount - 1 ? 'EXIT' : 'COMBAT';
    const nextSlot = addSlot(nextPos.gx, nextPos.gy, role);
    edges.push([current.id, nextSlot.id]);
    current = nextSlot;
  }

  // Add 1 flanking loop edge between adjacent rooms if available
  for (const a of slots) {
    let addedLoop = false;
    for (const d of DIRS) {
      const b = slotMap.get(`${a.gx + d.dx},${a.gy + d.dy}`);
      if (!b || b.id <= a.id) continue;
      const exists = edges.some(([u, v]) => (u === a.id && v === b.id) || (u === b.id && v === a.id));
      if (!exists) {
        edges.push([a.id, b.id]);
        addedLoop = true;
        break;
      }
    }
    if (addedLoop) break;
  }

  // 3. Carve rectangular rooms inside each active 16x16 slot
  for (const slot of slots) {
    const w = 10 + Math.floor(rng() * 3); // 10..12
    const h = 10 + Math.floor(rng() * 3); // 10..12
    const ox = slot.gx * SLOT_SIZE + Math.floor((SLOT_SIZE - w) / 2);
    const oy = slot.gy * SLOT_SIZE + Math.floor((SLOT_SIZE - h) / 2);

    slot.rect = { x: ox, y: oy, w, h };
    slot.center = { x: ox + Math.floor(w / 2), y: oy + Math.floor(h / 2) };

    for (let y = oy; y < oy + h; y++) {
      for (let x = ox; x < ox + w; x++) {
        tiles[y][x].cover = CoverType.NONE;
        tiles[y][x].roomId = slot.id;
      }
    }
  }

  // 4. Carve 3-tile-wide corridors between connected slots
  for (const [idA, idB] of edges) {
    carveCorridor(tiles, slots[idA].center, slots[idB].center, slots[idA], slots[idB]);
  }

  // 5. Stamp platforms, cover, and patrol loops for non-entry rooms
  const pods = [];
  for (const slot of slots) {
    if (slot.role === 'ENTRY') continue;

    // Add 1-platform verticality to EXIT room and ~60% of COMBAT rooms
    if (slot.role === 'EXIT' || rng() < 0.6) {
      addRoomPlatform(tiles, slot, rng);
    }

    populateRoomCover(tiles, slot, rng);
    const waypoints = buildSafePatrolWaypoints(tiles, slot);

    pods.push({
      roomId: slot.id,
      role: slot.role,
      waypoints
    });
  }

  const entry = slots[0];
  const exit = slots[slots.length - 1];

  return {
    width: GRID_SIZE,
    height: GRID_SIZE,
    tiles,
    rooms: slots,
    edges,
    pods,
    playerSpawn: entry.center,
    exitCell: exit.center
  };
}

function carveCorridor(tiles, cA, cB, roomA, roomB) {
  const horizontal = cA.y === cB.y || Math.abs(cA.x - cB.x) > Math.abs(cA.y - cB.y);

  if (horizontal) {
    const y = cA.y;
    const minX = Math.min(cA.x, cB.x);
    const maxX = Math.max(cA.x, cB.x);
    for (let x = minX; x <= maxX; x++) {
      for (let dy = -1; dy <= 1; dy++) {
        tiles[y + dy][x].cover = CoverType.NONE;
      }
    }
    const doorX_A = cB.x > cA.x ? roomA.rect.x + roomA.rect.w - 1 : roomA.rect.x;
    const doorX_B = cA.x > cB.x ? roomB.rect.x + roomB.rect.w - 1 : roomB.rect.x;
    roomA.doors.push({ x: doorX_A, y });
    roomB.doors.push({ x: doorX_B, y });
  } else {
    const x = cA.x;
    const minY = Math.min(cA.y, cB.y);
    const maxY = Math.max(cA.y, cB.y);
    for (let y = minY; y <= maxY; y++) {
      for (let dx = -1; dx <= 1; dx++) {
        tiles[y][x + dx].cover = CoverType.NONE;
      }
    }
    const doorY_A = cB.y > cA.y ? roomA.rect.y + roomA.rect.h - 1 : roomA.rect.y;
    const doorY_B = cA.y > cB.y ? roomB.rect.y + roomB.rect.h - 1 : roomB.rect.y;
    roomA.doors.push({ x, y: doorY_A });
    roomB.doors.push({ x, y: doorY_B });
  }
}

function addRoomPlatform(tiles, slot, rng) {
  const { x, y, w, h } = slot.rect;
  const pad = 4;

  const corners = [
    { px: x,           py: y,           stairX: x + pad,         stairY: y + 1,     dir: { x: -1, y: 0 } },
    { px: x + w - pad, py: y,           stairX: x + w - pad - 1, stairY: y + 1,     dir: { x: 1, y: 0 } },
    { px: x,           py: y + h - pad, stairX: x + pad,         stairY: y + h - 2, dir: { x: -1, y: 0 } },
    { px: x + w - pad, py: y + h - pad, stairX: x + w - pad - 1, stairY: y + h - 2, dir: { x: 1, y: 0 } }
  ];

  // Exclude any corner that overlaps a 2-tile doorway apron
  const valid = corners.filter(
    (c) =>
      !slot.doors.some(
        (d) =>
          d.x >= c.px - 2 &&
          d.x <= c.px + pad + 1 &&
          d.y >= c.py - 2 &&
          d.y <= c.py + pad + 1
      )
  );
  if (valid.length === 0) return null;

  const chosen = valid[Math.floor(rng() * valid.length)];

  // 1. Raise 4x4 pad to elevation 1
  for (let ty = chosen.py; ty < chosen.py + pad; ty++) {
    for (let tx = chosen.px; tx < chosen.px + pad; tx++) {
      tiles[ty][tx].elevation = 1;
      tiles[ty][tx].cover = CoverType.NONE;
    }
  }

  // 2. Stamp 1-tile stair link adjacent to the pad
  tiles[chosen.stairY][chosen.stairX].isStair = true;
  tiles[chosen.stairY][chosen.stairX].stairDir = chosen.dir;
  tiles[chosen.stairY][chosen.stairX].cover = CoverType.NONE;

  // 3. Add a Half Cover parapet on the inward corner for Parapet Stealth / Ledge Drops
  const parapetX = chosen.px === x ? chosen.px + pad - 1 : chosen.px;
  const parapetY = chosen.py === y ? chosen.py + pad - 1 : chosen.py;
  tiles[parapetY][parapetX].cover = CoverType.HALF;

  slot.platform = chosen;
  return chosen;
}

function populateRoomCover(tiles, slot, rng) {
  const { x, y, w, h } = slot.rect;
  const isNearDoor = (tx, ty) =>
    slot.doors.some((d) => Math.abs(d.x - tx) <= 2 && Math.abs(d.y - ty) <= 2);

  const isBlocked = (tx, ty) => {
    const cell = tiles[ty][tx];
    return cell.cover !== CoverType.NONE || cell.elevation === 1 || cell.isStair || isNearDoor(tx, ty);
  };

  let placed = 0;
  let attempts = 0;
  const targetCount = 4 + Math.floor(rng() * 3);

  while (placed < targetCount && attempts < 50) {
    attempts++;
    const tx = x + 2 + Math.floor(rng() * (w - 4));
    const ty = y + 2 + Math.floor(rng() * (h - 4));

    if (isBlocked(tx, ty)) continue;

    const isFull = rng() < 0.4;
    tiles[ty][tx].cover = isFull ? CoverType.FULL : CoverType.HALF;

    // Optionally extend Half Cover into a 2-tile barricade
    if (!isFull && rng() < 0.5) {
      const nx = tx + (rng() < 0.5 ? 1 : 0);
      const ny = nx === tx ? ty + 1 : ty;
      if (nx < x + w - 2 && ny < y + h - 2 && !isBlocked(nx, ny)) {
        tiles[ny][nx].cover = CoverType.HALF;
      }
    }
    placed++;
  }
}

function buildSafePatrolWaypoints(tiles, slot) {
  const { x, y, w, h } = slot.rect;
  const raw = [
    { x: x + 2, y: y + 2 },
    { x: x + w - 3, y: y + 2 },
    { x: x + w - 3, y: y + h - 3 },
    { x: x + 2, y: y + h - 3 }
  ];

  // Keep only walkable ground-level waypoints; fall back to room center if needed
  const safe = raw.filter((p) => {
    const cell = tiles[p.y][p.x];
    return cell.cover === CoverType.NONE && cell.elevation === 0;
  });

  return safe.length >= 2 ? safe : [slot.center];
}
