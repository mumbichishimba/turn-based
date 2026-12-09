export const Faction = Object.freeze({
  RADIANT: 0,
  MAGITECH_AI: 1
});

export const RADIANT_CLASS_KEYS = Object.freeze([
  'knight',
  'pyromancer',
  'stormcaller',
  'lithomancer',
  'illusionist',
  'ranger'
]);

export const UNIT_BLUEPRINTS = Object.freeze({
  knight: {
    archetype: 'knight', name: 'Paladin', faction: Faction.RADIANT, color: 0x3b82f6,
    isMagicCapable: true,
    defaultThemeId: 'paladin_greatsword',
    attributes: { str: 3, dex: 1, int: 0, fai: 2 },
    baseHp: 20, maxHp: 26, armor: 2, spd: 95, moveRange: 5, attackRange: 6, baseDamage: 5,
    baseAim: 75, aim: 78, baseEvasion: 5, baseCritChance: 10, maxPoise: 8,
    basicProjectile: 'aether_javelin', basicMelee: 'radiant_halberd',
    skills: ['shield_bash', 'aegis_stance', 'radiant_sanctum', 'bastion_ward']
  },
  pyromancer: {
    archetype: 'pyromancer', name: 'Pyromancer', faction: Faction.RADIANT, color: 0xf97316,
    isMagicCapable: true,
    defaultThemeId: 'pyromancer_cinder',
    attributes: { str: 0, dex: 1, int: 3, fai: 2 },
    baseHp: 20, maxHp: 20, armor: 0, spd: 105, moveRange: 5, attackRange: 7, baseDamage: 5,
    baseAim: 75, aim: 78, baseEvasion: 5, baseCritChance: 10, maxPoise: 6,
    basicProjectile: 'rapture_glow', basicMelee: 'cinder_brand',
    skills: ['blaze_of_rapture', 'magma_fissure', 'prism_flare', 'choir_conflagration']
  },
  stormcaller: {
    archetype: 'stormcaller', name: 'Tempest Caller', faction: Faction.RADIANT, color: 0x06b6d4,
    isMagicCapable: true,
    defaultThemeId: 'tempest_fulgurite',
    attributes: { str: 0, dex: 2, int: 4, fai: 0 },
    baseHp: 20, maxHp: 20, armor: 0, spd: 105, moveRange: 5, attackRange: 6, baseDamage: 5,
    baseAim: 75, aim: 81, baseEvasion: 5, baseCritChance: 10, maxPoise: 6,
    basicProjectile: 'volt_lance', basicMelee: 'arc_staff_strike',
    skills: ['arc_bolt', 'gale_surge', 'glacial_rime', 'chrono_surge']
  },
  lithomancer: {
    archetype: 'lithomancer', name: 'Lithomancer', faction: Faction.RADIANT, color: 0xf59e0b,
    isMagicCapable: true,
    defaultThemeId: 'lithomancer_mason',
    attributes: { str: 2, dex: 0, int: 3, fai: 1 },
    baseHp: 20, maxHp: 24, armor: 1, spd: 100, moveRange: 5, attackRange: 6, baseDamage: 5,
    baseAim: 75, aim: 75, baseEvasion: 5, baseCritChance: 10, maxPoise: 8,
    basicProjectile: 'ferro_carbine', basicMelee: 'iron_gauntlet',
    skills: ['ferric_bulwark', 'iron_mend', 'magma_fissure', 'purifying_pulse']
  },
  illusionist: {
    archetype: 'illusionist', name: 'Illusionist', faction: Faction.RADIANT, color: 0x818cf8,
    isMagicCapable: true,
    defaultThemeId: 'illusionist_mirrors',
    attributes: { str: 0, dex: 2, int: 3, fai: 1 },
    baseHp: 20, maxHp: 20, armor: 0, spd: 110, moveRange: 5, attackRange: 7, baseDamage: 4,
    baseAim: 75, aim: 81, baseEvasion: 5, baseCritChance: 10, maxPoise: 6,
    basicProjectile: 'prism_shard', basicMelee: 'mirror_feint',
    skills: ['mirror_step', 'holo_decoy', 'gravity_well', 'astral_compression']
  },
  ranger: {
    archetype: 'ranger', name: 'Pathfinder', faction: Faction.RADIANT, color: 0x10b981,
    isMagicCapable: false,
    defaultThemeId: 'pathfinder_longbow',
    attributes: { str: 0, dex: 4, int: 1, fai: 1 },
    baseHp: 20, maxHp: 20, armor: 0, spd: 115, moveRange: 6, attackRange: 12, baseDamage: 5,
    baseAim: 75, aim: 87, baseEvasion: 5, baseCritChance: 10, maxPoise: 6,
    basicProjectile: 'long_rifle_shot', basicMelee: 'combat_knife',
    skills: ['pinning_shot', 'radiant_execution', 'venomous_cloud', 'guiding_beacon']
  },
  striker_shell: {
    archetype: 'striker_shell', name: 'Striker-Shell', faction: Faction.MAGITECH_AI, color: 0xef4444,
    attributes: { str: 2, dex: 1, int: 0, fai: 0 },
    baseHp: 14, maxHp: 18, armor: 1, spd: 120, moveRange: 7, attackRange: 1, baseDamage: 5,
    baseAim: 75, aim: 78, baseEvasion: 5, baseCritChance: 10, maxPoise: 6,
    enemyCategory: 'Heavy Shell',
    weaknesses: ['STR', 'FIRE', 'POISON'],
    resistances: ['UNFLANKED_LIGHT'],
    skills: ['phase_lunge', 'rending_slash']
  },
  aether_fusilier: {
    archetype: 'aether_fusilier', name: 'Aether-Fusilier', faction: Faction.MAGITECH_AI, color: 0xd946ef,
    attributes: { str: 0, dex: 2, int: 2, fai: 0 },
    baseHp: 16, maxHp: 16, armor: 0, spd: 100, moveRange: 5, attackRange: 7, baseDamage: 4,
    baseAim: 70, aim: 76, baseEvasion: 5, baseCritChance: 8, maxPoise: 5,
    pointBlankPenalty: -30,
    enemyCategory: 'Arcane Caster',
    weaknesses: ['FAI', 'RADIANT', 'DEX'],
    resistances: ['WARDED_PHYSICAL'],
    skills: ['suppressive_beam', 'arcane_mark']
  },
  archon_vessel: {
    archetype: 'archon_vessel', name: 'Archon-Vessel', faction: Faction.MAGITECH_AI, color: 0x9333ea,
    attributes: { str: 1, dex: 0, int: 3, fai: 2 },
    baseHp: 24, maxHp: 26, armor: 2, spd: 85, moveRange: 4, attackRange: 6, baseDamage: 5,
    baseAim: 72, aim: 72, baseEvasion: 5, baseCritChance: 8, maxPoise: 9,
    enemyCategory: 'Arcane Caster',
    weaknesses: ['FAI', 'RADIANT', 'DEX'],
    resistances: ['WARDED_PHYSICAL'],
    skills: ['telegraphed_rift', 'siphon_ward']
  }
});

export const DUMMY_BLUEPRINTS = Object.freeze({
  dummy_neutral: {
    archetype: 'dummy_neutral', name: 'Neutral Dummy', faction: Faction.MAGITECH_AI, color: 0x94a3b8,
    isDummy: true,
    attributes: { str: 0, dex: 0, int: 0, fai: 0 },
    baseHp: 30, maxHp: 30, armor: 0, startingShield: 0, spd: 60, moveRange: 1, attackRange: 1, baseDamage: 1,
    baseAim: 65, aim: 65, baseEvasion: 5, baseCritChance: 5, maxPoise: 8,
    enemyCategory: 'Neutral',
    weaknesses: [],
    resistances: [],
    skills: []
  },
  dummy_heavy: {
    archetype: 'dummy_heavy', name: 'Heavy Shell Dummy', faction: Faction.MAGITECH_AI, color: 0xea580c,
    isDummy: true,
    attributes: { str: 0, dex: 0, int: 0, fai: 0 },
    baseHp: 28, maxHp: 28, armor: 3, startingShield: 0, spd: 60, moveRange: 1, attackRange: 1, baseDamage: 1,
    baseAim: 65, aim: 65, baseEvasion: 5, baseCritChance: 5, maxPoise: 10,
    enemyCategory: 'Heavy Shell',
    weaknesses: ['STR', 'FIRE', 'POISON'],
    resistances: ['UNFLANKED_LIGHT'],
    skills: []
  },
  dummy_arcane: {
    archetype: 'dummy_arcane', name: 'Arcane Ward Dummy', faction: Faction.MAGITECH_AI, color: 0xa855f7,
    isDummy: true,
    attributes: { str: 0, dex: 0, int: 0, fai: 0 },
    baseHp: 24, maxHp: 24, armor: 1, startingShield: 6, spd: 60, moveRange: 1, attackRange: 1, baseDamage: 1,
    baseAim: 65, aim: 65, baseEvasion: 5, baseCritChance: 5, maxPoise: 8,
    enemyCategory: 'Arcane Caster',
    weaknesses: ['FAI', 'RADIANT', 'DEX'],
    resistances: ['WARDED_PHYSICAL'],
    skills: []
  },
  dummy_agile: {
    archetype: 'dummy_agile', name: 'Agile Skirmisher Dummy', faction: Faction.MAGITECH_AI, color: 0x14b8a6,
    isDummy: true,
    attributes: { str: 0, dex: 5, int: 0, fai: 0 },
    baseHp: 22, maxHp: 22, armor: 0, startingShield: 0, spd: 60, moveRange: 1, attackRange: 1, baseDamage: 1,
    baseAim: 65, aim: 80, baseEvasion: 5, baseCritChance: 5, maxPoise: 6,
    enemyCategory: 'Agile Skirmisher',
    weaknesses: ['DEX', 'ICE', 'LIGHTNING'],
    resistances: ['SLOW_AOE'],
    skills: []
  },
  dummy_construct: {
    archetype: 'dummy_construct', name: 'Magitech Construct Dummy', faction: Faction.MAGITECH_AI, color: 0x38bdf8,
    isDummy: true,
    attributes: { str: 0, dex: 0, int: 0, fai: 0 },
    baseHp: 26, maxHp: 26, armor: 2, startingShield: 4, spd: 60, moveRange: 1, attackRange: 1, baseDamage: 1,
    baseAim: 65, aim: 65, baseEvasion: 5, baseCritChance: 5, maxPoise: 10,
    enemyCategory: 'Magitech Construct',
    weaknesses: ['INT', 'LIGHTNING', 'STR'],
    resistances: ['POISON', 'BLEED'],
    skills: []
  }
});
