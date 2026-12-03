export const MACRO_SLOT_SIZE = 24;

export const ROOM_SIZE_TIERS = Object.freeze({
  SMALL: { id: 'SMALL', min: 8, max: 10, maxPortals: 2 },
  STANDARD: { id: 'STANDARD', min: 10, max: 12, maxPortals: 3 },
  LARGE: { id: 'LARGE', min: 13, max: 15, maxPortals: 3 },
  HUGE: { id: 'HUGE', min: 16, max: 18, maxPortals: 3 }
});

export const ROLE_SIZE_WEIGHTS = Object.freeze({
  START: ['SMALL'],
  EXIT: ['SMALL'],
  BONUS: ['SMALL'],
  COMBAT: ['STANDARD', 'STANDARD', 'LARGE', 'LARGE', 'HUGE'],
  KEY_A: ['STANDARD', 'LARGE'],
  KEY_B: ['STANDARD', 'LARGE'],
  ANTECHAMBER: ['LARGE', 'HUGE']
});

const PAD_STYLES = ['gallery', 'balcony', 'flank_cover'];

function randInt(min, max, rng) {
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * Picks fixed room dimensions + optional rectangular side-padding (+3..+5 along one axis)
 * clamped safely inside MACRO_SLOT_SIZE so rooms, aprons, and multi-portal corridors never collide.
 */
export function pickRoomDimensions(role, sizeOverride = 'mixed', rng = Math.random) {
  if (role === 'EXIT') {
    return { w: 8, h: 8, tier: 'SMALL', paddedAxis: null, padStyle: null };
  }
  if (role === 'START') {
    return { w: 9, h: 9, tier: 'SMALL', paddedAxis: null, padStyle: null };
  }
  if (role === 'BONUS') {
    const s = randInt(8, 10, rng);
    return { w: s, h: s, tier: 'SMALL', paddedAxis: null, padStyle: null };
  }

  let tierKey;
  if (sizeOverride && sizeOverride !== 'mixed') {
    tierKey = sizeOverride.toUpperCase();
    if (!ROOM_SIZE_TIERS[tierKey]) tierKey = 'STANDARD';
  } else {
    const weights = ROLE_SIZE_WEIGHTS[role] || ROLE_SIZE_WEIGHTS.COMBAT;
    tierKey = weights[Math.floor(rng() * weights.length)];
  }

  const tier = ROOM_SIZE_TIERS[tierKey];
  let w = randInt(tier.min, tier.max, rng);
  let h = randInt(tier.min, tier.max, rng);
  let paddedAxis = null;
  let padStyle = null;

  // Apply asymmetric rectangular side-padding (+3..+5 tiles on one axis) to eligible rooms
  const maxDim = MACRO_SLOT_SIZE - 4; // 20 tiles max inside 24-tile slot
  if (rng() < 0.45 && (tierKey === 'STANDARD' || tierKey === 'LARGE')) {
    const pad = randInt(3, 5, rng);
    if (rng() < 0.5 && w + pad <= maxDim) {
      w = Math.min(maxDim, w + pad);
      paddedAxis = 'x';
    } else if (h + pad <= maxDim) {
      h = Math.min(maxDim, h + pad);
      paddedAxis = 'y';
    }
    if (paddedAxis) {
      padStyle = PAD_STYLES[Math.floor(rng() * PAD_STYLES.length)];
    }
  }

  return { w, h, tier: tierKey, paddedAxis, padStyle };
}

/**
 * Computes 1, 2, or 3 parallel portal lanes across a shared edge between room A and room B.
 * Each lane is 2 tiles wide (or 3 for single center portal) with solid piers separating parallel lanes.
 */
export function computeEdgePortals(rA, rB, edge, rng = Math.random) {
  const horiz = rA.gy === rB.gy;
  const isExitEdge = rA.role === 'EXIT' || rB.role === 'EXIT';

  const spanMin = horiz
    ? Math.max(rA.rect.y + 1, rB.rect.y + 1)
    : Math.max(rA.rect.x + 1, rB.rect.x + 1);
  const spanMax = horiz
    ? Math.min(rA.rect.y + rA.rect.h - 2, rB.rect.y + rB.rect.h - 2)
    : Math.min(rA.rect.x + rA.rect.w - 2, rB.rect.x + rB.rect.w - 2);
  const overlap = spanMax - spanMin + 1;
  const mid = Math.floor((spanMin + spanMax) / 2);

  if (isExitEdge || overlap < 6) {
    return [{ laneIndex: 1, pos: mid, halfWidth: overlap >= 4 ? 1 : 0 }];
  }

  const maxTierPortals = Math.min(
    ROOM_SIZE_TIERS[rA.sizeTier || 'STANDARD']?.maxPortals ?? 3,
    ROOM_SIZE_TIERS[rB.sizeTier || 'STANDARD']?.maxPortals ?? 3
  );

  // Build candidate socket positions: 0 = Left/Top, 1 = Center, 2 = Right/Bottom
  const canFit3 = overlap >= 11 && maxTierPortals >= 3;
  const canFit2 = overlap >= 7 && maxTierPortals >= 2;

  let desiredCount = 1;
  if (canFit3 && (edge.isLoop || rng() < 0.35)) {
    desiredCount = 3;
  } else if (canFit2 && (edge.isLoop || rng() < 0.6)) {
    desiredCount = 2;
  }

  if (desiredCount === 3) {
    return [
      { laneIndex: 0, pos: spanMin + 1, halfWidth: 1 },
      { laneIndex: 1, pos: mid, halfWidth: 1 },
      { laneIndex: 2, pos: spanMax - 1, halfWidth: 1 }
    ];
  }
  if (desiredCount === 2) {
    const offset = Math.max(2, Math.floor(overlap * 0.28));
    const p0 = Math.max(spanMin + 1, mid - offset);
    const p2 = Math.min(spanMax - 1, mid + offset);
    if (p2 - p0 >= 4) {
      return [
        { laneIndex: 0, pos: p0, halfWidth: 1 },
        { laneIndex: 2, pos: p2, halfWidth: 1 }
      ];
    }
  }

  return [{ laneIndex: 1, pos: mid, halfWidth: 1 }];
}
