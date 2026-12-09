import { CoverType } from '../../battle/gridManager.js';

export const GARRISON_DESCRIPTOR = {
  id: 'garrison',
  name: 'Iron-Barrow Garrison Fortress',
  shortName: 'Garrison',
  biome: 'ruins',
  stories: 3,
  desc: 'Fortified military bastion featuring perimeter wall-walk ramparts, 4 elevated corner turrets, and an enterable central Armory Keep.',
  build(ctx) {
    // Outer fortress curtain wall at ground level (lx 7..28, ly 7..28) with 4 cardinal gates (16..19)
    ctx.addWalls('surface_0', 0, [
      { x: 7, y: 7, w: 9, h: 2 },
      { x: 20, y: 7, w: 9, h: 2 },
      { x: 7, y: 27, w: 9, h: 2 },
      { x: 20, y: 27, w: 9, h: 2 },
      { x: 7, y: 9, w: 2, h: 7 },
      { x: 7, y: 20, w: 2, h: 7 },
      { x: 27, y: 9, w: 2, h: 7 },
      { x: 27, y: 20, w: 2, h: 7 }
    ], {
      color: 0x3b424c,
      trimColor: 0x64748b,
      height: 2.15,
      cutaway: false
    });

    // Gate braziers & courtyard sandbag barricades
    for (const [bx, by] of [[15, 29], [20, 29], [15, 6], [20, 6]]) {
      ctx.addBrazier('surface_0', bx, by, true);
    }
    ctx.setCoverCell('surface_0', 11, 24, CoverType.HALF);
    ctx.setCoverCell('surface_0', 24, 24, CoverType.HALF);
    ctx.setCoverCell('surface_0', 11, 11, CoverType.HALF);
    ctx.setCoverCell('surface_0', 24, 11, CoverType.HALF);

    // Perimeter Rampart Walkways (elev 1) bridging N, S, W, E over the gatehouses
    const rampN = ctx.addDeck('ramp_n', 1, { x: 7, y: 7, w: 22, h: 2 }, {
      color: 0x475569,
      edgeColor: 0x94a3b8,
      surfaceType: 'rampart',
      pillars: false,
      cutaway: false
    });
    const rampS = ctx.addDeck('ramp_s', 1, { x: 7, y: 27, w: 22, h: 2 }, {
      color: 0x475569,
      edgeColor: 0x94a3b8,
      surfaceType: 'rampart',
      pillars: false,
      cutaway: false
    });
    const rampW = ctx.addDeck('ramp_w', 1, { x: 7, y: 9, w: 2, h: 18 }, {
      color: 0x475569,
      edgeColor: 0x94a3b8,
      surfaceType: 'rampart',
      pillars: false,
      cutaway: false
    });
    const rampE = ctx.addDeck('ramp_e', 1, { x: 27, y: 9, w: 2, h: 18 }, {
      color: 0x475569,
      edgeColor: 0x94a3b8,
      surfaceType: 'rampart',
      pillars: false,
      cutaway: false
    });

    // Seamless corner bridge connectors joining the 4 rampart decks into a complete ring
    ctx.addStaircase('w_n_join', rampW, rampN, [{ x: 7, y: 9 }, { x: 8, y: 9 }], [{ x: 7, y: 8 }, { x: 8, y: 8 }], [], { blockLowerUnder: false });
    ctx.addStaircase('e_n_join', rampE, rampN, [{ x: 27, y: 9 }, { x: 28, y: 9 }], [{ x: 27, y: 8 }, { x: 28, y: 8 }], [], { blockLowerUnder: false });
    ctx.addStaircase('w_s_join', rampW, rampS, [{ x: 7, y: 26 }, { x: 8, y: 26 }], [{ x: 7, y: 27 }, { x: 8, y: 27 }], [], { blockLowerUnder: false });
    ctx.addStaircase('e_s_join', rampE, rampS, [{ x: 27, y: 26 }, { x: 28, y: 26 }], [{ x: 27, y: 27 }, { x: 28, y: 27 }], [], { blockLowerUnder: false });

    // Courtyard staircases ascending onto West & East Ramparts
    ctx.addStaircase(
      'court_w_up',
      'surface_0',
      rampW,
      [{ x: 10, y: 12 }, { x: 10, y: 13 }],
      [{ x: 8, y: 12 }, { x: 8, y: 13 }],
      [[{ x: 9, y: 12 }, { x: 9, y: 13 }]],
      { color: 0x64748b }
    );
    ctx.addStaircase(
      'court_e_up',
      'surface_0',
      rampE,
      [{ x: 25, y: 22 }, { x: 25, y: 23 }],
      [{ x: 27, y: 22 }, { x: 27, y: 23 }],
      [[{ x: 26, y: 22 }, { x: 26, y: 23 }]],
      { color: 0x64748b }
    );

    // 4 Corner Bastion Turrets (elev 2) connected directly to ramparts
    const bastionNW = ctx.addDeck('bastion_nw', 2, { x: 7, y: 7, w: 3, h: 3 }, {
      color: 0x525b6b,
      edgeColor: 0xf59e0b,
      surfaceType: 'platform',
      pillars: false,
      cutaway: false
    });
    const bastionSE = ctx.addDeck('bastion_se', 2, { x: 26, y: 26, w: 3, h: 3 }, {
      color: 0x525b6b,
      edgeColor: 0xf59e0b,
      surfaceType: 'platform',
      pillars: false,
      cutaway: false
    });
    ctx.addStaircase('bastion_nw_link', rampN, bastionNW, [{ x: 10, y: 7 }, { x: 10, y: 8 }], [{ x: 9, y: 7 }, { x: 9, y: 8 }], [], { blockLowerUnder: false });
    ctx.addStaircase('bastion_se_link', rampS, bastionSE, [{ x: 25, y: 27 }, { x: 25, y: 28 }], [{ x: 26, y: 27 }, { x: 26, y: 28 }], [], { blockLowerUnder: false });
    ctx.addBrazier(bastionNW, 7, 7, true);
    ctx.addBrazier(bastionSE, 28, 28, true);

    // Enterable Central Barracks & Armory Keep (surface_0, lx 14..21, ly 14..21)
    ctx.addWalls('surface_0', 0, [
      { x: 14, y: 14, w: 3, h: 1 },
      { x: 19, y: 14, w: 3, h: 1 },
      { x: 14, y: 21, w: 3, h: 1 },
      { x: 19, y: 21, w: 3, h: 1 },
      { x: 14, y: 15, w: 1, h: 6 },
      { x: 21, y: 15, w: 1, h: 6 }
    ], {
      color: 0x4b5563,
      trimColor: 0x9ca3af,
      height: 2.35,
      cutaway: true,
      cutawayBounds: { x: 14, y: 14, w: 8, h: 8 },
      cutawayElevation: 0.4
    });
    ctx.setCoverCell('surface_0', 16, 17, CoverType.HALF);
    ctx.addCutawayRoof('garrison_keep_roof', { x: 14, y: 14, w: 8, h: 8 }, 1.15, (r) => {
      r.addRoofSlope(14, 14, 8, 8, 2.0, 0.0, 0x374151);
    });

    const altarAnchor = ctx.addRelicAltar('surface_0', 17, 17);

    return {
      surfaces: [rampN, rampS, rampW, rampE, bastionNW, bastionSE],
      topSurface: bastionNW,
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
            ctx.mapSpawn(17, 25, 'surface_0'),
            ctx.mapSpawn(13, 24, 'surface_0'),
            ctx.mapSpawn(22, 24, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(14, 24, 'surface_0'), ctx.mapSpawn(22, 24, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(8, 16, rampW),
            ctx.mapSpawn(27, 16, rampE),
            ctx.mapSpawn(8, 8, bastionNW)
          ],
          waypoints: [ctx.mapSpawn(8, 13, rampW), ctx.mapSpawn(16, 7, rampN)]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(18, 18, 'surface_0'),
            ctx.mapSpawn(16, 19, 'surface_0'),
            ctx.mapSpawn(27, 27, bastionSE)
          ],
          waypoints: [ctx.mapSpawn(18, 18, 'surface_0'), ctx.mapSpawn(17, 15, 'surface_0')]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(19, 16, 'surface_0')
      }
    };
  }
};
