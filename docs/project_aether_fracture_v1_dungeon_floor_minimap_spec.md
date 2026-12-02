# Project Aether-Fracture V1 — Interconnected Dungeon Floor & Minimap Spec

**Modules to Add:**
* `src/battle/dungeonGenerator.js` — 3×3 macro-slot (`48×48` tile) floor generator with 3-tile corridors, 1 flanking loop, 2-tile doorway aprons, optional `4×4` `elevation: 1` platforms, and room patrol loops.
* `src/ui/minimap.js` — Lightweight `<canvas>` minimap tracking `UNSEEN` → `DISCOVERED` → `CLEARED` room states, player position, and active enemy pods.
* **`GridManager` Integration:** Neighbor-checked wall culling to trim ~75% of dead void wall instances before building the `InstancedMesh`.

---

## 1. Floor Architecture Rules

1. **3×3 Macro-Slot Grid (`48×48` tiles):** Each slot is `16×16` tiles. Claiming 5 connected slots (`1 ENTRY`, `3 COMBAT`, `1 EXIT`) leaves 4 empty void slots so Fog of War naturally isolates encounters between rooms.
2. **1 Flanking Loop:** After the initial 5-room walk, connect one extra pair of adjacent rooms so players can approach patrolling pods from behind for a **Preemptive Strike**.
3. **3-Tile-Wide Corridors:** Prevents trailing-squad traffic jams in Free Roam and allows flanking/peeking around doorway corners in combat.
4. **3-Layer Room Stamping Order:**
   * **Layer 1:** Reserve a 2-tile clear apron around every doorway.
   * **Layer 2:** Stamp one `4×4` corner platform (`elevation: 1`) with a 1-tile stair link and a Half Cover parapet in eligible `COMBAT`/`EXIT` rooms.
   * **Layer 3:** Scatter 4–6 Half/Full cover blocks on remaining ground tiles and generate 4 inset patrol waypoints that avoid cover and elevated tiles.

---

## 2. Complete Module: `src/battle/dungeonGenerator.js`

```javascript
// src/battle/dungeonGenerator.js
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
    { px: x,           py: y,           stairX: x + pad,         stairY: y + 1 },         // Top-Left
    { px: x + w - pad, py: y,           stairX: x + w - pad - 1, stairY: y + 1 },         // Top-Right
    { px: x,           py: y + h - pad, stairX: x + pad,         stairY: y + h - 2 },     // Bottom-Left
    { px: x + w - pad, py: y + h - pad, stairX: x + w - pad - 1, stairY: y + h - 2 }      // Bottom-Right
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
```

---

## 3. `GridManager` Wall-Culling Pass (Performance)

On a `48×48` dungeon floor (2,304 cells), roughly 60–70% of cells are solid void `CoverType.WALL` outside the rooms. Only emit a wall instance in your `InstancedMesh` if it touches at least one walkable tile (including diagonals so room corners stay sealed):

```javascript
// Drop into src/battle/gridManager.js when building wall InstancedMesh
export function isVisibleBorderWall(tiles, x, y, width, height) {
  if (tiles[y][x].cover !== CoverType.WALL) return false;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (tiles[ny][nx].cover !== CoverType.WALL) {
        return true; // Borders a room or corridor -> render this wall
      }
    }
  }
  return false; // Surrounded by void -> skip rendering
}
```

---

## 4. Minimal Minimap Overlay (`src/ui/minimap.js`)

Add a `<canvas id="minimap-canvas" width="156" height="156"></canvas>` to your HUD container and wire this controller to track room discovery and clear states:

```javascript
// src/ui/minimap.js
const COLORS = {
  UNSEEN: '#1a2030',
  ENTRY: '#2ecc71',
  COMBAT: '#38bdf8',
  CLEARED: '#475569',
  EXIT: '#f59e0b',
  CORRIDOR: '#334155',
  PLAYER: '#ffffff',
  POD: '#c084fc'
};

export class Minimap {
  constructor(canvasEl, floor) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.floor = floor;
    this.scale = canvasEl.width / floor.width;

    // Room discovery state: 'UNSEEN' | 'DISCOVERED' | 'CLEARED'
    this.roomStates = new Map();
    for (const room of floor.rooms) {
      this.roomStates.set(room.id, room.role === 'ENTRY' ? 'DISCOVERED' : 'UNSEEN');
    }
  }

  markDiscovered(roomId) {
    if (roomId >= 0 && this.roomStates.get(roomId) === 'UNSEEN') {
      this.roomStates.set(roomId, 'DISCOVERED');
    }
  }

  markCleared(roomId) {
    if (roomId >= 0) {
      this.roomStates.set(roomId, 'CLEARED');
    }
  }

  render(playerGridPos, activePods = []) {
    const { ctx, canvas, floor, scale } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Draw corridors between discovered rooms
    ctx.strokeStyle = COLORS.CORRIDOR;
    ctx.lineWidth = Math.max(3, 3 * scale);
    for (const [idA, idB] of floor.edges) {
      if (this.roomStates.get(idA) === 'UNSEEN' && this.roomStates.get(idB) === 'UNSEEN') continue;
      const a = floor.rooms[idA].center;
      const b = floor.rooms[idB].center;
      ctx.beginPath();
      ctx.moveTo(a.x * scale, a.y * scale);
      ctx.lineTo(b.x * scale, b.y * scale);
      ctx.stroke();
    }

    // 2. Draw discovered / cleared rooms
    for (const room of floor.rooms) {
      const state = this.roomStates.get(room.id);
      if (state === 'UNSEEN') continue;

      const { x, y, w, h } = room.rect;
      ctx.fillStyle = state === 'CLEARED' ? COLORS.CLEARED : COLORS[room.role];
      ctx.globalAlpha = state === 'CLEARED' ? 0.45 : 0.75;
      ctx.fillRect(x * scale, y * scale, w * scale, h * scale);
      ctx.globalAlpha = 1.0;

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.strokeRect(x * scale, y * scale, w * scale, h * scale);
    }

    // 3. Draw enemy pod dots in discovered rooms
    ctx.fillStyle = COLORS.POD;
    for (const pod of activePods) {
      if (pod.defeated || this.roomStates.get(pod.roomId) !== 'DISCOVERED') continue;
      ctx.beginPath();
      ctx.arc(pod.gridPos.x * scale, pod.gridPos.y * scale, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Draw player leader dot
    if (playerGridPos) {
      ctx.fillStyle = COLORS.PLAYER;
      ctx.beginPath();
      ctx.arc(playerGridPos.x * scale, playerGridPos.y * scale, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
```

---

## 5. Wiring Checklist

1. **Generate Floor:** Call `const floor = generateDungeonFloor(rng, 5)` on wave/floor start and pass `floor.tiles` into `GridManager`.
2. **Cull Walls:** Use `isVisibleBorderWall()` when populating the `WALL` `InstancedMesh` so draw calls and triangles stay low.
3. **Update Camera Bounds:** Set `SceneController` pan clamping dynamically to `[0, floor.width * tileSize]`.
4. **Update Minimap on Step:** Whenever the leader enters a new tile `(px, py)`, call `minimap.markDiscovered(floor.tiles[py][px].roomId)` and `minimap.render(leaderCell, pods)`.
5. **Clear & Exit:** When a pod is defeated, call `minimap.markCleared(pod.roomId)`. Once the `EXIT` room is cleared and the leader reaches `floor.exitCell`, trigger the Next Floor / Victory modal.