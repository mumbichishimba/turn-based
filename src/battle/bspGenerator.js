import { CoverType, CARDINAL_DIRS } from './gridManager.js';

export const RoomType = Object.freeze({
  BSP_ARENA: 'bsp_arena',
  CLIFFSIDE_BRIDGE: 'cliffside_bridge',
  SUNKEN_ORRERY: 'sunken_orrery',
  RELIC_SANCTUM: 'relic_sanctum'
});

class BSPNode {
  constructor(x, y, w, h) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.left = null; this.right = null; this.room = null;
  }

  split(minSize = 7, rng = Math.random) {
    if (this.left || this.right) return false;
    let splitH = rng() > 0.5;
    if (this.w > this.h && this.w / this.h >= 1.25) splitH = false;
    else if (this.h > this.w && this.h / this.w >= 1.25) splitH = true;

    const max = (splitH ? this.h : this.w) - minSize;
    if (max <= minSize) return false;

    const cut = Math.floor(minSize + rng() * (max - minSize));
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
  static generateArena(grid, width = 24, height = 24, roomType = RoomType.BSP_ARENA, rng = Math.random) {
    if (roomType === RoomType.CLIFFSIDE_BRIDGE) {
      return this._generateCliffsideBridge(grid, width, height);
    }
    if (roomType === RoomType.SUNKEN_ORRERY) {
      return this._generateSunkenOrrery(grid, width, height);
    }
    if (roomType === RoomType.RELIC_SANCTUM) {
      return this._generateRelicSanctum(grid, width, height);
    }
    return this._generateBSPArena(grid, width, height, rng);
  }

  // --- 1. Classic BSP Ruins ---
  static _generateBSPArena(grid, width, height, rng = Math.random) {
    grid.initialize(width, height);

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
      if (node.split(7, rng)) {
        queue.push(node.left, node.right);
      } else {
        leaves.push(node);
      }
    }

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

    for (let i = 1; i < rooms.length; i++) {
      this._carveCorridor(grid, rooms[i - 1], rooms[i]);
    }

    const playerSpawns = this._carveSpawnZone(grid, Math.floor(width / 2) - 2, height - 4, 4);
    const enemySpawns = this._carveSpawnZone(grid, Math.floor(width / 2) - 2, 2, 5);

    this._carveCorridor(grid, { cx: Math.floor(width / 2), cy: height - 3 }, rooms[rooms.length - 1]);
    this._carveCorridor(grid, { cx: Math.floor(width / 2), cy: 3 }, rooms[0]);

    this._carveElevatedTerrace(grid, width, height);

    const spawnSet = new Set([...playerSpawns, ...enemySpawns].map((p) => `${p.x},${p.y}`));
    for (let x = 2; x < width - 2; x++) {
      for (let y = 4; y < height - 4; y++) {
        const cell = grid.cells[x][y];
        if (cell.cover !== CoverType.NONE || cell.isStair || cell.elevation > 0) continue;
        if (spawnSet.has(`${x},${y}`)) continue;
        if (this._hasAdjacentWall(grid, x, y)) continue;
        if (this._hasAdjacentCover(grid, x, y)) continue;

        if (rng() < 0.25) {
          const type = rng() < 0.43 ? CoverType.FULL : CoverType.HALF;
          grid.setCover(x, y, type, false);
        }
      }
    }

    this._finalizeMeshes(grid, 'default');
    return { playerSpawns, enemySpawns };
  }

  // --- 2. Cliffside Ruins & Bridge (image.png) ---
  static _generateCliffsideBridge(grid, width, height) {
    grid.initialize(width, height);

    // Chasm void on East/South-East (x >= 14) except for the stone bridge & East plateau
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
          if (x < 14) grid.setCover(x, y, CoverType.WALL, false);
          else grid.setVoid(x, y, true);
        } else if (x >= 14 && x <= 17) {
          // Chasm
          grid.setVoid(x, y, true);
        } else if (x >= 18 && (y < 5 || y > 18)) {
          grid.setVoid(x, y, true);
        }
      }
    }

    // 3-tile-wide Stone Bridge spanning the chasm (x: 14..17, y: 10..12)
    for (let x = 14; x <= 17; x++) {
      for (let y = 10; y <= 12; y++) {
        grid.setVoid(x, y, false);
      }
    }

    // West Elevated Cliff Ruins (elevation = 1, x: 2..8, y: 5..17)
    for (let x = 2; x <= 8; x++) {
      for (let y = 5; y <= 17; y++) {
        grid.setElevation(x, y, 1, false);
      }
    }

    // Two wide stairways descending East from the cliff terrace
    for (const sy of [7, 8, 14, 15]) {
      grid.setStair(9, sy, { x: -1, y: 0 }, false);
    }

    // Ruined Full Cover pillars & Half Cover sandbags/barricades
    grid.setCover(6, 10, CoverType.FULL, false);
    grid.setCover(6, 13, CoverType.FULL, false);
    grid.setCover(8, 6, CoverType.HALF, false);
    grid.setCover(8, 16, CoverType.HALF, false);

    grid.setCover(11, 9, CoverType.HALF, false);
    grid.setCover(11, 13, CoverType.HALF, false);
    grid.setCover(12, 6, CoverType.FULL, false);
    grid.setCover(12, 16, CoverType.FULL, false);

    // East cliffhead barricades
    grid.setCover(18, 9, CoverType.HALF, false);
    grid.setCover(18, 13, CoverType.HALF, false);
    grid.setCover(20, 8, CoverType.FULL, false);
    grid.setCover(20, 15, CoverType.FULL, false);

    const playerSpawns = [
      { x: 4, y: 8 }, { x: 4, y: 10 }, { x: 4, y: 12 }, { x: 4, y: 14 }
    ];
    const enemySpawns = [
      { x: 20, y: 10 }, { x: 20, y: 12 }, { x: 21, y: 11 }, { x: 20, y: 14 }, { x: 21, y: 9 }
    ];

    this._finalizeMeshes(grid, 'cliffside');
    return { playerSpawns, enemySpawns };
  }

  // --- 3. The Sunken Orrery & Astrolabe Chamber (image_2.png) ---
  static _generateSunkenOrrery(grid, width, height) {
    grid.initialize(width, height);
    const cx = 11.5;
    const cy = 11.5;

    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
          grid.setCover(x, y, CoverType.WALL, false);
          continue;
        }

        const dist = Math.hypot(x - cx, y - cy);
        // Outer elevated gallery ring
        if (x <= 3 || x >= width - 4 || y <= 3 || y >= height - 4) {
          grid.setElevation(x, y, 1, false);
        } else if (dist > 3.2 && dist < 7.6) {
          // Sunken glowing Aether water basin
          grid.setVoid(x, y, true);
        }
      }
    }

    // 4 Radial Stone Bridges (2 tiles wide along N/S/E/W)
    for (let i = 4; i <= width - 5; i++) {
      grid.setVoid(i, 11, false);
      grid.setVoid(i, 12, false);
      grid.setVoid(11, i, false);
      grid.setVoid(12, i, false);
    }

    // 4 Stairways connecting outer elevated gallery to lower ring/bridges
    grid.setStair(11, 4, { x: 0, y: -1 }, false);
    grid.setStair(12, 4, { x: 0, y: -1 }, false);
    grid.setStair(11, height - 5, { x: 0, y: 1 }, false);
    grid.setStair(12, height - 5, { x: 0, y: 1 }, false);
    grid.setStair(4, 11, { x: -1, y: 0 }, false);
    grid.setStair(4, 12, { x: -1, y: 0 }, false);
    grid.setStair(width - 5, 11, { x: 1, y: 0 }, false);
    grid.setStair(width - 5, 12, { x: 1, y: 0 }, false);

    // Central Orrery Dais cover & outer gallery battlements
    grid.setCover(10, 10, CoverType.HALF, false);
    grid.setCover(13, 10, CoverType.HALF, false);
    grid.setCover(10, 13, CoverType.HALF, false);
    grid.setCover(13, 13, CoverType.HALF, false);

    grid.setCover(6, 3, CoverType.FULL, false);
    grid.setCover(17, 3, CoverType.FULL, false);
    grid.setCover(6, 20, CoverType.FULL, false);
    grid.setCover(17, 20, CoverType.FULL, false);

    const playerSpawns = [
      { x: 9, y: 21 }, { x: 10, y: 21 }, { x: 13, y: 21 }, { x: 14, y: 21 }
    ];
    const enemySpawns = [
      { x: 10, y: 2 }, { x: 12, y: 2 }, { x: 13, y: 2 }, { x: 11, y: 2 }, { x: 14, y: 2 }
    ];

    this._finalizeMeshes(grid, 'orrery');
    grid.spawnOrreryProp(12 * grid.tileSize, 12 * grid.tileSize);
    return { playerSpawns, enemySpawns };
  }

  // --- 4. Relic Sanctum / Catacombs (image_3.png) ---
  static _generateRelicSanctum(grid, width, height) {
    grid.initialize(width, height);

    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
          grid.setCover(x, y, CoverType.WALL, false);
        }
      }
    }

    // Sunken catacomb trenches on East/West flanks
    for (let y = 6; y <= 17; y++) {
      if (y === 11 || y === 12) continue; // Side stone bridges
      for (const tx of [4, 5, 18, 19]) {
        grid.setVoid(tx, y, true);
      }
    }

    // Raised Central Relic Dais (elevation = 1, x: 8..15, y: 8..15)
    for (let x = 8; x <= 15; x++) {
      for (let y = 8; y <= 15; y++) {
        grid.setElevation(x, y, 1, false);
      }
    }

    // 4-way Stairways into the Relic Dais
    grid.setStair(11, 16, { x: 0, y: -1 }, false);
    grid.setStair(12, 16, { x: 0, y: -1 }, false);
    grid.setStair(11, 7, { x: 0, y: 1 }, false);
    grid.setStair(12, 7, { x: 0, y: 1 }, false);
    grid.setStair(7, 11, { x: 1, y: 0 }, false);
    grid.setStair(7, 12, { x: 1, y: 0 }, false);
    grid.setStair(16, 11, { x: -1, y: 0 }, false);
    grid.setStair(16, 12, { x: -1, y: 0 }, false);

    // 4 Obelisk Pillars at Dais corners + flank cover
    grid.setCover(8, 8, CoverType.FULL, false);
    grid.setCover(15, 8, CoverType.FULL, false);
    grid.setCover(8, 15, CoverType.FULL, false);
    grid.setCover(15, 15, CoverType.FULL, false);

    grid.setCover(9, 19, CoverType.HALF, false);
    grid.setCover(14, 19, CoverType.HALF, false);
    grid.setCover(9, 4, CoverType.HALF, false);
    grid.setCover(14, 4, CoverType.HALF, false);

    const playerSpawns = [
      { x: 10, y: 21 }, { x: 11, y: 21 }, { x: 12, y: 21 }, { x: 13, y: 21 }
    ];
    const enemySpawns = [
      { x: 10, y: 2 }, { x: 12, y: 2 }, { x: 13, y: 2 }, { x: 11, y: 2 }, { x: 14, y: 2 }
    ];

    this._finalizeMeshes(grid, 'sanctum');
    grid.spawnRelicAltarProp(12 * grid.tileSize, 12 * grid.tileSize);
    return { playerSpawns, enemySpawns };
  }

  static _finalizeMeshes(grid, theme) {
    grid.buildThemedFloor(theme);
    const spawnedLadders = new Set();
    for (let x = 0; x < grid.width; x++) {
      for (let y = 0; y < grid.height; y++) {
        const cell = grid.cells[x][y];
        if (cell.elevation > 0) {
          grid.setElevation(x, y, cell.elevation, true);
        }
        if (cell.isStair && cell.stairDir) {
          grid.setStair(x, y, cell.stairDir, true);
        }
        if (cell.ladderTo) {
          const k = [x, y, cell.ladderTo.x, cell.ladderTo.y].sort().join(',');
          if (!spawnedLadders.has(k)) {
            spawnedLadders.add(k);
            grid.setLadder(x, y, cell.ladderTo.x, cell.ladderTo.y, true);
          }
        }
        if (cell.cover !== CoverType.NONE) {
          grid.setCover(x, y, cell.cover, true);
        }
      }
    }
  }

  static _carveElevatedTerrace(grid, width, height) {
    const x0 = Math.floor(width / 2) - 3;
    const x1 = Math.floor(width / 2) + 2;
    const y0 = Math.floor(height / 2) - 3;
    const y1 = Math.floor(height / 2) + 2;

    for (let x = x0 - 2; x <= x1 + 2; x++) {
      for (let y = y0 - 2; y <= y1 + 2; y++) {
        if (x > 0 && x < width - 1 && y > 0 && y < height - 1) {
          grid.setCover(x, y, CoverType.NONE, false);
        }
      }
    }

    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        grid.setElevation(x, y, 1, false);
      }
    }

    const midX = Math.floor((x0 + x1) / 2);
    grid.setStair(midX, y1 + 1, { x: 0, y: -1 }, false);
    grid.setStair(midX + 1, y1 + 1, { x: 0, y: -1 }, false);
    grid.setStair(midX, y0 - 1, { x: 0, y: 1 }, false);
    grid.setStair(midX + 1, y0 - 1, { x: 0, y: 1 }, false);

    // Side ladders on East & West flanks of the terrace
    grid.setLadder(x0 - 1, midX, x0, midX, false);
    grid.setLadder(x1 + 1, midX + 1, x1, midX + 1, false);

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
