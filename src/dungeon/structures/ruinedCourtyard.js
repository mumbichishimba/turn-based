import { CoverType } from '../../battle/gridManager.js';

export const RUINED_COURTYARD_DESCRIPTOR = {
  id: 'ruined_courtyard',
  name: 'Aether-Fracture Ruined Courtyard',
  shortName: 'Ruined Courtyard',
  biome: 'ruins',
  stories: 3,
  desc: 'Vertical-slice dark magitech courtyard with glowing violet Aether chasm & timber bridge, multi-tier stone ramparts (+3m / +6m), ruined gothic archways, banners, braziers, crystals, and tactical cover.',
  build(ctx) {
    // 1. SE Glowing Violet Aether Chasm with weathered wooden plank bridge spanning across it
    ctx.fillGroundRect(21, 20, 12, 12, { isVoid: true, cover: CoverType.NONE });
    ctx.fillGroundRect(20, 24, 14, 3, {
      isVoid: false,
      isBridge: true,
      bridgeIntact: true,
      elevation: 0,
      cover: CoverType.NONE
    });
    ctx.addRiftVein(21.5, 20.5, 11, 11, -3.1);
    ctx.addRisingMist(21, 20, 33, 32, -2.5, 2.2, 110, 0x67e8f9);

    // 2. NW Stone Rampart (+1 storey = +3.0m)
    const rampart = ctx.addDeck('rampart', 1, { x: 2, y: 2, w: 14, h: 13 }, {
      color: 0x647287,
      edgeColor: 0x7dd3fc,
      surfaceType: 'terrace',
      textureKind: 'flagstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });

    // 3. Elevated Sanctuary Balcony (+2 storeys = +6.0m) above NW Rampart
    const balcony = ctx.addDeck('balcony', 2, { x: 2, y: 2, w: 8, h: 7 }, {
      color: 0x7c8aa1,
      edgeColor: 0xfbbf24,
      surfaceType: 'terrace',
      textureKind: 'sandstone',
      pillars: false,
      cutaway: true
    });

    // Stairs: surface_0 <-> NW Rampart
    ctx.addStaircase(
      'south_to_rampart',
      'surface_0',
      rampart,
      [{ x: 11, y: 17 }, { x: 12, y: 17 }],
      [{ x: 11, y: 14 }, { x: 12, y: 14 }],
      [
        [{ x: 11, y: 16 }, { x: 12, y: 16 }],
        [{ x: 11, y: 15 }, { x: 12, y: 15 }]
      ],
      { color: 0x7c8596, blockLowerUnder: false }
    );
    ctx.addStaircase(
      'east_to_rampart',
      'surface_0',
      rampart,
      [{ x: 18, y: 10 }, { x: 18, y: 11 }],
      [{ x: 15, y: 10 }, { x: 15, y: 11 }],
      [
        [{ x: 17, y: 10 }, { x: 17, y: 11 }],
        [{ x: 16, y: 10 }, { x: 16, y: 11 }]
      ],
      { color: 0x7c8596, blockLowerUnder: false }
    );

    // Stairs: NW Rampart <-> Sanctuary Balcony
    ctx.addStaircase(
      'rampart_to_balcony',
      rampart,
      balcony,
      [{ x: 5, y: 11 }, { x: 6, y: 11 }],
      [{ x: 5, y: 8 }, { x: 6, y: 8 }],
      [
        [{ x: 5, y: 10 }, { x: 6, y: 10 }],
        [{ x: 5, y: 9 }, { x: 6, y: 9 }]
      ],
      { color: 0x9aa3b2, blockLowerUnder: false }
    );

    // 4. Lower East Colonnade Terrace (+0m sunken parapet trench feel with East cover)
    ctx.addWalls('surface_0', 0, [
      { x: 25, y: 4, w: 8, h: 1 },
      { x: 33, y: 5, w: 1, h: 11 }
    ], {
      color: 0x5c677a,
      trimColor: 0x94a3b8,
      height: 2.8,
      cutaway: false
    });

    // 5. Broken Gothic Archways + Crimson-and-Gold Heraldic Banners
    ctx.addArchway('surface_0', 11, 20, 0, 5.4, 4.4);
    ctx.addBanner('surface_0', 11, 20.6, 0, false, 2.5);
    ctx.addArchway('surface_0', 20, 12, Math.PI / 2, 5.4, 4.4);
    ctx.addBanner('surface_0', 20.6, 12, Math.PI / 2, false, 2.5);
    ctx.addArchway('surface_0', 27, 13, 0, 5.4, 4.4);
    ctx.addBanner('surface_0', 27, 13.6, 0, true, 2.5);

    // 6. Tactical LOW (Half) & HIGH (Full) Cover Obstacles + Crates across courtyard
    for (const [hx, hy] of [
      [13, 27], [14, 27], [16, 25], [17, 25], [14, 22], [28, 10], [28, 11], [21, 17]
    ]) {
      ctx.setCoverCell('surface_0', hx, hy, CoverType.HALF);
    }
    for (const [fx, fy] of [
      [15, 19], [22, 14], [19, 14], [32, 22]
    ]) {
      ctx.setCoverCell('surface_0', fx, fy, CoverType.FULL);
    }
    ctx.addPillar('surface_0', 26, 7, 2.8, 0x7c8596, 0.48, true);
    ctx.addPillar('surface_0', 30, 14, 2.8, 0x7c8596, 0.48, true);

    // Rampart & Balcony Cover
    ctx.setCoverCell(rampart, 14, 5, CoverType.HALF);
    ctx.setCoverCell(rampart, 12, 13, CoverType.HALF);
    ctx.addPillar(rampart, 12, 6, 2.6, 0x94a3b8, 0.44, true);
    ctx.setCoverCell(balcony, 8, 7, CoverType.HALF);
    ctx.setCoverCell(balcony, 3, 7, CoverType.HALF);

    // 7. Flickering Fire Braziers + Glowing Cyan/Violet Aether Crystals
    ctx.addBrazier('surface_0', 8, 25, true, true);
    ctx.addBrazier('surface_0', 18, 22, true, true);
    ctx.addBrazier('surface_0', 24, 9, true, false);
    ctx.addBrazier(rampart, 14, 3, true, true);
    ctx.addBrazier(balcony, 8, 3, true, false);

    ctx.addCrystalCluster('surface_0', 19, 29, 1.25, false, true, true);
    ctx.addCrystalCluster('surface_0', 31, 7, 1.15, true, true, false);
    ctx.addCrystalCluster(rampart, 4, 13, 1.1, false, true, true);

    const altarAnchor = ctx.addRelicAltar(balcony, 4, 4);

    return {
      surfaces: [rampart, balcony],
      topSurface: balcony,
      initialHazards: [
        { element: 'OIL', lx: 19, ly: 21, radiusMeters: 3.2, volatility: 35 },
        { element: 'WATER', lx: 22, ly: 18, radiusMeters: 2.8, volatility: 20 },
        { element: 'SMOKE', lx: 12, ly: 21, radiusMeters: 3.0, volatility: 15 }
      ],
      playerSpawns: [
        ctx.mapSpawn(10, 29, 'surface_0'),
        ctx.mapSpawn(12, 29, 'surface_0'),
        ctx.mapSpawn(10, 31, 'surface_0'),
        ctx.mapSpawn(12, 31, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(17, 21, 'surface_0'),
            ctx.mapSpawn(21, 19, 'surface_0'),
            ctx.mapSpawn(29, 25, 'surface_0')
          ],
          waypoints: [
            ctx.mapSpawn(17, 21, 'surface_0'),
            ctx.mapSpawn(19, 18, 'surface_0')
          ]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(11, 8, rampart),
            ctx.mapSpawn(28, 8, 'surface_0')
          ],
          waypoints: [
            ctx.mapSpawn(11, 8, rampart),
            ctx.mapSpawn(13, 10, rampart)
          ]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(6, 5, balcony),
            ctx.mapSpawn(7, 5, balcony),
            ctx.mapSpawn(13, 4, rampart)
          ],
          waypoints: [
            ctx.mapSpawn(6, 5, balcony),
            ctx.mapSpawn(6, 7, balcony)
          ]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(11, 12, rampart)
      }
    };
  }
};
