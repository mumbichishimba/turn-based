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
  TELEGRAPH_RIFT: 'TELEGRAPH_RIFT'
});

export const SKILLS = Object.freeze({
  // --- Radiant Skills ---
  shield_bash: {
    id: 'shield_bash', name: 'Shield Bash', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 1, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.KNOCKBACK, baseDamageOverride: 5, armorShred: 1, flatAmount: 2,
    desc: '5 DMG + shreds 1 Armor + 1-tile knockback (+2 dmg on wall slam)'
  },
  aegis_stance: {
    id: 'aegis_stance', name: 'Aegis Stance', apCost: 1, cooldown: 2, atDelay: 10,
    targetType: TargetType.SELF, range: 0, aoeRadius: 0, requiresLos: false,
    effectType: EffectType.STANCE, applyStatus: StatusType.AEGIS_STANCE, statusDuration: 1,
    desc: '-50% dmg taken + melee auto-counter'
  },
  pinning_shot: {
    id: 'pinning_shot', name: 'Pinning Shot', apCost: 1, cooldown: 2, atDelay: 10,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'long', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, damageMult: 0.75,
    applyStatus: StatusType.PINNED, statusDuration: 1,
    desc: '75% dmg + Pinned (-2 Move, no Overwatch)'
  },
  radiant_execution: {
    id: 'radiant_execution', name: 'Radiant Execution', apCost: 2, cooldown: 3, atDelay: 22,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'long', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, damageMult: 1.25, armorShred: 1, ignoresHalfCover: true,
    bonusCritDamagePct: 0.5, bonusVsStatus: StatusType.SHOCKED,
    desc: '125% dmg, shreds 1 Armor, ignores Half Cover, 2.0x crit vs Flanked/Shocked'
  },
  arc_bolt: {
    id: 'arc_bolt', name: 'Arc Bolt', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 6, rangeProfile: 'medium', aoeRadius: 0, requiresLos: true,
    effectType: EffectType.CHAIN, damageMult: 1.0, chainTargets: 1, chainRadius: 2,
    applyStatus: StatusType.SHOCKED, statusDuration: 1,
    desc: 'Chains to 1 enemy within 2 tiles + Shocked'
  },
  gale_surge: {
    id: 'gale_surge', name: 'Gale Surge', apCost: 1, cooldown: 3, atDelay: 15,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.KNOCKBACK, damageMult: 0.5,
    desc: '3x3 AoE, 50% dmg + pushes 1 tile from center'
  },
  ferric_bulwark: {
    id: 'ferric_bulwark', name: 'Ferric Bulwark', apCost: 1, cooldown: 3, atDelay: 12,
    targetType: TargetType.EMPTY_TILE, range: 4, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.SPAWN_COVER, statusDuration: 3,
    desc: 'Spawns 1-tile metallic Half Cover (3 turns) within 4 tiles'
  },
  iron_mend: {
    id: 'iron_mend', name: 'Iron Mend', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ALLY, range: 5, allowSelf: true, requiresLos: false,
    effectType: EffectType.HEAL_BUFF, flatAmount: 4,
    applyStatus: StatusType.IRON_ARMOR, statusDuration: 1, statusMagnitude: 2,
    desc: 'Heals ally (4 HP) + +2 Armor (1 turn)'
  },

  // --- Magitech-AI Skills ---
  phase_lunge: {
    id: 'phase_lunge', name: 'Phase Lunge', apCost: 2, cooldown: 2, atDelay: 22,
    targetType: TargetType.LINE_DASH, range: 5, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, damageMult: 1.0, ignoresOverwatch: true,
    desc: '5-tile dash + hit, ignores Overwatch'
  },
  rending_slash: {
    id: 'rending_slash', name: 'Rending Slash', apCost: 1, cooldown: 2, atDelay: 12,
    targetType: TargetType.ENEMY, range: 1, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DAMAGE, damageMult: 1.0, armorShred: 2,
    applyStatus: StatusType.BLEEDING, statusDuration: 2, statusMagnitude: 1,
    desc: 'Shreds 2 Armor + Bleeding (1 dmg/turn, 2 turns)'
  },
  suppressive_beam: {
    id: 'suppressive_beam', name: 'Suppressive Beam', apCost: 2, cooldown: 2, atDelay: 20,
    targetType: TargetType.ENEMY, range: 7, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.SUPPRESS,
    applyStatus: StatusType.SUPPRESSED, statusDuration: 1,
    desc: 'Locks target (-25% Aim, reaction shot on move)'
  },
  arcane_mark: {
    id: 'arcane_mark', name: 'Arcane Mark', apCost: 1, cooldown: 2, atDelay: 10,
    targetType: TargetType.ENEMY, range: 7, aoeRadius: 0, requiresLos: true,
    effectType: EffectType.DEBUFF_ONLY,
    applyStatus: StatusType.MARKED, statusDuration: 2,
    desc: 'Marked (+15% enemy Hit for 2 turns)'
  },
  telegraphed_rift: {
    id: 'telegraphed_rift', name: 'Telegraphed Rift', apCost: 1, cooldown: 3, atDelay: 18,
    targetType: TargetType.GROUND_AOE, range: 6, aoeRadius: 1, requiresLos: true,
    effectType: EffectType.TELEGRAPH_RIFT, flatAmount: 6, riftDelayAT: 40,
    desc: 'Marks 3x3 zone; detonates at AT +40 (6 dmg, destroys cover)'
  },
  siphon_ward: {
    id: 'siphon_ward', name: 'Siphon Ward', apCost: 1, cooldown: 3, atDelay: 12,
    targetType: TargetType.ALLY, range: 5, allowSelf: true, requiresLos: false,
    effectType: EffectType.SHIELD, flatAmount: 3,
    desc: 'Grants +3 Shield HP to self/ally within 5 tiles'
  }
});
