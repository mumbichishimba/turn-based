import { TargetType, EffectType } from './skills.js';

export const BASIC_ATTACKS = Object.freeze({
  // --- Knight ---
  aether_javelin: {
    id: 'aether_javelin', name: 'Aether Javelin', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4,
    primaryStat: 'str', secondaryStat: 'fai', element: 'RADIANT',
    desc: '0-CD medium-range thrown energy spear (4 Base · STR+FAI, Radiant)'
  },
  radiant_halberd: {
    id: 'radiant_halberd', name: 'Radiant Halberd', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 6, baseDamageOverride: 6,
    primaryStat: 'str', isHeavyPhysical: true,
    desc: 'Heavy frontline melee strike; ignores cover (6 Base · STR Heavy)'
  },

  // --- Ranger ---
  long_rifle_shot: {
    id: 'long_rifle_shot', name: 'Long-Rifle Shot', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 12, rangeProfile: 'long', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5,
    primaryStat: 'dex', isFinesse: true,
    desc: 'Long-range precision shot (5 Base · DEX Finesse, +15% Aim 9-15t, -35% 1-3t)'
  },
  combat_knife: {
    id: 'combat_knife', name: 'Combat Knife', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4,
    primaryStat: 'dex', isFinesse: true,
    desc: 'Close-quarters slash; ignores cover (4 Base · DEX Finesse)'
  },

  // --- Stormcaller ---
  volt_lance: {
    id: 'volt_lance', name: 'Volt Lance', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 6, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5,
    primaryStat: 'int', element: 'LIGHTNING',
    desc: 'Mid-range arcane-lightning bolt (5 Base · INT, +50% vs Shields)'
  },
  arc_staff_strike: {
    id: 'arc_staff_strike', name: 'Arc Staff Strike', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 3, baseDamageOverride: 3,
    primaryStat: 'int', secondaryStat: 'str', element: 'LIGHTNING',
    desc: 'Light emergency melee bonk; ignores cover (3 Base · INT+STR)'
  },

  // --- Lithomancer ---
  ferro_carbine: {
    id: 'ferro_carbine', name: 'Ferro-Carbine', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4,
    primaryStat: 'int', secondaryStat: 'str',
    desc: '0-CD mid-range magnetic slug rifle (4 Base · INT+STR)'
  },
  iron_gauntlet: {
    id: 'iron_gauntlet', name: 'Iron Gauntlet', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5,
    primaryStat: 'str', isHeavyPhysical: true, armorShred: 1,
    desc: '0-CD heavy metallic punch; ignores cover (5 Base · STR Heavy, +1 Armor Shred)'
  }
});
