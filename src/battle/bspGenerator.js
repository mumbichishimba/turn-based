import { CoverType, CARDINAL_DIRS } from './gridManager.js';

class BSPNode {
  constructor(x, y, w, h) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.left = null; this.right = null; this.room = null;
  }

  split(minSize = 7) {
    if (this.left || this.right) return false;
    let splitH = Math.random() > 0.5;
    if (this.w > this.h && this.w / this.h >= 1.25) splitH = false;
    else if (this.h > this.w && this.h / this.w >= 1.25) splitH = true;

    const max = (splitH ? this.h : this.w) - minSize;
    if (max <= minSize) return false;

    const cut = Math.floor(minSize + Math.random() * (max - minSize));
    if (splitH) {
      this.left = new BSPNode(this.x, this.y, this.w, cut);
      this.right = new BSPNode(this.x, this.y + cut, this.w, this.h - cut);
    } else {
      this.left = new BSPNode(this.x, this.y, cut, this.h);
      this.right = new BSPNode(this.x + cut, this.y, this.w - cut, this.h);
    }
    return true;
  }
}

export class BSPGenerator {
  static generateArena(grid, width = 24, height = 24) {
    grid.initialize(width, height);

    // 1. Fill interior with WALL, then carve BSP rooms + corridors
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        grid.setCover(x, y, CoverType.WALL, false);
      }
    }

    const root = new BSPNode(1, 1, width - 2, height - 2);
    const leaves = [];
    const queue = [root];

    while (queue.length > 0) {
      const node = queue.shift();
      if (node.split(7)) {
        queue.push(node.left, node.right);
      } else {
        leaves.push(node);
      }
    }

    // Carve rooms (leave 1-tile margin inside each leaf)
    const rooms = [];
    for (const leaf of leaves) {
      const rw = Math.max(4, leaf.w - 2);
      const rh = Math.max(4, leaf.h - 2);
      const rx = leaf.x + 1;
      const ry = leaf.y + 1;
      leaf.room = {
        x: rx, y: ry, w: rw, h: rh,
        cx: Math.floor(rx + rw / 2), cy: Math.floor(ry + rh / 2)
      };
      rooms.push(leaf.room);

      for (let x = rx; x < rx + rw; x++) {
        for (let y = ry; y < ry + rh; y++) {
          grid.setCover(x, y, CoverType.NONE, false);
        }
      }
    }

    // Connect rooms with 2-tile-wide corridors so flanking lanes always exist
    for (let i = 1; i < rooms.length; i++) {
      this._carveCorridor(grid, rooms[i - 1], rooms[i]);
    }

    // 2. Carve guaranteed spawn bays (South = Radiant, North = Magitech-AI)
    const playerSpawns = this._carveSpawnZone(grid, Math.floor(width / 2) - 2, height - 4, 4);
    const enemySpawns = this._carveSpawnZone(grid, Math.floor(width / 2) - 2, 2, 3);

    // Connect spawn bays to nearest room
    this._carveCorridor(grid, { cx: Math.floor(width / 2), cy: height - 3 }, rooms[rooms.length - 1]);
    this._carveCorridor(grid, { cx: Math.floor(width / 2), cy: 3 }, rooms[0]);

    // 2b. Carve central elevated tactical terrace + 2-tile-wide stairways
    this._carveElevatedTerrace(grid, width, height);

    // 3. Populate interior cover: 30% Full / 40% Half / 30% Open
    //    Never place cover adjacent to a WALL or on stairs so entrances stay wide open.
    const spawnSet = new Set([...playerSpawns, ...enemySpawns].map((p) => `${p.x},${p.y}`));
    for (let x = 2; x < width - 2; x++) {
      for (let y = 4; y < height - 4; y++) {
        const cell = grid.cells[x][y];
        if (cell.cover !== CoverType.NONE || cell.isStair || cell.elevation > 0) continue;
        if (spawnSet.has(`${x},${y}`)) continue;
        if (this._hasAdjacentWall(grid, x, y)) continue;
        if (this._hasAdjacentCover(grid, x, y)) continue;

        const roll = Math.random();
        if (roll < 0.25) {
          const coverRoll = Math.random();
          const type = coverRoll < 0.43 ? CoverType.FULL : CoverType.HALF;
          grid.setCover(x, y, type, false);
        }
      }
    }

    // 4. Spawn Three.js meshes once all carving & cover decisions are finalized
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        const cell = grid.cells[x][y];
        if (cell.elevation > 0) {
          grid.setElevation(x, y, cell.elevation, true);
        }
        if (cell.isStair && cell.stairDir) {
          grid.setStair(x, y, cell.stairDir, true);
        }
        if (cell.cover !== CoverType.NONE) {
          grid.setCover(x, y, cell.cover, true);
        }
      }
    }

    return { playerSpawns, enemySpawns };
  }

  static _carveElevatedTerrace(grid, width, height) {
    const x0 = Math.floor(width / 2) - 3;  // 9
    const x1 = Math.floor(width / 2) + 2;  // 14 (6x6 terrace)
    const y0 = Math.floor(height / 2) - 3; // 9
    const y1 = Math.floor(height / 2) + 2; // 14

    // Clear a 2-tile apron around the terrace so stairs & flanking lanes are open
    for (let x = x0 - 2; x <= x1 + 2; x++) {
      for (let y = y0 - 2; y <= y1 + 2; y++) {
        if (x > 0 && x < width - 1 && y > 0 && y < height - 1) {
          grid.setCover(x, y, CoverType.NONE, false);
        }
      }
    }

    // Raise the 6x6 terrace to elevation = 1
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        grid.setElevation(x, y, 1, false);
      }
    }

    // 2-tile-wide South stairs (facing North into terrace: dir {x:0, y:-1})
    const midX = Math.floor((x0 + x1) / 2); // 11
    grid.setStair(midX, y1 + 1, { x: 0, y: -1 }, false);
    grid.setStair(midX + 1, y1 + 1, { x: 0, y: -1 }, false);

    // 2-tile-wide North stairs (facing South into terrace: dir {x:0, y:1})
    grid.setStair(midX, y0 - 1, { x: 0, y: 1 }, false);
    grid.setStair(midX + 1, y0 - 1, { x: 0, y: 1 }, false);

    // Tactical Half Cover battlements & Full Cover pillars on the high ground
    grid.setCover(x0, y0, CoverType.HALF, false);
    grid.setCover(x0, y1, CoverType.HALF, false);
    grid.setCover(x1, y0, CoverType.HALF, false);
    grid.setCover(x1, y1, CoverType.HALF, false);
    grid.setCover(x0 + 1, midX, CoverType.FULL, false);
    grid.setCover(x1 - 1, midX + 1, CoverType.FULL, false);
  }

  static _carveCorridor(grid, a, b) {
    let x = a.cx, y = a.cy;
    const carveBrush = (cx, cy) => {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx > 0 && nx < grid.width - 1 && ny > 0 && ny < grid.height - 1) {
            grid.setCover(nx, ny, CoverType.NONE, false);
          }
        }
      }
    };

    while (x !== b.cx) {
      carveBrush(x, y);
      x += Math.sign(b.cx - x);
    }
    while (y !== b.cy) {
      carveBrush(x, y);
      y += Math.sign(b.cy - y);
    }
    carveBrush(x, y);
  }

  static _carveSpawnZone(grid, startX, startY, count) {
    const spawns = [];
    for (let i = 0; i < count; i++) {
      const sx = startX + i;
      const sy = startY;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (
            grid.inBounds(sx + dx, sy + dy) &&
            sx + dx > 0 && sx + dx < grid.width - 1 &&
            sy + dy > 0 && sy + dy < grid.height - 1
          ) {
            grid.setCover(sx + dx, sy + dy, CoverType.NONE, false);
          }
        }
      }
      spawns.push({ x: sx, y: sy });
    }
    return spawns;
  }

  static _hasAdjacentWall(grid, x, y) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        if (grid.cells[x + dx]?.[y + dy]?.cover === CoverType.WALL) return true;
      }
    }
    return false;
  }

  static _hasAdjacentCover(grid, x, y) {
    let neighbors = 0;
    for (const d of CARDINAL_DIRS) {
      if (grid.cells[x + d.x][y + d.y].cover !== CoverType.NONE) neighbors++;
    }
    return neighbors >= 2;
  }
}
