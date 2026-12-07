export const DUNGEON_FLOOR_TYPES = Object.freeze([
  {
    id: 'rivered_floors',
    name: 'Rivered Floors',
    description: 'Carved channels, landmasses, and bank-to-bank bridges.',
    biome: 'orrery',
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
    description: 'Baseline multi-lane skirmishes with varied tactical cover.',
    biome: 'ruins',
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
    description: 'Natural rock vaults, terraced ledges, and underground-forest formations.',
    biome: 'cliffside',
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
    description: 'Fortified bastions, barracks, and breach lanes.',
    biome: 'ruins',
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
    description: 'Elevated observation decks, conduits, and volatile vats.',
    biome: 'sanctum',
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
    description: 'Stacked burial galleries, crypts, and sarcophagus cover.',
    biome: 'sanctum',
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
