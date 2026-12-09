export const INVENTORY_CONFIG = Object.freeze({
  baseBeltSlots: 2,
  beltSlotStrBreakpoints: Object.freeze([
    Object.freeze({ minStr: 3, slots: 3 }),
    Object.freeze({ minStr: 6, slots: 4 })
  ]),
  maxStackPerBeltSlot: 2,
  expeditionPouchSlots: 12,
  maxMaterialStackPerPouchSlot: 10,
  maxModBlueprintStackPerPouchSlot: 3,
  nonMageScrollRules: Object.freeze({
    apCost: 2,
    atDelayPenalty: 15,
    potencyMultiplier: 0.65,
    aimPenalty: 35,
    selfVolatilityChance: 0.25,
    selfVolatilityAmount: 35,
    adjacentMageMiscastMultiplier: 0.5
  })
});

export const MAGIC_CAPABLE_CLASSES = Object.freeze([
  'knight',
  'pyromancer',
  'stormcaller',
  'lithomancer',
  'illusionist'
]);

export const NON_MAGIC_CLASSES = Object.freeze(['ranger']);

export function isMagicCapableClass(classKey) {
  if (!classKey) return false;
  if (NON_MAGIC_CLASSES.includes(classKey)) return false;
  return MAGIC_CAPABLE_CLASSES.includes(classKey);
}

export const THREAT_TIERS = Object.freeze({
  ENDEMIC_CRITTER: Object.freeze({
    id: 'ENDEMIC_CRITTER',
    label: 'Critter',
    dropChance: 0.20,
    hpMult: 0.85,
    poiseBonus: 0,
    cacheColor: 0x94a3b8
  }),
  STANDARD_MOB: Object.freeze({
    id: 'STANDARD_MOB',
    label: 'Trooper',
    dropChance: 0.35,
    hpMult: 1.0,
    poiseBonus: 0,
    cacheColor: 0x38bdf8
  }),
  POD_CAPTAIN: Object.freeze({
    id: 'POD_CAPTAIN',
    label: 'Captain',
    dropChance: 1.0,
    hpMult: 1.25,
    poiseBonus: 2,
    cacheColor: 0x22c55e
  }),
  MINI_BOSS: Object.freeze({
    id: 'MINI_BOSS',
    label: 'Keystone Warden',
    dropChance: 1.0,
    hpMult: 1.45,
    poiseBonus: 3,
    cacheColor: 0xf59e0b
  }),
  SUB_BOSS: Object.freeze({
    id: 'SUB_BOSS',
    label: 'Keep Warden',
    dropChance: 1.0,
    hpMult: 1.60,
    poiseBonus: 4,
    cacheColor: 0xa855f7
  }),
  APEX_BOSS: Object.freeze({
    id: 'APEX_BOSS',
    label: 'Floor Sovereign',
    dropChance: 1.0,
    hpMult: 1.85,
    poiseBonus: 5,
    cacheColor: 0xfef08a
  })
});

export const ENEMY_FACTIONS = Object.freeze({
  primeval_behemoths: Object.freeze({
    id: 'primeval_behemoths',
    name: 'Primeval Behemoths',
    shortName: 'Behemoths',
    color: '#f97316',
    desc: 'Volcanic megafauna & armored caldera beasts.'
  }),
  siphon_cult: Object.freeze({
    id: 'siphon_cult',
    name: 'Siphon-Cult of the Void-Eye',
    shortName: 'Siphon-Cult',
    color: '#a855f7',
    desc: 'Rift-bound zealots wielding null-wards & censers.'
  }),
  star_veiled_hegemony: Object.freeze({
    id: 'star_veiled_hegemony',
    name: 'Star-Veiled Hegemony',
    shortName: 'Hegemony',
    color: '#facc15',
    desc: 'Solar aristocrats clad in hard-light & gold filigree.'
  }),
  iron_barrow: Object.freeze({
    id: 'iron_barrow',
    name: 'Iron-Barrow Reclaimers',
    shortName: 'Iron-Barrow',
    color: '#94a3b8',
    desc: 'Steam-driven foundry excavators & kinetic sappers.'
  }),
  blight_wood: Object.freeze({
    id: 'blight_wood',
    name: 'Natural Evil (Blight-Wood)',
    shortName: 'Blight-Wood',
    color: '#4ade80',
    desc: 'Fungal abominations oozing caustic sap & spores.'
  }),
  magitech_ai: Object.freeze({
    id: 'magitech_ai',
    name: 'Magitech-AI (False Intelligence)',
    shortName: 'Magitech-AI',
    color: '#38bdf8',
    desc: 'Autonomous arc-constructs & sovereign logic cores.'
  })
});

export const BIOME_DEFAULT_FACTION = Object.freeze({
  cliffside: 'primeval_behemoths',
  cliffside_bridge: 'primeval_behemoths',
  orrery: 'siphon_cult',
  sunken_orrery: 'siphon_cult',
  sanctum: 'star_veiled_hegemony',
  relic_sanctum: 'star_veiled_hegemony',
  ruins: 'iron_barrow',
  citadel_bastion: 'iron_barrow',
  blight: 'blight_wood',
  fungal: 'blight_wood',
  default: 'magitech_ai',
  standard_patrol: 'magitech_ai',
  mixed: 'magitech_ai'
});

export const WEAPON_MODS = Object.freeze({
  mod_chitin_plate: Object.freeze({
    id: 'mod_chitin_plate',
    name: 'Chitin Plate Mod',
    factionId: 'primeval_behemoths',
    armorBonus: 1,
    poiseBonus: 1,
    aimBonus: 0,
    critBonus: 0,
    rangeBonus: 0,
    shieldBonus: 0,
    hazardResist: 0,
    volatilityBonus: 0,
    desc: 'Socketable Carapace Guard: +1 Armor & +1 Poise Break.'
  }),
  mod_null_ward_sigil: Object.freeze({
    id: 'mod_null_ward_sigil',
    name: 'Null-Ward Sigil',
    factionId: 'siphon_cult',
    armorBonus: 0,
    poiseBonus: 0,
    aimBonus: 0,
    critBonus: 0,
    rangeBonus: 0,
    shieldBonus: 2,
    hazardResist: 10,
    volatilityBonus: 0,
    desc: 'Socketable Siphon Rune: +2 Starting Shield & +10% Hazard Resist.'
  }),
  mod_refractive_prism: Object.freeze({
    id: 'mod_refractive_prism',
    name: 'Refractive Prism Mod',
    factionId: 'star_veiled_hegemony',
    armorBonus: 0,
    poiseBonus: 0,
    aimBonus: 8,
    critBonus: 0,
    rangeBonus: 1,
    shieldBonus: 0,
    hazardResist: 0,
    volatilityBonus: 0,
    desc: 'Socketable Optical Array: +8% Aim & +1 Attack Range.'
  }),
  mod_rifled_barrel: Object.freeze({
    id: 'mod_rifled_barrel',
    name: 'Rifled Barrel Mod',
    factionId: 'iron_barrow',
    armorBonus: 0,
    poiseBonus: 0,
    aimBonus: 10,
    critBonus: 8,
    rangeBonus: 0,
    shieldBonus: 0,
    hazardResist: 0,
    volatilityBonus: 0,
    desc: 'Socketable Forged Bore: +10% Aim & +8% Crit Chance.'
  }),
  mod_thorn_barb: Object.freeze({
    id: 'mod_thorn_barb',
    name: 'Thorn-Barb Mod',
    factionId: 'blight_wood',
    armorBonus: 0,
    poiseBonus: 1,
    aimBonus: 0,
    critBonus: 5,
    rangeBonus: 0,
    shieldBonus: 0,
    hazardResist: 0,
    volatilityBonus: 10,
    applyBleed: true,
    desc: 'Socketable Blight Spine: +1 Poise Break, +5% Crit & +10 Volatility.'
  }),
  mod_overclock_lens: Object.freeze({
    id: 'mod_overclock_lens',
    name: 'Overclock Lens Mod',
    factionId: 'magitech_ai',
    armorBonus: 0,
    poiseBonus: 0,
    aimBonus: 5,
    critBonus: 6,
    rangeBonus: 0,
    shieldBonus: 0,
    hazardResist: 0,
    volatilityBonus: 15,
    desc: 'Socketable Arc Lens: +5% Aim, +6% Crit & +15 Elemental Volatility.'
  })
});

export const BOSS_SIGNATURE_WEAPONS = Object.freeze({
  sig_ignis_cleaver: Object.freeze({
    id: 'sig_ignis_cleaver',
    name: 'Ignis Magma-Cleaver',
    factionId: 'primeval_behemoths',
    tierOverride: 4,
    dmgMult: 1.55,
    poiseBonus: 2,
    rangeBonus: 0,
    aimBonus: 5,
    critBonus: 8,
    element: 'FIRE',
    desc: 'Behemoth Apex Armament: 1.55× DMG, +2 Poise Break, +8% Crit & Fire infusion.'
  }),
  sig_archon_scepter: Object.freeze({
    id: 'sig_archon_scepter',
    name: 'Archon Void-Scepter',
    factionId: 'siphon_cult',
    tierOverride: 4,
    dmgMult: 1.55,
    poiseBonus: 1,
    rangeBonus: 1,
    aimBonus: 8,
    critBonus: 5,
    element: 'ARCANE',
    desc: 'Cult Apex Focus: 1.55× DMG, +1 Range, +8% Aim & Arcane infusion.'
  }),
  sig_ophanim_halberd: Object.freeze({
    id: 'sig_ophanim_halberd',
    name: 'Ophanim Sun-Halberd',
    factionId: 'star_veiled_hegemony',
    tierOverride: 4,
    dmgMult: 1.55,
    poiseBonus: 2,
    rangeBonus: 1,
    aimBonus: 6,
    critBonus: 5,
    element: 'RADIANT',
    desc: 'Hegemony Apex Glaive: 1.55× DMG, +1 Range, +2 Poise & Radiant shield-break.'
  }),
  sig_dreadnought_maul: Object.freeze({
    id: 'sig_dreadnought_maul',
    name: 'Dreadnought Piston-Maul',
    factionId: 'iron_barrow',
    tierOverride: 5,
    dmgMult: 1.62,
    poiseBonus: 3,
    rangeBonus: 0,
    aimBonus: 4,
    critBonus: 6,
    element: 'LIGHTNING',
    desc: 'Iron-Barrow Siege Hammer: 1.62× DMG, +3 Poise Break & Kinetic shock.'
  }),
  sig_blight_longbow: Object.freeze({
    id: 'sig_blight_longbow',
    name: 'Elder Blight-Greatbow',
    factionId: 'blight_wood',
    tierOverride: 4,
    dmgMult: 1.55,
    poiseBonus: 1,
    rangeBonus: 2,
    aimBonus: 10,
    critBonus: 10,
    element: 'POISON',
    desc: 'Blight-Wood Sovereign Bow: 1.55× DMG, +2 Range, +10% Aim & +10% Crit.'
  }),
  sig_sovereign_carbine: Object.freeze({
    id: 'sig_sovereign_carbine',
    name: 'Sovereign Arc-Carbine',
    factionId: 'magitech_ai',
    tierOverride: 5,
    dmgMult: 1.60,
    poiseBonus: 1,
    rangeBonus: 1,
    aimBonus: 10,
    critBonus: 8,
    element: 'LIGHTNING',
    desc: 'Magitech Sovereign Rifle: 1.60× DMG, +1 Range, +10% Aim & Lightning arc.'
  })
});

export const CRAFTING_BLUEPRINTS = Object.freeze({
  bp_chitin_plate: Object.freeze({ id: 'bp_chitin_plate', name: 'Blueprint: Chitin Plate Mod', unlocksRecipeId: 'recipe_mod_chitin_plate' }),
  bp_null_ward_sigil: Object.freeze({ id: 'bp_null_ward_sigil', name: 'Blueprint: Null-Ward Sigil', unlocksRecipeId: 'recipe_mod_null_ward_sigil' }),
  bp_refractive_prism: Object.freeze({ id: 'bp_refractive_prism', name: 'Blueprint: Refractive Prism Mod', unlocksRecipeId: 'recipe_mod_refractive_prism' }),
  bp_rifled_barrel: Object.freeze({ id: 'bp_rifled_barrel', name: 'Blueprint: Rifled Barrel Mod', unlocksRecipeId: 'recipe_mod_rifled_barrel' }),
  bp_thorn_barb: Object.freeze({ id: 'bp_thorn_barb', name: 'Blueprint: Thorn-Barb Mod', unlocksRecipeId: 'recipe_mod_thorn_barb' }),
  bp_overclock_lens: Object.freeze({ id: 'bp_overclock_lens', name: 'Blueprint: Overclock Lens Mod', unlocksRecipeId: 'recipe_mod_overclock_lens' }),
  bp_turret_ammo: Object.freeze({ id: 'bp_turret_ammo', name: 'Blueprint: Outpost Turret Munitions', unlocksRecipeId: 'recipe_turret_ammo_pack' }),
  bp_barricade_kit: Object.freeze({ id: 'bp_barricade_kit', name: 'Blueprint: Barricade Repair Kit', unlocksRecipeId: 'recipe_barricade_repair_kit' })
});

export const FACTION_DROP_TABLES = Object.freeze({
  primeval_behemoths: Object.freeze({
    factionId: 'primeval_behemoths',
    commonReagents: Object.freeze(['amber_resin', 'bile_sac', 'calcified_marrow']),
    eliteMods: Object.freeze(['mod_chitin_plate']),
    eliteReagents: Object.freeze(['venom_gland', 'amber_resin', 'bile_sac']),
    eliteBlueprints: Object.freeze(['bp_chitin_plate', 'bp_turret_ammo']),
    bossCarves: Object.freeze(['ignis_magma_core', 'thunder_beak_syrinx']),
    bossCatalysts: Object.freeze(['cat_blazing', 'cat_torrential']),
    signatureWeaponId: 'sig_ignis_cleaver',
    trophyId: 'trophy_gorgon_magma'
  }),
  siphon_cult: Object.freeze({
    factionId: 'siphon_cult',
    commonReagents: Object.freeze(['void_ash', 'tainted_incense', 'rusted_talisman']),
    eliteMods: Object.freeze(['mod_null_ward_sigil']),
    eliteReagents: Object.freeze(['siphon_vial', 'void_ash', 'tainted_incense']),
    eliteBlueprints: Object.freeze(['bp_null_ward_sigil', 'bp_barricade_kit']),
    bossCarves: Object.freeze(['archon_void_lens', 'cursed_censer']),
    bossCatalysts: Object.freeze(['cat_astral', 'cat_radiant']),
    signatureWeaponId: 'sig_archon_scepter',
    trophyId: 'trophy_void_decree'
  }),
  star_veiled_hegemony: Object.freeze({
    factionId: 'star_veiled_hegemony',
    commonReagents: Object.freeze(['hard_light_shard', 'gold_filigree', 'ceramic_plate']),
    eliteMods: Object.freeze(['mod_refractive_prism']),
    eliteReagents: Object.freeze(['decree_scroll', 'hard_light_shard', 'ceramic_plate']),
    eliteBlueprints: Object.freeze(['bp_refractive_prism', 'bp_barricade_kit']),
    bossCarves: Object.freeze(['ophanim_halo_core', 'praetor_sun_crest']),
    bossCatalysts: Object.freeze(['cat_radiant', 'cat_blazing']),
    signatureWeaponId: 'sig_ophanim_halberd',
    trophyId: 'trophy_void_decree'
  }),
  iron_barrow: Object.freeze({
    factionId: 'iron_barrow',
    commonReagents: Object.freeze(['slag_ingot', 'boiler_valve', 'blackpowder_pouch']),
    eliteMods: Object.freeze(['mod_rifled_barrel']),
    eliteReagents: Object.freeze(['pressure_capacitor', 'slag_ingot', 'boiler_valve']),
    eliteBlueprints: Object.freeze(['bp_rifled_barrel', 'bp_turret_ammo']),
    bossCarves: Object.freeze(['dreadnought_furnace_core', 'seismic_piston']),
    bossCatalysts: Object.freeze(['cat_conductive', 'cat_blazing']),
    signatureWeaponId: 'sig_dreadnought_maul',
    trophyId: 'trophy_gorgon_magma'
  }),
  blight_wood: Object.freeze({
    factionId: 'blight_wood',
    commonReagents: Object.freeze(['caustic_spore', 'petrified_bark', 'glow_sap']),
    eliteMods: Object.freeze(['mod_thorn_barb']),
    eliteReagents: Object.freeze(['toxin_sac', 'caustic_spore', 'glow_sap']),
    eliteBlueprints: Object.freeze(['bp_thorn_barb', 'bp_barricade_kit']),
    bossCarves: Object.freeze(['elder_blight_heart', 'mycelial_crown']),
    bossCatalysts: Object.freeze(['cat_torrential', 'cat_astral']),
    signatureWeaponId: 'sig_blight_longbow',
    trophyId: 'trophy_archon_singularity'
  }),
  magitech_ai: Object.freeze({
    factionId: 'magitech_ai',
    commonReagents: Object.freeze(['receiver_coil', 'conductive_wire', 'obsidian_chip']),
    eliteMods: Object.freeze(['mod_overclock_lens']),
    eliteReagents: Object.freeze(['servo_actuator', 'receiver_coil', 'conductive_wire']),
    eliteBlueprints: Object.freeze(['bp_overclock_lens', 'bp_turret_ammo']),
    bossCarves: Object.freeze(['sovereign_logic_core', 'arc_tesla_conduit']),
    bossCatalysts: Object.freeze(['cat_conductive', 'cat_astral']),
    signatureWeaponId: 'sig_sovereign_carbine',
    trophyId: 'trophy_fulgurite_storm'
  })
});

export const UNIVERSAL_CRITTER_REAGENTS = Object.freeze([
  'cinder_ash',
  'spore_cap',
  'bile_sac',
  'rusted_gear'
]);

export const UNIVERSAL_MOB_COMPONENTS = Object.freeze([
  'grease_oil_flask',
  'receiver_coil',
  'conductive_wire',
  'coagulant_herb'
]);

function makeCatalogEntries() {
  const entries = {};
  const add = (id, name, category, stashTab, stackCap, outpostBurnValue, desc = '') => {
    entries[id] = Object.freeze({ id, name, category, stashTab, stackCap, outpostBurnValue, desc });
  };

  // Universal & Faction Common Reagents (Stack 10)
  add('cinder_ash', 'Cinder Ash', 'reagent', 'reagents', 10, 4, 'Scorched ash used in smoke & pyre resin brewing.');
  add('spore_cap', 'Spore Cap', 'reagent', 'reagents', 10, 4, 'Fungal cap refined into coagulant medicines.');
  add('rusted_gear', 'Rusted Gear', 'reagent', 'reagents', 10, 5, 'Salvaged cog useful for traps and outpost repairs.');
  add('coagulant_herb', 'Coagulant Herb', 'reagent', 'reagents', 10, 5, 'Potent styptic herb that seals wounds & cleanses toxins.');

  add('amber_resin', 'Amber Resin', 'reagent', 'reagents', 10, 5, 'Viscous Primeval sap used in oil flasks and pyre coatings.');
  add('bile_sac', 'Bile Sac', 'reagent', 'reagents', 10, 5, 'Volatile glandular sac used in oil & caustic acid brewing.');
  add('calcified_marrow', 'Calcified Marrow', 'reagent', 'reagents', 10, 6, 'Dense mineral bone harvested from caldera beasts.');
  add('venom_gland', 'Venom Gland', 'reagent', 'reagents', 10, 10, 'High-potency gland distilled into Adrenaline Injectors.');

  add('void_ash', 'Void Ash', 'reagent', 'reagents', 10, 5, 'Residual rift dust from Siphon-Cult zealots.');
  add('tainted_incense', 'Tainted Incense', 'reagent', 'reagents', 10, 5, 'Aetheric incense fueling arcane wards and charms.');
  add('rusted_talisman', 'Rusted Talisman', 'reagent', 'reagents', 10, 6, 'Fractured cultic charm for ritual salvage.');
  add('siphon_vial', 'Siphon Vial', 'reagent', 'reagents', 10, 10, 'Pressurized void essence phial from cult elites.');

  add('hard_light_shard', 'Hard-Light Shard', 'reagent', 'reagents', 10, 6, 'Crystalline photonic prism used in Cryo-Frost Canisters.');
  add('gold_filigree', 'Gold Filigree', 'reagent', 'reagents', 10, 7, 'Conductive Hegemony filigree for precision optics.');
  add('ceramic_plate', 'Ceramic Plate', 'reagent', 'reagents', 10, 6, 'Ablative ceramic shard for armor & fortification repairs.');
  add('decree_scroll', 'Decree Scroll', 'reagent', 'reagents', 10, 10, 'Inscribed Hegemony command wafer.');

  add('slag_ingot', 'Slag Ingot', 'reagent', 'reagents', 10, 7, 'Smelted Iron-Barrow ingot ideal for outpost fortifications.');
  add('boiler_valve', 'Boiler Valve', 'reagent', 'reagents', 10, 6, 'Pressurized steam valve used in Cryo-Frost Canisters.');
  add('blackpowder_pouch', 'Blackpowder Pouch', 'reagent', 'reagents', 10, 8, 'Combustible charge prized by outpost turret crews.');
  add('pressure_capacitor', 'Pressure Capacitor', 'reagent', 'reagents', 10, 12, 'High-output pneumatic core from Iron-Barrow captains.');

  add('caustic_spore', 'Caustic Spore', 'reagent', 'reagents', 10, 5, 'Acidic Blight-Wood spore core used in Caustic Acid Vials.');
  add('petrified_bark', 'Petrified Bark', 'reagent', 'reagents', 10, 5, 'Iron-hard bark splinter for defensive barricades.');
  add('glow_sap', 'Glow-Sap', 'reagent', 'reagents', 10, 6, 'Phosphorescent resin used in Smoke Bombs & Blade Oils.');
  add('toxin_sac', 'Toxin Sac', 'reagent', 'reagents', 10, 10, 'Concentrated natural poison bladder.');

  add('receiver_coil', 'Receiver Coil', 'reagent', 'reagents', 10, 6, 'Magitech resonance coil used in Adrenaline Injectors.');
  add('conductive_wire', 'Conductive Wire', 'reagent', 'reagents', 10, 6, 'High-conductivity filament used in Conductive Blade Oil.');
  add('obsidian_chip', 'Obsidian Chip', 'reagent', 'reagents', 10, 7, 'Runic silicon wafer harvested from Magitech frames.');
  add('servo_actuator', 'Servo Actuator', 'reagent', 'reagents', 10, 12, 'Precision Magitech joint servo for weapon mods.');

  // Boss Anatomical Carves (Stack 10)
  add('ignis_magma_core', 'Ignis Magma-Core', 'carve', 'reagents', 10, 18, 'Superheated boss core ripped from Primeval Behemoths.');
  add('thunder_beak_syrinx', 'Thunder-Beak Syrinx', 'carve', 'reagents', 10, 18, 'Sonic resonance organ from storm-crowned beasts.');
  add('archon_void_lens', 'Archon Void-Lens', 'carve', 'reagents', 10, 18, 'Singularity ocular lens carved from a Siphon Archon.');
  add('cursed_censer', 'Cursed Censer', 'carve', 'reagents', 10, 18, 'Abyssal censer radiating destabilizing Aether.');
  add('ophanim_halo_core', 'Ophanim Halo-Core', 'carve', 'reagents', 10, 18, 'Radiant gyroscope extracted from a Hegemony Sovereign.');
  add('praetor_sun_crest', 'Praetor Sun-Crest', 'carve', 'reagents', 10, 18, 'Solar emblem torn from a fallen Praetor.');
  add('dreadnought_furnace_core', 'Dreadnought Furnace Core', 'carve', 'reagents', 10, 20, 'Pressurized blast reactor from an Iron-Barrow juggernaut.');
  add('seismic_piston', 'Seismic Piston', 'carve', 'reagents', 10, 18, 'Heavy tremor actuator built for earth-shattering strikes.');
  add('elder_blight_heart', 'Elder Blight-Heart', 'carve', 'reagents', 10, 18, 'Pulsing fungal heart overflowing with corrosive sap.');
  add('mycelial_crown', 'Mycelial Crown', 'carve', 'reagents', 10, 18, 'Ancient spore diadem from a Blight-Wood Sovereign.');
  add('sovereign_logic_core', 'Sovereign Logic Core', 'carve', 'reagents', 10, 20, 'Sentient tactical matrix extracted from a Floor Sovereign.');
  add('arc_tesla_conduit', 'Arc-Tesla Conduit', 'carve', 'reagents', 10, 20, 'High-voltage boss coil crackling with storm arcs.');

  // Weapon Mods (Stack 3)
  for (const mod of Object.values(WEAPON_MODS)) {
    add(mod.id, mod.name, 'weapon_mod', 'gear', 3, 18, mod.desc);
  }

  // Catalysts as inventory items (Stack 3, map to CATALYSTS keys)
  const catalystDefs = [
    ['cat_blazing', 'blazing', 'Blazing Catalyst Core', 'Fire Catalyst Core unlocking Blazing weapon infusion.'],
    ['cat_torrential', 'torrential', 'Torrential Catalyst Core', 'Ice Catalyst Core unlocking Torrential weapon infusion.'],
    ['cat_conductive', 'conductive', 'Conductive Catalyst Core', 'Lightning Catalyst Core unlocking Conductive weapon infusion.'],
    ['cat_radiant', 'radiant', 'Radiant Catalyst Core', 'Radiant Catalyst Core unlocking Radiant weapon infusion.'],
    ['cat_astral', 'astral', 'Astral Catalyst Core', 'Arcane Catalyst Core unlocking Astral weapon infusion.']
  ];
  for (const [id, catalystId, name, desc] of catalystDefs) {
    entries[id] = Object.freeze({ id, catalystId, name, category: 'catalyst', stashTab: 'gear', stackCap: 3, outpostBurnValue: 20, desc });
  }

  // Crafting Blueprints (Stack 3)
  for (const bp of Object.values(CRAFTING_BLUEPRINTS)) {
    entries[bp.id] = Object.freeze({
      id: bp.id,
      name: bp.name,
      category: 'blueprint',
      stashTab: 'gear',
      stackCap: 3,
      outpostBurnValue: 15,
      unlocksRecipeId: bp.unlocksRecipeId,
      desc: `Blueprint: Permanently unlocks ${bp.name.replace('Blueprint: ', '')} crafting.`
    });
  }

  // Boss Signature Weapons (Stack 1)
  for (const sig of Object.values(BOSS_SIGNATURE_WEAPONS)) {
    add(sig.id, sig.name, 'signature_weapon', 'gear', 1, 35, sig.desc);
  }

  // Boss Soul Tomes (Stack 1)
  const tomeDefs = [
    ['trophy_archon_singularity', 'Archon Singularity Tome', '3T CD Cross-Class Tome: 3x3 Arcane Compression + Stagger.'],
    ['trophy_gorgon_magma', 'Gorgon Magma Roar Tome', '3T CD Cross-Class Tome: 3x3 Molten Slag + Burn.'],
    ['trophy_fulgurite_storm', 'Fulgurite Storm-Arc Tome', '3T CD Cross-Class Tome: Chains Lightning across 3 enemies.'],
    ['trophy_void_decree', 'Void-Eye Decree Tome', '3T CD Cross-Class Tome: 5 Radiant DMG (4 Poise) + Panicked.']
  ];
  for (const [id, name, desc] of tomeDefs) {
    add(id, name, 'trophy_tome', 'tomes_relics', 1, 30, desc);
  }

  // Runic Keystone (Stack 1)
  add('runic_keystone', 'Runic Keystone', 'keystone', 'tomes_relics', 1, 0, 'Precursor key extracted from a Keystone Warden to unseal the Exit.');

  // 10 Spec Belt Satchel Consumables (Pouch stack: 2 for field items, 1 for Recovery Relics)
  add('grease_oil_flask', 'Grease / Oil Flask', 'consumable', 'reagents', 2, 10, 'L0 2x2 Oil Zone; ignites into Wildfire (+35 Volatility) on Fire hit.');
  add('caustic_acid_vial', 'Caustic Acid Vial', 'consumable', 'reagents', 2, 10, 'L0 2x2 Acid Pool; strips -2 Armor and deals corrosive damage.');
  add('cryo_frost_canister', 'Cryo-Frost Canister', 'consumable', 'munitions', 2, 10, 'L0 2x2 Frost Zone; chills (-2 Move) and forms frictionless Black Ice.');
  add('smoke_steam_bomb', 'Smoke / Steam Bomb', 'consumable', 'munitions', 2, 10, 'L2 3x3 Smoke Cloud (2T); imposes -40% Aim through cloud.');
  add('conductive_blade_oil', 'Conductive Blade Oil', 'consumable', 'munitions', 2, 12, '0 AP (1/T): Next 2 attacks convert 50% DMG to Lightning & arc wet tiles.');
  add('pyre_resin_coating', 'Pyre Resin Coating', 'consumable', 'reagents', 2, 12, '0 AP (1/T): Next 2 attacks convert 50% DMG to Fire & ignite oil.');
  add('coagulant_draught', 'Coagulant Draught', 'consumable', 'reagents', 2, 10, '1 AP: Restores 8 HP (FAI-scaled) and cleanses Bleeding & Poisoned.');
  add('adrenaline_injector', 'Adrenaline Injector', 'consumable', 'munitions', 2, 12, '1 AP: Grants +1 AP now, clears Pin/Root/Prone; inflicts 1T Fatigue next turn.');
  add('phoenix_aether_vial', 'Phoenix Aether-Vial', 'recovery_relic', 'tomes_relics', 1, 25, '1 AP Adjacent: Revives downed operative at 25% Max HP.');
  add('soul_tether_crystal', 'Soul Tether Crystal', 'recovery_relic', 'tomes_relics', 1, 25, '2 AP Out-of-Combat: Emergency extract squad + 100% Expedition Pouch.');

  // Outpost Munitions & Kits (Stack 10)
  add('turret_ammo_pack', 'Turret Ammo Pack', 'outpost_kit', 'munitions', 10, 22, 'High-caliber belted shells (+22 Outpost Garrison Rating).');
  add('barricade_repair_kit', 'Barricade Repair Kit', 'outpost_kit', 'munitions', 10, 24, 'Timber & ceramic bulkhead patch kit (+24 Outpost Garrison Rating).');
  add('ferry_supply_crate', 'Ferry Supply Crate', 'outpost_kit', 'munitions', 10, 28, 'Sealed logistics crate bound for Forward Outpost Burn Chests (+28 Rating).');

  return Object.freeze(entries);
}

export const ITEM_CATALOG = makeCatalogEntries();

export function getItemDef(itemId) {
  return ITEM_CATALOG[itemId] || null;
}

export function getPouchStackCap(itemId) {
  const def = ITEM_CATALOG[itemId];
  if (!def) return 10;
  return def.stackCap ?? 10;
}

export const CRAFTING_RECIPES = Object.freeze([
  Object.freeze({
    id: 'recipe_grease_oil_flask',
    outputId: 'grease_oil_flask',
    outputQty: 1,
    name: 'Grease / Oil Flask',
    safeHavenAllowed: true,
    ingredients: [{ itemId: 'bile_sac', qty: 2 }],
    altIngredients: [{ itemId: 'amber_resin', qty: 2 }],
    aetherCost: 0
  }),
  Object.freeze({
    id: 'recipe_caustic_acid_vial',
    outputId: 'caustic_acid_vial',
    outputQty: 1,
    name: 'Caustic Acid Vial',
    safeHavenAllowed: true,
    ingredients: [{ itemId: 'caustic_spore', qty: 2 }, { itemId: 'bile_sac', qty: 1 }],
    aetherCost: 0
  }),
  Object.freeze({
    id: 'recipe_cryo_frost_canister',
    outputId: 'cryo_frost_canister',
    outputQty: 1,
    name: 'Cryo-Frost Canister',
    safeHavenAllowed: true,
    ingredients: [{ itemId: 'hard_light_shard', qty: 2 }, { itemId: 'boiler_valve', qty: 1 }],
    aetherCost: 0
  }),
  Object.freeze({
    id: 'recipe_smoke_steam_bomb',
    outputId: 'smoke_steam_bomb',
    outputQty: 1,
    name: 'Smoke / Steam Bomb',
    safeHavenAllowed: true,
    ingredients: [{ itemId: 'cinder_ash', qty: 2 }, { itemId: 'glow_sap', qty: 1 }],
    aetherCost: 0
  }),
  Object.freeze({
    id: 'recipe_conductive_blade_oil',
    outputId: 'conductive_blade_oil',
    outputQty: 1,
    name: 'Conductive Blade Oil',
    safeHavenAllowed: true,
    ingredients: [{ itemId: 'conductive_wire', qty: 2 }, { itemId: 'glow_sap', qty: 1 }],
    aetherCost: 0
  }),
  Object.freeze({
    id: 'recipe_pyre_resin_coating',
    outputId: 'pyre_resin_coating',
    outputQty: 1,
    name: 'Pyre Resin Coating',
    safeHavenAllowed: true,
    ingredients: [{ itemId: 'amber_resin', qty: 2 }, { itemId: 'cinder_ash', qty: 1 }],
    aetherCost: 0
  }),
  Object.freeze({
    id: 'recipe_coagulant_draught',
    outputId: 'coagulant_draught',
    outputQty: 1,
    name: 'Coagulant Draught',
    safeHavenAllowed: true,
    ingredients: [{ itemId: 'spore_cap', qty: 2 }, { itemId: 'coagulant_herb', qty: 1 }],
    aetherCost: 0
  }),
  Object.freeze({
    id: 'recipe_adrenaline_injector',
    outputId: 'adrenaline_injector',
    outputQty: 1,
    name: 'Adrenaline Injector',
    safeHavenAllowed: true,
    ingredients: [{ itemId: 'venom_gland', qty: 1 }, { itemId: 'receiver_coil', qty: 1 }],
    aetherCost: 0
  }),
  Object.freeze({
    id: 'recipe_phoenix_aether_vial',
    outputId: 'phoenix_aether_vial',
    outputQty: 1,
    name: 'Phoenix Aether-Vial',
    safeHavenAllowed: false,
    anyCatalystQty: 1,
    ingredients: [],
    aetherCost: 15
  }),
  Object.freeze({
    id: 'recipe_soul_tether_crystal',
    outputId: 'soul_tether_crystal',
    outputQty: 1,
    name: 'Soul Tether Crystal',
    safeHavenAllowed: false,
    ingredients: [],
    aetherCost: 25
  }),
  // Blueprint-gated Weapon Mods & Outpost Kits
  Object.freeze({
    id: 'recipe_mod_chitin_plate',
    outputId: 'mod_chitin_plate',
    outputQty: 1,
    name: 'Chitin Plate Mod',
    requiresBlueprintId: 'bp_chitin_plate',
    safeHavenAllowed: false,
    ingredients: [{ itemId: 'calcified_marrow', qty: 2 }, { itemId: 'amber_resin', qty: 1 }],
    aetherCost: 10
  }),
  Object.freeze({
    id: 'recipe_mod_null_ward_sigil',
    outputId: 'mod_null_ward_sigil',
    outputQty: 1,
    name: 'Null-Ward Sigil',
    requiresBlueprintId: 'bp_null_ward_sigil',
    safeHavenAllowed: false,
    ingredients: [{ itemId: 'siphon_vial', qty: 1 }, { itemId: 'tainted_incense', qty: 2 }],
    aetherCost: 10
  }),
  Object.freeze({
    id: 'recipe_mod_refractive_prism',
    outputId: 'mod_refractive_prism',
    outputQty: 1,
    name: 'Refractive Prism Mod',
    requiresBlueprintId: 'bp_refractive_prism',
    safeHavenAllowed: false,
    ingredients: [{ itemId: 'hard_light_shard', qty: 2 }, { itemId: 'gold_filigree', qty: 1 }],
    aetherCost: 10
  }),
  Object.freeze({
    id: 'recipe_mod_rifled_barrel',
    outputId: 'mod_rifled_barrel',
    outputQty: 1,
    name: 'Rifled Barrel Mod',
    requiresBlueprintId: 'bp_rifled_barrel',
    safeHavenAllowed: false,
    ingredients: [{ itemId: 'slag_ingot', qty: 2 }, { itemId: 'pressure_capacitor', qty: 1 }],
    aetherCost: 10
  }),
  Object.freeze({
    id: 'recipe_mod_thorn_barb',
    outputId: 'mod_thorn_barb',
    outputQty: 1,
    name: 'Thorn-Barb Mod',
    requiresBlueprintId: 'bp_thorn_barb',
    safeHavenAllowed: false,
    ingredients: [{ itemId: 'petrified_bark', qty: 2 }, { itemId: 'toxin_sac', qty: 1 }],
    aetherCost: 10
  }),
  Object.freeze({
    id: 'recipe_mod_overclock_lens',
    outputId: 'mod_overclock_lens',
    outputQty: 1,
    name: 'Overclock Lens Mod',
    requiresBlueprintId: 'bp_overclock_lens',
    safeHavenAllowed: false,
    ingredients: [{ itemId: 'obsidian_chip', qty: 2 }, { itemId: 'servo_actuator', qty: 1 }],
    aetherCost: 10
  }),
  Object.freeze({
    id: 'recipe_turret_ammo_pack',
    outputId: 'turret_ammo_pack',
    outputQty: 1,
    name: 'Turret Ammo Pack',
    requiresBlueprintId: 'bp_turret_ammo',
    safeHavenAllowed: true,
    ingredients: [{ itemId: 'slag_ingot', qty: 1 }, { itemId: 'blackpowder_pouch', qty: 1 }],
    aetherCost: 0
  }),
  Object.freeze({
    id: 'recipe_barricade_repair_kit',
    outputId: 'barricade_repair_kit',
    outputQty: 1,
    name: 'Barricade Repair Kit',
    requiresBlueprintId: 'bp_barricade_kit',
    safeHavenAllowed: true,
    ingredients: [{ itemId: 'petrified_bark', qty: 1 }, { itemId: 'rusted_gear', qty: 2 }],
    aetherCost: 0
  })
]);

export const OUTPOST_GARRISON_TIERS = Object.freeze([
  Object.freeze({ tier: 1, minPoints: 0, heatReductionPct: 0, label: 'Tier 1 · Frontier Watch' }),
  Object.freeze({ tier: 2, minPoints: 50, heatReductionPct: 40, label: 'Tier 2 · Fortified Battery (-40% Heat)' }),
  Object.freeze({ tier: 3, minPoints: 120, heatReductionPct: 60, label: 'Tier 3 · Aegis Bastion (-60% Heat)' })
]);
