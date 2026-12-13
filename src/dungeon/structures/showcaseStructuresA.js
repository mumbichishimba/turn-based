import * as THREE from 'three';
import { CoverType } from '../../battle/gridManager.js';

function addMeshProp(ctx, mesh, surfaceId, lx, ly, yOffset = 0, castShadow = true) {
  const wp = ctx.toWorld(lx, ly, yOffset, surfaceId);
  mesh.position.copy(wp);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  ctx.grid.geometryGroup.add(mesh);
  return mesh;
}

// ============================================================================
// 1. GRAND THRONE SANCTUM
// ============================================================================
export const GRAND_THRONE_SANCTUM_DESCRIPTOR = {
  id: 'grand_throne_sanctum',
  name: 'Grand Throne Sanctum',
  shortName: 'Throne Sanctum',
  biome: 'sanctum',
  stories: 2,
  desc: 'Subterranean rift-laced cathedral sanctum with violet ceremonial runner carpet, twin crystal reservoirs, fallen colossus pillar cover, honorary crypt wings, and raised northern Throne Dais (+3m).',
  build(ctx) {
    // Subterranean chasm flanks leaving a dramatic central cruciform hall
    ctx.fillGroundRect(2, 2, 32, 32, { isVoid: true, cover: CoverType.NONE });
    ctx.addRiftVein(2.5, 2.5, 31, 31, -3.15);
    ctx.addRisingMist(3, 3, 32, 32, -2.6, 1.8, 90, 0xa855f7);

    // Main central nave floor + South Entry Forecourt + West Honorary Crypt + East Ceremonial Crypt
    ctx.fillGroundRect(10, 10, 16, 23, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(3, 12, 7, 12, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(26, 12, 7, 12, { isVoid: false, elevation: 0, cover: CoverType.NONE });

    // Raised North Throne Dais (+1 storey = +3.0m)
    const throneDais = ctx.addDeck('throne_dais', 1, { x: 11, y: 3, w: 14, h: 9 }, {
      color: 0xc2b092,
      edgeColor: 0xf5c976,
      surfaceType: 'altar',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });

    ctx.addStaircase(
      'throne_grand_stair',
      'surface_0',
      throneDais,
      [{ x: 16, y: 14 }, { x: 17, y: 14 }, { x: 18, y: 14 }, { x: 19, y: 14 }],
      [{ x: 16, y: 11 }, { x: 17, y: 11 }, { x: 18, y: 11 }, { x: 19, y: 11 }],
      [
        [{ x: 16, y: 13 }, { x: 17, y: 13 }, { x: 18, y: 13 }, { x: 19, y: 13 }],
        [{ x: 16, y: 12 }, { x: 17, y: 12 }, { x: 18, y: 12 }, { x: 19, y: 12 }]
      ],
      { color: 0xccb896, blockLowerUnder: false }
    );

    // Ceremonial Violet Runner Carpet
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 24.0), ctx.ENV_MATS.carpetViolet);
    addMeshProp(ctx, carpet, 'surface_0', 17.5, 22, 0.06, false);

    // Gilded Sanctum Throne & Flanking Guardian Statues on Throne Dais
    const throne = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.8, 2.4), ctx.ENV_MATS.gold);
    addMeshProp(ctx, throne, throneDais, 17.5, 5, 1.9);
    ctx.setCoverCell(throneDais, 17, 5, CoverType.FULL, true);
    ctx.setCoverCell(throneDais, 18, 5, CoverType.FULL, true);

    for (const [sx, sy] of [[13, 7], [22, 7]]) {
      const statue = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.9, 4.2, 8), ctx.ENV_MATS.trim);
      addMeshProp(ctx, statue, throneDais, sx, sy, 2.1);
      ctx.setCoverCell(throneDais, sx, sy, CoverType.FULL, true);
    }

    // Twin Glowing Aether Reservoirs flanking nave + Fallen Colossus Pillar
    for (const [px, py] of [[12, 16], [23, 16]]) {
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.5, 12), ctx.ENV_MATS.crystalCyan);
      addMeshProp(ctx, pool, 'surface_0', px, py, 0.25, false);
      ctx.setCoverCell('surface_0', px, py, CoverType.HALF, true);
    }
    const fallenPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 5.2, 10), ctx.ENV_MATS.wall);
    fallenPillar.rotation.z = Math.PI / 2;
    fallenPillar.rotation.y = 0.42;
    addMeshProp(ctx, fallenPillar, 'surface_0', 21, 22, 0.55);
    ctx.setCoverCell('surface_0', 20, 22, CoverType.HALF, false);
    ctx.setCoverCell('surface_0', 22, 22, CoverType.HALF, false);

    // Honorary Crypt Sarcophagi
    for (const [tx, ty] of [[5, 16], [7, 20], [28, 16], [30, 20]]) {
      const tomb = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 3.2), ctx.ENV_MATS.sandstone);
      addMeshProp(ctx, tomb, 'surface_0', tx, ty, 0.52);
      ctx.setCoverCell('surface_0', tx, ty, CoverType.HALF, true);
    }

    // Archways, Heraldic Banners, Braziers & Crystals
    ctx.addArchway('surface_0', 17.5, 29, 0, 6.2, 4.8);
    ctx.addBanner('surface_0', 14.5, 29, 0, false, 2.6);
    ctx.addBanner('surface_0', 20.5, 29, 0, true, 2.6);
    ctx.addArchway('surface_0', 9, 18, Math.PI / 2, 5.2, 4.2);
    ctx.addArchway('surface_0', 26, 18, Math.PI / 2, 5.2, 4.2);

    ctx.addBrazier('surface_0', 14, 27, true, true);
    ctx.addBrazier('surface_0', 21, 27, true, true);
    ctx.addBrazier(throneDais, 12, 4, true, false);
    ctx.addBrazier(throneDais, 23, 4, true, false);
    ctx.addCrystalCluster('surface_0', 24, 25, 1.2, false, true, true);
    ctx.addCrystalCluster('surface_0', 11, 25, 1.1, true, true, false);

    const altarAnchor = ctx.addRelicAltar(throneDais, 17, 8);

    return {
      surfaces: [throneDais],
      topSurface: throneDais,
      playerSpawns: [
        ctx.mapSpawn(16, 31, 'surface_0'),
        ctx.mapSpawn(19, 31, 'surface_0'),
        ctx.mapSpawn(17, 32, 'surface_0'),
        ctx.mapSpawn(18, 32, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(16, 20, 'surface_0'),
            ctx.mapSpawn(19, 19, 'surface_0'),
            ctx.mapSpawn(28, 18, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(16, 21, 'surface_0'), ctx.mapSpawn(24, 18, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(6, 18, 'surface_0'),
            ctx.mapSpawn(14, 17, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(8, 18, 'surface_0'), ctx.mapSpawn(15, 16, 'surface_0')]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(17, 7, throneDais),
            ctx.mapSpawn(14, 8, throneDais),
            ctx.mapSpawn(21, 8, throneDais)
          ],
          waypoints: [ctx.mapSpawn(17, 9, throneDais), ctx.mapSpawn(14, 8, throneDais)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(5, 14, 'surface_0')
      }
    };
  }
};

// ============================================================================
// 2. AETHER-HARVESTING AQUEDUCT & PUMPING STATION
// ============================================================================
export const AQUEDUCT_PUMPING_STATION_DESCRIPTOR = {
  id: 'aqueduct_pumping_station',
  name: 'Aether Aqueduct & Pumping Station',
  shortName: 'Aqueduct Station',
  biome: 'ruins',
  stories: 3,
  desc: 'Twin chasm decks crossed by weathered timber bridges beneath an overhead arched cyan-water aqueduct feeding a rotating brass turbine wheel and pressure vats.',
  build(ctx) {
    // Central abyssal rift splitting West & East pumping decks
    ctx.fillGroundRect(2, 2, 32, 32, { isVoid: true, cover: CoverType.NONE });
    ctx.addRiftVein(15, 3, 6, 30, -3.2);
    ctx.addRisingMist(13, 3, 22, 32, -2.5, 2.2, 95, 0x38bdf8);

    // West Sandstone Pumping Deck + East Flagstone Sluice Deck
    ctx.fillGroundRect(3, 5, 12, 26, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(21, 5, 12, 26, { isVoid: false, elevation: 0, cover: CoverType.NONE });

    // North & South Timber Bridges spanning the chasm
    ctx.fillGroundRect(15, 9, 6, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(15, 23, 6, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });

    // Elevated East Sluice Control Catwalk (+1 = +3.0m) and Aqueduct Walk-Bridge (+2 = +6.0m)
    const sluiceDeck = ctx.addDeck('sluice_control', 1, { x: 22, y: 7, w: 9, h: 8 }, {
      color: 0x64748b,
      edgeColor: 0x38bdf8,
      surfaceType: 'terrace',
      textureKind: 'flagstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    ctx.addStaircase(
      'sluice_stair',
      'surface_0',
      sluiceDeck,
      [{ x: 24, y: 17 }, { x: 25, y: 17 }],
      [{ x: 24, y: 14 }, { x: 25, y: 14 }],
      [[{ x: 24, y: 16 }, { x: 25, y: 16 }], [{ x: 24, y: 15 }, { x: 25, y: 15 }]],
      { color: 0x7c8596, blockLowerUnder: false }
    );

    const aqueductOverlook = ctx.addDeck('aqueduct_overlook', 2, { x: 8, y: 14, w: 15, h: 3 }, {
      color: 0x475569,
      edgeColor: 0x67e8f9,
      surfaceType: 'bridge',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });
    ctx.addStaircase(
      'aqueduct_upper_stair',
      sluiceDeck,
      aqueductOverlook,
      [{ x: 24, y: 13 }, { x: 24, y: 14 }],
      [{ x: 22, y: 14 }, { x: 22, y: 15 }],
      [[{ x: 23, y: 14 }, { x: 23, y: 15 }]],
      { color: 0x94a3b8, blockLowerUnder: false }
    );

    // Overhead Glowing Cyan Water Channel running down Aqueduct Overlook
    const channelWater = new THREE.Mesh(new THREE.BoxGeometry(26, 0.35, 1.8), ctx.ENV_MATS.crystalCyan);
    addMeshProp(ctx, channelWater, aqueductOverlook, 15, 15, 0.18, false);

    // Rotating Brass Waterwheel Turbine in center chasm
    const wheelGroup = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.36, 8, 20), ctx.ENV_MATS.woodDark);
    wheelGroup.add(rim);
    for (let i = 0; i < 8; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 1.3), ctx.ENV_MATS.brass);
      spoke.rotation.z = (i / 8) * Math.PI;
      wheelGroup.add(spoke);
    }
    const wheelCenter = ctx.toWorld(17.5, 17, 2.2, 'surface_0');
    wheelGroup.position.copy(wheelCenter);
    ctx.grid.geometryGroup.add(wheelGroup);
    ctx.grid.animatedProps.push((elapsed) => {
      wheelGroup.rotation.z = -elapsed * 1.15;
    });

    // Brass Aether Storage & Pressure Tanks (Full Cover)
    for (const [tx, ty] of [[6, 11], [10, 11], [7, 21], [27, 22], [30, 22]]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 3.2, 14), ctx.ENV_MATS.brass);
      addMeshProp(ctx, tank, 'surface_0', tx, ty, 1.6);
      ctx.setCoverCell('surface_0', tx, ty, CoverType.FULL, true);
    }

    // Scenic Waterfalls pouring off West/East decks into chasm
    ctx.addWaterfall(17.5, 16, 6.1, 9.2, 2.2, Math.PI / 2);
    ctx.addWaterfall(8, 30, 0.1, 5.5, 2.8, 0);
    ctx.addWaterfall(27, 30, 0.1, 5.5, 2.8, 0);

    // Archways, Braziers & Crystals
    ctx.addArchway('surface_0', 31, 10, Math.PI / 2, 4.4, 3.8);
    ctx.addArchway('surface_0', 31, 24, Math.PI / 2, 4.4, 3.8);
    ctx.addBrazier('surface_0', 22, 22, true, true);
    ctx.addBrazier('surface_0', 13, 24, true, true);
    ctx.addCrystalCluster(sluiceDeck, 29, 9, 1.1, false, true, true);
    ctx.addCrystalCluster('surface_0', 5, 27, 1.2, true, true, false);

    const altarAnchor = ctx.addRelicAltar(sluiceDeck, 26, 10);

    return {
      surfaces: [sluiceDeck, aqueductOverlook],
      topSurface: aqueductOverlook,
      playerSpawns: [
        ctx.mapSpawn(29, 27, 'surface_0'),
        ctx.mapSpawn(27, 27, 'surface_0'),
        ctx.mapSpawn(29, 29, 'surface_0'),
        ctx.mapSpawn(27, 29, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(24, 24, 'surface_0'),
            ctx.mapSpawn(12, 24, 'surface_0'),
            ctx.mapSpawn(8, 19, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(23, 24, 'surface_0'), ctx.mapSpawn(17, 24, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(10, 10, 'surface_0'),
            ctx.mapSpawn(25, 10, sluiceDeck)
          ],
          waypoints: [ctx.mapSpawn(12, 10, 'surface_0'), ctx.mapSpawn(18, 10, 'surface_0')]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(27, 11, sluiceDeck),
            ctx.mapSpawn(16, 15, aqueductOverlook),
            ctx.mapSpawn(12, 15, aqueductOverlook)
          ],
          waypoints: [ctx.mapSpawn(18, 15, aqueductOverlook), ctx.mapSpawn(11, 15, aqueductOverlook)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(6, 7, 'surface_0')
      }
    };
  }
};

// ============================================================================
// 3. FLOATING CLOUD-ABYSS ISLES & ACID VATS
// ============================================================================
export const FLOATING_CLOUD_ISLES_DESCRIPTOR = {
  id: 'floating_cloud_isles',
  name: 'Floating Cloud-Abyss Isles',
  shortName: 'Cloud Isles',
  biome: 'cliffside',
  stories: 3,
  desc: 'Suspended sky-islands bridged by glowing cyan hard-light walkways over drifting mist sea, chemical acid vats, central spiral climb, and Rune Portal Peak (+6m).',
  build(ctx) {
    // Abyssal cloud sea void
    ctx.fillGroundRect(2, 2, 32, 32, { isVoid: true, cover: CoverType.NONE });
    ctx.addRisingMist(2, 2, 33, 33, -2.8, 1.5, 130, 0x7dd3fc);

    // Lower floating islands (+0m) + connecting stone bridge
    ctx.fillGroundRect(4, 24, 10, 8, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(22, 24, 10, 8, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(14, 26, 8, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });

    // Glowing Acid Vats on lower platforms (Half Cover props + initial hazards)
    for (const [ax, ay] of [[7, 25], [27, 25], [18, 29]]) {
      const vat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.35, 2.2), ctx.ENV_MATS.crystalCyan);
      vat.material = vat.material.clone();
      vat.material.color.setHex(0x84cc16);
      vat.material.emissive.setHex(0x4d7c0f);
      addMeshProp(ctx, vat, 'surface_0', ax, ay, 0.18, false);
      ctx.setCoverCell('surface_0', ax, ay, CoverType.HALF, true);
    }

    // Mid Tier Central Staging Isle (+1 = +3.0m)
    const midIsle = ctx.addDeck('cloud_mid_isle', 1, { x: 14, y: 17, w: 9, h: 7 }, {
      color: 0xc2b092,
      edgeColor: 0x38bdf8,
      surfaceType: 'terrace',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });
    ctx.addStaircase(
      'south_to_mid_isle',
      'surface_0',
      midIsle,
      [{ x: 17, y: 26 }, { x: 18, y: 26 }],
      [{ x: 17, y: 23 }, { x: 18, y: 23 }],
      [[{ x: 17, y: 25 }, { x: 18, y: 25 }], [{ x: 17, y: 24 }, { x: 18, y: 24 }]],
      { color: 0xa89474, blockLowerUnder: false }
    );

    // Upper Northwest Rune Island (+2 = +6.0m), North Summit Peak (+2 = +6.0m), East Hoist Isle (+2 = +6.0m)
    const nwRuneIsle = ctx.addDeck('nw_rune_isle', 2, { x: 4, y: 6, w: 8, h: 9 }, {
      color: 0xc2b092,
      edgeColor: 0x67e8f9,
      surfaceType: 'balcony',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });
    const peakIsle = ctx.addDeck('cloud_peak_isle', 2, { x: 15, y: 4, w: 9, h: 10 }, {
      color: 0x64748b,
      edgeColor: 0xfacc15,
      surfaceType: 'altar',
      textureKind: 'flagstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });
    const eastHoistIsle = ctx.addDeck('east_hoist_isle', 2, { x: 25, y: 7, w: 8, h: 9 }, {
      color: 0xc2b092,
      edgeColor: 0xf59e0b,
      surfaceType: 'platform',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });

    // Hard-light translucent cyan deck bridges connecting upper islands
    const westLightBridge = ctx.addDeck('west_light_bridge', 2, { x: 12, y: 9, w: 3, h: 2 }, {
      color: 0x0ea5e9,
      edgeColor: 0x67e8f9,
      surfaceType: 'bridge',
      pillars: false,
      cutaway: false
    });
    const eastLightBridge = ctx.addDeck('east_light_bridge', 2, { x: 24, y: 10, w: 1, h: 2 }, {
      color: 0x0ea5e9,
      edgeColor: 0x67e8f9,
      surfaceType: 'bridge',
      pillars: false,
      cutaway: false
    });

    ctx.addStaircase(
      'mid_to_peak_stair',
      midIsle,
      peakIsle,
      [{ x: 18, y: 17 }, { x: 19, y: 17 }],
      [{ x: 18, y: 13 }, { x: 19, y: 13 }],
      [[{ x: 18, y: 16 }, { x: 19, y: 16 }], [{ x: 18, y: 15 }, { x: 19, y: 15 }], [{ x: 18, y: 14 }, { x: 19, y: 14 }]],
      { color: 0x38bdf8, blockLowerUnder: false }
    );
    ctx.addStaircase('w_hl_1', nwRuneIsle, westLightBridge, [{ x: 11, y: 9 }, { x: 11, y: 10 }], [{ x: 12, y: 9 }, { x: 12, y: 10 }], [], { blockLowerUnder: false });
    ctx.addStaircase('w_hl_2', westLightBridge, peakIsle, [{ x: 14, y: 9 }, { x: 14, y: 10 }], [{ x: 15, y: 9 }, { x: 15, y: 10 }], [], { blockLowerUnder: false });
    ctx.addStaircase('e_hl_1', peakIsle, eastLightBridge, [{ x: 23, y: 10 }, { x: 23, y: 11 }], [{ x: 24, y: 10 }, { x: 24, y: 11 }], [], { blockLowerUnder: false });
    ctx.addStaircase('e_hl_2', eastLightBridge, eastHoistIsle, [{ x: 24, y: 10 }, { x: 24, y: 11 }], [{ x: 25, y: 10 }, { x: 25, y: 11 }], [], { blockLowerUnder: false });

    // Timber Hoist & Rune Portal Archway
    const hoist = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.6, 2.6), ctx.ENV_MATS.woodDark);
    addMeshProp(ctx, hoist, eastHoistIsle, 30, 9, 1.8);
    ctx.setCoverCell(eastHoistIsle, 30, 9, CoverType.FULL, true);

    ctx.addArchway(nwRuneIsle, 6, 8, 0.35, 4.2, 4.0);
    ctx.addCrystalCluster(nwRuneIsle, 9, 12, 1.15, false, true, true);
    ctx.addBrazier(peakIsle, 16, 6, true, true);
    ctx.addBrazier(peakIsle, 22, 6, true, false);
    ctx.setCoverCell('surface_0', 10, 27, CoverType.HALF);
    ctx.setCoverCell(midIsle, 16, 20, CoverType.HALF);
    const altarAnchor = ctx.addRelicAltar(peakIsle, 19, 7);

    return {
      surfaces: [midIsle, nwRuneIsle, peakIsle, eastHoistIsle, westLightBridge, eastLightBridge],
      topSurface: peakIsle,
      initialHazards: [
        { element: 'POISON', lx: 7, ly: 26, radiusMeters: 2.5, volatility: 25 },
        { element: 'POISON', lx: 27, ly: 26, radiusMeters: 2.5, volatility: 25 }
      ],
      playerSpawns: [
        ctx.mapSpawn(6, 29, 'surface_0'),
        ctx.mapSpawn(8, 29, 'surface_0'),
        ctx.mapSpawn(6, 30, 'surface_0'),
        ctx.mapSpawn(8, 30, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(24, 28, 'surface_0'),
            ctx.mapSpawn(26, 29, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(24, 28, 'surface_0'), ctx.mapSpawn(18, 27, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(18, 20, midIsle),
            ctx.mapSpawn(8, 11, nwRuneIsle)
          ],
          waypoints: [ctx.mapSpawn(16, 19, midIsle), ctx.mapSpawn(20, 20, midIsle)]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(19, 9, peakIsle),
            ctx.mapSpawn(28, 12, eastHoistIsle),
            ctx.mapSpawn(21, 9, peakIsle)
          ],
          waypoints: [ctx.mapSpawn(18, 9, peakIsle), ctx.mapSpawn(22, 9, peakIsle)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(29, 13, eastHoistIsle)
      }
    };
  }
};

// ============================================================================
// 4. ASTRAL OBSERVATORY & RIFT ORRERY
// ============================================================================
export const ASTRAL_OBSERVATORY_DESCRIPTOR = {
  id: 'astral_observatory',
  name: 'Astral Observatory & Rift Orrery',
  shortName: 'Observatory',
  biome: 'orrery',
  stories: 3,
  desc: 'Sunken chasm ringed by stepped amphitheater decks around a glowing spinning brass-and-gold Armillary Orrery Sphere beneath a vaulted brass telescope dome.',
  build(ctx) {
    ctx.fillGroundRect(2, 2, 32, 32, { isVoid: true, cover: CoverType.NONE });
    ctx.addRiftVein(13, 13, 10, 10, -3.1);
    ctx.addRisingMist(10, 10, 25, 25, -2.5, 2.0, 90, 0x38bdf8);

    // West Cliff Terrace, North & South Amphitheater Galleries, East Walk Terrace (+0m ring)
    ctx.fillGroundRect(3, 7, 10, 22, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(13, 4, 15, 7, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(13, 25, 15, 7, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(24, 11, 9, 14, { isVoid: false, elevation: 0, cover: CoverType.NONE });

    // Central Orrery Platform Suspended in Chasm Heart
    ctx.fillGroundRect(16, 15, 6, 6, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(13, 17, 3, 2, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(22, 17, 2, 2, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });

    // Elevated Observatory Dome Deck (West +1 = +3.0m) & High Astrolabe Perch (+2 = +6.0m)
    const domeDeck = ctx.addDeck('obs_dome_deck', 1, { x: 4, y: 11, w: 8, h: 10 }, {
      color: 0xc2b092,
      edgeColor: 0xf5c976,
      surfaceType: 'terrace',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });
    ctx.addStaircase(
      'obs_dome_stair',
      'surface_0',
      domeDeck,
      [{ x: 6, y: 23 }, { x: 7, y: 23 }],
      [{ x: 6, y: 20 }, { x: 7, y: 20 }],
      [[{ x: 6, y: 22 }, { x: 7, y: 22 }], [{ x: 6, y: 21 }, { x: 7, y: 21 }]],
      { color: 0xa89474, blockLowerUnder: false }
    );

    const astrolabePerch = ctx.addDeck('astrolabe_perch', 2, { x: 15, y: 5, w: 9, h: 5 }, {
      color: 0x3b4459,
      edgeColor: 0x67e8f9,
      surfaceType: 'balcony',
      textureKind: 'flagstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });
    ctx.addStaircase(
      'east_to_perch',
      'surface_0',
      astrolabePerch,
      [{ x: 26, y: 7 }, { x: 26, y: 8 }],
      [{ x: 23, y: 7 }, { x: 23, y: 8 }],
      [[{ x: 25, y: 7 }, { x: 25, y: 8 }], [{ x: 24, y: 7 }, { x: 24, y: 8 }]],
      { color: 0x64748b, blockLowerUnder: false }
    );

    // Spinning Armillary Orrery Gyroscope + Cyan Crystal Core
    const orreryGroup = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 1), ctx.ENV_MATS.crystalCyan);
    orreryGroup.add(core);
    const rings = [];
    [2.1, 2.9, 3.7].forEach((r, idx) => {
      const torus = new THREE.Mesh(new THREE.TorusGeometry(r, 0.14, 10, 32), idx === 1 ? ctx.ENV_MATS.gold : ctx.ENV_MATS.brass);
      torus.rotation.x = 0.5 * (idx + 1);
      torus.rotation.y = 0.7 * idx;
      orreryGroup.add(torus);
      rings.push({ mesh: torus, speedX: 0.4 + idx * 0.18, speedY: 0.45 - idx * 0.15 });
    });
    orreryGroup.position.copy(ctx.toWorld(18.5, 17.5, 3.2, 'surface_0'));
    ctx.grid.geometryGroup.add(orreryGroup);
    ctx.grid.animatedProps.push((t) => {
      core.rotation.y = t * 0.8;
      core.position.y = Math.sin(t * 1.9) * 0.25;
      rings.forEach((rg, i) => {
        rg.mesh.rotation.x = t * rg.speedX + i;
        rg.mesh.rotation.y = t * rg.speedY;
      });
    });

    // Brass Observatory Dome & Angled Copper Telescope Silhouette
    const obsBase = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.2, 2.2, 16), ctx.ENV_MATS.wall);
    addMeshProp(ctx, obsBase, domeDeck, 7, 14, 1.1);
    const domeCap = new THREE.Mesh(new THREE.SphereGeometry(2.8, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), ctx.ENV_MATS.brass);
    addMeshProp(ctx, domeCap, domeDeck, 7, 14, 2.2);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 5.2, 12), ctx.ENV_MATS.copper);
    scope.rotation.z = -0.78;
    scope.rotation.y = -0.35;
    addMeshProp(ctx, scope, domeDeck, 9, 15, 3.6);
    ctx.setCoverCell(domeDeck, 7, 14, CoverType.FULL, true);

    ctx.addCrystalCluster('surface_0', 27, 14, 1.15, false, true, true);
    ctx.addCrystalCluster('surface_0', 27, 22, 1.15, true, true, false);
    ctx.addWaterfall(12, 31, 0.1, 5.2, 2.6, 0);
    ctx.addWaterfall(24, 31, 0.1, 5.2, 2.6, 0);
    ctx.addArchway('surface_0', 4, 26, Math.PI / 2, 4.6, 4.2);
    ctx.addArchway('surface_0', 32, 18, Math.PI / 2, 4.6, 4.2);

    const altarAnchor = ctx.addRelicAltar(astrolabePerch, 19, 7);

    return {
      surfaces: [domeDeck, astrolabePerch],
      topSurface: astrolabePerch,
      playerSpawns: [
        ctx.mapSpawn(6, 26, 'surface_0'),
        ctx.mapSpawn(8, 26, 'surface_0'),
        ctx.mapSpawn(6, 27, 'surface_0'),
        ctx.mapSpawn(8, 27, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(19, 28, 'surface_0'),
            ctx.mapSpawn(27, 18, 'surface_0'),
            ctx.mapSpawn(18, 18, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(19, 27, 'surface_0'), ctx.mapSpawn(26, 18, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(9, 17, domeDeck),
            ctx.mapSpawn(17, 7, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(9, 18, domeDeck), ctx.mapSpawn(10, 15, domeDeck)]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(17, 7, astrolabePerch),
            ctx.mapSpawn(21, 7, astrolabePerch),
            ctx.mapSpawn(18, 8, astrolabePerch)
          ],
          waypoints: [ctx.mapSpawn(17, 7, astrolabePerch), ctx.mapSpawn(21, 8, astrolabePerch)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(11, 13, domeDeck)
      }
    };
  }
};

// ============================================================================
// 5. LAVA CHASM SPIRE ISLAND & CLIFF WATCHES
// ============================================================================
export const LAVA_CHASM_SPIRE_DESCRIPTOR = {
  id: 'lava_chasm_spire',
  name: 'Lava Chasm Spire Island',
  shortName: 'Lava Spire',
  biome: 'ruins',
  stories: 2,
  desc: 'Diagonal lava-lit chasm bisecting four fortified cliff terraces and a parapet-rimmed central monolith sanctuary linked by timber spans.',
  build(ctx) {
    ctx.fillGroundRect(2, 2, 32, 32, { isVoid: true, cover: CoverType.NONE });
    const lavaMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xea580c,
      emissiveIntensity: 1.5,
      roughness: 0.25
    });
    const lavaRiver = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.35, 62), lavaMat);
    lavaRiver.rotation.y = 0.25;
    addMeshProp(ctx, lavaRiver, 'surface_0', 17.5, 17.5, -3.1, false);
    ctx.addRisingMist(8, 5, 27, 30, -2.5, 1.4, 80, 0xfb923c);

    // SW Entry Cliff, SE Side Cliff (+0m), Central Spire Island (+0m) + Timber Bridges
    ctx.fillGroundRect(3, 24, 10, 8, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(23, 24, 10, 8, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(13, 13, 10, 10, { isVoid: false, elevation: 0, cover: CoverType.NONE });

    // Timber Bridges linking SW/SE to Central Spire
    ctx.fillGroundRect(10, 21, 4, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(22, 21, 4, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });

    // NW & NE Elevated Cliff Watch Bastions (+1 = +3.0m)
    const nwCliff = ctx.addDeck('nw_lava_cliff', 1, { x: 3, y: 4, w: 10, h: 9 }, {
      color: 0xc2b092,
      edgeColor: 0xf97316,
      surfaceType: 'terrace',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    const neFortress = ctx.addDeck('ne_lava_fortress', 1, { x: 23, y: 4, w: 10, h: 9 }, {
      color: 0xc2b092,
      edgeColor: 0xfacc15,
      surfaceType: 'terrace',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    ctx.addStaircase(
      'center_to_nw_cliff',
      'surface_0',
      nwCliff,
      [{ x: 13, y: 14 }, { x: 14, y: 14 }],
      [{ x: 11, y: 12 }, { x: 12, y: 12 }],
      [[{ x: 12, y: 14 }, { x: 13, y: 13 }], [{ x: 11, y: 13 }, { x: 12, y: 13 }]],
      { color: 0xa87c52, blockLowerUnder: false }
    );
    ctx.addStaircase(
      'center_to_ne_fort',
      'surface_0',
      neFortress,
      [{ x: 21, y: 14 }, { x: 22, y: 14 }],
      [{ x: 23, y: 12 }, { x: 24, y: 12 }],
      [[{ x: 22, y: 13 }, { x: 23, y: 14 }], [{ x: 23, y: 13 }, { x: 24, y: 13 }]],
      { color: 0xa87c52, blockLowerUnder: false }
    );

    // Central Spire Crystal Monolith + Dais Cover
    const monolith = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), ctx.ENV_MATS.crystalCyan);
    monolith.scale.set(0.85, 2.2, 0.85);
    addMeshProp(ctx, monolith, 'surface_0', 17.5, 17.5, 2.8);
    ctx.grid.animatedProps.push((t) => {
      monolith.rotation.y = t * 0.7;
      monolith.position.y = 2.8 + Math.sin(t * 2.1) * 0.25;
    });
    ctx.setCoverCell('surface_0', 17, 17, CoverType.FULL, true);
    ctx.setCoverCell('surface_0', 15, 15, CoverType.HALF);
    ctx.setCoverCell('surface_0', 20, 15, CoverType.HALF);
    ctx.setCoverCell('surface_0', 15, 20, CoverType.HALF);
    ctx.setCoverCell('surface_0', 20, 20, CoverType.HALF);

    ctx.addBrazier('surface_0', 14, 14, true, true);
    ctx.addBrazier('surface_0', 21, 14, true, false);
    ctx.addBrazier(nwCliff, 7, 8, true, true);
    ctx.addBrazier(neFortress, 27, 8, true, true);
    const altarAnchor = ctx.addRelicAltar(neFortress, 29, 7);

    return {
      surfaces: [nwCliff, neFortress],
      topSurface: neFortress,
      playerSpawns: [
        ctx.mapSpawn(5, 28, 'surface_0'),
        ctx.mapSpawn(7, 28, 'surface_0'),
        ctx.mapSpawn(5, 30, 'surface_0'),
        ctx.mapSpawn(7, 30, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(16, 19, 'surface_0'),
            ctx.mapSpawn(19, 17, 'surface_0'),
            ctx.mapSpawn(26, 28, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(16, 20, 'surface_0'), ctx.mapSpawn(19, 17, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(6, 7, nwCliff),
            ctx.mapSpawn(9, 10, nwCliff)
          ],
          waypoints: [ctx.mapSpawn(6, 7, nwCliff), ctx.mapSpawn(9, 10, nwCliff)]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(27, 7, neFortress),
            ctx.mapSpawn(25, 10, neFortress),
            ctx.mapSpawn(30, 9, neFortress)
          ],
          waypoints: [ctx.mapSpawn(27, 7, neFortress), ctx.mapSpawn(25, 10, neFortress)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(5, 6, nwCliff)
      }
    };
  }
};
