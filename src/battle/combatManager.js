import { Faction, UNIT_BLUEPRINTS } from '../data/units.js';
import { SKILLS, EffectType } from '../data/skills.js';
import { StatusType } from '../data/statuses.js';
import { CoverType } from './gridManager.js';
import { BSPGenerator } from './bspGenerator.js';
import { UnitController } from './unitController.js';
import { resolveAttack } from './damageCalculator.js';

export const CombatState = Object.freeze({
  BATTLE_START: 'BATTLE_START',
  AT_ADVANCE: 'AT_ADVANCE',
  UNIT_TURN_START: 'UNIT_TURN_START',
  PLAYER_INPUT: 'PLAYER_INPUT',
  TARGETING: 'TARGETING',
  EXECUTING_ACTION: 'EXECUTING_ACTION',
  AI_THINKING: 'AI_THINKING',
  BATTLE_END: 'BATTLE_END'
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class CombatManager {
  constructor(grid, enemyAI, scene, onHudUpdate, vfx = null, onFloatText = null) {
    this.grid = grid;
    this.enemyAI = enemyAI;
    this.scene = scene;
    this.onHudUpdate = onHudUpdate;
    this.vfx = vfx;
    this.onFloatText = onFloatText;

    this.state = CombatState.BATTLE_START;
    this.units = [];
    this.timeline = []; // Entries: { kind: 'unit'|'rift', at: number, ref: UnitController|string }
    this.activeUnit = null;
    this.pendingSkill = null;
    this._riftCounter = 0;
    this.logs = [];
    this.roomType = null;
    this.missionOptions = {};
  }

  startBattle(roomType = this.roomType, options = this.missionOptions) {
    this.roomType = roomType;
    this.missionOptions = options || {};
    // Cleanup previous units if redeploying
    for (const u of this.units) u.dispose();

    this.state = CombatState.BATTLE_START;
    this.activeUnit = null;
    this.pendingSkill = null;
    this._riftCounter = 0;
    this.logs = [];

    const { playerSpawns, enemySpawns } = BSPGenerator.generateArena(this.grid, 24, 24, roomType);

    const enemyPresets = {
      standard: ['striker_shell', 'aether_fusilier', 'archon_vessel'],
      vanguard: ['striker_shell', 'striker_shell', 'aether_fusilier', 'archon_vessel'],
      siege: ['striker_shell', 'aether_fusilier', 'aether_fusilier', 'archon_vessel']
    };

    const playerRoster = ['knight', 'ranger', 'stormcaller', 'lithomancer'];
    const enemyRoster = enemyPresets[this.missionOptions.enemySquad] ?? enemyPresets.standard;

    this.units = [];
    this.timeline = [];

    playerRoster.forEach((key, idx) => {
      const u = new UnitController(`p_${idx}`, UNIT_BLUEPRINTS[key], playerSpawns[idx], this.grid, this.scene);
      if (this.missionOptions.acceleratedAT) {
        u.spd = Math.round(u.spd * 1.2);
        u.at = Math.round(1000 / u.spd);
      }
      u.at += idx; // deterministic tie-breaker
      this.units.push(u);
      this.timeline.push({ kind: 'unit', at: u.at, ref: u });
    });

    enemyRoster.forEach((key, idx) => {
      const u = new UnitController(`e_${idx}`, UNIT_BLUEPRINTS[key], enemySpawns[idx], this.grid, this.scene);
      if (this.missionOptions.fortifiedEnemies) {
        u.addShield(2);
      }
      if (this.missionOptions.acceleratedAT) {
        u.spd = Math.round(u.spd * 1.2);
        u.at = Math.round(1000 / u.spd);
      }
      u.at += idx + 4; // deterministic tie-breaker
      this.units.push(u);
      this.timeline.push({ kind: 'unit', at: u.at, ref: u });
    });

    this._log('Battle initialized — Radiant Squad vs. Magitech-AI.', 'system');
    this.advanceATBar();
  }

  // --- Trails AT-Bar Advancement ---
  async advanceATBar() {
    if (this._checkBattleEnd()) return;
    this.state = CombatState.AT_ADVANCE;

    // Strip dead units from timeline
    this.timeline = this.timeline.filter((e) => e.kind === 'rift' || !e.ref.isDead());
    this.timeline.sort((a, b) => a.at - b.at);

    const next = this.timeline[0];
    if (!next) return;

    const delta = next.at;
    for (const entry of this.timeline) entry.at -= delta;

    // Handle Virtual Rift Detonation Event
    if (next.kind === 'rift') {
      this.timeline.shift();
      this.state = CombatState.EXECUTING_ACTION;
      const riftData = this.grid.activeRifts.get(next.ref);
      const riftCenter = riftData?.center;
      const hits = this.grid.detonateRift(next.ref);
      if (this.vfx && riftCenter) {
        this.vfx.spawnRiftDetonation(this.grid.gridToWorld(riftCenter.x, riftCenter.y, 0));
      }
      this._log(`Telegraphed Rift detonates! (${hits.length} hit${hits.length === 1 ? '' : 's'})`, 'rift');
      for (const hit of hits) {
        const pos = hit.unit.mesh.position.clone();
        const dealt = hit.unit.takeDamage(hit.damage, false);
        this._emitFloat(pos, `-${dealt}`, 'crit');
        this._log(`${hit.unit.data.name} takes ${dealt} Rift DMG!`, 'enemy');
      }
      this._notifyHud();
      await sleep(320);
      if (!this._checkBattleEnd()) this.advanceATBar();
      return;
    }

    // Unit Turn Start
    for (const u of this.units) u.setActiveHighlight(false);
    this.activeUnit = next.ref;
    this.activeUnit.setActiveHighlight(true);
    this.state = CombatState.UNIT_TURN_START;
    const bleedDmg = this.activeUnit.onTurnStart();
    if (bleedDmg > 0) {
      this._emitFloat(this.activeUnit.mesh.position.clone(), `-${bleedDmg} BLEED`, 'damage');
    }
    this.grid.tickBulwarksForOwner(this.activeUnit.id);

    if (this.activeUnit.isDead()) {
      this.activeUnit.setActiveHighlight(false);
      this.advanceATBar();
      return;
    }

    this._log(`${this.activeUnit.data.name}'s turn begins (2 AP).`,
      this.activeUnit.data.faction === Faction.RADIANT ? 'player' : 'enemy'
    );
    this._notifyHud();

    if (this.activeUnit.data.faction === Faction.RADIANT) {
      this.state = CombatState.PLAYER_INPUT;
      this._notifyHud();
    } else {
      this.state = CombatState.AI_THINKING;
      this._notifyHud();
      await sleep(280);
      await this._runEnemyTurn(this.activeUnit);
    }
  }

  endActiveUnitTurn() {
    if (!this.activeUnit) return;
    this.activeUnit.setActiveHighlight(false);
    const entry = this.timeline.find((e) => e.kind === 'unit' && e.ref === this.activeUnit);
    if (entry) {
      entry.at = this.activeUnit.computeNextATDelay();
    }
    this.activeUnit = null;
    this.pendingSkill = null;
    this.advanceATBar();
  }

  // --- Deterministic Preview for Trails AT-Bar UI ---
  getTurnOrderPreview(count = 10) {
    return [...this.timeline]
      .filter((e) => e.kind === 'rift' || !e.ref.isDead())
      .sort((a, b) => a.at - b.at)
      .slice(0, count)
      .map((e) => ({
        kind: e.kind,
        at: e.at,
        id: e.kind === 'rift' ? e.ref : e.ref.id,
        name: e.kind === 'rift' ? 'Rift Detonation' : e.ref.data.name,
        archetype: e.kind === 'rift' ? 'rift' : e.ref.data.archetype,
        color: e.kind === 'rift' ? 0xd926f2 : e.ref.data.color,
        faction: e.kind === 'rift' ? Faction.MAGITECH_AI : e.ref.data.faction
      }));
  }

  // --- Action Execution (XCOM Rules) ---
  async executeAction(unit, action) {
    this.state = CombatState.EXECUTING_ACTION;

    if (action.type === 'move') {
      await this._executeMove(unit, action.path, false, false, action.apCost ?? 1);
    } else if (action.type === 'basic_attack') {
      unit.spendAp(1, 8);
      const isRadiant = unit.data.faction === Faction.RADIANT;
      await this._resolveAttack(unit, action.targetUnit, {
        damageMult: isRadiant ? 0.6 : 1.0,
        isProjectile: isRadiant || unit.data.attackRange > 1
      });
    } else if (action.type === 'overwatch') {
      if (!unit.hasStatus(StatusType.PINNED)) {
        unit.isOverwatching = true;
        unit.spendAp(unit.ap, 10); // Ends turn
        this._log(`${unit.data.name} enters Overwatch.`, 'player');
      }
    } else if (action.type === 'skill') {
      await this._executeSkill(unit, SKILLS[action.skillId], action.targetCell, action.targetUnit);
    } else if (action.type === 'wait') {
      unit.ap = 0;
      this._log(`${unit.data.name} waits.`, 'system');
    }

    this._notifyHud();
    if (this._checkBattleEnd()) return;

    if (unit.isDead() || unit.ap <= 0) {
      this.endActiveUnitTurn();
    } else if (unit.data.faction === Faction.RADIANT) {
      this.state = CombatState.PLAYER_INPUT;
      this._notifyHud();
    }
  }

  async _executeMove(unit, path, ignoresOverwatch = false, freeMove = false, apCost = 1) {
    unit.clearSuppressionLink();
    if (!freeMove) unit.spendAp(apCost, apCost * 5);
    this.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, null);

    for (let i = 1; i < path.length; i++) {
      const step = path[i];
      await unit.tweenToCell(step);
      unit.gridPos = { ...step };

      if (!ignoresOverwatch) {
        const watcher = this._findTriggeredWatcher(unit);
        if (watcher) {
          watcher.isOverwatching = false;
          this._log(`${watcher.data.name} triggers reaction shot on ${unit.data.name}!`, 'system');
          await this._resolveAttack(watcher, unit, { damageMult: 1.0, isReactionShot: true });
          if (unit.isDead()) return;
        }
      }
    }
    this.grid.setOccupant(unit.gridPos.x, unit.gridPos.y, unit);
  }

  async _executeSkill(unit, skill, targetCell, targetUnit) {
    unit.spendAp(skill.apCost, skill.atDelay);
    unit.triggerCooldown(skill.id);
    this._log(`${unit.data.name} uses ${skill.name}.`,
      unit.data.faction === Faction.RADIANT ? 'player' : 'enemy'
    );

    switch (skill.effectType) {
      case EffectType.DAMAGE:
        if (skill.id === 'phase_lunge' && targetUnit) {
          const path = this.grid.getMovePath(unit.gridPos, targetCell, skill.range);
          if (path.length > 1) await this._executeMove(unit, path, true, true);
        }
        if (targetUnit && !unit.isDead()) {
          await this._resolveAttack(unit, targetUnit, skill);
        }
        break;

      case EffectType.KNOCKBACK:
        if (skill.aoeRadius > 0) {
          // Gale Surge (3x3)
          if (this.vfx) {
            this.vfx.spawnShockwave(this.grid.gridToWorld(targetCell.x, targetCell.y, 0), 0x38bdf8, 3.6, 0.55);
          }
          for (let dx = -skill.aoeRadius; dx <= skill.aoeRadius; dx++) {
            for (let dy = -skill.aoeRadius; dy <= skill.aoeRadius; dy++) {
              const victim = this.grid.getOccupant(targetCell.x + dx, targetCell.y + dy);
              if (victim && victim.data.faction !== unit.data.faction) {
                await this._resolveAttack(unit, victim, { ...skill, skipProjectile: true });
                if (!victim.isDead()) {
                  const kb = this.grid.resolveKnockback(victim.gridPos, { x: dx || 1, y: dy });
                  if (kb.moved) { victim.gridPos = kb.newCell; await victim.tweenToCell(kb.newCell, 120); }
                }
              }
            }
          }
        } else if (targetUnit) {
          // Shield Bash
          await this._resolveAttack(unit, targetUnit, skill);
          if (!targetUnit.isDead()) {
            const dir = { x: targetUnit.gridPos.x - unit.gridPos.x, y: targetUnit.gridPos.y - unit.gridPos.y };
            const kb = this.grid.resolveKnockback(targetUnit.gridPos, dir);
            if (kb.hitObstacle) {
              const pos = targetUnit.mesh.position.clone();
              const slamDmg = targetUnit.takeDamage(skill.flatAmount || 2, true);
              this._emitFloat(pos, `-${slamDmg} SLAM`, 'crit');
              this._log(`Wall slam! ${targetUnit.data.name} takes +${slamDmg} DMG.`, 'player');
            } else {
              targetUnit.gridPos = kb.newCell;
              await targetUnit.tweenToCell(kb.newCell, 120);
            }
          }
        }
        break;

      case EffectType.CHAIN:
        if (targetUnit) {
          if (this.vfx) {
            this.vfx.spawnBolt(unit.mesh.position.clone(), targetUnit.mesh.position.clone(), 0x38bdf8, true, 0.35);
          }
          await this._resolveAttack(unit, targetUnit, { ...skill, skipProjectile: true });
          const secondary = this.units.find(
            (u) => !u.isDead() && u !== targetUnit && u.data.faction !== unit.data.faction &&
            Math.abs(u.gridPos.x - targetUnit.gridPos.x) + Math.abs(u.gridPos.y - targetUnit.gridPos.y) <= skill.chainRadius
          );
          if (secondary) {
            if (this.vfx) {
              this.vfx.spawnBolt(targetUnit.mesh.position.clone(), secondary.mesh.position.clone(), 0x7dd3fc, true, 0.35);
            }
            this._log(`Arc Bolt chains to ${secondary.data.name}!`, 'player');
            await this._resolveAttack(unit, secondary, { ...skill, skipProjectile: true });
          }
        }
        break;

      case EffectType.SPAWN_COVER:
        this.grid.spawnFerricBulwark(targetCell.x, targetCell.y, unit.id, skill.statusDuration);
        if (this.vfx) {
          this.vfx.spawnShockwave(this.grid.gridToWorld(targetCell.x, targetCell.y, 0), 0x38bdf8, 1.5, 0.42);
        }
        break;

      case EffectType.HEAL_BUFF:
        if (targetUnit) {
          targetUnit.heal(skill.flatAmount);
          targetUnit.addStatus(skill.applyStatus, skill.statusDuration, skill.statusMagnitude, unit);
          this._emitFloat(targetUnit.mesh.position.clone(), `+${skill.flatAmount} HP`, 'heal');
          if (this.vfx) {
            this.vfx.spawnShockwave(this.grid.gridToWorld(targetUnit.gridPos.x, targetUnit.gridPos.y, 0), 0x10b981, 1.4, 0.4);
          }
          this._log(`${targetUnit.data.name} heals +${skill.flatAmount} HP & gains +2 Armor.`, 'player');
        }
        break;

      case EffectType.SHIELD:
        if (targetUnit) {
          targetUnit.addShield(skill.flatAmount);
          this._emitFloat(targetUnit.mesh.position.clone(), `+${skill.flatAmount} SHD`, 'shield');
          if (this.vfx) {
            this.vfx.spawnShockwave(this.grid.gridToWorld(targetUnit.gridPos.x, targetUnit.gridPos.y, 0), 0xd946ef, 1.4, 0.4);
          }
          this._log(`${targetUnit.data.name} gains +${skill.flatAmount} Shield.`, 'enemy');
        }
        break;

      case EffectType.STANCE:
        unit.addStatus(skill.applyStatus, skill.statusDuration, 0, unit);
        break;

      case EffectType.SUPPRESS:
        if (targetUnit) {
          if (this.vfx) {
            await this.vfx.spawnProjectile(unit.mesh.position.clone(), targetUnit.mesh.position.clone(), 0xe879f9, 44);
          }
          unit.suppressingTarget = targetUnit;
          targetUnit.addStatus(StatusType.SUPPRESSED, skill.statusDuration, 0, unit);
          this._emitFloat(targetUnit.mesh.position.clone(), 'SUPPRESSED', 'miss');
        }
        break;

      case EffectType.DEBUFF_ONLY:
        if (targetUnit) {
          if (this.vfx) {
            await this.vfx.spawnProjectile(unit.mesh.position.clone(), targetUnit.mesh.position.clone(), 0xd946ef, 48);
          }
          targetUnit.addStatus(skill.applyStatus, skill.statusDuration, 0, unit);
          this._emitFloat(targetUnit.mesh.position.clone(), 'MARKED', 'crit');
        }
        break;

      case EffectType.TELEGRAPH_RIFT: {
        const riftId = `rift_${++this._riftCounter}`;
        if (this.vfx) {
          await this.vfx.spawnProjectile(unit.mesh.position.clone(), this.grid.gridToWorld(targetCell.x, targetCell.y, 0.4), 0xd946ef, 44);
        }
        this.grid.createTelegraphedRift(riftId, targetCell, skill.aoeRadius, skill.flatAmount, unit);
        this.timeline.push({ kind: 'rift', at: skill.riftDelayAT || 40, ref: riftId });
        this._log(`3×3 Telegraphed Rift placed! Detonates at AT +${skill.riftDelayAT || 40}.`, 'rift');
        break;
      }
    }
  }

  async _resolveAttack(attacker, defender, mod = {}) {
    const dist = Math.abs(attacker.gridPos.x - defender.gridPos.x) + Math.abs(attacker.gridPos.y - defender.gridPos.y);
    if (this.vfx && attacker !== defender && !mod.skipProjectile) {
      const boltColor = attacker.data.faction === Faction.RADIANT ? 0x38bdf8 : 0xe879f9;
      if (dist > 1 || mod.isProjectile) {
        await this.vfx.spawnProjectile(attacker.mesh.position.clone(), defender.mesh.position.clone(), boltColor, 46);
      } else {
        this.vfx.spawnShockwave(this.grid.gridToWorld(defender.gridPos.x, defender.gridPos.y, 0), boltColor, 1.0, 0.25);
      }
    }

    const cover = this.grid.getCoverAgainst(attacker.gridPos, defender.gridPos);
    const context = {
      cover,
      isFlanked: cover === CoverType.NONE,
      isMelee: dist <= 1 && !mod.isProjectile,
      isReactionShot: Boolean(mod.isReactionShot),
      attackerElevation: this.grid.getElevation(attacker.gridPos.x, attacker.gridPos.y),
      defenderElevation: this.grid.getElevation(defender.gridPos.x, defender.gridPos.y)
    };

    const result = resolveAttack(attacker, defender, mod, context);
    const defPos = defender.mesh.position.clone();

    if (result.outcome === 'MISS') {
      this._emitFloat(defPos, 'MISS', 'miss');
      this._log(`${attacker.data.name} misses ${defender.data.name} (${result.preview.hitChance}%).`, 'system');
      return false;
    }

    if (result.armorShred > 0) defender.shredArmor(result.armorShred);
    if (result.consumedShocked) defender.removeStatus(StatusType.SHOCKED);

    defender.applyResolvedDamage(result.shieldDamage, result.hpDamage);

    this._emitFloat(defPos, result.isCrit ? `CRIT -${result.totalDamage}!` : `-${result.totalDamage}`, result.isCrit ? 'crit' : 'damage');
    this._log(
      `${attacker.data.name} hits ${defender.data.name} for ${result.totalDamage} DMG${result.isCrit ? ' (CRIT!)' : ''}.`,
      attacker.data.faction === Faction.RADIANT ? 'player' : 'enemy'
    );

    if (!defender.isDead() && mod.applyStatus) {
      defender.addStatus(mod.applyStatus, mod.statusDuration ?? 1, mod.statusMagnitude ?? 0, attacker);
    }

    // Knight Aegis Stance melee auto-counter
    if (!defender.isDead() && dist === 1 && defender.hasStatus(StatusType.AEGIS_STANCE)) {
      defender.removeStatus(StatusType.AEGIS_STANCE);
      const atkPos = attacker.mesh.position.clone();
      const counterDmg = attacker.takeDamage(defender.data.baseDamage, false);
      this._emitFloat(atkPos, `-${counterDmg} COUNTER`, 'crit');
      this._log(`${defender.data.name} auto-counters ${attacker.data.name} for ${counterDmg} DMG!`, 'player');
    }
    return true;
  }

  _findTriggeredWatcher(movingUnit) {
    // 1. Suppressive Beam reaction shot
    const sup = movingUnit.getStatus(StatusType.SUPPRESSED);
    if (sup && sup.sourceUnit && !sup.sourceUnit.isDead()) {
      movingUnit.removeStatus(StatusType.SUPPRESSED);
      sup.sourceUnit.suppressingTarget = null;
      return sup.sourceUnit;
    }
    // 2. Standard Overwatch
    return this.units.find(
      (u) => !u.isDead() && u.isOverwatching && u.data.faction !== movingUnit.data.faction &&
      Math.hypot(u.gridPos.x - movingUnit.gridPos.x, u.gridPos.y - movingUnit.gridPos.y) <= u.data.attackRange &&
      this.grid.hasLineOfSight(u.gridPos, movingUnit.gridPos)
    ) ?? null;
  }

  async _runEnemyTurn(unit) {
    while (!unit.isDead() && unit.ap > 0 && this.state !== CombatState.BATTLE_END) {
      const action = this.enemyAI.chooseAction(unit, this.units, this.grid);
      await this.executeAction(unit, action);
      if (action.type === 'wait') break;
      if (!unit.isDead() && unit.ap > 0 && this.state !== CombatState.BATTLE_END) {
        await sleep(320);
      }
    }
  }

  _checkBattleEnd() {
    const playersAlive = this.units.some((u) => u.data.faction === Faction.RADIANT && !u.isDead());
    const enemiesAlive = this.units.some((u) => u.data.faction === Faction.MAGITECH_AI && !u.isDead());
    if (!playersAlive || !enemiesAlive) {
      this.state = CombatState.BATTLE_END;
      for (const u of this.units) u.setActiveHighlight(false);
      this._notifyHud({ winner: playersAlive ? Faction.RADIANT : Faction.MAGITECH_AI });
      return true;
    }
    return false;
  }

  _emitFloat(worldPos, text, tone = 'damage') {
    if (this.onFloatText) {
      this.onFloatText(worldPos, text, tone);
    }
  }

  _log(text, tone = 'system') {
    this.logs.unshift({ text, tone });
    if (this.logs.length > 6) this.logs.pop();
  }

  _notifyHud(extra = {}) {
    if (this.onHudUpdate) {
      this.onHudUpdate({
        state: this.state,
        activeUnit: this.activeUnit,
        turnOrder: this.getTurnOrderPreview(10),
        logs: this.logs,
        ...extra
      });
    }
  }
}
