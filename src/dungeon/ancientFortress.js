import * as THREE from 'three';
import { CoverType } from '../battle/gridManager.js';
import { STOREY_HEIGHT } from './navigation/surfaceRegistry.js';

function createSurfaceDeck(grid, surface, colorHex, edgeHex) {
  const { x, y, w, h } = surface.bounds;
  const ts = grid.tileSize;
  const deckMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.78,
    metalness: 0.16
  });
  const deckGeo = new THREE.BoxGeometry(w * ts, 0.28, h * ts);
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set((x + w * 0.5) * ts, surface.worldY - 0.14, (y + h * 0.5) * ts);
  deck.receiveShadow = true;
  deck.castShadow = surface.elevation > 0;
  deck.userData = { surfaceId: surface.id };
  grid.walkableMeshes.push(deck);
  grid.geometryGroup.add(deck);

  const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w * ts, 0.3, h * ts));
  const edgeMat = new THREE.LineBasicMaterial({ color: edgeHex, transparent: true, opacity: 0.55 });
  const wire = new THREE.LineSegments(edgeGeo, edgeMat);
  wire.position.copy(deck.position);
  grid.geometryGroup.add(wire);

  surface.mesh = deck;
  surface.material = deckMat;
}

function createSlopedConnectorVisual(grid, x1, y1, wy1, x2, y2, wy2, widthTiles, colorHex) {
  const ts = grid.tileSize;
  const p1 = new THREE.Vector3((x1 + 0.5) * ts, wy1, (y1 + 0.5) * ts);
  const p2 = new THREE.Vector3((x2 + 0.5) * ts, wy2, (y2 + 0.5) * ts);
  const mid = p1.clone().lerp(p2, 0.5);
  const len = p1.distanceTo(p2) + ts * 0.4;
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.72, metalness: 0.18 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(widthTiles * ts * 0.92, 0.22, len), mat);
  mesh.position.copy(mid);
  mesh.lookAt(p2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  grid.geometryGroup.add(mesh);
}

export function buildAncientFortress(grid) {
  const W = 28;
  const H = 28;
  grid.initialize(W, H);

  // Mark entire base surface_0 as void outside Entrance Hall & East Terrace
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) {
      grid.cells[x][y].isVoid = true;
      grid.cells[x][y].cover = CoverType.NONE;
    }
  }

  // 1. Entrance Hall (x: 2..13, y: 18..25, elevation: 0) & East Terrace (x: 16..25, y: 18..25, elevation: 0)
  for (let x = 2; x <= 13; x++) {
    for (let y = 18; y <= 25; y++) {
      grid.cells[x][y].isVoid = false;
      grid.cells[x][y].roomId = 0;
    }
  }
  for (let x = 16; x <= 25; x++) {
    for (let y = 18; y <= 25; y++) {
      grid.cells[x][y].isVoid = false;
      grid.cells[x][y].roomId = 0;
    }
  }
  // Connect Entrance Hall <-> East Terrace via lower walkway (y: 21..23)
  for (let x = 14; x <= 15; x++) {
    for (let y = 21; y <= 23; y++) {
      grid.cells[x][y].isVoid = false;
      grid.cells[x][y].roomId = 0;
    }
  }
  grid.cells[6][21].cover = CoverType.HALF;
  grid.cells[10][21].cover = CoverType.HALF;
  grid.cells[19][21].cover = CoverType.FULL;

  grid.buildThemedFloor('cliffside');

  const reg = grid.surfaceRegistry;

  const populateSurfaceRect = (id, roomId, elevation, bounds, surfaceType, colorHex, edgeHex) => {
    const worldY = elevation * STOREY_HEIGHT;
    const surf = reg.registerSurface({ id, roomId, elevation, worldY, bounds, surfaceType });
    for (let x = bounds.x; x < bounds.x + bounds.w; x++) {
      for (let y = bounds.y; y < bounds.y + bounds.h; y++) {
        reg.setSurfaceCell(id, x, y, {
          x, y,
          cover: CoverType.NONE,
          occupant: null,
          elevation,
          worldY,
          isStair: false,
          isVoid: false,
          visibility: 2,
          roomId
        });
      }
    }
    createSurfaceDeck(grid, surf, colorHex, edgeHex);
    return surf;
  };

  // 2. Sunken Courtyard (elevation: -1, x: 4..23, y: 4..16)
  populateSurfaceRect(
    'courtyard_low', 1, -1,
    { x: 4, y: 4, w: 20, h: 13 },
    'sunken', 0x263244, 0x38bdf8
  );
  reg.getCell(9, 10, 'courtyard_low').cover = CoverType.FULL;
  reg.getCell(17, 10, 'courtyard_low').cover = CoverType.FULL;
  reg.getCell(13, 8, 'courtyard_low').cover = CoverType.HALF;
  reg.getCell(13, 12, 'courtyard_low').cover = CoverType.HALF;

  // Ramp: Entrance Hall (0) <-> ramp_courtyard (-0.5) <-> Sunken Courtyard (-1)
  const rampSurf = reg.registerSurface({
    id: 'ramp_courtyard', roomId: 1, elevation: -0.5, worldY: -0.5 * STOREY_HEIGHT,
    bounds: { x: 7, y: 17, w: 3, h: 1 }, surfaceType: 'ramp'
  });
  for (let rx = 7; rx <= 9; rx++) {
    reg.setSurfaceCell('ramp_courtyard', rx, 17, {
      x: rx, y: 17, cover: CoverType.NONE, occupant: null,
      elevation: -0.5, worldY: -0.5 * STOREY_HEIGHT, isStair: false, isVoid: false, visibility: 2, roomId: 1
    });
    reg.registerConnector({
      id: `ramp_a_${rx}`, type: 'ramp',
      fromSurfaceId: 'surface_0', toSurfaceId: 'ramp_courtyard',
      fromCell: { x: rx, y: 18 }, toCell: { x: rx, y: 17 }, bidirectional: true, cost: 1
    });
    reg.registerConnector({
      id: `ramp_b_${rx}`, type: 'ramp',
      fromSurfaceId: 'ramp_courtyard', toSurfaceId: 'courtyard_low',
      fromCell: { x: rx, y: 17 }, toCell: { x: rx, y: 16 }, bidirectional: true, cost: 1
    });
  }
  createSlopedConnectorVisual(grid, 8, 18, 0, 8, 16, -STOREY_HEIGHT, 3, 0x3b495e);

  // 3. Grand Gallery Balcony (elevation: +2, x: 4..13, y: 6..15) — overlaps courtyard_low in XZ!
  populateSurfaceRect(
    'gallery_balcony', 2, 2,
    { x: 4, y: 6, w: 10, h: 10 },
    'balcony', 0x3b354d, 0xc084fc
  );
  reg.getCell(13, 7, 'gallery_balcony').cover = CoverType.HALF;
  reg.getCell(13, 13, 'gallery_balcony').cover = CoverType.HALF;

  // Staircase: Entrance Hall (0) <-> stair_gallery (+0.67 / +1.33) <-> Grand Gallery (+2)
  reg.registerSurface({
    id: 'stair_gallery', roomId: 2, elevation: 1, worldY: STOREY_HEIGHT,
    bounds: { x: 4, y: 16, w: 2, h: 2 }, surfaceType: 'ramp'
  });
  for (let sx = 4; sx <= 5; sx++) {
    reg.setSurfaceCell('stair_gallery', sx, 17, {
      x: sx, y: 17, cover: CoverType.NONE, occupant: null,
      elevation: 0.67, worldY: 0.67 * STOREY_HEIGHT, isStair: false, isVoid: false, visibility: 2, roomId: 2
    });
    reg.setSurfaceCell('stair_gallery', sx, 16, {
      x: sx, y: 16, cover: CoverType.NONE, occupant: null,
      elevation: 1.33, worldY: 1.33 * STOREY_HEIGHT, isStair: false, isVoid: false, visibility: 2, roomId: 2
    });
    reg.registerConnector({
      id: `stair_gal_a_${sx}`, type: 'stair',
      fromSurfaceId: 'surface_0', toSurfaceId: 'stair_gallery',
      fromCell: { x: sx, y: 18 }, toCell: { x: sx, y: 17 }, bidirectional: true, cost: 1
    });
    reg.registerConnector({
      id: `stair_gal_b_${sx}`, type: 'stair',
      fromSurfaceId: 'stair_gallery', toSurfaceId: 'gallery_balcony',
      fromCell: { x: sx, y: 16 }, toCell: { x: sx, y: 15 }, bidirectional: true, cost: 1
    });
  }
  createSlopedConnectorVisual(grid, 4.5, 18, 0, 4.5, 15, 2 * STOREY_HEIGHT, 2, 0x52496b);

  // 4. Suspended Bridge (elevation: +2, x: 14..18, y: 9..11) — overlaps courtyard_low in XZ!
  populateSurfaceRect(
    'suspended_bridge', 3, 2,
    { x: 14, y: 9, w: 5, h: 3 },
    'bridge', 0x475569, 0xf59e0b
  );
  for (let by = 9; by <= 11; by++) {
    reg.registerConnector({
      id: `bridge_w_${by}`,
      type: 'bridge',
      fromSurfaceId: 'gallery_balcony',
      toSurfaceId: 'suspended_bridge',
      fromCell: { x: 13, y: by },
      toCell: { x: 14, y: by },
      bidirectional: true,
      cost: 1
    });
  }

  // 5. Watchtower (elevation: +3, x: 19..25, y: 7..14)
  populateSurfaceRect(
    'watchtower', 4, 3,
    { x: 19, y: 7, w: 7, h: 8 },
    'platform', 0x3f334a, 0xf43f5e
  );
  for (let by = 9; by <= 11; by++) {
    reg.registerConnector({
      id: `bridge_e_${by}`,
      type: 'stair',
      fromSurfaceId: 'suspended_bridge',
      toSurfaceId: 'watchtower',
      fromCell: { x: 18, y: by },
      toCell: { x: 19, y: by },
      bidirectional: true,
      cost: 1
    });
  }
  createSlopedConnectorVisual(grid, 18, 10, 2 * STOREY_HEIGHT, 19, 10, 3 * STOREY_HEIGHT, 3, 0x5b466b);

  // Support columns anchoring elevated decks to courtyard_low (-2.2)
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x262936, roughness: 0.85, metalness: 0.15 });
  const pillarCoords = [
    { x: 4.3, y: 6.3, topY: 2 * STOREY_HEIGHT },
    { x: 13.7, y: 6.3, topY: 2 * STOREY_HEIGHT },
    { x: 13.7, y: 15.7, topY: 2 * STOREY_HEIGHT },
    { x: 19.3, y: 7.3, topY: 3 * STOREY_HEIGHT },
    { x: 25.7, y: 7.3, topY: 3 * STOREY_HEIGHT },
    { x: 25.7, y: 14.7, topY: 3 * STOREY_HEIGHT }
  ];
  const baseBottom = -STOREY_HEIGHT;
  for (const pc of pillarCoords) {
    const h = pc.topY - baseBottom - 0.25;
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, h, 0.65), pillarMat);
    col.position.set(pc.x * grid.tileSize, baseBottom + h * 0.5, pc.y * grid.tileSize);
    col.castShadow = true;
    col.receiveShadow = true;
    grid.geometryGroup.add(col);
  }

  // One-way Drop Ledge from Watchtower (+3) down to East Terrace (0) + glowing ledge markers
  const dropMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  const dropGeo = new THREE.PlaneGeometry(grid.tileSize * 0.72, 0.35);
  for (let dx = 21; dx <= 22; dx++) {
    reg.registerConnector({
      id: `drop_wt_${dx}`,
      type: 'drop',
      fromSurfaceId: 'watchtower',
      toSurfaceId: 'surface_0',
      fromCell: { x: dx, y: 14 },
      toCell: { x: dx, y: 18 },
      bidirectional: false,
      cost: 1
    });
    const marker = new THREE.Mesh(dropGeo, dropMat);
    marker.rotation.x = -Math.PI / 2;
    marker.position.copy(grid.gridToWorld(dx, 14, 0.06, 'watchtower'));
    marker.position.z += grid.tileSize * 0.35;
    grid.geometryGroup.add(marker);
  }

  // Spawn visual props for Watchtower Relic Altar & rebuild cover instances for all surfaces
  const altarPos = grid.gridToWorld(22, 10, 0, 'watchtower');
  grid.spawnRelicAltarProp(altarPos.x, altarPos.z, altarPos.y);
  grid._rebuildCoverInstances();

  return {
    playerSpawns: [
      { x: 8, y: 22, surfaceId: 'surface_0' },
      { x: 7, y: 23, surfaceId: 'surface_0' },
      { x: 9, y: 23, surfaceId: 'surface_0' },
      { x: 8, y: 24, surfaceId: 'surface_0' }
    ],
    pods: [
      {
        id: 0,
        roomId: 1,
        role: 'COMBAT',
        waypoints: [
          { x: 11, y: 7, surfaceId: 'courtyard_low' },
          { x: 16, y: 7, surfaceId: 'courtyard_low' },
          { x: 16, y: 13, surfaceId: 'courtyard_low' },
          { x: 11, y: 13, surfaceId: 'courtyard_low' }
        ],
        spawns: [
          { x: 13, y: 10, surfaceId: 'courtyard_low' },
          { x: 14, y: 11, surfaceId: 'courtyard_low' },
          { x: 12, y: 11, surfaceId: 'courtyard_low' }
        ]
      },
      {
        id: 1,
        roomId: 2,
        role: 'ANTECHAMBER',
        waypoints: [
          { x: 8, y: 8, surfaceId: 'gallery_balcony' },
          { x: 11, y: 8, surfaceId: 'gallery_balcony' },
          { x: 11, y: 12, surfaceId: 'gallery_balcony' }
        ],
        spawns: [
          { x: 10, y: 10, surfaceId: 'gallery_balcony' },
          { x: 9, y: 11, surfaceId: 'gallery_balcony' }
        ]
      }
    ]
  };
}
