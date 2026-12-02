import { Faction } from '../data/units.js';
import { CoverType, CARDINAL_DIRS } from './gridManager.js';
import { StatusType } from '../data/statuses.js';

export class EnemyAI {
  chooseAction(unit, allUnits, grid) {
    const players = allUnits.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    const allies = allUnits.filter((u) => u.data.faction === Faction.MAGITECH_AI && !u.isDead());
    if (players.length === 0) return { type: 'wait' };

    switch (unit.data.archetype) {
      case 'striker_shell':
        return this._thinkStriker(unit, players, grid);
      case 'aether_fusilier':
        return this._thinkFusilier(unit, players, grid);
      case 'archon_vessel':
        return this._thinkArchon(unit, players, allies, grid);
      default:
        return { type: 'wait' };
    }
  }

  // 1. Striker-Shell: Punishes turtling via Phase Lunge, shreds Armor with Rending Slash
  _thinkStriker(unit, players, grid) {
    const adjTarget = players.find((p) => this._manhattan(unit.gridPos, p.gridPos) === 1);
    if (adjTarget) {
      if (unit.canUseSkill('rending_slash') && adjTarget.getEffectiveArmor() > 0) {
        return { type: 'skill', skillId: 'rending_slash', targetCell: adjTarget.gridPos, targetUnit: adjTarget };
      }
      return { type: 'basic_attack', targetUnit: adjTarget };
    }

    if (unit.canUseSkill('phase_lunge')) {
      for (const p of players) {
        const stopCell = this._findAdjacentFreeCell(p.gridPos, grid);
        if (!stopCell) continue;
        const path = grid.getMovePath(unit.gridPos, stopCell, 5);
        if (path.length > 1) {
          return { type: 'skill', skillId: 'phase_lunge', targetCell: stopCell, targetUnit: p };
        }
      }
    }

    const nearest = this._nearest(unit.gridPos, players);
    const goal = this._findAdjacentFreeCell(nearest.gridPos, grid);
    if (goal) {
      const fullPath = grid.getMovePath(unit.gridPos, goal);
      if (fullPath.length > 1) {
        const stepPath = fullPath.slice(0, unit.getEffectiveMoveRange() + 1);
        return { type: 'move', path: stepPath };
      }
    }
    return { type: 'wait' };
  }

  // 2. Aether-Fusilier: Takes cover, locks down high-threat targets with Suppressive Beam or Arcane Mark
  _thinkFusilier(unit, players, grid) {
    const visible = players.filter(
      (p) => this._manhattan(unit.gridPos, p.gridPos) <= unit.data.attackRange && grid.hasLineOfSight(unit.gridPos, p.gridPos)
    );

    const inCover = visible.length > 0 && visible.every((p) => grid.getCoverAgainst(p.gridPos, unit.gridPos) !== CoverType.NONE);
    if (!inCover && unit.ap === 2) {
      const bestCover = this._findBestCoverTile(unit, players, grid, 4, 7);
      if (bestCover) {
        const path = grid.getMovePath(unit.gridPos, bestCover, unit.getEffectiveMoveRange());
        if (path.length > 1) return { type: 'move', path };
      }
    }

    if (visible.length > 0) {
      const priority = visible.find((p) => p.data.archetype === 'ranger' || p.data.archetype === 'stormcaller') ?? visible[0];
      if (unit.canUseSkill('suppressive_beam') && !priority.hasStatus(StatusType.SUPPRESSED)) {
        return { type: 'skill', skillId: 'suppressive_beam', targetCell: priority.gridPos, targetUnit: priority };
      }
      if (unit.canUseSkill('arcane_mark') && !priority.hasStatus(StatusType.MARKED)) {
        return { type: 'skill', skillId: 'arcane_mark', targetCell: priority.gridPos, targetUnit: priority };
      }
      return { type: 'basic_attack', targetUnit: this._lowestHp(visible) };
    }

    const moveTile = this._findBestCoverTile(unit, players, grid, 4, 7);
    if (moveTile) {
      const path = grid.getMovePath(unit.gridPos, moveTile, unit.getEffectiveMoveRange());
      if (path.length > 1) return { type: 'move', path };
    }
    return { type: 'wait' };
  }

  // 3. Archon-Vessel: Drops Telegraphed Rift on clusters/cover, shields wounded allies
  _thinkArchon(unit, players, allies, grid) {
    if (unit.canUseSkill('siphon_ward')) {
      const wounded = allies.find(
        (a) => a.hp / a.maxHp < 0.6 && this._manhattan(unit.gridPos, a.gridPos) <= 5
      );
      if (wounded) {
        return { type: 'skill', skillId: 'siphon_ward', targetCell: wounded.gridPos, targetUnit: wounded };
      }
    }

    if (unit.canUseSkill('telegraphed_rift')) {
      let bestCenter = null;
      let bestScore = 0;
      for (const p of players) {
        if (this._manhattan(unit.gridPos, p.gridPos) > 6) continue;
        if (!grid.hasLineOfSight(unit.gridPos, p.gridPos)) continue;
        const hits = players.filter(
          (o) => Math.abs(o.gridPos.x - p.gridPos.x) <= 1 && Math.abs(o.gridPos.y - p.gridPos.y) <= 1
        ).length;
        if (hits > bestScore) { bestScore = hits; bestCenter = p.gridPos; }
      }
      if (bestCenter) {
        return { type: 'skill', skillId: 'telegraphed_rift', targetCell: bestCenter, targetUnit: null };
      }
    }

    const inRange = players.filter(
      (p) => this._manhattan(unit.gridPos, p.gridPos) <= unit.data.attackRange && grid.hasLineOfSight(unit.gridPos, p.gridPos)
    );
    if (inRange.length > 0) {
      return { type: 'basic_attack', targetUnit: this._lowestHp(inRange) };
    }

    const tile = this._findBestCoverTile(unit, players, grid, 3, 6);
    if (tile) {
      const path = grid.getMovePath(unit.gridPos, tile, unit.getEffectiveMoveRange());
      if (path.length > 1) return { type: 'move', path };
    }
    return { type: 'wait' };
  }

  _findBestCoverTile(unit, players, grid, minDist, maxDist) {
    const candidates = grid.getReachableCells(unit.gridPos, unit.getEffectiveMoveRange());
    let bestTile = null;
    let bestScore = -Infinity;

    for (const c of candidates) {
      let score = 0;
      const nearestDist = Math.min(...players.map((p) => this._manhattan(c, p.gridPos)));
      if (nearestDist >= minDist && nearestDist <= maxDist) score += 20;
      else score -= Math.abs(nearestDist - maxDist) * 3;

      for (const p of players) {
        const cov = grid.getCoverAgainst(p.gridPos, c);
        if (cov === CoverType.FULL) score += 15;
        else if (cov === CoverType.HALF) score += 8;
        if (grid.hasLineOfSight(c, p.gridPos) && this._manhattan(c, p.gridPos) <= unit.data.attackRange) {
          score += 10;
        }
      }

      if (score > bestScore) { bestScore = score; bestTile = c; }
    }
    return bestTile;
  }

  _findAdjacentFreeCell(targetPos, grid) {
    for (const d of CARDINAL_DIRS) {
      const nx = targetPos.x + d.x;
      const ny = targetPos.y + d.y;
      if (grid.inBounds(nx, ny) && !grid.isSolid(nx, ny)) return { x: nx, y: ny };
    }
    return null;
  }

  _manhattan(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  _nearest(pos, list) {
    return list.reduce((best, cur) => (this._manhattan(pos, cur.gridPos) < this._manhattan(pos, best.gridPos) ? cur : best));
  }

  _lowestHp(list) {
    return list.reduce((best, cur) => (cur.hp < best.hp ? cur : best));
  }
}
