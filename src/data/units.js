export const Faction = Object.freeze({
  RADIANT: 0,
  MAGITECH_AI: 1
});

export const UNIT_BLUEPRINTS = Object.freeze({
  knight: {
    archetype: 'knight', name: 'Knight', faction: Faction.RADIANT, color: 0x3b82f6,
    maxHp: 12, armor: 1, spd: 95, moveRange: 5, attackRange: 4, baseDamage: 4, aim: 85, baseCritChance: 8,
    basicProjectile: 'aether_javelin', basicMelee: 'radiant_halberd',
    skills: ['shield_bash', 'aegis_stance', 'radiant_sanctum', 'bastion_ward']
  },
  ranger: {
    archetype: 'ranger', name: 'Ranger', faction: Faction.RADIANT, color: 0x10b981,
    maxHp: 8, armor: 0, spd: 115, moveRange: 6, attackRange: 8, baseDamage: 4, aim: 80, baseCritChance: 10,
    basicProjectile: 'long_rifle_shot', basicMelee: 'combat_knife',
    skills: ['pinning_shot', 'radiant_execution', 'venomous_cloud', 'guiding_beacon']
  },
  stormcaller: {
    archetype: 'stormcaller', name: 'Stormcaller', faction: Faction.RADIANT, color: 0x06b6d4,
    maxHp: 8, armor: 0, spd: 105, moveRange: 5, attackRange: 6, baseDamage: 4, aim: 80, baseCritChance: 8,
    basicProjectile: 'volt_lance', basicMelee: 'arc_staff_strike',
    skills: ['arc_bolt', 'gale_surge', 'glacial_rime', 'chrono_surge']
  },
  lithomancer: {
    archetype: 'lithomancer', name: 'Lithomancer', faction: Faction.RADIANT, color: 0xf59e0b,
    maxHp: 10, armor: 1, spd: 100, moveRange: 5, attackRange: 5, baseDamage: 4, aim: 75, baseCritChance: 8,
    basicProjectile: 'ferro_carbine', basicMelee: 'iron_gauntlet',
    skills: ['ferric_bulwark', 'iron_mend', 'magma_fissure', 'purifying_pulse']
  },
  striker_shell: {
    archetype: 'striker_shell', name: 'Striker-Shell', faction: Faction.MAGITECH_AI, color: 0xef4444,
    maxHp: 7, armor: 0, spd: 120, moveRange: 7, attackRange: 1, baseDamage: 4, aim: 80, baseCritChance: 15,
    skills: ['phase_lunge', 'rending_slash']
  },
  aether_fusilier: {
    archetype: 'aether_fusilier', name: 'Aether-Fusilier', faction: Faction.MAGITECH_AI, color: 0xd946ef,
    maxHp: 8, armor: 0, spd: 100, moveRange: 5, attackRange: 7, baseDamage: 3, aim: 70, baseCritChance: 10,
    pointBlankPenalty: -30,
    skills: ['suppressive_beam', 'arcane_mark']
  },
  archon_vessel: {
    archetype: 'archon_vessel', name: 'Archon-Vessel', faction: Faction.MAGITECH_AI, color: 0x9333ea,
    maxHp: 14, armor: 2, spd: 85, moveRange: 4, attackRange: 6, baseDamage: 5, aim: 75, baseCritChance: 10,
    skills: ['telegraphed_rift', 'siphon_ward']
  }
});
