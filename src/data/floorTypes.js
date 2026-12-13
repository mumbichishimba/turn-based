export const DUNGEON_FLOOR_TYPES = Object.freeze([
  {
    id: 'rivered_floors',
    name: 'Rivered Floors',
    description: 'Carved aqueducts, waterfalls, botanical troughs, and chasm-spanning bridges.',
    biome: 'orrery',
    pbrTheme: 'mossy',
    defaultTopology: 'branching',
    defaultBridgeStyle: 'stone',
    showcaseRooms: [
      'room07', 'room29', 'room05', 'room25', 'room04', 'room01', 'room09', 'room10'
    ],
    archetypes: [
      'chasm_causeway',
      'cliffside_bridge',
      'sunken_courtyard',
      'sunken_cistern_plaza',
      'cascading_weir_gallery',
      'submerged_pillar_vault',
      'stepped_aqueduct_hall',
      'split_gorge',
      'collapsing_bridge_vault',
      'turntable_rotunda',
      'abyssal_sky_spire'
    ]
  },
  {
    id: 'standard_patrol',
    name: 'Standard Patrol Strata',
    description: 'Balanced multi-tier gatehouses, bastions, cliff crossings, and sanctuaries.',
    biome: 'ruins',
    pbrTheme: 'classic',
    defaultTopology: 'branching',
    defaultBridgeStyle: 'stone',
    showcaseRooms: [
      'room01', 'room02', 'room04', 'room05', 'room06', 'room11', 'room26', 'room27', 'room30', 'room32'
    ],
    archetypes: [
      'pillared_hall',
      'overwatch_gallery',
      'barricade_crossroad',
      'open_atrium',
      'partial_walkway',
      'sanctum_gatehouse'
    ]
  },
  {
    id: 'cavernous_organic',
    name: 'Cavernous / Organic Strata',
    description: 'Steep rock spires, canyon cliff ledges, totem peaks, and suspended walkways.',
    biome: 'cliffside',
    pbrTheme: 'badlands',
    defaultTopology: 'diamond',
    defaultBridgeStyle: 'wood',
    showcaseRooms: [
      'room11', 'room12', 'room13', 'room14', 'room15', 'room16', 'room17', 'room09', 'room25', 'room28'
    ],
    archetypes: [
      'split_gorge',
      'cave_rubble_arena',
      'sinkhole_amphitheater',
      'cantilever_overlook',
      'multi_tier_cliff',
      'sunken_courtyard',
      'chasm_causeway',
      'pillared_hall',
      'abyssal_sky_spire'
    ]
  },
  {
    id: 'military_garrison',
    name: 'Military / Garrison Strata',
    description: 'Fortified watchtowers, armored bastions, relay outposts, and siege viaducts.',
    biome: 'ruins',
    pbrTheme: 'obsidian',
    defaultTopology: 'grid',
    defaultBridgeStyle: 'stone',
    showcaseRooms: [
      'room01', 'room04', 'room06', 'room11', 'room24', 'room26', 'room27', 'room30', 'room18', 'room23'
    ],
    archetypes: [
      'citadel_bastion',
      'overwatch_gallery',
      'barricade_crossroad',
      'sanctum_gatehouse',
      'cell_block_ward',
      'l_bend_keep',
      'armory_bastion',
      'pillared_hall',
      'baffle_ambush_hall',
      'twin_bridge_towers',
      'aether_lab_bastion',
      'abyssal_sky_spire'
    ]
  },
  {
    id: 'research_runic_conduit',
    name: 'Research Lab / Runic Conduit Strata',
    description: 'Observatories, holographic archives, Ziggurats, pumping stations, and foundries.',
    biome: 'sanctum',
    pbrTheme: 'astral',
    defaultTopology: 'hub',
    defaultBridgeStyle: 'glow',
    showcaseRooms: [
      'room32', 'room10', 'room03', 'room07', 'room24', 'room25', 'room29', 'room02', 'room30'
    ],
    archetypes: [
      'aether_lab_bastion',
      'conduit_vault',
      'conduit_nexus',
      'archive_library',
      'sluice_bulkhead',
      'furnace_crucible',
      'mechanism_bridge',
      'sanctum_gatehouse',
      'sunken_orrery',
      'harmonic_bridge_vault',
      'turntable_rotunda'
    ]
  },
  {
    id: 'catacomb_ossuary',
    name: 'Catacomb & Ossuary Floors',
    description: 'Trap gauntlets, basalt crypts, lava spires, and volcanic bridge vaults.',
    biome: 'sanctum',
    pbrTheme: 'volcanic',
    defaultTopology: 'linear',
    defaultBridgeStyle: 'mixed',
    showcaseRooms: [
      'room02', 'room18', 'room19', 'room20', 'room21', 'room22', 'room23', 'room26', 'room28', 'room31'
    ],
    archetypes: [
      'siphon_crypt',
      'archive_library',
      'pillared_hall',
      'cell_block_ward',
      'sunken_cistern_plaza',
      'barricade_crossroad',
      'sluice_bulkhead'
    ]
  }
]);

export function getDungeonFloorType(id) {
  return DUNGEON_FLOOR_TYPES.find((type) => type.id === id) ?? null;
}
