import { StatusType } from './statuses.js';

export const WEAPON_TIERS = Object.freeze({
  1: Object.freeze({
    tier: 1, roman: 'I', name: 'Runic Iron',
    dmgMult: 1.00, poiseBonus: 0, catalystSockets: 0, rangeBonus: 0, aoeBonus: 0, critElemPulse: false,
    statFloor: 0, alloyCost: 0, aetherCost: 0, goldCost: 0,
    perk: 'Standard Service Issue'
  }),
  2: Object.freeze({
    tier: 2, roman: 'II', name: 'Tempered Basalt',
    dmgMult: 1.15, poiseBonus: 1, catalystSockets: 0, rangeBonus: 0, aoeBonus: 0, critElemPulse: false,
    statFloor: 2, alloyCost: 1, aetherCost: 10, goldCost: 40,
    perk: '+15% Damage, +1 Posture/Poise Break'
  }),
  3: Object.freeze({
    tier: 3, roman: 'III', name: 'Void-Forged Ceramic',
    dmgMult: 1.30, poiseBonus: 1, catalystSockets: 1, rangeBonus: 0, aoeBonus: 0, critElemPulse: false,
    statFloor: 2, alloyCost: 2, aetherCost: 25, goldCost: 90,
    perk: '+30% Damage, +1 Poise, +1 Elemental Catalyst Socket'
  }),
  4: Object.freeze({
    tier: 4, roman: 'IV', name: 'Astral Titanium',
    dmgMult: 1.50, poiseBonus: 1, catalystSockets: 1, rangeBonus: 1, aoeBonus: 1, critElemPulse: false,
    statFloor: 4, alloyCost: 3, aetherCost: 45, goldCost: 160,
    perk: '+50% Damage, +1 Poise, Catalyst Socket, +1 Attack Range & +1 AoE Splash'
  }),
  5: Object.freeze({
    tier: 5, roman: 'V', name: 'Primordial Alloy',
    dmgMult: 1.65, poiseBonus: 1, catalystSockets: 1, rangeBonus: 1, aoeBonus: 1, critElemPulse: true,
    statFloor: 6, alloyCost: 4, aetherCost: 80, goldCost: 260,
    perk: '+65% Damage, Criticals trigger 3x3 Elemental Rupture Burst'
  })
});

export const CATALYSTS = Object.freeze({
  blazing: Object.freeze({
    id: 'blazing', name: 'Blazing Shard', element: 'FIRE',
    applyStatus: StatusType.BURNING, statusDuration: 2, volatilityDelta: 25,
    color: '#f97316',
    desc: 'Infuses weapon attacks with Fire, applies Burn, +25 Tile Volatility'
  }),
  torrential: Object.freeze({
    id: 'torrential', name: 'Torrential Core', element: 'ICE',
    applyStatus: StatusType.CHILLED, statusDuration: 1, volatilityDelta: 20,
    color: '#38bdf8',
    desc: 'Infuses weapon attacks with Ice, applies Chilled (-2 Move), +20 Volatility'
  }),
  conductive: Object.freeze({
    id: 'conductive', name: 'Conductive Coil', element: 'LIGHTNING',
    applyStatus: StatusType.SHOCKED, statusDuration: 1, volatilityDelta: 30,
    color: '#22d3ee',
    desc: 'Infuses weapon attacks with Lightning (+50% vs Shields) & Shocked'
  }),
  radiant: Object.freeze({
    id: 'radiant', name: 'Radiant Prism', element: 'RADIANT',
    armorShred: 1, volatilityDelta: 20,
    color: '#fbbf24',
    desc: 'Infuses weapon attacks with Radiant (+50% vs Shields) & shreds 1 Armor'
  }),
  astral: Object.freeze({
    id: 'astral', name: 'Astral Null-Stone', element: 'ARCANE',
    applyStatus: StatusType.PINNED, statusDuration: 1, volatilityDelta: 35,
    color: '#a855f7',
    desc: 'Infuses weapon attacks with Arcane, +35 Tile Volatility & destabilizes'
  })
});

export const OFF_HANDS = Object.freeze({
  none: Object.freeze({
    id: 'none', name: 'Open Hand', armorBonus: 0, shieldBonus: 0, moveBonus: 0,
    aimBonus: 0, evasionBonus: 0, critBonus: 0, rangeBonus: 0, poiseBonus: 0,
    supportBonus: 0, volatilityBonus: 0,
    desc: 'No Off-Hand Module equipped'
  }),
  tower_shield: Object.freeze({
    id: 'tower_shield', name: 'Aether Tower Shield', armorBonus: 1, shieldBonus: 2, moveBonus: 0,
    aimBonus: 0, evasionBonus: 0, critBonus: 0, rangeBonus: 0, poiseBonus: 1,
    supportBonus: 0, volatilityBonus: 0,
    desc: '+1 Armor, +2 Starting Shield, +1 Poise Damage'
  }),
  parry_buckler: Object.freeze({
    id: 'parry_buckler', name: 'Mirror Buckler', armorBonus: 0, shieldBonus: 1, moveBonus: 0,
    aimBonus: 0, evasionBonus: 8, critBonus: 5, rangeBonus: 0, poiseBonus: 0,
    supportBonus: 0, volatilityBonus: 0,
    desc: '+1 Shield, +8% Evasion, +5% Crit Chance'
  }),
  focus_lens: Object.freeze({
    id: 'focus_lens', name: 'Focusing Prism', armorBonus: 0, shieldBonus: 0, moveBonus: 0,
    aimBonus: 8, evasionBonus: 0, critBonus: 3, rangeBonus: 1, poiseBonus: 0,
    supportBonus: 0, volatilityBonus: 0,
    desc: '+1 Attack Range, +8% Aim, +3% Crit Chance'
  }),
  stim_injector: Object.freeze({
    id: 'stim_injector', name: 'Bio-Alchemy Syringe', armorBonus: 0, shieldBonus: 0, moveBonus: 1,
    aimBonus: 0, evasionBonus: 3, critBonus: 0, rangeBonus: 0, poiseBonus: 0,
    supportBonus: 1, volatilityBonus: 0,
    desc: '+1 Move Range, +3% Evasion, +1 Heal/Ward Strength'
  }),
  harmonic_chime: Object.freeze({
    id: 'harmonic_chime', name: 'Acoustic Resonator', armorBonus: 0, shieldBonus: 0, moveBonus: 0,
    aimBonus: 3, evasionBonus: 0, critBonus: 0, rangeBonus: 0, poiseBonus: 1,
    supportBonus: 0, volatilityBonus: 15,
    desc: '+1 Poise Damage & +15 Elemental Tile Volatility per cast'
  })
});

export const ARMOR_RIGS = Object.freeze({
  light_weave: Object.freeze({
    id: 'light_weave', name: 'Phase-Silk Vestments', weightClass: 'Light',
    armor: 0, shield: 3, moveDelta: 1, evasionDelta: 8, critDelta: 0, hazardResist: 0,
    desc: 'Light Rig: 0 Armor, +3 Shield, +1 Move, +8% Evasion'
  }),
  infiltrator_rig: Object.freeze({
    id: 'infiltrator_rig', name: 'Shadow-Cloak Harness', weightClass: 'Light',
    armor: 1, shield: 0, moveDelta: 1, evasionDelta: 10, critDelta: 5, hazardResist: 0,
    desc: 'Light Rig: 1 Armor, +1 Move, +10% Evasion, +5% Crit'
  }),
  medium_carapace: Object.freeze({
    id: 'medium_carapace', name: 'Runic Brigandine', weightClass: 'Medium',
    armor: 1, shield: 2, moveDelta: 0, evasionDelta: 4, critDelta: 0, hazardResist: 0,
    desc: 'Medium Rig: 1 Armor, +2 Shield, +4% Evasion'
  }),
  heavy_plate: Object.freeze({
    id: 'heavy_plate', name: 'Aether-Alloy Cuirass', weightClass: 'Heavy',
    armor: 2, shield: 2, moveDelta: 0, evasionDelta: 0, critDelta: 0, hazardResist: 1,
    desc: 'Heavy Rig: 2 Armor, +2 Shield, +1 Hazard Resist'
  }),
  juggernaut_bulwark: Object.freeze({
    id: 'juggernaut_bulwark', name: 'Dreadnought Plate', weightClass: 'Heavy',
    armor: 3, shield: 0, moveDelta: -1, evasionDelta: -5, critDelta: 0, hazardResist: 2,
    desc: 'Super-Heavy Rig: 3 Armor, -1 Move, -5% Evasion, +2 Hazard Resist'
  })
});

export const TROPHY_TOMES = Object.freeze({
  trophy_archon_singularity: Object.freeze({
    id: 'trophy_archon_singularity', name: 'Archon Singularity Tome',
    skillId: 'trophy_archon_singularity', bossOrigin: 'Archon-Vessel',
    desc: '3T CD: 3x3 Arcane Compression + Staggered (1T) + triggers existing zones'
  }),
  trophy_gorgon_magma: Object.freeze({
    id: 'trophy_gorgon_magma', name: 'Gorgon Magma Roar',
    skillId: 'trophy_gorgon_magma', bossOrigin: 'Slag-Gorgon',
    desc: '3T CD: 3x3 Molten Slag + 5 Fire DMG + Burn'
  }),
  trophy_fulgurite_storm: Object.freeze({
    id: 'trophy_fulgurite_storm', name: 'Fulgurite Storm-Arc',
    skillId: 'trophy_fulgurite_storm', bossOrigin: 'Storm-Herald',
    desc: '3T CD: Chains Lightning across 3 enemies + Shocked'
  }),
  trophy_void_decree: Object.freeze({
    id: 'trophy_void_decree', name: 'Void-Eye Decree',
    skillId: 'trophy_void_decree', bossOrigin: 'Void-Sovereign',
    desc: '3T CD: 5 Radiant DMG (4 Poise) + inflicts Panicked'
  })
});

export const LEGACY_CONSUMABLE_MIGRATION_MAP = Object.freeze({
  concussion_flask: 'cryo_frost_canister',
  catalyst_vial: 'grease_oil_flask',
  field_bandage: 'coagulant_draught',
  aether_capacitor_cell: 'adrenaline_injector',
  smoke_canister: 'smoke_steam_bomb'
});

export const CONSUMABLES = Object.freeze({
  grease_oil_flask: Object.freeze({
    id: 'grease_oil_flask', name: 'Grease / Oil Flask', category: 'L0 Throwable',
    targetType: 'GROUND_AOE', range: 5, aoeRadius: 1, apCost: 1,
    zoneKind: 'OIL', zoneDuration: 3, volatilityDelta: 35,
    desc: 'L0 2×2 Throwable (1 AP): Coats ground in Flammable Oil; any Fire hit ignites Wildfire (+35 Volatility).'
  }),
  caustic_acid_vial: Object.freeze({
    id: 'caustic_acid_vial', name: 'Caustic Acid Vial', category: 'L0 Throwable',
    targetType: 'GROUND_AOE', range: 5, aoeRadius: 1, apCost: 1,
    zoneKind: 'ACID', zoneDuration: 2, baseDamage: 2, armorShred: 2,
    applyStatus: StatusType.ACID_CORRODED,
    desc: 'L0 2×2 Throwable (1 AP): Floods zone in Acid, stripping -2 Armor & dealing corrosive tick damage.'
  }),
  cryo_frost_canister: Object.freeze({
    id: 'cryo_frost_canister', name: 'Cryo-Frost Canister', category: 'L0 Throwable',
    targetType: 'GROUND_AOE', range: 5, aoeRadius: 1, apCost: 1,
    zoneKind: 'BLACK_ICE', zoneDuration: 2, baseDamage: 2, element: 'ICE',
    applyStatus: StatusType.CHILLED,
    desc: 'L0 2×2 Throwable (1 AP): Chills zone (-2 Move) and freezes ground into frictionless Black Ice.'
  }),
  smoke_steam_bomb: Object.freeze({
    id: 'smoke_steam_bomb', name: 'Smoke / Steam Bomb', category: 'L2 Throwable',
    targetType: 'GROUND_AOE', range: 5, aoeRadius: 1, apCost: 1,
    zoneKind: 'SMOKE_CLOUD', zoneDuration: 2, aimPenalty: 40,
    desc: 'L2 3×3 Throwable (1 AP): Deploys opaque Smoke Cloud for 2 turns, blocking ranged LoS (-40% Aim).'
  }),
  conductive_blade_oil: Object.freeze({
    id: 'conductive_blade_oil', name: 'Conductive Blade Oil', category: 'Weapon Coating',
    targetType: 'SELF', range: 0, allowSelf: true, apCost: 0,
    isCoating: true, coatingElement: 'LIGHTNING', coatingAttacks: 2,
    desc: '0 AP (1/turn): Coats weapon for 2 attacks — converts 50% DMG to Lightning & arcs across wet/metal tiles.'
  }),
  pyre_resin_coating: Object.freeze({
    id: 'pyre_resin_coating', name: 'Pyre Resin Coating', category: 'Weapon Coating',
    targetType: 'SELF', range: 0, allowSelf: true, apCost: 0,
    isCoating: true, coatingElement: 'FIRE', coatingAttacks: 2,
    desc: '0 AP (1/turn): Coats weapon for 2 attacks — converts 50% DMG to Fire & ignites Oil zones into Wildfire.'
  }),
  coagulant_draught: Object.freeze({
    id: 'coagulant_draught', name: 'Coagulant Draught', category: 'Medical Stim',
    targetType: 'ALLY', range: 2, allowSelf: true, apCost: 1,
    healAmount: 8, cleanseStatuses: [StatusType.BLEEDING, StatusType.POISONED],
    desc: '1 AP Medical Stim: Restores 8 HP (FAI-scaled) and immediately cleanses Bleeding & Poisoned.'
  }),
  adrenaline_injector: Object.freeze({
    id: 'adrenaline_injector', name: 'Adrenaline Injector', category: 'Stamina Stim',
    targetType: 'ALLY', range: 1, allowSelf: true, apCost: 1,
    grantAp: 1, clearControl: true, inflictFatigue: true,
    desc: '1 AP Stamina Stim: Grants +1 AP this turn, clears Pinned/Rooted/Prone; inflicts 1 Fatigue next turn.'
  }),
  phoenix_aether_vial: Object.freeze({
    id: 'phoenix_aether_vial', name: 'Phoenix Aether-Vial', category: 'Revival Relic',
    targetType: 'DOWNED_ALLY', range: 1, allowSelf: false, apCost: 1,
    reviveHpPct: 0.25, isMagicRelic: true,
    desc: '1 AP Adjacent Relic: Revives a downed operative in combat at 25% Max HP, preventing Infirmary trauma.'
  }),
  soul_tether_crystal: Object.freeze({
    id: 'soul_tether_crystal', name: 'Soul Tether Crystal', category: 'Extraction Relic',
    targetType: 'OUT_OF_COMBAT', range: 0, allowSelf: true, apCost: 2,
    extractSquad: true, isMagicRelic: true,
    desc: '2 AP Out-of-Combat Relic: Emergency rift extracting squad + 100% of Expedition Loot Pouch to The Aegis.'
  })
});

export const WEAPON_THEMES = Object.freeze({
  // --- Paladin (knight) ---
  paladin_greatsword: Object.freeze({
    id: 'paladin_greatsword', classKey: 'knight', slotLabel: 'Kit A',
    name: 'Hard-Light Greatsword', archetypeRole: 'Aggressive Vanguard',
    primaryStat: 'str', secondaryStat: 'fai', hands: 2,
    basicProjectile: 'aether_javelin', basicMelee: 'radiant_halberd',
    skills: ['radiant_wave', 'aegis_stance', 'radiant_sanctum', 'reaper_cleave'],
    signatureSkillId: 'reaper_cleave',
    desc: '2H Hard-light greatsword excelling at blade waves & Reaper kill-chains'
  }),
  paladin_warhammer: Object.freeze({
    id: 'paladin_warhammer', classKey: 'knight', slotLabel: 'Kit B',
    name: 'Sanctified Warhammer & Shield', archetypeRole: 'Immovable Bulwark',
    primaryStat: 'str', secondaryStat: 'fai', hands: 1,
    basicProjectile: 'aether_javelin', basicMelee: 'warhammer_slam',
    skills: ['shield_bash', 'phalanx_anchor', 'aegis_stance', 'bastion_ward'],
    signatureSkillId: 'phalanx_anchor',
    desc: '1H Warhammer + Tower Shield build with massive 3-Poise breaks & squad wards'
  }),
  paladin_staff: Object.freeze({
    id: 'paladin_staff', classKey: 'knight', slotLabel: 'Kit C',
    name: 'Radiance Channeling Staff', archetypeRole: 'Support Priest',
    primaryStat: 'fai', secondaryStat: 'int', hands: 2,
    basicProjectile: 'divine_lance', basicMelee: 'staff_smite',
    skills: ['radiant_sanctum', 'bastion_ward', 'purifying_pulse', 'retribution_beam'],
    signatureSkillId: 'retribution_beam',
    desc: '2H Holy Channeler projecting 10-tile Radiant beams, cleanses & sanctums'
  }),

  // --- Pyromancer (pyromancer) ---
  pyromancer_cinder: Object.freeze({
    id: 'pyromancer_cinder', classKey: 'pyromancer', slotLabel: 'Kit A',
    name: 'Pyre-Censer & Bell', archetypeRole: 'Choir Igniter',
    primaryStat: 'int', secondaryStat: 'fai', hands: 1,
    basicProjectile: 'rapture_glow', basicMelee: 'cinder_brand',
    skills: ['blaze_of_rapture', 'magma_fissure', 'prism_flare', 'choir_conflagration'],
    signatureSkillId: 'choir_conflagration',
    desc: '1H Incense censer applying Burn + Panicked Willpower saves in 3x3 zones'
  }),
  pyromancer_lens: Object.freeze({
    id: 'pyromancer_lens', classKey: 'pyromancer', slotLabel: 'Kit B',
    name: 'Precision Ignition-Lens', archetypeRole: 'Thermal Sniper',
    primaryStat: 'int', secondaryStat: 'fai', hands: 2,
    basicProjectile: 'tracer_glow', basicMelee: 'thermal_sear',
    skills: ['prism_flare', 'blaze_of_rapture', 'guiding_beacon', 'crown_conflagration'],
    signatureSkillId: 'crown_conflagration',
    desc: '2H Solar focusing array melting enemy Armor from 10 tiles away'
  }),
  pyromancer_cannon: Object.freeze({
    id: 'pyromancer_cannon', classKey: 'pyromancer', slotLabel: 'Kit C',
    name: 'Aether-Mortar Cannon', archetypeRole: 'Heavy Artillery',
    primaryStat: 'int', secondaryStat: 'str', hands: 2,
    basicProjectile: 'smolder_shell', basicMelee: 'cannon_stock',
    skills: ['breach_flare', 'magma_fissure', 'gale_surge', 'plasma_conflagration'],
    signatureSkillId: 'plasma_conflagration',
    desc: '2H Bombardment cannon shattering cover & carpet-bombing Molten Slag'
  }),

  // --- Tempest Caller (stormcaller) ---
  tempest_amphora: Object.freeze({
    id: 'tempest_amphora', classKey: 'stormcaller', slotLabel: 'Kit A',
    name: 'Tidal Amphora', archetypeRole: 'Cryo-Hydraulic',
    primaryStat: 'int', secondaryStat: 'dex', hands: 1,
    basicProjectile: 'tidal_bolt', basicMelee: 'frost_staff',
    skills: ['glacial_rime', 'deluge_surge', 'gale_surge', 'thunderdrop'],
    signatureSkillId: 'deluge_surge',
    desc: '1H Frost & water conduit flooding battlefields with Black Ice + Electrified tiles'
  }),
  tempest_fulgurite: Object.freeze({
    id: 'tempest_fulgurite', classKey: 'stormcaller', slotLabel: 'Kit B',
    name: 'Fulgurite Arc-Rod', archetypeRole: 'High-Voltage Striker',
    primaryStat: 'int', secondaryStat: 'dex', hands: 1,
    basicProjectile: 'volt_lance', basicMelee: 'arc_staff_strike',
    skills: ['arc_bolt', 'gale_surge', 'glacial_rime', 'chrono_surge'],
    signatureSkillId: 'chrono_surge',
    desc: '1H Conduit rod chaining Shock across targets & accelerating ally AT timers'
  }),
  tempest_fan: Object.freeze({
    id: 'tempest_fan', classKey: 'stormcaller', slotLabel: 'Kit C',
    name: 'Wind-Resonance War Fan', archetypeRole: 'Kinetic Gales',
    primaryStat: 'int', secondaryStat: 'fai', hands: 1,
    basicProjectile: 'zephyr_dart', basicMelee: 'fan_sweep',
    skills: ['gale_surge', 'sonic_chime', 'chrono_surge', 'thunderdrop'],
    signatureSkillId: 'sonic_chime',
    desc: '1H Sonic war fan stripping Armor, knocking back packs, and shattering Posture'
  }),

  // --- Lithomancer (lithomancer) ---
  lithomancer_mason: Object.freeze({
    id: 'lithomancer_mason', classKey: 'lithomancer', slotLabel: 'Kit A',
    name: "Mason's Chisel & Carbine", archetypeRole: 'Geo-Architect',
    primaryStat: 'int', secondaryStat: 'str', hands: 1,
    basicProjectile: 'ferro_carbine', basicMelee: 'iron_gauntlet',
    skills: ['ferric_bulwark', 'iron_mend', 'magma_fissure', 'purifying_pulse'],
    signatureSkillId: 'ferric_bulwark',
    desc: '1H Bastion builder fabricating metallic Half Cover & healing squad Armor'
  }),
  lithomancer_lodestone: Object.freeze({
    id: 'lithomancer_lodestone', classKey: 'lithomancer', slotLabel: 'Kit B',
    name: 'Lodestone & Gauntlet', archetypeRole: 'Magneto-Kinetic',
    primaryStat: 'int', secondaryStat: 'str', hands: 1,
    basicProjectile: 'shale_hurl', basicMelee: 'magnetic_slam',
    skills: ['magnetic_pull', 'shrapnel_caltrops', 'iron_mend', 'ferric_bulwark'],
    signatureSkillId: 'magnetic_pull',
    desc: '1H Magnetic yank & electrified shrapnel control dragging foes out of cover'
  }),
  lithomancer_sledge: Object.freeze({
    id: 'lithomancer_sledge', classKey: 'lithomancer', slotLabel: 'Kit C',
    name: 'Tectonic Sledgehammer', archetypeRole: 'Seismic Breacher',
    primaryStat: 'str', secondaryStat: 'int', hands: 2,
    basicProjectile: 'shale_hurl', basicMelee: 'tectonic_maul',
    skills: ['shield_bash', 'mud_snare', 'seismic_slam', 'iron_mend'],
    signatureSkillId: 'seismic_slam',
    desc: '2H Heavy breaker demolishing Armor (-2), cover, and 5-Poise Posture in 3x3'
  }),

  // --- Illusionist (illusionist) ---
  illusionist_mirrors: Object.freeze({
    id: 'illusionist_mirrors', classKey: 'illusionist', slotLabel: 'Kit A',
    name: 'Mirrored Deck', archetypeRole: 'Deception & Swap',
    primaryStat: 'int', secondaryStat: 'fai', hands: 1,
    basicProjectile: 'prism_shard', basicMelee: 'mirror_feint',
    skills: ['mirror_step', 'holo_decoy', 'gravity_well', 'astral_compression'],
    signatureSkillId: 'mirror_step',
    desc: '1H Tactician kit swapping ally coordinates & deploying holographic cover'
  }),
  illusionist_orb: Object.freeze({
    id: 'illusionist_orb', classKey: 'illusionist', slotLabel: 'Kit B',
    name: 'Orb of Unfurling', archetypeRole: 'Singularity Controller',
    primaryStat: 'int', secondaryStat: 'fai', hands: 2,
    basicProjectile: 'astral_dart', basicMelee: 'gravity_pulse',
    skills: ['gravity_well', 'astral_compression', 'mirror_step', 'gravity_lock'],
    signatureSkillId: 'gravity_well',
    desc: '2H Gravity well caster grouping packs into hazards & compressing zone ticks'
  }),
  illusionist_cestus: Object.freeze({
    id: 'illusionist_cestus', classKey: 'illusionist', slotLabel: 'Kit C',
    name: 'Phase-Touch Cestus', archetypeRole: 'Spectral Assassin',
    primaryStat: 'int', secondaryStat: 'str', hands: 1,
    basicProjectile: 'phase_bolt', basicMelee: 'cestus_jab',
    skills: ['phase_strike', 'mirror_step', 'holo_decoy', 'gravity_lock'],
    signatureSkillId: 'phase_strike',
    desc: '1H Armor-ignoring phase strikes designed to burst high-armor bosses'
  }),

  // --- Pathfinder (ranger) ---
  pathfinder_longbow: Object.freeze({
    id: 'pathfinder_longbow', classKey: 'ranger', slotLabel: 'Kit A',
    name: 'Composite Longbow', archetypeRole: 'Overwatcher Sniper',
    primaryStat: 'dex', secondaryStat: 'fai', hands: 2,
    basicProjectile: 'long_rifle_shot', basicMelee: 'combat_knife',
    skills: ['pinning_shot', 'radiant_execution', 'venomous_cloud', 'guiding_beacon'],
    signatureSkillId: 'radiant_execution',
    desc: '2H 12-tile Overwatch sniper punishing exposed targets with Radiant Execution'
  }),
  pathfinder_daggers: Object.freeze({
    id: 'pathfinder_daggers', classKey: 'ranger', slotLabel: 'Kit B',
    name: 'Twin Shadow Daggers', archetypeRole: 'Alchemy Skirmisher',
    primaryStat: 'dex', secondaryStat: 'int', hands: 1,
    basicProjectile: 'throwing_needle', basicMelee: 'twin_fangs',
    skills: ['tendon_rend', 'venomous_cloud', 'adrenaline_stim', 'radiant_execution'],
    signatureSkillId: 'tendon_rend',
    desc: '1H Dual-dagger bleed + poison skirmisher with Adrenaline Stims'
  }),
  pathfinder_harpoon: Object.freeze({
    id: 'pathfinder_harpoon', classKey: 'ranger', slotLabel: 'Kit C',
    name: 'Grapple-Harpoon Rig', archetypeRole: 'Hazard Controller',
    primaryStat: 'dex', secondaryStat: 'str', hands: 2,
    basicProjectile: 'harpoon_bolt', basicMelee: 'rig_hook',
    skills: ['hazard_drag', 'pinning_shot', 'frost_mine', 'broadhead_volley'],
    signatureSkillId: 'hazard_drag',
    desc: '2H Mechanical winch dragging targets into traps, Black Ice, and broadheads'
  })
});

export { WEAPON_MODS, BOSS_SIGNATURE_WEAPONS } from './inventoryAndDropsData.js';

export const DEFAULT_LOADOUT_BY_CLASS = Object.freeze({
  knight: Object.freeze({
    themeId: 'paladin_greatsword',
    tier: 1,
    catalystId: null,
    weaponModId: null,
    signatureWeaponId: null,
    offHandId: 'none',
    armorId: 'medium_carapace',
    trophyId: null,
    consumables: ['cryo_frost_canister', 'coagulant_draught']
  }),
  pyromancer: Object.freeze({
    themeId: 'pyromancer_cinder',
    tier: 1,
    catalystId: null,
    weaponModId: null,
    signatureWeaponId: null,
    offHandId: 'none',
    armorId: 'light_weave',
    trophyId: null,
    consumables: ['grease_oil_flask', 'coagulant_draught']
  }),
  stormcaller: Object.freeze({
    themeId: 'tempest_fulgurite',
    tier: 1,
    catalystId: null,
    weaponModId: null,
    signatureWeaponId: null,
    offHandId: 'none',
    armorId: 'light_weave',
    trophyId: null,
    consumables: ['conductive_blade_oil', 'adrenaline_injector']
  }),
  lithomancer: Object.freeze({
    themeId: 'lithomancer_mason',
    tier: 1,
    catalystId: null,
    weaponModId: null,
    signatureWeaponId: null,
    offHandId: 'none',
    armorId: 'heavy_plate',
    trophyId: null,
    consumables: ['caustic_acid_vial', 'smoke_steam_bomb']
  }),
  illusionist: Object.freeze({
    themeId: 'illusionist_mirrors',
    tier: 1,
    catalystId: null,
    weaponModId: null,
    signatureWeaponId: null,
    offHandId: 'none',
    armorId: 'light_weave',
    trophyId: null,
    consumables: ['smoke_steam_bomb', 'adrenaline_injector']
  }),
  ranger: Object.freeze({
    themeId: 'pathfinder_longbow',
    tier: 1,
    catalystId: null,
    weaponModId: null,
    signatureWeaponId: null,
    offHandId: 'none',
    armorId: 'infiltrator_rig',
    trophyId: null,
    consumables: ['pyre_resin_coating', 'coagulant_draught']
  })
});

export function getThemesForClass(classKey) {
  return Object.values(WEAPON_THEMES).filter((t) => t.classKey === classKey);
}

export function getWeaponTheme(themeId, fallbackClassKey = null) {
  if (themeId && WEAPON_THEMES[themeId]) return WEAPON_THEMES[themeId];
  if (fallbackClassKey && DEFAULT_LOADOUT_BY_CLASS[fallbackClassKey]) {
    return WEAPON_THEMES[DEFAULT_LOADOUT_BY_CLASS[fallbackClassKey].themeId];
  }
  return WEAPON_THEMES.paladin_greatsword;
}

export function getWeaponTierData(tier = 1) {
  const clamped = Math.max(1, Math.min(5, Math.round(Number(tier) || 1)));
  return WEAPON_TIERS[clamped];
}
