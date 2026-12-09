import { CoverType } from '../../battle/gridManager.js';

export const TEMPLE_DESCRIPTOR = {
  id: 'temple',
  name: 'Aether Cathedral Temple',
  shortName: 'Temple',
  biome: 'sanctum',
  stories: 3,
  desc: 'Grand colonnaded sanctuary nave with a vaulted cutaway roof, twin overlapping upper Choir Balconies, and a raised eastern Relic Apse.',
  build(ctx) {
    // Exterior Temple walls with N, S, W, E arched entrance portals
    ctx.addWalls('surface_0', 0, [
      { x: 8, y: 9, w: 1, h: 6 },
      { x: 8, y: 20, w: 1, h: 7 },
      { x: 27, y: 9, w: 1, h: 6 },
      { x: 27, y: 20, w: 1, h: 7 },
      { x: 9, y: 9, w: 7, h: 1 },
      { x: 20, y: 9, w: 7, h: 1 },
      { x: 9, y: 26, w: 7, h: 1 },
      { x: 20, y: 26, w: 7, h: 1 }
    ], {
      color: 0x3b4254,
      trimColor: 0x94a3b8,
      height: 3.1,
      cutaway: true,
      cutawayBounds: { x: 8, y: 9, w: 20, h: 18 },
      cutawayElevation: 0.4
    });

    // Fluted interior colonnade along both nave aisles
    for (const px of [12, 15, 18, 21]) {
      ctx.addPillar('surface_0', px, 14, 2.8, 0x64748b, 0.38, true);
      ctx.addPillar('surface_0', px, 21, 2.8, 0x64748b, 0.38, true);
    }
    ctx.addBrazier('surface_0', 11, 16, true);
    ctx.addBrazier('surface_0', 11, 19, true);
    ctx.setCoverCell('surface_0', 14, 17, CoverType.HALF);
    ctx.setCoverCell('surface_0', 17, 18, CoverType.HALF);

    // Raised Eastern Sanctuary Dais (elev 1)
    const apse = ctx.addDeck('apse', 1, { x: 22, y: 14, w: 5, h: 8 }, {
      color: 0x312e59,
      edgeColor: 0x38bdf8,
      surfaceType: 'altar',
      pillars: false,
      cutaway: false
    });
    ctx.addStaircase(
      'apse_stairs',
      'surface_0',
      apse,
      [{ x: 20, y: 16 }, { x: 20, y: 17 }, { x: 20, y: 18 }, { x: 20, y: 19 }],
      [{ x: 22, y: 16 }, { x: 22, y: 17 }, { x: 22, y: 18 }, { x: 22, y: 19 }],
      [[{ x: 21, y: 16 }, { x: 21, y: 17 }, { x: 21, y: 18 }, { x: 21, y: 19 }]],
      { color: 0x4c4880 }
    );
    ctx.addBrazier(apse, 25, 15, true);
    ctx.addBrazier(apse, 25, 20, true);
    const altarAnchor = ctx.addRelicAltar(apse, 24, 17);

    // Twin overlapping Choir Balconies above the N and S aisles (elev 2)
    const choirNorth = ctx.addDeck('choir_north', 2, { x: 9, y: 10, w: 12, h: 4 }, {
      color: 0x3f375c,
      edgeColor: 0xc084fc,
      surfaceType: 'balcony',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });
    const choirSouth = ctx.addDeck('choir_south', 2, { x: 9, y: 22, w: 12, h: 4 }, {
      color: 0x3f375c,
      edgeColor: 0xc084fc,
      surfaceType: 'balcony',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });

    ctx.addStaircase(
      'choir_n_stair',
      'surface_0',
      choirNorth,
      [{ x: 10, y: 15 }, { x: 11, y: 15 }],
      [{ x: 10, y: 13 }, { x: 11, y: 13 }],
      [[{ x: 10, y: 14 }, { x: 11, y: 14 }]],
      { color: 0x554b7a }
    );
    ctx.addStaircase(
      'choir_s_stair',
      'surface_0',
      choirSouth,
      [{ x: 10, y: 20 }, { x: 11, y: 20 }],
      [{ x: 10, y: 22 }, { x: 11, y: 22 }],
      [[{ x: 10, y: 21 }, { x: 11, y: 21 }]],
      { color: 0x554b7a }
    );

    ctx.setCoverCell(choirNorth, 15, 13, CoverType.HALF);
    ctx.setCoverCell(choirNorth, 18, 13, CoverType.HALF);
    ctx.setCoverCell(choirSouth, 15, 22, CoverType.HALF);
    ctx.setCoverCell(choirSouth, 18, 22, CoverType.HALF);

    // Vaulted gabled cutaway roof over the Cathedral
    ctx.addCutawayRoof('temple_vault', { x: 8, y: 9, w: 20, h: 18 }, 2.6, (r) => {
      r.addRoofSlope(8, 9, 20, 18, 3.2, 0.2, 0x263248);
      r.addRoofBox(13, 16, 10, 1.8, 3.5, 1.4, 0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.45 });
    });

    // Forecourt braziers
    ctx.addBrazier('surface_0', 15, 29, true);
    ctx.addBrazier('surface_0', 20, 29, true);

    return {
      surfaces: [apse, choirNorth, choirSouth],
      topSurface: choirNorth,
      playerSpawns: [
        ctx.mapSpawn(16, 31, 'surface_0'),
        ctx.mapSpawn(18, 31, 'surface_0'),
        ctx.mapSpawn(17, 32, 'surface_0'),
        ctx.mapSpawn(19, 32, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(16, 17, 'surface_0'),
            ctx.mapSpawn(13, 18, 'surface_0'),
            ctx.mapSpawn(19, 16, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(13, 17, 'surface_0'), ctx.mapSpawn(19, 18, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(16, 12, choirNorth),
            ctx.mapSpawn(16, 23, choirSouth),
            ctx.mapSpawn(18, 12, choirNorth)
          ],
          waypoints: [ctx.mapSpawn(15, 12, choirNorth), ctx.mapSpawn(19, 12, choirNorth)]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(24, 18, apse),
            ctx.mapSpawn(23, 16, apse),
            ctx.mapSpawn(23, 19, apse)
          ],
          waypoints: [ctx.mapSpawn(24, 18, apse), ctx.mapSpawn(23, 16, apse)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(13, 11, 'surface_0')
      }
    };
  }
};
