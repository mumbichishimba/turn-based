export const TACTICAL_RELICS = Object.freeze([
  {
    id: 'grapple_boots',
    name: 'Grapple Boots',
    short: 'Safe Drops',
    desc: 'Radiant squad ignores fall damage and AT delay on drops up to 2 tiers (Δy = -2).'
  },
  {
    id: 'shatter_rounds',
    name: 'Shatter Rounds',
    short: 'Crack Cover',
    desc: 'Basic attacks crack Full Cover adjacent to the target into Half Cover rubble.'
  },
  {
    id: 'aether_capacitor',
    name: 'Aether Capacitor',
    short: '-10 Init AT',
    desc: 'Start every combat encounter with -10 AT delay for all Radiant squad members.'
  },
  {
    id: 'vanguard_plating',
    name: 'Vanguard Plating',
    short: '+2 Opening Shield',
    desc: 'Radiant squad gains +2 Shield at the start of every combat encounter.'
  }
]);

export function getRelicById(id) {
  return TACTICAL_RELICS.find((r) => r.id === id) || null;
}
