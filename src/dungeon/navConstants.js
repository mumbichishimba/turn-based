export const CoverType = Object.freeze({
  NONE: 0,
  HALF: 1,
  FULL: 2,
  WALL: 3
});

export const VisibilityState = Object.freeze({
  UNSEEN: 0,
  EXPLORED: 1,
  VISIBLE: 2
});

export const CARDINAL_DIRS = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 }
];
