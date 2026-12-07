import { CoverType } from './gridManager.js';

export const ADAPTED_ROOM_ARCHETYPES = Object.freeze([
  {
    id: 'sunken_cistern_plaza',
    name: 'Sunken Cistern Plaza',
    role: 'Combat',
    biome: 'orrery',
    flatSafe: true,
    desc: 'Cross causeway with Half Cover parapets spanning 4 recessed flooded basins.'
  },
  {
    id: 'cascading_weir_gallery',
    name: 'Cascading Weir Gallery',
    role: 'Combat',
    biome: 'orrery',
    flatSafe: false,
    desc: 'NW and East elevated balconies overlooking a SW flooded weir basin with flanking cover.'
  },
  {
    id: 'submerged_pillar_vault',
    name: 'Submerged Pillar Vault',
    role: 'Combat',
    biome: 'orrery',
    flatSafe: false,
    desc: 'Cross causeway over a submerged basin with Full Cover columns and a raised East alcove.'
  },
  {
    id: 'stepped_aqueduct_hall',
    name: 'Stepped Aqueduct Hall',
    role: 'Combat',
    biome: 'orrery',
    flatSafe: false,
    desc: 'North raised aqueduct terrace, mid-floor crossing, and flanking South overflow water pools.'
  },
  {
    id: 'split_gorge',
    name: 'Split-Lane Gorge',
    role: 'Combat',
    biome: 'cliffside',
    flatSafe: true,
    desc: 'Central chasm crossed by a solid stone bridge and a collapsible fragile plank.'
  },
  {
    id: 'ziggurat_terrace',
    name: 'Ziggurat Terrace',
    role: 'Combat',
    biome: 'ruins',
    flatSafe: false,
    desc: 'Concentric stepped pyramid with central obelisk, cardinal staircases, and corner parapets.'
  },
  {
    id: 'sinkhole_amphitheater',
    name: 'Sinkhole Amphitheater',
    role: 'Combat',
    biome: 'ruins',
    flatSafe: false,
    desc: 'Walkable sunken central crater ringed by ground deck and raised outer spectator ledges.'
  },
  {
    id: 'split_mezzanine',
    name: 'Split Mezzanine',
    role: 'Combat',
    biome: 'ruins',
    flatSafe: false,
    desc: 'North elevated mezzanine with dual staircases overlooking Half Cover rails and lower floor.'
  },
  {
    id: 'twin_balcony_overlook',
    name: 'Twin-Balcony Overlook',
    role: 'Combat',
    biome: 'cliffside',
    flatSafe: false,
    desc: 'Symmetric West and East sniper balconies with parapets flanking a pillared arena floor.'
  },
  {
    id: 'cantilever_overlook',
    name: 'Cantilevered Overlook',
    role: 'Combat',
    biome: 'cliffside',
    flatSafe: false,
    desc: 'High North cliff overlook stepped down via East/West wings to the lower courtyard.'
  },
  {
    id: 'siphon_crypt',
    name: 'Siphon Crypt',
    role: 'Combat',
    biome: 'sanctum',
    flatSafe: false,
    desc: 'Perimeter gallery overlooking a lowered crypt with columns, sarcophagi, and a central Conduit.'
  },
  {
    id: 'archive_library',
    name: 'Archive Library',
    role: 'Combat',
    biome: 'sanctum',
    flatSafe: true,
    desc: 'Parallel tall bookshelf stacks divided by clean cross-aisles and Half Cover reading desks.'
  },
  {
    id: 'baffle_ambush_hall',
    name: 'Baffle-Arch Ambush Hall',
    role: 'Combat',
    biome: 'ruins',
    flatSafe: false,
    desc: 'Raised side walkways overlooking staggered Full Cover baffle arches along the central lane.'
  },
  {
    id: 'cell_block_ward',
    name: 'Modular Cell Block',
    role: 'Combat',
    biome: 'ruins',
    flatSafe: true,
    desc: 'Structured detention cell bulkheads and Half Cover framing a central intersection.'
  },
  {
    id: 'sluice_bulkhead',
    name: 'Sluice Bulkhead Passage',
    role: 'Combat',
    biome: 'sanctum',
    flatSafe: true,
    desc: 'Alternating transverse Full Cover bulkheads, firing lanes, and flickering Braziers.'
  },
  {
    id: 'l_bend_keep',
    name: 'L-Bend Warden Keep',
    role: 'Combat',
    biome: 'ruins',
    flatSafe: false,
    desc: 'Dogleg bunker layout with a walled corner cutout, raised Warden dais, and Half Cover.'
  },
  {
    id: 'armory_bastion',
    name: 'Armory Staging Bastion',
    role: 'Combat',
    biome: 'ruins',
    flatSafe: true,
    desc: 'Munitions depot with Full Cover crate stacks, sandbag lines, and volatile Conduits.'
  },
  {
    id: 'turntable_rotunda',
    name: 'Turntable Rotunda',
    role: 'Combat',
    biome: 'orrery',
    flatSafe: false,
    desc: 'Raised central rotunda dais linked by cardinal stone bridges over a circular chasm moat.'
  },
  {
    id: 'harmonic_bridge_vault',
    name: 'Harmonic Bridge Vault',
    role: 'Combat',
    biome: 'sanctum',
    flatSafe: false,
    desc: 'Elevated central bridge spanning flanking chasms, bordered by volatile Aether Conduits.'
  },
  {
    id: 'conduit_nexus',
    name: 'Conduit Nexus Sanctum',
    role: 'Combat',
    biome: 'sanctum',
    flatSafe: false,
    desc: 'Concentric stepped sanctum core surrounded by glowing Conduits and Full Cover pylons.'
  },
  {
    id: 'foundry_slag_deck',
    name: 'Foundry Slag Deck',
    role: 'Combat',
    biome: 'cliffside',
    flatSafe: false,
    desc: 'Raised central crane deck bordered by slag trenches, steel bridges, and Braziers.'
  },
  {
    id: 'collapsing_bridge_vault',
    name: 'Collapsing Slab Chasm',
    role: 'Combat',
    biome: 'cliffside',
    flatSafe: true,
    desc: 'Chasm crossed by a solid stone anchor bridge and a risky collapsible fragile span.'
  },
  {
    id: 'furnace_crucible',
    name: 'Furnace Crucible',
    role: 'Combat',
    biome: 'sanctum',
    flatSafe: true,
    desc: 'Central hearth ringed by 4 Braziers, blast-shield pillars, and volatile Aether Conduits.'
  },
  {
    id: 'cave_rubble_arena',
    name: 'Cave-In Rubble Arena',
    role: 'Combat',
    biome: 'cliffside',
    flatSafe: false,
    desc: 'Walkable sunken impact crater, raised East cliff ledge, and scattered boulder cover.'
  },
  {
    id: 'abyssal_sky_spire',
    name: 'Abyssal Sky-Spire',
    role: 'Combat',
    biome: 'cliffside',
    flatSafe: false,
    desc: 'Multi-tier floating citadel & flanking terraces linked by twin energy bridges over an abyssal chasm with sunken pools.'
  }
]);

export const ADAPTED_THEME_WEIGHTS = Object.freeze({
  bsp_arena: [
    'ziggurat_terrace',
    'sinkhole_amphitheater',
    'split_mezzanine',
    'baffle_ambush_hall',
    'cell_block_ward',
    'l_bend_keep',
    'armory_bastion',
    'abyssal_sky_spire'
  ],
  cliffside_bridge: [
    'split_gorge',
    'twin_balcony_overlook',
    'cantilever_overlook',
    'foundry_slag_deck',
    'collapsing_bridge_vault',
    'cave_rubble_arena',
    'abyssal_sky_spire'
  ],
  sunken_orrery: [
    'sunken_cistern_plaza',
    'cascading_weir_gallery',
    'submerged_pillar_vault',
    'stepped_aqueduct_hall',
    'turntable_rotunda'
  ],
  relic_sanctum: [
    'siphon_crypt',
    'archive_library',
    'sluice_bulkhead',
    'harmonic_bridge_vault',
    'conduit_nexus',
    'furnace_crucible'
  ]
});

const DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 }
];

function clampElev(e) {
  return Math.max(-1, Math.min(3, Math.round(e)));
}

function inRect(slot, tx, ty) {
  const { x, y, w, h } = slot.rect;
  return tx >= x && tx < x + w && ty >= y && ty < y + h;
}

function inInner(slot, tx, ty) {
  const { x, y, w, h } = slot.rect;
  return tx > x && tx < x + w - 1 && ty > y && ty < y + h - 1;
}

function isNearDoor(slot, tx, ty) {
  return (slot.doors || []).some((d) => Math.abs(d.x - tx) <= 2 && Math.abs(d.y - ty) <= 2);
}

function setElevSafe(tiles, slot, tx, ty, elev) {
  if (!inInner(slot, tx, ty) || isNearDoor(slot, tx, ty)) return false;
  const cell = tiles[ty]?.[tx];
  if (!cell) return false;
  cell.elevation = clampElev(elev);
  cell.isVoid = false;
  cell.cover = CoverType.NONE;
  cell.isStair = false;
  cell.stairDir = null;
  return true;
}

function setVoidSafe(tiles, slot, tx, ty) {
  if (!inInner(slot, tx, ty) || isNearDoor(slot, tx, ty)) return false;
  const cell = tiles[ty]?.[tx];
  if (!cell) return false;
  cell.isVoid = true;
  cell.cover = CoverType.NONE;
  cell.isStair = false;
  cell.stairDir = null;
  cell.isBridge = false;
  cell.isFragileBridge = false;
  cell.isConduit = false;
  cell.isBrazier = false;
  return true;
}

function setBridgeSafe(tiles, slot, tx, ty, elev, fragile = false) {
  if (!inInner(slot, tx, ty) || isNearDoor(slot, tx, ty)) return false;
  const cell = tiles[ty]?.[tx];
  if (!cell) return false;
  cell.isVoid = false;
  cell.cover = CoverType.NONE;
  cell.elevation = clampElev(elev);
  cell.isStair = false;
  cell.stairDir = null;
  cell.isBridge = true;
  cell.isFragileBridge = Boolean(fragile);
  cell.bridgeIntact = true;
  cell.isConduit = false;
  cell.isBrazier = false;
  return true;
}

function setCoverPropSafe(tiles, slot, tx, ty, coverType, opts = {}) {
  if (!inInner(slot, tx, ty) || isNearDoor(slot, tx, ty)) return false;
  const cell = tiles[ty]?.[tx];
  if (!cell || cell.isVoid || cell.isStair || cell.isBridge) return false;
  cell.cover = coverType;
  if (opts.isConduit) cell.isConduit = true;
  if (opts.isBrazier) cell.isBrazier = true;
  return true;
}

function setStairSafe(tiles, slot, tx, ty, dx, dy) {
  if (!inInner(slot, tx, ty) || isNearDoor(slot, tx, ty)) return false;
  const nx = tx + dx;
  const ny = ty + dy;
  if (!inRect(slot, nx, ny)) return false;
  const cell = tiles[ty]?.[tx];
  const next = tiles[ny]?.[nx];
  if (!cell || !next) return false;
  if (cell.isVoid || next.isVoid || cell.cover !== CoverType.NONE || next.cover !== CoverType.NONE) return false;
  if (cell.isBridge) return false;
  if (next.elevation !== cell.elevation + 1) return false;
  cell.isStair = true;
  cell.stairDir = { x: dx, y: dy };
  return true;
}

function attachStairsToElevatedEdges(tiles, slot, targetElev, baseElev) {
  const { x, y, w, h } = slot.rect;
  for (let ty = y + 1; ty <= y + h - 2; ty++) {
    for (let tx = x + 1; tx <= x + w - 2; tx++) {
      const c = tiles[ty]?.[tx];
      if (!c || c.isVoid || c.cover !== CoverType.NONE || c.elevation !== targetElev) continue;
      for (const d of DIRS) {
        const bx = tx - d.x;
        const by = ty - d.y;
        const b = tiles[by]?.[bx];
        if (b && !b.isVoid && b.cover === CoverType.NONE && !b.isBridge && b.elevation === baseElev && setStairSafe(tiles, slot, bx, by, d.x, d.y)) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Stamps one of the 24 adapted Snap-inspired room elements onto the legacy tactical grid.
 * Returns true if `arch` matched an adapted room element, false otherwise.
 */
export function stampAdaptedArchetype(tiles, slot, arch, rng = Math.random) {
  const { x, y, w, h } = slot.rect;
  const cx = slot.center.x;
  const cy = slot.center.y;
  const base = clampElev(slot.elevation ?? 0);

  if (arch === 'sunken_cistern_plaza') {
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        const dx = Math.abs(tx - cx);
        const dz = Math.abs(ty - cy);
        if (dx >= 1 && dz >= 1 && !(dx === 1 && dz === 1)) {
          setVoidSafe(tiles, slot, tx, ty);
        }
      }
    }
    setCoverPropSafe(tiles, slot, cx - 1, cy - 1, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx + 1, cy + 1, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx - 1, cy + 1, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx + 1, cy - 1, CoverType.HALF);
    return true;
  }

  if (arch === 'cascading_weir_gallery') {
    const up = clampElev(base + 1);
    for (let ty = y + 2; ty <= cy - 1; ty++) {
      for (let tx = x + 2; tx <= cx - 1; tx++) {
        setElevSafe(tiles, slot, tx, ty, up);
      }
    }
    for (let ty = y + 2; ty <= cy; ty++) {
      for (let tx = Math.max(cx + 2, x + w - 3); tx <= x + w - 2; tx++) {
        setElevSafe(tiles, slot, tx, ty, up);
      }
    }
    for (let ty = cy + 1; ty <= y + h - 3; ty++) {
      for (let tx = x + 2; tx <= cx - 1; tx++) {
        setVoidSafe(tiles, slot, tx, ty);
      }
    }
    for (let ty = y + 2; ty <= cy - 1; ty++) {
      if (setStairSafe(tiles, slot, cx, ty, -1, 0)) break;
    }
    for (let ty = y + 2; ty <= cy; ty++) {
      const ex = Math.max(cx + 2, x + w - 3) - 1;
      if (setStairSafe(tiles, slot, ex, ty, 1, 0)) break;
    }
    setCoverPropSafe(tiles, slot, cx - 2, cy - 2, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx + 1, cy + 1, CoverType.HALF);
    return true;
  }

  if (arch === 'submerged_pillar_vault') {
    const up = clampElev(base + 1);
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        const dx = Math.abs(tx - cx);
        const dz = Math.abs(ty - cy);
        if (dx >= 2 && dz >= 2 && !(dx === 2 && dz === 2)) {
          setVoidSafe(tiles, slot, tx, ty);
        }
      }
    }
    for (let ty = cy - 1; ty <= cy + 1; ty++) {
      for (let tx = x + w - 3; tx <= x + w - 2; tx++) {
        setElevSafe(tiles, slot, tx, ty, up);
      }
    }
    setStairSafe(tiles, slot, x + w - 4, cy, 1, 0);
    if (w >= 11 && h >= 11) {
      for (const [ox, oy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
        setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.FULL);
      }
    } else {
      for (const [ox, oy] of [[-2, -1], [2, 1]]) {
        setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.FULL);
      }
    }
    setCoverPropSafe(tiles, slot, cx, cy - 2, CoverType.HALF);
    return true;
  }

  if (arch === 'stepped_aqueduct_hall') {
    const up = clampElev(base + 1);
    const northEnd = Math.max(y + 2, y + Math.floor(h * 0.34));
    for (let ty = y + 2; ty <= northEnd; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        setElevSafe(tiles, slot, tx, ty, up);
      }
    }
    const southStart = Math.min(y + h - 3, y + Math.floor(h * 0.66));
    for (let ty = southStart; ty <= y + h - 3; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        if (Math.abs(tx - cx) >= 2) {
          setVoidSafe(tiles, slot, tx, ty);
        }
      }
    }
    setStairSafe(tiles, slot, cx - 1, northEnd + 1, 0, -1);
    setStairSafe(tiles, slot, cx + 1, northEnd + 1, 0, -1);
    setCoverPropSafe(tiles, slot, cx - 2, northEnd, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx + 2, northEnd, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx - 1, cy + 1, CoverType.HALF);
    return true;
  }

  if (arch === 'split_gorge') {
    const halfSpan = w >= 12 ? 1 : 0;
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      for (let tx = cx - halfSpan; tx <= cx + halfSpan; tx++) {
        setVoidSafe(tiles, slot, tx, ty);
      }
    }
    for (let tx = cx - halfSpan; tx <= cx + halfSpan; tx++) {
      setBridgeSafe(tiles, slot, tx, cy, base, false);
    }
    const plankY = cy - 2 >= y + 2 ? cy - 2 : cy + 2;
    if (plankY > y + 1 && plankY < y + h - 2 && plankY !== cy) {
      for (let tx = cx - halfSpan; tx <= cx + halfSpan; tx++) {
        setBridgeSafe(tiles, slot, tx, plankY, base, true);
      }
    }
    setCoverPropSafe(tiles, slot, cx - halfSpan - 1, cy - 1, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx + halfSpan + 1, cy + 1, CoverType.HALF);
    return true;
  }

  if (arch === 'ziggurat_terrace') {
    const maxTier = Math.min(w, h) >= 12 ? 3 : 2;
    const margin = Math.min(w, h) >= 12 ? 3 : 2;
    const minX = x + margin;
    const maxX = x + w - 1 - margin;
    const minY = y + margin;
    const maxY = y + h - 1 - margin;

    const r1 = Math.min(3, Math.floor(Math.min(w, h) / 2) - margin);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (Math.max(Math.abs(tx - cx), Math.abs(ty - cy)) <= Math.max(1, r1)) {
          setElevSafe(tiles, slot, tx, ty, base + 1);
        }
      }
    }

    for (let tier = 2; tier <= maxTier; tier++) {
      const targetRad = Math.max(0, maxTier - tier);
      const prevElev = clampElev(base + tier - 1);
      const nextElev = clampElev(base + tier);
      const promote = [];
      for (let ty = minY; ty <= maxY; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
          if (Math.max(Math.abs(tx - cx), Math.abs(ty - cy)) > targetRad) continue;
          if (tiles[ty][tx].elevation !== prevElev || isNearDoor(slot, tx, ty)) continue;
          const allSupported = DIRS.every((d) => {
            const nt = tiles[ty + d.y]?.[tx + d.x];
            return nt && !nt.isVoid && nt.elevation >= prevElev;
          });
          if (allSupported) promote.push([tx, ty]);
        }
      }
      for (const [tx, ty] of promote) {
        tiles[ty][tx].elevation = nextElev;
      }
    }

    for (const d of DIRS) {
      for (let step = 1; step <= 4; step++) {
        const tx = cx + d.x * step;
        const ty = cy + d.y * step;
        if (!inInner(slot, tx, ty)) break;
        const prev = tiles[ty - d.y]?.[tx - d.x];
        const cur = tiles[ty]?.[tx];
        if (cur && prev && cur.elevation === prev.elevation - 1) {
          setStairSafe(tiles, slot, tx, ty, -d.x, -d.y);
        }
      }
    }

    for (const [ox, oy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.HALF);
    }
    return true;
  }

  if (arch === 'sinkhole_amphitheater') {
    const pitElev = clampElev(base - 1);
    const rimElev = clampElev(base + 1);
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        const rad = Math.hypot(tx - cx, ty - cy);
        if (rad <= 2.1) {
          setElevSafe(tiles, slot, tx, ty, pitElev);
        } else if (tx <= x + 2 || tx >= x + w - 3) {
          setElevSafe(tiles, slot, tx, ty, rimElev);
        }
      }
    }
    for (let tx = cx - 2; tx <= cx + 2; tx++) {
      if (tiles[cy]?.[tx]?.elevation === pitElev && tiles[cy]?.[tx - 1]?.elevation === base) {
        setStairSafe(tiles, slot, tx, cy, -1, 0);
        break;
      }
    }
    for (let tx = cx + 2; tx >= cx - 2; tx--) {
      if (tiles[cy]?.[tx]?.elevation === pitElev && tiles[cy]?.[tx + 1]?.elevation === base) {
        setStairSafe(tiles, slot, tx, cy, 1, 0);
        break;
      }
    }
    setCoverPropSafe(tiles, slot, cx, cy, CoverType.HALF);
    setCoverPropSafe(tiles, slot, x + 2, y + 2, CoverType.HALF);
    setCoverPropSafe(tiles, slot, x + w - 3, y + h - 3, CoverType.HALF);
    for (const [minY, maxY] of [[y + 2, cy - 1], [cy + 1, y + h - 3]]) {
      for (let ty = minY; ty <= maxY; ty++) {
        if (setStairSafe(tiles, slot, x + 3, ty, -1, 0)) break;
      }
      for (let ty = minY; ty <= maxY; ty++) {
        if (setStairSafe(tiles, slot, x + w - 4, ty, 1, 0)) break;
      }
    }
    return true;
  }

  if (arch === 'split_mezzanine') {
    const up = clampElev(base + 1);
    const mezBot = Math.max(y + 2, cy - 1);
    for (let ty = y + 2; ty <= mezBot; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        setElevSafe(tiles, slot, tx, ty, up);
      }
    }
    const leftStairX = Math.max(x + 2, cx - 2);
    const rightStairX = Math.min(x + w - 3, cx + 2);
    setStairSafe(tiles, slot, leftStairX, mezBot + 1, 0, -1);
    setStairSafe(tiles, slot, rightStairX, mezBot + 1, 0, -1);
    attachStairsToElevatedEdges(tiles, slot, up, base);
    setCoverPropSafe(tiles, slot, cx, mezBot, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx - 2, cy + 2, CoverType.FULL);
    setCoverPropSafe(tiles, slot, cx + 2, cy + 2, CoverType.FULL);
    return true;
  }

  if (arch === 'twin_balcony_overlook') {
    const up = clampElev(base + 1);
    const westEdge = Math.min(cx - 2, x + 2);
    const eastEdge = Math.max(cx + 2, x + w - 3);
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      for (let tx = x + 2; tx <= westEdge; tx++) setElevSafe(tiles, slot, tx, ty, up);
      for (let tx = eastEdge; tx <= x + w - 3; tx++) setElevSafe(tiles, slot, tx, ty, up);
    }
    setCoverPropSafe(tiles, slot, westEdge, y + 2, CoverType.HALF);
    setCoverPropSafe(tiles, slot, eastEdge, y + h - 3, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx, cy, CoverType.FULL);
    for (const [minY, maxY] of [[y + 2, cy - 1], [cy + 1, y + h - 3]]) {
      for (let ty = minY; ty <= maxY; ty++) {
        if (setStairSafe(tiles, slot, westEdge + 1, ty, -1, 0)) break;
      }
      for (let ty = minY; ty <= maxY; ty++) {
        if (setStairSafe(tiles, slot, eastEdge - 1, ty, 1, 0)) break;
      }
    }
    return true;
  }

  if (arch === 'cantilever_overlook') {
    const t1 = clampElev(base + 1);
    const t2 = clampElev(base + (h >= 11 && w >= 11 ? 2 : 1));
    const midY = Math.max(y + 3, cy);
    for (let ty = y + 3; ty <= midY; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        setElevSafe(tiles, slot, tx, ty, t1);
      }
    }
    if (t2 > t1) {
      for (let ty = y + 3; ty <= Math.min(midY - 1, y + 4); ty++) {
        for (let tx = Math.max(x + 3, cx - 2); tx <= Math.min(x + w - 4, cx + 2); tx++) {
          if (tiles[ty]?.[tx]?.elevation === t1 && !isNearDoor(slot, tx, ty)) {
            const sup = DIRS.every((d) => tiles[ty + d.y]?.[tx + d.x]?.elevation >= t1);
            if (sup) tiles[ty][tx].elevation = t2;
          }
        }
      }
      for (let ty = y + 3; ty <= midY - 1; ty++) {
        for (let tx = x + 2; tx < cx; tx++) {
          if (tiles[ty]?.[tx]?.elevation === t1 && tiles[ty]?.[tx + 1]?.elevation === t2 && setStairSafe(tiles, slot, tx, ty, 1, 0)) break;
        }
        for (let tx = x + w - 3; tx > cx; tx--) {
          if (tiles[ty]?.[tx]?.elevation === t1 && tiles[ty]?.[tx - 1]?.elevation === t2 && setStairSafe(tiles, slot, tx, ty, -1, 0)) break;
        }
      }
    }
    setStairSafe(tiles, slot, Math.max(x + 2, cx - 2), midY + 1, 0, -1);
    setStairSafe(tiles, slot, Math.min(x + w - 3, cx + 2), midY + 1, 0, -1);
    attachStairsToElevatedEdges(tiles, slot, t1, base);
    setCoverPropSafe(tiles, slot, cx, y + 4, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx, cy + 2, CoverType.HALF);
    return true;
  }

  if (arch === 'siphon_crypt') {
    const pitElev = clampElev(base - 1);
    const marginY = h >= 11 ? 3 : 2;
    const marginX = w >= 11 ? 3 : 2;
    for (let ty = y + marginY; ty <= y + h - 1 - marginY; ty++) {
      for (let tx = x + marginX; tx <= x + w - 1 - marginX; tx++) {
        setElevSafe(tiles, slot, tx, ty, pitElev);
      }
    }
    for (let ty = y + marginY; ty <= y + h - 1 - marginY; ty++) {
      for (let tx = x + marginX; tx < cx; tx++) {
        if (tiles[ty]?.[tx]?.elevation === pitElev && tiles[ty]?.[tx - 1]?.elevation === base && setStairSafe(tiles, slot, tx, ty, -1, 0)) {
          tx = cx;
          break;
        }
      }
    }
    for (let ty = y + h - 1 - marginY; ty >= y + marginY; ty--) {
      for (let tx = x + w - 1 - marginX; tx > cx; tx--) {
        if (tiles[ty]?.[tx]?.elevation === pitElev && tiles[ty]?.[tx + 1]?.elevation === base && setStairSafe(tiles, slot, tx, ty, 1, 0)) {
          tx = cx;
          break;
        }
      }
    }
    setCoverPropSafe(tiles, slot, cx, cy, CoverType.HALF, { isConduit: true });
    for (const [ox, oy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.FULL);
    }
    setCoverPropSafe(tiles, slot, cx - 1, cy + 2, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx + 1, cy + 2, CoverType.HALF);
    return true;
  }

  if (arch === 'archive_library') {
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      if (Math.abs(ty - cy) <= 1 || ty === y + 4 || ty === y + h - 5) continue;
      for (let tx = x + 2; tx <= x + w - 3; tx += 3) {
        if (Math.abs(tx - cx) <= 1) continue;
        setCoverPropSafe(tiles, slot, tx, ty, CoverType.FULL);
      }
    }
    setCoverPropSafe(tiles, slot, cx - 2, cy, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx + 2, cy, CoverType.HALF);
    return true;
  }

  if (arch === 'baffle_ambush_hall') {
    const up = clampElev(base + 1);
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      setElevSafe(tiles, slot, x + 2, ty, up);
      setElevSafe(tiles, slot, x + w - 3, ty, up);
    }
    for (const [minY, maxY] of [[y + 2, cy - 1], [cy + 1, y + h - 3]]) {
      for (let ty = minY; ty <= maxY; ty++) {
        if (setStairSafe(tiles, slot, x + 3, ty, -1, 0)) break;
      }
      for (let ty = minY; ty <= maxY; ty++) {
        if (setStairSafe(tiles, slot, x + w - 4, ty, 1, 0)) break;
      }
    }
    setCoverPropSafe(tiles, slot, cx - 1, cy - 2, CoverType.FULL);
    setCoverPropSafe(tiles, slot, cx + 1, cy + 2, CoverType.FULL);
    setCoverPropSafe(tiles, slot, cx + 1, cy - 1, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx - 1, cy + 1, CoverType.HALF);
    return true;
  }

  if (arch === 'cell_block_ward') {
    for (const [ox, oy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.FULL);
    }
    for (const [ox, oy] of [[-3, -2], [3, -2], [-3, 2], [3, 2], [-2, -3], [2, 3]]) {
      setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.HALF);
    }
    return true;
  }

  if (arch === 'sluice_bulkhead') {
    const span = Math.max(1, Math.floor((w - 6) / 2));
    for (let dx = -span + 1; dx <= span - 1; dx++) {
      if (Math.abs(dx) === span - 1) continue;
      if (cy - 2 >= y + 2) setCoverPropSafe(tiles, slot, cx + dx, cy - 2, CoverType.FULL);
    }
    for (let dx = -span; dx <= span; dx++) {
      if (Math.abs(dx) <= 1) continue;
      if (cy + 2 <= y + h - 3) setCoverPropSafe(tiles, slot, cx + dx, cy + 2, CoverType.FULL);
    }
    setCoverPropSafe(tiles, slot, cx - 1, cy, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx + 1, cy, CoverType.HALF);
    for (const [bx, by] of [[x + 2, y + 2], [x + w - 3, y + 2], [x + 2, y + h - 3], [x + w - 3, y + h - 3]]) {
      setCoverPropSafe(tiles, slot, bx, by, CoverType.HALF, { isBrazier: true });
    }
    return true;
  }

  if (arch === 'l_bend_keep') {
    const cutW = Math.min(3, Math.floor(w / 3));
    const cutH = Math.min(3, Math.floor(h / 3));
    const corners = [
      { sx: x + 1, sy: y + 1, diagX: x + w - 3, diagY: y + h - 3 },
      { sx: x + w - 1 - cutW, sy: y + 1, diagX: x + 2, diagY: y + h - 3 },
      { sx: x + 1, sy: y + h - 1 - cutH, diagX: x + w - 3, diagY: y + 2 },
      { sx: x + w - 1 - cutW, sy: y + h - 1 - cutH, diagX: x + 2, diagY: y + 2 }
    ];

    let carvedCorner = null;
    for (const c of corners) {
      let safe = true;
      for (let ty = c.sy; ty < c.sy + cutH && safe; ty++) {
        for (let tx = c.sx; tx < c.sx + cutW && safe; tx++) {
          if (tx === cx || ty === cy || isNearDoor(slot, tx, ty)) safe = false;
        }
      }
      if (safe) {
        carvedCorner = c;
        for (let ty = c.sy; ty < c.sy + cutH; ty++) {
          for (let tx = c.sx; tx < c.sx + cutW; tx++) {
            tiles[ty][tx].cover = CoverType.WALL;
          }
        }
        break;
      }
    }

    if (!carvedCorner) {
      for (const [ox, oy] of [[-2, -2], [-1, -2], [-2, -1]]) {
        setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.FULL);
      }
    }

    const daisX = carvedCorner ? carvedCorner.diagX : Math.min(x + w - 3, cx + 2);
    const daisY = carvedCorner ? carvedCorner.diagY : Math.min(y + h - 3, cy + 2);
    const up = clampElev(base + 1);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        setElevSafe(tiles, slot, daisX + dx, daisY + dy, up);
      }
    }
    attachStairsToElevatedEdges(tiles, slot, up, base);
    setCoverPropSafe(tiles, slot, cx, cy, CoverType.HALF);
    return true;
  }

  if (arch === 'armory_bastion') {
    for (const [ox, oy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.FULL);
    }
    for (const [ox, oy] of [[-1, -2], [1, 2], [-2, 1], [2, -1]]) {
      setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.HALF);
    }
    setCoverPropSafe(tiles, slot, cx - 3 >= x + 2 ? cx - 3 : cx - 1, cy, CoverType.HALF, { isConduit: true });
    setCoverPropSafe(tiles, slot, cx + 3 <= x + w - 3 ? cx + 3 : cx + 1, cy, CoverType.HALF, { isConduit: true });
    return true;
  }

  if (arch === 'turntable_rotunda') {
    const up = clampElev(base + 1);
    const outerR = Math.min(3.5, Math.floor(Math.min(w, h) / 2) - 2);
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        const rad = Math.hypot(tx - cx, ty - cy);
        const onSpoke = tx === cx || ty === cy;
        if (rad <= 1.5) {
          setElevSafe(tiles, slot, tx, ty, up);
        } else if (rad >= 2.2 && rad <= outerR) {
          if (onSpoke) {
            setBridgeSafe(tiles, slot, tx, ty, base, false);
          } else {
            setVoidSafe(tiles, slot, tx, ty);
          }
        }
      }
    }
    for (const [sx, sy, dx, dy] of [
      [cx - 2, cy, 1, 0],
      [cx + 2, cy, -1, 0],
      [cx, cy - 2, 0, 1],
      [cx, cy + 2, 0, -1]
    ]) {
      setStairSafe(tiles, slot, sx, sy, dx, dy);
    }
    setCoverPropSafe(tiles, slot, cx, cy, CoverType.HALF);
    return true;
  }

  if (arch === 'harmonic_bridge_vault') {
    const up = clampElev(base + 1);
    const bridgeTop = Math.min(cy - 1, y + 4);
    const bridgeBot = Math.max(cy + 1, y + h - 5);
    for (let ty = y + 3; ty <= y + h - 4; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        const dx = Math.abs(tx - cx);
        if (dx <= 1 && ty >= bridgeTop && ty <= bridgeBot) {
          setBridgeSafe(tiles, slot, tx, ty, up, false);
        } else if (dx >= 2 && !(tx === cx - 2 && ty === cy) && !(tx === cx + 2 && ty === cy)) {
          setVoidSafe(tiles, slot, tx, ty);
        }
      }
    }
    for (const bx of [cx - 1, cx, cx + 1]) {
      setStairSafe(tiles, slot, bx, bridgeTop - 1, 0, 1);
      setStairSafe(tiles, slot, bx, bridgeBot + 1, 0, -1);
    }
    setCoverPropSafe(tiles, slot, cx - 2, cy, CoverType.HALF, { isConduit: true });
    setCoverPropSafe(tiles, slot, cx + 2, cy, CoverType.HALF, { isConduit: true });
    return true;
  }

  if (arch === 'conduit_nexus') {
    const t1 = clampElev(base + 1);
    const t2 = clampElev(base + 2);
    for (let ty = y + 3; ty <= y + h - 4; ty++) {
      for (let tx = x + 3; tx <= x + w - 4; tx++) {
        const rad = Math.hypot(tx - cx, ty - cy);
        if (rad <= 3.1) setElevSafe(tiles, slot, tx, ty, t1);
      }
    }
    if (
      tiles[cy - 1]?.[cx]?.elevation === t1 &&
      tiles[cy + 1]?.[cx]?.elevation === t1 &&
      tiles[cy]?.[cx - 1]?.elevation === t1 &&
      tiles[cy]?.[cx + 1]?.elevation === t1
    ) {
      setElevSafe(tiles, slot, cx, cy, t2);
      setStairSafe(tiles, slot, cx, cy + 1, 0, -1);
      setStairSafe(tiles, slot, cx, cy - 1, 0, 1);
    }
    attachStairsToElevatedEdges(tiles, slot, t1, base);
    for (const [ox, oy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.HALF, { isConduit: true });
    }
    return true;
  }

  if (arch === 'foundry_slag_deck') {
    const up = clampElev(base + 1);
    const rx = Math.min(2, Math.floor(w / 4));
    const ry = Math.min(2, Math.floor(h / 4));
    for (let ty = cy - ry; ty <= cy + ry; ty++) {
      for (let tx = cx - rx; tx <= cx + rx; tx++) {
        setElevSafe(tiles, slot, tx, ty, up);
      }
    }
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      if (ty === cy) continue;
      if (cx - rx - 1 > x + 1) setVoidSafe(tiles, slot, cx - rx - 1, ty);
      if (cx + rx + 1 < x + w - 2) setVoidSafe(tiles, slot, cx + rx + 1, ty);
    }
    setBridgeSafe(tiles, slot, cx - rx - 1, cy, base, false);
    setBridgeSafe(tiles, slot, cx + rx + 1, cy, base, false);
    setStairSafe(tiles, slot, cx, cy - ry - 1, 0, 1);
    setStairSafe(tiles, slot, cx, cy + ry + 1, 0, -1);

    for (const [ox, oy] of [[-rx, -ry], [rx, -ry], [-rx, ry], [rx, ry]]) {
      setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.FULL);
    }
    setCoverPropSafe(tiles, slot, cx - 1, y + 2, CoverType.HALF, { isBrazier: true });
    setCoverPropSafe(tiles, slot, cx + 1, y + h - 3, CoverType.HALF, { isBrazier: true });
    return true;
  }

  if (arch === 'collapsing_bridge_vault') {
    const span = w >= 12 ? 2 : 1;
    const solidY = cy - 1 >= y + 2 ? cy - 1 : cy;
    const fragileY = cy + 2 <= y + h - 3 ? cy + 2 : cy + 1;
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      for (let tx = cx - span; tx <= cx + span; tx++) {
        setVoidSafe(tiles, slot, tx, ty);
      }
    }
    for (let tx = cx - span; tx <= cx + span; tx++) {
      setBridgeSafe(tiles, slot, tx, solidY, base, false);
      if (fragileY !== solidY) setBridgeSafe(tiles, slot, tx, fragileY, base, true);
    }
    setCoverPropSafe(tiles, slot, cx - span - 1, solidY - 1, CoverType.FULL);
    setCoverPropSafe(tiles, slot, cx + span + 1, solidY - 1, CoverType.FULL);
    setCoverPropSafe(tiles, slot, cx - span - 1, fragileY + 1, CoverType.HALF);
    setCoverPropSafe(tiles, slot, cx + span + 1, fragileY + 1, CoverType.HALF);
    return true;
  }

  if (arch === 'furnace_crucible') {
    for (const [ox, oy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.HALF, { isBrazier: true });
    }
    for (const [ox, oy] of [[-1, -2], [1, 2]]) {
      setCoverPropSafe(tiles, slot, cx + ox, cy + oy, CoverType.FULL);
    }
    setCoverPropSafe(tiles, slot, cx - 3 >= x + 2 ? cx - 3 : cx - 2, cy, CoverType.HALF, { isConduit: true });
    setCoverPropSafe(tiles, slot, cx + 3 <= x + w - 3 ? cx + 3 : cx + 2, cy, CoverType.HALF, { isConduit: true });
    return true;
  }

  if (arch === 'cave_rubble_arena') {
    const pitElev = clampElev(base - 1);
    const up = clampElev(base + 1);
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        const rad = Math.hypot(tx - cx, ty - cy);
        if (rad <= 2.0) {
          setElevSafe(tiles, slot, tx, ty, pitElev);
        } else if (tx >= x + w - 3) {
          setElevSafe(tiles, slot, tx, ty, up);
        }
      }
    }
    for (let tx = cx - 2; tx <= cx + 1; tx++) {
      if (setStairSafe(tiles, slot, tx, cy, -1, 0)) break;
    }
    for (const [minY, maxY] of [[y + 2, cy - 1], [cy + 1, y + h - 3]]) {
      for (let ty = minY; ty <= maxY; ty++) {
        if (setStairSafe(tiles, slot, x + w - 4, ty, 1, 0)) break;
      }
    }

    const rockOffsets = [
      [-3, -2, CoverType.FULL],
      [2, -2, CoverType.FULL],
      [-2, 3, CoverType.HALF],
      [1, 3, CoverType.HALF],
      [0, -3, CoverType.HALF]
    ];
    for (const [ox, oy, cType] of rockOffsets) {
      if (rng() < 0.9) setCoverPropSafe(tiles, slot, cx + ox, cy + oy, cType);
    }
    return true;
  }

  if (arch === 'abyssal_sky_spire') {
    const t0 = clampElev(base);
    const t1 = clampElev(base + 1);
    const t2 = clampElev(base + (h >= 11 && w >= 11 ? 2 : 1));
    const tPit = clampElev(base - 1);

    // 1. Carve inner abyssal void chasm (leaving 1-tile outer catwalk rim at t0)
    for (let ty = y + 2; ty <= y + h - 3; ty++) {
      for (let tx = x + 2; tx <= x + w - 3; tx++) {
        setVoidSafe(tiles, slot, tx, ty);
      }
    }

    // 2. North High Citadel Plateau (t2) + North entry step (t1)
    const citTop = y + 3;
    const citBot = Math.min(cy - 1, y + 4);
    const citL = Math.max(x + 5, cx - 1);
    const citR = Math.min(x + w - 5, cx + 1);
    for (let ty = citTop; ty <= citBot; ty++) {
      for (let tx = citL; tx <= citR; tx++) {
        setElevSafe(tiles, slot, tx, ty, t2);
      }
    }
    // Step down north to y+2 (t1) & stair from y+1 (t0 -> t1 -> t2) if not near door
    for (let tx = citL; tx <= citR; tx++) {
      setElevSafe(tiles, slot, tx, y + 2, t1);
    }
    setStairSafe(tiles, slot, cx - 1, y + 2, 0, 1);
    setStairSafe(tiles, slot, cx + 1, y + 2, 0, 1);
    setStairSafe(tiles, slot, cx - 1, y + 1, 0, 1);

    // 3. Central Mid-Tier Island (t1) linked south from North Citadel
    const midTop = citBot + 1;
    const midBot = Math.min(y + h - 4, midTop + 2);
    for (let ty = midTop; ty <= midBot; ty++) {
      for (let tx = cx - 1; tx <= cx + 1; tx++) {
        setElevSafe(tiles, slot, tx, ty, t1);
      }
    }
    setStairSafe(tiles, slot, cx, midTop, 0, -1); // Central stair up to North Citadel (t1 -> t2)

    // 4. West Rune Gatehouse Wing (t2 upper + t1 terrace)
    for (let ty = y + 2; ty <= y + 4; ty++) {
      for (let tx = x + 1; tx <= x + 2; tx++) {
        setElevSafe(tiles, slot, tx, ty, ty <= y + 3 || tx === x + 2 ? t2 : t1);
      }
    }
    for (let ty = y + 5; ty <= Math.min(y + h - 4, cy + 1); ty++) {
      for (let tx = x + 1; tx <= x + 2; tx++) {
        setElevSafe(tiles, slot, tx, ty, t1);
      }
    }
    setStairSafe(tiles, slot, x + 2, y + 5, 0, -1); // Terrace up to West Gatehouse
    setStairSafe(tiles, slot, x + 1, Math.min(y + h - 4, cy + 1) + 1, 0, -1); // Lower rim up to West Terrace

    // 5. East Bastion Wing (t2 upper + t1 lower terrace)
    for (let ty = y + 3; ty <= y + 4; ty++) {
      for (let tx = x + w - 3; tx <= x + w - 2; tx++) {
        setElevSafe(tiles, slot, tx, ty, t2);
      }
    }
    for (let ty = y + 5; ty <= Math.min(y + h - 4, cy + 1); ty++) {
      for (let tx = x + w - 3; tx <= x + w - 2; tx++) {
        setElevSafe(tiles, slot, tx, ty, t1);
      }
    }
    setStairSafe(tiles, slot, x + w - 3, y + 5, 0, -1); // East terrace up to East Bastion
    setStairSafe(tiles, slot, x + w - 2, Math.min(y + h - 4, cy + 1) + 1, 0, -1); // Lower rim up to East Terrace

    // 6. Twin Glowing Energy Bridges spanning the Abyssal Chasm
    // West high bridge (t2) linking West Wing <-> North Citadel
    for (let tx = x + 3; tx < citL; tx++) {
      setBridgeSafe(tiles, slot, tx, y + 4, t2, false);
    }
    // East mid-tier bridge (t1) linking Central Island <-> East Wing
    for (let tx = cx + 2; tx <= x + w - 4; tx++) {
      setBridgeSafe(tiles, slot, tx, midTop, t1, false);
    }

    // 7. Lower Abyssal Catwalk & Sunken Toxic/Aether Pools (tPit = -1)
    const southDeckY = y + h - 3;
    for (let tx = x + 2; tx <= x + w - 3; tx++) {
      setElevSafe(tiles, slot, tx, southDeckY, tPit);
    }
    setStairSafe(tiles, slot, cx, midBot + 1, 0, -1); // Lower south rim -> Central Island (t0 -> t1)
    setStairSafe(tiles, slot, x + 2, y + h - 2, 0, -1); // SW rim -> sunken pool (tPit -> t0? wait: tPit -> t0 needs stair ON tPit)
    setStairSafe(tiles, slot, x + 2, southDeckY, 0, 1); // Sunken pool -> SW rim (tPit -> t0)
    setStairSafe(tiles, slot, x + w - 3, southDeckY, 0, 1); // Sunken pool -> SE rim (tPit -> t0)

    // 8. Ruins, Pillars, Scaffolding & Torches (Braziers)
    setCoverPropSafe(tiles, slot, citL, citTop, CoverType.FULL);
    setCoverPropSafe(tiles, slot, citR, citTop, CoverType.FULL);
    setCoverPropSafe(tiles, slot, cx, citTop + 1, CoverType.HALF);
    setCoverPropSafe(tiles, slot, x + 1, y + 2, CoverType.FULL);
    setCoverPropSafe(tiles, slot, x + w - 2, y + 3, CoverType.FULL);
    setCoverPropSafe(tiles, slot, cx - 1, midBot, CoverType.HALF);
    setCoverPropSafe(tiles, slot, citL, citBot, CoverType.HALF, { isBrazier: true });
    setCoverPropSafe(tiles, slot, x + 2, y + 2, CoverType.HALF, { isBrazier: true });
    setCoverPropSafe(tiles, slot, cx, southDeckY, CoverType.HALF, { isConduit: true });
    return true;
  }

  return false;
}

function isWalkableCell(t) {
  return t && !t.isVoid && t.cover === CoverType.NONE;
}

function canStepRoom(a, b) {
  if (!isWalkableCell(a) || !isWalkableCell(b)) return false;
  if (a.isStair || b.isStair) return Math.abs(a.elevation - b.elevation) <= 1;
  return a.elevation === b.elevation;
}

/**
 * Validates and repairs internal traversability for a single room strictly inside `slot.rect`.
 * Ensures all doors, walkable ledges, stairs, and bridges form a single connected component
 * under exact `GridManager.canStep` movement rules.
 */
export function ensureRoomInternalTraversal(tiles, slot) {
  const { x: rx, y: ry, w: rw, h: rh } = slot.rect;
  const base = clampElev(slot.elevation ?? 0);
  const doorKeys = new Set();

  // 1. Keep every doorway and its immediate inward apron clear at room base elevation
  for (const d of slot.doors || []) {
    if (!inRect(slot, d.x, d.y)) continue;
    doorKeys.add(`${d.x},${d.y}`);
    const dt = tiles[d.y][d.x];
    dt.isVoid = false;
    dt.cover = CoverType.NONE;
    dt.elevation = base;
    dt.isStair = false;
    dt.stairDir = null;

    const ix = d.x === rx ? rx + 1 : d.x === rx + rw - 1 ? rx + rw - 2 : d.x;
    const iy = d.y === ry ? ry + 1 : d.y === ry + rh - 1 ? ry + rh - 2 : d.y;
    const it = tiles[iy]?.[ix];
    if (it) {
      it.isVoid = false;
      it.cover = CoverType.NONE;
      it.elevation = base;
      it.isStair = false;
      it.stairDir = null;
    }
  }

  // 2. Validate stair directions (must point to an adjacent +1 walkable tile inside room)
  const validateStairs = () => {
    for (let ty = ry; ty < ry + rh; ty++) {
      for (let tx = rx; tx < rx + rw; tx++) {
        const t = tiles[ty][tx];
        if (!t.isStair) continue;
        if (!isWalkableCell(t)) {
          t.isStair = false;
          t.stairDir = null;
          continue;
        }
        const curOk =
          t.stairDir &&
          inRect(slot, tx + t.stairDir.x, ty + t.stairDir.y) &&
          isWalkableCell(tiles[ty + t.stairDir.y]?.[tx + t.stairDir.x]) &&
          tiles[ty + t.stairDir.y][tx + t.stairDir.x].elevation === t.elevation + 1;
        if (curOk) continue;

        let fixedDir = null;
        for (const d of DIRS) {
          const nx = tx + d.x;
          const ny = ty + d.y;
          if (!inRect(slot, nx, ny)) continue;
          const nt = tiles[ny][nx];
          if (isWalkableCell(nt) && nt.elevation === t.elevation + 1) {
            fixedDir = { x: d.x, y: d.y };
            break;
          }
        }
        if (fixedDir) {
          t.stairDir = fixedDir;
        } else {
          t.isStair = false;
          t.stairDir = null;
        }
      }
    }
  };
  validateStairs();

  // 3. Pick starting anchor inside room (first door, otherwise first base-elev walkable tile)
  let anchor = null;
  for (const d of slot.doors || []) {
    if (inRect(slot, d.x, d.y) && isWalkableCell(tiles[d.y][d.x])) {
      anchor = { x: d.x, y: d.y };
      break;
    }
  }
  if (!anchor) {
    for (let ty = ry; ty < ry + rh && !anchor; ty++) {
      for (let tx = rx; tx < rx + rw; tx++) {
        if (isWalkableCell(tiles[ty][tx]) && tiles[ty][tx].elevation === base) {
          anchor = { x: tx, y: ty };
          break;
        }
      }
    }
  }
  if (!anchor) return 0;

  const key = (tx, ty) => `${tx},${ty}`;
  const flood = (start) => {
    const seen = new Set([key(start.x, start.y)]);
    const q = [start];
    for (let i = 0; i < q.length; i++) {
      const c = q[i];
      for (const d of DIRS) {
        const nx = c.x + d.x;
        const ny = c.y + d.y;
        const k = key(nx, ny);
        if (seen.has(k) || !inRect(slot, nx, ny)) continue;
        if (!canStepRoom(tiles[c.y][c.x], tiles[ny][nx])) continue;
        seen.add(k);
        q.push({ x: nx, y: ny });
      }
    }
    return seen;
  };

  let repairs = 0;
  for (let guard = 0; guard < 36; guard++) {
    validateStairs();
    const seen = flood(anchor);
    const unreached = [];
    for (let ty = ry; ty < ry + rh; ty++) {
      for (let tx = rx; tx < rx + rw; tx++) {
        if (isWalkableCell(tiles[ty][tx]) && !seen.has(key(tx, ty))) {
          unreached.push({ x: tx, y: ty });
        }
      }
    }
    if (unreached.length === 0) return repairs;
    repairs++;

    // Prefer linking an adjacent |Δelev| === 1 pair by turning the lower tile into a stair
    let linkedByStair = false;
    for (const u of unreached) {
      const ut = tiles[u.y][u.x];
      for (const d of DIRS) {
        const vx = u.x + d.x;
        const vy = u.y + d.y;
        if (!seen.has(key(vx, vy))) continue;
        const vt = tiles[vy][vx];
        if (Math.abs(ut.elevation - vt.elevation) !== 1) continue;
        const low = ut.elevation < vt.elevation ? { x: u.x, y: u.y, t: ut } : { x: vx, y: vy, t: vt };
        const high = ut.elevation < vt.elevation ? { x: vx, y: vy, t: vt } : { x: u.x, y: u.y, t: ut };
        if (doorKeys.has(key(low.x, low.y)) || low.t.isBridge) continue;
        low.t.isStair = true;
        low.t.stairDir = { x: high.x - low.x, y: high.y - low.y };
        linkedByStair = true;
        break;
      }
      if (linkedByStair) break;
    }
    if (linkedByStair) continue;

    // Otherwise run shortest-path search from reached -> unreached inside slot.rect (avoiding WALL tiles)
    const parent = new Map();
    const q = [];
    for (const k of seen) {
      parent.set(k, null);
      const [sx, sy] = k.split(',').map(Number);
      q.push({ x: sx, y: sy });
    }
    let target = null;
    for (let i = 0; i < q.length && !target; i++) {
      const c = q[i];
      for (const d of DIRS) {
        const nx = c.x + d.x;
        const ny = c.y + d.y;
        if (!inRect(slot, nx, ny)) continue;
        const nk = key(nx, ny);
        if (parent.has(nk)) continue;
        const nt = tiles[ny][nx];
        if (nt.cover === CoverType.WALL) continue;
        parent.set(nk, c);
        if (isWalkableCell(nt)) {
          target = { x: nx, y: ny };
          break;
        }
        q.push({ x: nx, y: ny });
      }
    }
    if (!target) {
      for (const u of unreached) {
        tiles[u.y][u.x].cover = CoverType.FULL;
      }
      return repairs;
    }

    const path = [];
    for (let cur = target; cur; cur = parent.get(key(cur.x, cur.y))) path.push(cur);
    path.reverse();

    const startT = tiles[path[0].y][path[0].x];
    const endT = tiles[target.y][target.x];
    const steps = path.length - 1;
    const elevDiff = Math.abs(endT.elevation - startT.elevation);

    // Measure stranded component size & check if it holds a door
    const compSeen = new Set([key(target.x, target.y)]);
    const cq = [target];
    let hasDoor = doorKeys.has(key(target.x, target.y));
    for (let i = 0; i < cq.length; i++) {
      const c = cq[i];
      for (const d of DIRS) {
        const nx = c.x + d.x;
        const ny = c.y + d.y;
        const nk = key(nx, ny);
        if (compSeen.has(nk) || !inRect(slot, nx, ny)) continue;
        if (!canStepRoom(tiles[c.y][c.x], tiles[ny][nx])) continue;
        compSeen.add(nk);
        if (doorKeys.has(nk)) hasDoor = true;
        cq.push({ x: nx, y: ny });
      }
    }

    if (steps === 1 && elevDiff >= 2 && !hasDoor) {
      // Sheer 2-tier lip touching reached tile: step it down toward neighbor elevation or solidify tiny pocket
      if (compSeen.size === 1) {
        endT.cover = CoverType.FULL;
        endT.isStair = false;
        endT.stairDir = null;
      } else {
        endT.elevation = startT.elevation + Math.sign(endT.elevation - startT.elevation);
        if (!doorKeys.has(key(path[0].x, path[0].y)) && !startT.isBridge) {
          const low = endT.elevation > startT.elevation ? { p: path[0], t: startT } : { p: target, t: endT };
          const high = endT.elevation > startT.elevation ? target : path[0];
          low.t.isStair = true;
          low.t.stairDir = { x: high.x - low.p.x, y: high.y - low.p.y };
        }
      }
      continue;
    }

    if (elevDiff <= steps) {
      for (let i = 1; i < steps; i++) {
        const p = path[i];
        const t = tiles[p.y][p.x];
        if (t.isVoid) {
          t.isVoid = false;
          t.isBridge = true;
          t.bridgeIntact = true;
        }
        t.cover = CoverType.NONE;
        t.elevation = Math.round(startT.elevation + ((endT.elevation - startT.elevation) * i) / steps);
      }
      for (let i = 0; i < steps; i++) {
        const aPos = path[i];
        const bPos = path[i + 1];
        const a = tiles[aPos.y][aPos.x];
        const b = tiles[bPos.y][bPos.x];
        if (a.elevation !== b.elevation) {
          const low = a.elevation < b.elevation ? { p: aPos, t: a } : { p: bPos, t: b };
          const high = a.elevation < b.elevation ? bPos : aPos;
          low.t.isStair = true;
          low.t.stairDir = { x: high.x - low.p.x, y: high.y - low.p.y };
        }
      }
    } else {
      for (const k of compSeen) {
        const [ux, uy] = k.split(',').map(Number);
        const t = tiles[uy][ux];
        if (t.elevation < 0) t.isVoid = true;
        else t.cover = CoverType.FULL;
        t.isStair = false;
        t.stairDir = null;
      }
    }
  }
  return repairs;
}
