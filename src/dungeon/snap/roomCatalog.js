// Auto-extracted & modularized from snap_dungeon_v2.html (Pure Room Catalog — zero DOM)

export const CELL_SIZE = 2.0;

const ROOM_TYPES = {
  // Mandatory Progression & Flow
  ingress:            { color: "#38bdf8", label: "Entrance / Ingress Buffer", cat: "flow", shape: "rect" },
  descent:            { color: "#fbbf24", label: "Floor Elevator Exit (C→H→E)", cat: "flow", shape: "rect" },
  antechamber:        { color: "#818cf8", label: "Pre-Vault Antechamber", cat: "flow", shape: "rect" },
  player_hub:         { color: "#10b981", label: "1. Safe Haven Sanctuary", cat: "flow", shape: "oct" },
  crossroads:         { color: "#06b6d4", label: "2. Crossroads / Gatehouse", cat: "flow", shape: "rect" },
  graviton_shaft:     { color: "#22d3ee", label: "3. Graviton Lift Shaft", cat: "flow", shape: "oct" },
  rotunda:            { color: "#eab308", label: "4. Rotunda Turntable", cat: "flow", shape: "oct" },

  // Combat & Multi-Tier Arenas
  sunken_pit:         { color: "#ef4444", label: "5. The Sunken Pit (-1/+1)", cat: "arena", shape: "oct" },
  ziggurat:           { color: "#f59e0b", label: "6. Ziggurat High-Ground", cat: "arena", shape: "oct" },
  grand_atrium:       { color: "#f97316", label: "7. Grand Atrium Coliseum", cat: "arena", shape: "oct" },
  pillar_forest:      { color: "#a855f7", label: "8. Pillar Forest (Hypostyle)", cat: "arena", shape: "rect" },
  concentric_ring:    { color: "#8b5cf6", label: "9. Concentric Ring Fort", cat: "arena", shape: "oct" },
  split_terrace:      { color: "#0ea5e9", label: "10. Split-Elevation Terrace", cat: "arena", shape: "rect" },
  twin_balcony:       { color: "#6366f1", label: "11. Twin-Balcony Overlook", cat: "arena", shape: "rect" },
  bunker_bastion:     { color: "#64748b", label: "12. Bunker / Pillbox Bastion", cat: "fortress", shape: "rect" },
  panopticon:         { color: "#ec4899", label: "13. Panopticon Watchtower", cat: "arena", shape: "oct" },
  cell_block:         { color: "#14b8a6", label: "14. Modular Cell Block", cat: "fortress", shape: "rect" },
  hangar_bay:         { color: "#dc2626", label: "15. Hangar / Boss Coliseum", cat: "boss", shape: "rect" },

  // Hazard, Chasm & Traversal
  split_gorge:        { color: "#84cc16", label: "16. Split-Lane Acid Gorge", cat: "hazard", shape: "rect" },
  gauntlet:           { color: "#f43f5e", label: "17. S-Curve Gauntlet", cat: "hazard", shape: "rect" },
  flooded_chamber:    { color: "#22c55e", label: "18. Flooded Acid Chamber", cat: "hazard", shape: "rect" },
  collapsing_cavern:  { color: "#ea580c", label: "19. Collapsing Cavern", cat: "hazard", shape: "oct" },
  bridge_defense:     { color: "#0284c7", label: "20. Chasm Bridge Defense", cat: "hazard", shape: "rect" },
  cliffside_overhang: { color: "#0d9488", label: "21. Cantilevered Cliffside", cat: "hazard", shape: "rect" },
  shattered_causeway: { color: "#d97706", label: "22. Shattered Magma Causeway", cat: "hazard", shape: "oct" },
  crucible:           { color: "#b91c1c", label: "23. Smelting Vat Crucible", cat: "hazard", shape: "oct" },

  // Ritual, Puzzle & Arcane
  ritual_disruptor:   { color: "#c084fc", label: "24. Ritual Disruptor Altar", cat: "arcane", shape: "oct" },
  twin_portal:        { color: "#e879f9", label: "25. Twin-Portal Chamber", cat: "arcane", shape: "rect" },

  // L-Shaped Footprints
  l_bend_hall:        { color: "#3b82f6", label: "L1. L-Bend Ambush Hall", cat: "fortress", shape: "L" },
  l_keep:             { color: "#ec4899", label: "L2. L-Shaped Warden Keep", cat: "fortress", shape: "L" },
  l_barracks:         { color: "#78716c", label: "L3. Dogleg Bunk Barracks", cat: "fortress", shape: "L" }
};

const COVER_THEMES = {
  ruins:    { FULL: ["pillar", "broken_column", "obelisk", "statue"], HALF: ["low_wall", "rubble", "sarcophagus"] },
  fortress: { FULL: ["pillar", "machine", "obelisk"], HALF: ["crate", "barrel", "sandbags", "low_wall", "table"] },
  cavern:   { FULL: ["stalagmite", "crystal", "pillar"], HALF: ["boulder", "rubble"] },
  nature:   { FULL: ["tree", "stalagmite"], HALF: ["boulder", "rubble", "low_wall"] },
  classic:  { FULL: ["pillar"], HALF: ["crate", "low_wall"] }
};

// Six Major Factions
const FACTIONS = {
  behemoths: {
    name: "Primeval Behemoths",
    coverTheme: "cavern",
    tile: 0x6b5d52, corridor: 0x56493f, wall: 0x8f7c6b,
    lowCover: 0xb59b7c, highCover: 0x4d3f35, mezz: 0x7c6a58,
    conduit: 0x34d399,
    archetypePool: ["sunken_pit", "collapsing_cavern", "cliffside_overhang", "split_gorge", "pillar_forest", "shattered_causeway", "l_bend_hall"],
    l0Hazards: [
      { id: "caustic_acid", name: "Caustic Acid Bile", color: 0x84cc16, desc: "Strips -1 Armor/turn" },
      { id: "oil_slick", name: "Flammable Bio-Oil", color: 0x3f2e21, desc: "Ignites into Wildfire" }
    ],
    l2Hazards: [
      { id: "spore_mist", name: "Amber Spore Cloud", color: 0xa3e635, desc: "-20% Aim; flammable" }
    ],
    roster: {
      mindless: "Cinder-Hare / Spore-Toad",
      mob: "Scale-Plate Raptor & Spit-Drake",
      captain: "Rank II Crag-Horn Herdmaster",
      wardens: ["Thunder-Beak Terror (2×2)", "Cryo-Crest Basilisk (2×2)", "Pyre-Mane Manticore (2×2)"],
      apex: "Ignis-Gorgon, Volcanic Wyrm (4×4)"
    }
  },
  cult: {
    name: "Siphon-Cult of the Void-Eye",
    coverTheme: "ruins",
    tile: 0x4b4859, corridor: 0x3a3747, wall: 0x69647a,
    lowCover: 0x78716c, highCover: 0x2e2a3b, mezz: 0x574c41,
    conduit: 0xc084fc,
    archetypePool: ["ritual_disruptor", "twin_portal", "sunken_pit", "cell_block", "panopticon", "l_barracks", "concentric_ring"],
    l0Hazards: [
      { id: "arcane_echo", name: "Void Arcane Echo", color: 0xa855f7, desc: "Cultists siphon +1 AP / Shield" },
      { id: "blood_mire", name: "Consecrated Blood Mire", color: 0x991b1b, desc: "2x AP cost; feeds Hellions" }
    ],
    l2Hazards: [
      { id: "shadow_smoke", name: "Blight-Carver Smoke", color: 0x475569, desc: "Blocks LoS; -30% Aim" }
    ],
    roster: {
      mindless: "Void-Leech & Siphon Totem",
      mob: "Eye-Bound Cultist & Bone Thrall",
      captain: "Rank II Crimson Taskmaster",
      wardens: ["Siphon Prelate (1×1)", "Crimson Hierophant (1×1)", "Rift-Weaver Cantor (2×2)"],
      apex: "Malakar, Void-Husk Archon (3×3)"
    }
  },
  hegemony: {
    name: "Star-Veiled Hegemony",
    coverTheme: "ruins",
    tile: 0xd6cfc2, corridor: 0xbdb4a4, wall: 0xc9a24a,
    lowCover: 0x94a3b8, highCover: 0x1e3a8a, mezz: 0xe2d9c8,
    conduit: 0x38bdf8,
    archetypePool: ["ziggurat", "grand_atrium", "graviton_shaft", "rotunda", "panopticon", "concentric_ring", "twin_balcony"],
    l0Hazards: [
      { id: "decree_rune", name: "Decree Rune Slab", color: 0xfacc15, desc: "DC 14 Will save or lose 1 AP" },
      { id: "grav_well", name: "High-Gravity Field", color: 0x6366f1, desc: "3x movement AP tax" }
    ],
    l2Hazards: [
      { id: "scrying_veil", name: "Hard-Light Scrying Veil", color: 0x38bdf8, desc: "Cancels actions on failed WIS" }
    ],
    roster: {
      mindless: "Ocular Ophanim & Obelisk Turret",
      mob: "Veiled Proctor & Hallow-Blade",
      captain: "Rank II Proctor-Centurion",
      wardens: ["Ophanim Resonator (2×2)", "Seraphic Judge-Inquisitor (2×2)", "Astral Bastion-Warden (2×2)"],
      apex: "Grand Praetor Vaelen / Lotan-Vael (4×4)"
    }
  },
  iron: {
    name: "Iron-Barrow Reclaimers",
    coverTheme: "fortress",
    tile: 0x52525b, corridor: 0x3f3f46, wall: 0x713f12,
    lowCover: 0x78350f, highCover: 0x27272a, mezz: 0x64748b,
    conduit: 0xf97316,
    archetypePool: ["crucible", "bunker_bastion", "bridge_defense", "cell_block", "crossroads", "l_barracks", "split_terrace"],
    l0Hazards: [
      { id: "conductive_plate", name: "Conductive Foundry Plate", color: 0x0ea5e9, desc: "Arcs Lightning across grid" },
      { id: "molten_slag", name: "Molten Slag Channel", color: 0xea580c, desc: "4 Fire dmg/turn + Burning" }
    ],
    l2Hazards: [
      { id: "scalding_steam", name: "Blinding Scalding Steam", color: 0xcbd5e1, desc: "Blocks LoS; 2 thermal dmg" }
    ],
    roster: {
      mindless: "Maintenance Mote & Steam Turret",
      mob: "Garrison Sentry & Scrap-Roller",
      captain: "Rank II Boilermaker Engineer",
      wardens: ["Chassis-Breaker Bastion (2×2)", "Dynamo Arc-Conductor (2×2)", "Slag-Furnace Juggernaut (2×2)"],
      apex: "Model-Omega Excavator Talos-09 (4×4)"
    }
  },
  natural: {
    name: "Natural Evil",
    coverTheme: "nature",
    tile: 0x3f5236, corridor: 0x2f3e28, wall: 0x3b2f23,
    lowCover: 0x654321, highCover: 0x1e291b, mezz: 0x4d5e3c,
    conduit: 0x2dd4bf,
    archetypePool: ["flooded_chamber", "split_gorge", "cliffside_overhang", "gauntlet", "pillar_forest", "collapsing_cavern", "l_bend_hall"],
    l0Hazards: [
      { id: "mycelial_creep", name: "Neural Mycelial Creep", color: 0x2dd4bf, desc: "Shared pod alert + Lightning arc" },
      { id: "deep_quagmire", name: "Deep Bog Quagmire", color: 0x422006, desc: "4x AP cost; drains 1 AP" }
    ],
    l2Hazards: [
      { id: "toxic_pollen", name: "Hallucinogenic Pollen", color: 0xd946ef, desc: "Poisoned + Disoriented" }
    ],
    roster: {
      mindless: "Glow-Spore Weevil & Corpse-Flower",
      mob: "Chorus Stalker & Blight-Web Lurker",
      captain: "Rank II Spore-Bloated Alpha",
      wardens: ["Mycelial Node-Mother (2×2)", "Venom-Spitter Canopy Wyvern (2×2)", "Mire-Maw Hydra-Toad (2×2)"],
      apex: "Yggdras-Prime, Spore-Heart (4×4)"
    }
  },
  magitech: {
    name: "Magitech-AI (The False Intelligence)",
    coverTheme: "fortress",
    tile: 0x475569, corridor: 0x334155, wall: 0x94a3b8,
    lowCover: 0xb45309, highCover: 0x1e293b, mezz: 0x64748b,
    conduit: 0xe879f9,
    archetypePool: ["rotunda", "graviton_shaft", "twin_portal", "panopticon", "concentric_ring", "bunker_bastion", "twin_balcony"],
    l0Hazards: [
      { id: "circuit_grid", name: "Runic Logic Circuit", color: 0x38bdf8, desc: "Conducts Lightning & spirit pulses" },
      { id: "black_ice", name: "Cryo-Coolant Black Ice", color: 0x7dd3fc, desc: "DC 12 Acrobatics or slide Prone" }
    ],
    l2Hazards: [
      { id: "spectral_mist", name: "Nephilim Spectral Mist", color: 0xe879f9, desc: "Drains 1 Focus; Radiant purges" }
    ],
    roster: {
      mindless: "Mnemonic Drone & Logic Turret",
      mob: "Aegis Automaton & Discordant Amalgam",
      captain: "Rank II Dual-Core Arbitrator",
      wardens: ["Tri-Core Arbitrator (2×2)", "Null-Aegis Warden (2×2)", "Phase-Loom Construct (2×2)"],
      apex: "The Archon Mainframe Naphil-Prime (4×4)"
    }
  }
};

// Deterministic PRNG (Mulberry32)
function createRng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SIMULATOR_ROOM_TYPES = {
  sim_atrium:        { color: "#f43f5e", label: "Sim 1. Atrium / Chasm", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_mezzanine:     { color: "#6366f1", label: "Sim 2. Split Mezzanine", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_amphitheater:  { color: "#10b981", label: "Sim 3. Amphitheater", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_helical:       { color: "#f59e0b", label: "Sim 4. Helical Shaft", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_observatory:   { color: "#38bdf8", label: "Sim 5. Star-Veiled Observatory", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_ziggurat:      { color: "#eab308", label: "Sim 6. Ziggurat Bastion Compound", cat: "sim", shape: "rect", defW: 22, defH: 22 },
  sim_library:       { color: "#06b6d4", label: "Sim 7. Grand Library", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_acidpit:       { color: "#84cc16", label: "Sim 8. Caustic Acid Pit", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_siphonchamber: { color: "#e11d48", label: "Sim 9. Siphon-Cult Chamber", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_cantilever:    { color: "#f97316", label: "Sim 10. Cantilevered Overlook", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_guardroom:     { color: "#0ea5e9", label: "Sim 11. Bi-Level Guardroom", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_foundry:       { color: "#d97706", label: "Sim 12. Suspended Ore-Sieve & Foundry", cat: "sim", shape: "rect", defW: 18, defH: 22 },
  sim_pillarhall:    { color: "#34d399", label: "Sim 13. Pillar Hall, Causeway & Refinery", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_gargoyle:      { color: "#fb7185", label: "Sim 14. Ruined Gargoyle Fortress", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_citadel:       { color: "#818cf8", label: "Sim 15. Multi-Tiered Citadel & Under-Crypt", cat: "sim", shape: "rect", defW: 16, defH: 16 },
  sim_prisoncitadel: { color: "#fbbf24", label: "Sim 16. The Prison Citadel (Cell Blocks)", cat: "sim", shape: "rect", defW: 16, defH: 16 }
};

// Multi-Plane Corner & Showcase Hub Dungeons (from define_resetcameraview_function.html + aether_fracture_multi_level_dungeon_showcase)
const MULTI_PLANE_HUB_TYPES = {
  foundry_volume_shaft:        { color: "#f97316", label: "Hub 0. Foundry Volume (3-Tier Corner)", cat: "hub", shape: "rect", defW: 14, defH: 13 },
  iron_foundry_forge:          { color: "#ea580c", label: "Hub 1. Iron-Barrow Forge (3-Tier Corner)", cat: "hub", shape: "rect", defW: 14, defH: 13 },
  astral_observatory_hub:      { color: "#38bdf8", label: "Hub 2. Star-Veiled Observatory (Corner)", cat: "hub", shape: "rect", defW: 18, defH: 15 },
  central_ladder_well:         { color: "#10b981", label: "Hub 3. Spire Ladder Well (4-Tier Shaft)", cat: "hub", shape: "rect", defW: 14, defH: 14 },
  multi_plane_hub:             { color: "#8b5cf6", label: "Hub 4. Vertical Split Corner Hub", cat: "hub", shape: "rect", defW: 14, defH: 14 },
  bastion_lift_stack:          { color: "#d97706", label: "Hub 5. Bastion Lift Stack & Vaults (5-Tier)", cat: "hub", shape: "rect", defW: 22, defH: 18 },
  leviathan_bone_citadel:      { color: "#84cc16", label: "Hub 6. Leviathan Bone & Acid Citadel", cat: "hub", shape: "rect", defW: 20, defH: 18 },
  colossus_waterfall_ruins:    { color: "#14b8a6", label: "Hub 7. Colossus Jungle Ruins", cat: "hub", shape: "rect", defW: 22, defH: 18 },
  ornate_lab_observatory:      { color: "#eab308", label: "Hub 8. Ornate Lab & Observatory (Rope)", cat: "hub", shape: "rect", defW: 20, defH: 18 },
  astral_waterfall_sanctum:    { color: "#0ea5e9", label: "Hub 9. Astral Waterfall Sanctum (5-Tier)", cat: "hub", shape: "rect", defW: 24, defH: 22 },
  arched_chasm_citadel:        { color: "#64748b", label: "Hub 10. Arched Chasm Citadel (5-Tier)", cat: "hub", shape: "rect", defW: 22, defH: 20 },
  spanners_vertical_connectors:{ color: "#06b6d4", label: "Hub 11. Spanners & Vertical Connectors", cat: "hub", shape: "rect", defW: 18, defH: 16 },
  shoreline_quay_thermal:      { color: "#0284c7", label: "Hub 12. Shoreline, Quay & Thermal Basin", cat: "hub", shape: "rect", defW: 18, defH: 16 }
};

// 30 Stratum Room Archetypes (8-13 Spec Strata × 5 Rooms each, y in [-5, +10])
const STRATUM_GROUPS = [
  {
    id: "stratum_flooded",
    label: "8. Terraced Ruin / Flooded Basin Stratum (5)",
    items: [
      { id: "sunken_cistern_plaza",    name: "31. Sunken Cistern Plaza",    color: "#0284c7", defW: 16, defD: 16, shape: "rect" },
      { id: "cascading_weir_gallery",  name: "32. Cascading Weir Gallery",  color: "#0ea5e9", defW: 18, defD: 16, shape: "rect" },
      { id: "submerged_pillar_vault",  name: "33. Submerged Pillar Vault",  color: "#06b6d4", defW: 16, defD: 18, shape: "rect" },
      { id: "stepped_aqueduct_hall",   name: "34. Stepped Aqueduct Hall",   color: "#0891b2", defW: 16, defD: 20, shape: "rect" },
      { id: "tidal_lock_atrium",       name: "35. Tidal Lock Atrium",       color: "#14b8a6", defW: 18, defD: 18, shape: "oct" }
    ]
  },
  {
    id: "stratum_clockwork",
    label: "9. Clockwork / Turntable Lift Stratum (5)",
    items: [
      { id: "turntable_bridge_rotunda", name: "36. Turntable Bridge Rotunda",   color: "#d97706", defW: 18, defD: 18, shape: "oct" },
      { id: "graviton_lift_shaft",      name: "37. Graviton Lift Shaft",        color: "#f59e0b", defW: 16, defD: 16, shape: "rect" },
      { id: "counterweight_gantry",     name: "38. Counterweight Gantry Room",  color: "#eab308", defW: 18, defD: 16, shape: "rect" },
      { id: "gearwork_switchyard",      name: "39. Gearwork Switchyard",        color: "#f97316", defW: 18, defD: 18, shape: "rect" },
      { id: "pendulum_piston_causeway", name: "40. Pendulum / Piston Causeway", color: "#fb923c", defW: 16, defD: 20, shape: "rect" }
    ]
  },
  {
    id: "stratum_ambush",
    label: "10. Ambush / Chokepoint Labyrinth Stratum (5)",
    items: [
      { id: "dogleg_bunk_barracks",    name: "41. Dogleg Bunk Barracks",     color: "#ef4444", defW: 16, defD: 16, shape: "L" },
      { id: "baffle_arch_ambush_hall", name: "42. Baffle-Arch Ambush Hall",  color: "#f43f5e", defW: 16, defD: 20, shape: "rect" },
      { id: "modular_cell_block",      name: "43. Modular Cell Block",       color: "#e11d48", defW: 18, defD: 18, shape: "rect" },
      { id: "l_bend_warden_keep",      name: "44. L-Bend Warden Keep",       color: "#be123c", defW: 18, defD: 18, shape: "L" },
      { id: "sluice_bulkhead_passage", name: "45. Sluice & Bulkhead Passage",color: "#fb7185", defW: 14, defD: 20, shape: "rect" }
    ]
  },
  {
    id: "stratum_nexus",
    label: "11. Ley-Line / Resonance Nexus Stratum (5)",
    items: [
      { id: "conduit_junction_sanctum",     name: "46. Conduit Junction Sanctum",     color: "#8b5cf6", defW: 18, defD: 18, shape: "oct" },
      { id: "pylon_resonance_chamber",      name: "47. Pylon Resonance Chamber",      color: "#a855f7", defW: 18, defD: 18, shape: "oct" },
      { id: "split_channel_capacitor_hall", name: "48. Split-Channel Capacitor Hall", color: "#c084fc", defW: 16, defD: 20, shape: "rect" },
      { id: "harmonic_bridge_vault",        name: "49. Harmonic Bridge Vault",        color: "#6366f1", defW: 16, defD: 20, shape: "rect" },
      { id: "aether_drain_crucible",        name: "50. Aether Drain Crucible",        color: "#7c3aed", defW: 18, defD: 18, shape: "oct" }
    ]
  },
  {
    id: "stratum_cavern",
    label: "12. Collapsed / Ruptured Cavern Stratum (5)",
    items: [
      { id: "fractured_slab_chasm",        name: "51. Fractured Slab Chasm",        color: "#64748b", defW: 18, defD: 18, shape: "oct" },
      { id: "cave_in_rubble_arena",        name: "52. Cave-In Rubble Arena",        color: "#78716c", defW: 18, defD: 18, shape: "oct" },
      { id: "cantilevered_cliff_overlook", name: "53. Cantilevered Cliff Overlook", color: "#94a3b8", defW: 18, defD: 16, shape: "rect" },
      { id: "fissure_bridge_crossing",     name: "54. Fissure Bridge Crossing",     color: "#475569", defW: 16, defD: 20, shape: "rect" },
      { id: "sinkhole_amphitheater",       name: "55. Sinkhole Amphitheater",       color: "#57534e", defW: 18, defD: 18, shape: "oct" }
    ]
  },
  {
    id: "stratum_garrison",
    label: "13. Garrison / Armory Relay Stratum (5)",
    items: [
      { id: "forward_staging_bastion", name: "56. Forward Staging Bastion", color: "#10b981", defW: 18, defD: 16, shape: "rect" },
      { id: "armory_munitions_vault",  name: "57. Armory & Munitions Vault",color: "#059669", defW: 16, defD: 16, shape: "rect" },
      { id: "rampart_watch_gallery",   name: "58. Rampart Watch-Gallery",   color: "#34d399", defW: 18, defD: 16, shape: "rect" },
      { id: "supply_lift_depot",       name: "59. Supply Lift Depot",       color: "#22c55e", defW: 16, defD: 16, shape: "rect" },
      { id: "gatehouse_ward_room",     name: "60. Gatehouse Ward-Room",     color: "#16a34a", defW: 18, defD: 18, shape: "rect" }
    ]
  }
];
const STRATUM_ROOM_TYPES = {};
STRATUM_GROUPS.forEach(grp => grp.items.forEach(it => {
  STRATUM_ROOM_TYPES[it.id] = { color: it.color, label: it.name, cat: "stratum", shape: it.shape, defW: it.defW, defH: it.defD };
}));

// v8: one-room-deep annex rooms reached through vertical exits (floor plane = exit plane)
const ANNEX_ROOM_TYPES = {
  annex_crypt:     { color: "#7c3aed", label: "Annex: Lower Crypt (exit y<0)", cat: "hazard", shape: "rect", minP: 7, maxP: 9, minD: 7, maxD: 9 },
  annex_mezzhall:  { color: "#0ea5e9", label: "Annex: Mezzanine Hall (exit y=1)", cat: "annex", shape: "rect", minP: 7, maxP: 9, minD: 8, maxD: 10 },
  annex_overlook:  { color: "#f59e0b", label: "Annex: Overlook Corridor (exit y>=2)", cat: "annex", shape: "rect", minP: 10, maxP: 14, minD: 5, maxD: 6 }
};
const roomMeta = t => ROOM_TYPES[t] || SIMULATOR_ROOM_TYPES[t] || MULTI_PLANE_HUB_TYPES[t] || STRATUM_ROOM_TYPES[t] || ANNEX_ROOM_TYPES[t] || ROOM_TYPES.sunken_pit;


const PUZZLE_MODULE_REGISTRY = {
  brazier: {
    id: "brazier", category: "source", spKind: "puz_brazier", version: 1,
    ports: [{ id: "heat", dir: "out", type: "heat" }, { id: "flame", dir: "item-out", type: "item" }],
    recovery: { reversible: true, reaffordance: "relight_brazier" },
    cost: { difficulty: 1 }
  },
  reservoir: {
    id: "reservoir", category: "source", spKind: "puz_reservoir", version: 1,
    ports: [{ id: "flow", dir: "out", type: "flow" }],
    recovery: { reversible: true, reaffordance: "infinite_spring" },
    cost: { difficulty: 1 }
  },
  valve: {
    id: "valve", category: "trigger", spKind: "puz_valve", version: 1,
    ports: [{ id: "flowIn", dir: "in", type: "flow" }, { id: "flowOut", dir: "out", type: "flow" }],
    recovery: { reversible: true, reaffordance: "toggle_valve" },
    cost: { difficulty: 1 }
  },
  ice_barrier: {
    id: "ice_barrier", category: "barrier", spKind: "puz_ice_barrier", version: 1,
    ports: [{ id: "heat", dir: "in", type: "heat", multi: true }, { id: "clear", dir: "out", type: "signal" }],
    methods: [
      { id: "brazier_heat", needs: ["brazier_heat"] },
      { id: "flame_spell", needs: ["fire"], shortcut: true },
      { id: "heavy_shatter", needs: ["heavy-tool"], shortcut: true }
    ],
    clues: [{ id: "water_stain", kind: "clue_water", color: 0x38bdf8, text: "Frost condensate & melt groove toward brazier" }],
    recovery: { reversible: false, reaffordance: "brazier_always_lit" },
    cost: { difficulty: 2 }
  },
  waterwheel: {
    id: "waterwheel", category: "converter", spKind: "puz_waterwheel", version: 1,
    ports: [{ id: "flow", dir: "in", type: "flow" }, { id: "rotation", dir: "out", type: "force" }],
    clues: [{ id: "water_stain", kind: "clue_water", color: 0x06b6d4, text: "Wet moss trail tracing uphill to Floodgate Valve" }],
    recovery: { reversible: true },
    cost: { difficulty: 2 }
  },
  generator: {
    id: "generator", category: "converter", spKind: "puz_generator", version: 1,
    ports: [{ id: "rotation", dir: "in", type: "force" }, { id: "power", dir: "out", type: "power" }],
    recovery: { reversible: true },
    cost: { difficulty: 2 }
  },
  crystal_chain: {
    id: "crystal_chain", category: "converter", spKind: "puz_crystal_chain", version: 1,
    ports: [{ id: "power", dir: "in", type: "power", multi: true }, { id: "charged", dir: "out", type: "signal" }],
    methods: [
      { id: "dynamo_power", needs: ["power"] },
      { id: "lightning_arc", needs: ["lightning"], shortcut: true }
    ],
    clues: [{ id: "rune_conduit", kind: "clue_rune", color: 0x22d3ee, text: "Glowing ley-line trace linking generator to pylon" }],
    recovery: { reversible: true },
    cost: { difficulty: 2 }
  },
  rope_restraint: {
    id: "rope_restraint", category: "barrier", spKind: "puz_rope_restraint", version: 1,
    ports: [{ id: "heat", dir: "in", type: "heat", multi: true }, { id: "released", dir: "out", type: "signal" }],
    methods: [
      { id: "torch_burn", needs: ["flame"] },
      { id: "blade_cut", needs: ["blade"], shortcut: true }
    ],
    clues: [{ id: "scorch_mark", kind: "clue_scorch", color: 0xf97316, text: "Charred rope fibers & ash near counterweight winch" }],
    recovery: { reversible: false, reaffordance: "latch_and_blade_backup" },
    cost: { difficulty: 1 }
  },
  counterweight: {
    id: "counterweight", category: "mover", spKind: "puz_counterweight", version: 1,
    ports: [{ id: "released", dir: "in", type: "signal" }, { id: "impact", dir: "out", type: "force" }],
    recovery: { reversible: false, reaffordance: "latch_impact_persistent" },
    cost: { difficulty: 2 }
  },
  crate: {
    id: "crate", category: "item", spKind: "puz_crate", version: 1,
    ports: [{ id: "weight", dir: "item-out", type: "item" }],
    recovery: { reversible: true, reaffordance: "respawn_crate_anchor" },
    cost: { difficulty: 1 }
  },
  pressure_plate: {
    id: "pressure_plate", category: "trigger", spKind: "puz_plate", version: 1,
    ports: [{ id: "weight", dir: "in", type: "force", multi: true }, { id: "pressed", dir: "out", type: "signal" }],
    clues: [{ id: "rune_plate", kind: "clue_rune", color: 0xfbbf24, text: "Matching inlaid pressure sigil matching exit gate" }],
    recovery: { reversible: true, reaffordance: "resettable_sensor" },
    cost: { difficulty: 1 }
  },
  lever: {
    id: "lever", category: "trigger", spKind: "puz_lever", version: 1,
    ports: [{ id: "signal", dir: "out", type: "signal" }],
    clues: [{ id: "rune_lever", kind: "clue_rune", color: 0x38bdf8, text: "Conduit wire trailing directly toward mechanism" }],
    recovery: { reversible: true, reaffordance: "toggle_lever" },
    cost: { difficulty: 1 }
  },
  key_pedestal: {
    id: "key_pedestal", category: "item", spKind: "puz_key_pedestal", version: 1,
    ports: [{ id: "keyItem", dir: "item-out", type: "item" }],
    recovery: { reversible: true, reaffordance: "persistent_inventory_key" },
    cost: { difficulty: 1 }
  },
  trap_emitter: {
    id: "trap_emitter", category: "hazard", spKind: "puz_trap_emitter", version: 1,
    ports: [{ id: "control", dir: "in", type: "signal", multi: true }, { id: "safe", dir: "out", type: "signal" }],
    clues: [{ id: "scorch_trap", kind: "clue_scorch", color: 0xf43f5e, text: "Pockmarked walls & scorch vents showing firing lane" }],
    recovery: { reversible: true, reaffordance: "worst_case_timing_safe_window" },
    cost: { difficulty: 2 }
  },
  exit_gate: {
    id: "exit_gate", category: "terminal", spKind: "puz_plate", version: 1,
    ports: [{ id: "unlock", dir: "in", type: "signal" }, { id: "access", dir: "out", type: "access" }],
    recovery: { reversible: false, reaffordance: "latch_gate_open" },
    cost: { difficulty: 1 }
  },
  solar_emitter: {
    id: "solar_emitter", category: "source", spKind: "puz_solar_emitter", version: 1,
    ports: [{ id: "beam", dir: "out", type: "beam" }],
    recovery: { reversible: true, reaffordance: "perpetual_solar_emitter" },
    cost: { difficulty: 1 }
  },
  mirror_pylon: {
    id: "mirror_pylon", category: "converter", spKind: "puz_mirror_pylon", version: 1,
    ports: [{ id: "beamIn", dir: "in", type: "beam" }, { id: "beamOut", dir: "out", type: "beam" }],
    clues: [{ id: "lens_trace", kind: "clue_rune", color: 0xfacc15, text: "Prismatic floor notches showing mirror reflection angles" }],
    recovery: { reversible: true, reaffordance: "rotate_mirror_cycle" },
    cost: { difficulty: 2 }
  },
  light_sensor: {
    id: "light_sensor", category: "trigger", spKind: "puz_light_sensor", version: 1,
    ports: [{ id: "beamIn", dir: "in", type: "beam" }, { id: "lit", dir: "out", type: "signal" }],
    clues: [{ id: "lens_sensor", kind: "clue_rune", color: 0x38bdf8, text: "Optical receptor prism aligned with mirror corridor" }],
    recovery: { reversible: true, reaffordance: "resettable_sensor" },
    cost: { difficulty: 1 }
  },
  rotating_x_bridge: {
    id: "rotating_x_bridge", category: "mover", spKind: "puz_rotating_x", version: 1,
    ports: [{ id: "powerIn", dir: "in", type: "power" }, { id: "powerOut", dir: "out", type: "power" }],
    clues: [{ id: "rotor_ring", kind: "clue_rune", color: 0x06b6d4, text: "Copper rotor ring conducts power across chasm when aligned" }],
    recovery: { reversible: true, reaffordance: "rotate_x_cycle" },
    cost: { difficulty: 2 }
  },
  track_lift: {
    id: "track_lift", category: "mover", spKind: "puz_track_lift", version: 1,
    ports: [{ id: "powerIn", dir: "in", type: "power" }, { id: "delivered", dir: "out", type: "signal" }],
    recovery: { reversible: true, reaffordance: "motorized_rail_shuttle" },
    cost: { difficulty: 2 }
  },
  rune_pillar: {
    id: "rune_pillar", category: "trigger", spKind: "puz_rune_pillar", version: 1,
    ports: [{ id: "chime", dir: "out", type: "signal" }],
    clues: [{ id: "rune_seq", kind: "clue_rune", color: 0xfbbf24, text: "Ordered glyph bands (1 → 2 → 3) mark safe activation order" }],
    recovery: { reversible: true, reaffordance: "reset_wrong_sequence" },
    cost: { difficulty: 2 }
  },
  siphon_drain: {
    id: "siphon_drain", category: "trigger", spKind: "puz_siphon_drain", version: 1,
    ports: [{ id: "drain", dir: "out", type: "flow" }],
    clues: [{ id: "siphon_mark", kind: "clue_water", color: 0x22d3ee, text: "Sunken sluice grate drains flooded basin water onto stone floor" }],
    recovery: { reversible: true, reaffordance: "toggle_siphon_drain" },
    cost: { difficulty: 2 }
  },
  powder_keg: {
    id: "powder_keg", category: "item", spKind: "puz_powder_keg", version: 1,
    ports: [{ id: "blast", dir: "out", type: "heat" }],
    methods: [
      { id: "wind_shove_ignite", needs: ["fire"] },
      { id: "blade_spark", needs: ["blade"], shortcut: true }
    ],
    clues: [{ id: "powder_trail", kind: "clue_scorch", color: 0xf97316, text: "Black-powder trail leading between barrel rack and cracked wall" }],
    recovery: { reversible: true, reaffordance: "respawn_powder_keg" },
    cost: { difficulty: 2 }
  },
  cracked_wall: {
    id: "cracked_wall", category: "barrier", spKind: "puz_cracked_wall", version: 1,
    ports: [{ id: "blast", dir: "in", type: "heat", multi: true }, { id: "breached", dir: "out", type: "signal" }],
    methods: [
      { id: "keg_detonation", needs: ["heat"] },
      { id: "fire_blade_breach", needs: ["fire"], shortcut: true }
    ],
    clues: [{ id: "fracture_glow", kind: "clue_scorch", color: 0xf43f5e, text: "Unstable fault-line fissures across fractured masonry wall" }],
    recovery: { reversible: false, reaffordance: "keg_respawns_until_breached" },
    cost: { difficulty: 2 }
  },
  phase_warp: {
    id: "phase_warp", category: "mover", spKind: "puz_phase_warp", version: 1,
    ports: [{ id: "powerIn", dir: "in", type: "power" }, { id: "linked", dir: "out", type: "signal" }],
    clues: [{ id: "phase_glyph", kind: "clue_rune", color: 0x38bdf8, text: "Twin astral warp rings link disconnected elevation cliffs once charged" }],
    recovery: { reversible: true, reaffordance: "perpetual_powered_warp" },
    cost: { difficulty: 2 }
  }
};

const SUBSTRATE_BIOMES = {
  water: { id: "water", label: "Water Sea",  color: 0x0284c7, deepColor: 0x0369a1, bubbleCol: 0x67e8f9, l0Name: "Deep Sea Water Channel",   l0Desc: "Non-traversable open water linking island basins", l0Match: /water|lagoon|river|aqueduct|flood|spring|sea/i, opacity: 0.72 },
  lava:  { id: "lava",  label: "Lava Floor", color: 0xea580c, deepColor: 0x9a3412, bubbleCol: 0xff6b2b, l0Name: "Molten Lava Sea Flow",     l0Desc: "Non-traversable magma sea linking lava vents",   l0Match: /lava|magma|molten|slag|thermal|fire/i,           opacity: 0.86 },
  rock:  { id: "rock",  label: "Rock Floor", color: 0x57534e, deepColor: 0x292524, bubbleCol: 0xa8a29e, l0Name: "Fractured Basalt Ledge",   l0Desc: "Walkable stone shelf & rocky outcrop",           l0Match: /rubble|chasm|pit|boulder|stone|rock/i,           opacity: 0.94 },
  acid:  { id: "acid",  label: "Acid Basin", color: 0x65a30d, deepColor: 0x3f6212, bubbleCol: 0xa3e635, l0Name: "Caustic Acid Sea Channel", l0Desc: "Corrosive caustic pool linking bile basins",     l0Match: /acid|caustic|spore|mire|bog|sludge/i,            opacity: 0.76 },
  void:  { id: "void",  label: "Astral Void",color: 0x1e1b4b, deepColor: 0x0f172a, bubbleCol: 0x818cf8, l0Name: "Aether Rift Abyss",        l0Desc: "Sub-plane rift beneath suspended islands",       l0Match: /void|arcane|rift|grav/i,                         opacity: 0.56 }
};

function resolveFloorSubstrate(substrateKey, factionKey) {
  if (substrateKey && substrateKey !== "auto" && SUBSTRATE_BIOMES[substrateKey]) {
    return SUBSTRATE_BIOMES[substrateKey];
  }
  if (factionKey === "natural") return SUBSTRATE_BIOMES.water;
  if (factionKey === "iron") return SUBSTRATE_BIOMES.lava;
  if (factionKey === "behemoths") return SUBSTRATE_BIOMES.acid;
  if (factionKey === "magitech") return SUBSTRATE_BIOMES.void;
  return SUBSTRATE_BIOMES.rock;
}

function isCellNonTraversableWaterOrHazard(c) {
  if (!c) return true;
  if (c.terrain === "chasm_bridge" || c.terrain === "island_bridge") return false;
  if (c.nonTraversable) return true;
  if (c.l0) {
    const txt = `${c.l0.id || ""} ${c.l0.name || ""} ${c.l0.desc || ""}`;
    if (/water|lagoon|river|flood|spring|sea|lava|magma|molten|slag|deep_quagmire/i.test(txt)) return true;
  }
  return false;
}

function evalPuzzleExpr(expr, facts) {
  if (typeof expr === "boolean") return expr;
  if (typeof expr === "number") return expr;
  if (typeof expr === "string") return Boolean(facts[expr]);
  if (!Array.isArray(expr)) return false;
  const op = expr[0];
  if (op === "and") return expr.slice(1).every(sub => Boolean(evalPuzzleExpr(sub, facts)));
  if (op === "or") return expr.slice(1).some(sub => Boolean(evalPuzzleExpr(sub, facts)));
  if (op === "not") return !Boolean(evalPuzzleExpr(expr[1], facts));
  if (op === "gte") {
    const lhs = typeof expr[1] === "string" ? (Number(facts[expr[1]]) || 0) : Number(evalPuzzleExpr(expr[1], facts));
    const rhs = typeof expr[2] === "string" ? (Number(facts[expr[2]]) || 0) : Number(expr[2]);
    return lhs >= rhs;
  }
  if (op === "eq") {
    const lhs = typeof expr[1] === "string" ? (Number(facts[expr[1]]) || 0) : Number(evalPuzzleExpr(expr[1], facts));
    const rhs = typeof expr[2] === "string" ? (Number(facts[expr[2]]) || 0) : Number(expr[2]);
    return lhs === rhs;
  }
  return false;
}

function evaluatePuzzleState(state, rules) {
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 24) {
    changed = false;
    for (const rule of rules) {
      if (rule.kind === "sensor" || rule.kind === "ext") continue;
      const val = evalPuzzleExpr(rule.expr, state.facts);
      if (rule.kind === "latch") {
        if (val && !state.facts[rule.id]) {
          state.facts[rule.id] = true;
          changed = true;
        }
      } else if (rule.kind === "accum") {
        const nextNum = val ? Math.max(Number(state.facts[rule.id]) || 0, rule.max || 1) : (Number(state.facts[rule.id]) || 0);
        if (nextNum !== state.facts[rule.id]) {
          state.facts[rule.id] = nextNum;
          changed = true;
        }
      } else {
        // live rule recomputed each tick
        if (Boolean(state.facts[rule.id]) !== Boolean(val)) {
          state.facts[rule.id] = Boolean(val);
          changed = true;
        }
      }
    }

  }
  return state;
}


function chooseConnectorStyle(fromRoom, toRoom, worldY, isMainPath, isLoop) {
  const apexLike = ["apex", "antechamber"].includes(toRoom.roleTag) ||
    ["antechamber"].includes(fromRoom.roleTag) ||
    ["grand_atrium", "hangar_bay", "ziggurat", "sim_citadel", "sim_foundry"].includes(toRoom.type);
  if (apexLike) return { style: "viaduct", widthM: 5.0, label: "Grand Viaduct (5.0m)" };

  const fortifiedLike = isMainPath && (
    ["warden", "descent", "haven"].includes(toRoom.roleTag) ||
    ["bunker_bastion", "l_keep", "sim_guardroom", "bridge_defense", "sim_prisoncitadel"].includes(toRoom.type)
  );
  if (fortifiedLike) return { style: "fortified", widthM: 3.4, label: "Fortified Breach Hall (3.4m)" };

  const catwalkLike = !isMainPath || isLoop || worldY >= 1 ||
    ["sim_cantilever", "sim_observatory", "cliffside_overhang", "split_gorge", "rotunda"].includes(toRoom.type) ||
    ["sim_cantilever", "sim_observatory"].includes(fromRoom.type);
  if (catwalkLike) {
    const w = (isLoop || worldY >= 1) ? 1.0 : 1.4;
    return { style: "catwalk", widthM: w, label: `Tactical Catwalk (${w.toFixed(1)}m)` };
  }
  return { style: "passage", widthM: 2.2, label: "Modular Stone Passage (2.2m)" };
}

function isElementalRoomType(type) {
  return /^(flooded_chamber|split_gorge|shattered_causeway|crucible|collapsing_cavern|sim_acidpit|sim_foundry|sim_siphonchamber|foundry_volume_shaft|iron_foundry_forge|trap_poison_gas|shoreline_quay_thermal|sunken_cistern_plaza|cascading_weir_gallery|submerged_pillar_vault|tidal_lock_rotunda|aether_drain_crucible|pylon_resonance_chamber|split_channel_capacitor_hall|harmonic_bridge_vault|sluice_bulkhead_passage|puz_hydro_dynamo|puz_thermal_crucible|puz_siphon_vault|puz_mirror_observatory)$/.test(type || "");
}

function isWaterText(txt) {
  if (!txt) return false;
  if (/lava|magma|molten|slag|acid|caustic/i.test(txt)) return false;
  return /water|lagoon|aqueduct|flood|river|spring|sea|cistern|weir|submerged|tidal/i.test(txt);
}


const TRAP_ROOM_TYPES = {
  trap_arrow_gauntlet:  { color: "#f59e0b", label: "Trap 1. Arrow Gauntlet", cat: "trap", shape: "rect", defW: 12, defH: 20, mech: "pressure_plate", beh: "alternating" },
  trap_spike_pit:       { color: "#ef4444", label: "Trap 2. Spike Pit Chamber", cat: "trap", shape: "rect", defW: 16, defH: 16, mech: "pressure_plate", beh: "delayed" },
  trap_fireball_furnace:{ color: "#f97316", label: "Trap 3. Fireball Furnace", cat: "trap", shape: "oct",  defW: 18, defH: 18, mech: "proximity_rune", beh: "sequential" },
  trap_poison_gas:      { color: "#84cc16", label: "Trap 4. Poison Gas Chamber", cat: "trap", shape: "rect", defW: 16, defH: 16, mech: "timed_vent",     beh: "spreading" },
  trap_collapsing_floor:{ color: "#ea580c", label: "Trap 5. Collapsing Floor", cat: "trap", shape: "rect", defW: 16, defH: 18, mech: "pressure_plate", beh: "delayed" },
  trap_blade_corridor:  { color: "#e11d48", label: "Trap 6. Blade Corridor", cat: "trap", shape: "rect", defW: 10, defH: 20, mech: "tripwire",       beh: "alternating" }
};

const PUZZLE_ROOM_TYPES = {
  puz_hydro_dynamo:      { color: "#06b6d4", label: "Puzzle 1. Hydraulic Dynamo Lock (5 Planes)",       cat: "puzzle", shape: "rect", defW: 16, defH: 18 },
  puz_rope_chasm:        { color: "#f97316", label: "Puzzle 2. Counterweight Rope Chasm (4 Planes)",    cat: "puzzle", shape: "rect", defW: 16, defH: 18 },
  puz_thermal_crucible:  { color: "#ef4444", label: "Puzzle 3. Thermal Ice Crucible (4 Planes)",        cat: "puzzle", shape: "oct",  defW: 18, defH: 18 },
  puz_crate_plate:       { color: "#fbbf24", label: "Puzzle 4. Crate & Plate Weight Vault (3 Planes)",  cat: "puzzle", shape: "rect", defW: 16, defH: 18 },
  puz_trap_bypass:       { color: "#84cc16", label: "Puzzle 5. Trap-Bypass Valve Gallery (6 Planes)",   cat: "puzzle", shape: "rect", defW: 16, defH: 20 },
  puz_prismatic_sanctum: { color: "#a855f7", label: "Puzzle 6. Prismatic Conduit Sanctuary (7 Planes)", cat: "puzzle", shape: "rect", defW: 18, defH: 20 },
  puz_mirror_observatory:{ color: "#facc15", label: "Puzzle 7. Prism Mirror Observatory (5 Planes)",    cat: "puzzle", shape: "rect", defW: 18, defH: 20 },
  puz_rotating_x_bridge: { color: "#22d3ee", label: "Puzzle 8. Conductive X-Rotor & Lift (5 Planes)",   cat: "puzzle", shape: "rect", defW: 18, defH: 20 },
  puz_siphon_vault:      { color: "#0ea5e9", label: "Puzzle 9. Sunken Siphon & Rune Vault (5 Planes)",  cat: "puzzle", shape: "rect", defW: 18, defH: 20 },
  puz_powder_warp_spire: { color: "#f97316", label: "Puzzle 10. Powder Keg & Phase Spire (6 Planes)",   cat: "puzzle", shape: "rect", defW: 18, defH: 20 }
};

const SC_DOORS = {
  sim_atrium: ["N", "S"], sim_mezzanine: ["N", "S"], sim_amphitheater: ["N", "S"], sim_helical: ["N", "S"],
  sim_observatory: ["N", "S"], sim_ziggurat: ["N", "S", "E", "W"], sim_library: ["N", "S"], sim_acidpit: ["N", "S"],
  sim_siphonchamber: ["N", "S"], sim_cantilever: ["N", "S"], sim_guardroom: ["N", "S"], sim_foundry: ["N", "S"],
  sim_pillarhall: ["N", "S"], sim_gargoyle: ["N", "S"], sim_citadel: ["N", "S"], sim_prisoncitadel: ["N", "S"],
  trap_arrow_gauntlet: ["N", "S"], trap_spike_pit: ["N", "S"], trap_fireball_furnace: ["N", "S", "E", "W"],
  trap_poison_gas: ["N", "S"], trap_collapsing_floor: ["N", "S"], trap_blade_corridor: ["N", "S"],
  puz_hydro_dynamo: ["N", "S"], puz_rope_chasm: ["N", "S"], puz_thermal_crucible: ["N", "S"],
  puz_crate_plate: ["N", "S"], puz_trap_bypass: ["N", "S"], puz_prismatic_sanctum: ["N", "S"],
  puz_mirror_observatory: ["N", "S"], puz_rotating_x_bridge: ["N", "S"],
  puz_siphon_vault: ["N", "S"], puz_powder_warp_spire: ["N", "S"],
  ...Object.fromEntries(Object.entries(STRATUM_ROOM_TYPES).map(([k, v]) => [k, v.shape === "L" ? ["N", "E"] : v.shape === "oct" ? ["N", "S", "E", "W"] : ["N", "S"]])),
  player_hub: ["S", "E", "W"], crossroads: ["N", "S", "E", "W"], graviton_shaft: ["N", "S", "E", "W"], rotunda: ["N", "S", "E", "W"],
  sunken_pit: ["N", "S"], ziggurat: ["N", "S", "E", "W"], grand_atrium: ["N", "S", "E", "W"], pillar_forest: ["N", "S", "E", "W"],
  concentric_ring: ["N", "S", "E", "W"], split_terrace: ["N", "S"], twin_balcony: ["N", "S"], bunker_bastion: ["N", "S"],
  panopticon: ["N", "S", "E", "W"], cell_block: ["N", "S"], hangar_bay: ["N", "S", "E", "W"],
  split_gorge: ["N", "S"], gauntlet: ["N", "S"], flooded_chamber: ["N", "S"], collapsing_cavern: ["N", "S"],
  bridge_defense: ["N", "S"], cliffside_overhang: ["N", "S", "W"], shattered_causeway: ["N", "S", "E", "W"], crucible: ["N", "S", "E", "W"],
  ritual_disruptor: ["N", "S"], twin_portal: ["N", "S"],
  l_bend_hall: ["N", "E"], l_keep: ["N", "E"], l_barracks: ["N", "E"],
  ingress: ["S"], descent: ["N"], antechamber: ["S", "N"]
};

const SC_RULES = {
  ring: ["Threshold ring", "Wall-adjacent cells stay clear of props so units can path along every wall."],
  door: ["Door clearance 3×3", "No props within 1 tile of a door, portal, or stair (threshold clearance invariant)."],
  pad: ["Center pad", "Reserved for the centerpiece: boss, pod anchor, altar, smelting vat, or central trap core."],
  portal_3d: ["Multi-Plane & Non-Cardinal Portals", "Entry (Cyan) and Exit (Amber) portals support Y=-1..+3 elevations, off-center bays, and 45° corners."],
  elev: ["Multi-Tier Elevation & Transit", "Elevated decks (+1/+2/+3) and sunken pits (-1) auto-connect to portals via stepped stairs & edge ladders."],
  cover: ["Themed Cover Budget", "22–24% of eligible interior tiles get faction-themed High/Low cover without blocking trap lines."],
  set: ["Archetype Set-Pieces", "Bespoke fixtures (Furnace Core, Vent Valves, Phase Portals, Warding Crystals)."],
  trap_mech: ["Trap Mechanism (Triggers)", "Pressure plates, tripwires, proximity runes, or wall slits wired to fire hazards."],
  trap_traj: ["Trap Trajectory & Behaviour", "Horizontal/diagonal arrow volleys, fireball arcs, sweeping blades, or spreading gas."],
  haz: ["Hazards & Conduits", "L0 hazards (Spike Pit, Acid, Magma, Oil, Cracked Floor) and L2 Poison Gas clouds."],
  puz_flow: ["Hydraulic & Conduit Network", "Downhill water channels and ley-line circuits connecting sources to locks."],
  puz_clue: ["Environmental Signposting", "Visual floor clues (frost melt grooves, wet moss trails, scorch fibers, runes)."],
  puz_gate: ["Monotone Puzzle Lock", "Egress Portal stays sealed until all required module conditions latch open."]
};


const SHELL_TYPES = {
  shell_walled:    { label: "Shell 1 · Walled Room",            color: "#94a3b8", defW: 15, defH: 15, wall: { N: "full", E: "full", S: "full", W: "full" } },
  shell_open:      { label: "Shell 2 · Open Room",              color: "#fbbf24", defW: 15, defH: 15, wall: { N: "open", E: "open", S: "open", W: "open" } },
  shell_platform:  { label: "Shell 3 · Elevated Platform",      color: "#f97316", defW: 15, defH: 15, wall: { N: "full", E: "railing", S: "railing", W: "railing" },
                     fn: (e, w, h) => { for (let y = 4; y <= h - 5; y++) for (let x = 4; x <= w - 5; x++) e[y * w + x] = 1; } },
  shell_multilevel:{ label: "Shell 4 · Multi-Level Room",       color: "#a855f7", defW: 15, defH: 15, wall: { N: "full", E: "ruined", S: "railing", W: "windowed" },
                     fn: (e, w, h) => { for (let y = 3; y <= 8; y++) for (let x = 3; x <= w - 4; x++) e[y * w + x] = y <= 5 ? 2 : 1; } },
  shell_partial:   { label: "Shell 5 · Partial Walls & Walkway",color: "#22d3ee", defW: 15, defH: 15, wall: { N: "arched", E: "windowed", S: "ruined", W: "windowed" },
                     fn: (e, w, h) => { for (let y = 2; y <= 4; y++) for (let x = 3; x <= w - 4; x++) e[y * w + x] = 1; } },
  shell_atrium:    { label: "Shell 6 · Open Atrium",            color: "#f472b6", defW: 18, defH: 18, wall: { N: "railing", E: "open", S: "open", W: "open" },
                     fn: (e, w, h) => { for (let y = 4; y <= h - 5; y++) for (let x = 4; x <= w - 5; x++) e[y * w + x] = 1; } },
  shell_cliff_open:{ label: "Cliff A · Open Cliff Platform",    color: "#38bdf8", defW: 15, defH: 15, wall: { N: "open", E: "open", S: "open", W: "open" } },
  shell_cliff_fort:{ label: "Cliff B · Fortified Cliff Room",   color: "#ef4444", defW: 15, defH: 15, wall: { N: "arched", E: "full", S: "railing", W: "full" },
                     fn: (e, w, h) => { for (let y = 5; y <= h - 6; y++) for (let x = 5; x <= w - 6; x++) e[y * w + x] = 1; } },
  shell_cliff_tier:{ label: "Cliff C · Multi-Tier Cliff Room",  color: "#10b981", defW: 15, defH: 15, wall: { N: "full", E: "ruined", S: "open", W: "ruined" },
                     fn: (e, w, h) => { for (let y = 3; y <= 8; y++) for (let x = 3; x <= w - 4; x++) e[y * w + x] = y <= 5 ? 2 : 1; } }
};

function inferDefaultDims(key, meta) {
  if (meta.defW && meta.defH) return [meta.defW, meta.defH];
  if (["ingress", "descent", "antechamber"].includes(key)) return [10, 10];
  if (["hangar_bay", "grand_atrium", "ziggurat", "concentric_ring"].includes(key)) return [18, 18];
  if (meta.shape === "L" || meta.shape === "oct") return [16, 16];
  return [14, 14];
}

const ROOM_CATALOG = [];
const ROOM_CATALOG_MAP = {};

function pushCatalogGroup(groupKey, groupLabel, entries, subLabel = null) {
  for (const [id, meta] of entries) {
    const [defW, defH] = inferDefaultDims(id, meta);
    const entry = {
      id,
      group: groupKey,
      groupLabel,
      subLabel: subLabel || groupLabel,
      label: meta.label || meta.name || id,
      color: meta.color || "#8b5cf6",
      shape: meta.shape || "rect",
      defW,
      defH,
      isMultiHub: groupKey === "hub",
      isTrap: groupKey === "trap",
      isPuzzle: groupKey === "puzzle",
      mech: meta.mech || "pressure_plate",
      beh: meta.beh || "sequential"
    };
    ROOM_CATALOG.push(entry);
    ROOM_CATALOG_MAP[id] = entry;
  }
}

pushCatalogGroup("shell", "Cliff & Platform Shells (9)", Object.entries(SHELL_TYPES));
pushCatalogGroup("hub", "Multi-Plane Showcase Hubs (13)", Object.entries(MULTI_PLANE_HUB_TYPES));
pushCatalogGroup("sim", "Tactical Simulator Templates (16)", Object.entries(SIMULATOR_ROOM_TYPES));
pushCatalogGroup("trap", "Trap-Room Archetypes (6)", Object.entries(TRAP_ROOM_TYPES));
pushCatalogGroup("puzzle", "Puzzle Rooms (10)", Object.entries(PUZZLE_ROOM_TYPES));
STRATUM_GROUPS.forEach(sg => {
  pushCatalogGroup("stratum", "30 Stratum Rooms", sg.items.map(it => [it.id, {
    color: it.color, label: it.name, shape: it.shape, defW: it.defW, defH: it.defD
  }]), sg.label);
});
pushCatalogGroup("standard", "Standard & Structural Rooms (31)", Object.entries(ROOM_TYPES));

// ----------------------------------------------------------------------------
// 2. CONNECTOR NODE TYPES, APPLICATION STATE & HISTORY
// ----------------------------------------------------------------------------
const CONNECTOR_NODE_TYPES = {
  junction:   { id: "junction",   label: "Junction Crossroads",  short: "Junction",   icon: "┼", color: "#22d3ee", size: 3, desc: "3x3 branching T/X corridor hub" },
  lift_tower: { id: "lift_tower", label: "Graviton Lift Tower",  short: "Lift Tower", icon: "⇅", color: "#38bdf8", size: 3, desc: "Multi-plane vertical elevator hub" },
  overpass:   { id: "overpass",   label: "Bridge Overpass Pylon",short: "Overpass",   icon: "═", color: "#a855f7", size: 3, desc: "Elevated bridge deck & support pier" },
  gatehouse:  { id: "gatehouse",  label: "Fortified Gatehouse",  short: "Gatehouse",  icon: "∏", color: "#f59e0b", size: 3, desc: "Arched chokepoint checkpoint" }
};


// All 92 single-plane combat-ready room IDs (Cliff Shells + Standard + Strata + Simulator + Traps)
export const SINGLE_PLANE_GROUPS = new Set(['shell', 'standard', 'stratum', 'sim', 'trap']);
export const SINGLE_PLANE_POOL = ROOM_CATALOG
  .filter((c) => SINGLE_PLANE_GROUPS.has(c.group))
  .map((c) => c.id);

export {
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
  inferDefaultDims,
  ROOM_CATALOG,
  ROOM_CATALOG_MAP,
  CONNECTOR_NODE_TYPES
};
