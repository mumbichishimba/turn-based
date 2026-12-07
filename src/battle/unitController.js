import * as THREE from 'three';
import { StatusEffect, StatusType, STATUS_COLORS, NEGATIVE_STATUSES } from '../data/statuses.js';
import { SKILLS } from '../data/skills.js';
import { Faction } from '../data/units.js';
import { getWeaponTheme } from '../data/equipment.js';
import { getUnlockedSkillCount } from '../data/breakpoints.js';
import { CoverType } from './gridManager.js';
import { resolveUnitStats, scaleHazardDamage } from './statResolver.js';
import gsap from 'gsap';
import { gsapDuration, gsapPromise } from '../utils/gsapAnimation.js';
import { SHARED_GEOS, SHARED_MATS, SHARED_TEXTURES } from '../scene/assetCache.js';
import { DIRECTIONAL_ART_TIERS, CLASS_ULTIMATES } from './directionalCombat.js';

export class UnitController {
  constructor(id, blueprint, startCell, grid, scene) {
    this.id = id;
    this.data = blueprint;
    this.grid = grid;
    this.scene = scene;

    // Mutable Dynamic Attributes, Progression & Loadout
    this.attributes = {
      str: 0,
      dex: 0,
      int: 0,
      fai: 0,
      ...(blueprint.attributes || {})
    };
    this.rank = 7;
    this.useProgressionMastery = false;
    this.loadout = null;
    this.activeTheme = null;
    this.trophySkillId = null;
    this.satchelCharges = [];
    this.statOverrides = {};
    this.weaknesses = [...(blueprint.weaknesses || [])];
    this.resistances = [...(blueprint.resistances || [])];
    this.isDummy = Boolean(blueprint.isDummy);
    this.waveScale = { hpMult: 1, baseCritOverride: null };

    // Runtime Stats derived via StatResolver
    const resolved = resolveUnitStats(this);
    this.maxHp = resolved.maxHp;
    this.hp = resolved.maxHp;
    this.shield = blueprint.startingShield ?? 0;
    this.armor = blueprint.armor ?? 0;
    this.maxPoise = blueprint.maxPoise ?? 6;
    this.poise = this.maxPoise;
    this.spd = blueprint.spd;
    this.ap = 2;
    this.canMove = true;
    this.canAct = true;
    this.reactionCharges = 1;
    this.focus = 0;
    this.overdrive = 0;
    this.overdriveExhaustionTurns = 0;
    this._overdriveExhaustionStartId = null;
    this._overdriveActionId = null;
    this._overdriveActionGain = 0;
    this.ultimateUsesThisEncounter = 0;
    this.skipNextTurn = false;
    this.nextTurnApPenalty = 0;
    this.facingAngleDeg = 0;
    this.quickStepUsedThisTurn = false;
    this.miracleConduitUsed = false;
    this.triggeredMiracleLastHit = false;

    // Trails AT-Bar state
    this.at = Math.round(1000 / this.spd);
    this.turnActionDelay = 0;
    this.hasAtCritBonus = false;
    this.hasZeroApAvailable = false;

    // Tactical state
    this.gridPos = { x: startCell.x, y: startCell.y };
    this.surfaceId = startCell.surfaceId || 'surface_0';
    this.isOverwatching = false;
    this.suppressingTarget = null;
    this.statuses = [];
    this.cooldowns = new Map(); // skillId -> turnsRemaining

    // Three.js Greybox Capsule + Faction Base Ring
    this.mesh = this._createCapsuleMesh(blueprint.color, blueprint.faction);
    this.mesh.position.copy(grid.gridToWorld(startCell.x, startCell.y, 0.9, this.surfaceId));
    this.scene.add(this.mesh);
    this.grid.setOccupant(startCell.x, startCell.y, this, this.surfaceId);
  }

  getResolvedStats() {
    return resolveUnitStats(this);
  }

  applyOperativeProfile(profile, options = {}) {
    if (!profile) return this.getResolvedStats();
    const { preserveHp = false, enableMastery = true } = options;

    this.rank = Math.max(1, Math.min(7, Number(profile.rank ?? 1)));
    this.useProgressionMastery = Boolean(enableMastery);
    if (profile.attributes) {
      this.attributes = { ...this.attributes, ...profile.attributes };
    }
    this.loadout = profile.loadout ? { ...profile.loadout } : null;

    const themeId = this.loadout?.theme?.id || this.loadout?.themeId || this.data.defaultThemeId;
    this.activeTheme = getWeaponTheme(themeId, this.data.archetype);
    this.trophySkillId = this.loadout?.trophy?.skillId || this.loadout?.trophyId || null;

    const prevMaxHp = this.maxHp;
    const resolved = this.getResolvedStats();
    this.maxHp = resolved.maxHp;

    if (preserveHp) {
      const delta = this.maxHp - prevMaxHp;
      this.hp = Math.max(1, Math.min(this.maxHp, this.hp + (delta > 0 ? delta : 0)));
    } else {
      this.hp = this.maxHp;
      this.shield = resolved.gearStartingShield;
    }
    this.armor = resolved.gearArmor;

    const rawConsumables = this.loadout?.consumables || [];
    const cap = resolved.satchelCapacity ?? 2;
    this.satchelCharges = rawConsumables.slice(0, cap).map((id) => ({ id, used: false }));
    return resolved;
  }

  getWeaponTheme() {
    return this.activeTheme || getWeaponTheme(this.loadout?.themeId || this.data.defaultThemeId, this.data.archetype);
  }

  getBasicProjectileId() {
    return this.activeTheme?.basicProjectile || this.data.basicProjectile || null;
  }

  getBasicMeleeId() {
    return this.activeTheme?.basicMelee || this.data.basicMelee || null;
  }

  getSkillIds() {
    return this.activeTheme?.skills || this.data.skills || [];
  }

  getTrophySkillId() {
    return this.trophySkillId || null;
  }

  getSignatureSkillId() {
    const ids = this.getSkillIds();
    return this.activeTheme?.signatureSkillId || ids[3] || null;
  }

  isSkillUnlocked(slotIndex) {
    if (!this.useProgressionMastery) return true;
    return slotIndex < getUnlockedSkillCount(this.rank);
  }

  getEffectiveRangeBonus(skill = null) {
    const resolved = this.getResolvedStats();
    let bonus = resolved.gearRangeBonus ?? 0;
    if (resolved.breakpoints?.int3 && (!skill || !skill.aoeRadius || skill.aoeRadius === 0)) {
      if (!skill || skill.primaryStat === 'int' || skill.element || resolved.catalyst) {
        bonus += 1;
      }
    }
    if (this.hasStatus(StatusType.FOCUSED)) bonus += 1;
    return bonus;
  }

  getEffectiveAoeBonus(skill = null) {
    if (!skill || !(skill.aoeRadius > 0) || skill.isSupport) return 0;
    const resolved = this.getResolvedStats();
    let bonus = resolved.gearAoeBonus ?? 0;
    if (resolved.breakpoints?.int3 && (skill.primaryStat === 'int' || skill.element || resolved.catalyst)) {
      bonus += 1;
    }
    return Math.min(1, bonus);
  }

  getSkillEffectiveCooldown(skillId) {
    const skill = SKILLS[skillId];
    if (!skill) return 0;
    let cd = skill.cooldown ?? 0;
    if (cd > 0 && this.useProgressionMastery && this.rank >= 7 && skillId === this.getSignatureSkillId()) {
      cd = Math.max(1, cd - 1);
    }
    return cd;
  }

  isDead() {
    return this.hp <= 0;
  }

  setVisibleInFoW(visible) {
    if (this.mesh) this.mesh.visible = visible;
  }

  isAdjacentToHalfCover() {
    if (!this.grid || typeof this.grid.getCell !== 'function') return false;
    const dirs = [
      [1, 0], [-1, 0], [0, 1], [0, -1],
      [1, 1], [1, -1], [-1, 1], [-1, -1]
    ];
    for (const [dx, dy] of dirs) {
      const cell = this.grid.getCell(this.gridPos.x + dx, this.gridPos.y + dy, this.surfaceId);
      if (cell && cell.cover === CoverType.HALF) return true;
    }
    return false;
  }

  getEffectiveMoveRange() {
    if (this.hasStatus(StatusType.IMMOBILIZED)) return 0;
    const resolved = this.getResolvedStats();
    const pinnedPenalty = this.hasStatus(StatusType.PINNED) ? 2 : 0;
    const chilledPenalty = this.hasStatus(StatusType.CHILLED) ? 2 : 0;
    const panickedPenalty = this.hasStatus(StatusType.PANICKED) ? 1 : 0;
    const pronePenalty = this.hasStatus(StatusType.PRONE) ? 1 : 0;
    const hastedBonus = this.hasStatus(StatusType.HASTED) ? 1 : 0;
    const quickStepBonus =
      resolved.breakpoints?.dex3 && !this.quickStepUsedThisTurn && this.isAdjacentToHalfCover() ? 1 : 0;
    return Math.max(1, resolved.moveRange - pinnedPenalty - chilledPenalty - panickedPenalty - pronePenalty + hastedBonus + quickStepBonus);
  }

  getEffectiveArmor() {
    const bonus = this.getStatus(StatusType.IRON_ARMOR)?.magnitude ?? 0;
    return Math.max(0, this.armor + bonus);
  }

  getEffectiveAim() {
    let aim = this.getResolvedStats().baseAim;
    if (this.hasStatus(StatusType.FOCUSED)) aim += 15;
    if (this.hasStatus(StatusType.POISONED)) aim -= 15;
    if (this.hasStatus(StatusType.PANICKED)) aim -= 20;
    if (this.hasStatus(StatusType.SHOCKED)) aim -= 20;
    if (this.hasStatus(StatusType.SUPPRESSED)) aim -= 25;
    return Math.max(5, aim);
  }

  getEffectiveEvasion() {
    return Math.max(0, this.getResolvedStats().evasion - (this.overdriveExhaustionTurns > 0 ? 15 : 0));
  }

  beginOverdriveAction(actionId) {
    this._overdriveActionId = actionId;
    this._overdriveActionGain = 0;
  }

  endOverdriveAction(actionId) {
    if (this._overdriveActionId !== actionId) return;
    this._overdriveActionId = null;
    this._overdriveActionGain = 0;
  }

  gainOverdrive(amount) {
    if (
      this.data.faction !== Faction.RADIANT ||
      this.isDead() ||
      this.overdriveExhaustionTurns > 0 ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) return 0;
    const actionRoom = this._overdriveActionId === null
      ? amount
      : Math.max(0, 35 - this._overdriveActionGain);
    const gained = Math.min(amount, actionRoom, 100 - this.overdrive);
    if (gained <= 0) return 0;
    this.overdrive += gained;
    if (this._overdriveActionId !== null) this._overdriveActionGain += gained;
    return gained;
  }

  gainFocus(amount = 1) {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const gained = Math.min(Math.floor(amount), 4 - this.focus);
    this.focus += gained;
    return gained;
  }

  canUseDirectionalArt(tier) {
    const cost = DIRECTIONAL_ART_TIERS[tier];
    return Boolean(
      cost &&
      !this.isDead() &&
      !this.hasStatus(StatusType.STAGGERED) &&
      !this.hasStatus(StatusType.INCAPACITATED) &&
      this.ap >= cost.apCost &&
      this.focus >= cost.focusCost &&
      (this.cooldowns.get(`directional_${tier.toLowerCase()}`) ?? 0) === 0
    );
  }

  canUseUltimate(maxUses = 1) {
    const ultimate = CLASS_ULTIMATES[this.data.archetype];
    const focusCost = this.hasParagonUltimateCapstone() ? 0 : 2;
    return Boolean(
      ultimate &&
      !this.isDead() &&
      !this.hasStatus(StatusType.STAGGERED) &&
      !this.hasStatus(StatusType.SILENCED) &&
      !this.hasStatus(StatusType.INCAPACITATED) &&
      this.overdrive >= 100 &&
      this.ap >= 2 &&
      this.focus >= focusCost &&
      this.ultimateUsesThisEncounter < maxUses &&
      (this.cooldowns.get(ultimate.id) ?? 0) === 0
    );
  }

  hasParagonUltimateCapstone() {
    return this.rank >= 7 && (
      this.loadout?.capstoneId === 'paragon' ||
      this.loadout?.paragonCapstone === true
    );
  }

  finishTurn(turnId) {
    if (
      this.overdriveExhaustionTurns > 0 &&
      this._overdriveExhaustionStartId !== turnId
    ) {
      this.overdriveExhaustionTurns -= 1;
      this._overdriveExhaustionStartId = null;
    }
  }

  getEffectiveCritChance() {
    return this.getResolvedStats().critChance;
  }

  reviveVisuals() {
    if (!this.mesh) return;
    if (this._deathTimeline) {
      this._deathTimeline.kill();
      this._deathTimeline = null;
    }
    gsap.killTweensOf(this.mesh.rotation);
    gsap.killTweensOf(this.mesh.position);
    gsap.killTweensOf(this.mesh.scale);
    this.mesh.rotation.set(0, 0, 0);
    this.mesh.scale.set(1, 1, 1);
    this.mesh.position.copy(this.grid.gridToWorld(this.gridPos.x, this.gridPos.y, 0.9, this.surfaceId));
    if (this._bodyMat) {
      this._bodyMat.color.setHex(this.data.color);
      this._bodyMat.emissiveIntensity = this._baseEmissiveIntensity ?? 0;
    }
    this._syncStatusRing(false);
    if (this.mesh.parent !== this.scene) {
      this.scene.add(this.mesh);
    }
    this.mesh.visible = true;
    this.grid.setOccupant(this.gridPos.x, this.gridPos.y, this, this.surfaceId);
  }

  applyStatUpdate(patch = {}) {
    const wasDead = this.isDead();
    if (patch.attributes) {
      this.attributes = { ...this.attributes, ...patch.attributes };
    }
    if (patch.loadout !== undefined) {
      this.loadout = patch.loadout ? { ...patch.loadout } : null;
      const themeId = this.loadout?.theme?.id || this.loadout?.themeId || this.data.defaultThemeId;
      this.activeTheme = this.loadout ? getWeaponTheme(themeId, this.data.archetype) : null;
      this.trophySkillId = this.loadout?.trophy?.skillId || this.loadout?.trophyId || null;
    }
    if (patch.rank !== undefined) {
      this.rank = Math.max(1, Math.min(7, Number(patch.rank) || 1));
    }
    if (patch.useProgressionMastery !== undefined) {
      this.useProgressionMastery = Boolean(patch.useProgressionMastery);
    }
    if (patch.statOverrides) {
      this.statOverrides = { ...this.statOverrides, ...patch.statOverrides };
    }
    if (patch.clearStatOverrides) {
      this.statOverrides = {};
    }
    if (patch.weaknesses !== undefined) {
      this.weaknesses = [...patch.weaknesses];
    }
    if (patch.resistances !== undefined) {
      this.resistances = [...patch.resistances];
    }
    if (patch.armor !== undefined) {
      this.armor = Math.max(0, Math.round(patch.armor));
    }
    if (patch.shield !== undefined) {
      this.shield = Math.max(0, Math.round(patch.shield));
    }
    if (patch.maxHp !== undefined) {
      this.statOverrides = { ...this.statOverrides, maxHp: Math.max(1, Math.round(patch.maxHp)) };
    } else if (patch.attributes || patch.clearStatOverrides || patch.statOverrides?.maxHpBonus !== undefined) {
      if (this.statOverrides.maxHp !== undefined && patch.maxHp === undefined && patch.attributes) {
        delete this.statOverrides.maxHp;
      }
    }

    const prevMaxHp = this.maxHp;
    const resolved = this.getResolvedStats();
    this.maxHp = resolved.maxHp;
    if (patch.loadout && patch.armor === undefined) {
      this.armor = resolved.gearArmor;
    }

    if (patch.resetHp) {
      this.hp = this.maxHp;
      this.poise = this.maxPoise;
      if (patch.loadout && patch.shield === undefined) {
        this.shield = resolved.gearStartingShield;
      }
    } else if (patch.hp !== undefined) {
      this.hp = Math.max(0, Math.min(this.maxHp, Math.round(patch.hp)));
    } else if (!wasDead && this.maxHp !== prevMaxHp) {
      const delta = this.maxHp - prevMaxHp;
      this.hp = Math.max(1, Math.min(this.maxHp, this.hp + (delta > 0 ? delta : 0)));
    } else {
      this.hp = Math.min(this.hp, this.maxHp);
    }

    if (wasDead && !this.isDead()) {
      this.reviveVisuals();
    }
    return resolved;
  }

  setActiveHighlight(isActive) {
    if (!this._activeRing) return;
    this._activeRing.visible = isActive;
  }

  // --- Turn Lifecycle (Trails AT-Bar) ---
  onTurnStart() {
    this.ap = 2;
    this.canMove = true;
    this.canAct = true;
    this.turnActionDelay = 0;
    this.hasAtCritBonus = false;
    this.hasZeroApAvailable = false;
    this.isOverwatching = false;
    this.reactionCharges = 1;
    this.quickStepUsedThisTurn = false;
    this.clearSuppressionLink();
    if (this.nextTurnApPenalty > 0) {
      this.nextTurnApPenalty -= 1;
      this.canMove = false;
      this.ap = 1;
    }

    // Tick cooldowns
    for (const [skillId, cd] of this.cooldowns.entries()) {
      if (cd <= 1) this.cooldowns.delete(skillId);
      else this.cooldowns.set(skillId, cd - 1);
    }

    // Tick statuses (Bleeding & Burning deal damage at start of turn)
    let dotDamage = 0;
    let statusExpired = false;
    for (let i = this.statuses.length - 1; i >= 0; i--) {
      const st = this.statuses[i];
      if (st.type === StatusType.BLEEDING) {
        dotDamage += this.takeDamage(st.magnitude || 1, true);
      } else if (st.type === StatusType.BURNING) {
        dotDamage += this.takeDamage(st.magnitude || 2, true, true);
      }
      if (st.tick()) {
        this.statuses.splice(i, 1);
        statusExpired = true;
      }
    }
    if (statusExpired) this._syncStatusRing();
    return dotDamage;
  }

  computeNextATDelay() {
    // 2C: Action-Summed Delay with minimum floor of 15
    return Math.round(Math.max(15, this.turnActionDelay) * (100 / this.spd));
  }

  spendMove(atDelay = 15, isSprint = false) {
    this.canMove = false;
    if (isSprint) this.canAct = false;
    this.ap = Number(this.canMove) + Number(this.canAct);
    this.turnActionDelay += atDelay;
  }

  spendAction(atDelay = 20, endsTurn = true) {
    this.canAct = false;
    if (endsTurn) this.canMove = false;
    this.ap = Number(this.canMove) + Number(this.canAct);
    this.turnActionDelay += atDelay;
  }

  spendAp(cost, atDelay = 15) {
    if (cost >= 2) {
      this.canMove = false;
      this.canAct = false;
    } else if (cost === 1) {
      if (this.canAct) this.canAct = false;
      else this.canMove = false;
    }
    this.ap = Number(this.canMove) + Number(this.canAct);
    this.turnActionDelay += atDelay;
  }

  canUseSkill(skillId) {
    const skill = SKILLS[skillId];
    if (!skill) return false;
    if (skill.isTrophy && skillId !== this.getTrophySkillId()) return false;
    if (!skill.isTrophy && this.useProgressionMastery) {
      const idx = this.getSkillIds().indexOf(skillId);
      if (idx !== -1 && !this.isSkillUnlocked(idx)) return false;
    }
    if (!this.canAct && !this.hasZeroApAvailable) return false;
    const effectiveCost = this.hasZeroApAvailable ? 0 : skill.apCost;
    if (this.ap < effectiveCost) return false;
    if ((this.cooldowns.get(skillId) ?? 0) > 0) return false;
    return true;
  }

  triggerCooldown(skillId) {
    const cd = this.getSkillEffectiveCooldown(skillId);
    if (cd > 0) {
      this.cooldowns.set(skillId, cd);
    }
  }

  _tryTriggerMiracleConduit() {
    if (this.hp > 0 || this.miracleConduitUsed) return false;
    const resolved = this.getResolvedStats();
    if (!resolved.breakpoints?.fai7) return false;
    this.hp = 1;
    this.miracleConduitUsed = true;
    this.shield += Math.max(4, Math.round(4 * (resolved.supportMult ?? 1)));
    this.triggeredMiracleLastHit = true;
    return true;
  }

  // --- Damage, Healing, Shield & Statuses ---
  takeDamage(rawAmount, ignoreArmor = false, isElementalHazard = false) {
    if (this.isDead()) return 0;
    this.triggeredMiracleLastHit = false;

    // Taking damage breaks Suppressive Beam immediately
    this.clearSuppressionLink();

    let dmg = isElementalHazard ? scaleHazardDamage(rawAmount, this.getResolvedStats()) : rawAmount;
    if (this.hasStatus(StatusType.SHOCKED)) {
      dmg += 2;
      this.removeStatus(StatusType.SHOCKED); // Consumed on next hit
    }
    if (this.hasStatus(StatusType.AEGIS_STANCE)) {
      dmg = Math.max(1, Math.ceil(dmg * 0.5));
    }

    // 1. Shield absorbs damage first (1:1)
    let shieldAbsorbed = 0;
    if (this.shield > 0) {
      shieldAbsorbed = Math.min(this.shield, dmg);
      this.shield -= shieldAbsorbed;
      dmg -= shieldAbsorbed;
    }

    // 2. Remaining damage reduced by Effective Armor (minimum 1 if any overflow remains)
    let hpDmg = 0;
    if (dmg > 0) {
      hpDmg = ignoreArmor ? Math.max(1, dmg) : Math.max(1, dmg - this.getEffectiveArmor());
      this.hp = Math.max(0, this.hp - hpDmg);
    }

    const totalApplied = shieldAbsorbed + hpDmg;
    if (totalApplied > 0) this.gainOverdrive(hpDmg > 0 ? 15 : 10);
    this._flashDamage();

    if (this.hp <= 0 && !this._tryTriggerMiracleConduit()) {
      this.grid.setOccupant(this.gridPos.x, this.gridPos.y, null);
      this._playDeathAnimation();
    }
    return totalApplied;
  }

  applyResolvedDamage(shieldDamage, hpDamage) {
    if (this.isDead()) return 0;
    this.triggeredMiracleLastHit = false;
    this.clearSuppressionLink();
    this.shield = Math.max(0, this.shield - shieldDamage);
    this.hp = Math.max(0, this.hp - hpDamage);
    const totalApplied = shieldDamage + hpDamage;
    if (totalApplied > 0) this.gainOverdrive(hpDamage > 0 ? 15 : 10);
    this._flashDamage();

    if (this.hp <= 0 && !this._tryTriggerMiracleConduit()) {
      this.grid.setOccupant(this.gridPos.x, this.gridPos.y, null);
      this._playDeathAnimation();
    }
    return totalApplied;
  }

  takePoiseDamage(amount) {
    if (this.isDead() || amount <= 0) {
      return { broke: false, remaining: this.poise, maxPoise: this.maxPoise };
    }
    this.poise = Math.max(0, this.poise - amount);
    if (this.poise <= 0) {
      this.poise = this.maxPoise;
      this.addStatus(StatusType.STAGGERED, 2);
      return { broke: true, remaining: this.poise, maxPoise: this.maxPoise };
    }
    return { broke: false, remaining: this.poise, maxPoise: this.maxPoise };
  }

  heal(amount) {
    if (this.isDead()) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  addShield(amount) {
    if (this.isDead()) return;
    this.shield += amount;
  }

  shredArmor(amount) {
    this.armor = Math.max(0, this.armor - amount);
  }

  addStatus(type, duration = 1, magnitude = 0, sourceUnit = null, rng = Math.random) {
    if (type === StatusType.NONE) return false;
    if (NEGATIVE_STATUSES.has(type) && this.hasStatus(StatusType.IMMUNE)) {
      return false;
    }
    if (NEGATIVE_STATUSES.has(type) && this.hasStatus(StatusType.HUNKERED) && rng() < 0.25) {
      return false;
    }
    if (type === StatusType.PANICKED) {
      const resolved = this.getResolvedStats();
      const saveChance = Math.min(75, 20 + (resolved.fai || 0) * 8);
      const rollA = rng() * 100;
      const rollB = resolved.breakpoints?.fai3 ? rng() * 100 : rollA;
      if (Math.min(rollA, rollB) < saveChance) {
        return false;
      }
    }
    this.removeStatus(type);
    this.statuses.push(new StatusEffect(type, duration, magnitude, sourceUnit));
    this._syncStatusRing();
    return true;
  }

  cleanseNegativeStatuses() {
    const before = this.statuses.length;
    this.statuses = this.statuses.filter((s) => !NEGATIVE_STATUSES.has(s.type));
    const removed = before - this.statuses.length;
    if (removed > 0) this._syncStatusRing();
    return removed;
  }

  hasStatus(type) {
    return this.statuses.some((s) => s.type === type);
  }

  getStatus(type) {
    return this.statuses.find((s) => s.type === type) ?? null;
  }

  removeStatus(type) {
    const before = this.statuses.length;
    this.statuses = this.statuses.filter((s) => s.type !== type);
    if (this.statuses.length !== before) this._syncStatusRing();
  }

  clearStatuses() {
    if (this.statuses.length === 0) return;
    this.statuses = [];
    this._syncStatusRing();
  }

  _syncStatusRing(animate = true) {
    const ring = this._statusRing;
    const material = this._statusRingMat;
    if (!ring || !material) return;

    gsap.killTweensOf(ring.scale);
    gsap.killTweensOf(material);
    const latestStatus = this.statuses[this.statuses.length - 1];
    if (!latestStatus) {
      if (!ring.visible) return;
      if (!animate) {
        ring.visible = false;
        material.opacity = 0;
        return;
      }
      gsap.to(material, {
        opacity: 0,
        duration: gsapDuration(220),
        ease: 'power1.out',
        onComplete: () => {
          if (this.statuses.length === 0) ring.visible = false;
        }
      });
      return;
    }

    material.color.setHex(STATUS_COLORS[latestStatus.type] ?? 0xffffff);
    ring.visible = true;
    if (!animate) {
      material.opacity = 0.68;
      ring.scale.setScalar(1);
      return;
    }

    gsap.fromTo(ring.scale, {
      x: 0.72,
      y: 0.72,
      z: 0.72
    }, {
      x: 1.1,
      y: 1.1,
      z: 1.1,
      duration: gsapDuration(180),
      ease: 'back.out(2)',
      onComplete: () => {
        gsap.to(ring.scale, {
          x: 1,
          y: 1,
          z: 1,
          duration: gsapDuration(240),
          ease: 'power2.out'
        });
      }
    });
    gsap.fromTo(material, { opacity: 0.08 }, {
      opacity: 0.68,
      duration: gsapDuration(260),
      ease: 'power1.out'
    });
  }

  clearSuppressionLink() {
    if (this.suppressingTarget) {
      this.suppressingTarget.removeStatus(StatusType.SUPPRESSED);
      this.suppressingTarget = null;
    }
  }

  // --- Async Three.js Movement Tween (Tab-Safe) ---
  tweenToCell(cell, durationMs = 150) {
    const surfId = cell.surfaceId || this.surfaceId;
    this.surfaceId = surfId;
    const end = this.grid.gridToWorld(cell.x, cell.y, 0.9, surfId);
    return gsapPromise(this.mesh.position, {
      x: end.x,
      y: end.y,
      z: end.z,
      ease: 'power2.inOut'
    }, durationMs);
  }

  playAttackLunge(targetWorldPos) {
    if (!this.mesh || !targetWorldPos || this.isDead()) return Promise.resolve();
    const origin = this.mesh.position.clone();
    const dir = new THREE.Vector3(targetWorldPos.x - origin.x, 0, targetWorldPos.z - origin.z);
    if (dir.lengthSq() > 0.001) {
      dir.normalize();
      this.mesh.rotation.y = Math.atan2(dir.x, dir.z);
    }
    const peak = origin.clone().addScaledVector(dir, 0.42);
    return new Promise((resolve) => {
      gsap.timeline({
        onComplete: () => {
          if (!this.isDead()) this.mesh.position.copy(origin);
          resolve();
        },
        onInterrupt: resolve
      }).to(this.mesh.position, {
        x: peak.x,
        y: peak.y,
        z: peak.z,
        duration: gsapDuration(130) * 0.5,
        ease: 'power2.out'
      }).to(this.mesh.position, {
        x: origin.x,
        y: origin.y,
        z: origin.z,
        duration: gsapDuration(130) * 0.5,
        ease: 'power2.in'
      });
    });
  }

  _playDeathAnimation() {
    if (!this.mesh) return;
    if (this._deathTimeline) {
      this._deathTimeline.kill();
      this._deathTimeline = null;
    }
    const startY = this.mesh.position.y;
    this._deathTimeline = gsap.timeline({
      onComplete: () => {
        if (this.isDead()) this.scene.remove(this.mesh);
      }
    }).to(this.mesh.rotation, {
      z: Math.PI * 0.45,
      duration: gsapDuration(240),
      ease: 'power2.out'
    }, 0).to(this.mesh.position, {
      y: startY - 0.45,
      duration: gsapDuration(240),
      ease: 'power2.in'
    }, 0).to(this.mesh.scale, {
      x: 0.15,
      y: 0.15,
      z: 0.15,
      duration: gsapDuration(240),
      ease: 'power2.in'
    }, 0);
  }

  dispose() {
    if (this._deathTimeline) {
      this._deathTimeline.kill();
      this._deathTimeline = null;
    }
    if (this._statusRing) {
      gsap.killTweensOf(this._statusRing.scale);
      gsap.killTweensOf(this._statusRingMat);
    }
    this.scene.remove(this.mesh);
    if (this._bodyMat) this._bodyMat.dispose();
    if (this._silMat) this._silMat.dispose();
    if (this._statusRingMat) this._statusRingMat.dispose();
  }

  _createCapsuleMesh(colorHex, faction) {
    const group = new THREE.Group();
    const isEnemy = faction === Faction.MAGITECH_AI;
    const isArchon = this.data.archetype === 'archon_vessel';
    const geo = isArchon ? SHARED_GEOS.unitCapsuleArchon : SHARED_GEOS.unitCapsuleStandard;

    let stripeTex = null;
    if (isEnemy) {
      if (this.data.archetype === 'aether_fusilier') {
        stripeTex = SHARED_TEXTURES.enemyStripeHorizontal;
      } else if (isArchon) {
        stripeTex = SHARED_TEXTURES.enemyStripeChevron;
      } else {
        stripeTex = SHARED_TEXTURES.enemyStripeDiagonal;
      }
    }

    this._baseEmissiveIntensity = isEnemy ? 0.24 : 0;
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      map: stripeTex,
      emissive: isEnemy ? colorHex : 0x000000,
      emissiveMap: stripeTex,
      emissiveIntensity: this._baseEmissiveIntensity,
      roughness: isEnemy ? 0.36 : 0.42,
      metalness: isEnemy ? 0.45 : 0.2
    });
    const body = new THREE.Mesh(geo, mat);
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData.unitId = this.id;
    this._bodyMat = mat;
    group.add(body);

    // Floating dark-metallic hexagonal crown halo for Archon-Vessel elites
    if (isArchon) {
      const crown = new THREE.Mesh(SHARED_GEOS.archonCrownRing, SHARED_MATS.archonCrown);
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 1.24;
      group.add(crown);
    }

    // Subtle x-ray silhouette so units remain readable behind y=2..3 towers
    const silMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.2,
      depthTest: false,
      depthWrite: false
    });
    const sil = new THREE.Mesh(geo, silMat);
    sil.scale.setScalar(0.94);
    sil.renderOrder = 2;
    this._silMat = silMat;
    group.add(sil);

    const ringGeo = isEnemy ? SHARED_GEOS.enemyBaseRing : SHARED_GEOS.unitBaseRing;
    const ringMat = isEnemy ? SHARED_MATS.enemyRing : SHARED_MATS.radiantRing;
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.84;
    group.add(ring);

    const activeRing = new THREE.Mesh(SHARED_GEOS.unitActiveRing, SHARED_MATS.activeRing);
    activeRing.rotation.x = -Math.PI / 2;
    activeRing.position.y = -0.83;
    activeRing.visible = false;
    this._activeRing = activeRing;
    group.add(activeRing);

    const statusRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const statusRing = new THREE.Mesh(SHARED_GEOS.unitStatusRing, statusRingMat);
    statusRing.rotation.x = -Math.PI / 2;
    statusRing.position.y = -0.82;
    statusRing.visible = false;
    this._statusRing = statusRing;
    this._statusRingMat = statusRingMat;
    group.add(statusRing);

    group.userData.unitId = this.id;
    return group;
  }

  _flashDamage() {
    if (!this._bodyMat) return;
    const orig = this.data.color;
    this._bodyMat.color.setHex(0xffffff);
    this._bodyMat.emissiveIntensity = 0.85;
    if (this.mesh && !this.isDead()) {
      this.mesh.scale.set(1.12, 0.9, 1.12);
    }
    setTimeout(() => {
      if (!this.isDead() && this._bodyMat) {
        this._bodyMat.color.setHex(orig);
        this._bodyMat.emissiveIntensity = this._baseEmissiveIntensity ?? 0;
        if (this.mesh) this.mesh.scale.set(1, 1, 1);
      }
    }, 150);
  }
}
