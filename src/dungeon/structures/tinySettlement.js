import { CoverType } from '../../battle/gridManager.js';

export const TINY_SETTLEMENT_DESCRIPTOR = {
  id: 'tiny_settlement',
  name: 'Frontier Hollow (Tiny Settlement)',
  shortName: 'Settlement',
  biome: 'ruins',
  stories: 2,
  desc: 'Subterranean hamlet with an enterable Wayfarer Tavern, Runesmith Forge, Granary Cottage, overhead Timber Catwalk connecting to the Sniper Watchpost, and Central Well Plaza.',
  build(ctx) {
    // 1. Wayfarer Tavern (NW cottage, lx 8..15, ly 8..14, open S door 11..12)
    ctx.addWalls('surface_0', 0, [
      { x: 8, y: 8, w: 8, h: 1 },
      { x: 8, y: 9, w: 1, h: 6 },
      { x: 15, y: 9, w: 1, h: 6 },
      { x: 9, y: 14, w: 2, h: 1 },
      { x: 13, y: 14, w: 2, h: 1 }
    ], {
      color: 0x6b4f3a,
      trimColor: 0x926f4e,
      height: 2.1,
      cutaway: true,
      cutawayBounds: { x: 8, y: 8, w: 8, h: 7 },
      cutawayElevation: 0.4
    });
    ctx.setCoverCell('surface_0', 11, 10, CoverType.HALF);
    ctx.setCoverCell('surface_0', 13, 11, CoverType.HALF);

    // Tavern Loft Deck (elev 1, lx 8..15, ly 8..14) + Cutaway Pitched Roof
    const tavernLoft = ctx.addDeck('tavern_loft', 1, { x: 8, y: 8, w: 8, h: 7 }, {
      color: 0x78593f,
      edgeColor: 0xf59e0b,
      surfaceType: 'terrace',
      pillars: false,
      cutaway: true
    });
    ctx.addStaircase(
      'tavern_up',
      'surface_0',
      tavernLoft,
      [{ x: 17, y: 12 }, { x: 17, y: 13 }],
      [{ x: 15, y: 12 }, { x: 15, y: 13 }],
      [[{ x: 16, y: 12 }, { x: 16, y: 13 }]],
      { color: 0x926f4e }
    );
    ctx.addCutawayRoof('tavern_roof', { x: 8, y: 8, w: 8, h: 7 }, 1.9, (r) => {
      r.addRoofSlope(7.8, 7.8, 8.4, 7.4, 1.9, 0.2, 0x8b3d2b);
    });

    // 2. Timber Watchpost (NE lookout, lx 21..27, ly 8..14) + Overhead Catwalk Bridge (lx 16..20, ly 10..11)
    const watchDeck = ctx.addDeck('watch_deck', 1, { x: 21, y: 8, w: 7, h: 7 }, {
      color: 0x6b5642,
      edgeColor: 0xfacc15,
      surfaceType: 'platform',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    const catwalk = ctx.addDeck('catwalk', 1, { x: 16, y: 10, w: 5, h: 2 }, {
      color: 0x856647,
      edgeColor: 0xfde68a,
      surfaceType: 'bridge',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    ctx.addStaircase('cat_w', tavernLoft, catwalk, [{ x: 15, y: 10 }, { x: 15, y: 11 }], [{ x: 16, y: 10 }, { x: 16, y: 11 }], [], { blockLowerUnder: false });
    ctx.addStaircase('cat_e', catwalk, watchDeck, [{ x: 20, y: 10 }, { x: 20, y: 11 }], [{ x: 21, y: 10 }, { x: 21, y: 11 }], [], { blockLowerUnder: false });
    ctx.addStaircase(
      'watch_east_stair',
      'surface_0',
      watchDeck,
      [{ x: 29, y: 11 }, { x: 29, y: 12 }],
      [{ x: 27, y: 11 }, { x: 27, y: 12 }],
      [[{ x: 28, y: 11 }, { x: 28, y: 12 }]],
      { color: 0x856647 }
    );
    ctx.setCoverCell(watchDeck, 22, 13, CoverType.HALF);
    ctx.setCoverCell(watchDeck, 25, 13, CoverType.HALF);

    // 3. Runesmith Forge (SW cottage, lx 8..15, ly 21..27, open East hearth doorway)
    ctx.addWalls('surface_0', 0, [
      { x: 8, y: 21, w: 8, h: 1 },
      { x: 8, y: 27, w: 8, h: 1 },
      { x: 8, y: 22, w: 1, h: 5 },
      { x: 15, y: 22, w: 1, h: 2 },
      { x: 15, y: 26, w: 1, h: 1 }
    ], {
      color: 0x475569,
      trimColor: 0x64748b,
      height: 2.05,
      cutaway: true,
      cutawayBounds: { x: 8, y: 21, w: 8, h: 7 },
      cutawayElevation: 0.4
    });
    ctx.addBrazier('surface_0', 10, 24, true);
    ctx.addCutawayRoof('forge_roof', { x: 8, y: 21, w: 8, h: 7 }, 1.05, (r) => {
      r.addRoofSlope(7.8, 20.8, 8.4, 7.4, 1.8, 0.0, 0x334155);
    });

    // 4. Granary Cottage (SE storehouse, lx 21..27, ly 21..27, West entrance)
    ctx.addWalls('surface_0', 0, [
      { x: 21, y: 21, w: 7, h: 1 },
      { x: 21, y: 27, w: 7, h: 1 },
      { x: 27, y: 22, w: 1, h: 5 },
      { x: 21, y: 22, w: 1, h: 2 },
      { x: 21, y: 26, w: 1, h: 1 }
    ], {
      color: 0x6b5a45,
      trimColor: 0xa18456,
      height: 2.05,
      cutaway: true,
      cutawayBounds: { x: 21, y: 21, w: 7, h: 7 },
      cutawayElevation: 0.4
    });
    ctx.setCoverCell('surface_0', 25, 23, CoverType.HALF);
    ctx.addCutawayRoof('granary_roof', { x: 21, y: 21, w: 7, h: 7 }, 1.05, (r) => {
      r.addRoofSlope(20.8, 20.8, 7.4, 7.4, 1.9, 0.0, 0x9a6b3b);
    });

    // 5. Central Well Plaza, Market Stalls & Shrine
    ctx.addPillar('surface_0', 18, 18, 1.45, 0x64748b, 0.55, true); // Central stone well
    ctx.setCoverCell('surface_0', 16, 17, CoverType.HALF);
    ctx.setCoverCell('surface_0', 20, 19, CoverType.HALF);
    ctx.addBrazier('surface_0', 15, 19, true);
    ctx.addBrazier('surface_0', 20, 15, true);
    const altarAnchor = ctx.addRelicAltar('surface_0', 18, 15);

    return {
      surfaces: [tavernLoft, watchDeck, catwalk],
      topSurface: watchDeck,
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
            ctx.mapSpawn(19, 17, 'surface_0'),
            ctx.mapSpawn(16, 19, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(17, 22, 'surface_0'), ctx.mapSpawn(17, 16, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(12, 24, 'surface_0'),
            ctx.mapSpawn(24, 24, 'surface_0'),
            ctx.mapSpawn(12, 11, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(12, 18, 'surface_0'), ctx.mapSpawn(22, 18, 'surface_0')]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(24, 11, watchDeck),
            ctx.mapSpawn(18, 10, catwalk),
            ctx.mapSpawn(12, 11, tavernLoft)
          ],
          waypoints: [ctx.mapSpawn(24, 11, watchDeck), ctx.mapSpawn(13, 11, tavernLoft)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(24, 25, 'surface_0')
      }
    };
  }
};
