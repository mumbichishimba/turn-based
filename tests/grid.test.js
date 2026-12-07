import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GridManager, CoverType, ELEVATION_HEIGHT, VisibilityState } from '../src/battle/gridManager.js';

function createTestGrid(w = 12, h = 12) {
  const scene = new THREE.Scene();
  const grid = new GridManager(scene, 2);
  grid.initialize(w, h);
  return grid;
}

describe('GridManager Elevation, Bridges, Knockback & World Collision', () => {
  it('finds cover facing toward a threat and supports directional melee approaches', () => {
    const grid = createTestGrid();
    grid.cells[4][5].cover = CoverType.FULL;
    grid.cells[6][5].cover = CoverType.HALF;

    assert.equal(
      grid.getCoverFacingThreat({ x: 5, y: 5 }, { x: 3, y: 5 }),
      CoverType.FULL
    );

    const approaches = grid.getMeleeApproaches(
      { x: 5, y: 5 },
      { x: 5, y: 7 },
      4
    );
    assert.ok(approaches.some((approach) =>
      approach.direction.x === 0 && approach.direction.y === -1
    ));
    const southApproach = grid.findDirectionalMeleeApproach(
      { x: 5, y: 5 },
      { x: 5, y: 7 },
      4,
      'S'
    );
    assert.equal(southApproach?.direction.y, 1);
  });

  it('enforces |Δy| <= 1 on stairs and blocks sheer 2-tier cliffs in canStep', () => {
    const grid = createTestGrid();
    grid.cells[2][2].elevation = 0;
    grid.cells[3][2].elevation = 2; // sheer 2-tier cliff
    assert.equal(grid.canStep(2, 2, 3, 2), false);

    grid.setStair(2, 3, { x: 1, y: 0 }, false, 0); // 0 -> 1 stair
    grid.cells[3][3].elevation = 1;
    assert.equal(grid.canStep(2, 3, 3, 3), true);

    grid.setStair(4, 3, { x: 1, y: 0 }, false, 1); // 1 -> 2 stair
    grid.cells[5][3].elevation = 2;
    assert.equal(grid.canStep(3, 3, 4, 3), true);
    assert.equal(grid.canStep(4, 3, 5, 3), true);
    assert.equal(grid.getElevationY(4, 3), 1.5 * ELEVATION_HEIGHT);
  });

  it('charges Rough Terrain and Mud an extra movement point', () => {
    const grid = createTestGrid();
    grid.cells[3][2].terrain = 'MUD';

    assert.deepEqual(grid.getMovePath({ x: 2, y: 2 }, { x: 3, y: 2 }, 1), []);
    assert.equal(grid.getMovePath({ x: 2, y: 2 }, { x: 3, y: 2 }, 2).length, 2);
    assert.ok(!grid.getReachableCells({ x: 2, y: 2 }, 1).some((cell) => cell.x === 3 && cell.y === 2));
    assert.ok(grid.getReachableCells({ x: 2, y: 2 }, 2).some((cell) => cell.x === 3 && cell.y === 2));
  });

  it('scales ranged reach by elevation (+1/+2 downhill, -1 steep uphill min 2) and leaves melee unchanged', () => {
    const grid = createTestGrid();
    grid.cells[2][2].elevation = 3;
    grid.cells[2][7].elevation = 0;
    grid.cells[2][5].elevation = 2;

    assert.equal(grid.getElevationScaledRange(5, { x: 2, y: 2 }, { x: 2, y: 7 }), 7); // +2 cap
    assert.equal(grid.getElevationScaledRange(5, { x: 2, y: 2 }, { x: 2, y: 5 }), 6); // +1
    assert.equal(grid.getElevationScaledRange(5, { x: 2, y: 7 }, { x: 2, y: 2 }), 4); // -1 steep uphill
    assert.equal(grid.getElevationScaledRange(2, { x: 2, y: 7 }, { x: 2, y: 2 }), 2); // min 2 clamp
    assert.equal(grid.getElevationScaledRange(1, { x: 2, y: 2 }, { x: 2, y: 7 }), 1); // melee unchanged
  });

  it('collapses fragile bridges, returns dropTiers & occupant, and ignores sturdy bridges', () => {
    const grid = createTestGrid();
    const dummyUnit = { id: 'u1' };

    // Sturdy bridge should not collapse
    const sturdy = grid.cells[4][4];
    sturdy.elevation = 2;
    sturdy.isBridge = true;
    sturdy.isFragileBridge = false;
    sturdy.bridgeIntact = true;
    assert.equal(grid.collapseBridgeAt(4, 4), null);

    // Fragile bridge at elev 2 over elev -1 basin
    const fragile = grid.cells[5][5];
    fragile.elevation = 2;
    fragile.isBridge = true;
    fragile.isFragileBridge = true;
    fragile.bridgeIntact = true;
    fragile.underElevation = -1;
    fragile.occupant = dummyUnit;

    const res = grid.collapseBridgeAt(5, 5);
    assert.ok(res);
    assert.equal(res.occupant, dummyUnit);
    assert.equal(res.dropTiers, 3);
    assert.equal(res.underElev, -1);
    assert.equal(fragile.bridgeIntact, false);
    assert.equal(fragile.isBridge, false);
    assert.equal(fragile.elevation, -1);
  });

  it('resolves knockback wall slams and multi-tier ledge drops accurately', () => {
    const grid = createTestGrid();
    grid.cells[5][5].elevation = 2;
    grid.cells[6][5].elevation = 0; // 2-tier drop east
    grid.cells[4][5].cover = CoverType.WALL; // wall west

    const slam = grid.resolveKnockback({ x: 5, y: 5 }, { x: -1, y: 0 });
    assert.equal(slam.moved, false);
    assert.equal(slam.hitObstacle, true);

    const drop = grid.resolveKnockback({ x: 5, y: 5 }, { x: 1, y: 0 });
    assert.equal(drop.moved, true);
    assert.equal(drop.ledgeDrop, true);
    assert.equal(drop.dropTiers, 2);
    assert.deepEqual(drop.newCell, { x: 6, y: 5 });
  });

  it('blocks world movement through cover/walls/cliffs and routes A* around rifts and fragile bridges', () => {
    const grid = createTestGrid();
    grid.cells[5][4].cover = CoverType.FULL;
    const pos = grid.gridToWorld(4, 4, 0.9);
    const moved = grid.moveWorldWithCollision(pos, 1.5, 0, { surfaceId: 'surface_0' });
    assert.equal(moved, false, 'Unit cannot move into adjacent FULL cover tile');

    // A* hazard avoidance: place a Rift at (3,2) between (2,2) and (4,2)
    grid.activeRifts.set('r1', { cells: [{ x: 3, y: 2 }] });
    const path = grid.getMovePath({ x: 2, y: 2 }, { x: 4, y: 2 });
    assert.ok(path.length > 0);
    assert.equal(
      path.some((p) => p.x === 3 && p.y === 2),
      false,
      'A* should route around +15 cost Rift tile when a clean detour exists'
    );
  });

  it('reveals the whole room as EXPLORED as soon as a player enters it', () => {
    const grid = createTestGrid(40, 40);
    grid.buildThemedFloor();
    for (let x = 20; x < 36; x++) for (let y = 20; y < 36; y++) grid.cells[x][y].roomId = 3;
    const player = { isDead: () => false, gridPos: { x: 21, y: 21 }, surfaceId: 'surface_0' };
    grid.recomputeVisibility([player]);
    assert.equal(grid.getCellVisibility(35, 35), VisibilityState.EXPLORED, 'far corner of entered room is explored');
    assert.equal(grid.isCellVisible(35, 35), false);
    assert.equal(grid.getCellVisibility(2, 2), VisibilityState.UNSEEN, 'other rooms stay unexplored');
  });

  it('maintains 3-stage Fog of War (Unexplored, Explored-not-visible, Visible) with distinct shroud layers', () => {
    const grid = createTestGrid(24, 24);
    grid.buildThemedFloor();
    // Start with all cells UNSEEN
    assert.equal(grid.getCellVisibility(2, 2), VisibilityState.UNSEEN);
    assert.equal(grid.isCellExplored(2, 2), false);
    assert.equal(grid.isCellVisible(2, 2), false);

    // Distinct 3D fog layers: opaque Unseen shroud + translucent Explored veil
    assert.ok(grid.fogUnseenInstanced, 'fogUnseenInstanced should be created');
    assert.ok(grid.fogExploredInstanced, 'fogExploredInstanced should be created');
    assert.equal(grid.fogUnseenInstanced.material.opacity, 1.0);
    assert.equal(grid.fogUnseenInstanced.material.transparent, false);
    assert.equal(grid.fogExploredInstanced.material.transparent, true);
    assert.ok(grid.fogExploredInstanced.material.opacity > 0.4 && grid.fogExploredInstanced.material.opacity < 0.65);

    // Place a player at (2, 2) -> near tiles become VISIBLE, far tile (22, 22) remains UNSEEN
    const mockPlayer = { isDead: () => false, gridPos: { x: 2, y: 2 }, surfaceId: 'surface_0' };
    grid.recomputeVisibility([mockPlayer]);
    assert.equal(grid.getCellVisibility(2, 2), VisibilityState.VISIBLE);
    assert.equal(grid.isCellVisible(4, 2), true);
    assert.equal(grid.isCellExplored(4, 2), true);
    assert.equal(grid.getCellVisibility(22, 22), VisibilityState.UNSEEN);

    // Move player far away to (20, 20) -> previously seen (2, 2) transitions to EXPLORED (not visible)
    mockPlayer.gridPos = { x: 20, y: 20 };
    grid.recomputeVisibility([mockPlayer]);
    assert.equal(grid.getCellVisibility(2, 2), VisibilityState.EXPLORED);
    assert.equal(grid.isCellExplored(2, 2), true);
    assert.equal(grid.isCellVisible(2, 2), false);
    assert.equal(grid.getCellVisibility(20, 20), VisibilityState.VISIBLE);
    assert.equal(grid.getCellVisibility(2, 22), VisibilityState.UNSEEN);

    // Disabling fog hides both layers without wiping underlying explored state
    grid.setFogEnabled(false);
    assert.equal(grid.fogUnseenInstanced.visible, false);
    assert.equal(grid.fogExploredInstanced.visible, false);
    assert.equal(grid.isCellVisible(2, 2), true);
    grid.setFogEnabled(true);
    assert.equal(grid.getCellVisibility(2, 2), VisibilityState.EXPLORED);
  });

  it('distinguishes open cliff-edge void tiles from solid wall slams in resolveKnockback', () => {
    const grid = new GridManager(new THREE.Scene(), 2);
    grid.initialize(6, 6);
    grid.setVoid(3, 2, true);
    grid.cells[3][2].cover = CoverType.NONE; // open cliff edge (not walled void)
    grid.cells[1][2].cover = CoverType.WALL;

    const cliffKb = grid.resolveKnockback({ x: 2, y: 2 }, { x: 1, y: 0 });
    assert.equal(cliffKb.moved, false);
    assert.equal(cliffKb.cliffEdge, true);
    assert.equal(cliffKb.hitObstacle, false);

    const wallKb = grid.resolveKnockback({ x: 2, y: 2 }, { x: -1, y: 0 });
    assert.equal(wallKb.moved, false);
    assert.equal(wallKb.cliffEdge, false);
    assert.equal(wallKb.hitObstacle, true);
  });
});
