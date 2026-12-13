import { StatusType } from '../data/statuses.js';
import { CoverType } from './gridManager.js';
import { angleDiffDeg, closestPointOnSegment, normalizeDeg } from './contracts.js';

export const DIRECTIONAL_ART_TIERS = Object.freeze({
  LIGHT: Object.freeze({
    apCost: 1,
    focusCost: 0,
    cooldown: 2,
    range: 3,
    rangeMeters: 6.0,
    widthMeters: 1.4,
    power: 1,
    poise: 1,
    postureDamage: 25
  }),
  STANDARD: Object.freeze({
    apCost: 1,
    focusCost: 1,
    cooldown: 2,
    range: 5,
    rangeMeters: 10.0,
    widthMeters: 1.8,
    power: 1.25,
    poise: 2,
    postureDamage: 50
  }),
  EMPOWERED: Object.freeze({
    apCost: 2,
    focusCost: 2,
    cooldown: 3,
    range: 6,
    rangeMeters: 12.0,
    widthMeters: 2.2,
    power: 1.6,
    poise: 3,
    postureDamage: 75,
    pierceLowCover: true
  })
});

export const CLASS_ULTIMATES = Object.freeze({
  knight: Object.freeze({
    id: 'astral_greatsword_judgment',
    name: 'Astral Greatsword Judgment',
    range: 5,
    verticalWidthMeters: 1.5,
    verticalLengthMeters: 10.0,
    horizontalArcDeg: 120,
    horizontalRadiusMeters: 8.0
  }),
  pyromancer: Object.freeze({
    id: 'bijuu_dama_ignition',
    name: 'Bijuu-Dama Ignition',
    range: 7,
    rangeMeters: 14.0,
    blastRadiusMeters: 4.0,
    volatilityGain: 50
  }),
  lithomancer: Object.freeze({
    id: 'hoarah_loux_seismic_sundering',
    name: 'Hoarah Loux Seismic Sundering',
    range: 5,
    ringRadiusMeters: 7.0,
    fissureLengthMeters: 10.0,
    maxUnbracedBlock: 0.5
  }),
  illusionist: Object.freeze({
    id: 'detonating_singularity',
    name: 'Detonating Singularity',
    range: 6,
    rangeMeters: 12.0,
    pullMeters: 2.5,
    blastRadiusMeters: 5.0
  }),
  ranger: Object.freeze({
    id: 'chrono_snare_volley',
    name: 'Chrono-Snare Volley',
    range: 8,
    rangeMeters: 16.0,
    widthMeters: 1.6
  }),
  stormcaller: Object.freeze({
    id: 'storm_beam_kamehameha',
    name: 'Storm-Beam Kamehameha',
    range: 8,
    rangeMeters: 16.0,
    beamWidthMeters: 2.0
  })
});

export function shouldShowDirectionalAimIndicator({ shape = 'BEAM', stopAtFirstUnit = true, piercesUnits = false } = {}) {
  if (shape === 'ARC' || shape === 'CIRCLE') return true;
  return Boolean(piercesUnits) || stopAtFirstUnit === false;
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const radians = (degrees) => (degrees * Math.PI) / 180;
const degrees = (radiansValue) => (radiansValue * 180) / Math.PI;

function extractPosXZ(entity) {
  if (!entity) return { x: 0, z: 0 };
  if (entity.mesh?.position) return { x: entity.mesh.position.x, z: entity.mesh.position.z };
  if (entity.worldPos) return { x: entity.worldPos.x ?? 0, z: entity.worldPos.z ?? 0 };
  if (typeof entity.x === 'number' && typeof entity.z === 'number') return { x: entity.x, z: entity.z };
  if (entity.gridPos) return { x: entity.gridPos.x, z: entity.gridPos.y };
  if (typeof entity.x === 'number' && typeof entity.y === 'number') return { x: entity.x, z: entity.y };
  return { x: 0, z: 0 };
}

export function getAimAngleDeg(origin, target) {
  const o = extractPosXZ(origin);
  const t = extractPosXZ(target);
  return normalizeDeg(degrees(Math.atan2(t.z - o.z, t.x - o.x)));
}

export function classifyAttackArc(attackerOrPos, defender) {
  if (!attackerOrPos || !defender) return { arc: 'FRONT', deltaDeg: 0 };
  // Use continuous mesh coordinates when BOTH have meshes, else consistent grid/2D fallback
  const useWorld = Boolean(
    (attackerOrPos.mesh?.position || attackerOrPos.z !== undefined) &&
    (defender.mesh?.position || defender.z !== undefined)
  );
  const aPos = useWorld
    ? extractPosXZ(attackerOrPos)
    : (attackerOrPos.gridPos || attackerOrPos);
  const dPos = useWorld
    ? extractPosXZ(defender)
    : (defender.gridPos || defender);
  const ax = aPos.x ?? 0;
  const az = aPos.z ?? aPos.y ?? 0;
  const dx = dPos.x ?? 0;
  const dz = dPos.z ?? dPos.y ?? 0;
  const incomingAngle = normalizeDeg(degrees(Math.atan2(az - dz, ax - dx)));
  const facingAngle = normalizeDeg(defender.facingAngleDeg ?? 0);
  const deltaDeg = angleDiffDeg(incomingAngle, facingAngle);
  const arc = deltaDeg <= 60 ? 'FRONT' : deltaDeg <= 135 ? 'FLANK' : 'REAR';
  return { arc, deltaDeg };
}

export function getDirectionalRayCells(origin, angleDeg, range, grid, width = 1) {
  const angle = radians(angleDeg);
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const halfWidth = width / 2 + 0.02;
  const cells = [];

  for (let x = Math.max(0, Math.floor(origin.x - range)); x < Math.min(grid.width, Math.ceil(origin.x + range + 1)); x++) {
    for (let y = Math.max(0, Math.floor(origin.y - range)); y < Math.min(grid.height, Math.ceil(origin.y + range + 1)); y++) {
      const relX = x - origin.x;
      const relY = y - origin.y;
      const along = relX * dirX + relY * dirY;
      const across = Math.abs(relX * dirY - relY * dirX);
      if (along <= 0 || along > range + 0.001 || across > halfWidth) continue;
      const cell = grid.getCell(x, y, origin.surfaceId);
      if (cell && !cell.isVoid) cells.push({ x, y, along, cell });
    }
  }
  return cells.sort((a, b) => a.along - b.along);
}

export function getArcCells(origin, angleDeg, radius, arcDeg, grid) {
  const cells = [];
  for (let x = Math.max(0, Math.floor(origin.x - radius)); x < Math.min(grid.width, Math.ceil(origin.x + radius + 1)); x++) {
    for (let y = Math.max(0, Math.floor(origin.y - radius)); y < Math.min(grid.height, Math.ceil(origin.y + radius + 1)); y++) {
      const dx = x - origin.x;
      const dy = y - origin.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= 0 || distance > radius) continue;
      let difference = Math.abs(getAimAngleDeg(origin, { x, y }) - angleDeg);
      difference = Math.min(difference, 360 - difference);
      if (difference <= arcDeg / 2) cells.push({ x, y, distance, cell: grid.getCell(x, y, origin.surfaceId) });
    }
  }
  return cells.filter((cell) => cell.cell && !cell.cell.isVoid);
}

export function queryContinuousBeamTargets(originWorld, angleDeg, lengthMeters, widthMeters, units = [], grid = null, opts = {}) {
  const { stopAtHighCover = true, excludeUnitId = null, surfaceId = 'surface_0' } = opts;
  const ox = originWorld?.x ?? 0;
  const oy = originWorld?.y ?? 0;
  const oz = originWorld?.z ?? 0;
  const rad = radians(angleDeg);
  const dx = Math.cos(rad);
  const dz = Math.sin(rad);

  let effectiveLen = lengthMeters;
  let blockedByHighCover = false;
  if (stopAtHighCover && grid?.isNavWorld3D) {
    const oyFoot = Math.max(0, oy - 0.9);
    const steps = Math.max(6, Math.ceil(lengthMeters / 0.45));
    for (let i = 1; i <= steps; i++) {
      const dist = (i / steps) * lengthMeters;
      if (dist < 0.75) continue;
      const sx = ox + dx * dist;
      const sz = oz + dz * dist;
      if (!grid.hasLineOfSight3D({ x: ox, y: oyFoot, z: oz }, { x: sx, y: oyFoot, z: sz }, null)) {
        effectiveLen = dist;
        blockedByHighCover = true;
        break;
      }
    }
  } else if (stopAtHighCover && grid?.getCell) {
    const ts = grid.tileSize || 2;
    const steps = Math.max(6, Math.ceil(lengthMeters / 0.45));
    for (let i = 1; i <= steps; i++) {
      const dist = (i / steps) * lengthMeters;
      if (dist < 0.75) continue;
      const gx = Math.floor((ox + dx * dist) / ts);
      const gy = Math.floor((oz + dz * dist) / ts);
      const cell = grid.getCell(gx, gy, surfaceId);
      if (cell && isBlockingCover(cell)) {
        const cellY = (cell.elevation || 0) * 3.0;
        if (Math.abs(cellY - Math.max(0, oy - 0.9)) <= 2.4) {
          effectiveLen = dist;
          blockedByHighCover = true;
          break;
        }
      }
    }
  }

  const maxDy = opts.maxHeightDelta ?? 3.5;
  const endPoint = { x: ox + dx * effectiveLen, y: oy, z: oz + dz * effectiveLen };
  const halfW = (widthMeters || 1.6) * 0.5;
  const hitUnits = [];
  for (const u of units) {
    if (!u || u.isDead?.() || u.isHiddenInReserve || u.id === excludeUnitId) continue;
    const up = extractPosXZ(u);
    const uy = u.mesh?.position?.y ?? oy;
    if (Math.abs(uy - oy) > maxDy) continue;
    const seg = closestPointOnSegment(up.x, up.z, ox, oz, endPoint.x, endPoint.z);
    if (seg.dist <= halfW + (u.bodyRadius ?? 0.45)) {
      const along = (up.x - ox) * dx + (up.z - oz) * dz;
      if (along >= -0.2) hitUnits.push({ unit: u, along, distFromRay: seg.dist });
    }
  }
  hitUnits.sort((a, b) => a.along - b.along);
  return {
    hitUnits: hitUnits.map((h) => h.unit),
    hitsWithMeta: hitUnits,
    endPoint,
    effectiveLen,
    blockedByHighCover
  };
}

export function queryContinuousArcTargets(originWorld, angleDeg, radiusMeters, arcDeg, units = [], excludeUnitId = null, grid = null, opts = {}) {
  const ox = originWorld?.x ?? 0;
  const oy = originWorld?.y ?? 0;
  const oz = originWorld?.z ?? 0;
  const oyFoot = Math.max(0, oy - 0.9);
  const maxDy = opts.maxHeightDelta ?? 3.5;
  const checkWalls = Boolean(grid?.isNavWorld3D && opts.stopAtHighCover !== false);
  const halfArc = (arcDeg || 120) * 0.5;
  const normAim = normalizeDeg(angleDeg);
  const hits = [];
  for (const u of units) {
    if (!u || u.isDead?.() || u.isHiddenInReserve || u.id === excludeUnitId) continue;
    const up = extractPosXZ(u);
    const uy = u.mesh?.position?.y ?? oy;
    if (Math.abs(uy - oy) > maxDy) continue;
    const dist = Math.hypot(up.x - ox, up.z - oz);
    if (dist > radiusMeters + (u.bodyRadius ?? 0.45)) continue;
    if (checkWalls && !grid.hasLineOfSight3D({ x: ox, y: oyFoot, z: oz }, { x: up.x, y: Math.max(0, uy - 0.9), z: up.z }, null)) {
      continue;
    }
    if (dist <= 0.35) {
      hits.push({ unit: u, dist });
      continue;
    }
    const bearing = normalizeDeg(degrees(Math.atan2(up.z - oz, up.x - ox)));
    if (angleDiffDeg(normAim, bearing) <= halfArc) {
      hits.push({ unit: u, dist });
    }
  }
  hits.sort((a, b) => a.dist - b.dist);
  return hits.map((h) => h.unit);
}

export function queryContinuousCircleTargets(centerWorld, radiusMeters, units = [], excludeUnitId = null, grid = null, opts = {}) {
  const cx = centerWorld?.x ?? 0;
  const cy = centerWorld?.y ?? 0;
  const cz = centerWorld?.z ?? 0;
  const cyFoot = Math.max(0, cy - 0.9);
  const maxDy = opts.maxHeightDelta ?? 3.5;
  const checkWalls = Boolean(grid?.isNavWorld3D && opts.stopAtHighCover === true);
  const hits = [];
  for (const u of units) {
    if (!u || u.isDead?.() || u.isHiddenInReserve || u.id === excludeUnitId) continue;
    const up = extractPosXZ(u);
    const uy = u.mesh?.position?.y ?? cy;
    if (Math.abs(uy - cy) > maxDy) continue;
    const dist = Math.hypot(up.x - cx, up.z - cz);
    if (dist <= radiusMeters + (u.bodyRadius ?? 0.45)) {
      if (checkWalls && !grid.hasLineOfSight3D({ x: cx, y: cyFoot, z: cz }, { x: up.x, y: Math.max(0, uy - 0.9), z: up.z }, null)) {
        continue;
      }
      hits.push({ unit: u, dist });
    }
  }
  hits.sort((a, b) => a.dist - b.dist);
  return hits.map((h) => h.unit);
}

export function getDirectionalBlockPct(attacker, defender, options = {}) {
  if (!defender || defender.isDead?.() || defender.isStaggered || defender.hasStatus?.(StatusType.STAGGERED)) return 0;
  if (options.ignoreBlock) return 0;

  const { arc } = classifyAttackArc(attacker, defender);
  const stats = defender.getResolvedStats?.() || {};
  const anchored = defender.isAnchored ||
    stats.breakpoints?.str3 ||
    defender.attributes?.str >= 3;
  const offId = stats.offHand?.id && stats.offHand.id !== 'none' ? stats.offHand.id : null;
  const shieldId = offId || defender.loadout?.offHand?.id || defender.loadout?.offHandId;
  const hasShield = shieldId === 'tower_shield' || shieldId === 'parry_buckler';
  const braced = Boolean(
    defender.coverState?.isBraced ||
    defender.hasStatus?.(StatusType.BRACED) ||
    defender.hasStatus?.(StatusType.AEGIS_STANCE) ||
    defender.hasStatus?.(StatusType.HUNKERED)
  );

  let frontalBlock = Math.min(0.35, (defender.getEffectiveArmor?.() ?? defender.armor ?? 0) * 0.08);
  if (hasShield) frontalBlock += 0.35;
  if ((defender.shield ?? 0) > 0) frontalBlock += 0.15;
  if (braced) frontalBlock += 0.45;
  frontalBlock = clamp(frontalBlock, 0, 1);

  let block = 0;
  if (arc === 'FRONT') {
    block = frontalBlock;
  } else if (arc === 'FLANK') {
    // Flank arc: 0% to 40% of frontal block
    block = clamp(frontalBlock * 0.35, 0, 0.4);
  } else {
    // Rear arc (> 135 deg): 0% frontal/shield block
    block = 0;
  }

  const seismicBlock = defender.data?.seismicBlock === true;
  if (options.maxBlock !== undefined && !braced && !anchored && !seismicBlock) {
    block = Math.min(block, options.maxBlock);
  }
  return clamp(block, 0, 1);
}

export function applyDirectionalBlock(rawDamage, blockPct) {
  return Math.max(0, Math.round(rawDamage * (1 - clamp(blockPct, 0, 1))));
}

export function isBlockingCover(cell) {
  return cell?.cover === CoverType.FULL || cell?.cover === CoverType.WALL;
}
