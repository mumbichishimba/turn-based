import { Faction } from '../data/units.js';
import { CoverType, CARDINAL_DIRS } from './gridManager.js';
import { StatusType } from '../data/statuses.js';
import { classifyAttackArc } from './directionalCombat.js';

export class EnemyAI {
  chooseAction(unit, allUnits, grid) {
    const players = allUnits.filter((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    const allies = allUnits.filter((u) => u.data.faction === Faction.MAGITECH_AI && !u.isDead());
    if (players.length === 0) return { type: 'wait' };
    if (grid?.isNavWorld3D) {
      return this._chooseActionNav3D(unit, players, allies, grid, allUnits);
    }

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
    const canMoveFree = !unit.hasMovedThisTurn && unit.canMove !== false;

    // 1. Adjacent Melee Kill or Shred (1 AP)
    const adjacent = players.filter((p) => this._manhattan(unit.gridPos, p.gridPos) === 1);
    if (adjacent.length > 0) {
      adjacent.sort((a, b) => this._scoreTarget(unit, b, grid, true) - this._scoreTarget(unit, a, grid, true));
      const target = adjacent[0];
      if (unit.canUseSkill('rending_slash') && (target.getEffectiveArmor() > 0 || target.hp > 4)) {
        return { type: 'skill', skillId: 'rending_slash', targetCell: target.gridPos, targetUnit: target };
      }
      return { type: 'basic_attack', targetUnit: target };
    }

    // 2. Anti-Overwatch Breach (Phase Lunge, 2 AP, ignores Overwatch)
    if (unit.ap === 2 && unit.canUseSkill('phase_lunge')) {
      const candidates = [];
      for (const p of players) {
        const stopCell = this._findBestAdjacentFreeCell(unit.gridPos, p.gridPos, grid, players);
        if (!stopCell) continue;
        const path = grid.getMovePath(unit.gridPos, stopCell, 5);
        if (path.length > 1) {
          let score = this._scoreTarget(unit, p, grid, true);
          if (p.isOverwatching) score += 45;
          if (p.data.archetype === 'ranger' || p.data.archetype === 'stormcaller') score += 20;
          candidates.push({ stopCell, target: p, score });
        }
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => b.score - a.score);
        const best = candidates[0];
        return { type: 'skill', skillId: 'phase_lunge', targetCell: best.stopCell, targetUnit: best.target };
      }
    }

    // 3. Aggressive Flank Advance (0-AP Move -> Strike)
    if (canMoveFree) {
      const prioritized = [...players].sort(
        (a, b) => this._scoreTarget(unit, b, grid, true) - this._scoreTarget(unit, a, grid, true)
      );
      for (const target of prioritized) {
        const goal = this._findBestAdjacentFreeCell(unit.gridPos, target.gridPos, grid, players, target);
        if (!goal) continue;
        const fullPath = grid.getMovePath(unit.gridPos, goal);
        if (fullPath.length > 1) {
          const stepPath = fullPath.slice(0, unit.getEffectiveMoveRange() + 1);
          const endCell = stepPath[stepPath.length - 1];
          if (!grid.isInRift(endCell.x, endCell.y)) {
            return { type: 'move', path: stepPath };
          }
        }
      }

      const coverStep = this._findBestCoverTile(unit, players, grid, 1, 3);
      if (coverStep) {
        const path = grid.getMovePath(unit.gridPos, coverStep, unit.getEffectiveMoveRange());
        if (path.length > 1) return { type: 'move', path };
      }
    }

    if (unit.ap >= 1 && !unit.hasStatus(StatusType.PINNED) && !unit.isOverwatching) {
      return { type: 'overwatch' };
    }
    return { type: 'wait' };
  }

  // 2. Aether-Fusilier: Takes cover, locks down high-threat targets with Suppressive Beam or Arcane Mark
  _thinkFusilier(unit, players, grid) {
    const canMoveFree = !unit.hasMovedThisTurn && unit.canMove !== false;
    const visible = players.filter(
      (p) => this._manhattan(unit.gridPos, p.gridPos) <= this._getEffectiveRange(unit, p.gridPos, grid) && grid.hasLineOfSight(unit.gridPos, p.gridPos)
    );

    // 1. Escape Danger (Telegraphed Rift) or reposition to cover if not yet moved
    if (canMoveFree) {
      const inRift = grid.isInRift(unit.gridPos.x, unit.gridPos.y);
      const flanked = visible.some((p) => grid.getCoverAgainst(p.gridPos, unit.gridPos) === CoverType.NONE);
      if (inRift || (flanked && unit.ap === 2)) {
        const bestCover = this._findBestCoverTile(unit, players, grid, 4, 7);
        if (bestCover) {
          const path = grid.getMovePath(unit.gridPos, bestCover, unit.getEffectiveMoveRange());
          if (path.length > 1) return { type: 'move', path };
        }
      }
    }

    if (visible.length > 0) {
      // 2. Lockdown (Suppressive Beam, 2 AP): Ranger > Stormcaller > non-Suppressed
      if (unit.ap === 2 && unit.canUseSkill('suppressive_beam')) {
        const unsuppressed = visible.filter((p) => !p.hasStatus(StatusType.SUPPRESSED));
        if (unsuppressed.length > 0) {
          const priority =
            unsuppressed.find((p) => p.data.archetype === 'ranger') ??
            unsuppressed.find((p) => p.data.archetype === 'stormcaller') ??
            unsuppressed[0];
          return { type: 'skill', skillId: 'suppressive_beam', targetCell: priority.gridPos, targetUnit: priority };
        }
      }

      // 3. Setup (Arcane Mark, 1 AP)
      if (unit.canUseSkill('arcane_mark')) {
        const unmarked = visible
          .filter((p) => !p.hasStatus(StatusType.MARKED))
          .sort((a, b) => this._scoreTarget(unit, b, grid, false) - this._scoreTarget(unit, a, grid, false));
        if (unmarked.length > 0) {
          const target = unmarked[0];
          return { type: 'skill', skillId: 'arcane_mark', targetCell: target.gridPos, targetUnit: target };
        }
      }

      // 4. Suppressive Fire / Skirmish
      const bestTarget = [...visible].sort(
        (a, b) => this._scoreTarget(unit, b, grid, false) - this._scoreTarget(unit, a, grid, false)
      )[0];
      return { type: 'basic_attack', targetUnit: bestTarget };
    }

    if (canMoveFree) {
      const moveTile = this._findBestCoverTile(unit, players, grid, 4, 7);
      if (moveTile) {
        const path = grid.getMovePath(unit.gridPos, moveTile, unit.getEffectiveMoveRange());
        if (path.length > 1) return { type: 'move', path };
      }
    }

    // If remaining AP & in cover or out of targets, Overwatch
    if (unit.ap >= 1 && !unit.hasStatus(StatusType.PINNED) && !unit.isOverwatching) {
      return { type: 'overwatch' };
    }
    return { type: 'wait' };
  }

  // 3. Archon-Vessel: Drops Telegraphed Rift on clusters/cover, shields wounded allies
  _thinkArchon(unit, players, allies, grid) {
    const canMoveFree = !unit.hasMovedThisTurn && unit.canMove !== false;

    // 0. Step out of any active Rift if standing inside one
    if (canMoveFree && grid.isInRift(unit.gridPos.x, unit.gridPos.y)) {
      const safeTile = this._findBestCoverTile(unit, players, grid, 3, 6);
      if (safeTile) {
        const path = grid.getMovePath(unit.gridPos, safeTile, unit.getEffectiveMoveRange());
        if (path.length > 1) return { type: 'move', path };
      }
    }

    // 1. Emergency Sustain (Siphon Ward, 1 AP): < 60% HP within 5 tiles (prioritize self if < 50%)
    if (unit.canUseSkill('siphon_ward')) {
      if (unit.hp / unit.maxHp < 0.5) {
        return { type: 'skill', skillId: 'siphon_ward', targetCell: unit.gridPos, targetUnit: unit };
      }
      const wounded = allies
        .filter((a) => a.hp / a.maxHp < 0.6 && this._manhattan(unit.gridPos, a.gridPos) <= 5)
        .sort((a, b) => a.hp - b.hp);
      if (wounded.length > 0) {
        return { type: 'skill', skillId: 'siphon_ward', targetCell: wounded[0].gridPos, targetUnit: wounded[0] };
      }
    }

    // 2. Area Denial (Telegraphed Rift, 1 AP): 2+ players OR 1+ player + cover, avoiding allies (-50)
    if (unit.canUseSkill('telegraphed_rift')) {
      let bestCenter = null;
      let bestScore = 0;

      for (const p of players) {
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const cx = p.gridPos.x + ox;
            const cy = p.gridPos.y + oy;
            if (!grid.inBounds(cx, cy)) continue;
            if (this._manhattan(unit.gridPos, { x: cx, y: cy }) > 6) continue;
            if (!grid.hasLineOfSight(unit.gridPos, { x: cx, y: cy })) continue;

            let playerHits = 0;
            let coverHits = 0;
            let allyHits = 0;

            for (let dx = -1; dx <= 1; dx++) {
              for (let dy = -1; dy <= 1; dy++) {
                const tx = cx + dx;
                const ty = cy + dy;
                if (!grid.inBounds(tx, ty)) continue;
                const cov = grid.cells[tx][ty].cover;
                if (cov === CoverType.HALF || cov === CoverType.FULL) coverHits += 1;
                const occ = grid.getOccupant(tx, ty);
                if (occ) {
                  if (occ.data.faction === Faction.RADIANT) playerHits += 1;
                  else allyHits += 1;
                }
              }
            }

            if (playerHits >= 2 || (playerHits >= 1 && coverHits >= 1)) {
              const score = playerHits * 30 + coverHits * 12 - allyHits * 50;
              if (score > bestScore) {
                bestScore = score;
                bestCenter = { x: cx, y: cy };
              }
            }
          }
        }
      }

      if (bestCenter) {
        return { type: 'skill', skillId: 'telegraphed_rift', targetCell: bestCenter, targetUnit: null };
      }
    }

    // 3. Void Pulse (Basic Attack, 1 AP)
    const inRange = players.filter(
      (p) => this._manhattan(unit.gridPos, p.gridPos) <= this._getEffectiveRange(unit, p.gridPos, grid) && grid.hasLineOfSight(unit.gridPos, p.gridPos)
    );
    if (inRange.length > 0) {
      const target = [...inRange].sort(
        (a, b) => this._scoreTarget(unit, b, grid, false) - this._scoreTarget(unit, a, grid, false)
      )[0];
      return { type: 'basic_attack', targetUnit: target };
    }

    // 4. Slow Advance to mid-range (3-6 tiles) cover
    if (canMoveFree) {
      const tile = this._findBestCoverTile(unit, players, grid, 3, 6);
      if (tile) {
        const path = grid.getMovePath(unit.gridPos, tile, unit.getEffectiveMoveRange());
        if (path.length > 1) return { type: 'move', path };
      }
    }
    return { type: 'wait' };
  }

  _getEffectiveRange(unit, targetCell, grid) {
    const base = unit.data.attackRange;
    const dy = grid.getElevation(unit.gridPos.x, unit.gridPos.y) - grid.getElevation(targetCell.x, targetCell.y);
    if (dy > 0) return base + Math.min(2, dy);
    if (dy <= -2) return Math.max(2, base - 1);
    return base;
  }

  // --- Shared Positioning & Target Scoring ---
  _scoreTarget(attacker, target, grid, isMelee) {
    let score = (target.maxHp - target.hp) * 2;
    const isLethal = attacker.data.baseDamage >= target.hp + target.shield;
    if (isLethal) score += 50;
    if (target.hasStatus(StatusType.MARKED)) score += 20;
    if (grid.isFlanked(attacker.gridPos, target.gridPos)) score += 15;
    const aElev = grid.getElevation(attacker.gridPos.x, attacker.gridPos.y);
    const tElev = grid.getElevation(target.gridPos.x, target.gridPos.y);
    if (aElev > tElev) score += 10;
    if (tElev === -1) score += 8;
    if (isMelee && target.hasStatus(StatusType.AEGIS_STANCE) && !isLethal) score -= 30;
    return score;
  }

  _findBestCoverTile(unit, players, grid, minDist, maxDist) {
    const candidates = grid.getReachableCells(unit.gridPos, unit.getEffectiveMoveRange());
    let bestTile = null;
    let bestScore = -Infinity;
    const isRanged = minDist >= 3;

    for (const c of candidates) {
      let score = 0;

      // Optimal Range (W_range)
      const nearestDist = Math.min(...players.map((p) => this._manhattan(c, p.gridPos)));
      if (nearestDist >= minDist && nearestDist <= maxDist) score += 20;
      else score -= Math.abs(nearestDist - maxDist) * 3;

      // Vertical High Ground & Sunken / Fragile Bridge Awareness
      const elev = grid.getElevation(c.x, c.y);
      if (isRanged) {
        if (elev > 0) score += elev * 14;
        else if (elev < 0) score -= 15;
      } else if (elev < 0) {
        score -= 8;
      }
      const cell = grid.getCell(c.x, c.y);
      if (cell?.isBridge && cell?.isFragileBridge && cell?.bridgeIntact) score -= 12;

      // Rift Avoidance (P_rift)
      if (grid.isInRift(c.x, c.y)) score -= 100;

      // Overwatch Caution (P_overwatch)
      if (!unit.hasStatus(StatusType.PINNED)) {
        const watched = players.some(
          (p) => p.isOverwatching &&
          Math.hypot(p.gridPos.x - c.x, p.gridPos.y - c.y) <= p.data.attackRange &&
          grid.hasLineOfSight(p.gridPos, c)
        );
        if (watched) score -= 25;
      }

      let flanksAny = false;
      for (const p of players) {
        const cov = grid.getCoverAgainst(p.gridPos, c);
        if (cov === CoverType.FULL) score += 15;
        else if (cov === CoverType.HALF) score += 8;

        const effRange = elev > grid.getElevation(p.gridPos.x, p.gridPos.y)
          ? unit.data.attackRange + Math.min(2, elev - grid.getElevation(p.gridPos.x, p.gridPos.y))
          : unit.data.attackRange;
        if (grid.hasLineOfSight(c, p.gridPos) && this._manhattan(c, p.gridPos) <= effRange) {
          score += 10;
        }
        if (grid.isFlanked(c, p.gridPos)) {
          flanksAny = true;
        }
      }
      if (flanksAny) score += 18;

      if (score > bestScore) {
        bestScore = score;
        bestTile = c;
      }
    }
    return bestTile;
  }

  _findBestAdjacentFreeCell(origin, targetPos, grid, players, focusTarget = null) {
    let best = null;
    let bestScore = -Infinity;
    for (const d of CARDINAL_DIRS) {
      const nx = targetPos.x + d.x;
      const ny = targetPos.y + d.y;
      if (!grid.inBounds(nx, ny) || grid.isSolid(nx, ny)) continue;
      let score = -this._manhattan(origin, { x: nx, y: ny });
      if (grid.isInRift(nx, ny)) score -= 100;
      if (focusTarget) {
        const { arc } = classifyAttackArc({ gridPos: { x: nx, y: ny } }, focusTarget);
        if (arc === 'REAR') score += 16;
        else if (arc === 'FLANK') score += 9;
      }
      for (const p of players) {
        const cov = grid.getCoverAgainst(p.gridPos, { x: nx, y: ny });
        if (cov === CoverType.FULL) score += 8;
        else if (cov === CoverType.HALF) score += 4;
      }
      if (score > bestScore) {
        bestScore = score;
        best = { x: nx, y: ny };
      }
    }
    return best;
  }

  _manhattan(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  _footOf(u) {
    const p = u?.mesh?.position;
    if (p) return { x: p.x, y: Math.max(0, p.y - 0.9), z: p.z };
    return { x: 0, y: 0, z: 0 };
  }

  _scoreTargetNav3D(attacker, target, grid, isMelee) {
    let score = (target.maxHp - target.hp) * 2;
    const isLethal = (attacker.data?.baseDamage ?? 3) >= target.hp + (target.shield || 0);
    if (isLethal) score += 50;
    if (target.hasStatus(StatusType.MARKED)) score += 20;
    const aFoot = this._footOf(attacker);
    const tFoot = this._footOf(target);
    if (grid.isFlanked(aFoot, tFoot)) score += 15;
    if (aFoot.y - tFoot.y >= 1.8) score += 12;
    if (tFoot.y < -0.5) score += 8;
    if (isMelee && target.hasStatus(StatusType.AEGIS_STANCE) && !isLethal) score -= 30;
    return score;
  }

  _chooseActionNav3D(unit, players, allies, grid, allUnits = []) {
    const canMoveFree = !unit.hasMovedThisTurn && unit.canMove !== false && !unit.hasStatus(StatusType.IMMOBILIZED);
    const uFoot = this._footOf(unit);
    const baseRangeM = (unit.data?.attackRange ?? 5) * (grid.tileSize || 2.0);
    const maxMoveM = unit.getMaxMoveMeters?.(grid.combatHazardZones) ?? Math.max(4.0, (unit.getEffectiveMoveRange?.() ?? 4) * 2.0);
    const arch = unit.data?.archetype;

    if (arch === 'striker_shell') {
      const adjacent = players.filter((p) => {
        const pf = this._footOf(p);
        return Math.hypot(pf.x - uFoot.x, pf.z - uFoot.z) <= 2.65 && Math.abs(pf.y - uFoot.y) <= 2.0;
      });
      if (adjacent.length > 0) {
        adjacent.sort((a, b) => this._scoreTargetNav3D(unit, b, grid, true) - this._scoreTargetNav3D(unit, a, grid, true));
        const target = adjacent[0];
        if (unit.canUseSkill('rending_slash') && (target.getEffectiveArmor() > 0 || target.hp > 4)) {
          return { type: 'skill', skillId: 'rending_slash', targetCell: { ...target.gridPos, worldPos: this._footOf(target) }, targetUnit: target };
        }
        return { type: 'basic_attack', targetUnit: target };
      }

      if (unit.ap === 2 && unit.canUseSkill('phase_lunge')) {
        const candidates = [];
        for (const p of players) {
          const pf = this._footOf(p);
          const stop = this._findBestAdjacentWorldPos(uFoot, pf, grid, players, allUnits, unit);
          if (!stop) continue;
          const nav = grid.findNavPath(uFoot, stop, { maxMeters: 12.0 });
          if (nav.reachable) {
            let score = this._scoreTargetNav3D(unit, p, grid, true);
            if (p.isOverwatching) score += 45;
            if (p.data.archetype === 'ranger' || p.data.archetype === 'stormcaller') score += 20;
            candidates.push({ stop, target: p, score });
          }
        }
        if (candidates.length > 0) {
          candidates.sort((a, b) => b.score - a.score);
          const best = candidates[0];
          const g = grid.worldToGrid(best.stop);
          return {
            type: 'skill',
            skillId: 'phase_lunge',
            targetCell: { x: g.x, y: g.y, worldPos: best.stop },
            targetUnit: best.target
          };
        }
      }

      if (canMoveFree) {
        const moveDest = this._findBestCoverWorldMove(unit, players, grid, 1.5, 2.5, maxMoveM, allUnits);
        if (moveDest) {
          return { type: 'move', worldDestination: moveDest, surfaceId: 'nav3d' };
        }
      }
      return { type: 'wait' };
    }

    if (arch === 'aether_fusilier') {
      const visible = players.filter((p) => {
        const pf = this._footOf(p);
        const effM = grid.getElevationScaledRangeMeters(baseRangeM, uFoot, pf);
        return Math.hypot(pf.x - uFoot.x, pf.z - uFoot.z) <= effM && grid.hasLineOfSight3D(uFoot, pf, grid.combatHazardZones);
      });

      if (visible.length > 0) {
        visible.sort((a, b) => this._scoreTargetNav3D(unit, b, grid, false) - this._scoreTargetNav3D(unit, a, grid, false));
        const priority = visible[0];
        const pf = this._footOf(priority);
        if (unit.ap === 2 && unit.canUseSkill('suppressive_beam')) {
          if (grid.getCoverAgainst3D(uFoot, pf) !== CoverType.NONE || priority.hasStatus(StatusType.HUNKERED)) {
            return { type: 'skill', skillId: 'suppressive_beam', targetCell: { ...priority.gridPos, worldPos: pf }, targetUnit: priority };
          }
        }
        if (unit.canUseSkill('arcane_mark')) {
          const unmarked = visible.filter((p) => !p.hasStatus(StatusType.MARKED));
          const target = unmarked[0] || priority;
          const tf = this._footOf(target);
          return { type: 'skill', skillId: 'arcane_mark', targetCell: { ...target.gridPos, worldPos: tf }, targetUnit: target };
        }
        return { type: 'basic_attack', targetUnit: priority };
      }

      if (canMoveFree) {
        const bestSpot = this._findBestCoverWorldMove(unit, players, grid, 6.0, Math.max(8.0, baseRangeM), maxMoveM, allUnits);
        if (bestSpot) {
          return { type: 'move', worldDestination: bestSpot, surfaceId: 'nav3d' };
        }
      }
      return { type: 'wait' };
    }

    if (arch === 'archon_vessel') {
      if (unit.canUseSkill('siphon_ward')) {
        if (unit.hp < unit.maxHp * 0.7 && (unit.shield || 0) < 3) {
          return { type: 'skill', skillId: 'siphon_ward', targetCell: { ...unit.gridPos, worldPos: uFoot }, targetUnit: unit };
        }
        const wounded = allies.filter((a) => a !== unit && a.hp < a.maxHp * 0.7);
        if (wounded.length > 0) {
          wounded.sort((a, b) => a.hp - b.hp);
          return { type: 'skill', skillId: 'siphon_ward', targetCell: { ...wounded[0].gridPos, worldPos: this._footOf(wounded[0]) }, targetUnit: wounded[0] };
        }
      }

      if (unit.canUseSkill('telegraphed_rift')) {
        const clustered = players
          .map((p) => ({ p, pf: this._footOf(p) }))
          .filter(({ pf }) => Math.hypot(pf.x - uFoot.x, pf.z - uFoot.z) <= baseRangeM + 2.0);
        if (clustered.length > 0) {
          clustered.sort((a, b) => this._scoreTargetNav3D(unit, b.p, grid, false) - this._scoreTargetNav3D(unit, a.p, grid, false));
          const best = clustered[0];
          const g = grid.worldToGrid(best.pf);
          return { type: 'skill', skillId: 'telegraphed_rift', targetCell: { x: g.x, y: g.y, worldPos: best.pf }, targetUnit: null };
        }
      }

      const direct = players.filter((p) => {
        const pf = this._footOf(p);
        const effM = grid.getElevationScaledRangeMeters(baseRangeM, uFoot, pf);
        return Math.hypot(pf.x - uFoot.x, pf.z - uFoot.z) <= effM && grid.hasLineOfSight3D(uFoot, pf, grid.combatHazardZones);
      });
      if (direct.length > 0) {
        direct.sort((a, b) => this._scoreTargetNav3D(unit, b, grid, false) - this._scoreTargetNav3D(unit, a, grid, false));
        return { type: 'basic_attack', targetUnit: direct[0] };
      }

      if (canMoveFree) {
        const bestSpot = this._findBestCoverWorldMove(unit, players, grid, 8.0, Math.max(10.0, baseRangeM), maxMoveM, allUnits);
        if (bestSpot) {
          return { type: 'move', worldDestination: bestSpot, surfaceId: 'nav3d' };
        }
      }
      return { type: 'wait' };
    }

    return { type: 'wait' };
  }

  _findBestAdjacentWorldPos(originFoot, targetFoot, grid, players, allUnits = [], self = null) {
    let best = null;
    let bestScore = -Infinity;
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const cx = targetFoot.x + Math.cos(ang) * 1.8;
      const cz = targetFoot.z + Math.sin(ang) * 1.8;
      const samp = grid.sampleWalkableSurface(cx, cz, targetFoot.y, 1.5);
      if (!samp || grid.isBlockedByObstacle(cx, samp.y, cz, 0.45)) continue;
      const cand = { x: cx, y: samp.y, z: cz };
      if (grid.isInRiftWorld?.(cand)) continue;
      const occupied = allUnits.some((u) => {
        if (!u || u === self || u.isDead?.() || u.isHiddenInReserve) return false;
        const uf = this._footOf(u);
        return Math.abs(uf.y - cand.y) <= 1.5 && Math.hypot(uf.x - cand.x, uf.z - cand.z) < 0.95;
      });
      if (occupied) continue;
      let score = -Math.hypot(cand.x - originFoot.x, cand.z - originFoot.z);
      for (const p of players) {
        const cov = grid.getCoverAgainst3D(this._footOf(p), cand);
        if (cov === CoverType.FULL) score += 8;
        else if (cov === CoverType.HALF) score += 4;
      }
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    return best;
  }

  _findBestCoverWorldMove(unit, players, grid, minDistM, maxDistM, maxMoveM, allUnits = []) {
    const uFoot = this._footOf(unit);
    const reach = grid.getReachableNodes(uFoot, maxMoveM);
    if (!reach.length) return null;

    const isRanged = minDistM >= 4.0;
    const stride = Math.max(1, Math.floor(reach.length / 48));
    let bestPt = null;
    let bestScore = -Infinity;

    for (let i = 0; i < reach.length; i += stride) {
      const node = reach[i].node;
      if (Math.hypot(node.x - uFoot.x, node.z - uFoot.z) < 0.9) continue;
      const occupied = allUnits.some((u) => {
        if (!u || u === unit || u.isDead?.() || u.isHiddenInReserve) return false;
        const uf = this._footOf(u);
        return Math.abs(uf.y - node.y) <= 1.5 && Math.hypot(uf.x - node.x, uf.z - node.z) < 0.95;
      });
      if (occupied) continue;

      let score = 0;
      const nearestDist = Math.min(...players.map((p) => {
        const pf = this._footOf(p);
        return Math.hypot(node.x - pf.x, node.z - pf.z);
      }));
      if (nearestDist >= minDistM && nearestDist <= maxDistM) score += 20;
      else score -= Math.abs(nearestDist - maxDistM) * 1.6;

      if (isRanged) {
        if (node.y >= 3.0) score += node.y * 3.5;
        else if (node.y < -0.5) score -= 12;
      }
      if (node.bridgeId) {
        const br = grid.bridgeById?.get(node.bridgeId);
        if (br?.isFragile && br.intact) score -= 12;
      }
      if (grid.isInRiftWorld?.(node)) score -= 100;

      if (!unit.hasStatus(StatusType.PINNED)) {
        const watched = players.some((p) => {
          if (!p.isOverwatching) return false;
          const pf = this._footOf(p);
          return Math.hypot(pf.x - node.x, pf.z - node.z) <= (p.data.attackRange || 5) * 2.0 &&
            grid.hasLineOfSight3D(pf, node, grid.combatHazardZones);
        });
        if (watched) score -= 25;
      }

      let flanksAny = false;
      for (const p of players) {
        const pf = this._footOf(p);
        const cov = grid.getCoverAgainst3D(pf, node);
        if (cov === CoverType.FULL) score += 15;
        else if (cov === CoverType.HALF) score += 8;
        const effRange = grid.getElevationScaledRangeMeters((unit.data?.attackRange ?? 5) * 2.0, node, pf);
        if (grid.hasLineOfSight3D(node, pf, grid.combatHazardZones) && Math.hypot(pf.x - node.x, pf.z - node.z) <= effRange) {
          score += 10;
        }
        if (grid.isFlanked(node, pf)) flanksAny = true;
      }
      if (flanksAny) score += 18;

      if (score > bestScore) {
        bestScore = score;
        bestPt = { x: node.x, y: node.y, z: node.z };
      }
    }
    return bestPt;
  }
}
