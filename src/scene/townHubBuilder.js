import * as THREE from 'three';
import { CoverType } from '../battle/gridManager.js';

const HUB_SIZE = 24;
const TOWN_BOUNDS = { minX: 3, maxX: 20, minY: 0, maxY: 22 };

function setCoverRect(grid, x1, y1, x2, y2, cover = CoverType.WALL) {
  for (let x = x1; x <= x2; x++) {
    for (let y = y1; y <= y2; y++) {
      grid.cells[x][y].cover = cover;
    }
  }
}

function addBox(group, x, y, z, width, height, depth, color, options = {}) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({
      color,
      roughness: options.roughness ?? 0.78,
      metalness: options.metalness ?? 0.05
    })
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCone(group, x, y, z, radius, height, color, sides = 4) {
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(radius, height, sides),
    new THREE.MeshStandardMaterial({ color, roughness: 0.82 })
  );
  mesh.position.set(x, y, z);
  mesh.rotation.y = Math.PI / 4;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addHouse(group, grid, bounds, colors, roofHeight = 4.3) {
  const { x1, y1, x2, y2 } = bounds;
  const cx = ((x1 + x2 + 1) / 2) * grid.tileSize;
  const cz = ((y1 + y2 + 1) / 2) * grid.tileSize;
  const width = (x2 - x1 + 1) * grid.tileSize;
  const depth = (y2 - y1 + 1) * grid.tileSize;
  addBox(group, cx, 1.28, cz, width, 2.56, depth, colors.wall);
  addCone(group, cx, roofHeight, cz, Math.max(width, depth) * 0.72, 2.1, colors.roof);
}

function addStationMarker(group, grid, cell, color) {
  const geometry = new THREE.TorusGeometry(0.44, 0.055, 7, 24);
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.75,
    depthWrite: false
  });
  const marker = new THREE.Mesh(geometry, material);
  marker.rotation.x = Math.PI / 2;
  marker.position.copy(grid.gridToWorld(cell.x, cell.y, 0.035));
  group.add(marker);
}

function paintTownFloor(grid) {
  grid.floorInstanced.material.color.setHex(0xffffff);
  const base = new THREE.Color(0xc3b89f);
  const lane = new THREE.Color(0x9e927c);
  const plaza = new THREE.Color(0xd8cdb5);
  const yard = new THREE.Color(0x91a17d);
  let index = 0;

  for (let x = 0; x < grid.width; x++) {
    for (let y = 0; y < grid.height; y++) {
      if (grid.cells[x][y].isVoid) continue;
      let color = base;
      if ((x >= 9 && x <= 13 && y >= 3 && y <= 20) || (y >= 7 && y <= 13 && x >= 7 && x <= 16)) {
        color = lane;
      }
      if (x >= 7 && x <= 16 && y >= 7 && y <= 13) color = plaza;
      if ((x === 3 || x === 20) && y >= 4 && y <= 12) color = yard;
      grid.floorInstanced.setColorAt(index++, color);
    }
  }
  grid.floorInstanced.instanceColor.needsUpdate = true;
}

export function buildTownHub(grid) {
  grid.initialize(HUB_SIZE, HUB_SIZE);
  grid.setActiveBounds(TOWN_BOUNDS);

  for (let x = 0; x < HUB_SIZE; x++) {
    for (let y = 0; y < HUB_SIZE; y++) {
      if (
        x < TOWN_BOUNDS.minX || x > TOWN_BOUNDS.maxX ||
        y < TOWN_BOUNDS.minY || y > TOWN_BOUNDS.maxY
      ) {
        grid.setVoid(x, y);
      }
    }
  }

  setCoverRect(grid, 3, 7, 6, 11);
  setCoverRect(grid, 17, 7, 20, 11);

  for (let x = 8; x <= 14; x++) {
    if (x !== 11) {
      grid.cells[x][14].cover = CoverType.WALL;
      grid.cells[x][18].cover = CoverType.WALL;
    }
  }
  for (let y = 15; y <= 17; y++) {
    grid.cells[8][y].cover = CoverType.WALL;
    grid.cells[14][y].cover = CoverType.WALL;
  }

  for (const x of [8, 14]) {
    for (const y of [0, 1, 2]) grid.cells[x][y].cover = CoverType.WALL;
  }
  for (const x of [4, 10, 16]) grid.cells[x][21].cover = CoverType.HALF;
  grid.cells[11][9].cover = CoverType.FULL;
  grid.cells[4][5].cover = CoverType.FULL;
  grid.cells[19][5].cover = CoverType.FULL;

  grid.buildThemedFloor('default');
  grid.setFogEnabled(false);
  paintTownFloor(grid);
  if (grid.abyssPlane) grid.abyssPlane.visible = false;
  grid.coverInstanced.wall.material.color.setHex(0x6b5b4b);
  grid.coverInstanced.full.material.color.setHex(0x786952);
  grid.coverInstanced.half.material.color.setHex(0x9a7850);

  const group = grid.geometryGroup;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(HUB_SIZE * grid.tileSize, HUB_SIZE * grid.tileSize),
    new THREE.MeshStandardMaterial({ color: 0x637b58, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(HUB_SIZE * grid.tileSize / 2, -0.38, HUB_SIZE * grid.tileSize / 2);
  ground.receiveShadow = true;
  group.add(ground);

  addHouse(group, grid, { x1: 3, y1: 7, x2: 6, y2: 11 }, { wall: 0x9b8060, roof: 0x665344 });
  addHouse(group, grid, { x1: 17, y1: 7, x2: 20, y2: 11 }, { wall: 0xb5a98e, roof: 0x596c5b });

  const hallX = 11 * grid.tileSize;
  for (const x of [9, 13]) {
    addBox(group, x * grid.tileSize + 1, 1.45, 28.5, 0.5, 2.9, 0.6, 0xc3aa78);
  }
  addBox(group, hallX, 2.05, 28.25, 1.0, 1.1, 0.22, 0x2d6871);

  for (const x of [8, 14]) {
    addBox(group, (x + 0.5) * grid.tileSize, 2.25, 2.7, 1.65, 4.5, 1.65, 0x85745b);
  }
  addBox(group, 23, 3.9, 5.2, 12.2, 0.72, 1.15, 0x594a39);
  addBox(group, 18, 1.65, 4.0, 0.24, 3.2, 0.22, 0x8c704e);
  addBox(group, 30, 1.65, 4.0, 0.24, 3.2, 0.22, 0x8c704e);
  addBox(group, 24, 1.3, 4.0, 1.8, 0.24, 0.22, 0x8c704e);

  const fountainBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.8, 0.55, 20),
    new THREE.MeshStandardMaterial({ color: 0x95836b, roughness: 0.65 })
  );
  fountainBase.position.copy(grid.gridToWorld(11, 9, 0.28));
  group.add(fountainBase);
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(1.28, 1.28, 0.12, 24),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.24,
      roughness: 0.2,
      metalness: 0.25
    })
  );
  water.position.copy(grid.gridToWorld(11, 9, 0.62));
  group.add(water);
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.32, 1.15, 8),
    new THREE.MeshStandardMaterial({ color: 0x5ea7a1, metalness: 0.35, roughness: 0.3 })
  );
  spire.position.copy(grid.gridToWorld(11, 9, 1.2));
  group.add(spire);

  const boardX = 11.5 * grid.tileSize;
  const boardZ = 12.5 * grid.tileSize;
  addBox(group, boardX, 1.05, boardZ, 1.55, 1.35, 0.22, 0x614831);
  addBox(group, boardX, 1.45, boardZ - 0.14, 1.28, 0.78, 0.08, 0xc9a86c);

  const stallColors = [0x9a4f3d, 0x47726b, 0x817043];
  for (let i = 0; i < stallColors.length; i++) {
    const x = [4, 10, 16][i];
    const centerX = (x + 0.5) * grid.tileSize;
    const centerZ = 21.3 * grid.tileSize;
    addBox(group, centerX, 1.0, centerZ, 3.0, 1.5, 1.0, 0x684d37);
    addBox(group, centerX, 2.05, centerZ, 3.5, 0.24, 1.8, stallColors[i]);
    addBox(group, centerX, 2.75, centerZ - 0.58, 0.14, 1.35, 0.14, 0x705238);
    addBox(group, centerX, 2.75, centerZ + 0.58, 0.14, 1.35, 0.14, 0x705238);
    addBox(group, centerX, 3.38, centerZ, 3.7, 0.16, 2.0, stallColors[i]);
  }

  const stations = [
    { id: 'guild', title: 'Guild Hall · Squad', cell: { x: 11, y: 16 }, color: 0xfacc15, action: 'squad' },
    { id: 'contracts', title: 'Contract Board · Missions', cell: { x: 11, y: 12 }, color: 0xf59e0b, action: 'missions' },
    { id: 'workshop', title: 'Workshop · Armory', cell: { x: 7, y: 9 }, color: 0xfb923c, action: 'armory' },
    { id: 'infirmary', title: 'Infirmary · Squad Status', cell: { x: 16, y: 9 }, color: 0x34d399, action: 'squad' },
    { id: 'market', title: 'Market Row · Research', cell: { x: 10, y: 20 }, color: 0x38bdf8, action: 'research' },
    { id: 'gate', title: 'North Gate · Deploy', cell: { x: 11, y: 4 }, color: 0xef4444, action: 'missions' }
  ];

  for (const station of stations) addStationMarker(group, grid, station.cell, station.color);

  return {
    spawnCells: [
      { x: 11, y: 16 },
      { x: 10, y: 16 },
      { x: 12, y: 16 },
      { x: 11, y: 17 }
    ],
    stations
  };
}
