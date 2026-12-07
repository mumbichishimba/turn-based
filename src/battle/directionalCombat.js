import { StatusType } from '../data/statuses.js';
import { CoverType } from './gridManager.js';

export const DIRECTIONAL_ART_TIERS = Object.freeze({
  LIGHT: Object.freeze({ apCost: 1, focusCost: 1, cooldown: 2, range: 3, power: 1, poise: 1 }),
  STANDARD: Object.freeze({ apCost: 1, focusCost: 1, cooldown: 2, range: 5, power: 1.25, poise: 2 }),
  EMPOWERED: Object.freeze({ apCost: 2, focusCost: 2, cooldown: 3, range: 6, power: 1.6, poise: 3, pierceLowCover: true })
});

export const CLASS_ULTIMATES = Object.freeze({
  knight: Object.freeze({ id: 'astral_greatsword_judgment', name: 'Astral Greatsword Judgment', range: 5 }),
  pyromancer: Object.freeze({ id: 'bijuu_dama_ignition', name: 'Bijuu-Dama Ignition', range: 7 }),
  lithomancer: Object.freeze({ id: 'hoarah_loux_seismic_sundering', name: 'Hoarah Loux Seismic Sundering', range: 5 }),
  illusionist: Object.freeze({ id: 'detonating_singularity', name: 'Detonating Singularity', range: 6 }),
  ranger: Object.freeze({ id: 'chrono_snare_volley', name: 'Chrono-Snare Volley', range: 8 }),
  stormcaller: Object.freeze({ id: 'storm_beam_kamehameha', name: 'Storm-Beam Kamehameha', range: 8 })
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const radians = (degrees) => degrees * Math.PI / 180;
const degrees = (radiansValue) => radiansValue * 180 / Math.PI;

export function getAimAngleDeg(origin, target) {
  return (degrees(Math.atan2(target.y - origin.y, target.x - origin.x)) + 360) % 360;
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

export function getDirectionalBlockPct(attacker, defender, options = {}) {
  if (!defender || defender.isDead?.() || defender.hasStatus?.(StatusType.STAGGERED)) return 0;
  if (options.ignoreBlock) return 0;

  const sourceAngle = getAimAngleDeg(defender.gridPos, attacker.gridPos);
  const facingAngle = defender.facingAngleDeg ?? 0;
  let difference = Math.abs(sourceAngle - facingAngle) % 360;
  difference = Math.min(difference, 360 - difference);
  const frontal = difference <= 45;
  const rear = difference >= 135;
  const stats = defender.getResolvedStats?.() || {};
  const anchored = defender.isAnchored ||
    stats.breakpoints?.str3 ||
    defender.attributes?.str >= 3;
  const shieldId = stats.offHand?.id || defender.loadout?.offHand?.id || defender.loadout?.offHandId;
  const hasShield = shieldId === 'tower_shield' || shieldId === 'parry_buckler';
  const braced = defender.hasStatus?.(StatusType.BRACED) ||
    defender.hasStatus?.(StatusType.AEGIS_STANCE) ||
    defender.hasStatus?.(StatusType.HUNKERED);

  let block = 0;
  if (frontal) {
    block = Math.min(0.35, (defender.getEffectiveArmor?.() ?? defender.armor ?? 0) * 0.08);
    if (hasShield) block += 0.35;
    if (defender.shield > 0) block += 0.15;
    if (braced) block += 0.45;
  } else if (!rear) {
    block = Math.min(0.2, (defender.getEffectiveArmor?.() ?? defender.armor ?? 0) * 0.04);
    if (hasShield) block += 0.12;
    if (braced) block += 0.2;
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
