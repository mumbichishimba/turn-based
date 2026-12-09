import { ZIGGURAT_DESCRIPTOR } from './ziggurat.js';
import { TEMPLE_DESCRIPTOR } from './temple.js';
import { EXPLORABLE_TOWER_DESCRIPTOR } from './explorableTower.js';
import { GARRISON_DESCRIPTOR } from './garrison.js';
import { TINY_SETTLEMENT_DESCRIPTOR } from './tinySettlement.js';

export const LANDMARK_STRUCTURES = Object.freeze([
  ZIGGURAT_DESCRIPTOR,
  TEMPLE_DESCRIPTOR,
  EXPLORABLE_TOWER_DESCRIPTOR,
  GARRISON_DESCRIPTOR,
  TINY_SETTLEMENT_DESCRIPTOR
]);

export const LANDMARK_STRUCTURE_MAP = new Map(LANDMARK_STRUCTURES.map((s) => [s.id, s]));

export function getLandmarkStructure(id) {
  return LANDMARK_STRUCTURE_MAP.get(id) || LANDMARK_STRUCTURES[0];
}

export function pickLandmarkStructure(selection = 'auto', rng = Math.random) {
  if (selection && selection !== 'auto' && selection !== 'random' && selection !== 'none') {
    if (LANDMARK_STRUCTURE_MAP.has(selection)) {
      return LANDMARK_STRUCTURE_MAP.get(selection);
    }
  }
  const idx = Math.floor((typeof rng === 'function' ? rng() : Math.random()) * LANDMARK_STRUCTURES.length);
  return LANDMARK_STRUCTURES[Math.max(0, Math.min(LANDMARK_STRUCTURES.length - 1, idx))];
}
