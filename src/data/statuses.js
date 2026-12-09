export const StatusType = Object.freeze({
  NONE: 'NONE',
  PINNED: 'PINNED',             // -2 Move, cannot Overwatch
  SHOCKED: 'SHOCKED',           // -20% Aim, +2 damage taken from next hit
  BLEEDING: 'BLEEDING',         // 1 damage at start of affected unit's turn
  BURNING: 'BURNING',           // 2 fire damage at start of affected unit's turn
  POISONED: 'POISONED',         // -15% Aim, armor-ignoring poison
  CHILLED: 'CHILLED',           // -2 Move range
  MARKED: 'MARKED',             // +15% enemy Hit chance against this unit
  SUPPRESSED: 'SUPPRESSED',     // -25% Aim, reaction shot on move; breaks if source moves/damaged
  AEGIS_STANCE: 'AEGIS_STANCE', // -50% damage taken, auto-counters first melee hit
  IRON_ARMOR: 'IRON_ARMOR',     // +2 temporary Armor
  HUNKERED: 'HUNKERED',         // Doubles active cover mitigation + status resistance
  FOCUSED: 'FOCUSED',           // +15% Aim, +1 ranged reach
  IMMUNE: 'IMMUNE',             // Blocks negative statuses for 1 turn
  HASTED: 'HASTED',             // +1 Move range
  STAGGERED: 'STAGGERED',       // Boss Stagger / Posture Break: raises damage multiplier cap to 2.25x
  PANICKED: 'PANICKED',         // -20% Aim, -1 Move, blocks Overwatch (resistible via Willpower save)
  BRACED: 'BRACED',
  SILENCED: 'SILENCED',
  INCAPACITATED: 'INCAPACITATED',
  IMMOBILIZED: 'IMMOBILIZED',
  PRONE: 'PRONE',
  FATIGUED: 'FATIGUED',           // -1 Move, +15 AT / -1 starting AP next turn from Adrenaline crash
  ACID_CORRODED: 'ACID_CORRODED'  // -2 effective Armor from Caustic Acid
});

export const STATUS_COLORS = Object.freeze({
  [StatusType.PINNED]: 0xf59e0b,
  [StatusType.SHOCKED]: 0x38bdf8,
  [StatusType.BLEEDING]: 0xef4444,
  [StatusType.BURNING]: 0xf97316,
  [StatusType.POISONED]: 0x4ade80,
  [StatusType.CHILLED]: 0x7dd3fc,
  [StatusType.MARKED]: 0xfacc15,
  [StatusType.SUPPRESSED]: 0x94a3b8,
  [StatusType.AEGIS_STANCE]: 0x38bdf8,
  [StatusType.IRON_ARMOR]: 0xcbd5e1,
  [StatusType.HUNKERED]: 0xf59e0b,
  [StatusType.FOCUSED]: 0xfacc15,
  [StatusType.IMMUNE]: 0x34d399,
  [StatusType.HASTED]: 0x22d3ee,
  [StatusType.STAGGERED]: 0xd946ef,
  [StatusType.PANICKED]: 0xa78bfa,
  [StatusType.BRACED]: 0xf59e0b,
  [StatusType.SILENCED]: 0x818cf8,
  [StatusType.INCAPACITATED]: 0xd946ef,
  [StatusType.IMMOBILIZED]: 0x94a3b8,
  [StatusType.PRONE]: 0xf59e0b,
  [StatusType.FATIGUED]: 0x64748b,
  [StatusType.ACID_CORRODED]: 0x84cc16
});

export const NEGATIVE_STATUSES = new Set([
  StatusType.PINNED,
  StatusType.SHOCKED,
  StatusType.BLEEDING,
  StatusType.BURNING,
  StatusType.POISONED,
  StatusType.CHILLED,
  StatusType.MARKED,
  StatusType.SUPPRESSED,
  StatusType.STAGGERED,
  StatusType.PANICKED,
  StatusType.SILENCED,
  StatusType.INCAPACITATED,
  StatusType.IMMOBILIZED,
  StatusType.PRONE,
  StatusType.FATIGUED,
  StatusType.ACID_CORRODED
]);

export class StatusEffect {
  constructor(type, turnsLeft = 1, magnitude = 0, sourceUnit = null) {
    this.type = type;
    this.turnsLeft = turnsLeft;
    this.magnitude = magnitude;
    this.sourceUnit = sourceUnit;
  }

  tick() {
    this.turnsLeft -= 1;
    return this.turnsLeft <= 0;
  }
}
