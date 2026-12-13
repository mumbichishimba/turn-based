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
// 6. AETHER-GRAFTED BOTANICAL CONSERVATORY
// ============================================================================
export const BOTANICAL_CONSERVATORY_DESCRIPTOR = {
  id: 'botanical_conservatory',
  name: 'Botanical Conservatory & Great Tree',
  shortName: 'Conservatory',
  biome: 'sanctum',
  stories: 2,
  desc: 'Twin bio-terraces split by a rift fissure and timber bridges, showcasing a brass-ribbed Glass Bio-Dome around an Aether Font Pool and a luminous Great Aether Tree.',
  build(ctx) {
    ctx.fillGroundRect(2, 2, 32, 32, { isVoid: true, cover: CoverType.NONE });
    ctx.addRiftVein(16, 3, 4, 30, -3.15);
    ctx.addRisingMist(14, 3, 21, 32, -2.5, 2.0, 95, 0x34d399);

    // West Glass Bio-Dome Deck + East Arboretum Terrace + Twin Timber Bridges
    ctx.fillGroundRect(3, 5, 13, 26, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(20, 5, 13, 26, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(16, 11, 4, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(16, 22, 4, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });

    // Elevated Greenhouse Balcony (+1 = +3.0m) on East Wing
    const greenhouseDeck = ctx.addDeck('greenhouse_balcony', 1, { x: 23, y: 6, w: 9, h: 10 }, {
      color: 0x64748b,
      edgeColor: 0x34d399,
      surfaceType: 'balcony',
      textureKind: 'flagstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: true
    });
    ctx.addStaircase(
      'greenhouse_stair',
      'surface_0',
      greenhouseDeck,
      [{ x: 26, y: 18 }, { x: 27, y: 18 }],
      [{ x: 26, y: 15 }, { x: 27, y: 15 }],
      [[{ x: 26, y: 17 }, { x: 27, y: 17 }], [{ x: 26, y: 16 }, { x: 27, y: 16 }]],
      { color: 0x7c8596, blockLowerUnder: false }
    );

    // Brass-ribbed Glass Bio-Dome on West Deck
    const domeGroup = new THREE.Group();
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xa7f3d0,
      emissive: 0x0f766e,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.3,
      roughness: 0.14
    });
    const wallCyl = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.8, 3.8, 16, 1, true), glassMat);
    wallCyl.position.y = 1.9;
    domeGroup.add(wallCyl);
    const capDome = new THREE.Mesh(new THREE.SphereGeometry(5.6, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), glassMat);
    capDome.position.y = 3.8;
    domeGroup.add(capDome);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.9, 0.24), ctx.ENV_MATS.brass);
      rib.position.set(Math.cos(a) * 5.65, 1.95, Math.sin(a) * 5.65);
      domeGroup.add(rib);
    }
    const fontPool = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.95, 0.55, 14), ctx.ENV_MATS.crystalCyan);
    fontPool.position.y = 0.28;
    domeGroup.add(fontPool);
    domeGroup.position.copy(ctx.toWorld(9.5, 18, 0, 'surface_0'));
    ctx.grid.geometryGroup.add(domeGroup);
    ctx.setCoverCell('surface_0', 9, 18, CoverType.HALF, true);

    // Great Aether Tree in East Garden
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.5, 5.2, 10), ctx.ENV_MATS.woodDark);
    trunk.position.y = 2.6;
    trunk.castShadow = true;
    tree.add(trunk);
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.35,
      roughness: 0.65
    });
    const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 1), foliageMat);
    canopy.position.set(0.2, 5.8, 0);
    canopy.castShadow = true;
    tree.add(canopy);
    const subCanopy = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 1), ctx.ENV_MATS.riftViolet);
    subCanopy.position.set(-1.3, 5.0, 1.2);
    tree.add(subCanopy);
    tree.position.copy(ctx.toWorld(23, 23, 0, 'surface_0'));
    ctx.grid.geometryGroup.add(tree);
    ctx.setCoverCell('surface_0', 23, 23, CoverType.FULL, true);

    // Irrigation troughs, Waterfalls, Crystals & Archways
    ctx.addCrystalCluster('surface_0', 29, 27, 1.25, false, true, true);
    ctx.addCrystalCluster('surface_0', 29, 20, 1.15, true, true, false);
    ctx.addWaterfall(9.5, 30, 0.1, 5.4, 2.8, 0);
    ctx.addWaterfall(26.5, 30, 0.1, 5.4, 2.8, 0);
    ctx.addArchway('surface_0', 3.5, 18, Math.PI / 2, 4.4, 4.2);
    ctx.addArchway('surface_0', 32.5, 22, Math.PI / 2, 4.4, 4.2);

    const altarAnchor = ctx.addRelicAltar(greenhouseDeck, 28, 9);

    return {
      surfaces: [greenhouseDeck],
      topSurface: greenhouseDeck,
      playerSpawns: [
        ctx.mapSpawn(6, 26, 'surface_0'),
        ctx.mapSpawn(8, 26, 'surface_0'),
        ctx.mapSpawn(6, 28, 'surface_0'),
        ctx.mapSpawn(8, 28, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(12, 13, 'surface_0'),
            ctx.mapSpawn(18, 12, 'surface_0'),
            ctx.mapSpawn(22, 19, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(14, 12, 'surface_0'), ctx.mapSpawn(21, 12, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(26, 26, 'surface_0'),
            ctx.mapSpawn(21, 25, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(26, 25, 'surface_0'), ctx.mapSpawn(21, 23, 'surface_0')]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(26, 10, greenhouseDeck),
            ctx.mapSpawn(29, 12, greenhouseDeck),
            ctx.mapSpawn(25, 12, greenhouseDeck)
          ],
          waypoints: [ctx.mapSpawn(26, 10, greenhouseDeck), ctx.mapSpawn(29, 11, greenhouseDeck)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(6, 9, 'surface_0')
      }
    };
  }
};

// ============================================================================
// 7. AETHER FORGE & CRYSTAL FOUNDRY
// ============================================================================
export const AETHER_FORGE_DESCRIPTOR = {
  id: 'aether_forge',
  name: 'Aether Forge & Crystal Foundry',
  shortName: 'Aether Forge',
  biome: 'ruins',
  stories: 2,
  desc: 'Multi-bridge foundry with South entry workshop climbing to elevated cruciform smelting platforms, glowing furnace, twin chimneys, cooling vats, overhead crane, and anvils.',
  build(ctx) {
    ctx.fillGroundRect(2, 2, 32, 32, { isVoid: true, cover: CoverType.NONE });
    ctx.addRiftVein(4, 14, 28, 6, -3.15);
    ctx.addRisingMist(4, 12, 31, 22, -2.5, 1.8, 90, 0xfb923c);

    // South Entry Workshop Floor (+0m)
    ctx.fillGroundRect(11, 24, 14, 9, { isVoid: false, elevation: 0, cover: CoverType.NONE });

    // Elevated Center Foundry Hub (+1 = +3.0m), West Storehouse (+1), East Smithy (+1), North Furnace (+1)
    const centerHub = ctx.addDeck('foundry_hub', 1, { x: 14, y: 15, w: 8, h: 6 }, {
      color: 0x64748b,
      edgeColor: 0xf59e0b,
      surfaceType: 'platform',
      textureKind: 'flagstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    const furnaceDeck = ctx.addDeck('furnace_deck', 1, { x: 12, y: 4, w: 12, h: 8 }, {
      color: 0xc2b092,
      edgeColor: 0xf97316,
      surfaceType: 'altar',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    const westStore = ctx.addDeck('west_store', 1, { x: 3, y: 14, w: 8, h: 8 }, {
      color: 0xc2b092,
      edgeColor: 0x38bdf8,
      surfaceType: 'terrace',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    const eastSmithy = ctx.addDeck('east_smithy', 1, { x: 25, y: 14, w: 8, h: 8 }, {
      color: 0xc2b092,
      edgeColor: 0xf59e0b,
      surfaceType: 'terrace',
      textureKind: 'sandstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    const brW = ctx.addDeck('forge_br_w', 1, { x: 11, y: 17, w: 3, h: 2 }, { color: 0x475569, edgeColor: 0x94a3b8, surfaceType: 'bridge', pillars: false });
    const brE = ctx.addDeck('forge_br_e', 1, { x: 22, y: 17, w: 3, h: 2 }, { color: 0x475569, edgeColor: 0x94a3b8, surfaceType: 'bridge', pillars: false });
    const brN = ctx.addDeck('forge_br_n', 1, { x: 17, y: 12, w: 2, h: 3 }, { color: 0x475569, edgeColor: 0x94a3b8, surfaceType: 'bridge', pillars: false });

    ctx.addStaircase(
      'workshop_to_hub',
      'surface_0',
      centerHub,
      [{ x: 17, y: 24 }, { x: 18, y: 24 }],
      [{ x: 17, y: 20 }, { x: 18, y: 20 }],
      [[{ x: 17, y: 23 }, { x: 18, y: 23 }], [{ x: 17, y: 22 }, { x: 18, y: 22 }], [{ x: 17, y: 21 }, { x: 18, y: 21 }]],
      { color: 0x7c8596, blockLowerUnder: false }
    );
    ctx.addStaircase('w_link1', westStore, brW, [{ x: 10, y: 17 }, { x: 10, y: 18 }], [{ x: 11, y: 17 }, { x: 11, y: 18 }], [], { blockLowerUnder: false });
    ctx.addStaircase('w_link2', brW, centerHub, [{ x: 13, y: 17 }, { x: 13, y: 18 }], [{ x: 14, y: 17 }, { x: 14, y: 18 }], [], { blockLowerUnder: false });
    ctx.addStaircase('e_link1', centerHub, brE, [{ x: 21, y: 17 }, { x: 21, y: 18 }], [{ x: 22, y: 17 }, { x: 22, y: 18 }], [], { blockLowerUnder: false });
    ctx.addStaircase('e_link2', brE, eastSmithy, [{ x: 24, y: 17 }, { x: 24, y: 18 }], [{ x: 25, y: 17 }, { x: 25, y: 18 }], [], { blockLowerUnder: false });
    ctx.addStaircase('n_link1', centerHub, brN, [{ x: 17, y: 15 }, { x: 18, y: 15 }], [{ x: 17, y: 14 }, { x: 18, y: 14 }], [], { blockLowerUnder: false });
    ctx.addStaircase('n_link2', brN, furnaceDeck, [{ x: 17, y: 12 }, { x: 18, y: 12 }], [{ x: 17, y: 11 }, { x: 18, y: 11 }], [], { blockLowerUnder: false });

    // Smelting Furnace + Twin Chimneys + Cooling Vats on Furnace Deck
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 });
    const furnace = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 4.4, 14), ironMat);
    addMeshProp(ctx, furnace, furnaceDeck, 18, 6, 2.2);
    const cyanCollar = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.2, 8, 24), ctx.ENV_MATS.crystalCyan);
    cyanCollar.rotation.x = Math.PI / 2;
    addMeshProp(ctx, cyanCollar, furnaceDeck, 18, 6, 3.8, false);
    ctx.setCoverCell(furnaceDeck, 18, 6, CoverType.FULL, true);

    for (const cx of [14, 22]) {
      const chim = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 6.2, 8), ctx.ENV_MATS.darkStone);
      addMeshProp(ctx, chim, furnaceDeck, cx, 5, 3.1);
      ctx.setCoverCell(furnaceDeck, cx, 5, CoverType.FULL, true);
    }

    ctx.addBrazier('surface_0', 14, 26, true, true);
    ctx.addBrazier('surface_0', 21, 26, true, true);
    ctx.addBrazier(eastSmithy, 30, 17, true, true);
    ctx.addCrystalCluster(westStore, 5, 16, 1.15, false, true, true);
    ctx.addCrystalCluster('surface_0', 22, 28, 1.0, false, true, false);
    ctx.setCoverCell(eastSmithy, 28, 17, CoverType.HALF);
    ctx.setCoverCell(westStore, 7, 19, CoverType.HALF);
    ctx.addWaterfall(12, 31, 0.1, 5.0, 2.4, 0);

    const altarAnchor = ctx.addRelicAltar(furnaceDeck, 18, 9);

    return {
      surfaces: [centerHub, furnaceDeck, westStore, eastSmithy, brW, brE, brN],
      topSurface: furnaceDeck,
      playerSpawns: [
        ctx.mapSpawn(16, 30, 'surface_0'),
        ctx.mapSpawn(19, 30, 'surface_0'),
        ctx.mapSpawn(17, 31, 'surface_0'),
        ctx.mapSpawn(18, 31, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(16, 27, 'surface_0'),
            ctx.mapSpawn(19, 27, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(16, 26, 'surface_0'), ctx.mapSpawn(20, 28, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(18, 18, centerHub),
            ctx.mapSpawn(7, 17, westStore),
            ctx.mapSpawn(27, 19, eastSmithy)
          ],
          waypoints: [ctx.mapSpawn(16, 18, centerHub), ctx.mapSpawn(28, 19, eastSmithy)]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(16, 9, furnaceDeck),
            ctx.mapSpawn(20, 9, furnaceDeck),
            ctx.mapSpawn(15, 7, furnaceDeck)
          ],
          waypoints: [ctx.mapSpawn(16, 9, furnaceDeck), ctx.mapSpawn(20, 9, furnaceDeck)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(5, 19, westStore)
      }
    };
  }
};

// ============================================================================
// 8. CLIFFSIDE RIFT RELAY POST & CABLE CAR TERMINAL
// ============================================================================
export const RIFT_RELAY_POST_DESCRIPTOR = {
  id: 'rift_relay_post',
  name: 'Rift Relay Post & Cable Car Terminal',
  shortName: 'Relay Post',
  biome: 'cliffside',
  stories: 2,
  desc: 'Twin chasm decks connected by a timber trestle span and animated copper cable car swinging between lattice iron pylons and spinning brass winch drums.',
  build(ctx) {
    ctx.fillGroundRect(2, 2, 32, 32, { isVoid: true, cover: CoverType.NONE });
    ctx.addRiftVein(15, 3, 5, 30, -3.2);
    ctx.addRisingMist(13, 3, 21, 32, -2.6, 1.9, 100, 0x38bdf8);

    ctx.fillGroundRect(3, 6, 13, 24, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(21, 7, 12, 22, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(16, 20, 5, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });

    // Elevated Cable-Pylon Signal Tower (+1 = +3.0m) on East Deck
    const signalDeck = ctx.addDeck('relay_signal_deck', 1, { x: 24, y: 9, w: 8, h: 8 }, {
      color: 0x475569,
      edgeColor: 0xf59e0b,
      surfaceType: 'platform',
      textureKind: 'flagstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    ctx.addStaircase(
      'relay_stair',
      'surface_0',
      signalDeck,
      [{ x: 26, y: 19 }, { x: 27, y: 19 }],
      [{ x: 26, y: 16 }, { x: 27, y: 16 }],
      [[{ x: 26, y: 18 }, { x: 27, y: 18 }], [{ x: 26, y: 17 }, { x: 27, y: 17 }]],
      { color: 0x64748b, blockLowerUnder: false }
    );

    // Winch Station House + Spinning Brass Geared Winch Drums
    const winchHouse = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 5.0), ctx.ENV_MATS.wall);
    addMeshProp(ctx, winchHouse, 'surface_0', 7, 10, 1.8);
    ctx.setCoverCell('surface_0', 7, 10, CoverType.FULL, true);

    [-1.4, 1.4].forEach((offset) => {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.55, 14), ctx.ENV_MATS.brass);
      drum.rotation.x = Math.PI / 2;
      addMeshProp(ctx, drum, 'surface_0', 11.5, 10 + offset, 2.2);
      ctx.grid.animatedProps.push((t) => {
        drum.rotation.y = t * 1.4;
      });
    });

    // Overhead Iron Cable + Animated Reciprocating Copper Cable Car Gondola
    const pA = ctx.toWorld(12, 13, 7.2, 'surface_0');
    const pB = ctx.toWorld(26, 13, 8.6, 'surface_0');
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, dir.length(), 6),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 })
    );
    cable.position.copy(pA).lerp(pB, 0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    ctx.grid.geometryGroup.add(cable);

    const gondola = new THREE.Group();
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 1.8), ctx.ENV_MATS.copper);
    cab.position.y = -2.0;
    cab.castShadow = true;
    gondola.add(cab);
    const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.2, 0.16), ctx.ENV_MATS.brass);
    hanger.position.y = -0.6;
    gondola.add(hanger);
    ctx.grid.geometryGroup.add(gondola);
    ctx.grid.animatedProps.push((t) => {
      gondola.position.lerpVectors(pA, pB, 0.5 + 0.42 * Math.sin(t * 0.45));
    });

    ctx.addBrazier('surface_0', 14, 19, true, true);
    ctx.addBrazier('surface_0', 22, 19, true, false);
    ctx.addCrystalCluster('surface_0', 4, 27, 1.2, true, true, false);
    ctx.addCrystalCluster(signalDeck, 30, 10, 1.1, false, true, true);
    ctx.addWaterfall(11, 29, 0.1, 5.2, 2.6, 0);
    ctx.setCoverCell('surface_0', 11, 18, CoverType.HALF);
    ctx.setCoverCell('surface_0', 24, 24, CoverType.HALF);

    const altarAnchor = ctx.addRelicAltar(signalDeck, 28, 13);

    return {
      surfaces: [signalDeck],
      topSurface: signalDeck,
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
            ctx.mapSpawn(13, 21, 'surface_0'),
            ctx.mapSpawn(18, 21, 'surface_0'),
            ctx.mapSpawn(23, 22, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(14, 21, 'surface_0'), ctx.mapSpawn(22, 21, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(10, 14, 'surface_0'),
            ctx.mapSpawn(25, 25, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(10, 14, 'surface_0'), ctx.mapSpawn(13, 18, 'surface_0')]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(27, 12, signalDeck),
            ctx.mapSpawn(25, 14, signalDeck),
            ctx.mapSpawn(29, 14, signalDeck)
          ],
          waypoints: [ctx.mapSpawn(27, 12, signalDeck), ctx.mapSpawn(25, 14, signalDeck)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(4, 15, 'surface_0')
      }
    };
  }
};

// ============================================================================
// 9. SIX-CHAMBER TRAP GAUNTLET COMPLEX
// ============================================================================
export const TRAP_GAUNTLET_COMPLEX_DESCRIPTOR = {
  id: 'trap_gauntlet_complex',
  name: 'Six-Chamber Trap Gauntlet',
  shortName: 'Trap Gauntlet',
  biome: 'ruins',
  stories: 2,
  desc: 'Six suspended hazard chambers — Arrow Gauntlet, Spike Pit, Fireball Furnace, Poison Chamber, Shattered Lava Isles, and Animated Sweeping Blade Corridor under a raised Overseer Gallery.',
  build(ctx) {
    ctx.fillGroundRect(2, 2, 32, 32, { isVoid: true, cover: CoverType.NONE });
    ctx.addRiftVein(13, 19, 10, 10, -2.9);

    // 6 Interconnected Trap Bays (+0m) + Connecting Stone Bridges
    // Row North (ly 6..13): NW Arrow (3..10), N Spike Rim (13..22), NE Furnace (25..32)
    ctx.fillGroundRect(3, 6, 8, 9, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(13, 6, 10, 9, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(16, 9, 4, 3, { isVoid: true, cover: CoverType.NONE }); // central spike pit opening
    ctx.fillGroundRect(25, 6, 8, 9, { isVoid: false, elevation: 0, cover: CoverType.NONE });

    // Row South (ly 19..28): SW Poison (3..10), S Stepping Stones (13..22), SE Blade Corridor (25..32)
    ctx.fillGroundRect(3, 19, 8, 9, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(13, 19, 10, 9, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(25, 19, 8, 9, { isVoid: false, elevation: 0, cover: CoverType.NONE });

    // Bridges linking all 6 bays
    ctx.fillGroundRect(11, 9, 2, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(23, 9, 2, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(27, 15, 3, 4, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(23, 22, 2, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(11, 22, 2, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(6, 15, 2, 4, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });

    // Overseer Gallery Deck (+1 = +3.0m) spanning North Spike Chamber edge
    const overseerDeck = ctx.addDeck('gauntlet_overseer', 1, { x: 14, y: 2, w: 8, h: 4 }, {
      color: 0x3f4a61,
      edgeColor: 0xf43f5e,
      surfaceType: 'balcony',
      textureKind: 'flagstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    ctx.addStaircase(
      'overseer_stair',
      'surface_0',
      overseerDeck,
      [{ x: 14, y: 7 }, { x: 15, y: 7 }],
      [{ x: 14, y: 5 }, { x: 15, y: 5 }],
      [[{ x: 14, y: 6 }, { x: 15, y: 6 }]],
      { color: 0x64748b, blockLowerUnder: false }
    );

    // Sweeping Steel Blades inside SE Corridor (animated)
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.16 });
    [26, 28, 30].forEach((bx, idx) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.72), bladeMat);
      const basePos = ctx.toWorld(bx, 23, 1.35, 'surface_0');
      blade.position.copy(basePos);
      blade.castShadow = true;
      ctx.grid.geometryGroup.add(blade);
      ctx.grid.animatedProps.push((t) => {
        blade.position.z = basePos.z + Math.sin(t * 2.5 + idx * 1.4) * 3.1;
      });
    });

    // Cover & Pillars inside chambers
    ctx.setCoverCell('surface_0', 5, 21, CoverType.FULL);
    ctx.setCoverCell('surface_0', 8, 25, CoverType.FULL);
    ctx.setCoverCell('surface_0', 15, 22, CoverType.HALF);
    ctx.setCoverCell('surface_0', 20, 22, CoverType.HALF);
    ctx.addBrazier('surface_0', 4, 8, true, true);
    ctx.addBrazier('surface_0', 28, 10, true, true);
    ctx.addCrystalCluster('surface_0', 30, 8, 1.15, true, true, false);
    ctx.addArchway('surface_0', 3.5, 10, Math.PI / 2, 4.0, 3.8);

    const altarAnchor = ctx.addRelicAltar(overseerDeck, 18, 3);

    return {
      surfaces: [overseerDeck],
      topSurface: overseerDeck,
      initialHazards: [
        { element: 'OIL', lx: 29, ly: 10, radiusMeters: 3.0, volatility: 40 },
        { element: 'SMOKE', lx: 7, ly: 23, radiusMeters: 3.0, volatility: 20 }
      ],
      playerSpawns: [
        ctx.mapSpawn(4, 11, 'surface_0'),
        ctx.mapSpawn(6, 11, 'surface_0'),
        ctx.mapSpawn(4, 13, 'surface_0'),
        ctx.mapSpawn(6, 13, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(15, 7, 'surface_0'),
            ctx.mapSpawn(20, 7, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(14, 10, 'surface_0'), ctx.mapSpawn(21, 10, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(28, 12, 'surface_0'),
            ctx.mapSpawn(17, 24, 'surface_0'),
            ctx.mapSpawn(7, 23, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(28, 22, 'surface_0'), ctx.mapSpawn(17, 23, 'surface_0')]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier'],
          spawns: [
            ctx.mapSpawn(16, 4, overseerDeck),
            ctx.mapSpawn(20, 4, overseerDeck)
          ],
          waypoints: [ctx.mapSpawn(16, 4, overseerDeck), ctx.mapSpawn(20, 4, overseerDeck)]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(6, 26, 'surface_0')
      }
    };
  }
};

// ============================================================================
// 10. GOTHIC BRIDGE VAULT
// ============================================================================
export const GOTHIC_BRIDGE_VAULT_DESCRIPTOR = {
  id: 'gothic_bridge_vault',
  name: 'Gothic Bridge Vault',
  shortName: 'Bridge Vault',
  biome: 'sanctum',
  stories: 2,
  desc: 'Cruciform vaulted chasm spanned by four monumental stone bridges converging on a central keystone sanctum under a North Rift Portal Archway and elevated Twin Watch-Balconies.',
  build(ctx) {
    ctx.fillGroundRect(2, 2, 32, 32, { isVoid: true, cover: CoverType.NONE });
    ctx.addRiftVein(4, 4, 28, 28, -3.2);
    ctx.addRisingMist(4, 4, 31, 31, -2.5, 1.9, 105, 0xa855f7);

    // 4 Cardinal Landings + Central Keystone Isle (+0m) + 4 Stone Bridges
    ctx.fillGroundRect(13, 25, 10, 7, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(13, 3, 10, 7, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(3, 13, 7, 10, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(26, 13, 7, 10, { isVoid: false, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(14, 14, 8, 8, { isVoid: false, elevation: 0, cover: CoverType.NONE });

    // Bridges connecting S, N, W, E to Center
    ctx.fillGroundRect(16, 22, 4, 3, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(16, 10, 4, 4, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(10, 16, 4, 4, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });
    ctx.fillGroundRect(22, 16, 4, 4, { isVoid: false, isBridge: true, bridgeIntact: true, elevation: 0, cover: CoverType.NONE });

    // Twin Elevated Watch-Balconies (+1 = +3.0m) above NW/NE corners
    const westWatch = ctx.addDeck('vault_watch_w', 1, { x: 4, y: 5, w: 6, h: 6 }, {
      color: 0x3b4459,
      edgeColor: 0xc084fc,
      surfaceType: 'balcony',
      textureKind: 'flagstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    const eastWatch = ctx.addDeck('vault_watch_e', 1, { x: 26, y: 5, w: 6, h: 6 }, {
      color: 0x3b4459,
      edgeColor: 0xc084fc,
      surfaceType: 'balcony',
      textureKind: 'flagstone',
      pillars: true,
      pillarBaseY: 0,
      cutaway: false
    });
    ctx.addStaircase(
      'vault_w_stair',
      'surface_0',
      westWatch,
      [{ x: 6, y: 13 }, { x: 7, y: 13 }],
      [{ x: 6, y: 10 }, { x: 7, y: 10 }],
      [[{ x: 6, y: 12 }, { x: 7, y: 12 }], [{ x: 6, y: 11 }, { x: 7, y: 11 }]],
      { color: 0x64748b, blockLowerUnder: false }
    );
    ctx.addStaircase(
      'vault_e_stair',
      'surface_0',
      eastWatch,
      [{ x: 28, y: 13 }, { x: 29, y: 13 }],
      [{ x: 28, y: 10 }, { x: 29, y: 10 }],
      [[{ x: 28, y: 12 }, { x: 29, y: 12 }], [{ x: 28, y: 11 }, { x: 29, y: 11 }]],
      { color: 0x64748b, blockLowerUnder: false }
    );

    // North Gothic Rift Portal Archway + Heraldic Banners + Cover
    ctx.addArchway('surface_0', 17.5, 4, 0, 6.2, 5.2);
    ctx.addBanner('surface_0', 14.2, 4.4, 0, false, 2.7);
    ctx.addBanner('surface_0', 20.8, 4.4, 0, true, 2.7);
    ctx.addCrystalCluster('surface_0', 15, 16, 1.0, false, true, true);
    ctx.addCrystalCluster('surface_0', 20, 19, 1.0, true, true, false);
    ctx.addBrazier('surface_0', 14, 26, true, true);
    ctx.addBrazier('surface_0', 21, 26, true, false);
    ctx.addBrazier(westWatch, 5, 6, true, true);
    ctx.addBrazier(eastWatch, 30, 6, true, true);
    ctx.addWaterfall(12, 12, 0.1, 6.0, 2.6, 0.8);
    ctx.addWaterfall(24, 24, 0.1, 6.0, 2.6, 0.8);
    ctx.setCoverCell('surface_0', 17, 17, CoverType.HALF);

    const altarAnchor = ctx.addRelicAltar('surface_0', 18, 6);

    return {
      surfaces: [westWatch, eastWatch],
      topSurface: eastWatch,
      playerSpawns: [
        ctx.mapSpawn(16, 29, 'surface_0'),
        ctx.mapSpawn(19, 29, 'surface_0'),
        ctx.mapSpawn(17, 30, 'surface_0'),
        ctx.mapSpawn(18, 30, 'surface_0')
      ],
      pods: [
        {
          role: 'COMBAT',
          keys: ['striker_shell', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(16, 19, 'surface_0'),
            ctx.mapSpawn(19, 17, 'surface_0'),
            ctx.mapSpawn(7, 18, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(16, 20, 'surface_0'), ctx.mapSpawn(19, 17, 'surface_0')]
        },
        {
          role: 'COMBAT',
          keys: ['aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(7, 7, westWatch),
            ctx.mapSpawn(28, 7, eastWatch)
          ],
          waypoints: [ctx.mapSpawn(6, 8, westWatch), ctx.mapSpawn(8, 7, westWatch)]
        },
        {
          role: 'ANTECHAMBER',
          keys: ['archon_vessel', 'aether_fusilier', 'striker_shell'],
          spawns: [
            ctx.mapSpawn(16, 6, 'surface_0'),
            ctx.mapSpawn(19, 6, 'surface_0'),
            ctx.mapSpawn(28, 17, 'surface_0')
          ],
          waypoints: [ctx.mapSpawn(16, 8, 'surface_0'), ctx.mapSpawn(20, 8, 'surface_0')]
        }
      ],
      objectiveAnchors: {
        altar: altarAnchor,
        chest: ctx.mapSpawn(28, 6, eastWatch)
      }
    };
  }
};
