import { CoverType } from './gridManager.js';
import { MACRO_SLOT_SIZE, pickRoomDimensions, computeEdgePortals } from './roomSpecs.js';
import {
  ADAPTED_ROOM_ARCHETYPES,
  ADAPTED_THEME_WEIGHTS,
  stampAdaptedArchetype,
  ensureRoomInternalTraversal
} from './adaptedRoomElements.js';
import { getDungeonFloorType } from '../data/floorTypes.js';
import { pickLandmarkStructure } from '../dungeon/structures/structureRegistry.js';
import { FIXED_SHELL_SIZE } from '../dungeon/fixedStructureRoom.js';

const SLOT_SIZE = MACRO_SLOT_SIZE;
const MACRO_SIZE = 3; // 3x3 slots = 72x72 tiles
const GRID_SIZE = SLOT_SIZE * MACRO_SIZE;
const DIRS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 }
];

const ADAPTED_LOW_IDS = ADAPTED_ROOM_ARCHETYPES.map((a) => a.id);
const ADAPTED_HIGH_IDS = ADAPTED_ROOM_ARCHETYPES.filter((a) => a.flatSafe).map((a) => a.id);

const COMBAT_ARCHETYPES_LOW = [
  'pillared_hall',
  'overwatch_gallery',
  'sunken_courtyard',
  'chasm_causeway',
  'conduit_vault',
  'barricade_crossroad',
  'sunken_orrery',
  'cliffside_bridge',
  'open_atrium',
  'partial_walkway',
  'multi_tier_cliff',
  'mechanism_bridge',
  'sanctum_gatehouse',
  'twin_bridge_towers',
  'citadel_bastion',
  'aether_lab_bastion',
  ...ADAPTED_LOW_IDS
];

const COMBAT_ARCHETYPES_HIGH = [
  'pillared_hall',
  'chasm_causeway',
  'conduit_vault',
  'barricade_crossroad',
  'sunken_orrery',
  'sanctum_gatehouse',
  ...ADAPTED_HIGH_IDS
];

const THEME_WEIGHTS = {
  mixed: null,
  bsp_arena: [
    'pillared_hall', 'barricade_crossroad', 'overwatch_gallery', 'open_atrium', 'sanctum_gatehouse', 'citadel_bastion', 'aether_lab_bastion',
    ...ADAPTED_THEME_WEIGHTS.bsp_arena
  ],
  cliffside_bridge: [
    'cliffside_bridge', 'chasm_causeway', 'multi_tier_cliff', 'partial_walkway', 'twin_bridge_towers', 'citadel_bastion', 'aether_lab_bastion',
    ...ADAPTED_THEME_WEIGHTS.cliffside_bridge
  ],
  sunken_orrery: [
    'sunken_orrery', 'conduit_vault', 'chasm_causeway', 'open_atrium', 'twin_bridge_towers',
    ...ADAPTED_THEME_WEIGHTS.sunken_orrery
  ],
  relic_sanctum: [
    'pillared_hall', 'conduit_vault', 'open_atrium', 'mechanism_bridge', 'sanctum_gatehouse', 'citadel_bastion', 'aether_lab_bastion',
    ...ADAPTED_THEME_WEIGHTS.relic_sanctum
  ]
};

const BONUS_TYPES = ['aether_reliquary', 'chrono_spire', 'forge_cache'];

export const DUNGEON_SIZE_SPECS = {
  '3x3': { macroSize: 3, gridSize: 72, rooms: 7 },
  '4x4': { macroSize: 4, gridSize: 96, rooms: 10 },
  '5x5': { macroSize: 5, gridSize: 120, rooms: 14 },
  '200x200': { macroSize: 8, gridSize: 200, rooms: 24 },
  '300x300': { macroSize: 12, gridSize: 300, rooms: 36 },
  '500x500': { macroSize: 20, gridSize: 500, rooms: 54 }
};

export function generateDungeonFloor(rng = Math.random, targetRooms = 7, theme = 'mixed', config = {}) {
  const sizeSpec = DUNGEON_SIZE_SPECS[config.dungeonSize] || DUNGEON_SIZE_SPECS['3x3'];
  const macroSize = sizeSpec.macroSize;
  const gridSize = sizeSpec.gridSize ?? SLOT_SIZE * macroSize;
  const margin = Math.max(0, Math.floor((gridSize - SLOT_SIZE * macroSize) / 2));
  const effectiveRooms = Math.max(sizeSpec.rooms, targetRooms);
  const flatMode = config.verticality === 'flat';
  const landmarkSelection = config.landmarkStructure ?? 'none';
  const shouldEmbedLandmark =
    landmarkSelection !== 'none' && (landmarkSelection !== 'auto' || macroSize >= 4);
  const pickedStructure = shouldEmbedLandmark ? pickLandmarkStructure(landmarkSelection, rng) : null;
  const graph = shouldEmbedLandmark
    ? buildLandmarkValidatedGraph(rng, effectiveRooms, macroSize, flatMode, pickedStructure)
    : buildValidatedGraph(rng, effectiveRooms, macroSize, flatMode);

  const tiles = Array.from({ length: gridSize }, () =>
    Array.from({ length: gridSize }, () => ({
      cover: CoverType.WALL,
      elevation: 0,
      isStair: false,
      stairDir: null,
      isBridge: false,
      isFragileBridge: false,
      bridgeIntact: true,
      isVoid: false,
      isConduit: false,
      isBrazier: false,
      roomId: -1,
      role: null,
      portalId: null
    }))
  );

  const { slots, edges } = graph;

  // Carve room interiors using fixed size tiers or 2x2 Mega-Landmark shells (36x36 inside 48x48 block)
  for (const slot of slots) {
    let ox, oy, w, h;
    if (slot.spanX === 2 && slot.spanY === 2) {
      w = FIXED_SHELL_SIZE;
      h = FIXED_SHELL_SIZE;
      ox = margin + slot.gx * SLOT_SIZE + Math.floor((SLOT_SIZE * 2 - w) / 2);
      oy = margin + slot.gy * SLOT_SIZE + Math.floor((SLOT_SIZE * 2 - h) / 2);
      slot.sizeTier = 'LANDMARK';
      slot.paddedAxis = null;
      slot.padStyle = null;
      slot.elevation = 0;
    } else {
      const dim = pickRoomDimensions(slot.role, config.roomSize || 'mixed', rng);
      w = dim.w;
      h = dim.h;
      slot.sizeTier = dim.tier;
      slot.paddedAxis = dim.paddedAxis;
      slot.padStyle = dim.padStyle;
      ox = margin + slot.gx * SLOT_SIZE + Math.floor((SLOT_SIZE - w) / 2);
      oy = margin + slot.gy * SLOT_SIZE + Math.floor((SLOT_SIZE - h) / 2);
    }

    slot.rect = { x: ox, y: oy, w, h };
    slot.center = { x: ox + Math.floor(w / 2), y: oy + Math.floor(h / 2) };

    for (let y = oy; y < oy + h; y++) {
      for (let x = ox; x < ox + w; x++) {
        tiles[y][x].cover = CoverType.NONE;
        tiles[y][x].elevation = slot.elevation;
        tiles[y][x].roomId = slot.id;
        tiles[y][x].role = slot.role;
      }
    }
  }

  // Carve 1-3 selective parallel portal corridors + Grand Staircases on elevation 0 <-> 1 transitions
  const sealCells = [];
  for (const edge of edges) {
    const rA = slots[edge.a];
    const rB = slots[edge.b];
    const isExitDoor =
      (rA.role === 'ANTECHAMBER' && rB.role === 'EXIT') ||
      (rB.role === 'ANTECHAMBER' && rA.role === 'EXIT');
    const doorCells = carveMultiPortalCorridors(tiles, rA, rB, edge, rng);
    if (isExitDoor) {
      sealCells.push(...doorCells);
    }
  }

  // Apply rectangular side-padding identity (gallery / balcony / flank cover) away from doorway aprons
  for (const slot of slots) {
    if (slot.role === 'LANDMARK') continue;
    if (slot.paddedAxis && slot.padStyle) {
      stampPaddedStrip(tiles, slot, flatMode);
    }
  }

  // Stamp room archetypes, cover, terminals, and patrol loops
  const pods = [];
  const floorType = getDungeonFloorType(theme);
  for (const slot of slots) {
    slot.terminal = null;
    slot.prop = null;
    slot.mechanism = null;
    slot.biome =
      floorType?.biome ??
      (theme === 'cliffside_bridge' ? 'cliffside' : theme === 'sunken_orrery' ? 'orrery' : theme === 'relic_sanctum' ? 'sanctum' : 'ruins');

    if (slot.role === 'LANDMARK') {
      slot.biome = pickedStructure?.biome || slot.biome;
      slot.archetype = `landmark_${pickedStructure?.id || 'ziggurat'}`;
      slot.structureId = pickedStructure?.id || 'ziggurat';
      slot.isLandmark = true;
      if (slot.hasKeyTerminal) {
        slot.terminal = {
          x: slot.rect.x + 17,
          y: slot.rect.y + 3,
          kind: 'KEY',
          bonusType: 'key',
          unlocked: false,
          claimed: false
        };
      }
      continue;
    }

    if (slot.role === 'START') {
      slot.archetype = 'start_sanctuary';
      continue;
    }
    if (slot.role === 'EXIT') {
      slot.archetype = 'extraction_pad';
      slot.biome = 'sanctum';
      continue;
    }

    if (slot.role === 'ANTECHAMBER') {
      slot.archetype = 'fortified_sanctum';
      slot.biome = 'sanctum';
      slot.prop = 'relic_altar';
      stampFortifiedSanctum(tiles, slot);
    } else if (slot.role === 'BONUS') {
      const bType = BONUS_TYPES[Math.floor(rng() * BONUS_TYPES.length)];
      slot.archetype = bType;
      slot.biome = 'sanctum';
      stampBonusRoom(tiles, slot, bType);
    } else if (slot.role === 'KEY_A' || slot.role === 'KEY_B') {
      if (theme === 'mixed' && slot.role === 'KEY_B' && rng() < 0.5) {
        slot.archetype = 'sunken_orrery';
        slot.biome = 'orrery';
        slot.prop = 'orrery';
        stampSunkenOrrery(tiles, slot);
        slot.terminal = { x: slot.center.x, y: slot.center.y - 2, kind: 'KEY', bonusType: 'key', unlocked: false, claimed: false };
      } else {
        const arch = !flatMode && slot.elevation === 0 && rng() < 0.55 ? 'wardens_dais' : 'twin_pillar_vault';
        slot.archetype = arch;
        if (arch === 'wardens_dais') stampWardensDais(tiles, slot);
        else stampTwinPillarVault(tiles, slot);
      }
    } else {
      const basePool = slot.elevation === 0 && !flatMode ? COMBAT_ARCHETYPES_LOW : COMBAT_ARCHETYPES_HIGH;
      let pool;
      if (floorType) {
        pool = basePool.filter((archetype) => floorType.archetypes.includes(archetype));
      } else {
        const themed = THEME_WEIGHTS[theme]?.filter((a) => basePool.includes(a));
        pool = themed && themed.length > 0 && rng() < 0.75 ? themed : basePool;
      }
      if (pool.length === 0) {
        throw new Error(`Floor type "${theme}" has no compatible combat rooms for elevation ${slot.elevation}.`);
      }
      const arch = pool[Math.floor(rng() * pool.length)];
      slot.archetype = arch;
      const archMeta = ROOM_ARCHETYPE_BY_ID.get(arch);
      if (archMeta && archMeta.biome !== 'ruins') {
        slot.biome = archMeta.biome;
      }
      if (arch === 'sunken_orrery') {
        slot.biome = 'orrery';
        slot.prop = 'orrery';
      } else if (arch === 'sanctum_gatehouse') {
        slot.biome = 'sanctum';
        slot.prop = 'gatehouse';
      }
      if (config.coverDensity !== 'sparse') {
        stampCombatArchetype(tiles, slot, arch, rng);
      }
      if (config.coverDensity === 'dense') {
        setCoverSafe(tiles, slot, slot.center.x - 3, slot.center.y - 2, CoverType.HALF);
        setCoverSafe(tiles, slot, slot.center.x + 3, slot.center.y + 2, CoverType.HALF);
      }
    }

    ensureRoomInternalTraversal(tiles, slot);
  }

  if (config.cliffside) {
    applyCliffsideTransform(tiles, slots, rng);
  }

  const maxPods =
    config.dungeonSize === '500x500' ? 40 : config.dungeonSize === '300x300' ? 32 : config.dungeonSize === '200x200' ? 24 : Infinity;
  const podCandidates = slots.filter((s) => s.role !== 'START' && s.role !== 'EXIT');
  let selectedPodSlots = podCandidates;
  if (podCandidates.length > maxPods) {
    const priorityRoles = new Set(['LANDMARK', 'ANTECHAMBER', 'KEY_A', 'KEY_B', 'BONUS']);
    const high = podCandidates.filter((s) => priorityRoles.has(s.role));
    const regular = podCandidates.filter((s) => !priorityRoles.has(s.role));
    const budget = Math.max(0, maxPods - high.length);
    const chosenRegular = [];
    if (budget > 0 && regular.length > 0) {
      const step = regular.length / budget;
      for (let i = 0; i < budget && Math.floor(i * step) < regular.length; i++) {
        chosenRegular.push(regular[Math.floor(i * step)]);
      }
    }
    selectedPodSlots = [...high, ...chosenRegular];
  }

  for (const slot of selectedPodSlots) {
    const waypoints =
      slot.role === 'LANDMARK'
        ? [{ x: slot.rect.x + 4, y: slot.rect.y + 4 }, { x: slot.rect.x + slot.rect.w - 5, y: slot.rect.y + 4 }]
        : buildSafePatrolWaypoints(tiles, slot, rng);
    pods.push({
      roomId: slot.id,
      role: slot.role,
      archetype: slot.archetype,
      waypoints
    });
  }

  const entry = slots.find((s) => s.role === 'START');
  const exit = slots.find((s) => s.role === 'EXIT');

  let minX = gridSize, minY = gridSize, maxX = 0, maxY = 0;
  for (const s of slots) {
    minX = Math.min(minX, s.rect.x);
    minY = Math.min(minY, s.rect.y);
    maxX = Math.max(maxX, s.rect.x + s.rect.w - 1);
    maxY = Math.max(maxY, s.rect.y + s.rect.h - 1);
  }

  return {
    width: gridSize,
    height: gridSize,
    cliffside: Boolean(config.cliffside),
    landmarkStructureId: pickedStructure?.id || null,
    activeBounds: { minX, maxX, minY, maxY },
    tiles,
    rooms: slots,
    edges,
    pods,
    sealCells,
    playerSpawn: entry.center,
    exitCell: exit.center
  };
}

function applyCliffsideTransform(tiles, slots, rng = Math.random) {
  const h = tiles.length;
  const w = tiles[0]?.length || 0;

  // 1. Convert uncarved outer space (roomId === -1) to open abyssal void
  //    and convert inter-room corridors (roomId === -2) to stone bridges.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cell = tiles[y][x];
      if (cell.roomId === -1) {
        cell.cover = CoverType.NONE;
        cell.isVoid = true;
        cell.elevation = 0;
      } else if (cell.roomId === -2 && !cell.isVoid) {
        cell.isBridge = true;
        cell.isFragileBridge = false;
        cell.bridgeIntact = true;
      }
    }
  }

  // 2. Stamp partial fortified cliff perimeters (corner pillars, braziers & half-cover parapets)
  //    while leaving open cliff drop-off gaps and keeping all doors/stairs/spawns clear.
  for (const slot of slots) {
    if (slot.role === 'LANDMARK') continue;
    const { x, y, w: rw, h: rh } = slot.rect;
    for (let ty = y; ty < y + rh; ty++) {
      for (let tx = x; tx < x + rw; tx++) {
        const isEdge = tx === x || tx === x + rw - 1 || ty === y || ty === y + rh - 1;
        if (!isEdge) continue;
        const cell = tiles[ty]?.[tx];
        if (!cell || cell.isVoid || cell.isStair || cell.isBridge || cell.cover !== CoverType.NONE) continue;
        if (isNearDoor(slot, tx, ty)) continue;
        if (slot.role === 'START' && Math.abs(tx - slot.center.x) <= 1 && Math.abs(ty - slot.center.y) <= 1) continue;
        if (slot.terminal && Math.abs(slot.terminal.x - tx) <= 1 && Math.abs(slot.terminal.y - ty) <= 1) continue;
        if (slot.mechanism && Math.abs(slot.mechanism.x - tx) <= 1 && Math.abs(slot.mechanism.y - ty) <= 1) continue;

        const isStairLanding = DIRS.some((d) => {
          const nx = tx + d.dx;
          const ny = ty + d.dy;
          const nc = tiles[ny]?.[nx];
          return Boolean(nc?.isStair && nc.stairDir && nx + nc.stairDir.x === tx && ny + nc.stairDir.y === ty);
        });
        if (isStairLanding) continue;

        // Ensure an adjacent interior tile at the same elevation is walkable so we never trap a neighbor
        const hasWalkableNeighbor = DIRS.some((d) => {
          const nx = tx + d.dx;
          const ny = ty + d.dy;
          if (nx <= x || nx >= x + rw - 1 || ny <= y || ny >= y + rh - 1) return false;
          const n = tiles[ny]?.[nx];
          return n && !n.isVoid && n.cover === CoverType.NONE && n.elevation === cell.elevation;
        });
        if (!hasWalkableNeighbor) continue;

        const isCorner = (tx === x || tx === x + rw - 1) && (ty === y || ty === y + rh - 1);
        if (isCorner) {
          if (rng() < 0.35) {
            cell.cover = CoverType.HALF;
            cell.isBrazier = true;
          } else {
            cell.cover = CoverType.FULL;
          }
        } else if ((tx + ty) % 2 === 0 && rng() < 0.5) {
          cell.cover = CoverType.HALF;
        }
      }
    }
  }
}

function buildValidatedGraph(rng, targetRooms, macroSize = 3, flatMode = false, allowFallback = true) {
  const maxSlots = macroSize * macroSize;
  const count = Math.max(6, Math.min(maxSlots - 2, targetRooms));
  const maxAttempts = macroSize >= 8 ? 140 : 80;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const slots = [];
    const slotMap = new Map();
    const edges = [];

    const edgeCoords = [
      { gx: 0, gy: macroSize - 1 },
      { gx: 1, gy: macroSize - 1 },
      { gx: macroSize - 1, gy: macroSize - 1 },
      { gx: 0, gy: 1 },
      { gx: macroSize - 1, gy: 1 },
      { gx: 1, gy: 0 }
    ];
    const startPos = edgeCoords[Math.floor(rng() * edgeCoords.length)];

    const addSlot = (gx, gy) => {
      const id = slots.length;
      const slot = {
        id, gx, gy, role: 'COMBAT', archetype: 'pillared_hall',
        elevation: 0, rect: null, center: null, doors: [], terminal: null
      };
      slots.push(slot);
      slotMap.set(`${gx},${gy}`, slot);
      return slot;
    };

    let current = addSlot(startPos.gx, startPos.gy);

    while (slots.length < count) {
      const candidates = DIRS
        .map((d) => ({ gx: current.gx + d.dx, gy: current.gy + d.dy }))
        .filter((p) => p.gx >= 0 && p.gx < macroSize && p.gy >= 0 && p.gy < macroSize && !slotMap.has(`${p.gx},${p.gy}`));

      if (candidates.length === 0) {
        current = slots[Math.floor(rng() * slots.length)];
        continue;
      }
      const nextPos = candidates[Math.floor(rng() * candidates.length)];
      const nextSlot = addSlot(nextPos.gx, nextPos.gy);
      edges.push({ a: current.id, b: nextSlot.id, hasStair: false });
      current = nextSlot;
    }

    // Add 1 loop edge before Pass 1 only on compact grids; large grids add multi-wing loops after Pass 3
    if (macroSize < 8) {
      let loopAdded = false;
      for (const a of slots) {
        if (a.id === 0) continue;
        for (const d of DIRS) {
          const b = slotMap.get(`${a.gx + d.dx},${a.gy + d.dy}`);
          if (!b || b.id === 0 || b.id <= a.id) continue;
          const exists = edges.some((e) => (e.a === a.id && e.b === b.id) || (e.a === b.id && e.b === a.id));
          if (!exists) {
            edges.push({ a: a.id, b: b.id, hasStair: false });
            loopAdded = true;
            break;
          }
        }
        if (loopAdded) break;
      }
    }

    // Build adjacency list
    const adj = Array.from({ length: slots.length }, () => []);
    for (const e of edges) {
      adj[e.a].push(e.b);
      adj[e.b].push(e.a);
    }

    // Pass 1 Leaf Check: >= 2 degree-1 leaves (excluding START id=0)
    const leaves = slots.filter((s) => s.id !== 0 && adj[s.id].length === 1);
    if (leaves.length < 2) continue;

    // Pass 2: BFS from START
    const dist = Array(slots.length).fill(Infinity);
    dist[0] = 0;
    const q = [0];
    while (q.length > 0) {
      const u = q.shift();
      for (const v of adj[u]) {
        if (dist[v] === Infinity) {
          dist[v] = dist[u] + 1;
          q.push(v);
        }
      }
    }

    leaves.sort((a, b) => dist[b.id] - dist[a.id]);
    const exitSlot = leaves[0];
    const antechamberSlot = slots[adj[exitSlot.id][0]];
    const bonusSlot = leaves.find((l) => l.id !== exitSlot.id && l.id !== antechamberSlot.id);
    if (!bonusSlot || antechamberSlot.id === 0) continue;

    slots[0].role = 'START';
    exitSlot.role = 'EXIT';
    antechamberSlot.role = 'ANTECHAMBER';
    bonusSlot.role = 'BONUS';

    const middle = slots
      .filter((s) => s.id !== 0 && s.id !== exitSlot.id && s.id !== antechamberSlot.id && s.id !== bonusSlot.id)
      .sort((a, b) => dist[b.id] - dist[a.id]);

    if (middle.length < 2) continue;
    middle[0].role = 'KEY_A';
    middle[1].role = 'KEY_B';

    // Pass 3: Anti-Softlock Reachability Check (EXIT & ANTECHAMBER treated as impassable)
    const blocked = new Set([exitSlot.id, antechamberSlot.id]);
    const reachable = new Set([0]);
    const rq = [0];
    while (rq.length > 0) {
      const u = rq.shift();
      for (const v of adj[u]) {
        if (!blocked.has(v) && !reachable.has(v)) {
          reachable.add(v);
          rq.push(v);
        }
      }
    }

    if (!reachable.has(middle[0].id) || !reachable.has(middle[1].id) || !reachable.has(bonusSlot.id)) {
      continue;
    }

    // Large floor multi-wing loops between non-START/EXIT/ANTECHAMBER rooms (preserves anti-softlock)
    if (macroSize >= 8) {
      const protectedRoles = new Set(['START', 'EXIT', 'ANTECHAMBER']);
      const maxExtraLoops = Math.min(6, Math.floor(macroSize / 2));
      let addedLoops = 0;
      for (const a of slots) {
        if (addedLoops >= maxExtraLoops) break;
        if (protectedRoles.has(a.role)) continue;
        for (const d of DIRS) {
          const b = slotMap.get(`${a.gx + d.dx},${a.gy + d.dy}`);
          if (!b || b.id <= a.id || protectedRoles.has(b.role)) continue;
          const exists = edges.some((e) => (e.a === a.id && e.b === b.id) || (e.a === b.id && e.b === a.id));
          if (!exists) {
            edges.push({ a: a.id, b: b.id, hasStair: false });
            addedLoops++;
            break;
          }
        }
      }
    }

    // Pass 4: Stepped Elevation Assignment (0 | 1)
    if (!flatMode) {
      exitSlot.elevation = 1;
      antechamberSlot.elevation = 1;
      for (const e of edges) {
        e.hasStair = slots[e.a].elevation !== slots[e.b].elevation;
      }
    }

    return { slots, edges };
  }

  // Deterministic fallback (preserves macroSize on large maps)
  if (allowFallback && macroSize > 3) {
    return buildValidatedGraph(() => 0.37, count, macroSize, flatMode, false);
  }
  return buildValidatedGraph(() => 0.5, 6, 3, flatMode, false);
}

function buildLandmarkValidatedGraph(rng, targetRooms, macroSize, flatMode, pickedStructure, allowFallback = true) {
  // Dedicated 3x3 Mega-Landmark ring builder: 1x 2x2 Landmark + 5 perimeter 1x1 rooms (zero softlocks)
  if (macroSize === 3) {
    const cornerPresets = [
      {
        lm: { gx: 0, gy: 0 },
        ring: [
          { gx: 0, gy: 2 },
          { gx: 1, gy: 2 },
          { gx: 2, gy: 2 },
          { gx: 2, gy: 1 },
          { gx: 2, gy: 0 }
        ]
      },
      {
        lm: { gx: 1, gy: 0 },
        ring: [
          { gx: 2, gy: 2 },
          { gx: 1, gy: 2 },
          { gx: 0, gy: 2 },
          { gx: 0, gy: 1 },
          { gx: 0, gy: 0 }
        ]
      },
      {
        lm: { gx: 0, gy: 1 },
        ring: [
          { gx: 0, gy: 0 },
          { gx: 1, gy: 0 },
          { gx: 2, gy: 0 },
          { gx: 2, gy: 1 },
          { gx: 2, gy: 2 }
        ]
      },
      {
        lm: { gx: 1, gy: 1 },
        ring: [
          { gx: 2, gy: 0 },
          { gx: 1, gy: 0 },
          { gx: 0, gy: 0 },
          { gx: 0, gy: 1 },
          { gx: 0, gy: 2 }
        ]
      }
    ];
    const preset = cornerPresets[Math.floor(rng() * cornerPresets.length)];
    const ring = rng() < 0.5 ? [...preset.ring].reverse() : preset.ring;
    const p0 = ring[0];
    const p1 = ring[1];
    const p2 = ring[2];
    const p3 = ring[3];
    const p4 = ring[4];

    const slots = [
      {
        id: 0, gx: p0.gx, gy: p0.gy, spanX: 1, spanY: 1,
        role: 'START', archetype: 'start_sanctuary', elevation: 0, rect: null, center: null, doors: [], terminal: null
      },
      {
        id: 1, gx: preset.lm.gx, gy: preset.lm.gy, spanX: 2, spanY: 2,
        role: 'LANDMARK', isLandmark: true, structureId: pickedStructure?.id || 'ziggurat', hasKeyTerminal: true,
        elevation: 0, rect: null, center: null, doors: [], terminal: null
      },
      {
        id: 2, gx: p1.gx, gy: p1.gy, spanX: 1, spanY: 1,
        role: 'KEY_A', archetype: 'twin_pillar_vault', elevation: 0, rect: null, center: null, doors: [], terminal: null
      },
      {
        id: 3, gx: p2.gx, gy: p2.gy, spanX: 1, spanY: 1,
        role: 'BONUS', archetype: 'aether_reliquary', elevation: 0, rect: null, center: null, doors: [], terminal: null
      },
      {
        id: 4, gx: p3.gx, gy: p3.gy, spanX: 1, spanY: 1,
        role: 'ANTECHAMBER', archetype: 'fortified_sanctum', elevation: flatMode ? 0 : 1, rect: null, center: null, doors: [], terminal: null
      },
      {
        id: 5, gx: p4.gx, gy: p4.gy, spanX: 1, spanY: 1,
        role: 'EXIT', archetype: 'extraction_pad', elevation: flatMode ? 0 : 1, rect: null, center: null, doors: [], terminal: null
      }
    ];

    const edges = [
      { a: 0, b: 1, hasStair: false },
      { a: 1, b: 2, hasStair: false },
      { a: 2, b: 3, hasStair: false },
      { a: 1, b: 4, hasStair: !flatMode },
      { a: 4, b: 5, hasStair: false }
    ];
    return { slots, edges };
  }

  // 4x4, 5x5 & Large 8x8..20x20 floors: embed 2x2 Landmark + grow remaining 1x1 rooms safely around it
  const maxFreeSlots = macroSize * macroSize - 4;
  const targetFree = Math.max(6, Math.min(maxFreeSlots, targetRooms - 2));
  const maxAttempts = macroSize >= 8 ? 160 : 90;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const minL = macroSize >= 8 ? Math.floor(macroSize * 0.25) : 0;
    const maxL = macroSize >= 8 ? Math.max(minL, Math.floor(macroSize * 0.75) - 2) : Math.max(0, macroSize - 2);
    const lx = macroSize >= 8
      ? minL + Math.floor(rng() * (maxL - minL + 1))
      : (rng() < 0.5 ? 1 : Math.max(0, Math.min(macroSize - 2, Math.floor(rng() * (macroSize - 1)))));
    const ly = macroSize >= 8
      ? minL + Math.floor(rng() * (maxL - minL + 1))
      : (rng() < 0.5 ? 1 : Math.max(0, Math.min(macroSize - 2, Math.floor(rng() * (macroSize - 1)))));

    const slots = [];
    const slotMap = new Map();
    const edges = [];

    const addSlot = (gx, gy, spanX = 1, spanY = 1, role = 'COMBAT') => {
      const id = slots.length;
      const slot = {
        id,
        gx,
        gy,
        spanX,
        spanY,
        role,
        archetype: 'pillared_hall',
        elevation: 0,
        rect: null,
        center: null,
        doors: [],
        terminal: null
      };
      slots.push(slot);
      for (let ox = 0; ox < spanX; ox++) {
        for (let oy = 0; oy < spanY; oy++) {
          slotMap.set(`${gx + ox},${gy + oy}`, slot);
        }
      }
      return slot;
    };

    // Pick a free cell adjacent to the 2x2 Landmark to spawn START, or fallback to perimeter
    const freeCells = [];
    for (let gy = 0; gy < macroSize; gy++) {
      for (let gx = 0; gx < macroSize; gx++) {
        if (gx >= lx && gx <= lx + 1 && gy >= ly && gy <= ly + 1) continue;
        freeCells.push({ gx, gy });
      }
    }
    const adjToLandmark = freeCells.filter((p) => {
      const touchX = p.gx >= lx && p.gx <= lx + 1 && (p.gy === ly - 1 || p.gy === ly + 2);
      const touchY = p.gy >= ly && p.gy <= ly + 1 && (p.gx === lx - 1 || p.gx === lx + 2);
      return touchX || touchY;
    });
    if (adjToLandmark.length === 0) continue;

    const startPt = adjToLandmark[Math.floor(rng() * adjToLandmark.length)];
    const startSlot = addSlot(startPt.gx, startPt.gy, 1, 1, 'START');
    const landmarkSlot = addSlot(lx, ly, 2, 2, 'LANDMARK');
    landmarkSlot.isLandmark = true;
    landmarkSlot.structureId = pickedStructure?.id || 'ziggurat';
    edges.push({ a: startSlot.id, b: landmarkSlot.id, hasStair: false });

    const singleRooms = [startSlot];
    let current = startSlot;
    let safety = 0;
    const maxWalkSteps = Math.max(400, targetFree * 12);
    while (singleRooms.length < targetFree && safety++ < maxWalkSteps) {
      const candidates = DIRS
        .map((d) => ({ gx: current.gx + d.dx, gy: current.gy + d.dy }))
        .filter((p) => p.gx >= 0 && p.gx < macroSize && p.gy >= 0 && p.gy < macroSize && !slotMap.has(`${p.gx},${p.gy}`));
      if (candidates.length === 0) {
        current = singleRooms[Math.floor(rng() * singleRooms.length)];
        continue;
      }
      const nextPt = candidates[Math.floor(rng() * candidates.length)];
      const nextSlot = addSlot(nextPt.gx, nextPt.gy, 1, 1, 'COMBAT');
      edges.push({ a: current.id, b: nextSlot.id, hasStair: false });
      singleRooms.push(nextSlot);
      current = nextSlot;
    }

    // Add 1 extra bridge connection from Landmark to an adjacent outer single room for loop flow
    for (const s of singleRooms) {
      if (s.id === startSlot.id) continue;
      const touchX = s.gx >= lx && s.gx <= lx + 1 && (s.gy === ly - 1 || s.gy === ly + 2);
      const touchY = s.gy >= ly && s.gy <= ly + 1 && (s.gx === lx - 1 || s.gx === lx + 2);
      if (touchX || touchY) {
        const exists = edges.some((e) => (e.a === landmarkSlot.id && e.b === s.id) || (e.a === s.id && e.b === landmarkSlot.id));
        if (!exists) {
          edges.push({ a: landmarkSlot.id, b: s.id, hasStair: false });
          break;
        }
      }
    }

    const adj = Array.from({ length: slots.length }, () => []);
    for (const e of edges) {
      adj[e.a].push(e.b);
      adj[e.b].push(e.a);
    }

    const leaves = slots.filter((s) => s.id !== startSlot.id && s.role !== 'LANDMARK' && adj[s.id].length === 1);
    if (leaves.length < 2) continue;

    const dist = Array(slots.length).fill(Infinity);
    dist[startSlot.id] = 0;
    const q = [startSlot.id];
    while (q.length > 0) {
      const u = q.shift();
      for (const v of adj[u]) {
        if (dist[v] === Infinity) {
          dist[v] = dist[u] + 1;
          q.push(v);
        }
      }
    }

    leaves.sort((a, b) => dist[b.id] - dist[a.id]);
    const exitSlot = leaves[0];
    const antechamberId = adj[exitSlot.id][0];
    const antechamberSlot = slots[antechamberId];
    if (!antechamberSlot || antechamberSlot.id === startSlot.id || antechamberSlot.role === 'LANDMARK') continue;
    const bonusSlot = leaves.find((l) => l.id !== exitSlot.id && l.id !== antechamberSlot.id);
    if (!bonusSlot) continue;

    exitSlot.role = 'EXIT';
    antechamberSlot.role = 'ANTECHAMBER';
    bonusSlot.role = 'BONUS';

    const middle = slots
      .filter((s) =>
        s.id !== startSlot.id &&
        s.role !== 'LANDMARK' &&
        s.id !== exitSlot.id &&
        s.id !== antechamberSlot.id &&
        s.id !== bonusSlot.id
      )
      .sort((a, b) => dist[b.id] - dist[a.id]);
    if (middle.length < 2) continue;
    middle[0].role = 'KEY_A';
    middle[1].role = 'KEY_B';

    const blocked = new Set([exitSlot.id, antechamberSlot.id]);
    const reachable = new Set([startSlot.id]);
    const rq = [startSlot.id];
    while (rq.length > 0) {
      const u = rq.shift();
      for (const v of adj[u]) {
        if (!blocked.has(v) && !reachable.has(v)) {
          reachable.add(v);
          rq.push(v);
        }
      }
    }

    if (!reachable.has(middle[0].id) || !reachable.has(middle[1].id) || !reachable.has(bonusSlot.id) || !reachable.has(landmarkSlot.id)) {
      continue;
    }

    // Large floor multi-wing loops between non-START/EXIT/ANTECHAMBER single rooms
    if (macroSize >= 8) {
      const protectedRoles = new Set(['START', 'EXIT', 'ANTECHAMBER', 'LANDMARK']);
      const maxExtraLoops = Math.min(6, Math.floor(macroSize / 2));
      let addedLoops = 0;
      for (const a of singleRooms) {
        if (addedLoops >= maxExtraLoops) break;
        if (protectedRoles.has(a.role)) continue;
        for (const d of DIRS) {
          const b = slotMap.get(`${a.gx + d.dx},${a.gy + d.dy}`);
          if (!b || b.id <= a.id || b.spanX > 1 || b.spanY > 1 || protectedRoles.has(b.role)) continue;
          const exists = edges.some((e) => (e.a === a.id && e.b === b.id) || (e.a === b.id && e.b === a.id));
          if (!exists) {
            edges.push({ a: a.id, b: b.id, hasStair: false });
            addedLoops++;
            break;
          }
        }
      }
    }

    if (!flatMode) {
      exitSlot.elevation = 1;
      antechamberSlot.elevation = 1;
      for (const e of edges) {
        e.hasStair = slots[e.a].elevation !== slots[e.b].elevation;
      }
    }
    return { slots, edges };
  }

  // Reliable deterministic fallback preserving macroSize on large maps
  if (allowFallback && macroSize > 3) {
    return buildLandmarkValidatedGraph(() => 0.37, targetRooms, macroSize, flatMode, pickedStructure, false);
  }
  return buildLandmarkValidatedGraph(rng, 7, 3, flatMode, pickedStructure, false);
}

function stampPaddedStrip(tiles, slot, flatMode = false) {
  const { x, y, w, h } = slot.rect;
  const allowBalcony = !flatMode && slot.elevation === 0;
  if (slot.paddedAxis === 'x') {
    const stripX = x + 1;
    const stripX2 = x + w - 2;
    for (let ty = y + 2; ty <= y + h - 3; ty += 2) {
      if (slot.padStyle === 'gallery' || (slot.padStyle === 'balcony' && !allowBalcony)) {
        setCoverSafe(tiles, slot, stripX + 1, ty, CoverType.HALF);
        setCoverSafe(tiles, slot, stripX2 - 1, ty, CoverType.HALF);
      } else if (slot.padStyle === 'balcony' && allowBalcony) {
        if (!isNearDoor(slot, stripX, ty)) tiles[ty][stripX].elevation = 1;
        if (!isNearDoor(slot, stripX, ty + 1)) tiles[ty + 1][stripX].elevation = 1;
      } else {
        setCoverSafe(tiles, slot, stripX + 1, ty, CoverType.FULL);
      }
    }
    if (slot.padStyle === 'balcony' && allowBalcony) {
      const sy = y + Math.floor(h / 2);
      if (!isNearDoor(slot, stripX + 1, sy)) {
        tiles[sy][stripX + 1].isStair = true;
        tiles[sy][stripX + 1].stairDir = { x: -1, y: 0 };
        tiles[sy][stripX + 1].elevation = 0;
      }
    }
  } else if (slot.paddedAxis === 'y') {
    const stripY = y + 1;
    for (let tx = x + 2; tx <= x + w - 3; tx += 2) {
      if (slot.padStyle === 'gallery' || (slot.padStyle === 'balcony' && !allowBalcony)) {
        setCoverSafe(tiles, slot, tx, stripY + 1, CoverType.HALF);
      } else if (slot.padStyle === 'balcony' && allowBalcony) {
        if (!isNearDoor(slot, tx, stripY)) tiles[stripY][tx].elevation = 1;
        if (!isNearDoor(slot, tx + 1, stripY)) tiles[stripY][tx + 1].elevation = 1;
      } else {
        setCoverSafe(tiles, slot, tx, stripY + 1, CoverType.FULL);
      }
    }
    if (slot.padStyle === 'balcony' && allowBalcony) {
      const sx = x + Math.floor(w / 2);
      if (!isNearDoor(slot, sx, stripY + 1)) {
        tiles[stripY + 1][sx].isStair = true;
        tiles[stripY + 1][sx].stairDir = { x: 0, y: -1 };
        tiles[stripY + 1][sx].elevation = 0;
      }
    }
  }
}

function carveMultiPortalCorridors(tiles, rA, rB, edge, rng = Math.random) {
  const doorCells = [];
  const portals = computeEdgePortals(rA, rB, edge, rng);
  const aSpanX = rA.spanX || 1;
  const bSpanX = rB.spanX || 1;
  const horiz = rA.gx + aSpanX === rB.gx || rB.gx + bSpanX === rA.gx;
  edge.portals = [];

  for (const lane of portals) {
    const portalId = `e${edge.a}_${edge.b}_p${lane.laneIndex}`;
    const hw = lane.halfWidth;
    const frameAnchors = [];

    if (horiz) {
      const y = lane.pos;
      const aIsLeft = rA.gx + aSpanX <= rB.gx;
      const doorX_A = aIsLeft ? rA.rect.x + rA.rect.w - 1 : rA.rect.x;
      const doorX_B = aIsLeft ? rB.rect.x : rB.rect.x + rB.rect.w - 1;
      const startX = Math.min(doorX_A, doorX_B);
      const endX = Math.max(doorX_A, doorX_B);
      const midX = Math.floor((startX + endX) / 2);

      rA.doors.push({ x: doorX_A, y, portalId });
      rB.doors.push({ x: doorX_B, y, portalId });
      frameAnchors.push(
        { x: doorX_A, y: y - hw - 1 },
        { x: doorX_A, y: y + hw + 1 },
        { x: doorX_B, y: y - hw - 1 },
        { x: doorX_B, y: y + hw + 1 }
      );
      edge.portals.push({
        portalId,
        a: { x: doorX_A, y },
        b: { x: doorX_B, y },
        frameAnchors
      });

      const stairDir =
        rB.elevation > rA.elevation
          ? { x: doorX_B > doorX_A ? 1 : -1, y: 0 }
          : { x: doorX_A > doorX_B ? 1 : -1, y: 0 };

      for (let x = startX; x <= endX; x++) {
        const inA = x >= rA.rect.x && x < rA.rect.x + rA.rect.w;
        const inB = x >= rB.rect.x && x < rB.rect.x + rB.rect.w;
        const isStairBand = edge.hasStair && (x === midX || x === midX + 1);

        for (let dy = -hw; dy <= hw; dy++) {
          const cell = tiles[y + dy]?.[x];
          if (!cell) continue;
          cell.cover = CoverType.NONE;
          cell.portalId = portalId;
          if (!inA && !inB) {
            cell.roomId = -2;
            if (isStairBand) {
              cell.isStair = true;
              cell.stairDir = stairDir;
              cell.elevation = 0;
            } else if (edge.hasStair) {
              const closerToA = Math.abs(x - doorX_A) < Math.abs(x - doorX_B);
              cell.elevation = closerToA ? rA.elevation : rB.elevation;
            } else {
              cell.elevation = rA.elevation;
            }
          }
        }
        if (x === midX) {
          for (let dy = -hw; dy <= hw; dy++) doorCells.push({ x, y: y + dy });
        }
      }
    } else {
      const x = lane.pos;
      const aSpanY = rA.spanY || 1;
      const aIsTop = rA.gy + aSpanY <= rB.gy;
      const doorY_A = aIsTop ? rA.rect.y + rA.rect.h - 1 : rA.rect.y;
      const doorY_B = aIsTop ? rB.rect.y : rB.rect.y + rB.rect.h - 1;
      const startY = Math.min(doorY_A, doorY_B);
      const endY = Math.max(doorY_A, doorY_B);
      const midY = Math.floor((startY + endY) / 2);

      rA.doors.push({ x, y: doorY_A, portalId });
      rB.doors.push({ x, y: doorY_B, portalId });
      frameAnchors.push(
        { x: x - hw - 1, y: doorY_A },
        { x: x + hw + 1, y: doorY_A },
        { x: x - hw - 1, y: doorY_B },
        { x: x + hw + 1, y: doorY_B }
      );
      edge.portals.push({
        portalId,
        a: { x, y: doorY_A },
        b: { x, y: doorY_B },
        frameAnchors
      });

      const stairDir =
        rB.elevation > rA.elevation
          ? { x: 0, y: doorY_B > doorY_A ? 1 : -1 }
          : { x: 0, y: doorY_A > doorY_B ? 1 : -1 };

      for (let y = startY; y <= endY; y++) {
        const inA = y >= rA.rect.y && y < rA.rect.y + rA.rect.h;
        const inB = y >= rB.rect.y && y < rB.rect.y + rB.rect.h;
        const isStairBand = edge.hasStair && (y === midY || y === midY + 1);

        for (let dx = -hw; dx <= hw; dx++) {
          const cell = tiles[y]?.[x + dx];
          if (!cell) continue;
          cell.cover = CoverType.NONE;
          cell.portalId = portalId;
          if (!inA && !inB) {
            cell.roomId = -2;
            if (isStairBand) {
              cell.isStair = true;
              cell.stairDir = stairDir;
              cell.elevation = 0;
            } else if (edge.hasStair) {
              const closerToA = Math.abs(y - doorY_A) < Math.abs(y - doorY_B);
              cell.elevation = closerToA ? rA.elevation : rB.elevation;
            } else {
              cell.elevation = rA.elevation;
            }
          }
        }
        if (y === midY) {
          for (let dx = -hw; dx <= hw; dx++) doorCells.push({ x: x + dx, y });
        }
      }
    }
  }

  return doorCells;
}

export function validateFloorConnectivity(tiles, entrySlot, slots) {
  const h = tiles.length;
  const w = tiles[0]?.length || 0;
  const visited = new Set();
  const queue = [{ x: entrySlot.center.x, y: entrySlot.center.y }];
  visited.add(`${entrySlot.center.x},${entrySlot.center.y}`);

  while (queue.length > 0) {
    const cur = queue.shift();
    const curCell = tiles[cur.y]?.[cur.x];
    if (!curCell) continue;
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      const k = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || visited.has(k)) continue;
      const next = tiles[ny][nx];
      if (next.isVoid || next.cover !== CoverType.NONE) continue;
      if (curCell.isStair || next.isStair) {
        if (Math.abs(curCell.elevation - next.elevation) > 1) continue;
      } else if (curCell.elevation !== next.elevation) {
        continue;
      }
      visited.add(k);
      queue.push({ x: nx, y: ny });
    }
  }

  let reachableRooms = 0;
  for (const s of slots) {
    const hasTile = s.doors.some((d) => visited.has(`${d.x},${d.y}`)) || visited.has(`${s.center.x},${s.center.y}`);
    if (hasTile) reachableRooms++;
  }
  return reachableRooms === slots.length;
}

function isNearDoor(slot, tx, ty) {
  return slot.doors.some((d) => Math.abs(d.x - tx) <= 2 && Math.abs(d.y - ty) <= 2);
}

function setCoverSafe(tiles, slot, tx, ty, coverType, isConduit = false) {
  if (tx <= slot.rect.x || tx >= slot.rect.x + slot.rect.w - 1) return false;
  if (ty <= slot.rect.y || ty >= slot.rect.y + slot.rect.h - 1) return false;
  if (isNearDoor(slot, tx, ty)) return false;
  const cell = tiles[ty][tx];
  if (cell.isVoid || cell.isStair || cell.isBridge || cell.cover !== CoverType.NONE) return false;
  cell.cover = coverType;
  cell.isConduit = isConduit;
  return true;
}

function stampCombatArchetype(tiles, slot, arch, rng) {
  if (stampAdaptedArchetype(tiles, slot, arch, rng)) return;

  const { x, y, w, h } = slot.rect;
  const cx = slot.center.x;
  const cy = slot.center.y;

  if (arch === 'pillared_hall') {
    const offsets = [[-2, -2], [2, -2], [-2, 2], [2, 2]];
    for (const [ox, oy] of offsets) setCoverSafe(tiles, slot, cx + ox, cy + oy, CoverType.FULL);
    setCoverSafe(tiles, slot, cx, cy - 2, CoverType.HALF);
    setCoverSafe(tiles, slot, cx, cy + 2, CoverType.HALF);
  } else if (arch === 'overwatch_gallery') {
    const pad = 4;
    const corners = [
      { px: x, py: y, stairX: x + pad, stairY: y + 1, dir: { x: -1, y: 0 } },
      { px: x + w - pad, py: y, stairX: x + w - pad - 1, stairY: y + 1, dir: { x: 1, y: 0 } },
      { px: x, py: y + h - pad, stairX: x + pad, stairY: y + h - 2, dir: { x: -1, y: 0 } },
      { px: x + w - pad, py: y + h - pad, stairX: x + w - pad - 1, stairY: y + h - 2, dir: { x: 1, y: 0 } }
    ].filter((c) => !slot.doors.some((d) => d.x >= c.px - 2 && d.x <= c.px + pad + 1 && d.y >= c.py - 2 && d.y <= c.py + pad + 1));

    if (corners.length > 0) {
      const ch = corners[Math.floor(rng() * corners.length)];
      for (let ty = ch.py; ty < ch.py + pad; ty++) {
        for (let tx = ch.px; tx < ch.px + pad; tx++) {
          tiles[ty][tx].elevation = 1;
        }
      }
      tiles[ch.stairY][ch.stairX].isStair = true;
      tiles[ch.stairY][ch.stairX].stairDir = ch.dir;
      const pX = ch.px === x ? ch.px + pad - 1 : ch.px;
      const pY = ch.py === y ? ch.py + pad - 1 : ch.py;
      tiles[pY][pX].cover = CoverType.HALF;
    }
    setCoverSafe(tiles, slot, cx, cy, CoverType.HALF);
  } else if (arch === 'sunken_courtyard') {
    // Two opposite elevation:1 walkways on left/right inner edges if clear of doors
    for (let ty = y + 2; ty < y + h - 2; ty++) {
      if (!isNearDoor(slot, x + 1, ty)) tiles[ty][x + 1].elevation = 1;
      if (!isNearDoor(slot, x + w - 2, ty)) tiles[ty][x + w - 2].elevation = 1;
    }
    if (!isNearDoor(slot, x + 2, cy)) {
      tiles[cy][x + 2].isStair = true;
      tiles[cy][x + 2].stairDir = { x: -1, y: 0 };
    }
    if (!isNearDoor(slot, x + w - 3, cy)) {
      tiles[cy][x + w - 3].isStair = true;
      tiles[cy][x + w - 3].stairDir = { x: 1, y: 0 };
    }
    setCoverSafe(tiles, slot, cx, cy - 1, CoverType.HALF);
    setCoverSafe(tiles, slot, cx, cy + 1, CoverType.HALF);
  } else if (arch === 'chasm_causeway') {
    for (let ty = y + 2; ty < y + h - 2; ty++) {
      if (!isNearDoor(slot, x + 1, ty)) tiles[ty][x + 1].isVoid = true;
      if (!isNearDoor(slot, x + w - 2, ty)) tiles[ty][x + w - 2].isVoid = true;
    }
    setCoverSafe(tiles, slot, cx - 1, cy, CoverType.HALF);
    setCoverSafe(tiles, slot, cx + 1, cy, CoverType.HALF);
  } else if (arch === 'sunken_orrery') {
    stampSunkenOrrery(tiles, slot);
  } else if (arch === 'cliffside_bridge') {
    for (let ty = y + 2; ty < y + h - 2; ty++) {
      if (!isNearDoor(slot, x + 1, ty)) tiles[ty][x + 1].elevation = 1;
      if (!isNearDoor(slot, x + w - 2, ty) && Math.abs(ty - cy) > 1) tiles[ty][x + w - 2].isVoid = true;
    }
    if (!isNearDoor(slot, x + 2, cy)) {
      tiles[cy][x + 2].isStair = true;
      tiles[cy][x + 2].stairDir = { x: -1, y: 0 };
    }
    setCoverSafe(tiles, slot, cx, cy - 1, CoverType.HALF);
    setCoverSafe(tiles, slot, cx, cy + 1, CoverType.HALF);
  } else if (arch === 'conduit_vault') {
    setCoverSafe(tiles, slot, cx - 2, cy, CoverType.HALF, true);
    setCoverSafe(tiles, slot, cx + 2, cy, CoverType.HALF, true);
    setCoverSafe(tiles, slot, cx, cy + 2, CoverType.HALF, true);
    setCoverSafe(tiles, slot, cx, cy - 2, CoverType.FULL);
  } else if (arch === 'open_atrium') {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        tiles[cy + dy][cx + dx].elevation = 1;
      }
    }
    tiles[cy][cx - 2].isStair = true;
    tiles[cy][cx - 2].stairDir = { x: 1, y: 0 };
    tiles[cy][cx + 2].isStair = true;
    tiles[cy][cx + 2].stairDir = { x: -1, y: 0 };
    tiles[cy - 2][cx].isStair = true;
    tiles[cy - 2][cx].stairDir = { x: 0, y: 1 };
    setCoverSafe(tiles, slot, cx - 1, cy - 1, CoverType.HALF);
    setCoverSafe(tiles, slot, cx + 1, cy + 1, CoverType.HALF);
  } else if (arch === 'partial_walkway') {
    for (let tx = x + 2; tx < x + w - 2; tx++) {
      if (!isNearDoor(slot, tx, y + 1)) tiles[y + 1][tx].elevation = 1;
    }
    for (let ty = y + 2; ty < y + h - 2; ty++) {
      if (!isNearDoor(slot, x + 1, ty)) tiles[ty][x + 1].elevation = 1;
    }
    if (!isNearDoor(slot, cx, y + 2)) {
      tiles[y + 2][cx].isStair = true;
      tiles[y + 2][cx].stairDir = { x: 0, y: -1 };
    }
    setCoverSafe(tiles, slot, cx, cy + 1, CoverType.HALF);
    setCoverSafe(tiles, slot, cx + 2, cy, CoverType.FULL);
  } else if (arch === 'multi_tier_cliff') {
    for (let ty = y + 2; ty < y + h - 2; ty++) {
      for (let tx = x + 1; tx <= cx - 1; tx++) {
        if (!isNearDoor(slot, tx, ty)) tiles[ty][tx].elevation = 1;
      }
      if (!isNearDoor(slot, cx + 1, ty) && Math.abs(ty - cy) > 1) {
        tiles[ty][cx + 1].isVoid = true;
      }
    }
    if (!isNearDoor(slot, cx, cy)) {
      tiles[cy][cx].isStair = true;
      tiles[cy][cx].stairDir = { x: -1, y: 0 };
    }
    setCoverSafe(tiles, slot, cx + 2, cy, CoverType.HALF);
  } else if (arch === 'mechanism_bridge') {
    const bridgeCells = [];
    for (let ty = y + 2; ty < y + h - 2; ty++) {
      if (!isNearDoor(slot, cx, ty) && ty !== y + 2 && ty !== y + h - 3) {
        tiles[ty][cx].isVoid = true;
        if (Math.abs(ty - cy) <= 1) {
          bridgeCells.push({ x: cx, y: ty });
        }
      }
    }
    const plateX = Math.max(x + 2, cx - 2);
    const plateY = cy;
    slot.mechanism = {
      plateX,
      plateY,
      bridgeCells,
      activated: false
    };
    setCoverSafe(tiles, slot, cx + 2, cy - 1, CoverType.HALF);
    setCoverSafe(tiles, slot, cx + 2, cy + 1, CoverType.HALF);
  } else if (arch === 'sanctum_gatehouse') {
    const braziers = [
      [x + 2, y + 2],
      [x + w - 3, y + 2],
      [x + 2, y + h - 3],
      [x + w - 3, y + h - 3]
    ];
    for (const [bx, by] of braziers) {
      if (setCoverSafe(tiles, slot, bx, by, CoverType.HALF)) {
        tiles[by][bx].isBrazier = true;
      }
    }
    setCoverSafe(tiles, slot, cx - 2, y + 2, CoverType.FULL);
    setCoverSafe(tiles, slot, cx + 2, y + 2, CoverType.FULL);
  } else if (arch === 'twin_bridge_towers') {
    // West tower (3x3), Central dais (2x2), East tower (3x3) + connecting bridges
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!isNearDoor(slot, x + 2 + dx, cy + dy)) tiles[cy + dy][x + 2 + dx].elevation = 1;
        if (!isNearDoor(slot, x + w - 3 + dx, cy + dy)) tiles[cy + dy][x + w - 3 + dx].elevation = 1;
      }
    }
    for (let dy = -1; dy <= 0; dy++) {
      for (let dx = -1; dx <= 0; dx++) {
        tiles[cy + dy][cx + dx].elevation = 1;
      }
    }
    // Stairs down to ground on west & east towers
    if (!isNearDoor(slot, x + 2, cy + 2)) {
      tiles[cy + 2][x + 2].isStair = true;
      tiles[cy + 2][x + 2].stairDir = { x: 0, y: -1 };
    }
    if (!isNearDoor(slot, x + w - 3, cy + 2)) {
      tiles[cy + 2][x + w - 3].isStair = true;
      tiles[cy + 2][x + w - 3].stairDir = { x: 0, y: -1 };
    }
    // Standard bridge (west tower -> central dais) & Fragile bridge (central dais -> east tower)
    for (let bx = x + 4; bx < cx - 1; bx++) {
      tiles[cy][bx].elevation = 1;
      tiles[cy][bx].isBridge = true;
      tiles[cy][bx].isFragileBridge = false;
      tiles[cy][bx].bridgeIntact = true;
    }
    for (let bx = cx + 1; bx < x + w - 4; bx++) {
      tiles[cy][bx].elevation = 1;
      tiles[cy][bx].isBridge = true;
      tiles[cy][bx].isFragileBridge = true;
      tiles[cy][bx].bridgeIntact = true;
    }
    setCoverSafe(tiles, slot, cx, cy + 2, CoverType.HALF);
  } else if (arch === 'citadel_bastion') {
    // Multi-tier keep (-1..3): North rampart (elev 2), West/East watchtowers (elev 3),
    // connecting bridges (elev 2), stepped 0->1->2 grand stair, and sunken Aether pit (elev -1)
    const rampartMaxY = Math.max(y + 3, cy - 1);
    for (let ty = y + 1; ty <= rampartMaxY; ty++) {
      for (let tx = x + 1; tx <= x + w - 2; tx++) {
        if (!isNearDoor(slot, tx, ty)) {
          tiles[ty][tx].elevation = 2;
        }
      }
    }
    // Parapet cover along back rampart
    for (let tx = x + 3; tx <= x + w - 4; tx += 2) {
      setCoverSafe(tiles, slot, tx, y + 1, CoverType.HALF);
    }

    // West Watchtower (elev 3) + 2->3 stair
    for (let ty = y + 1; ty <= y + 2; ty++) {
      for (let tx = x + 1; tx <= x + 2; tx++) {
        if (!isNearDoor(slot, tx, ty)) tiles[ty][tx].elevation = 3;
      }
    }
    if (!isNearDoor(slot, x + 3, y + 2)) {
      tiles[y + 2][x + 3].elevation = 2;
      tiles[y + 2][x + 3].isStair = true;
      tiles[y + 2][x + 3].stairDir = { x: -1, y: 0 };
    }

    // North-East Watchtower (elev 3) + 2->3 stair
    for (let ty = y + 1; ty <= y + 2; ty++) {
      for (let tx = x + w - 3; tx <= x + w - 2; tx++) {
        if (!isNearDoor(slot, tx, ty)) tiles[ty][tx].elevation = 3;
      }
    }
    if (!isNearDoor(slot, x + w - 4, y + 2)) {
      tiles[y + 2][x + w - 4].elevation = 2;
      tiles[y + 2][x + w - 4].isStair = true;
      tiles[y + 2][x + w - 4].stairDir = { x: 1, y: 0 };
    }

    // Grand Central Stepped Staircase (0 -> 1 -> 2)
    const stairX = cx + 1;
    if (!isNearDoor(slot, stairX, rampartMaxY + 1) && !isNearDoor(slot, stairX, rampartMaxY + 2)) {
      tiles[rampartMaxY + 1][stairX].elevation = 1;
      tiles[rampartMaxY + 1][stairX].isStair = true;
      tiles[rampartMaxY + 1][stairX].stairDir = { x: 0, y: -1 };
      tiles[rampartMaxY + 2][stairX].elevation = 0;
      tiles[rampartMaxY + 2][stairX].isStair = true;
      tiles[rampartMaxY + 2][stairX].stairDir = { x: 0, y: -1 };
    }

    // West Standard Bridge (elev 2) & East Fragile Bridge (elev 2) extending south from rampart
    const westBx = x + 2;
    const eastBx = x + w - 3;
    const bridgeStartY = rampartMaxY + 1;
    const bridgeEndY = Math.min(y + h - 4, rampartMaxY + 2);
    for (let by = bridgeStartY; by <= bridgeEndY; by++) {
      if (!isNearDoor(slot, westBx, by)) {
        tiles[by][westBx].elevation = 2;
        tiles[by][westBx].isBridge = true;
        tiles[by][westBx].isFragileBridge = false;
        tiles[by][westBx].bridgeIntact = true;
        tiles[by][westBx].underElevation = 0;
      }
      if (!isNearDoor(slot, eastBx, by)) {
        tiles[by][eastBx].elevation = 2;
        tiles[by][eastBx].isBridge = true;
        tiles[by][eastBx].isFragileBridge = true;
        tiles[by][eastBx].bridgeIntact = true;
        tiles[by][eastBx].underElevation = 0;
      }
    }

    // Sunken Glowing Aether Pit (elevation: -1) in lower-center courtyard
    const pitTop = rampartMaxY + 2;
    const pitBot = Math.min(y + h - 3, pitTop + 2);
    for (let py = pitTop; py <= pitBot; py++) {
      for (let px = cx - 2; px <= cx; px++) {
        if (!isNearDoor(slot, px, py)) {
          tiles[py][px].elevation = -1;
        }
      }
    }
    // Pit stair (-1 -> 0) on west edge of pit
    if (!isNearDoor(slot, cx - 2, pitTop)) {
      tiles[pitTop][cx - 2].elevation = -1;
      tiles[pitTop][cx - 2].isStair = true;
      tiles[pitTop][cx - 2].stairDir = { x: -1, y: 0 };
    }
    // Glowing Aether Conduit in center of sunken pit
    if (tiles[pitTop + 1]?.[cx - 1]?.elevation === -1) {
      tiles[pitTop + 1][cx - 1].cover = CoverType.HALF;
      tiles[pitTop + 1][cx - 1].isConduit = true;
    }
    // Courtyard half-cover barricades
    setCoverSafe(tiles, slot, cx - 3, pitBot, CoverType.HALF);
    setCoverSafe(tiles, slot, cx + 2, pitBot, CoverType.HALF);
  } else if (arch === 'aether_lab_bastion') {
    // Multi-tier Aether Lab & Bastion Keep (-1..3):
    // - Sunken maintenance pit (elev -1) in south-center with dual stairs (-1 -> 0)
    // - Main lab deck (elev 0) with glowing Aether conduits & consoles
    // - East rampart terrace (elev 1) with stair up from deck (0 -> 1)
    // - North upper bastion (elev 2) + high watchtower (elev 3)
    // - Twin stone bridges (elev 2) linking North Bastion to West Gatehouse & East Watchtower
    const setElev = (tx, ty, elev) => {
      if (tx <= x || tx >= x + w - 1 || ty <= y || ty >= y + h - 1 || isNearDoor(slot, tx, ty)) return false;
      const c = tiles[ty]?.[tx];
      if (!c) return false;
      c.elevation = elev;
      c.isVoid = false;
      c.cover = CoverType.NONE;
      c.isStair = false;
      c.stairDir = null;
      return true;
    };
    const setStair = (tx, ty, dx, dy, expectedElev) => {
      if (tx <= x || tx >= x + w - 1 || ty <= y || ty >= y + h - 1 || isNearDoor(slot, tx, ty)) return false;
      const c = tiles[ty]?.[tx];
      const n = tiles[ty + dy]?.[tx + dx];
      if (!c || !n || c.isVoid || n.isVoid || c.cover !== CoverType.NONE || n.cover !== CoverType.NONE) return false;
      if (c.elevation !== expectedElev || n.elevation !== expectedElev + 1) return false;
      c.isStair = true;
      c.stairDir = { x: dx, y: dy };
      return true;
    };
    const setBridge = (tx, ty, elev) => {
      if (tx <= x || tx >= x + w - 1 || ty <= y || ty >= y + h - 1 || isNearDoor(slot, tx, ty)) return false;
      const c = tiles[ty]?.[tx];
      if (!c) return false;
      c.elevation = elev;
      c.isVoid = false;
      c.cover = CoverType.NONE;
      c.isBridge = true;
      c.isFragileBridge = false;
      c.bridgeIntact = true;
      c.underElevation = 0;
      return true;
    };

    // 1. North Upper Bastion (elev 2) at y+3 (clear of N door apron) & NE Watchtower (elev 3)
    const bastionY = y + 3;
    const bastionL = Math.max(x + 3, cx - 1);
    const bastionR = Math.min(x + w - 4, cx + 1);
    for (let tx = bastionL; tx <= bastionR; tx++) {
      setElev(tx, bastionY, 2);
    }
    // NE Watchtower (elev 3) + 2->3 stair
    for (let ty = y + 1; ty <= y + 2; ty++) {
      for (let tx = x + w - 3; tx <= x + w - 2; tx++) {
        setElev(tx, ty, 3);
      }
    }
    setElev(x + w - 3, y + 3, 2);
    setStair(x + w - 3, y + 3, 0, -1, 2);

    // 2. West Gatehouse Bastion (elev 2) + stepped ascent (0 -> 1 -> 2)
    for (let ty = y + 1; ty <= y + 3; ty++) {
      for (let tx = x + 1; tx <= x + 2; tx++) {
        setElev(tx, ty, 2);
      }
    }
    setElev(x + 2, y + 4, 1);
    setStair(x + 2, y + 4, 0, -1, 1);
    setStair(x + 2, y + 5, 0, -1, 0);

    // 3. East Rampart Terrace (elev 1) + stair from Main Deck (0 -> 1) & up to NE Bastion (1 -> 2)
    const terraceBot = Math.min(y + h - 3, cy + 1);
    for (let ty = y + 4; ty <= terraceBot; ty++) {
      for (let tx = x + w - 3; tx <= x + w - 2; tx++) {
        setElev(tx, ty, 1);
      }
    }
    setStair(x + w - 3, y + 4, 0, -1, 1);
    setStair(x + w - 4, terraceBot, 1, 0, 0);

    // 4. Twin High Stone Bridges (elev 2) at bastionY linking West Bastion <-> North Bastion <-> East Bastion
    for (let tx = x + 3; tx < bastionL; tx++) {
      setBridge(tx, bastionY, 2);
    }
    for (let tx = bastionR + 1; tx <= x + w - 4; tx++) {
      setBridge(tx, bastionY, 2);
    }

    // 5. Sunken Maintenance Pit (elev -1) in south-center-west with dual stairs (-1 -> 0)
    const pitTop = Math.min(y + h - 4, cy + 1);
    const pitBot = Math.min(y + h - 4, pitTop + 1);
    const pitL = Math.max(x + 2, cx - 3);
    const pitR = Math.min(x + w - 4, cx - 1);
    for (let py = pitTop; py <= pitBot; py++) {
      for (let px = pitL; px <= pitR; px++) {
        setElev(px, py, -1);
      }
    }
    setStair(pitL, pitTop, -1, 0, -1);
    setStair(pitR, pitTop, 1, 0, -1);
    if (pitBot > pitTop && tiles[pitBot]?.[pitL + 1]?.elevation === -1) {
      setCoverSafe(tiles, slot, pitL + 1, pitBot, CoverType.HALF);
    }

    // 6. Main Lab Deck (elev 0): Aether conduits & cryo/console cover
    if (tiles[y + 4]?.[cx - 1]?.elevation === 0 && !tiles[y + 4]?.[cx - 1]?.isStair) {
      setCoverSafe(tiles, slot, cx - 1, y + 4, CoverType.HALF);
      if (tiles[y + 4]?.[cx - 1]?.cover === CoverType.HALF) tiles[y + 4][cx - 1].isConduit = true;
    }
    if (tiles[y + 4]?.[cx + 1]?.elevation === 0 && !tiles[y + 4]?.[cx + 1]?.isStair) {
      setCoverSafe(tiles, slot, cx + 1, y + 4, CoverType.HALF);
      if (tiles[y + 4]?.[cx + 1]?.cover === CoverType.HALF) tiles[y + 4][cx + 1].isConduit = true;
    }
    setCoverSafe(tiles, slot, x + 1, y + 2, CoverType.HALF);
    setCoverSafe(tiles, slot, x + w - 2, y + 2, CoverType.HALF);
  } else {
    // barricade_crossroad
    setCoverSafe(tiles, slot, cx, cy, CoverType.FULL);
    setCoverSafe(tiles, slot, cx - 1, cy, CoverType.FULL);
    setCoverSafe(tiles, slot, cx - 2, cy - 2, CoverType.HALF);
    setCoverSafe(tiles, slot, cx + 2, cy + 2, CoverType.HALF);
  }
}

function stampSunkenOrrery(tiles, slot) {
  const cx = slot.center.x;
  const cy = slot.center.y;
  // Moat ring (radius 3) with 4 cardinal bridges (1-tile wide)
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      if (dist === 3 && dx !== 0 && dy !== 0) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (!isNearDoor(slot, tx, ty)) {
          tiles[ty][tx].isVoid = true;
        }
      }
    }
  }
  setCoverSafe(tiles, slot, cx, cy, CoverType.FULL);
  setCoverSafe(tiles, slot, cx - 2, cy - 2, CoverType.HALF);
  setCoverSafe(tiles, slot, cx + 2, cy + 2, CoverType.HALF);
}

function stampWardensDais(tiles, slot) {
  const cx = slot.center.x;
  const cy = slot.center.y;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      tiles[cy + dy][cx + dx].elevation = 1;
    }
  }
  tiles[cy][cx - 2].isStair = true;
  tiles[cy][cx - 2].stairDir = { x: 1, y: 0 };
  tiles[cy][cx + 2].isStair = true;
  tiles[cy][cx + 2].stairDir = { x: -1, y: 0 };

  slot.terminal = { x: cx, y: cy, kind: 'KEY', bonusType: 'key', unlocked: false, claimed: false };
}

function stampTwinPillarVault(tiles, slot) {
  const cx = slot.center.x;
  const cy = slot.center.y;
  setCoverSafe(tiles, slot, cx - 2, cy - 1, CoverType.FULL);
  setCoverSafe(tiles, slot, cx + 2, cy - 1, CoverType.FULL);
  setCoverSafe(tiles, slot, cx - 1, cy + 2, CoverType.HALF);
  setCoverSafe(tiles, slot, cx + 1, cy + 2, CoverType.HALF);
  slot.terminal = { x: cx, y: cy, kind: 'KEY', bonusType: 'key', unlocked: false, claimed: false };
}

function stampBonusRoom(tiles, slot, bonusType) {
  const cx = slot.center.x;
  const cy = slot.center.y;
  setCoverSafe(tiles, slot, cx - 2, cy - 2, CoverType.HALF);
  setCoverSafe(tiles, slot, cx + 2, cy - 2, CoverType.HALF);
  setCoverSafe(tiles, slot, cx - 2, cy + 2, CoverType.HALF);
  setCoverSafe(tiles, slot, cx + 2, cy + 2, CoverType.HALF);
  slot.terminal = { x: cx, y: cy, kind: 'BONUS', bonusType, unlocked: false, claimed: false };
}

function stampFortifiedSanctum(tiles, slot) {
  const cx = slot.center.x;
  const cy = slot.center.y;
  setCoverSafe(tiles, slot, cx - 1, cy, CoverType.HALF);
  setCoverSafe(tiles, slot, cx + 1, cy, CoverType.HALF);
  setCoverSafe(tiles, slot, cx - 2, cy + 2, CoverType.FULL);
  setCoverSafe(tiles, slot, cx + 2, cy + 2, CoverType.FULL);
}

function buildSafePatrolWaypoints(tiles, slot, rng = Math.random) {
  const { x, y, w, h } = slot.rect;
  const baseElev = slot.elevation;
  const padX = w >= 6 ? 2 : 1;
  const padY = h >= 6 ? 2 : 1;

  const candidates = [];
  for (let ty = y + padY; ty <= y + h - 1 - padY; ty++) {
    for (let tx = x + padX; tx <= x + w - 1 - padX; tx++) {
      const cell = tiles[ty]?.[tx];
      if (cell && !cell.isVoid && cell.cover === CoverType.NONE && !cell.isFragileBridge && cell.elevation === baseElev) {
        candidates.push({ x: tx, y: ty });
      }
    }
  }

  if (candidates.length < 2) {
    for (let ty = y + 1; ty <= y + h - 2; ty++) {
      for (let tx = x + 1; tx <= x + w - 2; tx++) {
        const cell = tiles[ty]?.[tx];
        if (cell && !cell.isVoid && cell.cover === CoverType.NONE && !cell.isFragileBridge) {
          candidates.push({ x: tx, y: ty });
        }
      }
    }
  }

  if (candidates.length < 2) {
    return candidates.length === 1 ? [candidates[0]] : [slot.center];
  }

  // Fisher-Yates shuffle with seeded rng
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const targetCount = Math.min(candidates.length, 3 + Math.floor(rng() * 2)); // 3 or 4 waypoints
  const picked = [candidates[0]];
  const minDistSq = 9; // at least 3 tiles apart

  for (let i = 1; i < candidates.length && picked.length < targetCount; i++) {
    const c = candidates[i];
    if (picked.every((p) => (p.x - c.x) ** 2 + (p.y - c.y) ** 2 >= minDistSq)) {
      picked.push(c);
    }
  }

  // Fallback to closer spacing if room is very dense with cover/void
  for (let i = 1; i < candidates.length && picked.length < Math.min(2, targetCount); i++) {
    const c = candidates[i];
    if (!picked.some((p) => p.x === c.x && p.y === c.y)) {
      picked.push(c);
    }
  }

  if (picked.length >= 3 && rng() < 0.7) {
    // Sort around centroid for a clean loop, randomly CW or CCW
    const cx = picked.reduce((s, p) => s + p.x, 0) / picked.length;
    const cy = picked.reduce((s, p) => s + p.y, 0) / picked.length;
    picked.sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
    if (rng() < 0.5) picked.reverse();
  }

  return picked.length >= 2 ? picked : [candidates[0]];
}

export const ROOM_ARCHETYPES = Object.freeze([
  { id: 'pillared_hall', name: 'Pillared Hall', role: 'Combat', biome: 'ruins', desc: 'Symmetrical 4-pillar grid flanked by Half Cover barricades.' },
  { id: 'overwatch_gallery', name: 'Overwatch Gallery', role: 'Combat', biome: 'ruins', desc: 'Corner elevation:1 balcony with stair link & parapet.' },
  { id: 'sunken_courtyard', name: 'Sunken Courtyard', role: 'Combat', biome: 'ruins', desc: 'Lower pit ringed by two elevated walkways for Ledge Drops.' },
  { id: 'chasm_causeway', name: 'Chasm Causeway', role: 'Combat', biome: 'cliffside', desc: 'Central bridge flanked by impassable chasm pits.' },
  { id: 'conduit_vault', name: 'Conduit Vault', role: 'Combat', biome: 'sanctum', desc: 'Volatile Aether Conduits placed beside central cover.' },
  { id: 'barricade_crossroad', name: 'Barricade Crossroad', role: 'Combat', biome: 'ruins', desc: 'Central Full Cover monolith breaking long sightlines.' },
  { id: 'sunken_orrery', name: 'Sunken Orrery', role: 'Combat', biome: 'orrery', desc: 'Moat ring with 4 cardinal bridges & brass Astrolabe.' },
  { id: 'cliffside_bridge', name: 'Cliffside Bridge', role: 'Combat', biome: 'cliffside', desc: 'Elevated west cliff, stair link & chasm flank.' },
  { id: 'open_atrium', name: 'Open Atrium', role: 'Combat', biome: 'ruins', desc: 'Central raised dais with 3 cardinal staircases.' },
  { id: 'partial_walkway', name: 'Partial Walkway', role: 'Combat', biome: 'cliffside', desc: 'Perimeter raised walkways along two walls with stair.' },
  { id: 'multi_tier_cliff', name: 'Multi-Tier Cliff', role: 'Combat', biome: 'cliffside', desc: 'Upper cliff terrace across a chasm bridge.' },
  { id: 'mechanism_bridge', name: 'Mechanism Bridge', role: 'Combat', biome: 'sanctum', desc: 'Pressure plate extends a retractable bridge across the chasm.' },
  { id: 'sanctum_gatehouse', name: 'Sanctum Gatehouse', role: 'Combat', biome: 'sanctum', desc: '4 corner braziers & cyan portal arch on the north wall.' },
  { id: 'twin_bridge_towers', name: 'Twin Bridge Towers', role: 'Combat', biome: 'cliffside', desc: 'Elevated towers & central dais linked by standard & fragile bridges.' },
  { id: 'citadel_bastion', name: 'Citadel Bastion', role: 'Combat', biome: 'ruins', desc: 'Multi-tier keep (-1..3) with watchtowers, connecting bridges & sunken Aether pit.' },
  { id: 'aether_lab_bastion', name: 'Aether Lab Bastion', role: 'Combat', biome: 'sanctum', desc: 'Sunken maintenance pit (-1), conduit lab deck (0), east terrace (1), twin-bridge keep (2) & watchtower (3).' },
  { id: 'wardens_dais', name: "Warden's Dais", role: 'Key', biome: 'ruins', desc: 'Central raised dais with dual stairs holding a Key Pedestal.' },
  { id: 'twin_pillar_vault', name: 'Twin-Pillar Vault', role: 'Key', biome: 'ruins', desc: 'Key Pedestal recessed behind twin Full Cover monoliths.' },
  { id: 'aether_reliquary', name: 'Aether Reliquary', role: 'Bonus', biome: 'sanctum', desc: 'Compact shrine granting Full Squad Heal & Revive.' },
  { id: 'chrono_spire', name: 'Chrono Spire', role: 'Bonus', biome: 'sanctum', desc: 'Compact chamber granting -15 AT Haste Blessing.' },
  { id: 'forge_cache', name: 'Forge Cache', role: 'Bonus', biome: 'sanctum', desc: 'Compact armory granting +1 Armor to all Radiant units.' },
  { id: 'fortified_sanctum', name: 'Fortified Sanctum', role: 'Boss', biome: 'sanctum', desc: 'Elevated Antechamber with breastworks & Relic Altar.' },
  ...ADAPTED_ROOM_ARCHETYPES
]);

const ROOM_ARCHETYPE_BY_ID = new Map(ROOM_ARCHETYPES.map((r) => [r.id, r]));

export function generateSingleRoomPreview(archetypeId, rng = Math.random, opts = {}) {
  const SIZE = 16;
  const tiles = Array.from({ length: SIZE }, () =>
    Array.from({ length: SIZE }, () => ({
      cover: CoverType.WALL,
      elevation: 0,
      isStair: false,
      stairDir: null,
      isBridge: false,
      isFragileBridge: false,
      bridgeIntact: true,
      isVoid: false,
      isConduit: false,
      isBrazier: false,
      roomId: -1
    }))
  );

  const w = 12;
  const h = 12;
  const ox = 2;
  const oy = 2;
  const meta = ROOM_ARCHETYPE_BY_ID.get(archetypeId) || ROOM_ARCHETYPES[0];

  const slot = {
    id: 0,
    gx: 0,
    gy: 0,
    role: meta.role.toUpperCase(),
    archetype: meta.id,
    biome: meta.biome,
    elevation: 0,
    rect: { x: ox, y: oy, w, h },
    center: { x: ox + Math.floor(w / 2), y: oy + Math.floor(h / 2) },
    doors: [{ x: ox + Math.floor(w / 2), y: oy + h - 1 }, { x: ox + Math.floor(w / 2), y: oy }],
    terminal: null,
    mechanism: null,
    prop: meta.id === 'sunken_orrery' ? 'orrery' : meta.id === 'sanctum_gatehouse' ? 'gatehouse' : meta.id === 'fortified_sanctum' ? 'relic_altar' : null
  };

  for (let y = oy; y < oy + h; y++) {
    for (let x = ox; x < ox + w; x++) {
      tiles[y][x].cover = CoverType.NONE;
      tiles[y][x].roomId = 0;
    }
  }

  if (meta.id === 'wardens_dais') stampWardensDais(tiles, slot);
  else if (meta.id === 'twin_pillar_vault') stampTwinPillarVault(tiles, slot);
  else if (meta.role === 'Bonus') stampBonusRoom(tiles, slot, meta.id);
  else if (meta.id === 'fortified_sanctum') stampFortifiedSanctum(tiles, slot);
  else stampCombatArchetype(tiles, slot, meta.id, rng);

  ensureRoomInternalTraversal(tiles, slot);
  if (opts.cliffside) {
    applyCliffsideTransform(tiles, [slot], rng);
  }

  let playerSpawn = { x: slot.center.x, y: oy + h - 2 };
  if (tiles[playerSpawn.y][playerSpawn.x].isVoid || tiles[playerSpawn.y][playerSpawn.x].cover !== CoverType.NONE) {
    playerSpawn = { x: slot.doors[0].x, y: slot.doors[0].y };
  }
  let exitCell = { x: slot.center.x, y: oy + 1 };
  if (tiles[exitCell.y][exitCell.x].isVoid || tiles[exitCell.y][exitCell.x].cover !== CoverType.NONE) {
    exitCell = { x: slot.doors[1].x, y: slot.doors[1].y };
  }

  const waypoints = buildSafePatrolWaypoints(tiles, slot, rng);
  if (waypoints.length > 1) {
    let bestIdx = 0;
    let bestDist = -1;
    waypoints.forEach((wp, idx) => {
      const dist = Math.hypot(wp.x - playerSpawn.x, wp.y - playerSpawn.y);
      if (dist > bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    if (bestIdx > 0) {
      const head = waypoints.splice(bestIdx);
      waypoints.unshift(...head);
    }
  }

  return {
    width: SIZE,
    height: SIZE,
    cliffside: Boolean(opts.cliffside),
    tiles,
    rooms: [slot],
    edges: [],
    pods: [{ roomId: 0, role: slot.role, archetype: meta.id, waypoints }],
    sealCells: [],
    playerSpawn,
    exitCell
  };
}
