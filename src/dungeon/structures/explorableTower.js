import { CoverType } from '../../battle/gridManager.js';

export const EXPLORABLE_TOWER_DESCRIPTOR = {
  id: 'explorable_tower',
  name: 'Spire Watchtower (4-Storey Keep)',
  shortName: 'Watchtower',
  biome: 'cliffside',
  stories: 4,
  desc: 'Tall 4-storey explorable keep with switchback interior staircases, overhanging second-floor balconies with drop ledges, and roof/floor cutaway.',
  build(ctx) {
    // Outer defensive courtyard ring cover
    for (const [bx, by] of [[8, 8], [27, 8], [8, 27], [27, 27]]) {
      ctx.addBrazier('surface_0', bx, by, true);
    }
    ctx.setCoverCell('surface_0', 14, 26, CoverType.HALF);
    ctx.setCoverCell('surface_0', 21, 26, CoverType.HALF);

    // Ground Floor (surface_0, lx 12..23, ly 12..23) cutaway perimeter with N & S gates
    ctx.addWalls('surface_0', 0, [
      { x: 12, y: 12, w: 5, h: 1 },
      { x: 19, y: 12, w: 5, h: 1 },
      { x: 12, y: 23, w: 5, h: 1 },
      { x: 19, y: 23, w: 5, h: 1 },
      { x: 12, y: 13, w: 1, h: 10 },
      { x: 23, y: 13, w: 1, h: 10 }
    ], {
      color: 0x334155,
      trimColor: 0x64748b,
      height: 2.15,
      cutaway: true,
      cutawayBounds: { x: 12, y: 12, w: 12, h: 12 },
      cutawayElevation: 0.4
    });
    ctx.setCoverCell('surface_0', 18, 17, CoverType.FULL);
    ctx.setCoverCell('surface_0', 20, 19, CoverType.HALF);

    // Floor 1 (elev 1, lx 12..23, ly 12..23)
    const floor1 = ctx.addDeck('floor1', 1, { x: 12, y: 12, w: 12, h: 12 }, {
      color: 0x3b4459,
      edgeColor: 0x38bdf8,
      surfaceType: 'floor',
      pillars: false,
      cutaway: true
    });
    ctx.addWalls(floor1, 1, [
      { x: 12, y: 12, w: 4, h: 1 },
      { x: 20, y: 12, w: 4, h: 1 },
      { x: 12, y: 23, w: 4, h: 1 },
      { x: 20, y: 23, w: 4, h: 1 }
    ], {
      color: 0x3f4a61,
      trimColor: 0x94a3b8,
      height: 2.0,
      cutaway: true,
      cutawayBounds: { x: 12, y: 12, w: 12, h: 12 },
      cutawayElevation: 1.4
    });
    ctx.setCoverCell(floor1, 16, 22, CoverType.HALF);
    ctx.setCoverCell(floor1, 19, 22, CoverType.HALF);

    // Staircase Ground -> Floor 1 (West interior flight)
    ctx.addStaircase(
      'st_0_1',
      'surface_0',
      floor1,
      [{ x: 14, y: 20 }, { x: 15, y: 20 }],
      [{ x: 14, y: 17 }, { x: 15, y: 17 }],
      [
        [{ x: 14, y: 19 }, { x: 15, y: 19 }],
        [{ x: 14, y: 18 }, { x: 15, y: 18 }]
      ],
      { color: 0x64748b }
    );
    for (const sy of [18, 19]) {
      ctx.setCoverCell(floor1, 14, sy, CoverType.WALL, true);
      ctx.setCoverCell(floor1, 15, sy, CoverType.WALL, true);
    }

    // Floor 2 (elev 2, lx 12..23, ly 12..23) + East Wing Balcony
    const floor2 = ctx.addDeck('floor2', 2, { x: 12, y: 12, w: 12, h: 12 }, {
      color: 0x453a5e,
      edgeColor: 0xc084fc,
      surfaceType: 'floor',
      pillars: false,
      cutaway: true
    });
    const eastBalcony = ctx.addDeck('balc_e', 2, { x: 24, y: 15, w: 3, h: 6 }, {
      color: 0x475569,
      edgeColor: 0xf59e0b,
      surfaceType: 'balcony',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });
    // Seamless 1-step doorway connectors from Floor 2 to East Balcony
    ctx.addStaircase(
      'f2_to_balc',
      floor2,
      eastBalcony,
      [{ x: 23, y: 16 }, { x: 23, y: 17 }, { x: 23, y: 18 }, { x: 23, y: 19 }],
      [{ x: 24, y: 16 }, { x: 24, y: 17 }, { x: 24, y: 18 }, { x: 24, y: 19 }],
      [],
      { blockLowerUnder: false }
    );
    ctx.addDropLedge(
      'balc_drop',
      eastBalcony,
      'surface_0',
      [{ x: 26, y: 17 }, { x: 26, y: 18 }],
      [{ x: 27, y: 17 }, { x: 27, y: 18 }]
    );

    ctx.addWalls(floor2, 2, [
      { x: 12, y: 12, w: 3, h: 1 },
      { x: 21, y: 12, w: 3, h: 1 },
      { x: 12, y: 23, w: 3, h: 1 },
      { x: 21, y: 23, w: 3, h: 1 }
    ], {
      color: 0x4b4066,
      trimColor: 0xc084fc,
      height: 1.95,
      cutaway: true,
      cutawayBounds: { x: 12, y: 12, w: 12, h: 12 },
      cutawayElevation: 2.4
    });

    // Staircase Floor 1 -> Floor 2 (East switchback flight)
    ctx.addStaircase(
      'st_1_2',
      floor1,
      floor2,
      [{ x: 20, y: 15 }, { x: 21, y: 15 }],
      [{ x: 20, y: 18 }, { x: 21, y: 18 }],
      [
        [{ x: 20, y: 16 }, { x: 21, y: 16 }],
        [{ x: 20, y: 17 }, { x: 21, y: 17 }]
      ],
      { color: 0x7c6fa1 }
    );
    for (const sy of [16, 17]) {
      ctx.setCoverCell(floor2, 20, sy, CoverType.WALL, true);
      ctx.setCoverCell(floor2, 21, sy, CoverType.WALL, true);
    }

    // Floor 3 Roof Crown Battlement (elev 3, lx 13..22, ly 13..22)
    const roofCrown = ctx.addDeck('roof_crown', 3, { x: 13, y: 13, w: 10, h: 10 }, {
      color: 0x3d334f,
      edgeColor: 0xf43f5e,
      surfaceType: 'platform',
      pillars: false,
      cutaway: true
    });
    ctx.addStaircase(
      'st_2_3',
      floor2,
      roofCrown,
      [{ x: 15, y: 14 }],
      [{ x: 18, y: 14 }],
      [
        [{ x: 16, y: 14 }],
        [{ x: 17, y: 14 }]
      ],
      { color: 0x9d4edd }
    );
    ctx.setCoverCell(roofCrown, 16, 14, CoverType.WALL, true);
    ctx.setCoverCell(roofCrown, 17, 14, CoverType.WALL, true);

    for (const [bx, by] of [[14, 14], [21, 14], [14, 21], [21, 21]]) {
      ctx.addBrazier(roofCrown, bx, by, true);
    }
    const altarAnchor = ctx.addRelicAltar(roofCrown, 17, 17);

    // Crenellated corner roof pinnacles on cutaway roof group above Roof Crown corners
    ctx.addCutawayRoof('spire_crown', { x: 13, y: 13, w: 10, h: 10 }, 3.4, (r) => {
      r.addRoofSlope(16, 16, 4, 4, 2.2, 1.4, 0x312e81, { emissive: 0x4f46e5, emissiveIntensity: 0.3 });
    });

    return {
      surfaces: [floor1, floor2, eastBalcony, roofCrown],
      topSurface: roofCrown,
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
            ctx.mapSpawn(17, 21, 'surface_0'),
            ctx.mapSpawn(16, 15, 'surface_0'),
            ctx.mapSpawn(19, 15, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(17, 21, 'surface_0'), ctx.mapSpawn(17, 14, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(17, 20, floor1),
            ctx.mapSpawn(25, 17, eastBalcony),
            ctx.mapSpawn(18, 21, floor2)
          ],
          waypoints: [ctx.mapSpawn(17, 20, floor1), ctx.mapSpawn(18, 15, floor1)]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(18, 19, roofCrown),
            ctx.mapSpawn(16, 19, roofCrown),
            ctx.mapSpawn(19, 16, roofCrown)
          ],
          waypoints: [ctx.mapSpawn(18, 19, roofCrown), ctx.mapSpawn(16, 19, roofCrown)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(20, 20, roofCrown)
      }
    };
  }
};
