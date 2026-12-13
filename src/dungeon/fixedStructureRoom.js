import { CoverType } from '../battle/gridManager.js';
import {
  FIXED_SHELL_SIZE,
  createStructureBuildContext
} from './structures/structureBuilderHelpers.js';
import { getLandmarkStructure } from './structures/structureRegistry.js';

export { FIXED_SHELL_SIZE };
export const FIXED_STANDALONE_GRID = 40;

/**
 * Mounts any registered swappable building descriptor inside a 36×36 floor shell
 * whose top-left grid coordinate is `(originX, originY)`. Works identically for both
 * standalone fixed-room mode and 2×2 embedded dungeon slots.
 */
export function mountStructureInShell(grid, originX, originY, structureId = 'ziggurat', opts = {}) {
  const structure = getLandmarkStructure(structureId);
  const ctx = createStructureBuildContext(grid, originX, originY, FIXED_SHELL_SIZE, {
    roomId: opts.roomId ?? 0,
    prefix: opts.prefix || `landmark_${opts.roomId ?? 0}_${structure.id}_`,
    cliffside: Boolean(opts.cliffside)
  });

  const built = structure.build(ctx);

  // Stamp partial cliffside parapet pillars/braziers around outer 36x36 shell rim when cliffside is active
  if (opts.cliffside && opts.stampCliffParapets !== false) {
    for (let i = 3; i <= FIXED_SHELL_SIZE - 4; i += 4) {
      if (i >= 15 && i <= 20) continue; // keep N/S gate avenues open
      for (const [lx, ly] of [
        [i, 0],
        [i, FIXED_SHELL_SIZE - 1],
        [0, i],
        [FIXED_SHELL_SIZE - 1, i]
      ]) {
        const cell = ctx.getLocalCell(lx, ly, 'surface_0');
        if (cell && !cell.isVoid && cell.cover === CoverType.NONE) {
          cell.cover = i % 8 === 3 ? CoverType.FULL : CoverType.HALF;
        }
      }
    }
  }

  const initialHazards = Array.isArray(built.initialHazards)
    ? built.initialHazards.map((h) => ({
        ...h,
        x: originX + (h.lx ?? 0),
        y: originY + (h.ly ?? 0),
        surfaceId: h.surfaceId || 'surface_0'
      }))
    : [];

  grid._rebuildCoverInstances();
  return {
    structure,
    shellBounds: {
      x: originX,
      y: originY,
      w: FIXED_SHELL_SIZE,
      h: FIXED_SHELL_SIZE
    },
    ...built,
    initialHazards
  };
}

/**
 * Builds the generic Fixed Landmark Room as a standalone 40×40 playable battleground
 * with the selected swappable building mounted inside its 36×36 inner shell.
 * Supports both Walled (fortress rim) and Cliffside (abyssal rim) exteriors cleanly.
 */
export function buildStandaloneFixedStructureRoom(grid, structureId = 'ziggurat', opts = {}) {
  const cliffside = Boolean(opts.cliffside);
  const structure = getLandmarkStructure(structureId);
  const W = FIXED_STANDALONE_GRID;
  const H = FIXED_STANDALONE_GRID;
  const originX = 2;
  const originY = 2;

  grid.initialize(W, H);

  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) {
      const insideShell =
        x >= originX &&
        x < originX + FIXED_SHELL_SIZE &&
        y >= originY &&
        y < originY + FIXED_SHELL_SIZE;
      const cell = grid.cells[x][y];
      if (insideShell) {
        cell.cover = CoverType.NONE;
        cell.isVoid = false;
        cell.roomId = 0;
        cell.elevation = 0;
      } else if (cliffside) {
        cell.cover = CoverType.NONE;
        cell.isVoid = true;
        cell.roomId = -1;
        cell.elevation = 0;
      } else {
        cell.cover = CoverType.WALL;
        cell.isVoid = false;
        cell.roomId = -1;
        cell.elevation = 0;
      }
    }
  }

  const gridTheme =
    structure.biome === 'cliffside'
      ? 'cliffside'
      : structure.biome === 'sanctum'
      ? 'sanctum'
      : structure.biome === 'orrery'
      ? 'orrery'
      : 'default';

  const roomBiomes = new Map([[0, structure.biome || 'ruins']]);
  grid.buildThemedFloor(gridTheme, roomBiomes, { cliffside });

  const mounted = mountStructureInShell(grid, originX, originY, structure.id, {
    roomId: 0,
    cliffside,
    stampCliffParapets: cliffside,
    prefix: `fixed_${structure.id}_`
  });

  // Ensure every spawn is on a valid walkable cell
  const safePlayerSpawns = (mounted.playerSpawns || []).filter((sp) => {
    const c = grid.getCell(sp.x, sp.y, sp.surfaceId || 'surface_0');
    return c && !c.isVoid && c.cover === CoverType.NONE;
  });
  if (safePlayerSpawns.length < 4) {
    for (let dx = 15; dx <= 20 && safePlayerSpawns.length < 4; dx++) {
      const gx = originX + dx;
      const gy = originY + FIXED_SHELL_SIZE - 3;
      const c = grid.getCell(gx, gy, 'surface_0');
      if (c && !c.isVoid && c.cover === CoverType.NONE && !safePlayerSpawns.some((s) => s.x === gx && s.y === gy)) {
        safePlayerSpawns.push({ x: gx, y: gy, surfaceId: 'surface_0' });
      }
    }
  }

  return {
    ...mounted,
    playerSpawns: safePlayerSpawns,
    activeBounds: {
      minX: originX,
      maxX: originX + FIXED_SHELL_SIZE - 1,
      minY: originY,
      maxY: originY + FIXED_SHELL_SIZE - 1
    },
    cliffside
  };
}
