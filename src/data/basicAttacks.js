import { TargetType, EffectType } from './skills.js';
import { StatusType } from './statuses.js';

export const BASIC_ATTACKS = Object.freeze({
  // --- Paladin (knight) ---
  aether_javelin: {
    id: 'aether_javelin', name: 'Aether Javelin', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'str', secondaryStat: 'fai', element: 'RADIANT',
    desc: '0-CD medium-range thrown energy spear (4 Base · STR+FAI, Radiant)'
  },
  radiant_halberd: {
    id: 'radiant_halberd', name: 'Radiant Halberd', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 6, baseDamageOverride: 6, poiseDamage: 2,
    primaryStat: 'str', isHeavyPhysical: true,
    desc: 'Heavy frontline melee strike; ignores cover (6 Base · STR Heavy)'
  },
  warhammer_slam: {
    id: 'warhammer_slam', name: 'Warhammer Slam', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 3,
    primaryStat: 'str', isHeavyPhysical: true,
    desc: 'High-poise warhammer blow; excels at cracking Posture bars (5 Base · 3 Poise)'
  },
  divine_lance: {
    id: 'divine_lance', name: 'Divine Lance', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 10, rangeProfile: 'long', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 1,
    primaryStat: 'fai', element: 'RADIANT',
    desc: 'Sanctified long-range light beam (+50% vs Shields · FAI Radiant)'
  },
  staff_smite: {
    id: 'staff_smite', name: 'Staff Smite', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'str', secondaryStat: 'fai', element: 'RADIANT',
    desc: 'Consecrated close-quarters sweep; ignores cover (4 Base · STR+FAI Radiant)'
  },

  // --- Pyromancer (pyromancer) ---
  rapture_glow: {
    id: 'rapture_glow', name: 'Rapture Glow', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 6, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 1,
    primaryStat: 'int', secondaryStat: 'fai', element: 'FIRE',
    desc: 'Seared ember bolt scaling with INT+FAI (5 Base · Fire)'
  },
  cinder_brand: {
    id: 'cinder_brand', name: 'Cinder Brand', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'int', secondaryStat: 'fai', element: 'FIRE',
    desc: 'Close-range branding sigil strike (4 Base · INT+FAI Fire)'
  },
  tracer_glow: {
    id: 'tracer_glow', name: 'Tracer Glow', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 10, rangeProfile: 'long', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 1,
    primaryStat: 'int', element: 'FIRE', armorShred: 1,
    desc: 'Precision thermal beam; melts 1 Armor on hit (5 Base · INT Fire)'
  },
  thermal_sear: {
    id: 'thermal_sear', name: 'Thermal Sear', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'int', element: 'FIRE',
    desc: 'Focused lens burn at point-blank (4 Base · INT Fire)'
  },
  smolder_shell: {
    id: 'smolder_shell', name: 'Smolder Shell', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 6, baseDamageOverride: 6, poiseDamage: 2,
    primaryStat: 'int', secondaryStat: 'str', element: 'FIRE',
    desc: 'Heavy aether-mortar round with high Posture shock (6 Base · INT+STR Fire)'
  },
  cannon_stock: {
    id: 'cannon_stock', name: 'Cannon Stock', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 2,
    primaryStat: 'str', isHeavyPhysical: true,
    desc: 'Heavy metal butt-stroke smash (4 Base · STR Heavy)'
  },

  // --- Tempest Caller (stormcaller) ---
  volt_lance: {
    id: 'volt_lance', name: 'Volt Lance', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 6, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 1,
    primaryStat: 'int', element: 'LIGHTNING',
    desc: 'Mid-range arcane-lightning bolt (5 Base · INT, +50% vs Shields)'
  },
  arc_staff_strike: {
    id: 'arc_staff_strike', name: 'Arc Staff Strike', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 3, baseDamageOverride: 3, poiseDamage: 1,
    primaryStat: 'int', secondaryStat: 'str', element: 'LIGHTNING',
    desc: 'Light emergency melee bonk; ignores cover (3 Base · INT+STR)'
  },
  tidal_bolt: {
    id: 'tidal_bolt', name: 'Glacial Shard', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 7, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'int', secondaryStat: 'dex', element: 'ICE',
    desc: 'Cryo-hydraulic bolt launched from the amphora (4 Base · INT+DEX Ice)'
  },
  frost_staff: {
    id: 'frost_staff', name: 'Amphora Sweep', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'int', element: 'ICE',
    desc: 'Frost-coated close strike (4 Base · INT Ice)'
  },
  zephyr_dart: {
    id: 'zephyr_dart', name: 'Zephyr Dart', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 2,
    primaryStat: 'int', secondaryStat: 'fai', element: 'AIR',
    desc: 'Sonic wind blade that chips Posture cleanly (4 Base · INT+FAI Air)'
  },
  fan_sweep: {
    id: 'fan_sweep', name: 'War Fan Edge', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 2,
    primaryStat: 'dex', secondaryStat: 'int', element: 'AIR', isFinesse: true,
    desc: 'Steel-ribbed wind fan slash (4 Base · DEX+INT Air)'
  },

  // --- Lithomancer (lithomancer) ---
  ferro_carbine: {
    id: 'ferro_carbine', name: 'Ferro-Carbine', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'int', secondaryStat: 'str',
    desc: '0-CD mid-range magnetic slug rifle (4 Base · INT+STR)'
  },
  iron_gauntlet: {
    id: 'iron_gauntlet', name: 'Iron Gauntlet', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 2,
    primaryStat: 'str', isHeavyPhysical: true, armorShred: 1,
    desc: '0-CD heavy metallic punch; ignores cover (5 Base · STR Heavy, +1 Armor Shred)'
  },
  shale_hurl: {
    id: 'shale_hurl', name: 'Shale Spike', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 7, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 2,
    primaryStat: 'int', secondaryStat: 'str',
    desc: 'Accelerated basalt shard volley (5 Base · INT+STR)'
  },
  magnetic_slam: {
    id: 'magnetic_slam', name: 'Lodestone Crush', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 2,
    primaryStat: 'str', secondaryStat: 'int', isHeavyPhysical: true,
    desc: 'Magnetized melee blow (5 Base · STR+INT Heavy)'
  },
  tectonic_maul: {
    id: 'tectonic_maul', name: 'Tectonic Sledge', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 6, baseDamageOverride: 6, poiseDamage: 4,
    primaryStat: 'str', isHeavyPhysical: true, armorShred: 1,
    desc: 'Seismic two-handed hammer swing (6 Base · 4 Poise · +1 Armor Shred)'
  },

  // --- Illusionist (illusionist) ---
  prism_shard: {
    id: 'prism_shard', name: 'Prism Shard', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 7, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'int', secondaryStat: 'fai', element: 'RADIANT',
    desc: 'Refracted light bolt bypassing wards cleanly (4 Base · INT+FAI Radiant)'
  },
  mirror_feint: {
    id: 'mirror_feint', name: 'Mirror Feint', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'dex', secondaryStat: 'int', isFinesse: true,
    desc: 'Afterimage feint slash (4 Base · DEX+INT Finesse)'
  },
  astral_dart: {
    id: 'astral_dart', name: 'Astral Dart', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 8, rangeProfile: 'long', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 1,
    primaryStat: 'int', secondaryStat: 'fai', element: 'ARCANE',
    desc: 'Long-range orb projectile bending trajectory around obstructions (5 Base · INT+FAI)'
  },
  gravity_pulse: {
    id: 'gravity_pulse', name: 'Gravity Pulse', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 2,
    primaryStat: 'int',
    desc: 'Short-range crushing pulse (4 Base · INT · 2 Poise)'
  },
  phase_bolt: {
    id: 'phase_bolt', name: 'Phase Ray', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 6, rangeProfile: 'medium', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 2,
    primaryStat: 'int', secondaryStat: 'fai',
    desc: 'Compact kinetic phase discharge (4 Base · INT+FAI)'
  },
  cestus_jab: {
    id: 'cestus_jab', name: 'Astral Cestus', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 3,
    primaryStat: 'str', secondaryStat: 'int', ignoreArmor: true,
    desc: 'Armor-piercing gauntlet blow shattering Posture (5 Base · Ignore Armor · 3 Poise)'
  },

  // --- Pathfinder (ranger) ---
  long_rifle_shot: {
    id: 'long_rifle_shot', name: 'Long-Rifle Shot', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 12, rangeProfile: 'long', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 1,
    primaryStat: 'dex', isFinesse: true,
    desc: 'Long-range precision shot (5 Base · DEX Finesse, +15% Aim 9-15t, -35% 1-3t)'
  },
  combat_knife: {
    id: 'combat_knife', name: 'Combat Knife', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'dex', isFinesse: true,
    desc: 'Close-quarters slash; ignores cover (4 Base · DEX Finesse)'
  },
  throwing_needle: {
    id: 'throwing_needle', name: 'Venom Dart', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 6, rangeProfile: 'short', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 1,
    primaryStat: 'dex', isFinesse: true, applyStatus: StatusType.POISONED, statusDuration: 1,
    desc: 'Coated mid-close dart applying Poison (4 Base · DEX Finesse)'
  },
  twin_fangs: {
    id: 'twin_fangs', name: 'Twin Fangs', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 1,
    primaryStat: 'dex', isFinesse: true, applyStatus: StatusType.BLEEDING, statusDuration: 2, statusMagnitude: 1,
    desc: 'Dual dagger slash inflicting Bleeding (5 Base · DEX Finesse)'
  },
  harpoon_bolt: {
    id: 'harpoon_bolt', name: 'Grapple Harpoon', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 9, rangeProfile: 'long', isMelee: false, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 5, baseDamageOverride: 5, poiseDamage: 2,
    primaryStat: 'dex', secondaryStat: 'str',
    desc: 'Heavy winch-fired harpoon bolt (5 Base · DEX+STR · 2 Poise)'
  },
  rig_hook: {
    id: 'rig_hook', name: 'Grapple Hook', apCost: 1, cooldown: 0, atDelay: 20,
    targetType: TargetType.ENEMY, range: 1, isMelee: true, requiresLos: true,
    effectType: EffectType.DAMAGE, basePower: 4, baseDamageOverride: 4, poiseDamage: 2,
    primaryStat: 'str', secondaryStat: 'dex',
    desc: 'Close-quarters serrated anchor hook (4 Base · STR+DEX)'
  }
});
