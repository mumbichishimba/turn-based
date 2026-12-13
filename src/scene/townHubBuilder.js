import * as THREE from 'three';
import { stampRoomIntoWorld } from '../dungeon/showcaseRooms.js';

export const HUB_SIZE = 120;
export const TOWN_BOUNDS = { minX: -58, maxX: 58, minZ: -58, maxZ: 58 };

export const VERIDIAN_DISTRICTS = [
  {
    id: 'plaza',
    name: 'FOUNTAIN PLAZA',
    subtitle: 'VERIDIAN HAVEN',
    bounds: { minX: -22, maxX: 22, minZ: -22, maxZ: 22 }
  },
  {
    id: 'guild',
    name: 'HUNTERS GUILD',
    subtitle: 'NORTH-EAST CITADEL',
    bounds: { minX: 6, maxX: 34, minZ: -44, maxZ: -18 }
  },
  {
    id: 'forge',
    name: 'BLACKSMITH FORGE',
    subtitle: 'ARMORY & ANVIL',
    bounds: { minX: 22, maxX: 56, minZ: -22, maxZ: 4 }
  },
  {
    id: 'training',
    name: 'TRAINING YARD',
    subtitle: 'SPARRING COMMONS',
    bounds: { minX: -56, maxX: -12, minZ: -34, maxZ: -6 }
  },
  {
    id: 'bazaar',
    name: 'PLAZA BAZAAR',
    subtitle: 'MERCHANT STALLS',
    bounds: { minX: -28, maxX: -4, minZ: 4, maxZ: 34 }
  },
  {
    id: 'sanctuary',
    name: 'BOTANICAL SANCTUARY',
    subtitle: 'INFIRMARY LAWN',
    bounds: { minX: 12, maxX: 56, minZ: 4, maxZ: 38 }
  },
  {
    id: 'observatory',
    name: 'ARCANE COMMONS',
    subtitle: 'SCHOLARS COURT',
    bounds: { minX: -36, maxX: -6, minZ: -56, maxZ: -20 }
  },
  {
    id: 'gate',
    name: 'NORTH EXPEDITION GATE',
    subtitle: 'DIVE THRESHOLD',
    bounds: { minX: -12, maxX: 12, minZ: -58, maxZ: -26 }
  }
];

export const TOWN_DISTRICTS = VERIDIAN_DISTRICTS;

export const VERIDIAN_STATION_SPECS = [
  { id: 'guild', shortLabel: 'Guild', code: 'G', title: 'Hunters\' Guild · Squad', pos: { x: 18, y: 0.2, z: -21 }, color: 0xfacc15, action: 'squad' },
  { id: 'contracts', shortLabel: 'Contracts', code: 'C', title: 'Contract Board · Missions', pos: { x: 0, y: 0.2, z: 9 }, color: 0xf59e0b, action: 'missions' },
  { id: 'workshop', shortLabel: 'Forge', code: 'F', title: 'Blacksmith Forge · Armory', pos: { x: 26, y: 0.2, z: -6 }, color: 0xfb923c, action: 'armory' },
  { id: 'training', shortLabel: 'Training', code: 'T', title: 'Training Yard · Damage Lab', pos: { x: -22, y: 0.2, z: -14 }, color: 0xc084fc, action: 'damage_lab' },
  { id: 'infirmary', shortLabel: 'Infirmary', code: 'I', title: 'Infirmary · Squad Status', pos: { x: 22, y: 0.2, z: 12 }, color: 0x34d399, action: 'squad' },
  { id: 'market', shortLabel: 'Bazaar', code: 'B', title: 'Grand Bazaar · Research', pos: { x: -10, y: 0.2, z: 10 }, color: 0x38bdf8, action: 'research' },
  { id: 'observatory', shortLabel: 'Academy', code: 'A', title: 'Arcane Commons · Research', pos: { x: -14, y: 0.2, z: -26 }, color: 0x60a5fa, action: 'research' },
  { id: 'gate', shortLabel: 'North Gate', code: 'N', title: 'North Gate · Deploy', pos: { x: 0, y: 0.2, z: -48 }, color: 0xef4444, action: 'missions' }
];

const RAW_SPAWNS = [
  { x: 0, y: 0.2, z: 15 },
  { x: -2.6, y: 0.2, z: 17.2 },
  { x: 2.6, y: 0.2, z: 17.2 },
  { x: 0, y: 0.2, z: 19.2 }
];

function createStationBeacon(world, station) {
  const grp = new THREE.Group();
  grp.position.set(station.pos.x, station.pos.y, station.pos.z);

  const ringGeo = new THREE.RingGeometry(1.15, 1.48, 28);
  const ringMat = new THREE.MeshBasicMaterial({
    color: station.color,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  grp.add(ring);

  const plinthMat = world.pbr?.mats?.trim || new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.9, 10), plinthMat);
  plinth.position.y = 0.45;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  grp.add(plinth);

  const gem = new THREE.Mesh(
    world.sharedGeos.beaconGem,
    new THREE.MeshBasicMaterial({ color: station.color })
  );
  gem.position.y = 1.65;
  grp.add(gem);
  world.animatedBeacons.push(gem);

  if (station.id === 'contracts' || station.id === 'gate' || station.id === 'guild' || station.id === 'workshop') {
    world.addLightAnchor(station.pos.x, station.pos.y + 2.2, station.pos.z, station.color, 1.15, 16);
  }

  world.geometryGroup.add(grp);
  return grp;
}

export function buildTownHub(world, options = {}) {
  if (!world || !world.isNavWorld3D) {
    throw new Error('buildTownHub now requires a pure gridless NavWorld3D instance.');
  }

  world.reset();
  world.pbr.rebuildTextures(options.pbrTheme || 'classic', options.seed ?? 101);

  const room = stampRoomIntoWorld(world, 'room08', 0, 0, 0, 0, { isStamp: false });
  room.role = 'HUB';
  room.discovered = true;
  world.rooms.push(room);
  world.roomById.set(0, room);

  world.worldBounds = { minX: -62, maxX: 62, minZ: -62, maxZ: 62 };
  world.portals = room.portals.map((p) => ({ ...p }));
  world.setFogEnabled(false);

  // Build 3D NavGraph across cobblestone avenues, Fountain Plaza, and open grass courtyards
  world.buildNavGraph(3.0);
  world.buildCoverAnchors();

  const snapWalkable = (pt) => {
    const samp = world.sampleWalkableSurface(pt.x, pt.z, pt.y ?? 0.2, 2.0);
    const nIdx = world.findNearestNavNode({ x: pt.x, y: samp?.y ?? pt.y ?? 0.2, z: pt.z }, { requireReachable: true });
    if (nIdx >= 0 && Math.hypot(world.nodes[nIdx].x - pt.x, world.nodes[nIdx].z - pt.z) <= 4.5) {
      const n = world.nodes[nIdx];
      return { x: n.x, y: n.y, z: n.z };
    }
    return { x: pt.x, y: samp ? samp.y : (pt.y ?? 0.2), z: pt.z };
  };

  const spawnPoints = RAW_SPAWNS.map(snapWalkable);
  const spawnCells = spawnPoints.map((p) => {
    const g = world.worldToGrid(p);
    return { x: g.x, y: g.y, worldPos: { ...p } };
  });

  const stations = VERIDIAN_STATION_SPECS.map((spec) => {
    const snappedPos = snapWalkable(spec.pos);
    const gridCompat = world.worldToGrid(snappedPos);
    const station = {
      ...spec,
      pos: snappedPos,
      cell: { x: gridCompat.x, y: gridCompat.y }
    };
    station.mesh = createStationBeacon(world, station);
    return station;
  });

  world.pbr.applyWorldSpaceUVs(world.geometryGroup, world.sharedGeos.box);

  const districtsWithCompat = VERIDIAN_DISTRICTS.map((d) => {
    const gMin = world.worldToGrid({ x: d.bounds.minX, z: d.bounds.minZ });
    const gMax = world.worldToGrid({ x: d.bounds.maxX, z: d.bounds.maxZ });
    return {
      ...d,
      rect: { x1: gMin.x, y1: gMin.y, x2: gMax.x, y2: gMax.y }
    };
  });

  return {
    isVeridianHaven: true,
    isShowcaseFloor: true,
    width: HUB_SIZE,
    height: HUB_SIZE,
    bounds: TOWN_BOUNDS,
    worldBounds: { ...world.worldBounds },
    rooms: [room],
    districts: districtsWithCompat,
    spawnPoints,
    spawnCells,
    stations,
    navCoveragePct: world.coveragePct,
    navNodeCount: world.nodes.length
  };
}
