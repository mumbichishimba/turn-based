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
  // --- Radiant Skills ---
  shield_bash: {
    id: 'shield_bash', name: 'Shield Bash', apCost: 1, cooldown: 1, atDelay: 12,
    targetType: TargetType.ENEMY, range: 1, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.KNOCKBACK, basePower: 5, baseDamageOverride: 5,
    primaryStat: 'str', isHeavyPhysical: true, armorShred: 1, flatAmount: 2,
    desc: '5 Base (STR Heavy) + shreds 1 Armor + 1-tile knockback (+2 wall slam, triggers zone)'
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
    primaryStat: 'fai', element: 'RADIANT',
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
  pinning_shot: {
    id: 'pinning_shot', name: 'Pinning Shot', apCost: 1, cooldown: 2, atDelay: 10,
    targetType: TargetType.ENEMY, range: 12, rangeProfile: 'long', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, atDelayTarget: 15,
    primaryStat: 'dex', isFinesse: true,
    applyStatus: StatusType.PINNED, statusDuration: 1,
    desc: '5 Base (DEX Finesse) + Pinned (1T) + +15 AT Delay on target'
  },
  radiant_execution: {
    id: 'radiant_execution', name: 'Radiant Execution', apCost: 2, cooldown: 3, atDelay: 22,
    targetType: TargetType.ENEMY, range: 12, rangeProfile: 'long', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 7, baseDamageOverride: 7, bonusVsLowHpOrExposed: 3,
    primaryStat: 'dex', secondaryStat: 'fai', isFinesse: true,
    element: 'RADIANT', armorShred: 1, ignoresHalfCover: true,
    grazeDamageOverride: 3, grazeStripShield: 1,
    bonusCritDamagePct: 0.25, bonusVsStatus: StatusType.SHOCKED,
    desc: '7 Base (DEX+FAI Radiant, +3 vs <50% HP/Exposed), Graze deals 3 DMG & strips 1 Shield'
  },
  venomous_cloud: {
    id: 'venomous_cloud', name: 'Venomous Cloud', apCost: 1, cooldown: 2, atDelay: 15,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    primaryStat: 'int', secondaryStat: 'dex', element: 'POISON',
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
  arc_bolt: {
    id: 'arc_bolt', name: 'Arc Bolt', apCost: 1, cooldown: 0, atDelay: 12,
    targetType: TargetType.ENEMY, range: 6, rangeProfile: 'medium', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.CHAIN, basePower: 4, baseDamageOverride: 4,
    primaryStat: 'int', element: 'LIGHTNING', chainTargets: 1, chainRadius: 2,
    applyStatus: StatusType.SHOCKED, statusDuration: 1,
    desc: '4 Base (INT Lightning), chains to 1 enemy within 2 tiles + Shocked (+50% vs Shields)'
  },
  gale_surge: {
    id: 'gale_surge', name: 'Gale Surge', apCost: 1, cooldown: 3, atDelay: 15,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.KNOCKBACK, basePower: 3, baseDamageOverride: 3,
    primaryStat: 'int', element: 'AIR',
    desc: '3x3 AoE (3 Base · INT Air) + pushes 1 tile, shatters cover, disperses Venom'
  },
  glacial_rime: {
    id: 'glacial_rime', name: 'Glacial Rime', apCost: 1, cooldown: 2, atDelay: 15,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    primaryStat: 'int', element: 'ICE',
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
    primaryStat: 'int', secondaryStat: 'str', element: 'FIRE',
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
