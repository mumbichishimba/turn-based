import * as THREE from 'three';
import { CoverType, VisibilityState } from '../../battle/gridManager.js';
import { STOREY_HEIGHT } from '../navigation/surfaceRegistry.js';
import {
  ENV_MATS,
  getTextureForKind,
  createBrazierProp,
  createAetherCrystalProp,
  createRuinedArchwayProp,
  createHeraldicBannerProp,
  createRisingMistField,
  createWaterfallRibbonProp
} from '../../scene/proceduralMaterials.js';

export const FIXED_SHELL_SIZE = 36;

export function createStructureBuildContext(grid, originX, originY, shellSize = FIXED_SHELL_SIZE, opts = {}) {
  const ts = grid.tileSize || 2;
  const roomId = opts.roomId ?? 0;
  const prefix = opts.prefix || `struct_${roomId}_`;
  const cliffside = Boolean(opts.cliffside);
  const reg = grid.surfaceRegistry;
  const matCache = new Map();

  const getMat = (colorHex, options = {}, forceFresh = false) => {
    const texKind = options.textureKind ?? null;
    const key = `${colorHex}_${texKind || 'flat'}_${options.roughness ?? 0.8}_${options.metalness ?? 0.12}_${options.emissive ?? 0}_${options.emissiveIntensity ?? 0}_${options.transparent ? 1 : 0}_${options.opacity ?? 1}_${options.side ?? 0}`;
    if (!forceFresh && matCache.has(key)) return matCache.get(key);
    const tex = texKind ? getTextureForKind(texKind) : null;
    const effectiveColor = tex
      ? new THREE.Color(colorHex).lerp(new THREE.Color(0xffffff), 0.45)
      : colorHex;
    const mat = new THREE.MeshStandardMaterial({
      color: effectiveColor,
      map: options.map ?? tex ?? null,
      bumpMap: options.bumpMap ?? tex ?? null,
      bumpScale: tex ? (options.bumpScale ?? (texKind === 'wall' ? 0.16 : 0.12)) : 0,
      roughness: options.roughness ?? 0.8,
      metalness: options.metalness ?? 0.12,
      emissive: options.emissive ?? 0x000000,
      emissiveIntensity: options.emissiveIntensity ?? 0,
      transparent: Boolean(options.transparent),
      opacity: options.opacity ?? 1,
      side: options.side ?? THREE.FrontSide
    });
    if (!forceFresh) matCache.set(key, mat);
    return mat;
  };

  const toGrid = (lx, ly) => ({ x: originX + lx, y: originY + ly });

  const toWorld = (lx, ly, yOffset = 0, surfaceId = 'surface_0') => {
    const { x, y } = toGrid(lx, ly);
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const baseY =
      surfaceId === 'surface_0'
        ? (grid.inBounds(ix, iy) ? grid.getElevationY(ix, iy, 'surface_0') : 0)
        : (reg.getSurface(surfaceId)?.worldY ?? 0);
    return new THREE.Vector3((x + 0.5) * ts, baseY + yOffset, (y + 0.5) * ts);
  };

  const getLocalCell = (lx, ly, surfaceId = 'surface_0') => {
    const { x, y } = toGrid(lx, ly);
    return grid.getCell(x, y, surfaceId);
  };

  const setCoverCell = (surfaceId, lx, ly, coverType, isVisual = false) => {
    const cell = getLocalCell(lx, ly, surfaceId);
    if (!cell || cell.isVoid) return;
    cell.cover = coverType;
    if (isVisual) cell.visual = true;
  };

  const fillGroundRect = (lx, ly, w, h, patch = {}) => {
    for (let dx = 0; dx < w; dx++) {
      for (let dy = 0; dy < h; dy++) {
        const gx = originX + lx + dx;
        const gy = originY + ly + dy;
        if (!grid.inBounds(gx, gy)) continue;
        const c = grid.cells[gx][gy];
        if (patch.isVoid !== undefined) c.isVoid = patch.isVoid;
        if (patch.cover !== undefined) c.cover = patch.cover;
        if (patch.elevation !== undefined) {
          c.elevation = patch.elevation;
          c.worldY = patch.elevation * STOREY_HEIGHT;
        }
        if (patch.terrain !== undefined) c.terrain = patch.terrain;
        if (patch.visual !== undefined) c.visual = patch.visual;
        if (patch.isBrazier !== undefined) c.isBrazier = patch.isBrazier;
        if (patch.isBridge !== undefined) c.isBridge = patch.isBridge;
        if (patch.isFragileBridge !== undefined) c.isFragileBridge = patch.isFragileBridge;
        if (patch.bridgeIntact !== undefined) c.bridgeIntact = patch.bridgeIntact;
        c.roomId = roomId;
      }
    }
  };

  const addBox = (parent, lx, ly, wTiles, heightWorld, dTiles, yBottomWorld, color, matOpts = {}, forceFreshMat = false, matBucket = null) => {
    const { x, y } = toGrid(lx, ly);
    const mat = getMat(color, matOpts, forceFreshMat);
    if (matBucket && !matBucket.includes(mat)) matBucket.push(mat);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(wTiles * ts, heightWorld, dTiles * ts),
      mat
    );
    mesh.position.set(
      (x + wTiles * 0.5) * ts,
      yBottomWorld + heightWorld * 0.5,
      (y + dTiles * 0.5) * ts
    );
    mesh.castShadow = matOpts.castShadow ?? true;
    mesh.receiveShadow = matOpts.receiveShadow ?? true;
    (parent || grid.geometryGroup).add(mesh);
    return mesh;
  };

  const addDeck = (
    localId,
    elevation,
    rect,
    {
      color = 0xcbd5e1,
      edgeColor = 0xe2e8f0,
      surfaceType = 'floor',
      textureKind = 'flagstone',
      pillars = false,
      pillarBaseY = 0,
      thickness = 0.28,
      cutaway = false
    } = {}
  ) => {
    const id = `${prefix}${localId}`;
    const gx = originX + rect.x;
    const gy = originY + rect.y;
    const bounds = { x: gx, y: gy, w: rect.w, h: rect.h };
    const worldY = elevation * STOREY_HEIGHT;

    const mat = getMat(color, { textureKind: textureKind ?? (surfaceType === 'bridge' ? 'wood' : 'flagstone'), roughness: 0.82, metalness: 0.1 }, cutaway);
    const surf = reg.registerSurface({
      id,
      roomId,
      elevation,
      worldY,
      bounds,
      surfaceType
    });

    for (let x = gx; x < gx + rect.w; x++) {
      for (let y = gy; y < gy + rect.h; y++) {
        reg.setSurfaceCell(id, x, y, {
          x,
          y,
          cover: CoverType.NONE,
          occupant: null,
          elevation,
          worldY,
          isStair: false,
          isVoid: false,
          visibility: VisibilityState.VISIBLE,
          roomId
        });
      }
    }

    const deckGeo = new THREE.BoxGeometry(rect.w * ts, thickness, rect.h * ts);
    const deck = new THREE.Mesh(deckGeo, mat);
    deck.position.set((gx + rect.w * 0.5) * ts, worldY - thickness * 0.5, (gy + rect.h * 0.5) * ts);
    deck.receiveShadow = true;
    deck.castShadow = elevation > 0;
    deck.userData = { surfaceId: id };
    grid.walkableMeshes.push(deck);
    grid.geometryGroup.add(deck);
    surf.mesh = deck;
    surf.material = mat;

    if (edgeColor !== null) {
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(rect.w * ts, thickness + 0.02, rect.h * ts)),
        new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: 0.45 })
      );
      wire.position.copy(deck.position);
      grid.geometryGroup.add(wire);
    }

    if (pillars && elevation > 0 && worldY - pillarBaseY > 0.4) {
      const h = worldY - pillarBaseY - thickness * 0.5;
      const offsets = [
        [0.2, 0.2],
        [rect.w - 0.55, 0.2],
        [0.2, rect.h - 0.55],
        [rect.w - 0.55, rect.h - 0.55]
      ];
      for (const [ox, oy] of offsets) {
        addBox(grid.geometryGroup, rect.x + ox, rect.y + oy, 0.35, h, 0.35, pillarBaseY, 0xb8c4d4, { textureKind: 'wall', roughness: 0.85 });
      }
    }

    return id;
  };

  /**
   * Builds a bidirectional staircase between `fromSurf` and `toSurf`.
   */
  const addStaircase = (
    localId,
    fromSurf,
    toSurf,
    fromCells,
    toCells,
    midSlices = [],
    { color = 0xd2dce8, blockLowerUnder = true } = {}
  ) => {
    const e1 = fromSurf === 'surface_0' ? 0 : (reg.getSurface(fromSurf)?.elevation ?? 0);
    const e2 = toSurf === 'surface_0' ? 0 : (reg.getSurface(toSurf)?.elevation ?? 1);
    const wy1 = e1 * STOREY_HEIGHT;
    const wy2 = e2 * STOREY_HEIGHT;

    if (!midSlices.length) {
      for (let i = 0; i < Math.min(fromCells.length, toCells.length); i++) {
        const fc = toGrid(fromCells[i].x, fromCells[i].y);
        const tc = toGrid(toCells[i].x, toCells[i].y);
        reg.registerConnector({
          id: `${prefix}${localId}_dir_${i}`,
          type: 'stair',
          fromSurfaceId: fromSurf,
          toSurfaceId: toSurf,
          fromCell: fc,
          toCell: tc,
          bidirectional: true,
          cost: 1
        });
      }
    } else {
      const stairSurfId = `${prefix}stair_${localId}`;
      const allMid = midSlices.flat().map((c) => toGrid(c.x, c.y));
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const c of allMid) {
        if (c.x < minX) minX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.x > maxX) maxX = c.x;
        if (c.y > maxY) maxY = c.y;
      }
      const stairMat = getMat(color, { textureKind: 'sandstone', roughness: 0.78, metalness: 0.12 });
      const midElev = (e1 + e2) * 0.5;
      const stairSurf = reg.registerSurface({
        id: stairSurfId,
        roomId,
        elevation: midElev,
        worldY: midElev * STOREY_HEIGHT,
        bounds: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
        surfaceType: 'ramp'
      });

      const sliceCount = midSlices.length;
      midSlices.forEach((slice, sIdx) => {
        const frac = (sIdx + 1) / (sliceCount + 1);
        const stepEle = e1 + (e2 - e1) * frac;
        const stepWy = wy1 + (wy2 - wy1) * frac;
        for (const localPt of slice) {
          const gp = toGrid(localPt.x, localPt.y);
          reg.setSurfaceCell(stairSurfId, gp.x, gp.y, {
            x: gp.x,
            y: gp.y,
            cover: CoverType.NONE,
            occupant: null,
            elevation: stepEle,
            worldY: stepWy,
            isStair: false,
            isVoid: false,
            visibility: VisibilityState.VISIBLE,
            roomId
          });
          if (blockLowerUnder && grid.inBounds(gp.x, gp.y)) {
            const under = grid.getCell(gp.x, gp.y, fromSurf);
            if (under && !under.isVoid) {
              under.cover = CoverType.WALL;
              under.visual = true;
            }
          }
        }
      });

      const firstSlice = midSlices[0];
      const lastSlice = midSlices[midSlices.length - 1];
      for (let i = 0; i < Math.min(fromCells.length, firstSlice.length); i++) {
        reg.registerConnector({
          id: `${prefix}${localId}_in_${i}`,
          type: 'stair',
          fromSurfaceId: fromSurf,
          toSurfaceId: stairSurfId,
          fromCell: toGrid(fromCells[i].x, fromCells[i].y),
          toCell: toGrid(firstSlice[i].x, firstSlice[i].y),
          bidirectional: true,
          cost: 1
        });
      }
      for (let i = 0; i < Math.min(toCells.length, lastSlice.length); i++) {
        reg.registerConnector({
          id: `${prefix}${localId}_out_${i}`,
          type: 'stair',
          fromSurfaceId: stairSurfId,
          toSurfaceId: toSurf,
          fromCell: toGrid(lastSlice[i].x, lastSlice[i].y),
          toCell: toGrid(toCells[i].x, toCells[i].y),
          bidirectional: true,
          cost: 1
        });
      }

      const firstAvg = fromCells.reduce((acc, c) => ({ x: acc.x + c.x, y: acc.y + c.y }), { x: 0, y: 0 });
      firstAvg.x /= fromCells.length;
      firstAvg.y /= fromCells.length;
      const lastAvg = toCells.reduce((acc, c) => ({ x: acc.x + c.x, y: acc.y + c.y }), { x: 0, y: 0 });
      lastAvg.x /= toCells.length;
      lastAvg.y /= toCells.length;

      const p1 = new THREE.Vector3((originX + firstAvg.x + 0.5) * ts, wy1, (originY + firstAvg.y + 0.5) * ts);
      const p2 = new THREE.Vector3((originX + lastAvg.x + 0.5) * ts, wy2, (originY + lastAvg.y + 0.5) * ts);
      const mid = p1.clone().lerp(p2, 0.5);
      const len = p1.distanceTo(p2);
      const horizDelta = Math.hypot(p2.x - p1.x, p2.z - p1.z);
      const widthTiles = Math.max(1, fromCells.length);
      const rampGeo = new THREE.BoxGeometry(widthTiles * ts * 0.94, 0.24, len);
      const rampMesh = new THREE.Mesh(rampGeo, stairMat);
      rampMesh.position.set(mid.x, mid.y - 0.1, mid.z);
      rampMesh.lookAt(p2.x, p2.y - 0.1, p2.z);
      rampMesh.castShadow = true;
      rampMesh.receiveShadow = true;
      rampMesh.userData = { surfaceId: stairSurfId };
      grid.walkableMeshes.push(rampMesh);
      grid.geometryGroup.add(rampMesh);
      stairSurf.mesh = rampMesh;
      stairSurf.material = stairMat;

      const treadSteps = Math.max(5, Math.round(horizDelta * 1.2));
      const treadMat = getMat(0xe6dfd2, { textureKind: 'flagstone', roughness: 0.8 });
      const treadGeo = new THREE.BoxGeometry(widthTiles * ts * 0.88, 0.08, 0.24);
      for (let s = 1; s < treadSteps; s++) {
        const t = s / treadSteps;
        const tp = p1.clone().lerp(p2, t);
        const tread = new THREE.Mesh(treadGeo, treadMat);
        tread.position.set(tp.x, tp.y + 0.02, tp.z);
        tread.rotation.y = Math.atan2(p2.x - p1.x, p2.z - p1.z);
        tread.castShadow = true;
        tread.receiveShadow = true;
        grid.geometryGroup.add(tread);
      }
    }
  };

  const addDropLedge = (localId, fromSurf, toSurf, fromCells, toCells) => {
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const dropGeo = new THREE.PlaneGeometry(ts * 0.72, 0.32);
    for (let i = 0; i < Math.min(fromCells.length, toCells.length); i++) {
      const fc = toGrid(fromCells[i].x, fromCells[i].y);
      const tc = toGrid(toCells[i].x, toCells[i].y);
      reg.registerConnector({
        id: `${prefix}${localId}_drop_${i}`,
        type: 'drop',
        fromSurfaceId: fromSurf,
        toSurfaceId: toSurf,
        fromCell: fc,
        toCell: tc,
        bidirectional: false,
        cost: 1
      });
      const marker = new THREE.Mesh(dropGeo, dropMat);
      marker.rotation.x = -Math.PI / 2;
      marker.position.copy(grid.gridToWorld(fc.x, fc.y, 0.06, fromSurf));
      const dx = Math.sign(tc.x - fc.x);
      const dy = Math.sign(tc.y - fc.y);
      marker.position.x += dx * ts * 0.35;
      marker.position.z += dy * ts * 0.35;
      if (dx !== 0) marker.rotation.z = Math.PI / 2;
      grid.geometryGroup.add(marker);
    }
  };

  const addWalls = (
    surfaceId,
    elevation,
    rects,
    {
      color = 0xc2cedd,
      trimColor = 0xe2e8f0,
      textureKind = 'wall',
      height = 2.85,
      cutaway = false,
      cutawayBounds = null,
      cutawayElevation = elevation + 0.1
    } = {}
  ) => {
    const group = cutaway ? new THREE.Group() : grid.geometryGroup;
    const matBucket = cutaway ? [] : null;
    const baseY = surfaceId === 'surface_0' ? elevation * STOREY_HEIGHT : (reg.getSurface(surfaceId)?.worldY ?? elevation * STOREY_HEIGHT);

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const r of rects) {
      for (let dx = 0; dx < r.w; dx++) {
        for (let dy = 0; dy < r.h; dy++) {
          setCoverCell(surfaceId, r.x + dx, r.y + dy, CoverType.WALL, true);
        }
      }
      addBox(group, r.x + 0.04, r.y + 0.04, r.w - 0.08, height, r.h - 0.08, baseY, color, { textureKind, roughness: 0.86 }, cutaway, matBucket);
      if (trimColor !== null) {
        addBox(group, r.x, r.y, r.w, 0.18, r.h, baseY + height, trimColor, { textureKind: 'sandstone', roughness: 0.72 }, cutaway, matBucket);
      }
      minX = Math.min(minX, originX + r.x);
      minY = Math.min(minY, originY + r.y);
      maxX = Math.max(maxX, originX + r.x + r.w - 1);
      maxY = Math.max(maxY, originY + r.y + r.h - 1);
    }

    if (cutaway) {
      grid.geometryGroup.add(group);
      const bounds = cutawayBounds
        ? { x: originX + cutawayBounds.x, y: originY + cutawayBounds.y, w: cutawayBounds.w, h: cutawayBounds.h }
        : { x: minX, y: minY, w: Math.max(1, maxX - minX + 1), h: Math.max(1, maxY - minY + 1) };
      grid.registerCutawayGroup({
        id: `${prefix}walls_${Math.round(elevation * 10)}_${minX}_${minY}`,
        bounds,
        elevation: cutawayElevation,
        group,
        materials: matBucket,
        hideWhenUnder: false
      });
    }
    return group;
  };

  const addCutawayRoof = (localId, localBounds, roofElevation, buildFn) => {
    const group = new THREE.Group();
    const materials = [];
    const baseY = roofElevation * STOREY_HEIGHT;
    const roofHelpers = {
      addRoofBox: (lx, ly, w, h, d, yOff, color, opts = {}) =>
        addBox(group, lx, ly, w, h, d, baseY + yOff, color, { textureKind: 'wood', ...opts }, true, materials),
      addRoofSlope: (lx, ly, w, d, height, yOff, color, opts = {}) => {
        const { x, y } = toGrid(lx, ly);
        const mat = getMat(color, { textureKind: 'wood', roughness: 0.82, ...opts }, true);
        materials.push(mat);
        const geo = new THREE.ConeGeometry(Math.SQRT1_2, height, 4);
        geo.rotateY(Math.PI / 4);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.scale.set(w * ts, 1, d * ts);
        mesh.position.set((x + w * 0.5) * ts, baseY + yOff + height * 0.5, (y + d * 0.5) * ts);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        return mesh;
      }
    };
    buildFn(roofHelpers, baseY);
    grid.geometryGroup.add(group);
    grid.registerCutawayGroup({
      id: `${prefix}roof_${localId}`,
      bounds: { x: originX + localBounds.x, y: originY + localBounds.y, w: localBounds.w, h: localBounds.h },
      elevation: roofElevation,
      group,
      materials,
      hideWhenUnder: true
    });
    return group;
  };

  const addPillar = (surfaceId, lx, ly, height = 2.8, color = 0xc8d3e2, radius = 0.44, markFullCover = true) => {
    if (markFullCover) setCoverCell(surfaceId, lx, ly, CoverType.FULL, true);
    const wp = toWorld(lx, ly, 0, surfaceId);
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.9, radius * 1.05, height, 8),
      getMat(color, { textureKind: 'wall', roughness: 0.78 })
    );
    col.position.set(wp.x, wp.y + height * 0.5, wp.z);
    col.castShadow = true;
    col.receiveShadow = true;
    grid.geometryGroup.add(col);
    return col;
  };

  const addBrazier = (surfaceId, lx, ly, markHalfCover = true, withLight = false) => {
    if (markHalfCover) setCoverCell(surfaceId, lx, ly, CoverType.HALF, true);
    const wp = toWorld(lx, ly, 0, surfaceId);
    const prop = createBrazierProp(wp.x, wp.y, wp.z, { withLight, animatedProps: grid.animatedProps });
    grid.geometryGroup.add(prop);
    return prop;
  };

  const addCrystalCluster = (surfaceId, lx, ly, scale = 1.1, violet = false, markHalfCover = true, withLight = false) => {
    if (markHalfCover) setCoverCell(surfaceId, lx, ly, CoverType.HALF, true);
    const wp = toWorld(lx, ly, 0, surfaceId);
    const prop = createAetherCrystalProp(wp.x, wp.y, wp.z, { scale, violet, withLight, animatedProps: grid.animatedProps });
    grid.geometryGroup.add(prop);
    return prop;
  };

  const addArchway = (surfaceId, lx, ly, rotY = 0, span = 5.4, height = 4.4) => {
    const wp = toWorld(lx, ly, 0, surfaceId);
    const arch = createRuinedArchwayProp(wp.x, wp.y, wp.z, rotY, span, height);
    grid.geometryGroup.add(arch);
    return arch;
  };

  const addBanner = (surfaceId, lx, ly, rotY = 0, isBlue = false, yOffset = 2.6) => {
    const wp = toWorld(lx, ly, yOffset, surfaceId);
    const banner = createHeraldicBannerProp(wp.x, wp.y, wp.z, rotY, isBlue);
    grid.geometryGroup.add(banner);
    return banner;
  };

  const addWaterfall = (lx, ly, yTopWorld, dropHeight = 6.0, width = 2.6, rotY = 0) => {
    const gp = toGrid(lx, ly);
    const wf = createWaterfallRibbonProp((gp.x + 0.5) * ts, yTopWorld, (gp.y + 0.5) * ts, dropHeight, width, rotY, grid.animatedProps);
    grid.geometryGroup.add(wf);
    return wf;
  };

  const addRiftVein = (lx, ly, wTiles, dTiles, yWorld = -2.95) => {
    const gp = toGrid(lx, ly);
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(wTiles * ts, 0.25, dTiles * ts),
      ENV_MATS.riftViolet
    );
    m.position.set((gp.x + wTiles * 0.5) * ts, yWorld, (gp.y + dTiles * 0.5) * ts);
    grid.geometryGroup.add(m);
    return m;
  };

  const addRisingMist = (lx1, ly1, lx2, ly2, yMin = -2.5, yMax = 2.0, count = 80, colorHex = 0x67e8f9) => {
    const g1 = toGrid(lx1, ly1);
    const g2 = toGrid(lx2, ly2);
    const pts = createRisingMistField({
      xMin: g1.x * ts,
      xMax: (g2.x + 1) * ts,
      zMin: g1.y * ts,
      zMax: (g2.y + 1) * ts,
      yMin,
      yMax,
      count,
      colorHex,
      animatedProps: grid.animatedProps
    });
    grid.geometryGroup.add(pts);
    return pts;
  };

  const addRelicAltar = (surfaceId, lx, ly) => {
    const wp = toWorld(lx, ly, 0, surfaceId);
    grid.spawnRelicAltarProp(wp.x, wp.z, wp.y);
    return { ...toGrid(lx, ly), surfaceId };
  };

  const mapSpawn = (lx, ly, surfaceId = 'surface_0') => ({ ...toGrid(lx, ly), surfaceId });

  return {
    grid,
    originX,
    originY,
    shellSize,
    roomId,
    cliffside,
    ts,
    prefix,
    ENV_MATS,
    getMat,
    toGrid,
    toWorld,
    getLocalCell,
    setCoverCell,
    fillGroundRect,
    addBox,
    addDeck,
    addStaircase,
    addDropLedge,
    addWalls,
    addCutawayRoof,
    addPillar,
    addBrazier,
    addCrystalCluster,
    addArchway,
    addBanner,
    addWaterfall,
    addRiftVein,
    addRisingMist,
    addRelicAltar,
    mapSpawn
  };
}
