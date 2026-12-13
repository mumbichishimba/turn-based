import * as THREE from 'three';
import { CoverType } from '../battle/gridManager.js';
import { STOREY_HEIGHT } from '../dungeon/navigation/surfaceRegistry.js';
import { ENV_TEXTURES, getTextureForKind } from './proceduralMaterials.js';

export const HUB_SIZE = 72;
export const TOWN_BOUNDS = { minX: 2, maxX: 69, minY: 2, maxY: 69 };

const STAIR_STONE_COLOR = 0xcbb89d;

const CANAL_BRIDGES = [
  { minX: 15, maxX: 18 },
  { minX: 34, maxX: 37 },
  { minX: 53, maxX: 56 }
];

const ELEVATED_ZONES = [
  // Upper Citadel & Guild Hall Terrace (South-Central)
  { x1: 26, y1: 53, x2: 45, y2: 66 },
  // Northern City Ramparts (West & East walkable battlements)
  { x1: 8, y1: 4, x2: 27, y2: 7 },
  { x1: 44, y1: 4, x2: 63, y2: 7 },
  // Arcane Observatory Dais (South-East)
  { x1: 51, y1: 54, x2: 59, y2: 61 }
];

const DISTRICTS = [
  { id: 'citadel', name: 'UPPER CITADEL', subtitle: 'GUILD HALL', rect: { x1: 25, y1: 52, x2: 46, y2: 68 } },
  { id: 'observatory', name: 'ARCANE QUARTER', subtitle: 'OBSERVATORY', rect: { x1: 48, y1: 50, x2: 68, y2: 68 } },
  { id: 'bazaar', name: 'CANAL BAZAAR', subtitle: 'MARKET ROW', rect: { x1: 3, y1: 50, x2: 24, y2: 68 } },
  { id: 'canal', name: 'AETHER CANAL', subtitle: 'GRAND BRIDGES', rect: { x1: 3, y1: 45, x2: 68, y2: 50 } },
  { id: 'gate', name: 'NORTH GATE', subtitle: 'EXPEDITION ARCH', rect: { x1: 8, y1: 3, x2: 63, y2: 19 } },
  { id: 'forge', name: 'FORGE QUARTER', subtitle: 'ARMORY & TRAINING', rect: { x1: 3, y1: 15, x2: 24, y2: 45 } },
  { id: 'sanctuary', name: 'BOTANICAL SANCTUARY', subtitle: 'INFIRMARY & PARK', rect: { x1: 48, y1: 15, x2: 68, y2: 45 } },
  { id: 'plaza', name: 'GRAND PLAZA', subtitle: 'CENTRAL COMMONS', rect: { x1: 24, y1: 20, x2: 47, y2: 45 } }
];

function isBridgeTile(x, y) {
  return y >= 46 && y <= 49 && CANAL_BRIDGES.some((b) => x >= b.minX && x <= b.maxX);
}

function isCanalWaterTile(x, y) {
  return y >= 46 && y <= 49 && x >= 4 && x <= 67 && !isBridgeTile(x, y);
}

function isPondWaterTile(x, y) {
  return x >= 58 && x <= 62 && y >= 18 && y <= 22;
}

function inRect(x, y, r) {
  return x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2;
}

function setCoverRect(grid, x1, y1, x2, y2, cover = CoverType.WALL) {
  for (let x = x1; x <= x2; x++) {
    for (let y = y1; y <= y2; y++) {
      if (grid.inBounds(x, y) && !grid.cells[x][y].isVoid) {
        grid.cells[x][y].cover = cover;
      }
    }
  }
}

function createMaterialLibrary() {
  const cache = new Map();
  return (color, options = {}) => {
    const texKind = options.textureKind ?? null;
    const key = `${color}_${texKind || 'flat'}_${options.roughness ?? 0.78}_${options.metalness ?? 0.05}_${options.emissive ?? 0}_${options.emissiveIntensity ?? 0}_${options.transparent ? 1 : 0}_${options.opacity ?? 1}`;
    if (!cache.has(key)) {
      const tex = texKind ? getTextureForKind(texKind) : null;
      cache.set(
        key,
        new THREE.MeshStandardMaterial({
          color,
          map: tex ?? null,
          bumpMap: tex ?? null,
          bumpScale: tex ? (options.bumpScale ?? 0.1) : 0,
          roughness: options.roughness ?? 0.78,
          metalness: options.metalness ?? 0.05,
          emissive: options.emissive ?? 0x000000,
          emissiveIntensity: options.emissiveIntensity ?? 0,
          transparent: Boolean(options.transparent),
          opacity: options.opacity ?? 1
        })
      );
    }
    return cache.get(key);
  };
}

function addBox(group, getMat, x, y, z, width, height, depth, color, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), getMat(color, options));
  mesh.position.set(x, y, z);
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  group.add(mesh);
  return mesh;
}

function addCylinder(group, getMat, x, y, z, rTop, rBot, height, color, segments = 12, options = {}) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, height, segments), getMat(color, options));
  mesh.position.set(x, y, z);
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  group.add(mesh);
  return mesh;
}

function addCone(group, getMat, x, y, z, radius, height, color, sides = 4, rotationY = Math.PI / 4, options = {}) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, sides), getMat(color, { roughness: 0.82, ...options }));
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  group.add(mesh);
  return mesh;
}

function addBuilding(group, grid, getMat, bounds, colors, opts = {}) {
  const { x1, y1, x2, y2 } = bounds;
  const cx = ((x1 + x2 + 1) / 2) * grid.tileSize;
  const cz = ((y1 + y2 + 1) / 2) * grid.tileSize;
  const width = (x2 - x1 + 1) * grid.tileSize;
  const depth = (y2 - y1 + 1) * grid.tileSize;
  const baseY = opts.baseY ?? 0;
  const wallH = opts.wallH ?? 3.1;
  const roofH = opts.roofH ?? 2.4;

  // Stone plinth foundation + walls + timber trim cornice
  addBox(group, getMat, cx, baseY + 0.2, cz, width + 0.25, 0.4, depth + 0.25, colors.trim ?? 0x706556, { textureKind: 'sandstone' });
  addBox(group, getMat, cx, baseY + wallH * 0.5, cz, width, wallH, depth, colors.wall, { textureKind: 'wall' });
  addBox(group, getMat, cx, baseY + wallH + 0.14, cz, width + 0.35, 0.28, depth + 0.35, colors.trim ?? 0x5c4b39, { textureKind: 'wood' });

  if (opts.hipRoof !== false) {
    const roofGeo = new THREE.ConeGeometry(Math.SQRT1_2, roofH, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roofMesh = new THREE.Mesh(roofGeo, getMat(colors.roof, { textureKind: 'wood', roughness: 0.82 }));
    roofMesh.scale.set(width + 0.7, 1, depth + 0.7);
    roofMesh.position.set(cx, baseY + wallH + roofH * 0.5 + 0.2, cz);
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;
    group.add(roofMesh);
  }
  if (opts.chimney) {
    addBox(
      group,
      getMat,
      cx + width * 0.28,
      baseY + wallH + roofH * 0.65,
      cz - depth * 0.22,
      1.1,
      roofH + 1.6,
      1.1,
      0x6b4c3d
    );
  }
}

function addTower(group, getMat, cx, cz, baseY, radius, height, wallColor, roofColor) {
  addCylinder(group, getMat, cx, baseY + height * 0.5, cz, radius * 0.96, radius * 1.04, height, wallColor, 10);
  addCylinder(group, getMat, cx, baseY + height + 0.24, cz, radius * 1.12, radius * 1.02, 0.48, 0x625544, 10);
  addCone(group, getMat, cx, baseY + height + 1.75, cz, radius * 1.24, 2.7, roofColor, 10, 0);
}

function addMarketStall(group, grid, getMat, x1, y1, x2, y2, canopyColor, baseY = 0) {
  const cx = ((x1 + x2 + 1) / 2) * grid.tileSize;
  const cz = ((y1 + y2 + 1) / 2) * grid.tileSize;
  const width = (x2 - x1 + 1) * grid.tileSize;
  const depth = (y2 - y1 + 1) * grid.tileSize;
  addBox(group, getMat, cx, baseY + 0.65, cz, width * 0.9, 1.3, depth * 0.85, 0x6f5239);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(group, getMat, cx + sx * (width * 0.42), baseY + 1.65, cz + sz * (depth * 0.38), 0.18, 2.5, 0.18, 0x5c422c);
    }
  }
  addBox(group, getMat, cx, baseY + 2.95, cz, width * 1.06, 0.22, depth * 1.06, canopyColor);
  addBox(group, getMat, cx, baseY + 3.12, cz, width * 0.72, 0.16, depth * 0.72, 0xe8dfd0);
}

function addStationMarker(group, grid, station) {
  const geometry = new THREE.TorusGeometry(0.56, 0.075, 8, 28);
  const material = new THREE.MeshBasicMaterial({
    color: station.color,
    transparent: true,
    opacity: 0.84,
    depthWrite: false
  });
  const marker = new THREE.Mesh(geometry, material);
  marker.rotation.x = Math.PI / 2;
  marker.position.copy(grid.gridToWorld(station.cell.x, station.cell.y, 0.045));
  group.add(marker);

  const beamGeo = new THREE.CylinderGeometry(0.06, 0.24, 1.85, 10, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: station.color,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.copy(grid.gridToWorld(station.cell.x, station.cell.y, 0.96));
  group.add(beam);
}

function buildInstancedBatch(group, geometry, material, transforms, colorList = null) {
  if (!transforms.length) return null;
  const inst = new THREE.InstancedMesh(geometry, material, transforms.length);
  inst.castShadow = true;
  inst.receiveShadow = true;
  inst.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  transforms.forEach((t, idx) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
    dummy.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
    dummy.updateMatrix();
    inst.setMatrixAt(idx, dummy.matrix);
    if (colorList && colorList[idx] !== undefined) {
      c.setHex(colorList[idx]);
      inst.setColorAt(idx, c);
    }
  });
  inst.instanceMatrix.needsUpdate = true;
  if (colorList && inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);
  return inst;
}

function paintTownFloor(grid) {
  grid.floorInstanced.material.color.setHex(0xffffff);
  const cobblestone = new THREE.Color(0xb8ad96);
  const mainAvenue = new THREE.Color(0x9a8f7b);
  const sideStreet = new THREE.Color(0xa69b85);
  const grandPlaza = new THREE.Color(0xdad0ba);
  const plazaInlay = new THREE.Color(0xc7b999);
  const citadelMarble = new THREE.Color(0xdfd7c3);
  const citadelTrim = new THREE.Color(0xbcae90);
  const bridgeDeck = new THREE.Color(0xa6a39a);
  const bridgeEdge = new THREE.Color(0x888378);
  const trainingSand = new THREE.Color(0xc9b489);
  const parkLawn = new THREE.Color(0x7e9a6a);
  const bazaarStone = new THREE.Color(0xc6b094);
  const arcaneStone = new THREE.Color(0xa8b1c4);
  const darkTrim = new THREE.Color(0x847e73);

  let floorIdx = 0;
  let platIdx = 0;

  for (let x = 0; x < grid.width; x++) {
    for (let y = 0; y < grid.height; y++) {
      const cell = grid.cells[x][y];
      if (cell.isVoid) continue;

      let color = cobblestone;

      // Primary N-S Spine & E-W Crossroads
      if ((x >= 33 && x <= 38 && y >= 3 && y <= 66) || (y >= 31 && y <= 34 && x >= 13 && x <= 58)) {
        color = mainAvenue;
      }
      // District avenues to West Forge/Bazaar (x=15..18) & East Sanctuary/Academy (x=53..56)
      if ((x >= 15 && x <= 18 && y >= 14 && y <= 65) || (x >= 53 && x <= 56 && y >= 14 && y <= 65)) {
        color = sideStreet;
      }
      if ((y === 14 || y === 51) && x >= 14 && x <= 57) {
        color = sideStreet;
      }

      // Grand Plaza radial pavement & central mosaic
      if (x >= 25 && x <= 46 && y >= 24 && y <= 41) {
        const isRing = Math.abs(x - 35.5) <= 4.5 && Math.abs(y - 32.5) <= 4.5;
        color = isRing || x === 25 || x === 46 || y === 24 || y === 41 ? plazaInlay : grandPlaza;
      }

      // Sparring Pit sandy arena
      if (x >= 7 && x <= 13 && y >= 18 && y <= 25) {
        color = trainingSand;
      }

      // Sanctuary Botanical Park lawn
      if (x >= 48 && x <= 66 && y >= 15 && y <= 27) {
        const isWalk = (y >= 24 && y <= 25) || (x >= 51 && x <= 56 && y >= 15 && y <= 25);
        color = isWalk ? sideStreet : parkLawn;
      }

      // Canal Bazaar warm terracotta-limestone paving
      if (x >= 5 && x <= 23 && y >= 51 && y <= 66) {
        color = (x >= 15 && x <= 18) ? sideStreet : bazaarStone;
      }

      // South-East Arcane Quarter
      if (x >= 48 && x <= 66 && y >= 51 && y <= 66) {
        color = arcaneStone;
      }

      // Canal Bridges
      if (isBridgeTile(x, y)) {
        const onRim = CANAL_BRIDGES.some((b) => x === b.minX || x === b.maxX);
        color = onRim ? bridgeEdge : bridgeDeck;
      }

      // Curtain perimeter border stones
      if (x === 3 || x === 68 || y === 3 || y === 68) {
        color = darkTrim;
      }

      grid.floorInstanced.setColorAt(floorIdx++, color);

      // Matching tint for elevated terrace instanced blocks
      if (!cell.isBridge && cell.elevation > 0) {
        let platColor = citadelMarble;
        if (x >= 51 && x <= 59 && y >= 54 && y <= 61) {
          const isRim = x === 51 || x === 59 || y === 54 || y === 61;
          platColor = isRim ? darkTrim : arcaneStone;
        } else if (y <= 7) {
          platColor = citadelTrim;
        } else if (x === 26 || x === 45 || y === 53 || y === 66) {
          platColor = citadelTrim;
        }
        grid.platformInstanced.setColorAt(platIdx++, platColor);
      }
    }
  }

  if (grid.floorInstanced.instanceColor) grid.floorInstanced.instanceColor.needsUpdate = true;
  if (grid.platformInstanced?.instanceColor) grid.platformInstanced.instanceColor.needsUpdate = true;
}

export function buildTownHub(grid) {
  grid.initialize(HUB_SIZE, HUB_SIZE);
  grid.setActiveBounds(TOWN_BOUNDS);

  // 1. Exterior void + Canal + Reflecting Pond water voids
  for (let x = 0; x < HUB_SIZE; x++) {
    for (let y = 0; y < HUB_SIZE; y++) {
      if (
        x < TOWN_BOUNDS.minX || x > TOWN_BOUNDS.maxX ||
        y < TOWN_BOUNDS.minY || y > TOWN_BOUNDS.maxY ||
        isCanalWaterTile(x, y) ||
        isPondWaterTile(x, y)
      ) {
        grid.setVoid(x, y);
      }
    }
  }

  // 2. Elevated Terraces (must be marked BEFORE buildThemedFloor so platformInstanced builds them)
  for (const zone of ELEVATED_ZONES) {
    for (let x = zone.x1; x <= zone.x2; x++) {
      for (let y = zone.y1; y <= zone.y2; y++) {
        if (!grid.cells[x][y].isVoid) {
          grid.setElevation(x, y, 1, false);
        }
      }
    }
  }

  // 3. Collision footprints for walls, towers, buildings & monuments
  // Outer curtain walls (North Gate left open at x=32..39, y=2..3)
  setCoverRect(grid, 3, 3, 31, 3, CoverType.WALL);
  setCoverRect(grid, 40, 3, 68, 3, CoverType.WALL);
  setCoverRect(grid, 3, 68, 68, 68, CoverType.WALL);
  setCoverRect(grid, 3, 4, 3, 67, CoverType.WALL);
  setCoverRect(grid, 68, 4, 68, 67, CoverType.WALL);

  // 4 Corner Bastions
  setCoverRect(grid, 4, 4, 6, 6, CoverType.WALL);
  setCoverRect(grid, 65, 4, 67, 6, CoverType.WALL);
  setCoverRect(grid, 4, 65, 6, 67, CoverType.WALL);
  setCoverRect(grid, 65, 65, 67, 67, CoverType.WALL);

  // North Gatehouse & Flanking Barracks/Armory
  setCoverRect(grid, 29, 4, 32, 7, CoverType.WALL);
  setCoverRect(grid, 39, 4, 42, 7, CoverType.WALL);
  setCoverRect(grid, 24, 11, 29, 15, CoverType.WALL);
  setCoverRect(grid, 42, 11, 47, 15, CoverType.WALL);

  // Rampart stair cheek-walls
  setCoverRect(grid, 15, 8, 15, 8, CoverType.HALF);
  setCoverRect(grid, 18, 8, 18, 8, CoverType.HALF);
  setCoverRect(grid, 53, 8, 53, 8, CoverType.HALF);
  setCoverRect(grid, 56, 8, 56, 8, CoverType.HALF);

  // Upper Citadel: Grand Guild Hall & Courtyard Braziers/Balustrades
  setCoverRect(grid, 29, 60, 42, 65, CoverType.WALL);
  setCoverRect(grid, 27, 54, 27, 55, CoverType.HALF);
  setCoverRect(grid, 44, 54, 44, 55, CoverType.HALF);
  // Stair cheek-walls around Citadel terraces
  setCoverRect(grid, 33, 52, 33, 52, CoverType.HALF);
  setCoverRect(grid, 38, 52, 38, 52, CoverType.HALF);
  setCoverRect(grid, 25, 56, 25, 56, CoverType.HALF);
  setCoverRect(grid, 25, 59, 25, 59, CoverType.HALF);
  setCoverRect(grid, 46, 56, 46, 56, CoverType.HALF);
  setCoverRect(grid, 46, 59, 46, 59, CoverType.HALF);

  // Grand Plaza: Fountain (x=35..36, y=32..33) & Contract Pavilion (x=35..36, y=41)
  setCoverRect(grid, 35, 32, 36, 33, CoverType.FULL);
  setCoverRect(grid, 35, 41, 36, 41, CoverType.HALF);
  // Plaza corner planter pillars
  for (const px of [28, 43]) {
    for (const py of [26, 38]) {
      setCoverRect(grid, px, py, px, py, CoverType.HALF);
    }
  }

  // West Forge & Training Quarter
  setCoverRect(grid, 6, 29, 12, 36, CoverType.WALL);
  setCoverRect(grid, 13, 31, 13, 31, CoverType.HALF); // Hearth prop
  setCoverRect(grid, 13, 33, 13, 33, CoverType.HALF); // Anvil prop
  setCoverRect(grid, 6, 38, 11, 41, CoverType.WALL);
  setCoverRect(grid, 7, 20, 7, 22, CoverType.HALF); // Weapon rack
  setCoverRect(grid, 10, 19, 10, 19, CoverType.HALF); // Training dummy N
  setCoverRect(grid, 10, 23, 10, 23, CoverType.HALF); // Training dummy S

  // East Botanical Sanctuary & Infirmary
  setCoverRect(grid, 59, 29, 65, 36, CoverType.WALL);
  setCoverRect(grid, 60, 38, 65, 41, CoverType.WALL);
  setCoverRect(grid, 52, 18, 53, 19, CoverType.FULL); // Stone park gazebo

  // South-West Canal Bazaar (Tavern + 6 stalls, leaving x=15..18 road clear)
  setCoverRect(grid, 6, 59, 12, 65, CoverType.WALL);
  setCoverRect(grid, 6, 52, 10, 56, CoverType.WALL); // Merchant house NW
  setCoverRect(grid, 12, 53, 13, 54, CoverType.HALF); // Stall W1
  setCoverRect(grid, 12, 57, 13, 58, CoverType.HALF); // Stall W2
  setCoverRect(grid, 20, 53, 21, 54, CoverType.HALF); // Stall E1
  setCoverRect(grid, 20, 57, 21, 58, CoverType.HALF); // Stall E2
  setCoverRect(grid, 20, 61, 21, 62, CoverType.HALF); // Stall E3
  setCoverRect(grid, 14, 62, 15, 63, CoverType.HALF); // Stall S

  // South-East Arcane Observatory & Academy
  setCoverRect(grid, 61, 54, 66, 65, CoverType.WALL); // Academy Hall & Spire
  setCoverRect(grid, 51, 63, 58, 66, CoverType.WALL); // Scholars' Cloister
  setCoverRect(grid, 55, 57, 56, 58, CoverType.FULL); // Astral Armillary Astrolabe
  // Observatory stair cheek-walls
  setCoverRect(grid, 50, 56, 50, 56, CoverType.HALF);
  setCoverRect(grid, 50, 59, 50, 59, CoverType.HALF);
  setCoverRect(grid, 53, 53, 53, 53, CoverType.HALF);
  setCoverRect(grid, 56, 53, 56, 53, CoverType.HALF);

  // 4. Build Instanced Floor + Platforms (disable FoW, hide raw dungeon cover boxes)
  grid.buildThemedFloor('default');
  if (grid.floorInstanced?.material) {
    grid.floorInstanced.material.map = ENV_TEXTURES.cobble;
    grid.floorInstanced.material.bumpMap = ENV_TEXTURES.cobble;
    grid.floorInstanced.material.bumpScale = 0.08;
    grid.floorInstanced.material.needsUpdate = true;
  }
  if (grid.platformInstanced?.material) {
    grid.platformInstanced.material.map = ENV_TEXTURES.sandstone;
    grid.platformInstanced.material.bumpMap = ENV_TEXTURES.sandstone;
    grid.platformInstanced.material.bumpScale = 0.09;
    grid.platformInstanced.material.needsUpdate = true;
  }
  grid.setFogEnabled(false);
  paintTownFloor(grid);
  if (grid.abyssPlane) grid.abyssPlane.visible = false;
  grid.coverInstanced.wall.visible = false;
  grid.coverInstanced.full.visible = false;
  grid.coverInstanced.half.visible = false;

  // 5. Warm Limestone Staircases connecting ground <-> elevated terraces
  // Upper Citadel Grand Stairs (4 wide)
  for (let x = 34; x <= 37; x++) grid.setStair(x, 52, { x: 0, y: 1 }, true, 0, STAIR_STONE_COLOR);
  // Citadel East & West Side Stairs (2 wide each)
  for (let y = 57; y <= 58; y++) {
    grid.setStair(25, y, { x: 1, y: 0 }, true, 0, STAIR_STONE_COLOR);
    grid.setStair(46, y, { x: -1, y: 0 }, true, 0, STAIR_STONE_COLOR);
  }
  // Northern Rampart Stairs
  for (const x of [16, 17, 54, 55]) grid.setStair(x, 8, { x: 0, y: -1 }, true, 0, STAIR_STONE_COLOR);
  // Observatory Dais Stairs
  for (let y = 57; y <= 58; y++) grid.setStair(50, y, { x: 1, y: 0 }, true, 0, STAIR_STONE_COLOR);
  for (let x = 54; x <= 55; x++) grid.setStair(x, 53, { x: 0, y: 1 }, true, 0, STAIR_STONE_COLOR);

  // 6. Sunlit 3D Architecture, Waterways, Bridges, Outer Valley & Landmarks
  const group = grid.geometryGroup;
  const ts = grid.tileSize;
  const elevY = STOREY_HEIGHT;
  const getMat = createMaterialLibrary();

  // Expansive outer valley grass horizon (340 x 340 world units)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 340),
    getMat(0x5b744f, { roughness: 1, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(HUB_SIZE * ts * 0.5, -0.52, HUB_SIZE * ts * 0.5);
  ground.receiveShadow = true;
  group.add(ground);

  // Distant rolling hill mounds beyond city walls
  const hillCoords = [
    [-22, 20, 26, 8], [-28, 95, 32, 11], [172, 24, 30, 10], [176, 108, 34, 12],
    [32, -26, 28, 9], [116, -28, 32, 10], [42, 174, 30, 9], [122, 178, 36, 11]
  ];
  for (const [hx, hz, hr, hh] of hillCoords) {
    addCylinder(group, getMat, hx, -0.52 + hh * 0.35, hz, hr * 0.45, hr, hh, 0x4e6744, 12);
  }

  // Aether Canal Basin Water & Embankments
  addBox(group, getMat, 36 * ts, -0.46, 48 * ts, 64 * ts, 0.14, 4.15 * ts, 0x1d6fa3, {
    roughness: 0.18, metalness: 0.25, emissive: 0x0369a1, emissiveIntensity: 0.22
  });
  addBox(group, getMat, 36 * ts, -0.1, 45.92 * ts, 64 * ts, 0.26, 0.35, 0x776e5e);
  addBox(group, getMat, 36 * ts, -0.1, 50.08 * ts, 64 * ts, 0.26, 0.35, 0x776e5e);

  // Three Stone Bridge Parapets & Arch Supports
  for (const b of CANAL_BRIDGES) {
    const leftEdgeX = b.minX * ts + 0.14;
    const rightEdgeX = (b.maxX + 1) * ts - 0.14;
    const midZ = 48 * ts;
    const spanZ = 4 * ts;
    addBox(group, getMat, leftEdgeX, 0.44, midZ, 0.26, 0.88, spanZ, 0x8f8574);
    addBox(group, getMat, rightEdgeX, 0.44, midZ, 0.26, 0.88, spanZ, 0x8f8574);
    for (const pz of [46 * ts + 0.25, 50 * ts - 0.25]) {
      addBox(group, getMat, leftEdgeX, 0.65, pz, 0.48, 1.3, 0.48, 0xa89b84);
      addBox(group, getMat, rightEdgeX, 0.65, pz, 0.48, 1.3, 0.48, 0xa89b84);
      addBox(group, getMat, leftEdgeX, 1.48, pz, 0.32, 0.34, 0.32, 0x38bdf8, {
        emissive: 0x38bdf8, emissiveIntensity: 0.75, roughness: 0.25
      });
      addBox(group, getMat, rightEdgeX, 1.48, pz, 0.32, 0.34, 0.32, 0x38bdf8, {
        emissive: 0x38bdf8, emissiveIntensity: 0.75, roughness: 0.25
      });
    }
  }

  // City Curtain Walls & 4 Corner Bastions
  const wallH = 3.6;
  const wallColor = 0x787064;
  // North curtain (west & east wings)
  addBox(group, getMat, 17.5 * ts, wallH * 0.5, 3.5 * ts, 29 * ts, wallH, ts * 0.92, wallColor);
  addBox(group, getMat, 54.5 * ts, wallH * 0.5, 3.5 * ts, 29 * ts, wallH, ts * 0.92, wallColor);
  // South, West & East curtains
  addBox(group, getMat, 36 * ts, wallH * 0.5, 68.5 * ts, 66 * ts, wallH, ts * 0.92, wallColor);
  addBox(group, getMat, 3.5 * ts, wallH * 0.5, 36 * ts, ts * 0.92, wallH, 64 * ts, wallColor);
  addBox(group, getMat, 68.5 * ts, wallH * 0.5, 36 * ts, ts * 0.92, wallH, 64 * ts, wallColor);

  // Corner Bastion Towers
  for (const [bx, bz] of [
    [5.5 * ts, 5.5 * ts],
    [66.5 * ts, 5.5 * ts],
    [5.5 * ts, 66.5 * ts],
    [66.5 * ts, 66.5 * ts]
  ]) {
    addTower(group, getMat, bx, bz, 0, 2.8, 6.2, 0x82796b, 0x525d6b);
  }

  // North Gate & Expedition Barbican (twin watchtowers + overhead portal arch + barracks/armory)
  addTower(group, getMat, 31 * ts, 6 * ts, 0, 2.9, 7.6, 0x8d8270, 0x7c3b36);
  addTower(group, getMat, 41 * ts, 6 * ts, 0, 2.9, 7.6, 0x8d8270, 0x7c3b36);
  // Gatehouse bridge lintel spanning North Gate (above players)
  addBox(group, getMat, 36 * ts, 5.2, 5.5 * ts, 8.6 * ts, 1.4, 2.4 * ts, 0x6b5f51);
  addBox(group, getMat, 36 * ts, 6.1, 5.5 * ts, 8.8 * ts, 0.4, 2.6 * ts, 0x4f4438);
  // Expedition Portal Arch frame & glowing rune keystone
  addBox(group, getMat, 33.4 * ts, 2.3, 4.8 * ts, 0.65, 4.6, 0.85, 0x475569);
  addBox(group, getMat, 38.6 * ts, 2.3, 4.8 * ts, 0.65, 4.6, 0.85, 0x475569);
  addBox(group, getMat, 36 * ts, 4.45, 4.8 * ts, 5.6 * ts, 0.45, 0.7, 0x0ea5e9, {
    emissive: 0x0ea5e9, emissiveIntensity: 0.7, roughness: 0.25
  });
  addBuilding(group, grid, getMat, { x1: 24, y1: 11, x2: 29, y2: 15 }, { wall: 0x9c8c74, roof: 0x5d4c41 }, { wallH: 3.1 });
  addBuilding(group, grid, getMat, { x1: 42, y1: 11, x2: 47, y2: 15 }, { wall: 0x9c8c74, roof: 0x4b5c69 }, { wallH: 3.1 });

  // Upper Citadel: Grand Guild Hall (South-Central Terrace at elevY = 2.2)
  addBuilding(
    group,
    grid,
    getMat,
    { x1: 29, y1: 60, x2: 42, y2: 65 },
    { wall: 0xc2b398, roof: 0x4a5b6e, trim: 0x7a6852 },
    { baseY: elevY, wallH: 3.7, roofH: 2.6 }
  );
  // Twin Citadel Flanking Spires & Portico Columns + Banners
  addTower(group, getMat, 29.4 * ts, 60.4 * ts, elevY, 1.55, 5.6, 0xb8a88b, 0x7c3b36);
  addTower(group, getMat, 42.6 * ts, 60.4 * ts, elevY, 1.55, 5.6, 0xb8a88b, 0x7c3b36);
  for (const colX of [32.2, 34.4, 37.6, 39.8]) {
    addCylinder(group, getMat, colX * ts, elevY + 1.8, 59.4 * ts, 0.34, 0.42, 3.6, 0xd8cdb8, 10);
  }
  addBox(group, getMat, 36 * ts, elevY + 3.75, 59.4 * ts, 9.2 * ts, 0.5, 1.8, 0x927f64);
  // Guild Emblem & Hanging Banners
  addBox(group, getMat, 36 * ts, elevY + 2.75, 59.1 * ts, 1.9, 1.9, 0.25, 0xf59e0b, {
    emissive: 0xb45309, emissiveIntensity: 0.45, metalness: 0.35, roughness: 0.35
  });
  addBox(group, getMat, 31.2 * ts, elevY + 2.2, 59.85 * ts, 0.9, 2.6, 0.14, 0x991b1b);
  addBox(group, getMat, 40.8 * ts, elevY + 2.2, 59.85 * ts, 0.9, 2.6, 0.14, 0x991b1b);
  // Courtyard Brazier Pillars
  for (const [bx, bz] of [[27.5 * ts, 55 * ts], [44.5 * ts, 55 * ts]]) {
    addBox(group, getMat, bx, elevY + 0.65, bz, 1.3, 1.3, 1.3, 0x7a6c5a);
    addCylinder(group, getMat, bx, elevY + 1.48, bz, 0.55, 0.32, 0.4, 0xf97316, 8, {
      emissive: 0xea580c, emissiveIntensity: 0.85, roughness: 0.3
    });
  }

  // Grand Plaza Monumental Aether Fountain (center at x=35..36, y=32..33 -> center 36*ts, 33*ts)
  const fX = 36 * ts;
  const fZ = 33 * ts;
  addCylinder(group, getMat, fX, 0.35, fZ, 1.88, 2.02, 0.7, 0x9e917a, 24);
  addCylinder(group, getMat, fX, 0.76, fZ, 1.66, 1.66, 0.14, 0x38bdf8, 24, {
    emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.2, metalness: 0.2
  });
  addCylinder(group, getMat, fX, 1.45, fZ, 0.65, 0.88, 1.4, 0xb8aa90, 14);
  addCylinder(group, getMat, fX, 2.2, fZ, 1.25, 1.0, 0.24, 0x9e917a, 18);
  addCylinder(group, getMat, fX, 2.34, fZ, 1.04, 1.04, 0.1, 0x38bdf8, 18, {
    emissive: 0x0ea5e9, emissiveIntensity: 0.5, roughness: 0.2
  });
  addCone(group, getMat, fX, 3.25, fZ, 0.55, 1.65, 0x7dd3fc, 6, 0, {
    emissive: 0x0ea5e9, emissiveIntensity: 0.65, roughness: 0.15, metalness: 0.25
  });

  // Contract Notice Pavilion (x=35..36, y=41 -> center 36*ts, 41.5*ts)
  const cX = 36 * ts;
  const cZ = 41.5 * ts;
  addBox(group, getMat, cX, 0.95, cZ, 3.2, 1.9, 0.42, 0x62472f);
  addBox(group, getMat, cX, 1.22, cZ - 0.22, 2.6, 1.15, 0.12, 0xd8b878);
  addBox(group, getMat, cX, 2.2, cZ, 3.8, 0.28, 1.45, 0x854333);

  // West Forge & Training Quarter
  addBuilding(group, grid, getMat, { x1: 6, y1: 29, x2: 12, y2: 36 }, { wall: 0x957a5c, roof: 0x6f4335 }, { wallH: 3.4, chimney: true });
  addBuilding(group, grid, getMat, { x1: 6, y1: 38, x2: 11, y2: 41 }, { wall: 0xa69274, roof: 0x5c4f42 }, { wallH: 2.7 });
  // Outdoor Smelter Forge Hearth + Glowing Coal + Anvil on (13, 31)
  addBox(group, getMat, 13.5 * ts, 0.65, 31.5 * ts, 1.6, 1.3, 1.4, 0x52525b);
  addBox(group, getMat, 13.5 * ts, 1.36, 31.5 * ts, 0.9, 0.2, 0.85, 0xf97316, {
    emissive: 0xea580c, emissiveIntensity: 0.9, roughness: 0.35
  });
  addBox(group, getMat, 13.5 * ts, 0.48, 33.1 * ts, 0.72, 0.56, 0.48, 0x334155, { metalness: 0.65, roughness: 0.35 });
  // Sparring Pit Timber Fence & Training Dummies + Weapon Rack
  addBox(group, getMat, 7.5 * ts, 1.0, 21.5 * ts, 0.45, 2.0, 5.2, 0x694c32);
  for (const dy of [19.5, 23.5]) {
    addCylinder(group, getMat, 10.5 * ts, 0.95, dy * ts, 0.24, 0.28, 1.9, 0x8b6742, 8);
    addBox(group, getMat, 10.5 * ts, 1.45, dy * ts, 1.45, 0.24, 0.24, 0x8b6742);
    addCylinder(group, getMat, 10.5 * ts, 1.85, dy * ts, 0.3, 0.3, 0.48, 0xcab286, 8);
  }

  // East Infirmary & Botanical Sanctuary
  addBuilding(group, grid, getMat, { x1: 59, y1: 29, x2: 65, y2: 36 }, { wall: 0xc2b8a3, roof: 0x487664 }, { wallH: 3.3 });
  addBox(group, getMat, 58.9 * ts, 2.2, 33 * ts, 0.24, 1.25, 0.45, 0x34d399, {
    emissive: 0x10b981, emissiveIntensity: 0.6, roughness: 0.25
  });
  addBuilding(group, grid, getMat, { x1: 60, y1: 38, x2: 65, y2: 41 }, { wall: 0xb8af9a, roof: 0x546e5f }, { wallH: 2.7 });
  // Sanctuary Reflecting Pond (x=58..62, y=18..22)
  addBox(group, getMat, 60.5 * ts, -0.34, 20.5 * ts, 5 * ts, 0.14, 5 * ts, 0x0ea5e9, {
    roughness: 0.18, metalness: 0.25, emissive: 0x0369a1, emissiveIntensity: 0.25
  });
  // Sanctuary Stone Gazebo (x=52..53, y=18..19)
  addCylinder(group, getMat, 53 * ts, 0.25, 19 * ts, 2.0, 2.2, 0.5, 0xb8aa90, 8);
  for (const gx of [52.2, 53.8]) {
    for (const gz of [18.2, 19.8]) {
      addCylinder(group, getMat, gx * ts, 1.7, gz * ts, 0.18, 0.22, 2.5, 0xd4c8b0, 8);
    }
  }
  addCone(group, getMat, 53 * ts, 3.6, 19 * ts, 2.55, 1.8, 0x487664, 8, Math.PI / 8);

  // South-West Canal Bazaar
  addBuilding(group, grid, getMat, { x1: 6, y1: 59, x2: 12, y2: 65 }, { wall: 0xa27e5d, roof: 0x7b4236 }, { wallH: 3.4, chimney: true });
  addBuilding(group, grid, getMat, { x1: 6, y1: 52, x2: 10, y2: 56 }, { wall: 0xbaa88b, roof: 0x4b6375 }, { wallH: 2.9 });
  addMarketStall(group, grid, getMat, 12, 53, 13, 54, 0xa84336);
  addMarketStall(group, grid, getMat, 12, 57, 13, 58, 0x2f7d6e);
  addMarketStall(group, grid, getMat, 20, 53, 21, 54, 0xb58638);
  addMarketStall(group, grid, getMat, 20, 57, 21, 58, 0x456990);
  addMarketStall(group, grid, getMat, 20, 61, 21, 62, 0x85537c);
  addMarketStall(group, grid, getMat, 14, 62, 15, 63, 0xa84336);

  // South-East Arcane Academy & Observatory Dais
  addBuilding(group, grid, getMat, { x1: 61, y1: 54, x2: 66, y2: 65 }, { wall: 0xa7b0c2, roof: 0x3b4e73 }, { wallH: 3.9, roofH: 3.2 });
  addTower(group, getMat, 64 * ts, 59.5 * ts, 3.8, 1.9, 6.2, 0x9aa4b8, 0x2e456e);
  addBuilding(group, grid, getMat, { x1: 51, y1: 63, x2: 58, y2: 66 }, { wall: 0xb0b8c9, roof: 0x435675 }, { wallH: 3.0 });
  // Astral Observatory Armillary Astrolabe (x=55..56, y=57..58 on Dais at elevY = 2.2)
  const astroX = 56 * ts;
  const astroZ = 58 * ts;
  addCylinder(group, getMat, astroX, elevY + 0.55, astroZ, 1.5, 1.85, 1.1, 0x64748b, 12);
  addCylinder(group, getMat, astroX, elevY + 1.9, astroZ, 0.24, 0.36, 1.6, 0x94a3b8, 8);
  const ringMat = getMat(0xfbbf24, { metalness: 0.72, roughness: 0.28 });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.1, 8, 28), ringMat);
  ring1.position.set(astroX, elevY + 3.05, astroZ);
  ring1.rotation.x = Math.PI / 5;
  group.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 8, 28), ringMat);
  ring2.position.set(astroX, elevY + 3.05, astroZ);
  ring2.rotation.y = Math.PI / 3;
  ring2.rotation.z = Math.PI / 6;
  group.add(ring2);
  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    getMat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.85, roughness: 0.15, metalness: 0.25 })
  );
  orb.position.set(astroX, elevY + 3.05, astroZ);
  group.add(orb);

  // 7. Instanced Trees, Streetlamps & Battlements (fast draw calls across the 72x72 city)
  const treeCoords = [
    // Botanical Sanctuary Park
    [49.5, 16.5, 1.1], [50.2, 22.8, 1.0], [56.2, 16.5, 1.2], [56.5, 22.5, 0.95],
    [64.5, 16.5, 1.15], [64.8, 23.2, 1.05], [49.8, 26.8, 0.9], [65.2, 27.2, 0.95],
    // Grand Plaza perimeter & Boulevards
    [25.5, 22.5, 0.95], [46.5, 22.5, 0.95], [25.5, 42.5, 0.95], [46.5, 42.5, 0.95],
    // Forge & Bazaar accents
    [13.5, 42.5, 0.9], [22.2, 51.5, 0.85], [5.5, 50.8, 0.9], [49.2, 51.5, 0.85],
    // Outer countryside tree ring around city walls
    [-4, 18, 1.3], [-6, 48, 1.4], [-5, 86, 1.3], [-4, 124, 1.25],
    [148, 22, 1.35], [150, 62, 1.4], [148, 102, 1.25], [149, 134, 1.3],
    [28, -5, 1.35], [114, -5, 1.3], [32, 149, 1.3], [116, 149, 1.35]
  ];
  const trunkTransforms = [];
  const crownTransforms = [];
  const crownColors = [];
  const leafPalette = [0x4c7c48, 0x5c8b52, 0x3f6e42, 0x6b9657];
  treeCoords.forEach(([gx, gy, sc], i) => {
    const isWorld = gx < 0 || gy < 0 || gx > HUB_SIZE || gy > HUB_SIZE;
    const wx = isWorld ? gx : gx * ts;
    const wz = isWorld ? gy : gy * ts;
    const groundOffset = isWorld ? -0.52 : 0;
    trunkTransforms.push({ x: wx, y: groundOffset + 1.05 * sc, z: wz, sx: sc, sy: sc, sz: sc });
    crownTransforms.push({ x: wx, y: groundOffset + 2.75 * sc, z: wz, sx: sc, sy: sc, sz: sc });
    crownColors.push(leafPalette[i % leafPalette.length]);
  });
  buildInstancedBatch(
    group,
    new THREE.CylinderGeometry(0.24, 0.34, 2.1, 7),
    getMat(0x5e442f, { roughness: 0.9 }),
    trunkTransforms
  );
  buildInstancedBatch(
    group,
    new THREE.DodecahedronGeometry(1.35, 0),
    getMat(0xffffff, { roughness: 0.85 }),
    crownTransforms,
    crownColors
  );

  // Streetlamps along Grand Spine, Bridges, Plaza & Districts
  const lampTiles = [
    [33.3, 18.5, 0], [38.7, 18.5, 0],
    [33.3, 25.5, 0], [38.7, 25.5, 0],
    [27.5, 31.2, 0], [44.5, 31.2, 0],
    [33.3, 44.5, 0], [38.7, 44.5, 0],
    [14.5, 44.5, 0], [19.5, 44.5, 0],
    [52.5, 44.5, 0], [57.5, 44.5, 0],
    [27.2, 58.8, elevY], [44.8, 58.8, elevY],
    [14.5, 58.5, 0], [51.5, 59.5, elevY]
  ];
  const postTransforms = lampTiles.map(([gx, gy, baseY]) => ({ x: gx * ts, y: baseY + 1.55, z: gy * ts }));
  const globeTransforms = lampTiles.map(([gx, gy, baseY]) => ({ x: gx * ts, y: baseY + 3.22, z: gy * ts }));
  buildInstancedBatch(group, new THREE.CylinderGeometry(0.09, 0.14, 3.1, 6), getMat(0x3f4654, { metalness: 0.4 }), postTransforms);
  buildInstancedBatch(
    group,
    new THREE.BoxGeometry(0.42, 0.48, 0.42),
    getMat(0xfde68a, { emissive: 0xf59e0b, emissiveIntensity: 0.9, roughness: 0.2 }),
    globeTransforms
  );

  // Battlement Crenellations along Curtain Walls
  const merlons = [];
  for (let x = 8; x <= 64; x += 2) {
    if (x < 32 || x > 39) merlons.push({ x: (x + 0.5) * ts, y: wallH + 0.45, z: 3.3 * ts });
    merlons.push({ x: (x + 0.5) * ts, y: wallH + 0.45, z: 68.7 * ts });
  }
  for (let y = 8; y <= 64; y += 2) {
    merlons.push({ x: 3.3 * ts, y: wallH + 0.45, z: (y + 0.5) * ts });
    merlons.push({ x: 68.7 * ts, y: wallH + 0.45, z: (y + 0.5) * ts });
  }
  buildInstancedBatch(group, new THREE.BoxGeometry(1.15, 0.9, 0.72), getMat(0x887f72), merlons);

  // 8. Interactive Stations & Spawn Formation
  const stations = [
    { id: 'guild', shortLabel: 'Guild', code: 'G', title: 'Guild Hall · Squad', cell: { x: 35, y: 54 }, color: 0xfacc15, action: 'squad' },
    { id: 'contracts', shortLabel: 'Contracts', code: 'C', title: 'Contract Board · Missions', cell: { x: 35, y: 39 }, color: 0xf59e0b, action: 'missions' },
    { id: 'workshop', shortLabel: 'Forge', code: 'F', title: 'Grand Forge · Armory', cell: { x: 14, y: 33 }, color: 0xfb923c, action: 'armory' },
    { id: 'training', shortLabel: 'Training', code: 'T', title: 'Training Yard · Damage Lab', cell: { x: 14, y: 21 }, color: 0xc084fc, action: 'damage_lab' },
    { id: 'infirmary', shortLabel: 'Infirmary', code: 'I', title: 'Infirmary · Squad Status', cell: { x: 57, y: 33 }, color: 0x34d399, action: 'squad' },
    { id: 'market', shortLabel: 'Bazaar', code: 'B', title: 'Grand Bazaar · Research', cell: { x: 16, y: 55 }, color: 0x38bdf8, action: 'research' },
    { id: 'observatory', shortLabel: 'Academy', code: 'A', title: 'Arcane Observatory · Research', cell: { x: 52, y: 57 }, color: 0x60a5fa, action: 'research' },
    { id: 'gate', shortLabel: 'North Gate', code: 'N', title: 'North Gate · Deploy', cell: { x: 35, y: 10 }, color: 0xef4444, action: 'missions' }
  ];

  for (const station of stations) addStationMarker(group, grid, station);

  return {
    width: HUB_SIZE,
    height: HUB_SIZE,
    bounds: TOWN_BOUNDS,
    districts: DISTRICTS,
    spawnCells: [
      { x: 35, y: 54 },
      { x: 34, y: 54 },
      { x: 36, y: 54 },
      { x: 35, y: 55 }
    ],
    stations
  };
}
