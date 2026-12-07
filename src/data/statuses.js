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
  PANICKED: 'PANICKED'          // -20% Aim, -1 Move, blocks Overwatch (resistible via Willpower save)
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
  StatusType.PANICKED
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
