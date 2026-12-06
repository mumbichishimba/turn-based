import { CoverType } from './gridManager.js';

export function generateDamageLabRoom() {
  const SIZE = 14;
  const tiles = Array.from({ length: SIZE }, (_, y) =>
    Array.from({ length: SIZE }, (__, x) => {
      const isBorder = x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1;
      return {
        cover: isBorder ? CoverType.WALL : CoverType.NONE,
        elevation: 0,
        isStair: false,
        stairDir: null,
        isBridge: false,
        isFragileBridge: false,
        bridgeIntact: true,
        isVoid: false,
        isConduit: false,
        isBrazier: false,
        roomId: isBorder ? -1 : 0
      };
    })
  );

  const setElev = (tx, ty, elev) => {
    tiles[ty][tx].elevation = elev;
  };
  const setStair = (tx, ty, dx, dy) => {
    tiles[ty][tx].isStair = true;
    tiles[ty][tx].stairDir = { x: dx, y: dy };
  };

  // South-West High Ground Sniper Perch (elev 1 & elev 2)
  for (let ty = 9; ty <= 10; ty++) {
    for (let tx = 2; tx <= 3; tx++) {
      setElev(tx, ty, 1);
    }
  }
  setElev(2, 11, 2);
  setStair(4, 10, -1, 0); // 0 -> 1 onto SW perch
  setStair(2, 10, 0, 1);  // 1 -> 2 up sniper crow's nest

  // West Low Cover Bunker (for Half-Cover Arcane Dummy at (3,5))
  tiles[5][4].cover = CoverType.HALF;
  tiles[6][4].cover = CoverType.HALF;

  // East High Cover Monolith (for Full-Cover Heavy Dummy at (9,4) peeking over (9,5))
  tiles[5][9].cover = CoverType.FULL;

  // East Elevated Balcony (elev 1, hosts Agile Skirmisher Dummy at (11,4))
  for (let ty = 3; ty <= 5; ty++) {
    for (let tx = 10; tx <= 11; tx++) {
      setElev(tx, ty, 1);
    }
  }
  setStair(10, 6, 0, -1); // 0 -> 1 onto East balcony

  // North-West Sunken Maintenance Basin (elev -1)
  for (let ty = 2; ty <= 3; ty++) {
    for (let tx = 2; tx <= 3; tx++) {
      setElev(tx, ty, -1);
    }
  }
  setStair(3, 3, 1, 0); // -1 -> 0 out of basin

  // Aether Conduit next to center test lane
  tiles[6][7].cover = CoverType.HALF;
  tiles[6][7].isConduit = true;

  const playerSpawn = { x: 6, y: 10 };
  const dummySpawns = [
    { key: 'dummy_neutral', pos: { x: 6, y: 5 }, label: 'Exposed Neutral' },
    { key: 'dummy_arcane', pos: { x: 3, y: 5 }, label: 'Half-Cover Arcane' },
    { key: 'dummy_heavy', pos: { x: 9, y: 4 }, label: 'Full-Cover Heavy' },
    { key: 'dummy_agile', pos: { x: 11, y: 4 }, label: 'Elevated Agile' }
  ];

  const rooms = [
    {
      id: 0,
      role: 'COMBAT',
      archetype: 'damage_lab',
      biome: 'sanctum',
      elevation: 0,
      rect: { x: 1, y: 1, w: SIZE - 2, h: SIZE - 2 },
      center: { x: 6, y: 6 },
      doors: [],
      terminal: null,
      mechanism: null,
      prop: null
    }
  ];

  return {
    width: SIZE,
    height: SIZE,
    tiles,
    rooms,
    playerSpawn,
    dummySpawns,
    pods: [],
    bounds: { minX: 0, maxX: SIZE - 1, minY: 0, maxY: SIZE - 1 }
  };
}
