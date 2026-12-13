export const GameMode = Object.freeze({
  FREE_EXPLORE: 'FREE_EXPLORE',
  OVERWATCH_AMBUSH: 'OVERWATCH_AMBUSH',
  TACTICAL_COMBAT: 'TACTICAL_COMBAT',
  TOWN_HUB: 'TOWN_HUB'
});

export const AlertState = Object.freeze({
  UNAWARE: 'UNAWARE',
  INVESTIGATING: 'INVESTIGATING',
  ALERTED: 'ALERTED',
  COMBAT: 'COMBAT'
});

export function normalizeDeg(deg) {
  const n = Number(deg) || 0;
  return ((n % 360) + 360) % 360;
}

export function angleDiffDeg(a, b) {
  const diff = Math.abs(normalizeDeg(a) - normalizeDeg(b));
  return diff > 180 ? 360 - diff : diff;
}

export function closestPointOnSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq <= 1e-8) {
    return { dist: Math.hypot(px - ax, pz - az), t: 0, closestX: ax, closestZ: az };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const closestX = ax + dx * t;
  const closestZ = az + dz * t;
  return {
    dist: Math.hypot(px - closestX, pz - closestZ),
    t,
    closestX,
    closestZ
  };
}

export function pointToSegmentDistance(px, pz, ax, az, bx, bz) {
  return closestPointOnSegment(px, pz, ax, az, bx, bz).dist;
}

function getWorldXZ(obj) {
  if (!obj) return { x: 0, y: 0, z: 0 };
  if (obj.mesh?.position) {
    return { x: obj.mesh.position.x, y: obj.mesh.position.y, z: obj.mesh.position.z };
  }
  if (obj.worldPos) {
    return { x: obj.worldPos.x ?? 0, y: obj.worldPos.y ?? 0, z: obj.worldPos.z ?? 0 };
  }
  if (typeof obj.x === 'number' && typeof obj.z === 'number') {
    return { x: obj.x, y: obj.y ?? 0, z: obj.z };
  }
  if (obj.gridPos) {
    return { x: (obj.gridPos.x + 0.5) * 2, y: 0, z: (obj.gridPos.y + 0.5) * 2 };
  }
  return { x: 0, y: 0, z: 0 };
}

/**
 * Generates CoverAnchorNodes along every exposed walkable side of LOW (HALF = 1)
 * and HIGH (FULL = 2, WALL = 3) obstacles on every surface in the grid.
 */
export function buildCoverAnchorNodesFromGrid(grid) {
  if (grid?.isNavWorld3D) return grid.coverAnchors?.length ? grid.coverAnchors : grid.buildCoverAnchors();
  const anchors = [];
  if (!grid || !grid.cells) return anchors;

  const ts = grid.tileSize || 2;
  const storeyHeight = 3.0;
  const surfaceIds = new Set(['surface_0']);
  if (grid.surfaceRegistry?.surfaces) {
    for (const id of grid.surfaceRegistry.surfaces.keys()) {
      surfaceIds.add(id);
    }
  }

  const dirs = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 }
  ];

  for (const surfaceId of surfaceIds) {
    const surfaceMeta = grid.surfaceRegistry?.getSurface?.(surfaceId);
    const minX = surfaceMeta?.bounds?.minX ?? 0;
    const maxX = surfaceMeta?.bounds?.maxX ?? (grid.width - 1);
    const minY = surfaceMeta?.bounds?.minY ?? 0;
    const maxY = surfaceMeta?.bounds?.maxY ?? (grid.height - 1);

    for (let gx = minX; gx <= maxX; gx++) {
      for (let gy = minY; gy <= maxY; gy++) {
        const cell = grid.getCell?.(gx, gy, surfaceId);
        if (!cell || cell.isVoid || !cell.cover || cell.cover === 0) continue;

        const isLow = cell.cover === 1;
        const coverType = isLow ? 'LOW' : 'HIGH';
        const maxHp = isLow ? 40 : 90;
        const elevY = (cell.elevation ?? surfaceMeta?.elevation ?? 0) * storeyHeight;

        for (const { dx, dy } of dirs) {
          const nx = gx + dx;
          const ny = gy + dy;
          const neighbor = grid.getCell?.(nx, ny, surfaceId);
          if (!neighbor || neighbor.isVoid || neighbor.cover !== 0) continue;
          const nElevY = (neighbor.elevation ?? surfaceMeta?.elevation ?? 0) * storeyHeight;
          if (Math.abs(nElevY - elevY) > 1.2) continue;

          // Unit stands on neighbor side and faces across the cover (-dx, -dy)
          const braceFacingDeg = normalizeDeg((Math.atan2(-dy, -dx) * 180) / Math.PI);
          anchors.push({
            id: `anchor_${surfaceId}_${gx}_${gy}_${dx}_${dy}`,
            gridPos: { x: gx, y: gy, surfaceId },
            snapGridPos: { x: nx, y: ny, surfaceId },
            coverType,
            snapPosition: {
              x: (gx + 0.5 + dx * 0.72) * ts,
              y: nElevY,
              z: (gy + 0.5 + dy * 0.72) * ts
            },
            braceFacingDeg,
            outwardNormal: { x: dx, z: dy },
            snapRadiusMeters: 2.5,
            hp: maxHp,
            maxHp,
            destroyed: false
          });
        }
      }
    }
  }

  return anchors;
}

export function createHazardZoneContract({
  id,
  shape = 'CIRCLE',
  layer = 'L0',
  element = 'FIRE',
  origin = { x: 0, y: 0, z: 0 },
  endPoint = null,
  radiusMeters = 2.6,
  widthMeters = 1.6,
  lengthMeters = 0,
  aimAngleDeg = 0,
  arcDeg = 60,
  volatility = 25,
  turnsRemaining = 3,
  sourceUnitId = null,
  surfaceId = 'surface_0'
} = {}) {
  const normalizedShape = shape === 'CAPSULE_BEAM' || shape === 'CONE_ARC' ? shape : 'CIRCLE';
  const normalizedLayer = layer === 'L2' ? 'L2' : 'L0';
  const normOrigin = {
    x: Number(origin?.x ?? 0),
    y: Number(origin?.y ?? 0),
    z: Number(origin?.z ?? 0)
  };
  let resolvedEnd = endPoint
    ? { x: Number(endPoint.x ?? 0), y: Number(endPoint.y ?? normOrigin.y), z: Number(endPoint.z ?? 0) }
    : null;
  if (normalizedShape === 'CAPSULE_BEAM' && !resolvedEnd) {
    const len = Number(lengthMeters || 6);
    const rad = (normalizeDeg(aimAngleDeg) * Math.PI) / 180;
    resolvedEnd = {
      x: normOrigin.x + Math.cos(rad) * len,
      y: normOrigin.y,
      z: normOrigin.z + Math.sin(rad) * len
    };
  }
  return {
    id: id || `hz_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    shape: normalizedShape,
    layer: normalizedLayer,
    element: String(element || 'FIRE').toUpperCase(),
    origin: normOrigin,
    endPoint: resolvedEnd,
    radiusMeters: Number(radiusMeters) || 2.6,
    widthMeters: Number(widthMeters) || 1.6,
    lengthMeters: Number(lengthMeters) || (resolvedEnd ? Math.hypot(resolvedEnd.x - normOrigin.x, resolvedEnd.z - normOrigin.z) : 0),
    aimAngleDeg: normalizeDeg(aimAngleDeg),
    arcDeg: Number(arcDeg) || 60,
    volatility: Math.max(0, Math.min(200, Number(volatility ?? 0))),
    turnsRemaining: Number(turnsRemaining ?? 3),
    sourceUnitId,
    surfaceId
  };
}

export function isPointInHazardZone(point, zone, yTolerance = 2.0) {
  if (!point || !zone || !zone.origin) return false;
  const px = Number(point.x ?? 0);
  const pz = Number(point.z ?? 0);
  if (typeof point.y === 'number' && typeof zone.origin.y === 'number') {
    if (Math.abs(point.y - zone.origin.y) > yTolerance) return false;
  }

  const ox = zone.origin.x;
  const oz = zone.origin.z;

  if (zone.shape === 'CAPSULE_BEAM' && zone.endPoint) {
    const dist = pointToSegmentDistance(px, pz, ox, oz, zone.endPoint.x, zone.endPoint.z);
    return dist <= (zone.widthMeters ?? 1.6) * 0.5 + 0.15;
  }

  if (zone.shape === 'CONE_ARC') {
    const dist = Math.hypot(px - ox, pz - oz);
    if (dist > (zone.radiusMeters ?? 4.0) + 0.1) return false;
    if (dist < 0.3) return true;
    const bearingDeg = (Math.atan2(pz - oz, px - ox) * 180) / Math.PI;
    return angleDiffDeg(zone.aimAngleDeg ?? 0, bearingDeg) <= (zone.arcDeg ?? 60) * 0.5;
  }

  return Math.hypot(px - ox, pz - oz) <= (zone.radiusMeters ?? 2.6) + 0.1;
}

export function doHazardZonesOverlap(a, b) {
  if (!a || !b || !a.origin || !b.origin) return false;
  if (Math.abs((a.origin.y ?? 0) - (b.origin.y ?? 0)) > 2.2) return false;

  const getSamplePoints = (z) => {
    const pts = [{ x: z.origin.x, z: z.origin.z, y: z.origin.y }];
    if (z.shape === 'CAPSULE_BEAM' && z.endPoint) {
      pts.push({
        x: (z.origin.x + z.endPoint.x) * 0.5,
        z: (z.origin.z + z.endPoint.z) * 0.5,
        y: z.origin.y
      });
      pts.push({ x: z.endPoint.x, z: z.endPoint.z, y: z.endPoint.y });
    } else if (z.shape === 'CONE_ARC') {
      const r = (z.radiusMeters || 4) * 0.6;
      const rad = (normalizeDeg(z.aimAngleDeg) * Math.PI) / 180;
      pts.push({ x: z.origin.x + Math.cos(rad) * r, z: z.origin.z + Math.sin(rad) * r, y: z.origin.y });
    }
    return pts;
  };

  if (a.shape === 'CIRCLE' && b.shape === 'CIRCLE') {
    return Math.hypot(a.origin.x - b.origin.x, a.origin.z - b.origin.z) <= (a.radiusMeters || 2.5) + (b.radiusMeters || 2.5);
  }

  const ptsA = getSamplePoints(a);
  const ptsB = getSamplePoints(b);
  return ptsA.some((p) => isPointInHazardZone(p, b)) || ptsB.some((p) => isPointInHazardZone(p, a));
}

/**
 * Checks whether a continuous 3D line of sight or beam vector is occluded by
 * HIGH cover (FULL / WALL) or atmospheric L2 smoke/steam zones.
 */
export function isSegmentBlockedByCoverOrSmoke(fromPos, toPos, grid, hazardZones = [], opts = {}) {
  if (grid?.isNavWorld3D) return !grid.hasLineOfSight3D(fromPos, toPos, hazardZones);
  const { blockByHighCover = true, blockBySmoke = true } = opts;
  const f = getWorldXZ(fromPos);
  const t = getWorldXZ(toPos);
  const dx = t.x - f.x;
  const dz = t.z - f.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return false;

  const ts = grid?.tileSize || 2;
  const startCell = grid?.worldToGrid?.({ x: f.x, z: f.z }) ?? { x: Math.floor(f.x / ts), y: Math.floor(f.z / ts) };
  const endCell = grid?.worldToGrid?.({ x: t.x, z: t.z }) ?? { x: Math.floor(t.x / ts), y: Math.floor(t.z / ts) };
  const surfaceId = fromPos?.surfaceId || 'surface_0';

  const steps = Math.max(4, Math.ceil(dist / 0.45));
  for (let i = 1; i < steps; i++) {
    const ratio = i / steps;
    const sx = f.x + dx * ratio;
    const sy = f.y + (t.y - f.y) * ratio;
    const sz = f.z + dz * ratio;

    if (blockBySmoke && Array.isArray(hazardZones) && hazardZones.length > 0) {
      for (const hz of hazardZones) {
        if (!hz || hz.layer !== 'L2') continue;
        if (hz.element === 'SMOKE' || hz.element === 'STEAM') {
          if (isPointInHazardZone({ x: sx, y: sy, z: sz }, hz, 2.4)) {
            return true;
          }
        }
      }
    }

    if (blockByHighCover && grid?.getCell) {
      const gx = Math.floor(sx / ts);
      const gy = Math.floor(sz / ts);
      if ((gx === startCell.x && gy === startCell.y) || (gx === endCell.x && gy === endCell.y)) continue;
      const cell = grid.getCell(gx, gy, surfaceId);
      if (!cell) continue;
      const cellBaseY = (cell.elevation || 0) * 3.0;
      const coverHeight = cell.cover === 3 ? 3.0 : cell.cover === 2 ? 2.1 : 0;
      if (coverHeight > 0 && sy >= cellBaseY - 0.5 && sy <= cellBaseY + coverHeight + 0.5) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Resolves circle-circle separation between solid units and keeps points out of solid walls/voids.
 */
export function resolveContinuousUnitCollision(pos, unitRadius = 0.45, otherUnits = [], grid = null, surfaceId = 'surface_0') {
  if (grid?.isNavWorld3D) return grid.resolveContinuousUnitCollision(pos, unitRadius, otherUnits);
  const out = { x: Number(pos.x ?? 0), y: Number(pos.y ?? 0), z: Number(pos.z ?? 0) };
  const ts = grid?.tileSize || 2;

  for (let pass = 0; pass < 3; pass++) {
    for (const other of otherUnits || []) {
      if (!other || other.isDead?.() || other.isHiddenInReserve) continue;
      if (other.surfaceId && surfaceId && other.surfaceId !== surfaceId) continue;
      const op = getWorldXZ(other);
      const otherRad = other.bodyRadius ?? 0.45;
      const minSep = unitRadius + otherRad + 0.08;
      let dx = out.x - op.x;
      let dz = out.z - op.z;
      let dist = Math.hypot(dx, dz);
      if (dist < minSep) {
        if (dist < 1e-4) {
          dx = 1;
          dz = 0;
          dist = 1;
        }
        const push = minSep - dist;
        out.x += (dx / dist) * push;
        out.z += (dz / dist) * push;
      }
    }
  }

  if (grid?.getCell) {
    const clampDist = (grid.width || 16) * ts - ts * 0.4;
    out.x = Math.max(ts * 0.4, Math.min(clampDist, out.x));
    out.z = Math.max(ts * 0.4, Math.min((grid.height || 16) * ts - ts * 0.4, out.z));

    const gx = Math.floor(out.x / ts);
    const gy = Math.floor(out.z / ts);
    const curCell = grid.getCell(gx, gy, surfaceId);
    if (!curCell || curCell.isVoid || (curCell.cover ?? 0) !== 0) {
      // Fall back toward original walkable coordinate
      const origX = Number(pos.x ?? out.x);
      const origZ = Number(pos.z ?? out.z);
      const ogx = Math.floor(origX / ts);
      const ogy = Math.floor(origZ / ts);
      const origCell = grid.getCell(ogx, ogy, surfaceId);
      if (origCell && !origCell.isVoid && (origCell.cover ?? 0) === 0) {
        out.x = origX;
        out.z = origZ;
      }
    }
  }

  return out;
}

export function buildUnitContract(unit) {
  if (!unit) return null;
  const wp = getWorldXZ(unit);
  const stats = unit.getResolvedStats?.() || {};
  return {
    id: unit.id,
    name: unit.data?.name || unit.id,
    faction: unit.data?.faction || 'NEUTRAL',
    archetype: unit.data?.archetype || 'unknown',
    position: wp,
    surfaceId: unit.surfaceId || 'surface_0',
    facingDeg: normalizeDeg(unit.facingAngleDeg ?? 0),
    bodyRadius: unit.bodyRadius ?? 0.45,
    isHiddenInReserve: Boolean(unit.isHiddenInReserve),
    alertState: unit.alertState || AlertState.UNAWARE,
    suspicionPct: Number(unit.suspicionPct ?? 0),
    visionCone: {
      rangeMeters: unit.visionCone?.rangeMeters ?? 11.0,
      halfAngleDeg: unit.visionCone?.halfAngleDeg ?? 50,
      blockedByHighCover: unit.visionCone?.blockedByHighCover ?? true
    },
    ap: Number(unit.ap ?? 2),
    reactionCharges: Number(unit.reactionCharges ?? 1),
    focus: Number(unit.focus ?? 0),
    overdrivePct: Number(unit.overdrive ?? 0),
    maxMoveMeters: Number(unit.getMaxMoveMeters?.() ?? 8.0),
    hasMovedThisTurn: Boolean(unit.hasMovedThisTurn),
    coverState: {
      inCover: Boolean(unit.coverState?.inCover),
      coverType: unit.coverState?.coverType || 'NONE',
      anchorId: unit.coverState?.anchorId || null,
      isBraced: Boolean(unit.coverState?.isBraced)
    },
    stats: {
      STR: stats.attributes?.str ?? unit.attributes?.str ?? 0,
      DEX: stats.attributes?.dex ?? unit.attributes?.dex ?? 0,
      INT: stats.attributes?.int ?? unit.attributes?.int ?? 0,
      FAI: stats.attributes?.fai ?? unit.attributes?.fai ?? 0
    },
    hp: Number(unit.hp ?? 0),
    maxHp: Number(unit.maxHp ?? 0),
    posture: Number(unit.posture ?? 0),
    maxPosture: Number(unit.maxPosture ?? 100),
    isStaggered: Boolean(unit.isStaggered),
    overwatchCone: unit.overwatchCone ? { ...unit.overwatchCone } : null
  };
}

export function buildGameStateContract(combat = null, roam = null, debugOverlayEnabled = false) {
  const mode = roam?.mode || (combat?.state && combat.state !== 'IDLE' ? GameMode.TACTICAL_COMBAT : GameMode.FREE_EXPLORE);
  const playerUnits = (combat?.units || roam?.partyUnits || []).filter(
    (u) => u.data?.faction === 0 || u.data?.faction === 'RADIANT'
  );
  return {
    mode,
    activeScoutId: roam?.activeScout?.id || playerUnits.find((u) => !u.isHiddenInReserve)?.id || playerUnits[0]?.id || null,
    squadIds: playerUnits.map((u) => u.id),
    debugOverlayEnabled: Boolean(debugOverlayEnabled),
    activeTurnUnitId: combat?.activeUnit?.id || null,
    turnQueue: typeof combat?.getTurnOrderPreview === 'function'
      ? combat.getTurnOrderPreview(8).map((entry) => entry.unit?.id || entry.id)
      : []
  };
}
