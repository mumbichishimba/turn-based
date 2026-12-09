import { CoverType } from '../../battle/gridManager.js';

export const ZIGGURAT_DESCRIPTOR = {
  id: 'ziggurat',
  name: 'Sun-Carved Ziggurat',
  shortName: 'Ziggurat',
  biome: 'ruins',
  stories: 4,
  desc: '4-tier stepped stone pyramid with cardinal staircases, gilded summit Relic Altar, and an enterable Inner Crypt Vault underneath.',
  build(ctx) {
    // 4 massive outer stone foundation piers around the central cross-tunnels and Inner Crypt Vault (lx 13..22, ly 13..22)
    ctx.addWalls('surface_0', 0, [
      { x: 8, y: 8, w: 5, h: 5 },
      { x: 23, y: 8, w: 5, h: 5 },
      { x: 8, y: 23, w: 5, h: 5 },
      { x: 23, y: 23, w: 5, h: 5 },
      { x: 13, y: 10, w: 3, h: 2 },
      { x: 20, y: 10, w: 3, h: 2 },
      { x: 13, y: 24, w: 3, h: 2 },
      { x: 20, y: 24, w: 3, h: 2 },
      { x: 10, y: 13, w: 2, h: 3 },
      { x: 10, y: 20, w: 2, h: 3 },
      { x: 24, y: 13, w: 2, h: 3 },
      { x: 24, y: 20, w: 2, h: 3 }
    ], {
      color: 0x574c3a,
      trimColor: 0x7c6848,
      height: 2.15,
      cutaway: false
    });

    // Inner Crypt Vault pillars & glowing braziers on ground level
    for (const [px, py] of [[14, 14], [21, 14], [14, 21], [21, 21]]) {
      ctx.addPillar('surface_0', px, py, 2.15, 0x8c734b, 0.42, true);
    }
    ctx.addBrazier('surface_0', 15, 17, false);
    ctx.addBrazier('surface_0', 20, 18, false);
    ctx.setCoverCell('surface_0', 17, 15, CoverType.HALF);
    ctx.setCoverCell('surface_0', 18, 20, CoverType.HALF);

    // Tier 1 Promenade (elev 1, 20x20)
    const tier1 = ctx.addDeck('tier1', 1, { x: 8, y: 8, w: 20, h: 20 }, {
      color: 0x736044,
      edgeColor: 0xd97706,
      surfaceType: 'terrace',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });
    for (const [bx, by] of [[9, 9], [26, 9], [9, 26], [26, 26]]) {
      ctx.addBrazier(tier1, bx, by, true);
    }
    for (const [cx, cy] of [[14, 10], [21, 10], [10, 14], [25, 14], [10, 21], [25, 21], [14, 25], [21, 25]]) {
      ctx.setCoverCell(tier1, cx, cy, CoverType.HALF);
    }

    // Flanking cardinal staircases (surface_0 <-> Tier 1) keeping central cross-tunnels clear
    ctx.addStaircase(
      's_up1',
      'surface_0',
      tier1,
      [{ x: 14, y: 29 }, { x: 15, y: 29 }],
      [{ x: 14, y: 27 }, { x: 15, y: 27 }],
      [[{ x: 14, y: 28 }, { x: 15, y: 28 }]],
      { color: 0x8c734b }
    );
    ctx.addStaircase(
      'n_up1',
      'surface_0',
      tier1,
      [{ x: 20, y: 6 }, { x: 21, y: 6 }],
      [{ x: 20, y: 8 }, { x: 21, y: 8 }],
      [[{ x: 20, y: 7 }, { x: 21, y: 7 }]],
      { color: 0x8c734b }
    );
    ctx.addStaircase(
      'w_up1',
      'surface_0',
      tier1,
      [{ x: 6, y: 14 }, { x: 6, y: 15 }],
      [{ x: 8, y: 14 }, { x: 8, y: 15 }],
      [[{ x: 7, y: 14 }, { x: 7, y: 15 }]],
      { color: 0x8c734b }
    );
    ctx.addStaircase(
      'e_up1',
      'surface_0',
      tier1,
      [{ x: 29, y: 20 }, { x: 29, y: 21 }],
      [{ x: 27, y: 20 }, { x: 27, y: 21 }],
      [[{ x: 28, y: 20 }, { x: 28, y: 21 }]],
      { color: 0x8c734b }
    );

    // Tier 2 Mid Sanctuary (elev 2, 14x14)
    const tier2 = ctx.addDeck('tier2', 2, { x: 11, y: 11, w: 14, h: 14 }, {
      color: 0x8c734b,
      edgeColor: 0xf59e0b,
      surfaceType: 'terrace',
      pillars: false,
      cutaway: true
    });
    for (const [cx, cy] of [[12, 12], [23, 12], [12, 23], [23, 23]]) {
      ctx.addPillar(tier2, cx, cy, 1.8, 0xa88b5b, 0.36, true);
    }

    // Tier 1 <-> Tier 2 stairs (North & South center approaches)
    ctx.addStaircase(
      's_up2',
      tier1,
      tier2,
      [{ x: 17, y: 26 }, { x: 18, y: 26 }],
      [{ x: 17, y: 24 }, { x: 18, y: 24 }],
      [[{ x: 17, y: 25 }, { x: 18, y: 25 }]],
      { color: 0xa18456 }
    );
    ctx.addStaircase(
      'n_up2',
      tier1,
      tier2,
      [{ x: 17, y: 9 }, { x: 18, y: 9 }],
      [{ x: 17, y: 11 }, { x: 18, y: 11 }],
      [[{ x: 17, y: 10 }, { x: 18, y: 10 }]],
      { color: 0xa18456 }
    );

    // Tier 3 Gilded Summit (elev 3, 8x8)
    const summit = ctx.addDeck('summit', 3, { x: 14, y: 14, w: 8, h: 8 }, {
      color: 0xa68952,
      edgeColor: 0xfacc15,
      surfaceType: 'altar',
      pillars: false,
      cutaway: true
    });
    ctx.addStaircase(
      'w_up3',
      tier2,
      summit,
      [{ x: 12, y: 17 }, { x: 12, y: 18 }],
      [{ x: 14, y: 17 }, { x: 14, y: 18 }],
      [[{ x: 13, y: 17 }, { x: 13, y: 18 }]],
      { color: 0xbda166 }
    );
    ctx.addStaircase(
      'e_up3',
      tier2,
      summit,
      [{ x: 23, y: 17 }, { x: 23, y: 18 }],
      [{ x: 21, y: 17 }, { x: 21, y: 18 }],
      [[{ x: 22, y: 17 }, { x: 22, y: 18 }]],
      { color: 0xbda166 }
    );

    for (const [bx, by] of [[15, 15], [20, 15], [15, 20], [20, 20]]) {
      ctx.addBrazier(summit, bx, by, true);
    }
    const altarAnchor = ctx.addRelicAltar(summit, 17, 17);

    // Outer courtyard corner obelisks for approach cover
    for (const [ox, oy] of [[5, 5], [30, 5], [5, 30], [30, 30]]) {
      ctx.addPillar('surface_0', ox, oy, 2.2, 0x574c3a, 0.45, true);
    }

    return {
      surfaces: [tier1, tier2, summit],
      topSurface: summit,
      playerSpawns: [
        ctx.mapSpawn(16, 32, 'surface_0'),
        ctx.mapSpawn(18, 32, 'surface_0'),
        ctx.mapSpawn(17, 33, 'surface_0'),
        ctx.mapSpawn(19, 33, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(17, 19, 'surface_0'),
            ctx.mapSpawn(16, 17, 'surface_0'),
            ctx.mapSpawn(19, 17, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(17, 20, 'surface_0'), ctx.mapSpawn(17, 15, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier', 'archon_vessel'],
          spawns: [
            ctx.mapSpawn(17, 26, tier1),
            ctx.mapSpawn(12, 17, tier2),
            ctx.mapSpawn(23, 17, tier2)
          ],
          waypoints: [ctx.mapSpawn(17, 26, tier1), ctx.mapSpawn(12, 18, tier2)]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(18, 17, summit),
            ctx.mapSpawn(16, 18, summit),
            ctx.mapSpawn(19, 16, summit)
          ],
          waypoints: [ctx.mapSpawn(18, 17, summit), ctx.mapSpawn(16, 18, summit)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(18, 17, 'surface_0')
      }
    };
  }
};
