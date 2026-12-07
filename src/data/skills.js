import { StatusType } from './statuses.js';

export const TargetType = Object.freeze({
  ENEMY: 'ENEMY',
  ALLY: 'ALLY',
  SELF: 'SELF',
  GROUND_AOE: 'GROUND_AOE',
  EMPTY_TILE: 'EMPTY_TILE',
  LINE_DASH: 'LINE_DASH'
});

export const EffectType = Object.freeze({
  DAMAGE: 'DAMAGE',
  KNOCKBACK: 'KNOCKBACK',
  PULL: 'PULL',
  SWAP_STEP: 'SWAP_STEP',
  COMPRESS_HAZARD: 'COMPRESS_HAZARD',
  DECOY: 'DECOY',
  CHAIN: 'CHAIN',
  SPAWN_COVER: 'SPAWN_COVER',
  HEAL_BUFF: 'HEAL_BUFF',
  SHIELD: 'SHIELD',
  STANCE: 'STANCE',
  SUPPRESS: 'SUPPRESS',
  DEBUFF_ONLY: 'DEBUFF_ONLY',
  TELEGRAPH_RIFT: 'TELEGRAPH_RIFT',
  LINGERING_ZONE: 'LINGERING_ZONE',
  WARD_AOE: 'WARD_AOE',
  CLEANSE_BUFF: 'CLEANSE_BUFF',
  HASTE_BUFF: 'HASTE_BUFF',
  FOCUS_BUFF: 'FOCUS_BUFF'
});

export const SKILLS = Object.freeze({
  // --- Legacy & Paladin (knight) Skills ---
  shield_bash: {
    id: 'shield_bash', name: 'Shield Bash', apCost: 1, cooldown: 1, atDelay: 12,
    targetType: TargetType.ENEMY, range: 1, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.KNOCKBACK, basePower: 5, baseDamageOverride: 5, poiseDamage: 3,
    primaryStat: 'str', isHeavyPhysical: true, armorShred: 1, flatAmount: 2,
    desc: '5 Base (STR Heavy) + 3 Poise + shreds 1 Armor + 1-tile knockback (+2 wall slam)'
  },
  aegis_stance: {
    id: 'aegis_stance', name: 'Aegis Stance', apCost: 1, cooldown: 2, atDelay: 10, isSupport: true,
    targetType: TargetType.SELF, range: 0, aoeRadius: 0, requiresLos: false,
    primaryStat: 'fai',
    effectType: EffectType.STANCE, applyStatus: StatusType.AEGIS_STANCE, statusDuration: 1,
    desc: '-50% dmg taken + melee auto-counter (Act-then-Move)'
  },
  radiant_sanctum: {
    id: 'radiant_sanctum', name: 'Radiant Sanctum', apCost: 1, cooldown: 3, atDelay: 16,
    targetType: TargetType.GROUND_AOE, range: 5, aoeRadius: 1, requiresLos: true,
    primaryStat: 'fai', element: 'RADIANT', poiseDamage: 1,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'CONSECRATED', zoneTurns: 2, tickDamage: 3, healAmount: 3,
    desc: '3x3 Consecrated Ground (2T · FAI): heals allies, damages foes, Purges Rift/Venom'
  },
  bastion_ward: {
    id: 'bastion_ward', name: 'Bastion Ward', apCost: 1, cooldown: 3, atDelay: 12, isSupport: true,
    targetType: TargetType.ALLY, range: 4, allowSelf: true, aoeRadius: 1, requiresLos: false,
    primaryStat: 'fai',
    effectType: EffectType.WARD_AOE, flatAmount: 3, applyStatus: StatusType.IRON_ARMOR, statusDuration: 1, statusMagnitude: 1,
    desc: 'Radius-1 ally AoE (FAI-scaled): +Shield & +1 Armor (1T · Act-then-Move)'
  },
  radiant_wave: {
    id: 'radiant_wave', name: 'Astral Blade Wave', apCost: 1, cooldown: 2, atDelay: 14,
    targetType: TargetType.ENEMY, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 6, baseDamageOverride: 6, poiseDamage: 2,
    primaryStat: 'str', secondaryStat: 'fai', element: 'RADIANT',
    desc: 'Hard-light blade slash (6 Base · STR+FAI Radiant, splashes adjacent foes)'
  },
  reaper_cleave: {
    id: 'reaper_cleave', name: 'Reaper Cleave', apCost: 1, cooldown: 2, atDelay: 15,
    targetType: TargetType.ENEMY, range: 1, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 7, baseDamageOverride: 7, poiseDamage: 3,
    primaryStat: 'str', isHeavyPhysical: true, refundApOnKill: 1,
    desc: '7 Base (STR Heavy) · Killing target refunds 1 AP + 1 Move for follow-up chains'
  },
  phalanx_anchor: {
    id: 'phalanx_anchor', name: 'Phalanx Anchor', apCost: 1, cooldown: 2, atDelay: 10, isSupport: true,
    targetType: TargetType.ALLY, range: 3, allowSelf: true, aoeRadius: 1, requiresLos: false,
    primaryStat: 'fai',
    effectType: EffectType.WARD_AOE, flatAmount: 4, applyStatus: StatusType.IRON_ARMOR, statusDuration: 2, statusMagnitude: 2,
    desc: 'Tower-shield bastion: +Shield & +2 Armor (2T) to allies in radius 1'
  },
  retribution_beam: {
    id: 'retribution_beam', name: 'Divine Judgment', apCost: 2, cooldown: 3, atDelay: 20,
    targetType: TargetType.ENEMY, range: 10, rangeProfile: 'long', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 7, baseDamageOverride: 7, poiseDamage: 2,
    primaryStat: 'fai', secondaryStat: 'int', element: 'RADIANT', ignoresHalfCover: true,
    desc: '7 Base (FAI+INT Radiant) piercing lance with +50% Ward Shred'
  },

  // --- Pyromancer Skills ---
  blaze_of_rapture: {
    id: 'blaze_of_rapture', name: 'Blaze of Rapture', apCost: 1, cooldown: 2, atDelay: 14,
    targetType: TargetType.GROUND_AOE, range: 5, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 2,
    primaryStat: 'int', secondaryStat: 'fai', element: 'FIRE',
    applyStatus: StatusType.PANICKED, statusDuration: 1,
    desc: '3x3 Fire surge (5 Base · INT+FAI Fire) + inflicts Panicked (Willpower save)'
  },
  choir_conflagration: {
    id: 'choir_conflagration', name: 'Choir Conflagration', apCost: 2, cooldown: 3, atDelay: 20,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'MOLTEN_SLAG', zoneTurns: 2, tickDamage: 4,
    basePower: 5, baseDamageOverride: 5, poiseDamage: 2,
    primaryStat: 'int', secondaryStat: 'fai', element: 'FIRE',
    applyStatus: StatusType.BURNING,
    desc: '3x3 Zealot Inferno (5 Base + 4T Burn · INT+FAI Fire) + builds Tile Volatility'
  },
  prism_flare: {
    id: 'prism_flare', name: 'Prism Flare', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 10, rangeProfile: 'long', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 6, baseDamageOverride: 6, poiseDamage: 1,
    primaryStat: 'int', element: 'FIRE', armorShred: 2, ignoresHalfCover: true,
    desc: 'Long-range surgical thermal beam (6 Base · INT Fire, shreds 2 Armor)'
  },
  crown_conflagration: {
    id: 'crown_conflagration', name: 'Crown Conflagration', apCost: 2, cooldown: 3, atDelay: 20,
    targetType: TargetType.ENEMY, range: 10, rangeProfile: 'long', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 8, baseDamageOverride: 8, poiseDamage: 2,
    primaryStat: 'int', secondaryStat: 'fai', element: 'FIRE', armorShred: 2,
    applyStatus: StatusType.BURNING, statusDuration: 2, statusMagnitude: 2,
    desc: '8 Base (INT+FAI Fire) searing beam + shreds 2 Armor + 2T Burn'
  },
  breach_flare: {
    id: 'breach_flare', name: 'Breach Flare', apCost: 1, cooldown: 2, atDelay: 14,
    targetType: TargetType.GROUND_AOE, range: 7, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 3,
    primaryStat: 'int', secondaryStat: 'str', element: 'FIRE', destroysCoverOnCast: true,
    desc: 'Cover-shattering mortar shell (5 Base · INT+STR Fire · 3 Poise)'
  },
  plasma_conflagration: {
    id: 'plasma_conflagration', name: 'Plasma Conflagration', apCost: 2, cooldown: 3, atDelay: 20,
    targetType: TargetType.GROUND_AOE, range: 7, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'MOLTEN_SLAG', zoneTurns: 2, tickDamage: 3,
    basePower: 6, baseDamageOverride: 6, poiseDamage: 3,
    primaryStat: 'int', secondaryStat: 'str', element: 'FIRE',
    applyStatus: StatusType.BURNING, destroysCoverOnCast: true,
    desc: 'Wide plasma bombardment (6 Base + Molten Slag · INT+STR Fire)'
  },

  // --- Legacy & Pathfinder (ranger) Skills ---
  pinning_shot: {
    id: 'pinning_shot', name: 'Pinning Shot', apCost: 1, cooldown: 2, atDelay: 10,
    targetType: TargetType.ENEMY, range: 12, rangeProfile: 'long', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, atDelayTarget: 15, poiseDamage: 2,
    primaryStat: 'dex', isFinesse: true,
    applyStatus: StatusType.PINNED, statusDuration: 1,
    desc: '5 Base (DEX Finesse) + Pinned (1T) + +15 AT Delay on target'
  },
  radiant_execution: {
    id: 'radiant_execution', name: 'Radiant Execution', apCost: 2, cooldown: 3, atDelay: 22,
    targetType: TargetType.ENEMY, range: 12, rangeProfile: 'long', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 7, baseDamageOverride: 7, bonusVsLowHpOrExposed: 3, poiseDamage: 2,
    primaryStat: 'dex', secondaryStat: 'fai', isFinesse: true,
    element: 'RADIANT', armorShred: 1, ignoresHalfCover: true,
    grazeDamageOverride: 3, grazeStripShield: 1,
    bonusCritDamagePct: 0.25, bonusVsStatus: StatusType.SHOCKED,
    desc: '7 Base (DEX+FAI Radiant, +3 vs <50% HP/Exposed), Graze deals 3 DMG & strips 1 Shield'
  },
  venomous_cloud: {
    id: 'venomous_cloud', name: 'Venomous Cloud', apCost: 1, cooldown: 2, atDelay: 15,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    primaryStat: 'int', secondaryStat: 'dex', element: 'POISON', poiseDamage: 1,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'TOXIC_MIRE', zoneTurns: 2, tickDamage: 3,
    applyStatus: StatusType.POISONED,
    desc: '3x3 Toxic Mire (2T · INT+DEX): armor-ignoring Poison DMG + -15% Aim'
  },
  guiding_beacon: {
    id: 'guiding_beacon', name: 'Guiding Beacon', apCost: 1, cooldown: 2, atDelay: 10, isSupport: true,
    targetType: TargetType.ALLY, range: 5, allowSelf: true, requiresLos: false,
    primaryStat: 'fai',
    effectType: EffectType.FOCUS_BUFF, applyStatus: StatusType.FOCUSED, statusDuration: 1,
    desc: 'Ally gains +15% Aim & +1 Range for 1T (Act-then-Move)'
  },
  broadhead_volley: {
    id: 'broadhead_volley', name: 'Broadhead Volley', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 10, rangeProfile: 'long', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 6, baseDamageOverride: 6, poiseDamage: 2,
    primaryStat: 'dex', isFinesse: true, armorShred: 2,
    applyStatus: StatusType.MARKED, statusDuration: 2,
    desc: '6 Base (DEX Finesse) + shreds 2 Armor + Marked (-10% Cover)'
  },
  tendon_rend: {
    id: 'tendon_rend', name: 'Tendon Rend', apCost: 1, cooldown: 2, atDelay: 10,
    targetType: TargetType.ENEMY, range: 1, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, atDelayTarget: 15, poiseDamage: 2,
    primaryStat: 'dex', isFinesse: true,
    applyStatus: StatusType.BLEEDING, statusDuration: 2, statusMagnitude: 2,
    desc: 'Close bleed strike (5 Base · DEX Finesse) + +15 AT Delay'
  },
  adrenaline_stim: {
    id: 'adrenaline_stim', name: 'Adrenaline Stim', apCost: 1, cooldown: 3, atDelay: 10, isSupport: true,
    targetType: TargetType.ALLY, range: 3, allowSelf: true, requiresLos: false,
    primaryStat: 'dex', secondaryStat: 'fai',
    effectType: EffectType.HASTE_BUFF, flatAmount: 15, applyStatus: StatusType.HASTED, statusDuration: 2,
    desc: 'Syringe injection: advances -15 AT & +1 Move (Act-then-Move)'
  },
  hazard_drag: {
    id: 'hazard_drag', name: 'Hazard Drag', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 8, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.PULL, basePower: 4, baseDamageOverride: 4, pullTiles: 2, poiseDamage: 3,
    primaryStat: 'dex', secondaryStat: 'str',
    desc: 'Winches enemy up to 2 tiles toward you through hazards (4 Base · DEX+STR)'
  },
  frost_mine: {
    id: 'frost_mine', name: 'Frost-Acid Mine', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    primaryStat: 'int', secondaryStat: 'dex', element: 'ICE', poiseDamage: 2,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'BLACK_ICE', zoneTurns: 2, tickDamage: 3,
    applyStatus: StatusType.CHILLED,
    desc: '3x3 Black Ice mine trap (2T · INT+DEX Ice): DMG + Chilled (-2 Move)'
  },

  // --- Legacy & Tempest Caller (stormcaller) Skills ---
  arc_bolt: {
    id: 'arc_bolt', name: 'Arc Bolt', apCost: 1, cooldown: 0, atDelay: 12,
    targetType: TargetType.ENEMY, range: 6, rangeProfile: 'medium', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.CHAIN, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'int', element: 'LIGHTNING', chainTargets: 1, chainRadius: 2,
    applyStatus: StatusType.SHOCKED, statusDuration: 1,
    desc: '4 Base (INT Lightning), chains to 1 enemy within 2 tiles + Shocked (+50% vs Shields)'
  },
  gale_surge: {
    id: 'gale_surge', name: 'Gale Surge', apCost: 1, cooldown: 3, atDelay: 15,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.KNOCKBACK, basePower: 3, baseDamageOverride: 3, poiseDamage: 2,
    primaryStat: 'int', element: 'AIR',
    desc: '3x3 AoE (3 Base · INT Air) + pushes 1 tile, shatters cover, disperses Venom'
  },
  glacial_rime: {
    id: 'glacial_rime', name: 'Glacial Rime', apCost: 1, cooldown: 2, atDelay: 15,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    primaryStat: 'int', element: 'ICE', poiseDamage: 1,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'BLACK_ICE', zoneTurns: 2, tickDamage: 2,
    applyStatus: StatusType.CHILLED,
    desc: '3x3 Black Ice (2T · INT Ice): Frost DMG, -2 Move, +15 AT slip, +1 knockback slide'
  },
  chrono_surge: {
    id: 'chrono_surge', name: 'Chrono Surge', apCost: 1, cooldown: 3, atDelay: 12, isSupport: true,
    targetType: TargetType.ALLY, range: 4, allowSelf: false, requiresLos: false,
    primaryStat: 'fai',
    effectType: EffectType.HASTE_BUFF, flatAmount: 20, applyStatus: StatusType.HASTED, statusDuration: 2,
    desc: 'Advances ally -20 AT & +1 Move Range (Act-then-Move)'
  },
  deluge_surge: {
    id: 'deluge_surge', name: 'Conductive Deluge', apCost: 1, cooldown: 2, atDelay: 14,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    primaryStat: 'int', secondaryStat: 'dex', element: 'LIGHTNING', poiseDamage: 2,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'ELECTRIFIED', zoneTurns: 2, tickDamage: 3,
    applyStatus: StatusType.SHOCKED,
    desc: '3x3 Electrified water field (2T · INT+DEX Lightning) + Shocked'
  },
  thunderdrop: {
    id: 'thunderdrop', name: 'Thunderdrop Plunge', apCost: 2, cooldown: 3, atDelay: 20,
    targetType: TargetType.ENEMY, range: 6, rangeProfile: 'medium', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 7, baseDamageOverride: 7, poiseDamage: 4,
    primaryStat: 'int', secondaryStat: 'dex', element: 'LIGHTNING',
    applyStatus: StatusType.SHOCKED, statusDuration: 1,
    desc: '7 Base (INT+DEX Lightning · 4 Poise) + Shocked (-20% Aim)'
  },
  sonic_chime: {
    id: 'sonic_chime', name: 'Sonic Chime Cone', apCost: 1, cooldown: 2, atDelay: 14,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 3,
    primaryStat: 'int', secondaryStat: 'fai', element: 'AIR', armorShred: 2,
    desc: '3x3 resonant pulse (4 Base · INT+FAI Air · 3 Poise · -2 Armor)'
  },

  // --- Legacy & Lithomancer Skills ---
  ferric_bulwark: {
    id: 'ferric_bulwark', name: 'Ferric Bulwark', apCost: 1, cooldown: 3, atDelay: 12, isSupport: true,
    targetType: TargetType.EMPTY_TILE, range: 4, aoeRadius: 0, requiresLos: true,
    primaryStat: 'str',
    effectType: EffectType.SPAWN_COVER, statusDuration: 3,
    desc: 'Spawns 1-tile metallic Half Cover (3 turns · Act-then-Move)'
  },
  iron_mend: {
    id: 'iron_mend', name: 'Iron Mend', apCost: 1, cooldown: 2, atDelay: 12, isSupport: true,
    targetType: TargetType.ALLY, range: 4, allowSelf: true, requiresLos: false,
    primaryStat: 'fai', secondaryStat: 'str',
    effectType: EffectType.HEAL_BUFF, flatAmount: 5,
    applyStatus: StatusType.IRON_ARMOR, statusDuration: 1, statusMagnitude: 2,
    desc: 'FAI-scaled Heal (5+ HP) + +2 Armor (1T · Act-then-Move)'
  },
  magma_fissure: {
    id: 'magma_fissure', name: 'Magma Fissure', apCost: 2, cooldown: 3, atDelay: 16,
    targetType: TargetType.GROUND_AOE, range: 5, aoeRadius: 1, requiresLos: true,
    primaryStat: 'int', secondaryStat: 'str', element: 'FIRE', poiseDamage: 2,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'MOLTEN_SLAG', zoneTurns: 2, tickDamage: 3,
    applyStatus: StatusType.BURNING, destroysCoverOnCast: true,
    desc: '3x3 Molten Slag (2T · INT+STR Fire): Fire DMG + Burn, shatters Full Cover, Ignites Venom'
  },
  purifying_pulse: {
    id: 'purifying_pulse', name: 'Purifying Pulse', apCost: 1, cooldown: 2, atDelay: 10, isSupport: true,
    targetType: TargetType.ALLY, range: 4, allowSelf: true, aoeRadius: 1, requiresLos: false,
    primaryStat: 'fai',
    effectType: EffectType.CLEANSE_BUFF, applyStatus: StatusType.IMMUNE, statusDuration: 1,
    desc: 'Radius-1 ally AoE: Cleanses debuffs + 1T Status Immunity (Act-then-Move)'
  },
  mud_snare: {
    id: 'mud_snare', name: 'Masonry Snare', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.GROUND_AOE, range: 5, aoeRadius: 1, requiresLos: true,
    primaryStat: 'int', secondaryStat: 'str', poiseDamage: 1,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'TOXIC_MIRE', zoneTurns: 2, tickDamage: 2,
    applyStatus: StatusType.CHILLED,
    desc: '3x3 boggy mortar trap slowing enemies (-2 Move) and chipping 2 DMG/turn'
  },
  magnetic_pull: {
    id: 'magnetic_pull', name: 'Magnetic Yank', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 6, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.PULL, basePower: 4, baseDamageOverride: 4, pullTiles: 2, poiseDamage: 2,
    primaryStat: 'int', secondaryStat: 'str',
    desc: 'Pulls enemy 2 tiles toward caster out of cover (4 Base · INT+STR)'
  },
  shrapnel_caltrops: {
    id: 'shrapnel_caltrops', name: 'Magnetized Caltrops', apCost: 1, cooldown: 2, atDelay: 14,
    targetType: TargetType.GROUND_AOE, range: 5, aoeRadius: 1, requiresLos: true,
    primaryStat: 'int', secondaryStat: 'str', element: 'LIGHTNING', poiseDamage: 2,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'ELECTRIFIED', zoneTurns: 2, tickDamage: 3,
    applyStatus: StatusType.BLEEDING,
    desc: '3x3 electrified metal field (INT+STR Lightning) + Bleed'
  },
  seismic_slam: {
    id: 'seismic_slam', name: 'Seismic Slam', apCost: 2, cooldown: 3, atDelay: 20,
    targetType: TargetType.ENEMY, range: 2, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.KNOCKBACK, basePower: 7, baseDamageOverride: 7, poiseDamage: 5,
    primaryStat: 'str', isHeavyPhysical: true, armorShred: 2, flatAmount: 2, destroysCoverOnCast: true,
    desc: '7 Base (STR Heavy · 5 Poise · -2 Armor), shatters cover & knocks back'
  },

  // --- Illusionist Skills ---
  mirror_step: {
    id: 'mirror_step', name: 'Mirror Step', apCost: 1, cooldown: 2, atDelay: 10, isSupport: true,
    targetType: TargetType.ALLY, range: 6, allowSelf: false, requiresLos: false,
    effectType: EffectType.SWAP_STEP, primaryStat: 'int', secondaryStat: 'fai',
    applyStatus: StatusType.FOCUSED, statusDuration: 1,
    desc: 'Swap grid coordinates with an ally within 6 tiles & grant Focused (Act-then-Move)'
  },
  holo_decoy: {
    id: 'holo_decoy', name: 'Prismatic Ward-Decoy', apCost: 1, cooldown: 3, atDelay: 12, isSupport: true,
    targetType: TargetType.EMPTY_TILE, range: 5, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DECOY, primaryStat: 'int', secondaryStat: 'fai',
    flatAmount: 4, applyStatus: StatusType.HUNKERED, statusDuration: 1,
    desc: 'Projects holographic cover beacon & grants +Shield + Hunkered (Act-then-Move)'
  },
  gravity_well: {
    id: 'gravity_well', name: 'Singularity Well', apCost: 2, cooldown: 3, atDelay: 18,
    targetType: TargetType.GROUND_AOE, range: 7, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.PULL, basePower: 5, baseDamageOverride: 5, pullTiles: 1, poiseDamage: 3,
    primaryStat: 'int', secondaryStat: 'fai', element: 'ARCANE',
    applyStatus: StatusType.PINNED, statusDuration: 1,
    desc: '3x3 gravity implosion pulling enemies inward out of cover + Pinned (1T)'
  },
  astral_compression: {
    id: 'astral_compression', name: 'Hazard Compression', apCost: 1, cooldown: 2, atDelay: 14,
    targetType: TargetType.GROUND_AOE, range: 7, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.COMPRESS_HAZARD, basePower: 4, baseDamageOverride: 4, poiseDamage: 2,
    primaryStat: 'int', element: 'ARCANE',
    desc: 'Triggers existing zone ticks 3x instantly & adds +35 Tile Volatility'
  },
  phase_strike: {
    id: 'phase_strike', name: 'Phase Strike', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 1, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 6, baseDamageOverride: 6, poiseDamage: 4,
    primaryStat: 'int', secondaryStat: 'str', ignoreArmor: true,
    desc: 'Armor-bypassing phase punch into Posture bar (6 Base · INT+STR · 4 Poise)'
  },
  gravity_lock: {
    id: 'gravity_lock', name: 'Gravity Lock', apCost: 2, cooldown: 3, atDelay: 18,
    targetType: TargetType.ENEMY, range: 4, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 7, baseDamageOverride: 7, poiseDamage: 4,
    primaryStat: 'int', secondaryStat: 'str', ignoreArmor: true,
    applyStatus: StatusType.PINNED, statusDuration: 2,
    desc: '7 Base (INT+STR · Ignore Armor · 4 Poise) + crushes target in Pinned (2T)'
  },

  // --- Boss Soul Tomes (Trophy Skill Slot, 3T CD) ---
  trophy_archon_singularity: {
    id: 'trophy_archon_singularity', name: 'Archon Singularity', apCost: 1, cooldown: 3, atDelay: 14, isTrophy: true,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.COMPRESS_HAZARD, basePower: 6, baseDamageOverride: 6, poiseDamage: 4,
    primaryStat: 'int', element: 'ARCANE',
    applyStatus: StatusType.STAGGERED, statusDuration: 1,
    desc: 'Boss Tome (3T CD): 3x3 Arcane rupture + Staggered (1T) + triggers zones'
  },
  trophy_gorgon_magma: {
    id: 'trophy_gorgon_magma', name: 'Gorgon Magma Roar', apCost: 1, cooldown: 3, atDelay: 14, isTrophy: true,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.LINGERING_ZONE, zoneKind: 'MOLTEN_SLAG', zoneTurns: 2, tickDamage: 4,
    basePower: 5, baseDamageOverride: 5, poiseDamage: 3,
    primaryStat: 'int', element: 'FIRE', applyStatus: StatusType.BURNING,
    desc: 'Boss Tome (3T CD): 3x3 Molten Slag + 5 Fire DMG + Burn'
  },
  trophy_fulgurite_storm: {
    id: 'trophy_fulgurite_storm', name: 'Fulgurite Storm-Arc', apCost: 1, cooldown: 3, atDelay: 14, isTrophy: true,
    targetType: TargetType.ENEMY, range: 6, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.CHAIN, basePower: 6, baseDamageOverride: 6, poiseDamage: 3,
    primaryStat: 'int', element: 'LIGHTNING', chainTargets: 2, chainRadius: 3,
    applyStatus: StatusType.SHOCKED, statusDuration: 1,
    desc: 'Boss Tome (3T CD): Chains across 3 enemies + Shocked (+50% vs Shields)'
  },
  trophy_void_decree: {
    id: 'trophy_void_decree', name: 'Void-Eye Decree', apCost: 1, cooldown: 3, atDelay: 14, isTrophy: true,
    targetType: TargetType.ENEMY, range: 6, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 4,
    primaryStat: 'fai', element: 'RADIANT', applyStatus: StatusType.PANICKED, statusDuration: 1,
    desc: 'Boss Tome (3T CD): 5 Radiant DMG (4 Poise) + inflicts Panicked'
  },

  // --- Magitech-AI Skills ---
  phase_lunge: {
    id: 'phase_lunge', name: 'Phase Lunge', apCost: 2, cooldown: 2, atDelay: 22,
    targetType: TargetType.LINE_DASH, range: 5, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, damageMult: 1.0, primaryStat: 'str', ignoresOverwatch: true,
    desc: '5-tile dash + hit, ignores Overwatch'
  },
  rending_slash: {
    id: 'rending_slash', name: 'Rending Slash', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 1, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5,
    primaryStat: 'str', isHeavyPhysical: true, armorShred: 1,
    applyStatus: StatusType.BLEEDING, statusDuration: 2, statusMagnitude: 1,
    desc: '5 Base + shreds 1 Armor (Wave 2+) + Bleeding (1 dmg/turn, 2 turns)'
  },
  suppressive_beam: {
    id: 'suppressive_beam', name: 'Suppressive Beam', apCost: 2, cooldown: 2, atDelay: 20,
    targetType: TargetType.ENEMY, range: 7, aoeRadius: 0, requiresLos: true,
    primaryStat: 'int',
    effectType: EffectType.SUPPRESS,
    applyStatus: StatusType.SUPPRESSED, statusDuration: 1,
    desc: 'Locks target (-25% Aim, reaction shot on move, 1T)'
  },
  arcane_mark: {
    id: 'arcane_mark', name: 'Arcane Mark', apCost: 1, cooldown: 2, atDelay: 10,
    targetType: TargetType.ENEMY, range: 7, aoeRadius: 0, requiresLos: true,
    primaryStat: 'int',
    effectType: EffectType.DEBUFF_ONLY,
    applyStatus: StatusType.MARKED, statusDuration: 2,
    desc: 'Marked (+15% enemy Hit, -10% Cover Defense for 2 turns)'
  },
  telegraphed_rift: {
    id: 'telegraphed_rift', name: 'Telegraphed Rift', apCost: 1, cooldown: 3, atDelay: 18,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    primaryStat: 'int', element: 'ARCANE',
    effectType: EffectType.TELEGRAPH_RIFT, flatAmount: 5, riftDelayAT: 40,
    desc: 'Marks 3x3 zone; detonates at AT +40 (5-7 dmg by wave, destroys cover)'
  },
  siphon_ward: {
    id: 'siphon_ward', name: 'Siphon Ward', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ALLY, range: 5, allowSelf: true, requiresLos: false,
    primaryStat: 'fai',
    effectType: EffectType.SHIELD, flatAmount: 3,
    desc: 'Grants +3 Shield HP (+4/+5 in Wave 2-3) to self/ally within 5 tiles'
  }
});
