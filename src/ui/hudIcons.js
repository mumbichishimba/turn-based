const ICONS = {
  // Turn & Economy
  move: '<path d="M5 17h10l3-4-2.5-1.5L13 13V6H8v7.5L5 17Z" fill="currentColor" opacity="0.22"/><path d="M8 6h5v7l2.5-1.5L18 13l-3 4H5l3-3.5V6ZM3 19h18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M3 10h3M2 13h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  action: '<circle cx="12" cy="12" r="7" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
  wait: '<path d="M6 3h12M6 21h12M7.5 3v4.5L12 12l4.5-4.5V3M7.5 21v-4.5L12 12l4.5 4.5V21" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M9.5 19h5L12 16l-2.5 3Z" fill="currentColor"/>',
  overwatch: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="12" cy="12" r="2.8" stroke="currentColor" stroke-width="1.7" fill="currentColor" fill-opacity="0.22"/><path d="M12 7v1.5M12 15.5V17M7 12h1.5M15.5 12H17" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  face: '<circle cx="9.5" cy="12" r="5" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7"/><path d="m14.5 12 6.5 0m0 0-3-3m3 3-3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="11" cy="10.8" r="1.2" fill="currentColor"/>',
  hunker: '<path d="M12 3 5 6.2v5.4c0 4.6 3 8.4 7 9.6 4-1.2 7-5 7-9.6V6.2L12 3Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.5 11.5 12 14l3.5-2.5M8.5 8.5 12 11l3.5-2.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  // Stats & Vitals
  health: '<path d="M12 20.5S4.5 15.4 4.5 9.5A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.9-7.5 11-7.5 11Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/><path d="M7.5 12h2.2l1.2-2.2 1.8 4 1.3-1.8h2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  armor: '<path d="M6 4h12v7.5c0 4.2-2.6 7.4-6 8.8-3.4-1.4-6-4.6-6-8.8V4Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8h6M9 12h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  shield: '<path d="M12 2.5 18.5 7v10L12 21.5 5.5 17V7L12 2.5Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/><path d="M12 2.5v19M5.5 7l6.5 4.2L18.5 7" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" fill="none"/>',
  aim: '<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.7" fill="none"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  speed: '<path d="M13 3 6 13h5l-1 8 7-10h-5l1-8Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  elevation: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',

  // Weapons & Elements
  ranged: '<path d="M3 12h11l2-2h4v3h-3l-1.5 2H11l-1.5 4H7l1-4H3v-3Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="M11 7h4M19 8l2-2M20 12h2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  melee: '<path d="M19.5 4.5 9.5 14.5M14.5 17l-7.5-7.5M5 19l3.5-3.5M19.5 4.5 17 9.5l-2.5 2.5-5 2.5 2.5-5L14.5 7l5-2.5Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>',
  FIRE: '<path d="M12.5 3c.5 3.5-2.2 5-2 8.2.1 1.3 1 2.2 2.1 2.3 1.3.1 2.4-1.1 2.2-2.7 1.8 1.3 2.7 3.2 2.7 5.1A5.5 5.5 0 0 1 6.5 16c0-3.2 2.4-5.7 4.2-8.2.9-1.3 1.5-2.9 1.8-4.8Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  POISON: '<path d="M12 3.5c2.8 4 5.5 6.8 5.5 10.2a5.5 5.5 0 0 1-11 0C6.5 10.3 9.2 7.5 12 3.5Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.75"/><circle cx="10.2" cy="14" r="1.2" fill="currentColor"/><circle cx="13.8" cy="12.5" r="0.9" fill="currentColor"/>',
  ICE: '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/><path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5M5.2 10.2 8 10l-1-2.6M18.8 13.8 16 14l1 2.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  LIGHTNING: '<path d="M13.5 2.5 6 13h5.5l-1 8.5L18 11h-5.5l1-8.5Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/>',
  CHAIN: '<path d="M11 2.5 5 11h5l-2 10.5L17.5 11H12l3-8.5H11Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M16.5 6.5 20 9l-2 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  RADIANT: '<path d="M12 2.5 14.3 9l6.7-1.2-4.8 4.2 4.8 4.2-6.7-1.2L12 21.5 9.7 15 3 16.2 7.8 12 3 7.8 9.7 9 12 2.5Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/>',
  AIR: '<path d="M4 9h10.5a2.5 2.5 0 1 0-2.4-3M3 13h14.5a2.5 2.5 0 1 1-2.4 3M5 17h7.5a2 2 0 1 1-1.9 2.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',

  // Tactical Skill Effects
  HEAL_BUFF: '<circle cx="12" cy="12" r="8.5" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.5v9M7.5 12h9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  WARD_AOE: '<path d="M12 3 5 6.2v5.4c0 4.6 3 8.4 7 9.6 4-1.2 7-5 7-9.6V6.2L12 3Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.75"/><circle cx="12" cy="11.5" r="2.8" stroke="currentColor" stroke-width="1.6" fill="none"/>',
  STANCE: '<path d="M12 3 5.5 6v5.2c0 4.4 2.8 8 6.5 9.3 3.7-1.3 6.5-4.9 6.5-9.3V6L12 3Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7"/><path d="M9 14.5 15 8.5M15 14.5 9 8.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  KNOCKBACK: '<path d="M4 12h9m0 0-3.5-3.5M13 12l-3.5 3.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M17.5 5v14M20.5 7.5v9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  SPAWN_COVER: '<path d="M4 17h16v2.5H4V17Zm2-7h12v7H6v-7Zm3-4h6v4H9V6Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/>',
  CLEANSE_BUFF: '<circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="1.65" stroke-dasharray="3 2" fill="none"/><path d="M12 6.5 13.5 10.5 17.5 12l-4 1.5L12 17.5l-1.5-4-4-1.5 4-1.5L12 6.5Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
  HASTE_BUFF: '<path d="M4 7h7l-2.5 4H14l-5 8 1.5-5.5H6L9.5 7H4Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 7h4M15 12h5M16 17h3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  FOCUS_BUFF: '<circle cx="12" cy="12" r="6.5" stroke="currentColor" stroke-width="1.65" fill="none"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  DAMAGE: '<path d="M18.5 4.5 10 13m-4 6 3.5-3.5M18.5 4.5 15 10.5 9.5 14l3.5-5.5 5.5-4Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/>',
  TELEGRAPH_RIFT: '<circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="1.75" stroke-dasharray="4 2.5" fill="currentColor" fill-opacity="0.14"/><path d="M12 8v5M12 16v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  ARCANE: '<polygon points="12,3 19.5,12 12,21 4.5,12" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="2.8" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.4"/>',
  PULL: '<path d="M19.5 12h-9m0 0 3.5-3.5M10.5 12l3.5 3.5M4.5 6v12" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  SWAP_STEP: '<path d="M5 9h13m0 0-3-3m3 3-3 3M19 15H6m0 0 3-3m-3 3 3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  COMPRESS_HAZARD: '<circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2" fill="currentColor" fill-opacity="0.16"/><path d="m7.5 7.5 3 3M16.5 7.5l-3 3M7.5 16.5l3-3M16.5 16.5l-3-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  DECOY: '<polygon points="12,3.5 18.5,8.5 16.5,19 7.5,19 5.5,8.5" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 7v9M8.5 11.5h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  trophy: '<path d="M5 4.5h11a2 2 0 0 1 2 2V19H7a2 2 0 0 1-2-2V4.5Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 9.5h5M9 13h4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  satchel: '<path d="M9 4h6v3.5l3.8 8.2A2.2 2.2 0 0 1 16.8 19H7.2a2.2 2.2 0 0 1-2-3.3L9 7.5V4Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 4h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  forge: '<path d="M4 11h14l2-3H6L4 11Zm2 0 1.5 6.5h9L18 11M8.5 6.5 13 3.5l2 2.5-3.5 3" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/>',

  // UI Chrome & Controls
  menu: '<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  lab: '<path d="M9 3h6M10 3v5.2L5.5 17.5A2 2 0 0 0 7.3 20h9.4a2 2 0 0 0 1.8-2.5L14 8.2V3" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M7.6 15h8.8l1.2 2.8a1 1 0 0 1-.9 1.4H7.3a1 1 0 0 1-.9-1.4L7.6 15Z" fill="currentColor" fill-opacity="0.28"/>',
  layers: '<path d="m12 4 8 4.5-8 4.5-8-4.5L12 4Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m4 12.5 8 4.5 8-4.5M4 16.5 12 21l8-4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  fow: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" stroke-width="1.7" fill="none"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>',
  sfx_on: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="M15.5 8.5a4.5 4.5 0 0 1 0 7M18 6a8 8 0 0 1 0 12" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" fill="none"/>',
  sfx_off: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><path d="m16 9 4.5 6M20.5 9 16 15" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>',
  chevron_down: '<path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  chevron_up: '<path d="m6 15 6-6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  compass: '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="m15 9-2 6-4-4 6-2Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  skull: '<path d="M12 4a6.5 6.5 0 0 0-6.5 6.5c0 2.4 1.2 4 2.5 5v2.5h8v-2.5c1.3-1 2.5-2.6 2.5-5A6.5 6.5 0 0 0 12 4Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/><circle cx="9.6" cy="10.8" r="1.1" fill="currentColor"/><circle cx="14.4" cy="10.8" r="1.1" fill="currentColor"/><path d="M10.5 18v-2M13.5 18v-2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M5.5 15.5H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8.5a2 2 0 0 1 2 2v.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" fill="none"/>'
};

export function getHudIcon(name, className = '') {
  const body = ICONS[name] || ICONS.action;
  const cls = ['hud-icon', className].filter(Boolean).join(' ');
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

const SKILL_ICON_OVERRIDES = {
  // Paladin (knight)
  aether_javelin: { icon: 'RADIANT', tone: 'tone-radiant' },
  radiant_halberd: { icon: 'melee', tone: 'tone-crimson' },
  warhammer_slam: { icon: 'KNOCKBACK', tone: 'tone-amber' },
  divine_lance: { icon: 'RADIANT', tone: 'tone-radiant' },
  staff_smite: { icon: 'melee', tone: 'tone-radiant' },
  shield_bash: { icon: 'KNOCKBACK', tone: 'tone-amber' },
  aegis_stance: { icon: 'STANCE', tone: 'tone-cyan' },
  radiant_sanctum: { icon: 'RADIANT', tone: 'tone-radiant' },
  bastion_ward: { icon: 'WARD_AOE', tone: 'tone-cyan' },
  radiant_wave: { icon: 'RADIANT', tone: 'tone-radiant' },
  reaper_cleave: { icon: 'melee', tone: 'tone-crimson' },
  phalanx_anchor: { icon: 'WARD_AOE', tone: 'tone-amber' },
  retribution_beam: { icon: 'RADIANT', tone: 'tone-radiant' },

  // Pyromancer
  rapture_glow: { icon: 'FIRE', tone: 'tone-fire' },
  cinder_brand: { icon: 'FIRE', tone: 'tone-crimson' },
  tracer_glow: { icon: 'FIRE', tone: 'tone-amber' },
  thermal_sear: { icon: 'melee', tone: 'tone-fire' },
  smolder_shell: { icon: 'FIRE', tone: 'tone-fire' },
  cannon_stock: { icon: 'melee', tone: 'tone-amber' },
  blaze_of_rapture: { icon: 'FIRE', tone: 'tone-fire' },
  choir_conflagration: { icon: 'FIRE', tone: 'tone-fire' },
  prism_flare: { icon: 'aim', tone: 'tone-fire' },
  crown_conflagration: { icon: 'FIRE', tone: 'tone-amber' },
  breach_flare: { icon: 'FIRE', tone: 'tone-crimson' },
  plasma_conflagration: { icon: 'FIRE', tone: 'tone-fire' },

  // Pathfinder (ranger)
  long_rifle_shot: { icon: 'ranged', tone: 'tone-cyan' },
  combat_knife: { icon: 'melee', tone: 'tone-amber' },
  throwing_needle: { icon: 'POISON', tone: 'tone-venom' },
  twin_fangs: { icon: 'melee', tone: 'tone-crimson' },
  harpoon_bolt: { icon: 'PULL', tone: 'tone-cyan' },
  rig_hook: { icon: 'melee', tone: 'tone-amber' },
  pinning_shot: { icon: 'aim', tone: 'tone-amber' },
  radiant_execution: { icon: 'RADIANT', tone: 'tone-radiant' },
  venomous_cloud: { icon: 'POISON', tone: 'tone-venom' },
  guiding_beacon: { icon: 'FOCUS_BUFF', tone: 'tone-emerald' },
  broadhead_volley: { icon: 'ranged', tone: 'tone-amber' },
  tendon_rend: { icon: 'melee', tone: 'tone-crimson' },
  adrenaline_stim: { icon: 'HASTE_BUFF', tone: 'tone-emerald' },
  hazard_drag: { icon: 'PULL', tone: 'tone-cyan' },
  frost_mine: { icon: 'ICE', tone: 'tone-ice' },

  // Tempest Caller (stormcaller)
  volt_lance: { icon: 'LIGHTNING', tone: 'tone-cyan' },
  arc_staff_strike: { icon: 'melee', tone: 'tone-cyan' },
  tidal_bolt: { icon: 'ICE', tone: 'tone-ice' },
  frost_staff: { icon: 'melee', tone: 'tone-ice' },
  zephyr_dart: { icon: 'AIR', tone: 'tone-emerald' },
  fan_sweep: { icon: 'AIR', tone: 'tone-cyan' },
  arc_bolt: { icon: 'CHAIN', tone: 'tone-cyan' },
  gale_surge: { icon: 'AIR', tone: 'tone-emerald' },
  glacial_rime: { icon: 'ICE', tone: 'tone-ice' },
  chrono_surge: { icon: 'HASTE_BUFF', tone: 'tone-emerald' },
  deluge_surge: { icon: 'LIGHTNING', tone: 'tone-cyan' },
  thunderdrop: { icon: 'LIGHTNING', tone: 'tone-cyan' },
  sonic_chime: { icon: 'AIR', tone: 'tone-amber' },

  // Lithomancer
  ferro_carbine: { icon: 'ranged', tone: 'tone-cyan' },
  iron_gauntlet: { icon: 'melee', tone: 'tone-amber' },
  shale_hurl: { icon: 'DAMAGE', tone: 'tone-amber' },
  magnetic_slam: { icon: 'KNOCKBACK', tone: 'tone-amber' },
  tectonic_maul: { icon: 'KNOCKBACK', tone: 'tone-crimson' },
  ferric_bulwark: { icon: 'SPAWN_COVER', tone: 'tone-cyan' },
  iron_mend: { icon: 'HEAL_BUFF', tone: 'tone-emerald' },
  magma_fissure: { icon: 'FIRE', tone: 'tone-fire' },
  purifying_pulse: { icon: 'CLEANSE_BUFF', tone: 'tone-emerald' },
  mud_snare: { icon: 'ICE', tone: 'tone-amber' },
  magnetic_pull: { icon: 'PULL', tone: 'tone-cyan' },
  shrapnel_caltrops: { icon: 'LIGHTNING', tone: 'tone-amber' },
  seismic_slam: { icon: 'KNOCKBACK', tone: 'tone-crimson' },

  // Illusionist
  prism_shard: { icon: 'ARCANE', tone: 'tone-radiant' },
  mirror_feint: { icon: 'SWAP_STEP', tone: 'tone-cyan' },
  astral_dart: { icon: 'ARCANE', tone: 'tone-cyan' },
  gravity_pulse: { icon: 'COMPRESS_HAZARD', tone: 'tone-amber' },
  phase_bolt: { icon: 'ARCANE', tone: 'tone-cyan' },
  cestus_jab: { icon: 'melee', tone: 'tone-amber' },
  mirror_step: { icon: 'SWAP_STEP', tone: 'tone-cyan' },
  holo_decoy: { icon: 'DECOY', tone: 'tone-cyan' },
  gravity_well: { icon: 'PULL', tone: 'tone-amber' },
  astral_compression: { icon: 'COMPRESS_HAZARD', tone: 'tone-amber' },
  phase_strike: { icon: 'melee', tone: 'tone-crimson' },
  gravity_lock: { icon: 'COMPRESS_HAZARD', tone: 'tone-crimson' },

  // Trophy Tomes
  trophy_archon_singularity: { icon: 'COMPRESS_HAZARD', tone: 'tone-radiant' },
  trophy_gorgon_magma: { icon: 'FIRE', tone: 'tone-fire' },
  trophy_fulgurite_storm: { icon: 'CHAIN', tone: 'tone-cyan' },
  trophy_void_decree: { icon: 'RADIANT', tone: 'tone-amber' },

  // Magitech-AI
  phase_lunge: { icon: 'KNOCKBACK', tone: 'tone-crimson' },
  rending_slash: { icon: 'melee', tone: 'tone-crimson' },
  suppressive_beam: { icon: 'overwatch', tone: 'tone-crimson' },
  arcane_mark: { icon: 'aim', tone: 'tone-amber' },
  telegraphed_rift: { icon: 'TELEGRAPH_RIFT', tone: 'tone-amber' },
  siphon_ward: { icon: 'WARD_AOE', tone: 'tone-crimson' }
};

export function getSkillIcon(skillOrAttack, className = '') {
  if (!skillOrAttack) {
    return { svg: getHudIcon('action', className), tone: 'tone-cyan' };
  }
  const preset = SKILL_ICON_OVERRIDES[skillOrAttack.id];
  if (preset) {
    return { svg: getHudIcon(preset.icon, `${preset.tone} ${className}`.trim()), tone: preset.tone };
  }

  let iconName = 'DAMAGE';
  let tone = 'tone-cyan';

  if (skillOrAttack.element && ICONS[skillOrAttack.element]) {
    iconName = skillOrAttack.element;
    const elemTones = {
      FIRE: 'tone-fire',
      POISON: 'tone-venom',
      ICE: 'tone-ice',
      LIGHTNING: 'tone-cyan',
      RADIANT: 'tone-radiant',
      AIR: 'tone-emerald',
      ARCANE: 'tone-amber'
    };
    tone = elemTones[skillOrAttack.element] || 'tone-cyan';
  } else if (skillOrAttack.effectType && ICONS[skillOrAttack.effectType]) {
    iconName = skillOrAttack.effectType;
    tone = skillOrAttack.isSupport ? 'tone-emerald' : 'tone-amber';
  } else if (skillOrAttack.isMelee) {
    iconName = 'melee';
    tone = 'tone-crimson';
  } else if (skillOrAttack.range >= 3) {
    iconName = 'ranged';
    tone = 'tone-cyan';
  }

  return {
    svg: getHudIcon(iconName, `${tone} ${className}`.trim()),
    tone
  };
}

export function getUnitPortraitSvg(archetype, faction = '') {
  const isDummy = String(archetype || '').startsWith('dummy_');
  const isRift = archetype === 'rift';
  const isEnemy = !isDummy && !isRift && String(faction).toLowerCase().includes('magitech');

  const accent = isRift ? '#f59e0b' : isDummy ? '#eab308' : isEnemy ? '#f87171' : '#38bdf8';
  const fill = isRift ? 'rgba(245, 158, 11, 0.22)' : isDummy ? 'rgba(234, 179, 8, 0.16)' : isEnemy ? 'rgba(239, 68, 68, 0.2)' : 'rgba(56, 189, 248, 0.2)';

  const shapes = {
    knight: '<path d="M18 5 9 9.5v8.5c0 6 4 10.5 9 12.5 5-2 9-6.5 9-12.5V9.5L18 5Z" fill="' + fill + '" stroke="' + accent + '" stroke-width="1.8"/><path d="M12 15h12M18 11v12" stroke="' + accent + '" stroke-width="1.8" stroke-linecap="round"/>',
    pyromancer: '<path d="M18 4.5c1.5 4.8-3 7-2.5 11.2.2 2 1.5 3.3 3 3.3 1.8 0 3.2-1.6 3-4 2.5 2 3.8 4.8 3.8 7.5a7.3 7.3 0 0 1-14.6 0c0-4.4 3.1-7.8 5.4-11.2 1-1.5 1.6-3.7 1.9-6.8Z" fill="rgba(249,115,22,0.22)" stroke="#fb923c" stroke-width="1.8" stroke-linejoin="round"/>',
    ranger: '<circle cx="18" cy="18" r="10.5" fill="' + fill + '" stroke="' + accent + '" stroke-width="1.75"/><path d="M18 4.5v5.5M18 26v5.5M4.5 18H10M26 18h5.5" stroke="' + accent + '" stroke-width="1.75" stroke-linecap="round"/><path d="m14 18 4-4 4 4-4 4-4-4Z" fill="' + accent + '"/>',
    stormcaller: '<polygon points="18,4 28,11 28,25 18,32 8,25 8,11" fill="' + fill + '" stroke="' + accent + '" stroke-width="1.75"/><path d="m20 8.5-6.5 9.5H18l-2 9.5 6.5-9.5H18l2-9.5Z" fill="' + accent + '"/>',
    lithomancer: '<polygon points="18,4.5 29,13.5 25,29 11,29 7,13.5" fill="' + fill + '" stroke="' + accent + '" stroke-width="1.75"/><path d="M12 17h12M14 23h8M15 11.5h6" stroke="' + accent + '" stroke-width="1.8" stroke-linecap="round"/>',
    illusionist: '<polygon points="18,4 30,18 18,32 6,18" fill="rgba(129,140,248,0.22)" stroke="#a5b4fc" stroke-width="1.8"/><polygon points="18,10 24,18 18,26 12,18" fill="none" stroke="#c7d2fe" stroke-width="1.4"/><circle cx="18" cy="18" r="2.2" fill="#e0e7ff"/>',
    striker_shell: '<polygon points="18,4 29,10 26,28 18,32 10,28 7,10" fill="' + fill + '" stroke="' + accent + '" stroke-width="1.75"/><path d="M11 13l7 4 7-4M13 21h10" stroke="' + accent + '" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
    aether_fusilier: '<path d="M10 8h16l4 10-4 10H10L6 18l4-10Z" fill="' + fill + '" stroke="' + accent + '" stroke-width="1.75"/><circle cx="18" cy="18" r="4" stroke="' + accent + '" stroke-width="1.7" fill="none"/><circle cx="18" cy="18" r="1.5" fill="' + accent + '"/>',
    archon_vessel: '<path d="M18 4 29 18 18 32 7 18 18 4Z" fill="' + fill + '" stroke="' + accent + '" stroke-width="1.75"/><circle cx="18" cy="18" r="4.5" stroke="' + accent + '" stroke-width="1.7" fill="none"/><path d="M18 8.5v4M18 23.5v4" stroke="' + accent + '" stroke-width="1.6" stroke-linecap="round"/>',
    rift: '<circle cx="18" cy="18" r="11" fill="' + fill + '" stroke="' + accent + '" stroke-width="1.8" stroke-dasharray="4 3"/><path d="M18 11v7.5M18 22.5v1" stroke="' + accent + '" stroke-width="2.4" stroke-linecap="round"/>'
  };

  const dummyBody = `<circle cx="18" cy="18" r="11" fill="${fill}" stroke="${accent}" stroke-width="1.75"/><circle cx="18" cy="18" r="5.5" stroke="${accent}" stroke-width="1.5" fill="none"/><circle cx="18" cy="18" r="2" fill="${accent}"/><path d="M18 4v4M18 28v4M4 18h4M28 18h4" stroke="${accent}" stroke-width="1.5" stroke-linecap="round"/>`;
  const body = isDummy ? dummyBody : (shapes[archetype] || shapes.knight);

  return `<svg class="portrait-svg" viewBox="0 0 36 36" aria-hidden="true">${body}</svg>`;
}

export function getLogIcon(tone = 'system') {
  const map = {
    player: { name: 'action', cls: 'tone-cyan' },
    enemy: { name: 'ranged', cls: 'tone-crimson' },
    crit: { name: 'RADIANT', cls: 'tone-amber' },
    miss: { name: 'move', cls: 'tone-slate' },
    kill: { name: 'skull', cls: 'tone-crimson' },
    rift: { name: 'TELEGRAPH_RIFT', cls: 'tone-amber' },
    system: { name: 'compass', cls: 'tone-slate' }
  };
  const entry = map[tone] || map.system;
  return getHudIcon(entry.name, `log-svg ${entry.cls}`);
}
