export const StatusType = Object.freeze({
  NONE: 'NONE',
  PINNED: 'PINNED',             // -2 Move, cannot Overwatch
  SHOCKED: 'SHOCKED',           // -20% Aim, +2 damage taken from next hit
  BLEEDING: 'BLEEDING',         // 1 damage at start of affected unit's turn
  MARKED: 'MARKED',             // +15% enemy Hit chance against this unit
  SUPPRESSED: 'SUPPRESSED',     // -25% Aim, reaction shot on move; breaks if source moves/damaged
  AEGIS_STANCE: 'AEGIS_STANCE', // -50% damage taken, auto-counters first melee hit
  IRON_ARMOR: 'IRON_ARMOR'      // +2 temporary Armor
});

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
