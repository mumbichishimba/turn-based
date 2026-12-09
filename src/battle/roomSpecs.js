export const MACRO_SLOT_SIZE = 24;

export const ROOM_SIZE_TIERS = Object.freeze({
  SMALL: { id: 'SMALL', min: 8, max: 10, maxPortals: 1 },
  STANDARD: { id: 'STANDARD', min: 10, max: 12, maxPortals: 1 },
  LARGE: { id: 'LARGE', min: 13, max: 15, maxPortals: 1 },
  HUGE: { id: 'HUGE', min: 16, max: 18, maxPortals: 1 }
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
 * Computes a single centered portal connector across a shared edge between room A and room B.
 * Width is 3 tiles (halfWidth 1) when overlap permits, avoiding redundant parallel divider walls.
 */
export function computeEdgePortals(rA, rB, _edge, _rng = Math.random) {
  const aSpanX = rA.spanX || 1;
  const bSpanX = rB.spanX || 1;
  const horiz = rA.gx + aSpanX === rB.gx || rB.gx + bSpanX === rA.gx;

  const spanMin = horiz
    ? Math.max(rA.rect.y + 1, rB.rect.y + 1)
    : Math.max(rA.rect.x + 1, rB.rect.x + 1);
  const spanMax = horiz
    ? Math.min(rA.rect.y + rA.rect.h - 2, rB.rect.y + rB.rect.h - 2)
    : Math.min(rA.rect.x + rA.rect.w - 2, rB.rect.x + rB.rect.w - 2);
  const overlap = spanMax - spanMin + 1;
  const mid = Math.floor((spanMin + spanMax) / 2);

  return [{ laneIndex: 1, pos: mid, halfWidth: overlap >= 4 ? 1 : 0 }];
}
