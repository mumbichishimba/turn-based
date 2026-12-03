// Auto-extracted & modularized from snap_dungeon_v2.html (Pure Room Compiler — zero DOM)
import {
  ROOM_TYPES,
  COVER_THEMES,
  FACTIONS,
  createRng,
  SIMULATOR_ROOM_TYPES,
  MULTI_PLANE_HUB_TYPES,
  STRATUM_GROUPS,
  STRATUM_ROOM_TYPES,
  ANNEX_ROOM_TYPES,
  roomMeta,
  PUZZLE_MODULE_REGISTRY,
  SUBSTRATE_BIOMES,
  resolveFloorSubstrate,
  isCellNonTraversableWaterOrHazard,
  evalPuzzleExpr,
  evaluatePuzzleState,
  chooseConnectorStyle,
  isElementalRoomType,
  isWaterText,
  TRAP_ROOM_TYPES,
  PUZZLE_ROOM_TYPES,
  SC_DOORS,
  SC_RULES,
  SHELL_TYPES,
  ROOM_CATALOG_MAP
} from './roomCatalog.js';

let _activeBuildOpts = null;
const scEl = (id) =>
  _activeBuildOpts && Object.prototype.hasOwnProperty.call(_activeBuildOpts, id)
    ? { value: String(_activeBuildOpts[id]), checked: !!_activeBuildOpts[id] }
    : { value: 'auto', checked: false };

const SC = { rotPhase: 0, puzKey: null, puzRuntime: null, selectedCompId: null, altPickups: [] };
function initShowcaseRoomSession() {}
function spawnShowcaseAltPickups() { return []; }

const compiledCache = new Map();

export function clearCompiledCache() {
  compiledCache.clear();
}

function applyStratumRoomCell(type, x, y, w, h, cx, cz, dx, dz, rad, rotPhase, elev, items, I, use) {
  let handled = true;
  if (type === "sunken_cistern_plaza") {
    // 8.1 Sunken Cistern Plaza (y = -2 / -1 / 0): -2 deep basin center, -1 flooded outer step, 0 raised causeway & rim
    const onCauseway = (dx === 0 || dz === 0) && x > 1 && x < w - 2 && y > 1 && y < h - 2;
    if (!onCauseway && dx <= 2 && dz <= 2) {
      elev[I(x, y)] = -2;
      items.push({ k: "hazard", n: "Sunken Cistern Basin (-2 Tier)", d: "Deep non-traversable flooded basin", x, y, s: 1, r: "haz", col: 0x0284c7 });
    } else if (!onCauseway && dx <= 4 && dz <= 4 && dx >= 2 && dz >= 2) {
      elev[I(x, y)] = -1;
      items.push({ k: "hazard", n: "Flooded Cistern Shelf (-1 Tier)", d: "Shallow recessed cistern water", x, y, s: 1, r: "haz", col: 0x0ea5e9 });
    } else if (onCauseway && (dx === 3 || dz === 3)) {
      items.push({ k: "low", n: "Low Cover (low_wall)", d: "Narrow causeway parapet", x, y, s: 1, r: "cover" });
    }
  } else if (type === "cascading_weir_gallery") {
    // 8.2 Cascading Weir Gallery (y = -1 / 0 / +1): +1 upper spill balcony -> 0 stepped ledge -> -1 lower weir basin
    if (x < cx - 2) {
      if (y <= cz - 2) {
        elev[I(x, y)] = 1; use("elev");
      } else if (y >= cz + 1) {
        elev[I(x, y)] = -1;
        items.push({ k: "hazard", n: "Weir Runnel Water Basin (-1 Tier)", d: "Cascading basin fed from upper Y=+1 weir", x, y, s: 1, r: "haz", col: 0x0ea5e9 });
      }
    } else if (x >= w - 4 && y <= cz) {
      elev[I(x, y)] = 1; use("elev");
    }
  } else if (type === "submerged_pillar_vault") {
    // 8.3 Submerged Pillar Vault (y = -3 / -1 / 0 / +1): deep -3 submerged basin, -1 shallow rim, 0 causeways, +1 alcoves
    const onWalkway = dx <= 1 || dz <= 1 || x === 1 || x === w - 2 || y === 1 || y === h - 2;
    if (!onWalkway && dx <= 3 && dz <= 3) {
      elev[I(x, y)] = -3;
      items.push({ k: "hazard", n: "Deep Submerged Vault (-3 Tier)", d: "Deep flooded abyss beneath load-bearing columns", x, y, s: 1, r: "haz", col: 0x0369a1 });
    } else if (!onWalkway && rad > 2.5) {
      elev[I(x, y)] = -1;
      items.push({ k: "hazard", n: "Submerged Flood Shelf (-1 Tier)", d: "Non-traversable flooded vault water", x, y, s: 1, r: "haz", col: 0x0284c7 });
    } else if ((dx === 2 || dz === 2) && rad > 3) {
      items.push({ k: "high", n: "High Cover (pillar)", d: "Soaring load-bearing vault column", x, y, s: 1, r: "cover" });
    } else if (x >= w - 3 && dz <= 2) {
      elev[I(x, y)] = 1; use("elev");
    }
  } else if (type === "stepped_aqueduct_hall") {
    // 8.4 Stepped Aqueduct Hall (y = -1 / 0 / +1)
    if (dx > 1 && y > Math.floor(h * 0.66)) {
      elev[I(x, y)] = -1;
      items.push({ k: "hazard", n: "Aqueduct Overflow Pool (-1 Tier)", d: "Non-traversable water channel flanking crossing", x, y, s: 1, r: "haz", col: 0x0284c7 });
    } else if (y < Math.floor(h * 0.34)) {
      elev[I(x, y)] = 1; use("elev");
    }
  } else if (type === "tidal_lock_atrium") {
    // 8.5 Tidal Lock Atrium (y = -1 / 0 / +1)
    if (dx <= 2 && dz <= 2 && dx > 0 && dz > 0) {
      elev[I(x, y)] = -1;
      items.push({ k: "hazard", n: "Tidal Lock Basin (-1 Tier)", d: "Non-traversable tidal sluice pool", x, y, s: 1, r: "haz", col: 0x14b8a6 });
    } else if (x <= 3 || x >= w - 4) {
      elev[I(x, y)] = 1; use("elev");
    }
  } else if (type === "turntable_bridge_rotunda") {
    // 9.1 Turntable Bridge Rotunda (y = -1 / 0 / +1)
    const aligned = rad <= 3 || (rotPhase === 0 ? dz <= 1 : dx <= 1);
    if (!aligned) {
      elev[I(x, y)] = -1;
      items.push({ k: "hazard", n: "Rotunda Gear Chasm (-1 Tier)", d: "Rotate turntable to align walkway", x, y, s: 1, r: "haz", col: 0x06b6d4 });
    } else if (rad <= 2) {
      elev[I(x, y)] = 1; use("elev");
    }
  } else if (type === "graviton_lift_shaft") {
    // 9.2 Graviton Lift Shaft (y = -2 / 0 / +4): +4 high spire gantry, 0 deck, -2 lower sump around shaft
    if (dx <= 1 && dz <= 1 && (dx + dz) > 0) {
      elev[I(x, y)] = 4; use("elev");
    } else if (dx <= 2 && dz <= 2 && (dx + dz) > 1) {
      elev[I(x, y)] = -2;
      items.push({ k: "hazard", n: "Graviton Shaft Sump (-2 Tier)", d: "Lower graviton turbine basin", x, y, s: 1, r: "haz", col: 0x0284c7 });
    } else if (dx >= Math.floor(w * 0.34)) {
      elev[I(x, y)] = 2; use("elev");
    }
  } else if (type === "counterweight_gantry") {
    // 9.3 Counterweight Gantry Room (y = -1 / +1 / +2)
    if (y < 4 || y >= h - 4) { elev[I(x, y)] = 2; use("elev"); }
    else if (x % 5 === 0) { elev[I(x, y)] = 1; use("elev"); }
    else if (dx <= 2 && dz <= 1) {
      elev[I(x, y)] = -1;
      items.push({ k: "hazard", n: "Counterweight Pit (-1 Tier)", d: "Sunken pulley counterweight sump", x, y, s: 1, r: "haz", col: 0x1e293b });
    }
  } else if (type === "gearwork_switchyard") {
    // 9.4 Gearwork Switchyard (y = -1 / 0 / +1)
    if ((x + y) % 7 === 0 && dx > 1 && dz > 1) {
      elev[I(x, y)] = -1;
      items.push({ k: "hazard", n: "Gear Pit Sump (-1 Tier)", d: "Recessed cog drive pit", x, y, s: 1, r: "haz", col: 0x1e293b });
    } else if (x % 6 === 0 || y % 6 === 0) {
      elev[I(x, y)] = 1; use("elev");
    }
  } else if (type === "pendulum_piston_causeway") {
    // 9.5 Pendulum / Piston Causeway (y = -1 / 0 / +1)
    if (dx <= 1) { elev[I(x, y)] = 1; use("elev"); }
    else if (dx >= cx - 3) {
      elev[I(x, y)] = -1;
      items.push({ k: "hazard", n: "Piston Clockwork Abyss (-1 Tier)", d: "Non-traversable sweeping pendulum abyss", x, y, s: 1, r: "haz", col: 0x0f172a });
    }
  } else if (type === "dogleg_bunk_barracks") {
    // 10.1 Dogleg Bunk Barracks (y = 0 / +1)
    if (x <= 4 && y <= cz) { elev[I(x, y)] = 1; use("elev"); }
    else if ((x <= 3 || y >= h - 4) && dx > 1 && dz > 1 && (x + y) % 3 === 0) {
      items.push({ k: "low", n: "Low Cover (crate)", d: "Barracks flanking cover", x, y, s: 1, r: "cover" });
    }
  } else if (type === "baffle_arch_ambush_hall") {
    // 10.2 Baffle-Arch Ambush Hall (y = 0 / +1)
    if (x <= 3 || x >= w - 4) { elev[I(x, y)] = 1; use("elev"); }
    else if (y % 5 === 0 && dx >= 2) {
      items.push({ k: "high", n: "High Cover (pillar)", d: "Stone baffle arch", x, y, s: 1, r: "cover" });
    }
  } else if (type === "modular_cell_block") {
    // 10.3 Modular Cell Block (y = 0 / +1)
    if (x <= 3 || x >= w - 4) { elev[I(x, y)] = 1; use("elev"); }
    else if ((y % 4 === 0 || x % 6 === 0) && dx >= 2 && dz >= 2) {
      items.push({ k: "high", n: "High Cover (low_wall)", d: "Cell bulkhead partition", x, y, s: 1, r: "cover" });
    }
  } else if (type === "l_bend_warden_keep") {
    // 10.4 L-Bend Warden Keep (y = 0 / +1)
    if (x <= 4 && y >= h - 5) { elev[I(x, y)] = 1; use("elev"); }
  } else if (type === "sluice_bulkhead_passage") {
    // 10.5 Sluice & Bulkhead Passage (y = 0 / +1)
    if (y > Math.floor(h * 0.66)) { elev[I(x, y)] = 1; use("elev"); }
    if (y % 5 === 0 && dx >= 2) {
      items.push({ k: "high", n: "High Cover (low_wall)", d: "Sluice bulkhead divider", x, y, s: 1, r: "cover" });
    }
  } else if (type === "conduit_junction_sanctum") {
    // 11.1 Conduit Junction Sanctum (y = 0 / +1 / +2)
    if (rad <= 2.2) { elev[I(x, y)] = 2; use("elev"); }
    else if (rad <= 4.2) {
      elev[I(x, y)] = 1; use("elev");
      if (rad >= 2.6) items.push({ k: "set", n: "Ley-Line Nexus Conduit", d: "Empowers conductive relay modules", x, y, s: 1, r: "conduit", col: 0xe879f9 });
    }
  } else if (type === "pylon_resonance_chamber") {
    // 11.2 Pylon Resonance Chamber (y = 0 / +1)
    if ((x <= 3 || x >= w - 4) && dz > 1) { elev[I(x, y)] = 1; use("elev"); }
    if (rad > 4.5 && rad % 3 < 0.9 && dx >= 2) {
      items.push({ k: "set", n: "Resonance Pylon", d: "Resonance shield emitter", x, y, s: 1, r: "set", col: 0xa855f7 });
    }
  } else if (type === "split_channel_capacitor_hall") {
    // 11.3 Split-Channel Capacitor Hall (y = 0 / +1)
    if (x >= cx) { elev[I(x, y)] = 1; use("elev"); }
  } else if (type === "harmonic_bridge_vault") {
    // 11.4 Harmonic Bridge Vault (y = -1 / 0 / +1): +1 elevated central bridge spanning sunken chasm
    if (dx <= 1 && dz < cz - 2) { elev[I(x, y)] = 1; use("elev"); }
    else if (dx > 2 && dz > 1) {
      elev[I(x, y)] = -1;
      items.push({ k: "hazard", n: "Harmonic Resonance Chasm (-1 Tier)", d: "Stay on elevated harmonic energy bridge", x, y, s: 1, r: "haz", col: 0x312e81 });
    }
  } else if (type === "aether_drain_crucible") {
    // 11.5 Aether Drain Crucible (y = -2 / -1 / +1)
    if (rad <= 2.8 && dx > 1) {
      elev[I(x, y)] = -2;
      items.push({ k: "hazard", n: "Volatile Aether Pool (-2 Tier)", d: "Submerged arcane crucible pit", x, y, s: 1, r: "haz", col: 0x581c87 });
    } else if (rad <= 4.5 && dx > 1) {
      elev[I(x, y)] = -1; use("elev");
    } else if (dx >= cx - 3 && dz >= cz - 3) {
      elev[I(x, y)] = 1; use("elev");
    }
  } else if (type === "fractured_slab_chasm") {
    // 12.1 Fractured Slab Chasm (y = -2 / -1 / 0)
    if (((x + y) % 7 === 0 || (x - y) % 9 === 0) && dx > 1 && dz > 1 && x >= 3 && x <= w - 4 && y >= 3 && y <= h - 4 && Math.hypot(x - (w - 3), y - 2) > 2.5) {
      elev[I(x, y)] = -2;
      items.push({ k: "hazard", n: "Fractured Slab Drop (-2 Tier)", d: "Collapsed fault gap", x, y, s: 1, r: "haz", col: 0x1f2937 });
    } else if ((x + y) % 5 === 0 && dx > 1 && dz > 1) {
      elev[I(x, y)] = -1; use("elev");
    }
  } else if (type === "cave_in_rubble_arena") {
    // 12.2 Cave-In Rubble Arena (y = -1 / 0 / +1)
    if (rad <= 2.4) { elev[I(x, y)] = -1; }
    else if (x >= w - 4 && dz > 1) { elev[I(x, y)] = 1; use("elev"); }
    else if ((x * 5 + y * 3) % 7 === 0 && dx > 1 && dz > 1) {
      items.push({ k: "high", n: "High Cover (rock)", d: "Cave-in boulder cover", x, y, s: 1, r: "cover" });
    }
  } else if (type === "cantilevered_cliff_overlook") {
    // 12.3 Cantilevered Cliff Overlook (y = -1 / +1 / +2)
    if (y < 4) { elev[I(x, y)] = 2; use("elev"); }
    else if (x <= 3 && y < cz) { elev[I(x, y)] = 1; use("elev"); }
    else if (y > h - 5 && dx > 1) { elev[I(x, y)] = -1; }
  } else if (type === "fissure_bridge_crossing") {
    // 12.4 Fissure Bridge Crossing (y = -2 / -1 / 0)
    if (dx > 2 && dx < cx - 2 && dz > 1) {
      elev[I(x, y)] = -2;
      items.push({ k: "hazard", n: "Jagged Fault Abyss (-2 Tier)", d: "Deep chasm flanking stone spine bridge", x, y, s: 1, r: "haz", col: 0x111827 });
    } else if (dx === 2 && dz > 1) {
      elev[I(x, y)] = -1; use("elev");
    }
  } else if (type === "sinkhole_amphitheater") {
    // 12.5 Sinkhole Amphitheater (y = -1 / 0 / +1)
    if (rad <= 3.5) { elev[I(x, y)] = -1; }
    else if (rad >= 6) { elev[I(x, y)] = 1; use("elev"); }
  } else if (type === "forward_staging_bastion") {
    // 13.1 Forward Staging Bastion (y = 0 / +1)
    if (x <= 3 || x >= w - 4) { elev[I(x, y)] = 1; use("elev"); }
    else if (y === h - 4 && dx > 1) {
      items.push({ k: "low", n: "Low Cover (sandbags)", d: "Forward staging barricade", x, y, s: 1, r: "cover" });
    }
  } else if (type === "armory_munitions_vault") {
    // 13.2 Armory & Munitions Vault (y = 0)
    if (x % 5 === 0 && y % 5 === 0 && dx > 1) {
      items.push({ k: "high", n: "High Cover (crate_stack)", d: "Munitions crate stack", x, y, s: 1, r: "cover" });
    }
  } else if (type === "rampart_watch_gallery") {
    // 13.3 Rampart Watch-Gallery (y = -1 / 0 / +1)
    if ((y <= 4 || y >= h - 4) && dx > 1) { elev[I(x, y)] = 1; use("elev"); }
    else if (dz === 0 && dx >= 3) { elev[I(x, y)] = -1; use("elev"); }
  } else if (type === "supply_lift_depot") {
    // 13.4 Supply Lift Depot (y = 0 / -1 / +2)
    if (dx <= 2 && dz <= 2) { elev[I(x, y)] = 2; use("elev"); }
    else if (x <= 3 && y >= cz) { elev[I(x, y)] = -1; use("elev"); }
  } else if (type === "gatehouse_ward_room") {
    // 13.5 Gatehouse Ward-Room (y = 0 / +1)
    if ((x <= 3 || x >= w - 4) && dz > 1) { elev[I(x, y)] = 1; use("elev"); }
    if ((x === 4 || x === w - 5) && dz > 1 && y % 3 === 0) {
      items.push({ k: "high", n: "High Cover (low_wall)", d: "Gatehouse threshold emplacement", x, y, s: 1, r: "cover" });
    }
  } else {
    handled = false;
  }
  return handled;
}

// --- Extracted from v8.html lines 3633..4201 ---
function buildMultiPlaneHubBlueprint(type, faction, rot = 0) {
  const meta = MULTI_PLANE_HUB_TYPES[type];
  const baseW = meta.defW;
  const baseD = meta.defH;
  const rawCells = new Map();
  const rawStairs = [];
  const rawBridges = [];
  const rawRamps = [];
  const rawProps = [];
  const rawPortals = [];

  const put = (x, y, z, data = {}) => {
    if (x < 0 || z < 0 || x >= baseW || z >= baseD || y < -2 || y > 3) return;
    const key = `${x},${y},${z}`;
    const prev = rawCells.get(key) || { x, y, z, terrain: "room_floor", colorOverride: null, l0: null, l1: null, l2: null, parapetOnly: false };
    Object.assign(prev, data);
    rawCells.set(key, prev);
  };

  if (type === "foundry_volume_shaft") {
    // Y=0 Main Foundry Workshop with front-South cutaway revealing Y=-1 magma basin
    for (let z = 1; z <= 9; z++) {
      for (let x = 1; x <= 12; x++) {
        if (z >= 8 && x <= 7) continue;
        const isDeck = (x >= 4 && x <= 9 && z >= 3 && z <= 6);
        put(x, 0, z, { terrain: isDeck ? "steel_forging_deck" : "riveted_iron_deck", colorOverride: isDeck ? 0x6b7485 : 0x525a68 });
      }
    }
    rawProps.push({ kind: "forge_anvil", x: 6.5, y: 0, z: 5.0 });
    rawProps.push({ kind: "bellows_furnace", x: 4.0, y: 0, z: 2.5 });
    put(10, 0, 2, { l1: { kind: "ladder", name: "NE Catwalk Ladder (Y=0 ↔ Y=+1)", detail: "1-level climb to gantry (1 AP)", dirX: 0, dirZ: -1 } });
    rawStairs.push(
      { x0: 10.2, y0: 0, z0: 7.4, cx: 12.1, cz: 4.8, x1: 10.2, y1: 1.0, z1: 2.0, width: 1.65, steps: 14, tread: 0x4a5260, trim: 0x94a3b8 },
      { x0: 9.6, y0: 0, z0: 8.2, x1: 10.6, y1: -1.0, z1: 9.8, width: 1.7, steps: 7, tread: 0x464e5c, trim: 0x94a3b8 }
    );
    // Y=+1 L-shaped Overhead Gantry
    for (let z = 1; z <= 7; z++) { put(1, 1, z, { terrain: "iron_catwalk", colorOverride: 0x4e5664, parapetOnly: true }); put(2, 1, z, { terrain: "iron_catwalk", colorOverride: 0x4e5664, parapetOnly: true }); }
    for (let x = 1; x <= 12; x++) { put(x, 1, 1, { terrain: "iron_catwalk", colorOverride: 0x4e5664, parapetOnly: true }); put(x, 1, 2, { terrain: "iron_catwalk", colorOverride: 0x4e5664, parapetOnly: true }); }
    rawProps.push({ kind: "mechanical_winch", x: 6.5, y: 1, z: 1.5 });
    // Y=-1 Lower Molten Magma Cavern + T/L Causeway
    for (let z = 4; z <= 11; z++) {
      for (let x = 1; x <= 12; x++) {
        const isCauseway = (x >= 2 && x <= 3 && z >= 7 && z <= 8) || (x >= 4 && x <= 6 && z >= 6 && z <= 8) || (x >= 6 && x <= 10 && z === 8) || (x >= 9 && x <= 12 && z >= 8 && z <= 11);
        if (isCauseway) {
          put(x, -1, z, { terrain: "ashlar_causeway", colorOverride: 0x5c6370 });
        } else {
          put(x, -1, z, { terrain: "sunken_basin", colorOverride: 0xea580c, l0: { name: "Molten Slag", color: 0xff6b2b, desc: "4 Fire dmg/turn + Burning" } });
        }
      }
    }
    rawProps.push({ kind: "lava_waterfall", x: 5.2, y: -1, z: 4.5 });
    rawPortals.push(
      { lx: 0, lz: 6, dx: -1, dz: 0, localY: 0 },
      { lx: 13, lz: 2, dx: 1, dz: 0, localY: 1 },
      { lx: 6, lz: 0, dx: 0, dz: -1, localY: 1 },
      { lx: 11, lz: 12, dx: 0, dz: 1, localY: -1 }
    );
  } else if (type === "iron_foundry_forge") {
    for (let z = 1; z <= 9; z++) {
      for (let x = 1; x <= 12; x++) {
        if (z >= 7 && x <= 8) continue;
        put(x, 0, z, { terrain: "riveted_iron_deck", colorOverride: 0x5c6370 });
      }
    }
    rawProps.push({ kind: "forge_anvil", x: 8.6, y: 0, z: 5.6 });
    rawStairs.push(
      { x0: 11.2, y0: 0, z0: 8.2, cx: 12.0, cz: 5.1, x1: 10.2, y1: 1.0, z1: 2.0, width: 1.7, steps: 14, tread: 0x4b5260, trim: 0x94a3b8 },
      { x0: 3.5, y0: 0, z0: 6.4, x1: 3.5, y1: -1.0, z1: 7.8, width: 1.45, steps: 7, tread: 0x454a57, trim: 0x7c8599 }
    );
    put(12, 0, 3, { l1: { kind: "ladder", name: "Upper Catwalk Iron Ladder (Y=0 ↔ Y=+1)", detail: "Climbs to East rail catwalk (1 AP)", dirX: 0, dirZ: -1 } });
    for (let z = 1; z <= 8; z++) { put(1, 1, z, { terrain: "iron_catwalk", colorOverride: 0x4e5664, parapetOnly: true }); put(2, 1, z, { terrain: "iron_catwalk", colorOverride: 0x4e5664, parapetOnly: true }); }
    for (let x = 1; x <= 12; x++) { put(x, 1, 1, { terrain: "iron_catwalk", colorOverride: 0x4e5664, parapetOnly: true }); put(x, 1, 2, { terrain: "iron_catwalk", colorOverride: 0x4e5664, parapetOnly: true }); }
    for (let z = 4; z <= 11; z++) {
      for (let x = 1; x <= 12; x++) {
        const isSafe = (x >= 9 && z >= 7 && z <= 11) || (z === 8 && x >= 5 && x <= 9) || (x === 4 && z === 9) || (x === 3 && z === 7);
        if (isSafe) {
          put(x, -1, z, { terrain: z === 8 ? "chasm_bridge" : "ashlar_causeway", colorOverride: z === 8 ? 0x525b6e : 0x3b404e, parapetOnly: z === 8 });
        } else {
          put(x, -1, z, { terrain: "sunken_basin", colorOverride: 0xea580c, l0: { name: "Molten Slag River", color: 0xff6b2b, desc: "4 Fire dmg/turn + Burning" } });
        }
      }
    }
    rawProps.push({ kind: "lava_waterfall", x: 2.2, y: -1, z: 8.2 });
    rawPortals.push(
      { lx: 0, lz: 5, dx: -1, dz: 0, localY: 0 },
      { lx: 11, lz: 0, dx: 0, dz: -1, localY: 1 },
      { lx: 13, lz: 2, dx: 1, dz: 0, localY: 1 },
      { lx: 11, lz: 12, dx: 0, dz: 1, localY: -1 }
    );
  } else if (type === "astral_observatory_hub") {
    for (let z = 3; z <= 12; z++) for (let x = 1; x <= 10; x++) put(x, 0, z, { terrain: "marble_filigree", colorOverride: 0xeee8db });
    for (let z = 7; z <= 12; z++) for (let x = 11; x <= 16; x++) put(x, 0, z, { terrain: "marble_filigree", colorOverride: 0xe9e1cf });
    for (let z = 3; z <= 7; z++) for (let x = 2; x <= 8; x++) {
      if (z === 7 && (x === 2 || x === 8)) continue;
      put(x, 1, z, { terrain: "balcony_marble", colorOverride: 0xe7dfc9, parapetOnly: true });
    }
    for (let x = 9; x <= 13; x++) put(x, 1, 5, { terrain: "chasm_bridge", colorOverride: 0x22d3ee, parapetOnly: true });
    for (let z = 4; z <= 6; z++) for (let x = 14; x <= 16; x++) {
      put(x, 1, z, { terrain: "balcony_marble", colorOverride: 0xe7dfc9, parapetOnly: true });
      put(x, 2, z, { terrain: "overlook_deck", colorOverride: 0xdad2bf, parapetOnly: true });
    }
    for (let x = 2; x <= 14; x++) put(x, 2, 2, { terrain: "timber_catwalk", colorOverride: 0x734f35, parapetOnly: true });
    put(14, 2, 3, { terrain: "timber_catwalk", colorOverride: 0x734f35, parapetOnly: true });
    for (let z = 8; z <= 13; z++) for (let x = 10; x <= 16; x++) put(x, -1, z, { terrain: "crypt_obsidian", colorOverride: 0x19233b });
    rawStairs.push(
      { x0: 9.2, y0: 0, z0: 8.2, x1: 9.2, y1: 1.0, z1: 4.8, width: 1.9, steps: 8, tread: 0xebe4d4, trim: 0xd9ae47 },
      { x0: 7.2, y0: 0, z0: 12.2, x1: 9.8, y1: -1.0, z1: 12.8, width: 1.7, steps: 8, tread: 0xdbd3c2, trim: 0xd9ae47 }
    );
    put(14, 1, 4, { l1: { kind: "ladder", name: "Overlook Access Ladder (Y=+1 ↔ Y=+2)", detail: "Climbs to Overlook Corridor", dirX: 0, dirZ: -1 } });
    rawProps.push({ kind: "astrolabe", x: 5.5, y: 1, z: 3.8 }, { kind: "astral_rift", x: 13.0, y: -1, z: 10.8 }, { kind: "scaffolding_tall", x: 10.5, y: 0, z: 2.2 });
    rawPortals.push(
      { lx: 0, lz: 9, dx: -1, dz: 0, localY: 0 },
      { lx: 17, lz: 5, dx: 1, dz: 0, localY: 1 },
      { lx: 14, lz: 0, dx: 0, dz: -1, localY: 2 },
      { lx: 13, lz: 14, dx: 0, dz: 1, localY: -1 }
    );
  } else if (type === "central_ladder_well") {
    const cx0 = baseW >> 1, cz0 = baseD >> 1;
    for (const p of [-1, 0, 1, 2]) {
      for (let z = 1; z <= baseD - 2; z++) {
        for (let x = 1; x <= baseW - 2; x++) {
          const dist = Math.hypot(x - cx0, z - cz0);
          if (dist < 1.5 && p > -1) continue;
          if (p === 2 && z > 7) continue;
          if (p === 1 && z > 10 && x > 8) continue;
          const col = p === -1 ? 0x1e3a42 : p === 0 ? faction.tile : p === 1 ? faction.mezz : 0x64748b;
          put(x, p, z, { terrain: p === -1 ? "sunken_basin" : "room_floor", colorOverride: col, parapetOnly: p >= 1 });
        }
      }
    }
    for (const p of [-1, 0, 1, 2]) {
      put(cx0, p, cz0, {
        terrain: "shaft_collar",
        colorOverride: 0x334155,
        l1: { kind: "central_ladder", name: "4-Tier Central Shaft Ladder (Y=-1 ↔ Y=+2)", detail: "Climbs all 4 planes smack in the middle (1 AP/tier)" }
      });
    }
    rawProps.push({ kind: "scaffolding_tall", x: cx0 - 2, y: -1, z: cz0 - 1 });
    rawPortals.push(
      { lx: baseW - 1, lz: 7, dx: 1, dz: 0, localY: 0 },
      { lx: baseW - 1, lz: 10, dx: 1, dz: 0, localY: -1 },
      { lx: 0, lz: 4, dx: -1, dz: 0, localY: 1 },
      { lx: 6, lz: 0, dx: 0, dz: -1, localY: 2 }
    );
  } else if (type === "multi_plane_hub") {
    const cx0 = baseW >> 1, cz0 = baseD >> 1;
    for (let z = 1; z < baseD - 1; z++) {
      for (let x = 1; x < baseW - 1; x++) {
        const dx = Math.abs(x - cx0), dz = Math.abs(z - cz0);
        const inPit = (dx <= 2 && dz <= 2 && !(dx <= 1 && z >= cz0));
        if (!inPit) put(x, 0, z, { terrain: "room_floor" });
        else put(x, -1, z, { terrain: "sunken_basin", colorOverride: 0x252d48 });
        if (x >= baseW - 4 && z >= 1 && z <= baseD - 2) put(x, 1, z, { terrain: "mezzanine_catwalk", parapetOnly: true });
        if (x >= baseW - 4 && z >= cz0 && z <= baseD - 2) put(x, -1, z, { terrain: "crypt_obsidian", colorOverride: 0x1a283f });
        if (z >= baseD - 4 && x >= 1 && x <= cx0 + 2) put(x, 2, z, { terrain: "overlook_deck", parapetOnly: true });
        if (x >= 1 && x <= 3 && z >= 2 && z <= baseD - 3) put(x, 1, z, { terrain: "mezzanine_catwalk", parapetOnly: true });
      }
    }
    rawStairs.push(
      { x0: baseW - 5, y0: 0, z0: cz0 - 1, x1: baseW - 3.6, y1: 1.0, z1: cz0 - 1, width: 1.7, steps: 7, tread: faction.mezz, trim: 0xfbbf24 },
      { x0: 2.0, y0: 1.0, z0: baseD - 5.0, x1: 2.0, y1: 2.0, z1: baseD - 3.2, width: 1.6, steps: 7, tread: faction.mezz, trim: 0xfbbf24 }
    );
    put(baseW - 4, -1, cz0 + 1, { l1: { kind: "ladder", name: "Crypt Descent Ladder (Y=-1 ↔ Y=0)", detail: "Accesses stacked Lower Crypt", dirX: -1, dirZ: 0 } });
    rawPortals.push(
      { lx: cx0, lz: baseD - 1, dx: 0, dz: 1, localY: 0 },
      { lx: 0, lz: 6, dx: -1, dz: 0, localY: 1 },
      { lx: baseW - 1, lz: 5, dx: 1, dz: 0, localY: 1 },
      { lx: baseW - 1, lz: 10, dx: 1, dz: 0, localY: -1 },
      { lx: cx0, lz: 0, dx: 0, dz: -1, localY: 0 }
    );
  } else if (type === "bastion_lift_stack") {
    const cx0 = baseW >> 1;
    for (let z = 2; z <= 7; z++) {
      for (let x = 2; x <= 19; x++) {
        const isDais = Math.hypot(x - cx0, z - 5) <= 2.4;
        put(x, 2, z, { terrain: isDais ? "rune_dais" : "ashlar_terrace", colorOverride: isDais ? 0xd9ae47 : 0x6c7486, parapetOnly: z >= 6 });
      }
    }
    for (let x = 2; x <= 19; x++) {
      for (let z = 3; z <= 9; z++) {
        if (Math.abs(x - cx0) <= 1 && z >= 8) continue;
        put(x, 1, z, { terrain: "ashlar_gallery", colorOverride: 0x5d6575, parapetOnly: z >= 8 });
      }
      for (let z = 4; z <= 11; z++) {
        if (Math.abs(x - cx0) <= 1 && z >= 10) continue;
        put(x, 0, z, { terrain: "ashlar_gallery", colorOverride: 0x525a68, parapetOnly: z >= 10 });
      }
      for (let z = 5; z <= 13; z++) {
        if (Math.abs(x - cx0) <= 1 && z >= 12) continue;
        put(x, -1, z, { terrain: "crypt_ashlar", colorOverride: 0x454d5c, parapetOnly: z >= 12 });
      }
    }
    for (let z = 6; z <= 15; z++) {
      for (let x = 2; x <= 19; x++) put(x, -2, z, { terrain: "room_floor", colorOverride: 0x3b4252, parapetOnly: z >= 15 });
    }
    for (let x = 0; x <= 2; x++) {
      put(x, -2, 13, { terrain: "stone_bridge", colorOverride: 0x5c6475, parapetOnly: true });
      put(x, -2, 14, { terrain: "stone_bridge", colorOverride: 0x5c6475, parapetOnly: true });
    }
    for (let z = 0; z <= 2; z++) { put(cx0, 2, z, { colorOverride: 0x6c7486 }); put(17, 2, z, { colorOverride: 0x6c7486 }); }
    for (let z = 15; z <= baseD - 1; z++) put(cx0, -2, z, { colorOverride: 0x3b4252 });
    rawProps.push(
      { kind: "cage_lift_tower", x: cx0, y: 0, z: 9.5 },
      { kind: "arcane_circle", x: 6.5, y: 1, z: 6.5, color: 0x38bdf8 },
      { kind: "arcane_circle", x: 15.5, y: 1, z: 6.5, color: 0x22d3ee },
      { kind: "alchemical_vat_emerald", x: 14.5, y: 0, z: 8.5 },
      { kind: "alchemical_vat_emerald", x: 16.5, y: 0, z: 8.5 },
      { kind: "arcane_circle", x: 6.5, y: -1, z: 10.5, color: 0xc084fc },
      { kind: "aether_pool", x: 15.5, y: -2, z: 13.0 }
    );
    for (let p = -2; p <= 2; p++) {
      put(cx0, p, 9, { l1: { kind: "lift_shaft", name: "5-Tier Counterweight Cage Lift (Y=-2 ↔ Y=+2)", detail: "Vertical counterweight cage lift shaft" } });
    }
    rawStairs.push(
      { x0: 4.5, y0: 2, z0: 6.8, x1: 4.5, y1: 1, z1: 8.6, width: 1.6, steps: 7, tread: 0x5c6475, trim: 0xd9ae47 },
      { x0: 17.5, y0: 1, z0: 8.6, x1: 17.5, y1: 0, z1: 10.4, width: 1.6, steps: 7, tread: 0x5c6475, trim: 0xd9ae47 },
      { x0: 4.5, y0: 0, z0: 10.4, x1: 4.5, y1: -1, z1: 12.2, width: 1.6, steps: 7, tread: 0x4b5262, trim: 0x94a3b8 },
      { x0: 17.5, y0: -1, z0: 12.2, x1: 17.5, y1: -2, z1: 14.0, width: 1.6, steps: 7, tread: 0x4b5262, trim: 0x94a3b8 }
    );
    rawPortals.push(
      { lx: 0, lz: 13, dx: -1, dz: 0, localY: -2 },
      { lx: cx0, lz: 0, dx: 0, dz: -1, localY: 2 },
      { lx: 17, lz: 0, dx: 0, dz: -1, localY: 2 },
      { lx: cx0, lz: baseD - 1, dx: 0, dz: 1, localY: -2 }
    );
  } else if (type === "leviathan_bone_citadel") {
    const cx0 = baseW >> 1;
    for (let z = 2; z <= 15; z++) {
      for (let x = 2; x <= 17; x++) {
        put(x, -1, z, { terrain: "sunken_basin", colorOverride: 0x65a30d, l0: { name: "Caustic Acid Trench", color: 0xa3e635, desc: "Glowing lime-green acid beneath bone arches" } });
      }
    }
    for (let z = 2; z <= 15; z++) {
      for (let x = 2; x <= 17; x++) {
        const isWalk = (x <= 4 || x >= 15 || z <= 3 || z >= 13);
        const isSouth = (z >= 13 && x >= 7 && x <= 12);
        if (isWalk || isSouth) put(x, 0, z, { terrain: "ashlar_bone_walk", colorOverride: 0x5c5852, parapetOnly: true });
      }
    }
    for (let z = 4; z <= 11; z++) {
      for (let x = 6; x <= 13; x++) put(x, 1, z, { terrain: "ashlar_bone_terrace", colorOverride: 0x736d63, parapetOnly: true });
    }
    for (let z = 2; z <= 8; z++) {
      for (let x = 2; x <= 5; x++) put(x, 1, z, { terrain: "ashlar_bone_terrace", colorOverride: 0x736d63, parapetOnly: true });
      for (let x = 14; x <= 17; x++) put(x, 1, z, { terrain: "ashlar_bone_terrace", colorOverride: 0x736d63, parapetOnly: true });
    }
    for (let z = 15; z <= baseD - 1; z++) put(cx0, 0, z, { colorOverride: 0x5c5852 });
    for (let z = 0; z <= 2; z++) put(4, 1, z, { colorOverride: 0x736d63 });
    for (let x = 17; x <= baseW - 1; x++) put(x, 0, 9, { colorOverride: 0x5c5852 });
    rawStairs.push(
      { x0: 7.5, y0: 0, z0: 13.0, x1: 7.5, y1: 1, z1: 10.6, width: 2.0, steps: 8, tread: 0x6b6459, trim: 0xe2d9c5 },
      { x0: 12.5, y0: 0, z0: 13.0, x1: 12.5, y1: 1, z1: 10.6, width: 2.0, steps: 8, tread: 0x6b6459, trim: 0xe2d9c5 }
    );
    rawProps.push(
      { kind: "leviathan_skull", x: 4.5, y: 1, z: 3.2, yaw: 0.45 },
      { kind: "bone_spire", x: cx0 - 0.5, y: 1, z: 7.5 },
      { kind: "ribcage_arcade", x: 3.2, y: 1, z: 10.0, spanLen: 14.0, radius: 2.1, yaw: 0 },
      { kind: "ribcage_arcade", x: 15.5, y: 1, z: 6.3, spanLen: 14.0, radius: 2.3, yaw: 0 }
    );
    rawPortals.push(
      { lx: cx0, lz: baseD - 1, dx: 0, dz: 1, localY: 0 },
      { lx: 4, lz: 0, dx: 0, dz: -1, localY: 1 },
      { lx: baseW - 1, lz: 9, dx: 1, dz: 0, localY: 0 }
    );
  } else if (type === "colossus_waterfall_ruins") {
    for (let z = 3; z <= 15; z++) {
      for (let x = 2; x <= 19; x++) {
        put(x, -1, z, { terrain: "sunken_basin", colorOverride: 0x0e7490, l0: { name: "Misty Turquoise Lagoon", color: 0x22d3ee, desc: "Fed by overgrown cliffside waterfalls" } });
      }
    }
    for (let z = 6; z <= 13; z++) for (let x = 6; x <= 15; x++) put(x, 0, z, { terrain: "mossy_ashlar", colorOverride: 0x5c695e, parapetOnly: true });
    for (let z = 11; z <= 15; z++) for (let x = 2; x <= 6; x++) put(x, 0, z, { terrain: "mossy_ashlar", colorOverride: 0x566358, parapetOnly: true });
    for (let z = 2; z <= 6; z++) {
      for (let x = 3; x <= 8; x++) put(x, 1, z, { terrain: "mossy_terrace", colorOverride: 0x677569, parapetOnly: true });
      for (let x = 14; x <= 19; x++) put(x, 1, z, { terrain: "mossy_terrace", colorOverride: 0x677569, parapetOnly: true });
    }
    for (let z = 15; z <= baseD - 1; z++) put(4, 0, z, { colorOverride: 0x566358 });
    for (let z = 0; z <= 2; z++) put(6, 1, z, { colorOverride: 0x677569 });
    for (let x = 19; x <= baseW - 1; x++) put(x, 1, 4, { colorOverride: 0x677569 });
    rawBridges.push({ x0: 8.4, y0: 1, z0: 4.5, x1: 13.8, y1: 1, z1: 4.5, style: "rope_timber", width: 2.3 });
    rawStairs.push(
      { x0: 4.2, y0: 0, z0: 10.8, x1: 4.5, y1: 1, z1: 6.4, width: 2.0, steps: 9, tread: 0x5c695e, trim: 0x8fa392 },
      { x0: 15.8, y0: 0, z0: 9.8, x1: 16.2, y1: 1, z1: 6.4, width: 2.2, steps: 9, tread: 0x5c695e, trim: 0x8fa392 }
    );
    rawProps.push(
      { kind: "colossus_face", x: 16.5, y: 1, z: 2.2, yaw: 0 },
      { kind: "waterfall", x: 11.2, y: -1, z: 3.5, width: 3.6 },
      { kind: "waterfall", x: 17.8, y: -1, z: 11.5, width: 3.0 },
      { kind: "glow_mushrooms", x: 7.5, y: 0, z: 12.2 },
      { kind: "glow_crystals", x: 15.2, y: 0, z: 11.8 },
      { kind: "jungle_palms", x: 2.4, y: 0, z: 13.8 }
    );
    rawPortals.push(
      { lx: 4, lz: baseD - 1, dx: 0, dz: 1, localY: 0 },
      { lx: 6, lz: 0, dx: 0, dz: -1, localY: 1 },
      { lx: baseW - 1, lz: 4, dx: 1, dz: 0, localY: 1 }
    );
  } else if (type === "ornate_lab_observatory") {
    const cx0 = baseW >> 1, cz0 = baseD >> 1;
    const obsCx = cx0 - 0.5, obsCz = cz0 - 0.5;
    for (let z = 3; z <= 14; z++) {
      for (let x = 3; x <= 16; x++) {
        const isDais = Math.hypot(x - cx0, z - cz0) <= 2.4;
        put(x, 0, z, { terrain: isDais ? "marble_filigree" : "ivory_lab_floor", colorOverride: isDais ? 0xd9ae47 : 0xe9e2d2 });
      }
    }
    for (let z = 4; z <= 12; z++) for (let x = 15; x <= 17; x++) put(x, 1, z, { terrain: "mezzanine_catwalk", colorOverride: 0xd8cfc0, parapetOnly: true });
    rawStairs.push({ x0: 14.5, y0: 0, z0: 12.2, x1: 16.0, y1: 1, z1: 9.2, width: 1.7, steps: 8, tread: 0xebe4d4, trim: 0xd9ae47 });
    for (let z = 3; z <= 14; z++) {
      for (let x = 4; x <= 15; x++) {
        if (Math.hypot(x - obsCx, z - obsCz) <= 4.3) put(x, 2, z, { terrain: "observatory_deck", colorOverride: 0xf1ece1, parapetOnly: true });
      }
    }
    for (let z = 0; z <= 5; z++) for (let x = 4; x <= 7; x++) put(x, 2, z, { terrain: "observatory_deck", colorOverride: 0xebe4d4, parapetOnly: true });
    for (let x = 16; x <= baseW - 1; x++) put(x, 0, 13, { colorOverride: 0xe9e2d2 });
    for (let x = 0; x <= 3; x++) put(x, 0, 8, { colorOverride: 0xe9e2d2 });
    put(12, 2, 11, { l1: { kind: "rope_anchor", name: "Rappel Piton & Rope (Y=+2 ↔ Y=0)", detail: "Sole physical descent from Observatory" } });
    put(12, 0, 11, { l0: { name: "Rappel Rope Landing Ring", color: 0xfbbf24, desc: "Rope descent landing pad" }, l1: { kind: "rope_anchor", name: "Rope Landing (Y=0 ↔ Y=+2)", detail: "Climb back to Observatory" } });
    rawProps.push(
      { kind: "observatory_dome", x: obsCx, y: 2, z: obsCz, radius: 8.0 },
      { kind: "grand_telescope", x: obsCx, y: 2, z: obsCz - 0.8 },
      { kind: "alchemical_reactor", x: obsCx, y: 0, z: obsCz },
      { kind: "alchemical_vat_emerald", x: 5.0, y: 0, z: 4.5 },
      { kind: "alchemical_vat_amber", x: 7.0, y: 0, z: 4.5 },
      { kind: "distillery_bench", x: 10.2, y: 0, z: 4.4, yaw: 0 },
      { kind: "ornate_bookshelf", x: 3.4, y: 0, z: 8.5, yaw: Math.PI * 0.5 },
      { kind: "rope_anchor", x: 12.0, y: 2, z: 11.0 }
    );
    rawPortals.push(
      { lx: 5, lz: 0, dx: 0, dz: -1, localY: 2 },
      { lx: baseW - 1, lz: 13, dx: 1, dz: 0, localY: 0 },
      { lx: 0, lz: 8, dx: -1, dz: 0, localY: 0 }
    );
  } else if (type === "astral_waterfall_sanctum") {
    const cx0 = baseW >> 1, cz0 = baseD >> 1;
    for (let z = 1; z < baseD - 1; z++) {
      for (let x = 1; x < baseW - 1; x++) {
        const dist = Math.hypot(x - cx0, z - cz0);
        if (dist <= 3.4) {
          put(x, 0, z, {
            terrain: "sanctum_dais",
            colorOverride: dist <= 1.8 ? 0x38bdf8 : 0x64748b,
            parapetOnly: true,
            l0: dist <= 2.2 ? { name: "Astral Rune Conduit Ring", color: 0x38bdf8, desc: "Glowing cyan & blue astral runes" } : null
          });
        }
      }
    }
    for (let x = 4; x <= 8; x++) { put(x, 0, cz0, { colorOverride: 0x5c6475, parapetOnly: true }); put(x, 0, cz0 - 1, { colorOverride: 0x5c6475, parapetOnly: true }); }
    for (let x = 15; x <= 19; x++) { put(x, 0, cz0, { colorOverride: 0x5c6475, parapetOnly: true }); put(x, 0, cz0 - 1, { colorOverride: 0x5c6475, parapetOnly: true }); }
    for (let z = 4; z <= 7; z++) { put(cx0, 0, z, { colorOverride: 0x5c6475, parapetOnly: true }); put(cx0 - 1, 0, z, { colorOverride: 0x5c6475, parapetOnly: true }); }
    for (let z = 14; z <= baseD - 1; z++) { put(cx0, 0, z, { colorOverride: 0x5c6475, parapetOnly: true }); put(cx0 - 1, 0, z, { colorOverride: 0x5c6475, parapetOnly: true }); }
    for (let z = 0; z <= 6; z++) for (let x = 2; x <= 6; x++) put(x, 2, z, { terrain: "ashlar_terrace", colorOverride: 0x6b7280 });
    for (let z = 11; z <= 17; z++) for (let x = 2; x <= 5; x++) put(x, 1, z, { terrain: "ashlar_gallery", colorOverride: 0x5a6270, parapetOnly: true });
    for (let x = 9; x <= 23; x++) for (let z = 2; z <= 4; z++) put(x, 1, z, { colorOverride: 0x5a6270, parapetOnly: true });
    for (let z = 5; z <= 15; z++) for (let x = 19; x <= baseW - 1; x++) put(x, 1, z, { colorOverride: 0x5a6270, parapetOnly: true });
    for (let z = 13; z <= 18; z++) for (let x = 15; x <= baseW - 1; x++) put(x, -1, z, { colorOverride: 0x3b4454, parapetOnly: true });
    for (let z = 7; z <= 19; z++) {
      for (let x = 7; x <= 17; x++) {
        const isRiverBridge = (z >= 13 && z <= 14 && x >= 10 && x <= 14);
        if (isRiverBridge) put(x, -2, z, { terrain: "stone_bridge", colorOverride: 0x4b5563, parapetOnly: true });
        else if (Math.hypot(x - cx0, z - cz0) > 3.6) put(x, -2, z, { terrain: "sunken_basin", colorOverride: 0x0e7490, l0: { name: "Turquoise River", color: 0x22d3ee, desc: "Fed by cascading waterfalls" } });
      }
    }
    rawBridges.push(
      { x0: 4.5, y0: 0, z0: cz0 - 0.5, x1: 8.6, y1: 0, z1: cz0 - 0.5, width: 3.4 },
      { x0: 15.4, y0: 0, z0: cz0 - 0.5, x1: 19.5, y1: 0, z1: cz0 - 0.5, width: 3.4 },
      { x0: cx0 - 0.5, y0: 0, z0: 4.2, x1: cx0 - 0.5, y1: 0, z1: 7.6, width: 3.2 },
      { x0: cx0 - 0.5, y0: 0, z0: 14.4, x1: cx0 - 0.5, y1: 0, z1: 18.2, width: 3.4 }
    );
    rawStairs.push(
      { x0: 3.8, y0: 2, z0: 6.4, x1: 3.8, y1: 1, z1: 10.8, width: 3.2, steps: 10, tread: 0x5c6475, trim: 0xd9ae47 },
      { x0: 5.2, y0: 1, z0: 13.0, x1: 7.4, y1: 0, z1: 11.5, width: 2.2, steps: 8, tread: 0x525a68, trim: 0x94a3b8 },
      { x0: 18.8, y0: 1, z0: 8.2, x1: 16.5, y1: 0, z1: 10.2, width: 2.2, steps: 8, tread: 0x525a68, trim: 0x94a3b8 },
      { x0: 16.2, y0: 0, z0: 11.5, x1: 16.2, y1: -1, z1: 13.8, width: 2.0, steps: 8, tread: 0x475569, trim: 0x94a3b8 }
    );
    rawProps.push(
      { kind: "hanging_astrolabe", x: cx0 - 0.5, y: 0, z: cz0 - 0.5 },
      { kind: "waterfall", x: 7.8, y: -2, z: 5.2, width: 3.4 },
      { kind: "waterfall", x: 16.8, y: -2, z: 7.5, width: 2.8 }
    );
    rawPortals.push(
      { lx: 4, lz: 0, dx: 0, dz: -1, localY: 2 },
      { lx: baseW - 1, lz: 9, dx: 1, dz: 0, localY: 1 },
      { lx: baseW - 1, lz: 15, dx: 1, dz: 0, localY: -1 },
      { lx: cx0, lz: baseD - 1, dx: 0, dz: 1, localY: 0 }
    );
  } else if (type === "arched_chasm_citadel") {
    for (let z = 2; z <= 17; z++) {
      for (let x = 2; x <= 7; x++) {
        if (z <= 6) put(x, 2, z, { terrain: "ashlar_terrace", colorOverride: 0x687080 });
        if (z >= 6 && z <= 14) put(x, 1, z, { terrain: "ashlar_gallery", colorOverride: 0x586070, parapetOnly: true });
        if (z >= 4 && z <= 16) put(x, 0, z, { terrain: "ashlar_gallery", colorOverride: 0x4b5262, parapetOnly: true });
        if (z >= 8 && z <= 16) put(x, -1, z, { terrain: "crypt_ashlar", colorOverride: 0x383f4d, parapetOnly: true });
      }
      for (let x = 14; x <= 19; x++) {
        if (z <= 6) put(x, 2, z, { terrain: "ashlar_terrace", colorOverride: 0x687080 });
        if (z >= 6 && z <= 14) put(x, 1, z, { terrain: "ashlar_gallery", colorOverride: 0x586070, parapetOnly: true });
        if (z >= 4 && z <= 16) put(x, 0, z, { terrain: "ashlar_gallery", colorOverride: 0x4b5262, parapetOnly: true });
        if (z >= 8 && z <= 16) put(x, -1, z, { terrain: "crypt_ashlar", colorOverride: 0x383f4d, parapetOnly: true });
      }
    }
    for (let x = 8; x <= 13; x++) {
      put(x, 1, 10, { colorOverride: 0x646d7e, parapetOnly: true });
      put(x, 1, 11, { colorOverride: 0x646d7e, parapetOnly: true });
      put(x, 1, 4, { colorOverride: 0x586070, parapetOnly: true });
      put(x, -2, 13, { colorOverride: 0x374151, parapetOnly: true });
    }
    for (let z = 0; z <= 2; z++) { put(4, 2, z, { colorOverride: 0x687080 }); put(17, 2, z, { colorOverride: 0x687080 }); }
    for (let z = 16; z <= baseD - 1; z++) put(16, -1, z, { colorOverride: 0x383f4d });
    for (let x = 0; x <= 2; x++) put(x, 0, 10, { colorOverride: 0x4b5262 });
    rawBridges.push(
      { x0: 7.4, y0: 1, z0: 10.5, x1: 14.6, y1: 1, z1: 10.5, width: 3.6 },
      { x0: 7.4, y0: 1, z0: 4.0, x1: 14.6, y1: 1, z1: 4.0, width: 2.6 },
      { x0: 7.6, y0: -2, z0: 13.0, x1: 14.4, y1: -2, z1: 13.0, width: 2.4 }
    );
    rawStairs.push(
      { x0: 4.2, y0: 2, z0: 6.2, x1: 4.2, y1: 1, z1: 9.2, width: 2.6, steps: 9, tread: 0x5c6475, trim: 0xd9ae47 },
      { x0: 17.2, y0: 2, z0: 6.2, x1: 17.2, y1: 1, z1: 9.2, width: 2.6, steps: 9, tread: 0x5c6475, trim: 0xd9ae47 },
      { x0: 5.5, y0: 1, z0: 12.0, x1: 5.5, y1: 0, z1: 14.2, width: 1.8, steps: 7, tread: 0x4b5262, trim: 0x94a3b8 },
      { x0: 16.5, y0: 0, z0: 11.0, x1: 16.5, y1: -1, z1: 13.5, width: 1.8, steps: 7, tread: 0x383f4d, trim: 0x94a3b8 }
    );
    rawProps.push({ kind: "portcullis", x: 5.5, y: -1, z: 12.0 });
    rawPortals.push(
      { lx: 4, lz: 0, dx: 0, dz: -1, localY: 2 },
      { lx: 17, lz: 0, dx: 0, dz: -1, localY: 2 },
      { lx: 16, lz: baseD - 1, dx: 0, dz: 1, localY: -1 },
      { lx: 0, lz: 10, dx: -1, dz: 0, localY: 0 }
    );
  } else if (type === "spanners_vertical_connectors") {
    for (let z = 0; z <= 6; z++) for (let x = 2; x <= 6; x++) put(x, 1, z, { colorOverride: 0x6b7485, parapetOnly: true });
    for (let z = 0; z <= 5; z++) for (let x = 13; x <= 15; x++) put(x, 1, z, { colorOverride: 0x6b7485, parapetOnly: true });
    for (let z = 10; z <= 13; z++) for (let x = 0; x <= 8; x++) put(x, 0, z, { colorOverride: 0x565f6e });
    for (let z = 9; z <= baseD - 1; z++) for (let x = 11; x <= 15; x++) put(x, -1, z, { colorOverride: 0x263147, parapetOnly: true });
    rawBridges.push(
      { x0: 6.4, y0: 1, z0: 4.0, x1: 12.6, y1: 1, z1: 4.0, style: "hardlight", width: 2.0 },
      { x0: 5.5, y0: 1, z0: 6.2, x1: 9.8, y1: 1, z1: 9.8, style: "bone", width: 2.4 },
      { x0: 3.0, y0: 1, z0: 6.4, x1: 3.0, y1: 1, z1: 10.2, style: "grate", width: 1.9 }
    );
    rawStairs.push({ x0: 6.2, y0: 0, z0: 10.5, x1: 6.2, y1: 1, z1: 6.6, width: 2.0, steps: 9, tread: 0x646e80, trim: 0x94a3b8 });
    rawRamps.push(
      { x0: 3.5, y0: 0, z0: 13.0, x1: 3.5, y1: 1, z1: 9.8, width: 2.2 },
      { x0: 8.4, y0: 0, z0: 11.5, x1: 11.2, y1: -1, z1: 11.5, width: 2.0 }
    );
    rawProps.push(
      { kind: "graviton_lift", x: 14.0, y: 0, z: 10.5 },
      { kind: "hydraulic_lock", x: 11.6, y: 0, z: 9.6 }
    );
    put(14, 0, 10, { l1: { kind: "graviton", name: "Graviton Lift Shaft (Y=-1 ↔ Y=+1)", detail: "Vertical gyroscopic transit shaft" } });
    put(12, 0, 10, { l1: { kind: "hydraulic", name: "Hydraulic Water-Lock (Y=-1 ↔ Y=+1)", detail: "Pressurized flood-lock vertical platform" } });
    put(13, 0, 4, { l1: { kind: "ladder", name: "Spine Wall Ladder (Y=0 ↔ Y=+1)", detail: "Vertical iron wall ladder", dirX: 1, dirZ: 0 } });
    rawPortals.push(
      { lx: 4, lz: 0, dx: 0, dz: -1, localY: 1 },
      { lx: 14, lz: 0, dx: 0, dz: -1, localY: 1 },
      { lx: 13, lz: baseD - 1, dx: 0, dz: 1, localY: -1 },
      { lx: 0, lz: 11, dx: -1, dz: 0, localY: 0 }
    );
  } else if (type === "shoreline_quay_thermal") {
    for (let z = 0; z <= 6; z++) for (let x = 2; x <= 6; x++) put(x, 1, z, { colorOverride: 0x626b7a });
    for (let z = 6; z <= 13; z++) {
      for (let x = 2; x <= 8; x++) put(x, 0, z, { colorOverride: 0x0e7490, l0: { name: "Shallow Cavern Sea Water", color: 0x22d3ee, desc: "Spanned by the Black Ice Bridge" } });
    }
    for (let z = 3; z <= baseD - 1; z++) {
      for (let x = 9; x <= 11; x++) {
        const isStep = (z === 5 || z === 8 || z === 11 || z >= 13) && x === 10;
        put(x, -1, z, { colorOverride: isStep ? 0x3b4252 : 0xea580c, l0: isStep ? null : { name: "Molten Lava Slag Channel", color: 0xff6b2b, desc: "Thermal trench with basalt stepping stones" } });
      }
    }
    for (let z = 2; z <= 13; z++) for (let x = 12; x <= baseW - 1; x++) put(x, 0, z, { colorOverride: 0x6b7485, parapetOnly: true });
    rawStairs.push(
      { x0: 4.5, y0: 1, z0: 6.2, x1: 4.5, y1: 0, z1: 8.2, width: 2.2, steps: 7, tread: 0x5c6475, trim: 0x94a3b8 },
      { x0: 12.2, y0: 0, z0: 11.5, x1: 10.2, y1: -1, z1: 11.5, width: 1.8, steps: 6, tread: 0x4b5563, trim: 0xf97316 }
    );
    rawBridges.push({ x0: 3.4, y0: 0, z0: 10.5, x1: 9.2, y1: 0, z1: 9.5, style: "black_ice", width: 2.3 });
    rawProps.push(
      { kind: "wooden_dock", x: 6.2, y: 0, z: 7.4 },
      { kind: "steam_plume", x: 10.0, y: -1, z: 5.0 },
      { kind: "steam_plume", x: 10.0, y: -1, z: 11.0 }
    );
    rawPortals.push(
      { lx: 4, lz: 0, dx: 0, dz: -1, localY: 1 },
      { lx: baseW - 1, lz: 5, dx: 1, dz: 0, localY: 0 },
      { lx: 10, lz: baseD - 1, dx: 0, dz: 1, localY: -1 }
    );
  }

  // Rotate coordinates by rot (0..3) so corner pieces snap onto any incoming direction!
  const rotPt = (x, z) => rot === 1 ? [baseD - 1 - z, x] : rot === 2 ? [baseW - 1 - x, baseD - 1 - z] : rot === 3 ? [z, baseW - 1 - x] : [x, z];
  const rotPtF = (x, z) => rot === 1 ? [baseD - 1 - z, x] : rot === 2 ? [baseW - 1 - x, baseD - 1 - z] : rot === 3 ? [z, baseW - 1 - x] : [x, z];
  const rotDir = (dx, dz) => rot === 1 ? [-dz, dx] : rot === 2 ? [-dx, -dz] : rot === 3 ? [dz, -dx] : [dx, dz];
  const w = (rot % 2 === 1) ? baseD : baseW;
  const h = (rot % 2 === 1) ? baseW : baseD;

  const mask = new Uint8Array(w * h);
  const localElev = new Int8Array(w * h);
  const multiCells = [];
  const hazMap = new Map();

  for (const c of rawCells.values()) {
    const [rx, rz] = rotPt(c.x, c.z);
    if (rx < 0 || rz < 0 || rx >= w || rz >= h) continue;
    mask[rz * w + rx] = 1;
    localElev[rz * w + rx] = c.y;
    const cellObj = { lx: rx, ly: c.y, lz: rz, terrain: c.terrain, colorOverride: c.colorOverride, l0: c.l0, l1: c.l1, l2: c.l2, parapetOnly: c.parapetOnly };
    if (cellObj.l1 && cellObj.l1.dirX !== undefined) {
      const [rdx, rdz] = rotDir(cellObj.l1.dirX, cellObj.l1.dirZ);
      cellObj.l1 = { ...cellObj.l1, dirX: rdx, dirZ: rdz };
    }
    multiCells.push(cellObj);
    if (c.l0) hazMap.set(`${rx},${rz}`, c.l0);
  }

  const hubPortals = [];
  for (const p of rawPortals) {
    const [lx, lz] = rotPt(p.lx, p.lz);
    const [dx, dz] = rotDir(p.dx, p.dz);
    const ix = lx - dx, iz = lz - dz;
    mask[lz * w + lx] = 1;
    mask[iz * w + ix] = 1;
    if (!multiCells.some(mc => mc.lx === lx && mc.ly === p.localY && mc.lz === lz)) {
      multiCells.push({ lx, ly: p.localY, lz, terrain: "room_floor", colorOverride: null, l0: null, l1: null, l2: null, parapetOnly: p.localY > 0 });
    }
    if (!multiCells.some(mc => mc.lx === ix && mc.ly === p.localY && mc.lz === iz)) {
      multiCells.push({ lx: ix, ly: p.localY, lz: iz, terrain: "room_floor", colorOverride: null, l0: null, l1: null, l2: null, parapetOnly: p.localY > 0 });
    }
    const edge = dx < 0 ? "W" : dx > 0 ? "E" : dz < 0 ? "N" : "S";
    hubPortals.push({ edge, off: 0, dx, dz, lx, lz, ix, iz, localY: p.localY });
  }

  const customStairs = rawStairs.map(s => {
    const [sx0, sz0] = rotPtF(s.x0, s.z0);
    const [sx1, sz1] = rotPtF(s.x1, s.z1);
    const out = { ...s, x0: sx0, z0: sz0, x1: sx1, z1: sz1 };
    if (s.cx !== undefined && s.cz !== undefined) {
      const [scx, scz] = rotPtF(s.cx, s.cz);
      out.cx = scx;
      out.cz = scz;
    }
    return out;
  });
  const customBridges = rawBridges.map(b => {
    const [bx0, bz0] = rotPtF(b.x0, b.z0);
    const [bx1, bz1] = rotPtF(b.x1, b.z1);
    return { ...b, x0: bx0, z0: bz0, x1: bx1, z1: bz1 };
  });
  const customRamps = rawRamps.map(rm => {
    const [rx0, rz0] = rotPtF(rm.x0, rm.z0);
    const [rx1, rz1] = rotPtF(rm.x1, rm.z1);
    return { ...rm, x0: rx0, z0: rz0, x1: rx1, z1: rz1 };
  });
  const customProps = rawProps.map(pr => {
    const [px, pz] = rotPtF(pr.x, pr.z);
    const out = { ...pr, x: px, z: pz };
    if (out.yaw !== undefined) out.yaw += rot * Math.PI * 0.5;
    return out;
  });

  let localMinY = 0, localMaxY = 0;
  for (const mc of multiCells) {
    if (mc.ly < localMinY) localMinY = mc.ly;
    if (mc.ly > localMaxY) localMaxY = mc.ly;
  }

  return {
    type, w, h, shape: "rect", lRot: rot, armW: 4, cx: w >> 1, cy: h >> 1,
    mask, localElev, hazMap, innerWallSet: new Set(), barrierSet: new Set(),
    localMinY, localMaxY, isMultiPlaneHub: true, multiCells, hubPortals, customStairs, customBridges, customRamps, customProps
  };
}


function computeShowcasePortals(type, w, h, z, elev, isOct, isL, armW, mode) {
  const cx = w >> 1, cz = h >> 1;
  const I = (x, y) => y * w + x;
  const cham = Math.floor(Math.min(w, h) * 0.22);

  // Helper to clamp an interior walkable anchor near a wall/corner and assign elevation
  const makePortal = (id, role, edge, x, y, targetElev, yaw, label) => {
    const px = Math.max(1, Math.min(w - 2, x));
    const py = Math.max(1, Math.min(h - 2, y));
    return { id, role, edge, x: px, y: py, elev: targetElev, yaw, label };
  };

  if (mode === "low_to_high1") {
    return [
      makePortal("in_s", "ingress", "S", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "N", Math.max(2, cx - 2), 1, 1, Math.PI, "EXIT · Y=+1")
    ];
  }
  if (mode === "low_to_high2") {
    return [
      makePortal("in_s", "ingress", "S", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "N", Math.min(w - 3, cx + 2), 1, 2, Math.PI, "EXIT · Y=+2")
    ];
  }
  if (mode === "diag_corners") {
    const off = isOct ? Math.max(2, Math.floor(cham * 0.65) + 1) : 2;
    return [
      makePortal("in_sw", "ingress", "SW", off, h - 1 - off, 0, Math.PI * 0.25, "ENTRY (SW) · Y=0"),
      makePortal("out_ne", "egress", "NE", w - 1 - off, off, 1, -Math.PI * 0.75, "EXIT (NE) · Y=+1")
    ];
  }
  if (mode === "high_to_low") {
    return [
      makePortal("in_n", "ingress", "N", cx, 1, 1, Math.PI, "ENTRY · Y=+1"),
      makePortal("out_s", "egress", "S", cx, h - 2, -1, 0, "EXIT · Y=-1")
    ];
  }
  if (mode === "custom") {
    const posKey = scEl("scExitPos") ? scEl("scExitPos").value : "N_center";
    const eElev = scEl("scExitElev") ? parseInt(scEl("scExitElev").value, 10) : 1;
    let ex = cx, ey = 1, yaw = Math.PI, edge = "N";
    if (posKey === "N_left") { ex = Math.max(2, cx - 3); ey = 1; yaw = Math.PI; edge = "NW-Bay"; }
    else if (posKey === "N_right") { ex = Math.min(w - 3, cx + 3); ey = 1; yaw = Math.PI; edge = "NE-Bay"; }
    else if (posKey === "E_high") { ex = w - 2; ey = Math.max(2, cz - 2); yaw = -Math.PI * 0.5; edge = "E-Gallery"; }
    else if (posKey === "W_high") { ex = 1; ey = Math.max(2, cz - 2); yaw = Math.PI * 0.5; edge = "W-Gallery"; }
    else if (posKey === "NE_corner") { const o = isOct ? Math.max(2, Math.floor(cham * 0.65) + 1) : 2; ex = w - 1 - o; ey = o; yaw = -Math.PI * 0.75; edge = "NE-45°"; }
    else if (posKey === "NW_corner") { const o = isOct ? Math.max(2, Math.floor(cham * 0.65) + 1) : 2; ex = o; ey = o; yaw = Math.PI * 0.75; edge = "NW-45°"; }
    return [
      makePortal("in_s", "ingress", "S", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_custom", "egress", edge, ex, ey, eElev, yaw, `EXIT (${edge}) · Y=${eElev >= 0 ? "+" + eElev : eElev}`)
    ];
  }

  // Archetype-Specific Multi-Plane & Non-Cardinal Portal Presets
  if (isL) {
    return [
      makePortal("in_l_top", "ingress", "N-Arm", 1 + (armW >> 1), 1, 0, Math.PI, "ENTRY · Y=0"),
      makePortal("out_l_east", "egress", "E-Arm", w - 2, h - 1 - (armW >> 1), type === "l_keep" ? 1 : 0, -Math.PI * 0.5, type === "l_keep" ? "EXIT · Y=+1" : "EXIT · Y=0")
    ];
  }
  if (type === "sim_atrium") {
    return [
      makePortal("in_s", "ingress", "S-Basin", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "N-Gallery", cx, 1, 1, Math.PI, "EXIT · Y=+1")
    ];
  }
  if (type === "sim_mezzanine") {
    return [
      makePortal("in_n", "ingress", "N-Mezzanine", cx, 1, 1, Math.PI, "ENTRY · Y=+1"),
      makePortal("out_s", "egress", "S-Ground", cx, h - 2, 0, 0, "EXIT · Y=0")
    ];
  }
  if (type === "sim_amphitheater") {
    return [
      makePortal("in_s", "ingress", "S-Rim", cx, h - 2, 1, 0, "ENTRY · Y=+1"),
      makePortal("out_n", "egress", "N-Rim", cx, 1, 1, Math.PI, "EXIT · Y=+1")
    ];
  }
  if (type === "sim_helical") {
    return [
      makePortal("in_n", "ingress", "N-Upper", cx, 1, 1, Math.PI, "ENTRY · Y=+1"),
      makePortal("out_s", "egress", "S-Lower", cx, h - 2, 0, 0, "EXIT · Y=0")
    ];
  }
  if (type === "sim_observatory") {
    return [
      makePortal("in_sw", "ingress", "SW-Deck", 2, h - 3, 1, Math.PI * 0.25, "ENTRY (SW) · Y=+1"),
      makePortal("warp_a", "warp", "W-Node", 3, 3, 1, Math.PI * 0.25, "WARP NODE A · Y=+1"),
      makePortal("warp_b", "warp", "E-Node", w - 4, h - 4, 1, -Math.PI * 0.75, "WARP NODE B · Y=+1"),
      makePortal("out_ne", "egress", "NE-Deck", w - 3, 2, 1, -Math.PI * 0.75, "EXIT (NE) · Y=+1")
    ];
  }
  if (type === "sim_ziggurat" || type === "ziggurat") {
    return [
      makePortal("in_s", "ingress", "S-Court", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "N-Court", cx, 1, 0, Math.PI, "EXIT · Y=0")
    ];
  }
  if (type === "sim_siphonchamber") {
    return [
      makePortal("in_s", "ingress", "S-Foyer", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n_crypt", "egress", "N-Crypt", cx, 1, -1, Math.PI, "EXIT (Crypt) · Y=-1")
    ];
  }
  if (type === "sim_cantilever") {
    return [
      makePortal("in_s_hall", "ingress", "S-Hall", cx, h - 2, 0, 0, "ENTRY (Hall) · Y=0"),
      makePortal("out_n_overlook", "egress", "N-Overlook", cx, 1, 2, Math.PI, "EXIT (Overlook) · Y=+2"),
      makePortal("out_w_gal", "egress", "W-Gallery", 1, 3, 1, Math.PI * 0.5, "EXIT (Gallery) · Y=+1")
    ];
  }
  if (type === "sim_guardroom") {
    return [
      makePortal("in_s", "ingress", "S-Gate", cx, h - 2, 0, 0, "ENTRY (Lower) · Y=0"),
      makePortal("out_n", "egress", "N-Gate", cx, 1, 0, Math.PI, "EXIT (Lower) · Y=0"),
      makePortal("out_w_upper", "egress", "W-Walkway", 1, 2, 1, Math.PI * 0.5, "EXIT (Upper) · Y=+1")
    ];
  }
  if (type === "sim_prisoncitadel") {
    return [
      makePortal("in_atrium", "ingress", "S-Atrium", cx, h - 2, 1, 0, "ENTRY (Gate) · Y=+1"),
      makePortal("out_w_cells", "egress", "NW-Cells", 2, 2, 2, Math.PI * 0.75, "EXIT (W-Block L3) · Y=+2"),
      makePortal("out_e_cells", "egress", "NE-Cells", w - 3, 2, 2, -Math.PI * 0.75, "EXIT (E-Block L3) · Y=+2")
    ];
  }
  if (type === "sim_gargoyle") {
    return [
      makePortal("in_court", "ingress", "SW-Yard", 2, h - 2, 0, Math.PI * 0.25, "ENTRY (Yard) · Y=0"),
      makePortal("out_sniper", "egress", "NW-Balcony", 2, 2, 2, Math.PI * 0.75, "EXIT (Balcony) · Y=+2"),
      makePortal("out_sanctum", "egress", "SE-Sanctum", w - 2, h - 2, 2, -Math.PI * 0.25, "EXIT (Sanctum) · Y=+2")
    ];
  }
  if (type === "sim_citadel") {
    return [
      makePortal("in_court", "ingress", "S-Plaza", cx, h - 2, 1, 0, "ENTRY (Plaza) · Y=+1"),
      makePortal("out_tower", "egress", "NE-Tower", w - 3, 2, 2, -Math.PI * 0.75, "EXIT (Tower) · Y=+2"),
      makePortal("out_crypt", "egress", "SW-Crypt", 2, h - 3, -1, Math.PI * 0.25, "EXIT (Crypt) · Y=-1")
    ];
  }
  if (type === "sim_pillarhall") {
    return [
      makePortal("in_hall", "ingress", "NW-Hall", 2, 1, 0, Math.PI, "ENTRY (Pillar Hall) · Y=0"),
      makePortal("out_refinery", "egress", "SE-Refinery", w - 3, h - 2, -1, 0, "EXIT (Refinery) · Y=-1")
    ];
  }
  if (type === "puz_hydro_dynamo") {
    return [
      makePortal("in_s", "ingress", "S-Plaza", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "NE-Lock", w - 3, 1, 1, Math.PI, "EXIT [LOCKED] · Y=+1")
    ];
  }
  if (type === "puz_thermal_crucible") {
    const off = Math.max(2, Math.floor(cham * 0.65) + 1);
    return [
      makePortal("in_s", "ingress", "S-Nave", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "N-Altar", cx, Math.max(1, off - 1), 2, Math.PI, "EXIT [LOCKED] · Y=+2")
    ];
  }
  if (type === "puz_prismatic_sanctum") {
    return [
      makePortal("in_s", "ingress", "S-Nave", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "N-Spire", cx, 1, 4, Math.PI, "EXIT [LOCKED] · Y=+4")
    ];
  }
  if (type === "puz_mirror_observatory") {
    return [
      makePortal("in_s", "ingress", "S-Atrium", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "N-Lens-Spire", cx, 1, 3, Math.PI, "EXIT [LOCKED] · Y=+3")
    ];
  }
  if (type === "puz_rotating_x_bridge") {
    return [
      makePortal("in_s", "ingress", "S-Dock", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "N-Lift-Deck", cx, 1, 2, Math.PI, "EXIT [LOCKED] · Y=+2")
    ];
  }
  if (type === "puz_siphon_vault") {
    return [
      makePortal("in_s", "ingress", "S-Vault", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "N-Treasury", cx, 1, 2, Math.PI, "EXIT [LOCKED] · Y=+2")
    ];
  }
  if (type === "puz_powder_warp_spire") {
    return [
      makePortal("in_s", "ingress", "S-Bunker", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_n", "egress", "N-Spire", cx, 1, 4, Math.PI, "EXIT [LOCKED] · Y=+4")
    ];
  }
  if (type === "twin_balcony" || type === "hangar_bay") {
    return [
      makePortal("in_s", "ingress", "S-Floor", cx, h - 2, 0, 0, "ENTRY · Y=0"),
      makePortal("out_w_cat", "egress", "W-Catwalk", 2, 1, 1, Math.PI, "EXIT (W-Catwalk) · Y=+1"),
      makePortal("out_e_cat", "egress", "E-Catwalk", w - 3, 1, 1, Math.PI, "EXIT (E-Catwalk) · Y=+1")
    ];
  }
  if (isOct) {
    const off = Math.max(2, Math.floor(cham * 0.65) + 1);
    const neE = elev[I(w - 1 - off, off)] || 0;
    return [
      makePortal("in_s", "ingress", "S", cx, h - 2, elev[I(cx, h - 2)] || 0, 0, "ENTRY · Y=0"),
      makePortal("out_ne_45", "egress", "NE-45°", w - 1 - off, off, neE, -Math.PI * 0.75, `EXIT (NE 45°) · Y=${neE >= 0 ? "+" + neE : neE}`)
    ];
  }

  const inE = elev[I(cx, h - 2)] || 0;
  const outE = elev[I(cx, 1)] || 0;
  return [
    makePortal("in_s", "ingress", "S", cx, h - 2, inE, 0, `ENTRY · Y=${inE >= 0 ? "+" + inE : inE}`),
    makePortal("out_n", "egress", "N", cx, 1, outE, Math.PI, `EXIT · Y=${outE >= 0 ? "+" + outE : outE}`)
  ];
}

// Ensures every elevated or sunken portal has an internal stepped staircase / ramp / ladder to the main floor
function solveInternalPortalConnectivity(portals, w, h, z, elev, items, use) {
  const I = (x, y) => y * w + x;
  const cx = w >> 1, cz = h >> 1;

  for (const p of portals) {
    if (z[I(p.x, p.y)] === 6 || z[I(p.x, p.y)] === 1) {
      z[I(p.x, p.y)] = 2;
    }
    elev[I(p.x, p.y)] = p.elev;
    z[I(p.x, p.y)] = 2;

    // Carve a 1-tile landing pad at the portal's exact elevation and step down/up toward room interior
    const stepX = Math.sign(cx - p.x);
    const stepY = Math.sign(cz - p.y);
    let tx = p.x, ty = p.y;
    let curE = p.elev;

    const lx = Math.max(1, Math.min(w - 2, tx + stepX));
    const ly = Math.max(1, Math.min(h - 2, ty + stepY));
    if (z[I(lx, ly)] !== 6 && z[I(lx, ly)] !== 1) {
      elev[I(lx, ly)] = curE;
      z[I(lx, ly)] = 2;
    }

    // Stepped transition stairs bridging |curE| tiers toward interior floor (Y=0)
    // buildTransitionStairMesh ascends from -Z (lowY) toward +Z (highY) at yaw=0.
    // Therefore yaw must always point from the LOWER tile toward the HIGHER tile!
    let guard = 0;
    tx = lx; ty = ly;
    while (curE !== 0 && guard < 10) {
      guard++;
      const prevX = tx, prevY = ty;
      const moveX = Math.abs(cx - tx) >= Math.abs(cz - ty) ? Math.sign(cx - tx) : 0;
      const moveY = Math.abs(cz - ty) > Math.abs(cx - tx) ? Math.sign(cz - ty) : 0;
      const nx = Math.max(1, Math.min(w - 2, tx + moveX));
      const ny = Math.max(1, Math.min(h - 2, ty + moveY));
      if (nx === prevX && ny === prevY) break;
      tx = nx; ty = ny;
      if (z[I(tx, ty)] === 6 || z[I(tx, ty)] === 1) continue;

      const nextE = curE > 0 ? curE - 1 : curE + 1;
      const lowE = Math.min(curE, nextE);
      const highE = Math.max(curE, nextE);
      // Vector from lower tile -> higher tile:
      // If curE > nextE (descending into room), higher is (prevX, prevY) and lower is (tx, ty) -> vec = (prevX - tx, prevY - ty)
      // If curE < nextE (ascending from sunken -1 into room), lower is (prevX, prevY) and higher is (tx, ty) -> vec = (tx - prevX, ty - prevY)
      const upVecX = curE > nextE ? (prevX - tx) : (tx - prevX);
      const upVecY = curE > nextE ? (prevY - ty) : (ty - prevY);
      const yaw = Math.atan2(upVecX, upVecY);

      items.push({
        k: "portal_stair",
        n: `Transition Staircase (Y=${lowE} ↔ Y=${highE})`,
        d: "Connects elevated/sunken portal threshold to room floor",
        x: tx, y: ty, s: 1, r: "elev",
        fromElev: lowE, toElev: highE, yaw
      });
      use("elev");
      elev[I(tx, ty)] = lowE;
      z[I(tx, ty)] = 2;
      curE = nextE;
    }
  }
}


function buildShowcasePuzzleSpec(type, w, h, z, elev, portals, items, occ, use, seed) {
  const cx = w >> 1, cz = h >> 1;
  const clampX = x => Math.max(2, Math.min(w - 3, Math.round(x)));
  const clampY = y => Math.max(3, Math.min(h - 4, Math.round(y)));
  const components = [];
  const rules = [];
  const interactions = [];
  const clues = [];
  const channels = [];
  const trapLanes = [];
  const solutionSteps = [];
  const initialFacts = {};
  let dynamicBridge = null;
  let initialCratePos = null;
  let siphonDrain = null;
  let initialKegPos = null;
  const warpPairs = [];

  const reg = (id, modId, name, gx, gy, opts = {}) => {
    const mod = PUZZLE_MODULE_REGISTRY[modId];
    const x = clampX(gx), y = clampY(gy);
    const comp = {
      id, modId, spKind: mod.spKind, category: mod.category, name,
      x, y, ly: opts.ly !== undefined ? opts.ly : elev[y * w + x],
      factKey: opts.factKey || `${id}.active`,
      dirFact: opts.dirFact || null,
      order: opts.order || null,
      color: opts.color || null,
      hint: opts.hint || ""
    };
    if (opts.initialActive) initialFacts[comp.factKey] = true;
    components.push(comp);
    occ.add(y * w + x);
    return comp;
  };
  const addClue = (gx, gy, color, text) => {
    const x = clampX(gx), y = clampY(gy);
    clues.push({ x, y, ly: elev[y * w + x], color, text });
    use("puz_clue");
  };
  const addStep = (compId, verb, doneFact) => solutionSteps.push({ compId, verb, doneFact });

  if (type === "puz_hydro_dynamo") {
    const res = reg("res", "reservoir", "Upper Spring Reservoir", 3, h - 4, { ly: 2, initialActive: true, hint: "Y=+2 spring headwater feeding downhill aqueduct" });
    const val = reg("valve", "valve", "Floodgate Valve", 5, h - 5, { ly: 1, factKey: "valve.open", hint: "Open at Y=+1 to flood Y=-1 wheel & Y=-2 sump" });
    const whl = reg("wheel", "waterwheel", "Aqueduct Waterwheel", 4, cz, { ly: -1, factKey: "wheel.spinning", hint: "Y=-1 raceway wheel (or hit with Water Bolt)" });
    const gen = reg("gen", "generator", "Dynamo Sump Turbine", 4, 4, { ly: -2, factKey: "gen.powered", hint: "Y=-2 deep sump dynamo turbine" });
    const pyl = reg("pylon", "crystal_chain", "Northeast Conduit Pylon", w - 4, 5, { ly: 1, factKey: "pylon.charged", hint: "Y=+1 pylon (power via Dynamo or Lightning Arc)" });
    const gate = reg("exit_gate", "exit_gate", "Sluice Gate Seal", w - 3, 3, { ly: 1, factKey: "exit.open", hint: "Unlocks NE Y=+1 Exit Gate" });

    channels.push({ fact: "valve.open", pts: [[res.x, res.y], [val.x, val.y], [whl.x, whl.y], [gen.x, gen.y]] });
    addClue(whl.x + 1, whl.y, 0x06b6d4, "Wet moss cascades 5 planes (+2 → -2) down to Dynamo Sump");
    addClue(pyl.x - 1, pyl.y, 0x22d3ee, "Copper ley-line climbing up to NE Y=+1 Pylon");

    rules.push({ id: "wheel.spinning", kind: "live", expr: "valve.open" });
    rules.push({ id: "gen.powered", kind: "live", expr: "wheel.spinning" });
    rules.push({ id: "exit.open", kind: "latch", expr: "pylon.charged" });

    interactions.push(
      { compId: val.id, verb: "Turn Floodgate Valve", effect: { kind: "set", fact: "valve.open", value: true }, doneFact: "valve.open" },
      { compId: pyl.id, verb: "Channel Dynamo Power", condition: "gen.powered", effect: { kind: "set", fact: "pylon.charged", value: true }, doneFact: "pylon.charged" },
      { compId: pyl.id, verb: "Arc Lightning (Shortcut)", capRequired: "lightning", shortcut: true, effect: { kind: "set", fact: "pylon.charged", value: true }, doneFact: "pylon.charged" }
    );
    addStep(val.id, "Turn Floodgate Valve", "valve.open");
    addStep(pyl.id, "Channel Dynamo Power", "pylon.charged");
    use("puz_flow"); use("set");
  } else if (type === "puz_rope_chasm") {
    const br = reg("brazier", "brazier", "Watchtower Brazier", w - 4, h - 4, { ly: 2, initialActive: true, factKey: "brazier.lit", hint: "Y=+2 tower brazier — gather Flame or cast Fireball" });
    const rope = reg("rope", "rope_restraint", "Winch Rope Restraint", 3, cz + 3, { ly: 1, factKey: "rope.cut", hint: "Y=+1 winch (burn with Fire, or cut with Blade Shot)" });
    const cw = reg("cw", "counterweight", "Chasm Counterweight", 5, cz + 3, { ly: 1, factKey: "cw.dropped", hint: "Drops into Y=-2 chasm to extend bridge" });
    const pl = reg("plate", "pressure_plate", "North Bridge Lock Plate", cx, 4, { ly: 0, factKey: "plate.pressed", hint: "Cross extended bridge (or Wind Gust) to latch Exit" });
    const gate = reg("exit_gate", "exit_gate", "Chasm Portcullis Seal", cx, 3, { ly: 0, factKey: "exit.open", hint: "Unlocks from North Lock Plate" });

    dynamicBridge = { fact: "cw.dropped", x0: cx - 1, x1: cx + 1, y0: cz - 1, y1: cz + 1, elev: 0 };
    addClue(rope.x + 1, rope.y, 0xf97316, "Charred rope fibers leading up to SE Y=+2 Watchtower");

    rules.push({ id: "cw.dropped", kind: "latch", expr: "rope.cut" });
    rules.push({ id: "exit.open", kind: "latch", expr: "plate.pressed" });

    interactions.push(
      { compId: br.id, verb: "Take Torch Flame", effect: { kind: "give", item: "flame", fact: "has.flame" }, doneFact: "has.flame" },
      { compId: rope.id, verb: "Burn Rope with Flame", requiredHeld: "flame", effect: { kind: "set", fact: "rope.cut", value: true }, doneFact: "rope.cut" },
      { compId: rope.id, verb: "Cut Rope with Blade (Shortcut)", capRequired: "blade", shortcut: true, effect: { kind: "set", fact: "rope.cut", value: true }, doneFact: "rope.cut" },
      { compId: pl.id, verb: "Cross Bridge & Step Plate", condition: "cw.dropped", effect: { kind: "set", fact: "plate.pressed", value: true }, doneFact: "plate.pressed" }
    );
    addStep(br.id, "Take Torch Flame", "has.flame");
    addStep(rope.id, "Burn Rope with Flame", "rope.cut");
    addStep(pl.id, "Cross Bridge & Step Plate", "plate.pressed");
    use("set"); use("haz");
  } else if (type === "puz_thermal_crucible") {
    const br = reg("brazier", "brazier", "Furnace Ignition Brazier", cx, h - 5, { ly: 0, initialActive: true, factKey: "brazier.lit", hint: "Central Y=0 hearth — take Ember Torch or cast Fireball" });
    const iceW = reg("ice_w", "ice_barrier", "West Frost Seal", 4, cz, { ly: 1, factKey: "ice_w.melted", hint: "Y=+1 seal (melt with Fireball / Torch or shatter with Blade)" });
    const iceE = reg("ice_e", "ice_barrier", "East Key Vault Ice", w - 5, cz, { ly: 1, factKey: "ice_e.melted", hint: "Y=+1 seal guarding Crucible Key Pedestal" });
    const ped = reg("key_ped", "key_pedestal", "Crucible Key Pedestal", w - 3, cz, { ly: 1, factKey: "key.taken", hint: "Accessible on East Y=+1 gallery once ice melts" });
    const altar = reg("altar", "pressure_plate", "High-Altar Key Socket", cx, 4, { ly: 2, factKey: "altar.unlocked", hint: "Y=+2 Overlook Altar — insert Sanctuary Key" });
    const gate = reg("exit_gate", "exit_gate", "Crucible Vault Exit", cx, 3, { ly: 2, factKey: "exit.open", hint: "Requires West Seal melted & Y=+2 Altar active" });

    addClue(iceW.x, iceW.y + 1, 0x38bdf8, "Frost melt grooves descending across 4 thermal planes (-1..+2)");
    rules.push({ id: "exit.open", kind: "latch", expr: ["and", "ice_w.melted", "altar.unlocked"] });

    interactions.push(
      { compId: br.id, verb: "Take Ember Torch", effect: { kind: "give", item: "flame", fact: "has.flame" }, doneFact: "has.flame" },
      { compId: iceW.id, verb: "Melt West Ice (Torch)", requiredHeld: "flame", effect: { kind: "set", fact: "ice_w.melted", value: true }, doneFact: "ice_w.melted" },
      { compId: iceW.id, verb: "Cast Fire Spell (Shortcut)", capRequired: "fire", shortcut: true, effect: { kind: "set", fact: "ice_w.melted", value: true }, doneFact: "ice_w.melted" },
      { compId: iceW.id, verb: "Heavy Smash Ice (Shortcut)", capRequired: "heavy", shortcut: true, effect: { kind: "set", fact: "ice_w.melted", value: true }, doneFact: "ice_w.melted" },
      { compId: iceE.id, verb: "Melt East Ice (Torch)", requiredHeld: "flame", effect: { kind: "set", fact: "ice_e.melted", value: true }, doneFact: "ice_e.melted" },
      { compId: iceE.id, verb: "Cast Fire Spell (Shortcut)", capRequired: "fire", shortcut: true, effect: { kind: "set", fact: "ice_e.melted", value: true }, doneFact: "ice_e.melted" },
      { compId: iceE.id, verb: "Heavy Smash Ice (Shortcut)", capRequired: "heavy", shortcut: true, effect: { kind: "set", fact: "ice_e.melted", value: true }, doneFact: "ice_e.melted" },
      { compId: ped.id, verb: "Take Sanctuary Key", condition: "ice_e.melted", effect: { kind: "give", item: "sanctuary_key", fact: "key.taken" }, doneFact: "key.taken" },
      { compId: altar.id, verb: "Insert Sanctuary Key", requiredHeld: "sanctuary_key", condition: "ice_w.melted", effect: { kind: "set", fact: "altar.unlocked", value: true }, doneFact: "altar.unlocked" }
    );
    addStep(br.id, "Take Ember Torch", "has.flame");
    addStep(iceW.id, "Melt West Ice (Torch)", "ice_w.melted");
    addStep(iceE.id, "Melt East Ice (Torch)", "ice_e.melted");
    addStep(ped.id, "Take Sanctuary Key", "key.taken");
    addStep(altar.id, "Insert Sanctuary Key", "altar.unlocked");
    use("set");
  } else if (type === "puz_crate_plate") {
    const lev = reg("lever", "lever", "Upper Crane Hoist Lever", 3, 5, { ly: 2, factKey: "lever.pulled", hint: "Y=+2 crane gantry (pull or hit with Blade Shot)" });
    const cw = reg("cw", "counterweight", "Alpha Hoist Counterweight", cx - 2, 7, { ly: 0, factKey: "cw.dropped", hint: "Drops onto Alpha Weight Plate" });
    const plA = reg("plateA", "pressure_plate", "Alpha Weight Plate", cx - 2, 5, { ly: 0, factKey: "plateA.pressed", hint: "Weighted by Hoist Counterweight (or Wind Gust)" });
    const cr = reg("crate", "crate", "Ironwood Supply Crate", cx + 2, 7, { ly: 0, factKey: "crate.taken", hint: "Pick up, or push north with Wind Blast onto Beta Plate!" });
    initialCratePos = { x: cr.x, y: cr.y };
    const plB = reg("plateB", "pressure_plate", "Beta Weight Plate", cx + 2, 5, { ly: 0, factKey: "plateB.pressed", hint: "Requires Crate placed or pushed onto plate" });
    const gate = reg("exit_gate", "exit_gate", "Dual-Scale Treasury Seal", cx, 3, { ly: 0, factKey: "exit.open", hint: "Both Alpha & Beta Plates must be weighted" });

    channels.push({ fact: "lever.pulled", pts: [[lev.x, lev.y], [cw.x, cw.y], [plA.x, plA.y]] });
    addClue(plB.x, plB.y + 1, 0x34d399, "Wind-slide groove leading directly from Crate to Beta Plate");

    rules.push({ id: "cw.dropped", kind: "latch", expr: "lever.pulled" });
    rules.push({ id: "plateA.pressed", kind: "latch", expr: "cw.dropped" });
    rules.push({ id: "exit.open", kind: "latch", expr: ["and", "plateA.pressed", "plateB.pressed"] });

    interactions.push(
      { compId: lev.id, verb: "Pull Crane Hoist Lever", effect: { kind: "set", fact: "lever.pulled", value: true }, doneFact: "lever.pulled" },
      { compId: cr.id, verb: "Pick Up Ironwood Crate", effect: { kind: "give", item: "heavy_crate", fact: "crate.taken" }, doneFact: "crate.taken" },
      { compId: plB.id, verb: "Place Crate on Beta Plate", requiredHeld: "heavy_crate", effect: { kind: "set", fact: "plateB.pressed", value: true }, doneFact: "plateB.pressed" }
    );
    addStep(lev.id, "Pull Crane Hoist Lever", "lever.pulled");
    addStep(cr.id, "Pick Up Ironwood Crate", "crate.taken");
    addStep(plB.id, "Place Crate on Beta Plate", "plateB.pressed");
    use("puz_flow"); use("set");
  } else if (type === "puz_trap_bypass") {
    const t1 = reg("trap1", "trap_emitter", "South Arrow Volley Slit", 5, h - 6, { ly: 0, factKey: "trap1.safe", hint: "Y=0 slit — disarmed by West Interlock Lever" });
    const t2 = reg("trap2", "trap_emitter", "Center Pressurized Steam Jet", w - 6, cz, { ly: 0, factKey: "trap2.safe", hint: "Y=0 steam jet — disarmed by Lower Drain Valve (Y=-1)" });
    const t3 = reg("trap3", "trap_emitter", "North Crossfire Emitter", 5, 6, { ly: 0, factKey: "trap3.safe", hint: "Y=0 emitter — disarmed by West Interlock Lever" });
    const lev = reg("lever", "lever", "West Catwalk Interlock Lever", 2, 7, { ly: 2, factKey: "lever.on", hint: "Y=+2 balcony lever (or Blade Shot from range)" });
    const val = reg("valve", "valve", "Sub-Corridor Drain Valve", w - 3, cz + 2, { ly: -1, factKey: "valve.open", hint: "Y=-1 sunken sump valve (or Water Bolt)" });
    const pl = reg("plate", "pressure_plate", "Watchbox Override Plate", 3, 4, { ly: 3, factKey: "override.done", hint: "Y=+3 North Watchbox (requires all 3 traps disarmed)" });
    const gate = reg("exit_gate", "exit_gate", "Gauntlet Bulkhead Gate", cx, 3, { ly: 0, factKey: "exit.open", hint: "Unlocks once Y=+3 Armory Override triggers" });

    trapLanes.push(
      { safeFact: "trap1.safe", x0: 5, x1: w - 6, y: h - 6 },
      { safeFact: "trap2.safe", x0: 5, x1: w - 6, y: cz },
      { safeFact: "trap3.safe", x0: 5, x1: w - 6, y: 6 }
    );
    addClue(lev.x, lev.y - 1, 0x38bdf8, "6-Plane bypass network (-2 trenches → +3 Watchbox)");

    rules.push({ id: "trap1.safe", kind: "live", expr: "lever.on" });
    rules.push({ id: "trap3.safe", kind: "live", expr: "lever.on" });
    rules.push({ id: "trap2.safe", kind: "live", expr: "valve.open" });
    rules.push({ id: "exit.open", kind: "latch", expr: "override.done" });

    interactions.push(
      { compId: lev.id, verb: "Throw Interlock Lever", effect: { kind: "set", fact: "lever.on", value: true }, doneFact: "lever.on" },
      { compId: val.id, verb: "Open Sub-Corridor Valve", effect: { kind: "set", fact: "valve.open", value: true }, doneFact: "valve.open" },
      { compId: pl.id, verb: "Trigger Y=+3 Override Plate", condition: ["and", "trap1.safe", "trap2.safe", "trap3.safe"], effect: { kind: "set", fact: "override.done", value: true }, doneFact: "override.done" }
    );
    addStep(lev.id, "Throw Interlock Lever", "lever.on");
    addStep(val.id, "Open Sub-Corridor Valve", "valve.open");
    addStep(pl.id, "Trigger Y=+3 Override Plate", "override.done");
    use("trap_mech"); use("set");
  } else if (type === "puz_prismatic_sanctum") {
    const res = reg("res", "reservoir", "Cistern Spring", 6, h - 5, { ly: 0, initialActive: true, hint: "Y=0 cistern feed overlooking -1/-2 spillway" });
    const val = reg("valve", "valve", "Cistern Floodgate", 7, cz + 3, { ly: 0, factKey: "valve.open", hint: "Open (or Water Bolt) to flood Y=-2 Abyssal Wheel" });
    const whl = reg("wheel", "waterwheel", "Abyssal Cistern Wheel", 3, cz, { ly: -2, factKey: "wheel.spinning", hint: "Plane -2 (lowest tier) wheel" });
    const gen = reg("gen", "generator", "Spillway Dynamo", 4, cz + 3, { ly: -1, factKey: "gen.powered", hint: "Plane -1 dynamo feeding Plane +3 Pylon" });
    const br = reg("brazier", "brazier", "Apse Obsidian Brazier", w - 4, h - 5, { ly: 0, initialActive: true, factKey: "brazier.lit", hint: "Plane 0 Sacred Flame source" });
    const ice = reg("ice", "ice_barrier", "Glacial Reliquary Seal", w - 5, 7, { ly: 2, factKey: "ice.melted", hint: "Plane +2 East Reliquary ice barrier" });
    const ped = reg("key_ped", "key_pedestal", "Prismatic Key Altar", w - 3, 5, { ly: 2, factKey: "key.taken", hint: "Plane +2 Vault Key Pedestal" });
    const pyl = reg("pylon", "crystal_chain", "Astral Prismatic Pylon", 5, 4, { ly: 3, factKey: "pylon.charged", hint: "Plane +3 Balcony Pylon (Dynamo or Lightning)" });
    const gate = reg("exit_gate", "exit_gate", "Apex Spire Portal Lock", cx - 1, 3, { ly: 4, factKey: "exit.open", hint: "Plane +4 Spire (highest tier) — Pylon + Key" });

    channels.push({ fact: "valve.open", pts: [[res.x, res.y], [val.x, val.y], [gen.x, gen.y], [whl.x, whl.y]] });
    addClue(pyl.x + 1, pyl.y, 0x22d3ee, "7-Plane ley conduit ascending Y=-2 → Y=+4 Apex Spire");

    rules.push({ id: "wheel.spinning", kind: "live", expr: "valve.open" });
    rules.push({ id: "gen.powered", kind: "live", expr: "wheel.spinning" });

    interactions.push(
      { compId: val.id, verb: "Open Cistern Floodgate", effect: { kind: "set", fact: "valve.open", value: true }, doneFact: "valve.open" },
      { compId: br.id, verb: "Take Sacred Flame", effect: { kind: "give", item: "flame", fact: "has.flame" }, doneFact: "has.flame" },
      { compId: ice.id, verb: "Melt Glacial Seal (Flame)", requiredHeld: "flame", effect: { kind: "set", fact: "ice.melted", value: true }, doneFact: "ice.melted" },
      { compId: ice.id, verb: "Cast Fire Spell (Shortcut)", capRequired: "fire", shortcut: true, effect: { kind: "set", fact: "ice.melted", value: true }, doneFact: "ice.melted" },
      { compId: ice.id, verb: "Heavy Smash (Shortcut)", capRequired: "heavy", shortcut: true, effect: { kind: "set", fact: "ice.melted", value: true }, doneFact: "ice.melted" },
      { compId: ped.id, verb: "Claim Prismatic Key", condition: "ice.melted", effect: { kind: "give", item: "prism_key", fact: "key.taken" }, doneFact: "key.taken" },
      { compId: pyl.id, verb: "Charge Prismatic Pylon", condition: "gen.powered", effect: { kind: "set", fact: "pylon.charged", value: true }, doneFact: "pylon.charged" },
      { compId: pyl.id, verb: "Arc Lightning (Shortcut)", capRequired: "lightning", shortcut: true, effect: { kind: "set", fact: "pylon.charged", value: true }, doneFact: "pylon.charged" },
      { compId: gate.id, verb: "Unlock Y=+4 Spire Gate", requiredHeld: "prism_key", condition: "pylon.charged", effect: { kind: "set", fact: "exit.open", value: true }, doneFact: "exit.open" }
    );
    addStep(val.id, "Open Cistern Floodgate", "valve.open");
    addStep(br.id, "Take Sacred Flame", "has.flame");
    addStep(ice.id, "Melt Glacial Seal (Flame)", "ice.melted");
    addStep(ped.id, "Claim Prismatic Key", "key.taken");
    addStep(pyl.id, "Charge Prismatic Pylon", "pylon.charged");
    addStep(gate.id, "Unlock Y=+4 Spire Gate", "exit.open");
    use("puz_flow"); use("set");
  } else if (type === "puz_mirror_observatory") {
    const em = reg("emitter", "solar_emitter", "South Solar Emitter", cx, 15, { ly: 0, initialActive: true, hint: "Casts continuous light beam North toward Mirror A" });
    em.emitDir = 0;
    const mirA = reg("mirA", "mirror_pylon", "Prism Mirror Pylon A", cx, cz, { ly: 1, factKey: "mirA.lit", dirFact: "mirA.dir", hint: "Rotate to bounce beam East across water moat (0°=N, 90°=E)" });
    initialFacts["mirA.dir"] = 0;
    const mirB = reg("mirB", "mirror_pylon", "Prism Mirror Pylon B", w - 4, cz, { ly: 1, factKey: "mirB.lit", dirFact: "mirB.dir", hint: "Rotate to aim beam North toward Ice Barrier & Sensor" });
    initialFacts["mirB.dir"] = 3;
    const br = reg("brazier", "brazier", "West Hearth Brazier", 4, 15, { ly: 0, initialActive: true, factKey: "brazier.lit", hint: "Gather Flame (or cast Fireball/Blade) to clear Ice blocking beam" });
    const ice = reg("ice", "ice_barrier", "Beam-Blocking Glacial Seal", w - 4, 7, { ly: 2, factKey: "ice.melted", hint: "Blocks beam until melted/shattered!" });
    const sen = reg("sensor", "light_sensor", "Optical Receptor Lock", w - 4, 4, { ly: 2, factKey: "sensor.lit", hint: "Unlocks Y=+3 Observatory Exit when struck by beam" });
    const gate = reg("exit_gate", "exit_gate", "Observatory Lens Seal", cx, 3, { ly: 3, factKey: "exit.open", hint: "Unlocks once Optical Receptor glows" });

    addClue(mirA.x - 1, mirA.y, 0xfacc15, "Beam path: South Emitter → Mirror A (Aim East) → Mirror B (Aim North) → Melted Ice → Sensor");
    rules.push({ id: "exit.open", kind: "latch", expr: "sensor.lit" });

    interactions.push(
      { compId: br.id, verb: "Take Hearth Flame", effect: { kind: "give", item: "flame", fact: "has.flame" }, doneFact: "has.flame" },
      { compId: ice.id, verb: "Melt Glacial Seal (Flame)", requiredHeld: "flame", effect: { kind: "set", fact: "ice.melted", value: true }, doneFact: "ice.melted" },
      { compId: ice.id, verb: "Cast Fire Spell (Shortcut)", capRequired: "fire", shortcut: true, effect: { kind: "set", fact: "ice.melted", value: true }, doneFact: "ice.melted" },
      { compId: ice.id, verb: "Heavy Smash Ice (Shortcut)", capRequired: "blade", shortcut: true, effect: { kind: "set", fact: "ice.melted", value: true }, doneFact: "ice.melted" },
      { compId: mirA.id, verb: "Rotate Mirror A 90°", effect: { kind: "cycle", fact: "mirA.dir", mod: 4 } },
      { compId: mirB.id, verb: "Rotate Mirror B 90°", effect: { kind: "cycle", fact: "mirB.dir", mod: 4 } }
    );
    addStep(br.id, "Take Hearth Flame", "has.flame");
    addStep(ice.id, "Melt Glacial Seal (Flame)", "ice.melted");
    addStep(mirA.id, "Rotate Mirror A 90°", "mirA.east_ready");
    addStep(mirB.id, "Rotate Mirror B 90°", "sensor.lit");
    rules.push({ id: "mirA.east_ready", kind: "live", expr: ["eq", "mirA.dir", 1] });
    use("puz_flow"); use("set");
  } else if (type === "puz_rotating_x_bridge") {
    const res = reg("res", "reservoir", "NW Hydro Spring", 2, 4, { ly: 1, initialActive: true, hint: "High-tier cistern overlooking NW Dynamo Sump" });
    const val = reg("valve", "valve", "NW Floodgate Valve", 3, 5, { ly: 1, factKey: "valve.open", hint: "Reach via Diagonal X-Bridge (or cast Water Bolt) to power West Dynamo" });
    const gen = reg("gen", "generator", "West Dynamo Contact", 4, cz, { ly: 0, factKey: "gen.powered", hint: "Touches West X-Arm when X-Bridge is Cardinal (0°)" });
    const xrot = reg("xrotor", "rotating_x_bridge", "Conductive X-Rotor Platform", cx, cz, { ly: 0, factKey: "rotor.electrified", hint: "Spans Y=-2 chasm! Diag(45°)=Reach NW; Cardinal(0°)=Conducts W↔E power & links S↔N!" });
    initialFacts["rotor.phase"] = 1; // Starts Diagonal (1) so player walks SE -> Center -> NW, then rotates to Cardinal (0)
    const crank = reg("crank", "lever", "Rotor Alignment Crank", w - 4, h - 5, { ly: 0, factKey: "rotor.cranked", hint: "Rotates X-Bridge 45° (Diagonal ↔ Cardinal)" });
    const lift = reg("lift", "track_lift", "Motorized Track Lift", cx, 5, { ly: 0, factKey: "lift.powered", hint: "Powered by Electrified X-Bridge — carries Cargo Weight onto Plate & lifts to Y=+2!" });
    const pl = reg("plate", "pressure_plate", "Cargo Lock Plate", cx + 2, 4, { ly: 2, factKey: "plate.pressed", hint: "Automatically pressed by Track Lift Cargo when electrified!" });
    const gate = reg("exit_gate", "exit_gate", "Lift-Spire Exit Portal Lock", cx, 3, { ly: 2, factKey: "exit.open", hint: "Unlocks once Electrified X-Rotor drives Motorized Track Lift" });

    xrot.dirFact = "rotor.phase";
    channels.push({ fact: "valve.open", pts: [[res.x, res.y], [val.x, val.y], [gen.x, gen.y]] });
    addClue(crank.x - 1, crank.y, 0x06b6d4, "Copper rotor ring: Diagonal connects NW Overlook; Cardinal conducts Dynamo → X → Track Lift!");

    rules.push({ id: "gen.powered", kind: "live", expr: "valve.open" });
    rules.push({ id: "rotor.cardinal", kind: "live", expr: ["not", "rotor.phase"] });
    rules.push({ id: "rotor.electrified", kind: "latch", expr: ["or", "rotor.zapped", ["and", "gen.powered", "rotor.cardinal"]] });
    rules.push({ id: "lift.powered", kind: "latch", expr: "rotor.electrified" });
    rules.push({ id: "plate.pressed", kind: "latch", expr: "lift.powered" });
    rules.push({ id: "exit.open", kind: "latch", expr: "plate.pressed" });

    interactions.push(
      { compId: val.id, verb: "Open NW Floodgate Valve", effect: { kind: "set", fact: "valve.open", value: true }, doneFact: "valve.open" },
      { compId: crank.id, verb: "Rotate X-Bridge 45° (Crank)", effect: { kind: "cycle", fact: "rotor.phase", mod: 2 } },
      { compId: xrot.id, verb: "Rotate X-Bridge 45°", effect: { kind: "cycle", fact: "rotor.phase", mod: 2 } },
      { compId: xrot.id, verb: "Arc Lightning Across X (Shortcut)", capRequired: "lightning", shortcut: true, effect: { kind: "set", fact: "rotor.zapped", value: true }, doneFact: "rotor.zapped" }
    );
    addStep(val.id, "Open NW Floodgate Valve", "valve.open");
    addStep(xrot.id, "Rotate X-Bridge 45°", "rotor.cardinal");
    use("puz_flow"); use("set");
  } else if (type === "puz_siphon_vault") {
    // 5 Planes (-2..+2): Drain flooded -2 water basin to dry -1 floor, collect sunken key, chime Rune Pillars 1->2->3
    const siph = reg("siphon", "siphon_drain", "Tidal Siphon Drain Wheel", 3, h - 5, { ly: 1, factKey: "basin.drained", hint: "Spin (or hit with Water/Wind/Blade) to drain the -2 sunken water basin!" });
    const ped = reg("key_ped", "key_pedestal", "Sunken Basin Vault Key", cx, cz, { ly: -1, factKey: "key.taken", hint: "Exposed once basin drains to Y=-1 dry stone" });
    const r1 = reg("rune1", "rune_pillar", "Resonance Rune Pillar I", w - 4, h - 6, { ly: 0, factKey: "rune1.lit", order: 1, hint: "Chime 1st (or hit with Blade/Wind/Lightning)" });
    const r2 = reg("rune2", "rune_pillar", "Resonance Rune Pillar II", 3, 6, { ly: 1, factKey: "rune2.lit", order: 2, hint: "Chime 2nd after Rune I" });
    const r3 = reg("rune3", "rune_pillar", "Resonance Rune Pillar III", w - 4, 6, { ly: 2, factKey: "rune3.lit", order: 3, hint: "Chime 3rd after Rune II" });
    const gate = reg("exit_gate", "exit_gate", "Tidal Treasury Exit", cx, 3, { ly: 2, factKey: "exit.open", hint: "Requires Vault Key & Rune Sequence 1→2→3" });

    siphonDrain = { fact: "basin.drained", x0: 5, x1: w - 6, y0: 6, y1: cz + 3, drainedElev: -1 };
    addClue(r1.x - 1, r1.y, 0xfbbf24, "Rune Order: East Y=0 (I) → West Y=+1 (II) → NE Y=+2 (III)");
    addClue(siph.x + 1, siph.y, 0x22d3ee, "Siphon sluice drains flooded basin from Y=-2 Water → Y=-1 Dry Stone");

    rules.push({ id: "exit.open", kind: "latch", expr: ["and", "key.taken", "rune1.lit", "rune2.lit", "rune3.lit"] });
    interactions.push(
      { compId: siph.id, verb: "Spin Siphon Wheel (Drain Basin)", effect: { kind: "set", fact: "basin.drained", value: true }, doneFact: "basin.drained" },
      { compId: ped.id, verb: "Claim Sunken Vault Key", condition: "basin.drained", effect: { kind: "give", item: "vault_key", fact: "key.taken" }, doneFact: "key.taken" },
      { compId: r1.id, verb: "Chime Rune Pillar I (1/3)", effect: { kind: "set", fact: "rune1.lit", value: true }, doneFact: "rune1.lit" },
      { compId: r2.id, verb: "Chime Rune Pillar II (2/3)", condition: "rune1.lit", effect: { kind: "set", fact: "rune2.lit", value: true }, doneFact: "rune2.lit" },
      { compId: r3.id, verb: "Chime Rune Pillar III (3/3)", condition: "rune2.lit", effect: { kind: "set", fact: "rune3.lit", value: true }, doneFact: "rune3.lit" }
    );
    addStep(siph.id, "Spin Siphon Wheel (Drain Basin)", "basin.drained");
    addStep(ped.id, "Claim Sunken Vault Key", "key.taken");
    addStep(r1.id, "Chime Rune Pillar I (1/3)", "rune1.lit");
    addStep(r2.id, "Chime Rune Pillar II (2/3)", "rune2.lit");
    addStep(r3.id, "Chime Rune Pillar III (3/3)", "rune3.lit");
    use("puz_flow"); use("set");
  } else if (type === "puz_powder_warp_spire") {
    // 6 Planes (-1..+4): Shove Powder Keg (Wind/Click) to Cracked Wall -> Detonate (Fire/Blade) -> Charge Conduit & Warp Pads (Y=0 <-> Y=+4)
    const keg = reg("keg", "powder_keg", "Volatile Powder Keg", 4, h - 5, { ly: 0, factKey: "keg.blown", hint: "Push north with Wind Blast / Click, then detonate with Fireball or Blade!" });
    initialKegPos = { x: keg.x, y: keg.y };
    const wall = reg("cwall", "cracked_wall", "Fractured Conduit Wall", 4, h - 7, { ly: 0, factKey: "wall.breached", hint: "Blast open with Powder Keg (or Fire/Blade breach)" });
    const br = reg("brazier", "brazier", "Sanctum Fuse Brazier", w - 4, h - 5, { ly: 0, initialActive: true, factKey: "brazier.lit", hint: "Source of Flame or Fireball ignition" });
    const cry = reg("pylon", "crystal_chain", "Breached Relay Crystal", 4, 7, { ly: 1, factKey: "warp.powered", hint: "Powers Twin Phase Warp Pads (or strike with Lightning Arc)" });
    const wpA = reg("warpA", "phase_warp", "Lower Phase Warp Pad (Y=0)", w - 4, 7, { ly: 0, factKey: "warpA.on", color: 0x22d3ee, hint: "Links to Y=+4 Apex Spire Pad once powered" });
    const wpB = reg("warpB", "phase_warp", "Apex Phase Warp Pad (Y=+4)", cx, 5, { ly: 4, factKey: "warpB.on", color: 0xe879f9, hint: "High spire landing pad" });
    const gate = reg("exit_gate", "exit_gate", "Apex Warp Spire Seal", cx, 3, { ly: 4, factKey: "exit.open", hint: "Warp to Y=+4 to reach Exit" });

    warpPairs.push({ fact: "warp.powered", ax: wpA.x, ay: wpA.y, bx: wpB.x, by: wpB.y });
    addClue(keg.x + 1, keg.y, 0xf97316, "Powder trail → Cracked Wall (Y=0) → Relay Crystal (Y=+1) → Phase Warp → Spire Y=+4");

    rules.push({ id: "warpA.on", kind: "live", expr: "warp.powered" });
    rules.push({ id: "warpB.on", kind: "live", expr: "warp.powered" });
    rules.push({ id: "exit.open", kind: "latch", expr: ["and", "wall.breached", "warp.powered"] });

    interactions.push(
      { compId: br.id, verb: "Gather Fuse Ember", effect: { kind: "give", item: "flame", fact: "has.flame" }, doneFact: "has.flame" },
      { compId: keg.id, verb: "Shove & Detonate Powder Keg", requiredHeld: "flame", effect: { kind: "set", fact: "keg.blown", value: true }, doneFact: "keg.blown" },
      { compId: wall.id, verb: "Breach Fractured Wall", condition: "keg.blown", effect: { kind: "set", fact: "wall.breached", value: true }, doneFact: "wall.breached" },
      { compId: cry.id, verb: "Attune Breached Relay Crystal", condition: "wall.breached", effect: { kind: "set", fact: "warp.powered", value: true }, doneFact: "warp.powered" },
      { compId: cry.id, verb: "Arc Lightning (Shortcut)", capRequired: "lightning", shortcut: true, effect: { kind: "set", fact: "warp.powered", value: true }, doneFact: "warp.powered" }
    );
    addStep(br.id, "Gather Fuse Ember", "has.flame");
    addStep(keg.id, "Shove & Detonate Powder Keg", "keg.blown");
    addStep(wall.id, "Breach Fractured Wall", "wall.breached");
    addStep(cry.id, "Attune Breached Relay Crystal", "warp.powered");
    use("set");
  }

  let xRotor = null;
  if (type === "puz_rotating_x_bridge") {
    xRotor = { x: cx, y: cz, arm: 4, elev: 0, phaseFact: "rotor.phase", elecFact: "rotor.electrified", liftFact: "lift.powered" };
  }
  const opticsBeams = [];
  const evalOpticsAndState = () => {
    evaluatePuzzleState(SC.puzRuntime, rules);
    opticsBeams.length = 0;
    const ems = components.filter(c => c.modId === "solar_emitter");
    if (ems.length) {
      for (const m of components) if (m.modId === "mirror_pylon" || m.modId === "light_sensor") SC.puzRuntime.facts[m.factKey] = false;
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (const em of ems) {
        let bx = em.x, by = em.y, bdir = em.emitDir || 0, bounces = 0;
        while (bounces++ < 8) {
          const [dx, dy] = dirs[bdir % 4];
          let hx = bx, hy = by, hitComp = null;
          let stepGuard = 0;
          while (stepGuard++ < 40) {
            const nx = hx + dx, ny = hy + dy;
            if (nx <= 0 || ny <= 0 || nx >= w - 1 || ny >= h - 1 || z[ny * w + nx] === 1 || z[ny * w + nx] === 6) {
              hx = nx; hy = ny; break;
            }
            const ice = components.find(c => c.modId === "ice_barrier" && !SC.puzRuntime.facts[c.factKey] && c.x === nx && c.y === ny);
            if (ice) { hx = nx; hy = ny; break; }
            const mir = components.find(c => c.modId === "mirror_pylon" && c.x === nx && c.y === ny);
            if (mir) { hx = nx; hy = ny; hitComp = mir; break; }
            const sen = components.find(c => c.modId === "light_sensor" && c.x === nx && c.y === ny);
            if (sen) { hx = nx; hy = ny; hitComp = sen; break; }
            hx = nx; hy = ny;
          }
          opticsBeams.push({ x0: bx, y0: by, x1: hx, y1: hy });
          if (!hitComp) break;
          SC.puzRuntime.facts[hitComp.factKey] = true;
          if (hitComp.modId === "mirror_pylon" && hitComp.dirFact) {
            bdir = Number(SC.puzRuntime.facts[hitComp.dirFact] || 0) % 4;
            bx = hx; by = hy;
          } else break;
        }
      }
      evaluatePuzzleState(SC.puzRuntime, rules);
    }
  };

  const puzKey = `${type}:${w}x${h}:${seed}:${portals.map(p => `${p.x},${p.y},${p.elev}`).join("|")}`;
  if (SC.puzKey !== puzKey || !SC.puzRuntime) {
    SC.puzKey = puzKey;
    SC.puzRuntime = { facts: { ...initialFacts }, items: new Set(), cratePos: initialCratePos, kegPos: initialKegPos };
    SC.selectedCompId = null;
  }
  evalOpticsAndState();

  const exitOpen = Boolean(SC.puzRuntime.facts["exit.open"]);
  for (const p of portals) {
    if (p.role === "egress") {
      p.locked = !exitOpen;
      p.label = `${p.locked ? "EXIT [LOCKED]" : "EXIT [UNLOCKED]"} · Y=${p.elev >= 0 ? "+" + p.elev : p.elev}`;
    }
  }
  use("puz_gate");

  for (const c of components) {
    const active = Boolean(SC.puzRuntime.facts[c.factKey]);
    const dir = c.dirFact ? Number(SC.puzRuntime.facts[c.dirFact] || 0) : 0;
    const useDynPos = (c.id === "crate" && SC.puzRuntime.cratePos) ? SC.puzRuntime.cratePos
      : (c.modId === "powder_keg" && SC.puzRuntime.kegPos) ? SC.puzRuntime.kegPos : null;
    const cxUse = useDynPos ? useDynPos.x : c.x;
    const cyUse = useDynPos ? useDynPos.y : c.y;
    const clyUse = useDynPos ? elev[cyUse * w + cxUse] : c.ly;
    items.push({
      k: "custom_prop",
      propMeta: { kind: c.spKind, active, dir, order: c.order, color: c.color, compId: c.id },
      compId: c.id,
      x: cxUse, y: cyUse, ly: clyUse,
      n: c.name, s: 1, r: "set"
    });
  }
  for (const cl of clues) {
    items.push({
      k: "custom_prop",
      propMeta: { kind: "puz_clue", color: cl.color },
      x: cl.x, y: cl.y, ly: cl.ly,
      n: "Clue Marker", d: cl.text, s: 1, r: "puz_clue"
    });
  }

  return { type, components, rules, interactions, clues, channels, trapLanes, dynamicBridge, xRotor, siphonDrain, warpPairs, opticsBeams, evalOpticsAndState, solutionSteps, initialFacts, initialCratePos, initialKegPos };
}


function buildShowcaseRoom(type, w, h, fk, seed) {
  const sh = SHELL_TYPES[type];
  if (!sh) return buildShowcaseRoomBase(type, w, h, fk, seed);
  const raw = buildShowcaseRoomBase("ingress", w, h, fk, seed);
  if (sh.fn) sh.fn(raw.elev, raw.w, raw.h);
  raw.items = (raw.items || []).filter(it => !raw.elev[it.y * raw.w + it.x]);
  return raw;
}
function buildShowcaseRoomBase(type, w, h, fk, seed) {
  const F = FACTIONS[fk];
  if (MULTI_PLANE_HUB_TYPES[type]) {
    const bp = buildMultiPlaneHubBlueprint(type, F, SC.rotPhase % 4);
    const bw = bp.w, bh = bp.h;
    const z = new Uint8Array(bw * bh);
    const elev = new Int8Array(bw * bh);
    for (let i = 0; i < bw * bh; i++) { z[i] = bp.mask[i] ? 0 : 6; elev[i] = bp.localElev[i]; }
    const used = { portal_3d: 1, elev: 1 };
    const useMh = k => { used[k] = (used[k] || 0) + 1; };
    const items = [];
    for (const mc of bp.multiCells) {
      if (mc.l0) {
        used.hazard = (used.hazard || 0) + 1;
        items.push({ k: "hazard", x: mc.lx, y: mc.lz, ly: mc.ly, col: mc.l0.color, n: mc.l0.name, s: 0.9, r: "haz" });
      }
      if (mc.l1) {
        used.mezz = (used.mezz || 0) + 1;
        items.push({ k: mc.l1.kind, x: mc.lx, y: mc.lz, ly: mc.ly, dirX: mc.l1.dirX || 0, dirZ: mc.l1.dirZ || -1, n: mc.l1.name || mc.l1.kind, s: 1, r: "mezz" });
      }
    }
    for (const pr of (bp.customProps || [])) {
      used.set = (used.set || 0) + 1;
      items.push({ k: "custom_prop", propMeta: pr, x: pr.x, y: pr.z, ly: pr.y, n: pr.kind.replace(/_/g, " "), s: 1, r: "set" });
    }
    const portals = bp.hubPortals.map((hp, idx) => ({
      x: hp.lx, y: hp.lz, elev: hp.localY,
      yaw: Math.atan2(hp.dx, hp.dz),
      role: idx === 0 ? "ingress" : "egress",
      edge: hp.edge,
      label: `${idx === 0 ? "ENTRANCE" : "EXIT"} (${hp.edge} Y=${hp.localY >= 0 ? "+" + hp.localY : hp.localY})`
    }));
    const multiCellMap = new Set(bp.multiCells.map(mc => `${mc.lx},${mc.lz}`));
    initShowcaseRoomSession(`${type}:${bw}x${bh}:${seed}`, portals, bw >> 1, bh - 2);
    const mhOcc = new Set((bp.customProps || []).map(pr => pr.z * bw + pr.x));
    SC.altPickups = spawnShowcaseAltPickups(bw, bh, z, elev, portals, items, mhOcc, useMh, true, bp.multiCells);
    const hi = (bp.customStairs ? bp.customStairs.length : 0);
    const lo = (bp.customBridges ? bp.customBridges.length : 0);
    return {
      isMultiHub: true, bp, multiCellMap, w: bw, h: bh, z, elev, items, doors: portals, portals,
      rules: [...new Set(["portal_3d", "elev", ...Object.keys(used)])],
      used, eligible: bp.multiCells.length, hi, lo,
      isTrap: false, isPuzzle: false, mech: "none", beh: "none", portalMode: "preset"
    };
  }
  const rand = createRng(seed);
  const cx = w >> 1, cz = h >> 1;
  const z = new Uint8Array(w * h);
  const elev = new Int8Array(w * h);
  const items = [];
  const used = {};
  const occ = new Set();
  const I = (x, y) => y * w + x;
  const use = k => { used[k] = (used[k] || 0) + 1; };
  const meta = PUZZLE_ROOM_TYPES[type] || SIMULATOR_ROOM_TYPES[type] || TRAP_ROOM_TYPES[type] || STRATUM_ROOM_TYPES[type] || ROOM_TYPES[type] || ROOM_TYPES.sunken_pit;
  const isL = meta.shape === "L";
  const isOct = meta.shape === "oct";
  const isSim = Boolean(SIMULATOR_ROOM_TYPES[type]);
  const isTrap = Boolean(TRAP_ROOM_TYPES[type]);
  const isPuzzle = Boolean(PUZZLE_ROOM_TYPES[type]);
  const armW = Math.max(4, Math.floor(Math.min(w, h) * 0.45));
  const mech = scEl("scMechanism") ? scEl("scMechanism").value : (meta.mech || "pressure_plate");
  const beh = scEl("scBehaviour") ? scEl("scBehaviour").value : (meta.beh || "sequential");
  const portalMode = scEl("scPortalMode") ? scEl("scPortalMode").value : "preset";

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (isOct && Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y) < Math.floor(Math.min(w, h) * 0.22)) {
        z[I(x, y)] = 6;
      } else if (isL && !(x <= armW || y >= h - 1 - armW)) {
        z[I(x, y)] = 6;
      } else if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || (isL && ((x === armW && y <= h - 1 - armW) || (y === h - 1 - armW && x >= armW)))) {
        z[I(x, y)] = 1;
      }
    }

  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (z[I(x, y)] === 6 || z[I(x, y)] === 1) continue;
      const dx = Math.abs(x - cx), dz = Math.abs(y - cz), rad = Math.hypot(x - cx, y - cz);
      if (type === "sim_atrium") {
        if (rad < 3.0) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Chasm Abyss Void (-1 Tier)", d: "Impassable central chasm drop", x, y, s: 1, r: "haz", col: 0x06b6d4 });
        } else if (rad < 5.5 || y <= 2) {
          elev[I(x, y)] = 1;
          use("elev");
        }
      } else if (type === "sim_mezzanine") {
        if (y < cz) {
          elev[I(x, y)] = 1;
          use("elev");
        }
      } else if (type === "sim_amphitheater") {
        const ring = Math.floor(rad / 2.2);
        const e = (y <= 2 || y >= h - 3) ? 1 : Math.max(0, 3 - ring);
        elev[I(x, y)] = e;
        if (e > 0) use("elev");
      } else if (type === "sim_helical") {
        const angle = Math.atan2(y - cz, x - cx);
        const e = y <= 2 ? 1 : y >= h - 3 ? 0 : Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 3);
        elev[I(x, y)] = e;
        if (e > 0) use("elev");
      } else if (type === "sim_observatory") {
        const inSwPad = (x <= 4 && y >= h - 5);
        const inNePad = (x >= w - 5 && y <= 4);
        const inNwNode = (x <= 4 && y <= 4);
        const inSeNode = (x >= w - 5 && y >= h - 5);
        if (rad <= 3.0) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Central Gravity Pull Void Rift", d: "Star-Veiled central rift anomaly", x, y, s: 1, r: "haz", col: 0x06b6d4 });
        } else if (rad >= Math.min(w, h) * 0.36 && !inSwPad && !inNePad && !inNwNode && !inSeNode) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Cosmic Stardust Void Abyss", d: "Open astral drop around celestial gallery", x, y, s: 1, r: "haz", col: 0x0ea5e9 });
        } else {
          elev[I(x, y)] = 1;
          use("elev");
        }
      } else if (type === "sim_ziggurat") {
        // Extended temple compound: pyramid is compact in center (7x7) with wide Y=0 outer courtyard & corner dais
        const distBox = Math.max(dx, dz);
        const isCornerPlinth = (x >= 2 && x <= 3 || x >= w - 4 && x <= w - 3) && (y >= 2 && y <= 3 || y >= h - 4 && y <= h - 3);
        const e = distBox <= 1 ? 3 : distBox <= 2 ? 2 : distBox <= 3 ? 1 : isCornerPlinth ? 1 : 0;
        elev[I(x, y)] = e;
        if (e > 0) use("elev");
      } else if (type === "sim_library") {
        // Shelves run along x % 3 === 0 with cross-aisle breaks ("mis breaks") at cz and every 4 tiles along Y
        const isAisleBreak = (Math.abs(y - cz) <= 1) || (y % 5 === 0);
        if (x % 3 === 0 && !isAisleBreak) {
          elev[I(x, y)] = 1;
          use("elev");
        }
      } else if (type === "sim_acidpit") {
        if (rad <= 3.4) {
          elev[I(x, y)] = -2;
          items.push({ k: "hazard", n: "Sunken Caustic Acid Pit (-2 Tier)", d: "Deep recessed acid basin; strips -1 Armor/turn", x, y, s: 1, r: "haz", col: 0x84cc16 });
        } else if (rad <= 5.2) {
          elev[I(x, y)] = 0;
        }
      } else if (type === "sim_siphonchamber") {
        // Entry on South edge is Y=0; interior crypt contents are lowered by -1 (altar/galleries at 0, crypt floor at -1)
        if (y >= h - 3 && dx <= 2) {
          elev[I(x, y)] = 0;
        } else if ((dx <= 2 && dz <= 2) || x <= 2 || x >= w - 3 || y <= 2) {
          elev[I(x, y)] = 0;
        } else {
          elev[I(x, y)] = -1;
          use("elev");
        }
      } else if (type === "sim_cantilever") {
        // Overlook balcony (+2) sits on the North rear overlooking the lower South entry hall (Y=0)
        const distNorthOverlook = Math.hypot(x - cx, y - 3);
        if (distNorthOverlook <= 3.2 && y <= Math.floor(h * 0.4)) {
          elev[I(x, y)] = 2;
          use("elev");
        } else if ((x <= 3 && y <= Math.floor(h * 0.65)) || (x >= w - 4 && y <= Math.floor(h * 0.65))) {
          elev[I(x, y)] = 1;
          use("elev");
        }
      } else if (type === "sim_guardroom") {
        if (x <= 3 || x >= w - 4 || y >= h - 4) {
          elev[I(x, y)] = 1;
          use("elev");
        }
      } else if (type === "sim_foundry") {
        const inCrane = (x >= 5 && x <= w - 6 && y >= 4 && y <= h - 5);
        const isSlag = (x === 4 || x === w - 5 || y === 6 || y === h - 7);
        if (inCrane) {
          elev[I(x, y)] = 1;
          use("elev");
        } else if (isSlag) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Molten Slag Channel", d: "4 Fire dmg/turn + Burning", x, y, s: 1, r: "haz", col: 0xea580c });
        }
      } else if (type === "sim_pillarhall") {
        if (x <= cx - 2 && y <= cz - 2) {
          elev[I(x, y)] = 0;
        } else if (x >= cx && y >= cz) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Hazard Refinery Acid Vat", d: "Radioactive acid containment floor", x, y, s: 1, r: "haz", col: 0x84cc16 });
        } else if (Math.abs((x - cx) - (y - cz)) <= 2) {
          elev[I(x, y)] = 0;
        } else {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Chasm Abyss Void", d: "Flanking void drop around causeway", x, y, s: 1, r: "haz", col: 0x06b6d4 });
        }
      } else if (type === "sim_gargoyle") {
        if (x <= 5 && y <= 6) {
          elev[I(x, y)] = 2;
          use("elev");
        } else if (x >= w - 4 && y >= h - 5) {
          elev[I(x, y)] = (x >= w - 3 && y >= h - 3) ? 3 : 2;
          use("elev");
        }
      } else if (type === "sim_citadel") {
        if (x <= 5 && y >= h - 6) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Subterranean Energy Conduit Crypt", d: "Conductive fluid energy waterway", x, y, s: 1, r: "haz", col: 0x38bdf8 });
        } else if (x >= w - 6 && y <= 5) {
          elev[I(x, y)] = 2;
          use("elev");
        } else if (x >= 3 && x <= w - 4 && y >= 3 && y <= h - 4) {
          elev[I(x, y)] = 1;
          use("elev");
        }
      } else if (type === "sim_prisoncitadel") {
        const isCentralVoid = (x >= 4 && x <= w - 5 && y >= 4 && y <= h - 5);
        const isBridge = ((x === cx - 1 || x === cx) && y >= 4 && y <= h - 5);
        const isPerimStairs = (x <= 2 || x >= w - 3);
        if (isCentralVoid && !isBridge) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Central Atrium Void Drop", d: "Multi-story drop between cell wings", x, y, s: 1, r: "haz", col: 0x06b6d4 });
        } else if (isPerimStairs) {
          elev[I(x, y)] = Math.min(2, Math.floor(y / Math.max(1, Math.floor(h / 3))));
          use("elev");
        } else if (x <= 5 || x >= w - 6) {
          elev[I(x, y)] = 2;
          use("elev");
        } else {
          elev[I(x, y)] = 1;
          use("elev");
        }
      } else if (type === "sunken_pit") {
        if (dx <= w * 0.22 && dz <= h * 0.22) elev[I(x, y)] = -1;
        else if (dx >= w * 0.36 || dz >= h * 0.36) { elev[I(x, y)] = 1; use("elev"); }
      } else if (type === "trap_spike_pit") {
        const pitHalfW = Math.max(2, Math.floor(w * 0.26));
        const pitHalfH = Math.max(2, Math.floor(h * 0.26));
        if (dx <= pitHalfW && dz <= pitHalfH) {
          elev[I(x, y)] = -1;
          use("elev");
          items.push({ k: "trap", trapKind: "spike_cluster", n: "Impaling Spike Pit (-1 Tier)", d: "Heavy fall + piercing damage; knockback killzone", x, y, s: 1, r: "haz", col: 0xef4444 });
        }
      } else if (type === "trap_collapsing_floor") {
        if (x >= 2 && x <= w - 3 && y >= 3 && y <= h - 4) {
          const isStableBridge = (x === cx && (y === 3 || y === h - 4)) || ((x === 2 || x === w - 3) && y % 4 === 0);
          if (!isStableBridge) {
            elev[I(x, y)] = -2;
            items.push({ k: "hazard", n: "Fiery Abyss Chasm (-2 Tier)", d: "Lethal drop beneath unstable tiles", x, y, s: 1, r: "haz", col: 0xea580c });
            if ((x + y) % 2 === 0 || (beh === "sequential" && Math.abs(x - cx) <= 1)) {
              const dropOff = ((x * 3 + y) % 3) * -0.14;
              const tilt = (((x + y) % 2 === 0) ? 1 : -1) * 0.09;
              items.push({ k: "trap", trapKind: "unstable_slab", n: "Cracked Suspended Slab", d: `Mechanism: ${mech} · Behaviour: ${beh} collapse`, x, y, s: 1, r: "trap_traj", dropOffset: dropOff, tilt });
            }
          }
        }
      } else if (type === "ziggurat") {
        // Compact centered stepped pyramid (dist <= 3 -> 7x7) surrounded by an extended outer temple compound at Y=0
        const maxSide = Math.max(dx, dz);
        const e = maxSide <= 1 ? 3 : maxSide <= 2 ? 2 : maxSide <= 3 ? 1 : 0;
        elev[I(x, y)] = e;
        if (e > 0) use("elev");
      } else if (type === "split_gorge" && dx <= 1 && Math.abs(y - (h >> 1)) > 1) {
        elev[I(x, y)] = -1;
        items.push({ k: "hazard", n: F.l0Hazards[0].name, d: F.l0Hazards[0].desc, x, y, s: 1, r: "haz", col: F.l0Hazards[0].color });
      } else if (type === "rotunda") {
        const rPlat = Math.min(w, h) * 0.24;
        const ok = rad <= rPlat || (SC.rotPhase === 0 && dx <= 1) || (SC.rotPhase === 1 && dz <= 1);
        if (!ok) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Void Abyss", d: "Rotate turntable to bridge", x, y, s: 1, r: "haz", col: 0x06b6d4 });
        }
      } else if (type === "twin_balcony" && dx >= w * 0.26) {
        elev[I(x, y)] = 1; use("elev");
      } else if (type === "l_keep" && x <= 4 && y >= h - 5) {
        elev[I(x, y)] = 2; use("elev");
      } else if (type === "hangar_bay" && dx >= w * 0.34) {
        elev[I(x, y)] = 1; use("elev");
      } else if (type === "cliffside_overhang" || type === "collapsing_cavern") {
        if (x >= w - 4) { elev[I(x, y)] = 1; use("elev"); }
        else if (x <= 3 && y >= 2 && y <= h - 3) { elev[I(x, y)] = -1; }
      } else if (type === "puz_hydro_dynamo") {
        if (x <= 5 && y >= h - 4) { elev[I(x, y)] = 2; use("elev"); }
        else if (x <= 7 && y >= cz + 1) { elev[I(x, y)] = 1; use("elev"); }
        else if (x <= 5 && y >= cz - 1 && y <= cz) { elev[I(x, y)] = -1; use("elev"); }
        else if (x <= 5 && y <= cz - 2) { elev[I(x, y)] = -2; use("elev"); }
        else if (x >= w - 6 && y <= cz - 1) { elev[I(x, y)] = 1; use("elev"); }
      } else if (type === "puz_rope_chasm") {
        if (y >= cz - 1 && y <= cz + 1) {
          elev[I(x, y)] = -2;
          items.push({ k: "hazard", n: "Counterweight Chasm (-2 Tier)", d: "Drop counterweight to extend central bridge", x, y, s: 1, r: "haz", col: 0x06b6d4 });
        } else if (x <= 5 && y >= cz + 2) {
          elev[I(x, y)] = 1; use("elev");
        } else if (x >= w - 5 && y >= h - 4) {
          elev[I(x, y)] = 2; use("elev");
        } else if (x >= w - 6 && y >= h - 5) {
          elev[I(x, y)] = 1; use("elev");
        }
      } else if (type === "puz_thermal_crucible") {
        if (dx <= 2 && dz <= 2) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Sunken Thermal Basin (-1 Tier)", d: "Conductive geothermal sump", x, y, s: 1, r: "haz", col: 0xea580c });
        } else if (y <= 4 && dx <= 3) {
          elev[I(x, y)] = 2; use("elev");
        } else if ((y === 5 && dx <= 4) || ((x <= 4 || x >= w - 5) && dz <= 3)) {
          elev[I(x, y)] = 1; use("elev");
        }
      } else if (type === "puz_crate_plate") {
        if (x <= 5 && y >= 4 && y <= 8) { elev[I(x, y)] = 2; use("elev"); }
        else if (x <= 6 && y >= 4 && y <= h - 4) { elev[I(x, y)] = 1; use("elev"); }
      } else if (type === "puz_trap_bypass") {
        if (x <= 3 && y <= 5) { elev[I(x, y)] = 3; use("elev"); }
        else if (x <= 4 && y >= 6 && y <= cz - 1) { elev[I(x, y)] = 2; use("elev"); }
        else if (x <= 4 && y >= cz) { elev[I(x, y)] = 1; use("elev"); }
        else if (x >= w - 3 && y >= cz + 2 && y <= h - 6) { elev[I(x, y)] = -2; use("elev"); }
        else if (x >= w - 4 && y >= cz + 1 && y <= h - 5) { elev[I(x, y)] = -1; use("elev"); }
      } else if (type === "puz_prismatic_sanctum") {
        if (dx <= 2 && y <= 3) { elev[I(x, y)] = 4; use("elev"); }
        else if (x >= 4 && x <= cx + 2 && y >= 4 && y <= 5) { elev[I(x, y)] = 3; use("elev"); }
        else if ((x <= 6 && y >= 4 && y <= 7) || (x >= w - 6 && y >= 4 && y <= cz - 1)) { elev[I(x, y)] = 2; use("elev"); }
        else if ((x <= 5 && y >= 8 && y <= cz - 1) || (x >= w - 6 && y >= cz && y <= h - 5)) { elev[I(x, y)] = 1; use("elev"); }
        else if (x <= 4 && y >= cz - 1 && y <= cz) { elev[I(x, y)] = -2; use("elev"); }
        else if (x <= 5 && y >= cz + 1 && y <= h - 5) { elev[I(x, y)] = -1; use("elev"); }
      } else if (type === "puz_mirror_observatory") {
        if (dx <= 2 && y <= 3) { elev[I(x, y)] = 3; use("elev"); }
        else if (y >= 4 && y <= 8) { elev[I(x, y)] = 2; use("elev"); }
        else if (y >= 9 && y <= 10 && (dx <= 4 || x >= w - 6)) { elev[I(x, y)] = 1; use("elev"); }
        else if (y >= 11 && y <= 12 && x >= 6 && x <= w - 7) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Non-Traversable Water Moat (-1 Tier)", d: "Deep water — Light Beams cross, units take side stone piers", x, y, s: 1, r: "haz", col: 0x0284c7 });
        }
      } else if (type === "puz_rotating_x_bridge") {
        const isSouthIsland = (y >= cz + 4);
        const isNWIsland = (x <= 4 && y <= 6);
        const isNorthExitIsland = (y <= 4 && dx <= 3);
        const isLiftTile = (x === cx && y === 5);
        const isWestDynamoPier = (x >= 2 && x <= 4 && y >= cz - 1 && y <= cz + 1);
        const isEastCoilPier = (x >= cx + 5 && x <= w - 2 && y >= cz - 1 && y <= cz + 1);
        if (isNorthExitIsland) {
          elev[I(x, y)] = 2; use("elev");
        } else if (isLiftTile || isNWIsland) {
          elev[I(x, y)] = 1; use("elev");
        } else if (isWestDynamoPier && x <= 3) {
          elev[I(x, y)] = -1; use("elev");
        } else if (isSouthIsland || isWestDynamoPier || isEastCoilPier) {
          elev[I(x, y)] = 0;
        } else {
          elev[I(x, y)] = -2;
          items.push({ k: "hazard", n: "Abyssal Water Chasm (-2 Tier)", d: "Non-traversable chasm — cross along aligned Rotating-X arms", x, y, s: 1, r: "haz", col: 0x0284c7 });
        }
      } else if (type === "puz_siphon_vault") {
        if (y <= 5 || (x >= w - 5 && y <= 7)) { elev[I(x, y)] = 2; use("elev"); }
        else if (x <= 4 && (y >= 5 && y <= h - 4)) { elev[I(x, y)] = 1; use("elev"); }
        else if (x >= 5 && x <= w - 6 && y >= 6 && y <= cz + 3) {
          elev[I(x, y)] = -2;
          items.push({ k: "hazard", n: "Flooded Siphon Basin (-2 Tier)", d: "Spin Siphon Wheel to drain water and reveal dry -1 Vault Key floor", x, y, s: 1, r: "haz", col: 0x0284c7 });
        }
      } else if (type === "puz_powder_warp_spire") {
        if (y <= 5 && dx <= 3) { elev[I(x, y)] = 4; use("elev"); }
        else if ((y === 6 && dx <= 4) || (y <= 5 && dx === 4)) {
          elev[I(x, y)] = -2;
          items.push({ k: "hazard", n: "Spire Astral Chasm (-2 Tier)", d: "Non-traversable void separating Y=+4 Apex Spire (use powered Phase Warp Pad)", x, y, s: 1, r: "haz", col: 0x1e1b4b });
        }
        else if (x <= 3 && y <= 5) { elev[I(x, y)] = 3; use("elev"); }
        else if (x <= 3 && y >= 7 && y <= 8) { elev[I(x, y)] = 2; use("elev"); }
        else if (x <= 5 && y >= 7 && y <= 10) { elev[I(x, y)] = 1; use("elev"); }
        else if (dx <= 1 && y === cz + 2) {
          elev[I(x, y)] = -1;
          items.push({ k: "hazard", n: "Blast Trench Sump (-1 Tier)", d: "Lower thermal trench", x, y, s: 1, r: "haz", col: 0xea580c });
        }
      } else {
        applyStratumRoomCell(type, x, y, w, h, cx, cz, dx, dz, rad, SC.rotPhase, elev, items, I, use);
      }
    }

  }

  // Compute 3D Multi-Elevation & Non-Cardinal Portals, mark 3x3 threshold clearances, and build internal stair transitions
  const portals = computeShowcasePortals(type, w, h, z, elev, isOct, isL, armW, portalMode);
  use("portal_3d");
  for (const p of portals) {
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const px = p.x + i, py = p.y + j;
        if (px >= 1 && py >= 1 && px < w - 1 && py < h - 1 && z[I(px, py)] === 0) {
          z[I(px, py)] = 2;
        }
      }
    }

  }
function ensureShowcasePortalNoWaterAndAllPlanes(portals, w, h, z, elev, items, occ, use, isPuzzle) {
  const I = (x, y) => y * w + x;
  const cx = w >> 1, cz = h >> 1;

  // Issue #6: No room exits on solid water tiles; raise portal exit bridge >= 1 plane above water
  for (const p of portals) {
    let minWaterAdjE = null;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = p.x + dx, ty = p.y + dy;
        const wIdx = items.findIndex(it => it.k === "hazard" && it.x === tx && it.y === ty && isWaterText(`${it.n || ""} ${it.d || ""}`));
        if (wIdx >= 0) {
          const we = elev[I(tx, ty)] || 0;
          minWaterAdjE = minWaterAdjE === null ? we : Math.max(minWaterAdjE, we);
          if (tx === p.x && ty === p.y) {
            items.splice(wIdx, 1);
          }
        }
      }
    }
    if (minWaterAdjE !== null && p.elev <= minWaterAdjE) {
      p.elev = minWaterAdjE + 1;
      elev[I(p.x, p.y)] = p.elev;
      p.label = `${p.role === "ingress" ? "ENTRY" : "EXIT"} BRIDGE · Y=${p.elev >= 0 ? "+" : ""}${p.elev}`;
    }
    z[I(p.x, p.y)] = 2;
  }

  if (isPuzzle) return;

  // Issue #1: Ensure EVERY walkable elevated/sunken plane in Room Organizer has a Stair or Vertical Ladder connecting to it
  const hasWaterAt = (x, y) => items.some(it => it.k === "hazard" && it.x === x && it.y === y && isWaterText(`${it.n || ""} ${it.d || ""}`));
  const isWalk = (x, y) => x >= 1 && y >= 1 && x < w - 1 && y < h - 1 && z[I(x, y)] !== 1 && z[I(x, y)] !== 6 && !hasWaterAt(x, y);
  const reached = new Set();
  const q = [];
  const push = (x, y) => {
    if (!isWalk(x, y)) return;
    const k = `${x},${y}`;
    if (!reached.has(k)) { reached.add(k); q.push([x, y]); }
  };
  for (const p of portals) push(p.x, p.y);
  if (!q.length) push(cx, cz);

  const transAt = (x, y) => items.some(it => ["portal_stair", "ladder", "central_ladder"].includes(it.k) && it.x === x && it.y === y);
  const flood = () => {
    for (let i = 0; i < q.length; i++) {
      const [qx, qy] = q[i];
      const qe = elev[I(qx, qy)];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = qx + dx, ny = qy + dy;
        if (!isWalk(nx, ny)) continue;
        const ne = elev[I(nx, ny)];
        if (ne === qe || transAt(qx, qy) || transAt(nx, ny)) push(nx, ny);
      }
    }
  };
  flood();

  let guard = 0;
  while (guard++ < 10) {
    let best = null, bestScore = 999999;
    for (const rk of reached) {
      const [rx, ry] = rk.split(",").map(Number);
      const re = elev[I(rx, ry)];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = rx + dx, ny = ry + dy;
        if (!isWalk(nx, ny) || reached.has(`${nx},${ny}`)) continue;
        const ne = elev[I(nx, ny)];
        const loIsR = re < ne;
        const loX = loIsR ? rx : nx, loY = loIsR ? ry : ny;
        const loE = Math.min(re, ne), hiE = Math.max(re, ne);
        if (occ.has(I(loX, loY))) continue;
        const score = (Math.abs(ne - re)) * 10 + Math.hypot(nx - cx, ny - cz);
        if (score < bestScore) {
          bestScore = score;
          best = { loX, loY, loE, hiE, upDX: loIsR ? dx : -dx, upDY: loIsR ? dy : -dy, nx, ny };
        }
      }
    }
    if (!best) break;
    occ.add(I(best.loX, best.loY));
    z[I(best.loX, best.loY)] = 2;
    if (best.hiE - best.loE === 1) {
      items.push({
        k: "portal_stair",
        n: `Cliff Terrace Stair (Y=${best.loE} ↔ Y=${best.hiE})`,
        d: "Connects elevated terrace/cliff to lower deck",
        x: best.loX, y: best.loY, s: 1, r: "elev",
        fromElev: best.loE, toElev: best.hiE,
        yaw: Math.atan2(best.upDX, best.upDY)
      });
    } else {
      items.push({
        k: "ladder",
        n: `Vertical Cliff Ladder (Y=${best.loE} ↔ Y=${best.hiE})`,
        d: "Tall vertical ladder climbing to top plane",
        x: best.loX, y: best.loY, s: 1, r: "elev",
        dirX: best.upDX, dirZ: best.upDY,
        fromElev: best.loE, toElev: best.hiE
      });
    }
    use("elev");
    push(best.nx, best.ny);
    flood();
  }
}

  if (type === "puz_powder_warp_spire") {
    for (const p of portals) { z[I(p.x, p.y)] = 2; elev[I(p.x, p.y)] = p.elev; }
  } else {
    solveInternalPortalConnectivity(portals, w, h, z, elev, items, use);
  }
  ensureShowcasePortalNoWaterAndAllPlanes(portals, w, h, z, elev, items, occ, use, isPuzzle);

  const doors = portals.map(p => [p.x, p.y]);
  const add = (k, n, d, x, y, s, r, ex) => {
    const it = Object.assign({ k, n, d, x, y, s: s || 1, r }, ex || {});
    if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1 || z[I(x, y)] === 6 || z[I(x, y)] === 1 || z[I(x, y)] === 2 || occ.has(I(x, y))) return false;
    occ.add(I(x, y));
    items.push(it);
    use(r);
    return true;
  };

  if (type === "sim_ziggurat") {
    add("high", "High Cover (obelisk)", "+40 Def · Ziggurat Obelisk Altar", cx, cz, 1, "set");
    for (const [bx, by] of [[cx - 2, cz - 2], [cx + 2, cz + 2], [cx - 4, cz + 4], [cx + 4, cz - 4]]) {
      add("low", "Low Cover (low_wall)", "+20 Def · Stepped Terrace Parapet", bx, by, 1, "cover");
    }
  } else if (type === "sim_library") {
    for (let y = 2; y < h - 2; y++) {
      const isAisleBreak = (Math.abs(y - cz) <= 1) || (y % 5 === 0);
      if (isAisleBreak) continue;
      for (let x = 3; x < w - 3; x += 3) {
        add("high", "High Cover (obelisk)", "+40 Def · Archive Bookshelf Stack (Aisle Break Enabled)", x, y, 1, "cover");
      }
    }

  } else if (type === "sim_siphonchamber") {
    for (const [px, py] of [[cx - 3, cz - 3], [cx + 3, cz - 3], [cx - 3, cz + 3], [cx + 3, cz + 3]]) {
      add("high", "High Cover (pillar)", "+40 Def · Lowered Crypt Column (Y=-1)", px, py, 1, "cover");
    }
    for (const [sx, sy] of [[cx - 2, cz + 2], [cx + 2, cz + 2]]) {
      add("low", "Low Cover (sarcophagus)", "+20 Def · Lowered Crypt Sarcophagus (Y=-1)", sx, sy, 1, "cover");
    }
  } else if (type === "sim_pillarhall") {
    for (const [px, py] of [[3, 3], [3, 6], [6, 3], [6, 6]]) {
      add("high", "High Cover (pillar)", "+40 Def · Hypostyle Hall Column", px, py, 1, "cover");
    }
  } else if (type === "sim_foundry") {
    for (const [px, py] of [[5, 4], [w - 6, 4], [5, h - 5], [w - 6, h - 5]]) {
      add("high", "High Cover (machine)", "+40 Def · Crane Gantry Stanchion", px, py, 1, "set");
    }
    add("set", "Graviton Lift Terminal", "Vertical lift to suspended crane deck", 4, cz, 1, "set", { col: 0x38bdf8 });
  } else if (type === "sim_observatory") {
    add("set", "Phase Portal A", "Warp Node A Launch Platform", 3, 3, 1, "set", { col: 0x22d3ee });
    add("set", "Phase Portal B", "Warp Node B Receiving Platform", w - 4, h - 4, 1, "set", { col: 0xf472b6 });
    add("high", "High Cover (obelisk)", "+40 Def · Celestial Pylon", cx - 4, cz, 1, "cover");
    add("high", "High Cover (obelisk)", "+40 Def · Celestial Pylon", cx + 4, cz, 1, "cover");
  } else if (type === "sim_citadel") {
    add("set", "Oubliette Graviton Lift", "Drops to subterranean conduit crypt", 4, h - 5, 1, "set", { col: 0x38bdf8 });
    add("high", "High Cover (statue)", "+40 Def · Cathedral Sanctum Pillar", cx - 2, cz - 2, 1, "cover");
    add("high", "High Cover (statue)", "+40 Def · Cathedral Sanctum Pillar", cx + 2, cz + 2, 1, "cover");
    add("low", "Low Cover (sandbags)", "+20 Def · Courtyard Bastion", cx, cz + 3, 1, "cover");
  } else if (type === "sim_prisoncitadel") {
    add("high", "High Cover (pillar)", "+40 Def · Cell Block Watch Pillar", 5, 5, 1, "cover");
    add("high", "High Cover (pillar)", "+40 Def · Cell Block Watch Pillar", w - 6, 5, 1, "cover");
    add("low", "Low Cover (low_wall)", "+20 Def · Skybridge Barricade", cx - 1, cz, 1, "cover");
    add("low", "Low Cover (low_wall)", "+20 Def · Skybridge Barricade", cx, cz, 1, "cover");
  } else if (type === "sim_gargoyle") {
    add("high", "High Cover (statue)", "+40 Def · Ruined Gargoyle Statue", cx - 1, cz - 1, 1, "set");
    add("low", "Low Cover (low_wall)", "+20 Def · Upper Sniper Balcony Parapet", 4, 5, 1, "cover");
    add("low", "Low Cover (low_wall)", "+20 Def · Boss Sanctum Parapet", w - 3, h - 5, 1, "cover");
  } else if (type === "trap_arrow_gauntlet") {
    const triggerKind = mech === "tripwire" ? "tripwire" : mech === "proximity_rune" ? "proximity_rune" : "pressure_plate";
    for (let y = 3; y <= h - 4; y += 3) {
      const sideDir = (beh === "alternating" && (y % 6 === 0)) ? -1 : 1;
      const wallX = sideDir === 1 ? 1 : w - 2;
      add("trap", "Wall Arrow-Slit Launcher", `Mechanism: ${mech} · Behaviour: ${beh} volley`, wallX, y, 1, "trap_mech", { trapKind: "arrow_slit", dir: sideDir });
      add("trap", `Trigger (${mech.replace("_", " ")})`, "Steps or trips fire horizontal & diagonal arrow volleys", cx, y, 1, "trap_mech", { trapKind: triggerKind });
      items.push({ k: "trap", trapKind: "arrow_streak", n: "Arrow Volley Trajectory", d: "Damages both operatives & lured enemies", x: cx, y, s: 1, r: "trap_traj", len: Math.max(6, (w - 4) * 2), dir: sideDir, diag: (y % 6 === 0) ? 0.25 : 0 });
      use("trap_traj");
      const safeX = sideDir === 1 ? w - 3 : 2;
      add("low", "Low Cover (low_wall)", "+20 Def · Safe pocket between arrow volleys", safeX, y + 1, 1, "cover");
    }
  } else if (type === "trap_fireball_furnace") {
    items.push({ k: "trap", trapKind: "fireball_furnace", n: "Central Fireball Rune Furnace", d: `Mechanism: ${mech} · Launches arcing AoE fireballs (${beh})`, x: cx, y: cz, s: 2, r: "trap_mech" });
    use("trap_mech");
    use("trap_traj");
    for (const [px, py] of [[cx - 3, cz - 3], [cx + 3, cz - 3], [cx - 3, cz + 3], [cx + 3, cz + 3]]) {
      add("high", "High Cover (pillar)", "+40 Def · Blocks fireball arcs", px, py, 1, "cover");
    }
    for (const [ox, oy] of [[2, cz - 2], [w - 3, cz + 2]]) {
      add("hazard", "Flammable Oil Spill", "Ignites into Wildfire when struck by Furnace fireballs", ox, oy, 1, "haz", { col: 0x3f2e21 });
    }
  } else if (type === "trap_poison_gas") {
    for (const [vx, vy] of [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]]) {
      add("trap", "Concealed Poison Gas Vent", `Mechanism: ${mech} · Emits toxic cloud (${beh})`, vx, vy, 1, "trap_mech", { trapKind: "poison_vent" });
    }
    add("trap", "Ventilation Control Valve", "Interact (1 AP) to purge poison clouds & seal vents", 1, cz, 1, "set", { trapKind: "vent_valve" });
    add("trap", "Ventilation Control Valve", "Interact (1 AP) to purge poison clouds & seal vents", w - 2, cz, 1, "set", { trapKind: "vent_valve" });

    const spreadRad = beh === "spreading" ? Math.max(3, Math.floor(Math.min(w, h) * 0.34)) : 2;
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        if (Math.hypot(x - cx, y - cz) <= spreadRad && (x + y) % 2 === 0) {
          items.push({ k: "gas", trapKind: "poison_cloud", n: "Lethal Poison Gas Cloud (L2)", d: "Deals poison dmg/turn; ignites with Fire or disperses with Wind", x, y, s: 1, r: "trap_traj" });
          use("trap_traj");
        }
      }
    }
    for (const [px, py] of [[cx - 3, cz - 3], [cx + 3, cz - 3], [cx - 3, cz + 3], [cx + 3, cz + 3]]) {
      add("high", "High Cover (pillar)", "+40 Def · Interior stone column", px, py, 1, "cover");
    }
  } else if (type === "trap_collapsing_floor") {
    const triggerKind = mech === "tripwire" ? "tripwire" : "pressure_plate";
    add("trap", `Weight Threshold (${mech.replace("_", " ")})`, `Behaviour: ${beh} · Triggers floor collapse`, cx, h - 3, 1, "trap_mech", { trapKind: triggerKind });
    add("trap", `Weight Threshold (${mech.replace("_", " ")})`, `Behaviour: ${beh} · Triggers floor collapse`, cx, 2, 1, "trap_mech", { trapKind: triggerKind });
    for (const [px, py] of [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]]) {
      add("high", "High Cover (pillar)", "+40 Def · Solid bedrock anchor", px, py, 1, "cover");
    }
  } else if (type === "trap_blade_corridor") {
    const triggerKind = mech === "pressure_plate" ? "pressure_plate" : "tripwire";
    for (let y = 3; y <= h - 4; y += 3) {
      const side = (beh === "alternating" && (y % 6 === 0)) ? -1 : 1;
      const wallX = side === 1 ? w - 2 : 1;
      add("trap", "Retractable Saw-Blade Mechanism", `Mechanism: ${mech} · Sweeps lane (${beh})`, wallX, y, 1, "trap_traj", { trapKind: "saw_blade", side });
      add("trap", `Corridor Trigger (${mech.replace("_", " ")})`, "Triggers sweeping wall blades", cx, y + 1, 1, "trap_mech", { trapKind: triggerKind });
    }
  }

  initShowcaseRoomSession(`${type}:${w}x${h}:${seed}:${portalMode}`, portals, cx, h - 2);

  let puzzleSpec = null;
  if (isPuzzle) {
    puzzleSpec = buildShowcasePuzzleSpec(type, w, h, z, elev, portals, items, occ, use, seed);
  }
  SC.altPickups = spawnShowcaseAltPickups(w, h, z, elev, portals, items, occ, use, false, null);

  // Scatter faction-themed High/Low cover on remaining eligible interior tiles
  const themeSet = COVER_THEMES[F.coverTheme] || COVER_THEMES.ruins;
  const eligible = [];
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const nearDoor = portals.some(p => Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) <= 2);
      if (z[I(x, y)] === 0 && !occ.has(I(x, y)) && !nearDoor && (Math.abs(x - cx) > 2 || Math.abs(y - cz) > 2)) {
        eligible.push([x, y]);
      }
    }
  }
  for (let k = eligible.length - 1; k > 0; k--) {
    const m = Math.floor(rand() * (k + 1));
    [eligible[k], eligible[m]] = [eligible[m], eligible[k]];
  }
  let hi = items.filter(i => i.k === "high").length;
  let lo = items.filter(i => i.k === "low").length;
  const skipScatter = isPuzzle || ["player_hub", "rotunda", "gauntlet", "trap_blade_corridor", "trap_collapsing_floor"].includes(type);
  const coverTarget = skipScatter ? 0 : Math.min(eligible.length, Math.max(2, Math.round(eligible.length * 0.22)));
  for (let idx = 0; idx < coverTarget; idx++) {
    const [x, y] = eligible[idx];
    if (occ.has(I(x, y))) continue;
    const wantHigh = (hi * 4) < (lo * 3);
    if (wantHigh) {
      const shp = themeSet.FULL[hi % themeSet.FULL.length];
      if (add("high", `High Cover (${shp})`, "+40 Def · Full LoS blocker", x, y, 1, "cover")) hi++;
    } else {
      const shp = themeSet.HALF[lo % themeSet.HALF.length];
      if (add("low", `Low Cover (${shp})`, "+20 Def · Vaultable (1 AP)", x, y, 1, "cover")) lo++;
    }
  }

  const rules = [...new Set(["ring", "door", "portal_3d", "pad", ...Object.keys(used)])];
  return { w, h, z, elev, items, doors, portals, rules, used, eligible: eligible.length, hi, lo, isTrap, isPuzzle, puzzleSpec, mech, beh, portalMode };
}



function getEffectiveElev(compiled, lx, lz) {
  if (!compiled || lx < 0 || lz < 0 || lx >= compiled.w || lz >= compiled.h) return -99;
  const puz = compiled.puzzleSpec;
  const prt = compiled.puzRuntime;
  if (compiled.isPuzzle && puz && prt) {
    if (puz.dynamicBridge && prt.facts[puz.dynamicBridge.fact]) {
      const db = puz.dynamicBridge;
      if (lx >= db.x0 && lx <= db.x1 && lz >= db.y0 && lz <= db.y1) return db.elev;
    }
    if (puz.xRotor && prt.facts) {
      const xr = puz.xRotor;
      const ax = Math.abs(lx - xr.x), ay = Math.abs(lz - xr.y);
      if (ax <= xr.arm && ay <= xr.arm) {
        const phase = Number(prt.facts[xr.phaseFact] || 0) % 2;
        const onArm = phase === 0 ? (lx === xr.x || lz === xr.y) : (Math.abs(ax - ay) <= 1);
        if (onArm) return xr.elev;
      }
    }
    if (puz.siphonDrain && prt.facts[puz.siphonDrain.fact]) {
      const sd = puz.siphonDrain;
      if (lx >= sd.x0 && lx <= sd.x1 && lz >= sd.y0 && lz <= sd.y1) return sd.drainedElev;
    }
  }
  return compiled.elev[lz * compiled.w + lx];
}

function inferOutwardCardinal(p, w, h, z) {
  const edge = String(p.edge || "").toUpperCase();
  const cand = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  let hint = null;
  if (edge.startsWith("N") && !edge.startsWith("NE") && !edge.startsWith("NW")) hint = [0, -1];
  else if (edge.startsWith("S") && !edge.startsWith("SE") && !edge.startsWith("SW")) hint = [0, 1];
  else if (edge.startsWith("W")) hint = [-1, 0];
  else if (edge.startsWith("E")) hint = [1, 0];
  else if (edge.startsWith("NE")) hint = (p.y <= (w - 1 - p.x)) ? [0, -1] : [1, 0];
  else if (edge.startsWith("NW")) hint = (p.y <= p.x) ? [0, -1] : [-1, 0];
  else if (edge.startsWith("SE")) hint = ((h - 1 - p.y) <= (w - 1 - p.x)) ? [0, 1] : [1, 0];
  else if (edge.startsWith("SW")) hint = ((h - 1 - p.y) <= p.x) ? [0, 1] : [-1, 0];

  const distOut = (dx, dz) => {
    let x = p.x, y = p.y;
    for (let step = 1; step <= Math.max(w, h); step++) {
      x += dx; y += dz;
      if (x < 0 || y < 0 || x >= w || y >= h || z[y * w + x] === 6) return step;
    }
    return 999;
  };
  if (hint && distOut(hint[0], hint[1]) <= 4) return hint;
  let best = cand[0], bestD = 999;
  for (const c of cand) {
    const d = distOut(c[0], c[1]);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

function dirToEdgeLabel(dx, dz) {
  if (dz < 0) return "N";
  if (dz > 0) return "S";
  if (dx < 0) return "W";
  return "E";
}

function normalizeCustomPortalsForNonHub(customList, w, h, z, elev, doorOpenings, portals) {
  const I = (x, y) => y * w + x;
  for (const cp of (customList || [])) {
    const edge = cp.edge || "E";
    const frac = Math.max(0.15, Math.min(0.85, Number(cp.frac ?? 0.5)));
    let dx = 0, dz = 0, candidates = [];
    if (edge === "N" || edge === "S") {
      dx = 0; dz = edge === "N" ? -1 : 1;
      const targetX = Math.max(1, Math.min(w - 2, Math.round((w - 1) * frac)));
      for (let off = 0; off < w; off++) {
        for (const sgn of (off === 0 ? [0] : [-1, 1])) {
          const tx = targetX + off * sgn;
          if (tx < 1 || tx >= w - 1) continue;
          let foundY = -1;
          for (let y = (dz < 0 ? 0 : h - 1); (dz < 0 ? y < h - 1 : y > 0); y -= dz) {
            if (z[I(tx, y)] !== 6) { foundY = y; break; }
          }
          if (foundY >= 0) { candidates.push([tx, foundY]); break; }
        }
        if (candidates.length) break;
      }
    } else {
      dx = edge === "W" ? -1 : 1; dz = 0;
      const targetY = Math.max(1, Math.min(h - 2, Math.round((h - 1) * frac)));
      for (let off = 0; off < h; off++) {
        for (const sgn of (off === 0 ? [0] : [-1, 1])) {
          const ty = targetY + off * sgn;
          if (ty < 1 || ty >= h - 1) continue;
          let foundX = -1;
          for (let x = (dx < 0 ? 0 : w - 1); (dx < 0 ? x < w - 1 : x > 0); x -= dx) {
            if (z[I(x, ty)] !== 6) { foundX = x; break; }
          }
          if (foundX >= 0) { candidates.push([foundX, ty]); break; }
        }
        if (candidates.length) break;
      }
    }
    if (!candidates.length) continue;
    const [bx, bz] = candidates[0];
    const ix = Math.max(0, Math.min(w - 1, bx - dx));
    const iz = Math.max(0, Math.min(h - 1, bz - dz));
    const ly = elev[I(ix, iz)] || 0;
    if (z[I(bx, bz)] === 1) z[I(bx, bz)] = 2;
    elev[I(bx, bz)] = ly;
    doorOpenings.add(`${bx},${bz}`);
    portals.push({
      id: cp.id,
      role: cp.role || "egress",
      edge,
      lx: bx, lz: bz, ix, iz, dx, dz,
      localY: ly,
      yaw: Math.atan2(dx, dz),
      label: `CUSTOM (${edge}) · Y=${ly >= 0 ? "+" + ly : ly}`,
      locked: false,
      connectable: true,
      isCustom: true
    });
  }
}

function rotateNonHubData(raw, rotSteps, puzRuntime) {
  const rot = ((rotSteps % 4) + 4) % 4;
  const w0 = raw.w, h0 = raw.h;
  const rotPt = (x, z) => rot === 1 ? [h0 - 1 - z, x] : rot === 2 ? [w0 - 1 - x, h0 - 1 - z] : rot === 3 ? [z, w0 - 1 - x] : [x, z];
  const rotDir = (dx, dz) => rot === 1 ? [-dz, dx] : rot === 2 ? [-dx, -dz] : rot === 3 ? [dz, -dx] : [dx, dz];
  const w = (rot % 2 === 1) ? h0 : w0;
  const h = (rot % 2 === 1) ? w0 : h0;

  const z = new Uint8Array(w * h);
  const elev = new Int8Array(w * h);
  for (let oz = 0; oz < h0; oz++) {
    for (let ox = 0; ox < w0; ox++) {
      const [nx, nz] = rotPt(ox, oz);
      z[nz * w + nx] = raw.z[oz * w0 + ox];
      elev[nz * w + nx] = raw.elev[oz * w0 + ox];
    }
  }

  const doorOpenings = new Set();
  for (const key of raw.doorOpenings) {
    const [ox, oz] = key.split(",").map(Number);
    const [nx, nz] = rotPt(ox, oz);
    doorOpenings.add(`${nx},${nz}`);
  }

  const portals = raw.portals.map(p => {
    const [lx, lz] = rotPt(p.lx, p.lz);
    const [ix, iz] = rotPt(p.ix, p.iz);
    const [dx, dz] = rotDir(p.dx, p.dz);
    const edge = p.connectable ? dirToEdgeLabel(dx, dz) : p.edge;
    return {
      ...p,
      lx, lz, ix, iz, dx, dz,
      edge,
      yaw: p.connectable ? Math.atan2(dx, dz) : (p.yaw - rot * Math.PI * 0.5)
    };
  });

  const items = raw.items.map(it => {
    const [nx, ny] = rotPt(it.x, it.y);
    const out = { ...it, x: nx, y: ny, rotSteps: rot };
    if (it.dirX !== undefined || it.dirZ !== undefined) {
      const [rdx, rdz] = rotDir(it.dirX || 0, it.dirZ || 0);
      out.dirX = rdx; out.dirZ = rdz;
    }
    if (it.yaw !== undefined) {
      out.yaw = it.yaw - rot * Math.PI * 0.5;
    }
    return out;
  });

  let puzzleSpec = raw.puzzleSpec ? { ...raw.puzzleSpec } : null;
  if (puzzleSpec) {
    if (puzzleSpec.channels) {
      puzzleSpec.channels = puzzleSpec.channels.map(ch => ({
        ...ch,
        pts: ch.pts.map(([cx, cy]) => rotPt(cx, cy))
      }));
    }
    if (puzzleSpec.dynamicBridge) {
      const db = puzzleSpec.dynamicBridge;
      const [x0, y0] = rotPt(db.x0, db.y0);
      const [x1, y1] = rotPt(db.x1, db.y1);
      puzzleSpec.dynamicBridge = { ...db, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1) };
    }
    if (puzzleSpec.siphonDrain) {
      const sd = puzzleSpec.siphonDrain;
      const [x0, y0] = rotPt(sd.x0, sd.y0);
      const [x1, y1] = rotPt(sd.x1, sd.y1);
      puzzleSpec.siphonDrain = { ...sd, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1) };
    }
    if (puzzleSpec.xRotor) {
      const [rx, ry] = rotPt(puzzleSpec.xRotor.x, puzzleSpec.xRotor.y);
      puzzleSpec.xRotor = { ...puzzleSpec.xRotor, x: rx, y: ry };
    }
    if (puzzleSpec.opticsBeams) {
      puzzleSpec.opticsBeams = puzzleSpec.opticsBeams.map(bm => {
        const [x0, y0] = rotPt(bm.x0, bm.y0);
        const [x1, y1] = rotPt(bm.x1, bm.y1);
        return { x0, y0, x1, y1 };
      });
    }
    if (puzzleSpec.trapLanes) {
      puzzleSpec.trapLanes = puzzleSpec.trapLanes.map(ln => {
        const [x0, y0] = rotPt(ln.x0, ln.y);
        const [x1, y1] = rotPt(ln.x1, ln.y);
        return { ...ln, x0, y0, x1, y1 };
      });
    }
  }

  return {
    ...raw, w, h, z, elev, doorOpenings, portals, items, puzzleSpec, puzRuntime
  };
}

function compileRoomInstance(room, buildOpts = {}) {
  const cat = ROOM_CATALOG_MAP[room.type] || ROOM_CATALOG[0];
  const factionKey = room.faction || (buildOpts.faction || "hegemony");
  const rot = ((room.rot || 0) % 4 + 4) % 4;
  const customKey = JSON.stringify(room.customPortals || []);
  const cacheKey = [
    room.type, room.w, room.h, factionKey, room.seed, rot,
    room.portalMode || "preset", room.exitPos || "N_center", room.exitElev ?? 1,
    room.mech || "pressure_plate", room.beh || "sequential",
    room.rotPhase || 0, customKey
  ].join("|");

  if (compiledCache.has(cacheKey)) return compiledCache.get(cacheKey);

  _activeBuildOpts = {
    scPortalMode: room.portalMode || "preset",
    scExitPos: room.exitPos || "N_center",
    scExitElev: String(room.exitElev ?? 1),
    scMechanism: room.mech || cat.mech || "pressure_plate",
    scBehaviour: room.beh || cat.beh || "sequential"
  };
  SC.rotPhase = cat.isMultiHub ? rot : (room.rotPhase || 0);
  SC.puzKey = null;
  SC.puzRuntime = null;

  const raw = buildShowcaseRoom(room.type, room.w, room.h, factionKey, room.seed || "room-1");
  const puzRuntime = SC.puzRuntime ? {
    facts: { ...SC.puzRuntime.facts },
    items: new Set(SC.puzRuntime.items),
    cratePos: SC.puzRuntime.cratePos ? { ...SC.puzRuntime.cratePos } : null,
    kegPos: SC.puzRuntime.kegPos ? { ...SC.puzRuntime.kegPos } : null
  } : null;
  _activeBuildOpts = null;

  let compiled;
  if (raw.isMultiHub) {
    // buildMultiPlaneHubBlueprint already applies rot; do NOT double-rotate!
    const doorOpenings = new Set();
    const portals = raw.bp.hubPortals.map((hp, idx) => {
      doorOpenings.add(`${hp.lx},${hp.lz}`);
      return {
        id: `p_${idx}`,
        role: idx === 0 ? "ingress" : "egress",
        edge: hp.edge,
        lx: hp.lx, lz: hp.lz,
        ix: hp.ix, iz: hp.iz,
        dx: hp.dx, dz: hp.dz,
        localY: hp.localY,
        yaw: Math.atan2(hp.dx, hp.dz),
        label: `${idx === 0 ? "ENTRY" : "EXIT"} (${hp.edge} Y=${hp.localY >= 0 ? "+" + hp.localY : hp.localY})`,
        locked: false,
        connectable: true
      };
    });

    // Support user-added custom portals on Multi-Plane Hubs
    for (const cp of (room.customPortals || [])) {
      const edge = cp.edge || "E";
      const frac = Math.max(0.15, Math.min(0.85, Number(cp.frac ?? 0.5)));
      const [dx, dz] = edge === "N" ? [0, -1] : edge === "S" ? [0, 1] : edge === "W" ? [-1, 0] : [1, 0];
      const candidates = raw.bp.multiCells.filter(mc => {
        if (edge === "N") return mc.lz === 0;
        if (edge === "S") return mc.lz === raw.h - 1;
        if (edge === "W") return mc.lx === 0;
        return mc.lx === raw.w - 1;
      });
      if (!candidates.length) continue;
      const target = (edge === "N" || edge === "S") ? Math.round((raw.w - 1) * frac) : Math.round((raw.h - 1) * frac);
      candidates.sort((a, b) => {
        const da = Math.abs(((edge === "N" || edge === "S") ? a.lx : a.lz) - target);
        const db = Math.abs(((edge === "N" || edge === "S") ? b.lx : b.lz) - target);
        return da - db;
      });
      const pick = candidates[0];
      doorOpenings.add(`${pick.lx},${pick.lz}`);
      portals.push({
        id: cp.id, role: "egress", edge,
        lx: pick.lx, lz: pick.lz,
        ix: Math.max(0, Math.min(raw.w - 1, pick.lx - dx)),
        iz: Math.max(0, Math.min(raw.h - 1, pick.lz - dz)),
        dx, dz, localY: pick.ly, yaw: Math.atan2(dx, dz),
        label: `CUSTOM (${edge}) · Y=${pick.ly >= 0 ? "+" + pick.ly : pick.ly}`,
        locked: false, connectable: true, isCustom: true
      });
    }

    // Flatten stacked multiCells into a strict single-column Multi-Tier Cliff layout (no floor below another floor)
    const portalZoneLy = new Map();
    for (const p of portals) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const kx = p.lx + dx, kz = p.lz + dz;
          const pk = `${kx},${kz}`;
          if (!portalZoneLy.has(pk) || (dx === 0 && dz === 0)) {
            portalZoneLy.set(pk, p.localY);
          }
        }
      }
      portalZoneLy.set(`${p.ix},${p.iz}`, p.localY);
    }

    const groupedByXZ = new Map();
    for (const mc of raw.bp.multiCells) {
      const k = `${mc.lx},${mc.lz}`;
      if (!groupedByXZ.has(k)) groupedByXZ.set(k, []);
      groupedByXZ.get(k).push(mc);
    }

    const cliffMultiCells = [];
    const resolvedLyMap = new Map();
    let cliffMinY = 99, cliffMaxY = -99;
    for (const [k, list] of groupedByXZ.entries()) {
      let chosen = list[0];
      if (list.length > 1) {
        if (portalZoneLy.has(k)) {
          const wantLy = portalZoneLy.get(k);
          chosen = list.reduce((a, b) => Math.abs(b.ly - wantLy) < Math.abs(a.ly - wantLy) ? b : a, list[0]);
          chosen = { ...chosen, ly: wantLy, parapetOnly: false };
        } else {
          chosen = list.reduce((a, b) => b.ly > a.ly ? b : a, list[0]);
        }
      } else if (portalZoneLy.has(k)) {
        chosen = { ...chosen, ly: portalZoneLy.get(k), parapetOnly: false };
      }
      cliffMultiCells.push(chosen);
      resolvedLyMap.set(k, chosen.ly);
      if (chosen.ly < cliffMinY) cliffMinY = chosen.ly;
      if (chosen.ly > cliffMaxY) cliffMaxY = chosen.ly;
    }
    if (cliffMinY > cliffMaxY) { cliffMinY = 0; cliffMaxY = 0; }
    raw.bp.multiCells = cliffMultiCells;
    raw.bp.localMinY = cliffMinY;
    raw.bp.localMaxY = cliffMaxY;

    // Re-anchor hub items and stairs/ramps/bridges to the single resolved cliff tier at each (lx, lz)
    const seenHubItems = new Set();
    raw.items = (raw.items || []).filter(it => {
      const rLy = resolvedLyMap.get(`${it.x},${it.y}`);
      if (rLy !== undefined) it.ly = rLy;
      const ik = `${it.x},${it.y},${it.k || ""}`;
      if (seenHubItems.has(ik)) return false;
      seenHubItems.add(ik);
      return true;
    });
    for (const st of (raw.bp.customStairs || [])) {
      const ly0 = resolvedLyMap.get(`${Math.round(st.x0)},${Math.round(st.z0)}`);
      const ly1 = resolvedLyMap.get(`${Math.round(st.x1)},${Math.round(st.z1)}`);
      if (ly0 !== undefined) st.y0 = ly0;
      if (ly1 !== undefined) st.y1 = ly1;
    }
    for (const rm of (raw.bp.customRamps || [])) {
      const ly0 = resolvedLyMap.get(`${Math.round(rm.x0)},${Math.round(rm.z0)}`);
      const ly1 = resolvedLyMap.get(`${Math.round(rm.x1)},${Math.round(rm.z1)}`);
      if (ly0 !== undefined) rm.y0 = ly0;
      if (ly1 !== undefined) rm.y1 = ly1;
    }
    for (const br of (raw.bp.customBridges || [])) {
      const ly0 = resolvedLyMap.get(`${Math.round(br.x0)},${Math.round(br.z0)}`);
      const ly1 = resolvedLyMap.get(`${Math.round(br.x1)},${Math.round(br.z1)}`);
      if (ly0 !== undefined || ly1 !== undefined) {
        br.y0 = Math.max(ly0 ?? br.y0, ly1 ?? br.y0);
      }
    }

    compiled = {
      ...raw,
      factionKey,
      cat,
      doorOpenings,
      portals,
      puzRuntime,
      localMinY: cliffMinY,
      localMaxY: cliffMaxY
    };
  } else {
    const doorOpenings = new Set();
    const normPortals = [];
    const seenBoundary = new Set();
    const I0 = (x, y) => y * raw.w + x;

    raw.portals.forEach((p, idx) => {
      if (p.role === "warp") {
        normPortals.push({
          id: p.id || `warp_${idx}`,
          role: "warp", edge: p.edge,
          lx: p.x, lz: p.y, ix: p.x, iz: p.y, dx: 0, dz: 0,
          localY: p.elev || 0, yaw: p.yaw || 0,
          label: p.label, locked: Boolean(p.locked), connectable: false
        });
        return;
      }
      const [dx, dz] = inferOutwardCardinal(p, raw.w, raw.h, raw.z);
      let bx = p.x, bz = p.y;
      for (let step = 0; step < 6; step++) {
        const nx = bx + dx, ny = bz + dz;
        if (nx < 0 || ny < 0 || nx >= raw.w || ny >= raw.h) break;
        if (raw.z[I0(nx, ny)] === 6) break;
        bx = nx; bz = ny;
        if (raw.z[I0(bx, bz)] === 1) break;
      }
      // Clear wall cells along walk from p -> boundary
      let wx = p.x, wy = p.y;
      for (let step = 0; step <= 6; step++) {
        if (raw.z[I0(wx, wy)] === 1) {
          raw.z[I0(wx, wy)] = 2;
          raw.elev[I0(wx, wy)] = p.elev;
        }
        doorOpenings.add(`${wx},${wy}`);
        if (wx === bx && wy === bz) break;
        wx += dx; wy += dz;
      }
      doorOpenings.add(`${bx},${bz}`);
      const bKey = `${bx},${bz},${dx},${dz}`;
      if (!seenBoundary.has(bKey)) {
        seenBoundary.add(bKey);
        normPortals.push({
          id: p.id || `p_${idx}`,
          role: p.role,
          edge: dirToEdgeLabel(dx, dz),
          lx: bx, lz: bz, ix: p.x, iz: p.y, dx, dz,
          localY: p.elev || 0,
          yaw: Math.atan2(dx, dz),
          label: p.label,
          locked: Boolean(p.locked),
          connectable: true
        });
      }
    });

    normalizeCustomPortalsForNonHub(room.customPortals, raw.w, raw.h, raw.z, raw.elev, doorOpenings, normPortals);

    raw.doorOpenings = doorOpenings;
    raw.portals = normPortals;
    const rotated = rotateNonHubData(raw, rot, puzRuntime);

    let minY = 99, maxY = -99;
    for (let y = 0; y < rotated.h; y++) {
      for (let x = 0; x < rotated.w; x++) {
        if (rotated.z[y * rotated.w + x] === 6) continue;
        const e = rotated.elev[y * rotated.w + x];
        if (e < minY) minY = e;
        if (e > maxY) maxY = e;
      }
    }
    if (minY > maxY) { minY = 0; maxY = 0; }
    compiled = {
      ...rotated,
      factionKey,
      cat,
      localMinY: minY,
      localMaxY: maxY
    };
  }

  // Build occupied footprint cells list & set for fast overlap checks and 2D rendering
  const footprintSet = new Set();
  const footprintList = [];
  if (compiled.isMultiHub) {
    for (const mc of compiled.bp.multiCells) {
      const k = `${mc.lx},${mc.lz}`;
      if (!footprintSet.has(k)) {
        footprintSet.add(k);
        footprintList.push([mc.lx, mc.lz]);
      }
    }
  } else {
    for (let lz = 0; lz < compiled.h; lz++) {
      for (let lx = 0; lx < compiled.w; lx++) {
        if (compiled.z[lz * compiled.w + lx] !== 6) {
          footprintSet.add(`${lx},${lz}`);
          footprintList.push([lx, lz]);
        }
      }
    }
  }
  compiled.footprintSet = footprintSet;
  compiled.footprintList = footprintList;

  if (compiledCache.size > 240) compiledCache.clear();
  compiledCache.set(cacheKey, compiled);
  return compiled;
}

function getRoomPortalWorld(room, portal, compiled = null) {
  const comp = compiled || compileRoomInstance(room);
  return {
    wx: room.gx + portal.lx,
    wz: room.gz + portal.lz,
    wy: room.baseY + portal.localY,
    dx: portal.dx,
    dz: portal.dz,
    portal
  };
}


export {
  applyStratumRoomCell,
  buildMultiPlaneHubBlueprint,
  computeShowcasePortals,
  solveInternalPortalConnectivity,
  buildShowcasePuzzleSpec,
  buildShowcaseRoom,
  buildShowcaseRoomBase,
  getEffectiveElev,
  inferOutwardCardinal,
  dirToEdgeLabel,
  normalizeCustomPortalsForNonHub,
  rotateNonHubData,
  compileRoomInstance,
  getRoomPortalWorld
};
