import { TargetType, EffectType } from './skills.js';

export const BASIC_ATTACKS = Object.freeze({
  // --- Knight ---
  aether_javelin: {
    id: 'aether_javelin', name: 'Aether Javelin', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 3,
    desc: '0-CD medium-range thrown energy spear (3 DMG, 4-8 tiles)'
  },
  radiant_halberd: {
    id: 'radiant_halberd', name: 'Radiant Halberd', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 5,
    desc: 'Heavy frontline melee strike; ignores cover (5 DMG)'
  },

  // --- Ranger ---
  long_rifle_shot: {
    id: 'long_rifle_shot', name: 'Long-Rifle Shot', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 12, rangeProfile: 'long', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 4,
    desc: 'Long-range precision shot (4 DMG, +15% Aim at 9-15 tiles, -35% at 1-3)'
  },
  combat_knife: {
    id: 'combat_knife', name: 'Combat Knife', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 3,
    desc: 'Close-quarters slash; ignores cover (3 DMG)'
  },

  // --- Stormcaller ---
  volt_lance: {
    id: 'volt_lance', name: 'Volt Lance', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 6, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 4, element: 'LIGHTNING',
    desc: 'Mid-range arcane-lightning bolt (4 DMG, +50% vs Shields)'
  },
  arc_staff_strike: {
    id: 'arc_staff_strike', name: 'Arc Staff Strike', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 2,
    desc: 'Light emergency melee bonk; ignores cover (2 DMG)'
  },

  // --- Lithomancer ---
  ferro_carbine: {
    id: 'ferro_carbine', name: 'Ferro-Carbine', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 3,
    desc: '0-CD mid-range magnetic slug rifle (3 DMG, 4-8 tiles)'
  },
  iron_gauntlet: {
    id: 'iron_gauntlet', name: 'Iron Gauntlet', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, baseDamageOverride: 4, armorShred: 1,
    desc: '0-CD heavy metallic punch; ignores cover (4 DMG, +1 Armor Shred)'
  }
});
