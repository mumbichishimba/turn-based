import * as THREE from 'three';
import { StatusEffect, StatusType, STATUS_COLORS, NEGATIVE_STATUSES } from '../data/statuses.js';
import { SKILLS } from '../data/skills.js';
import { Faction } from '../data/units.js';
import { getWeaponTheme, CONSUMABLES } from '../data/equipment.js';
import { getUnlockedSkillCount } from '../data/breakpoints.js';
import { CoverType } from './gridManager.js';
import { resolveUnitStats, scaleHazardDamage } from './statResolver.js';
import gsap from 'gsap';
import { gsapDuration, gsapPromise } from '../utils/gsapAnimation.js';
import { SHARED_GEOS, SHARED_MATS, SHARED_TEXTURES } from '../scene/assetCache.js';
import { DIRECTIONAL_ART_TIERS, CLASS_ULTIMATES } from './directionalCombat.js';
import { isPointInHazardZone } from './contracts.js';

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
    this.isMagicCapable = blueprint.isMagicCapable !== false;
    this.activeWeaponCoating = null;
    this.coatingUsedThisTurn = false;
    this.threatTier = blueprint.threatTier || (blueprint.archetype === 'archon_vessel' ? 'MINI_BOSS' : 'STANDARD_MOB');
    this.enemyFactionId = blueprint.enemyFactionId || null;
    this.organBroken = false;
    this.revivedWithPhoenix = false;
    this.satchelCharges = [];
    this.statOverrides = {};
    this.weaknesses = [...(blueprint.weaknesses || [])];
    this.resistances = [...(blueprint.resistances || [])];
    this.isDummy = Boolean(blueprint.isDummy);
    this.waveScale = { hpMult: 1, baseCritOverride: null };
    this.statuses = [];

    // Runtime Stats derived via StatResolver
    const resolved = resolveUnitStats(this);
    this.maxHp = resolved.maxHp;
    this.hp = resolved.maxHp;
    this.shield = blueprint.startingShield ?? 0;
    this.armor = blueprint.armor ?? 0;
    this.maxPoise = blueprint.maxPoise ?? 6;
    this.poise = this.maxPoise;
    this.maxPosture = Math.max(40, this.maxPoise * 25);
    this.posture = 0;
    this.isStaggered = false;
    this.spd = blueprint.spd;
    this.ap = 2;
    this.maxAp = 2;
    this.canMove = true;
    this.hasMovedThisTurn = false;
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

    // Gridless Stealth & Combat Contract Fields
    const isArchon = blueprint.archetype === 'archon_vessel';
    this.bodyRadius = isArchon ? 0.52 : 0.45;
    this.isHiddenInReserve = false;
    this.alertState = 'UNAWARE';
    this.suspicionPct = 0;
    this.visionCone = {
      rangeMeters: isArchon ? 13.0 : 11.0,
      halfAngleDeg: 50,
      blockedByHighCover: true
    };
    this.coverState = { inCover: false, coverType: 'NONE', anchorId: null, isBraced: false };
    this.overwatchCone = null;
    this._isMovingAnim = false;
    this._animPhase = (String(id).length * 1.73) % (Math.PI * 2);

    // Trails AT-Bar state
    this.at = Math.round(1000 / this.spd);
    this.turnActionDelay = 0;
    this.hasAtCritBonus = false;
    this.hasZeroApAvailable = false;

    // Tactical state
    const spawnWorld = startCell?.worldPos || (typeof startCell?.z === 'number' ? startCell : null);
    if (grid?.isNavWorld3D && spawnWorld) {
      const gp = grid.worldToGrid(spawnWorld);
      this.gridPos = { x: gp.x, y: gp.y };
      this.surfaceId = 'nav3d';
      this._spawnWorldPos = { x: spawnWorld.x, y: spawnWorld.y ?? 0, z: spawnWorld.z };
    } else {
      this.gridPos = { x: startCell.x, y: startCell.y };
      this.surfaceId = startCell.surfaceId || 'surface_0';
      this._spawnWorldPos = null;
    }
    this.isOverwatching = false;
    this.suppressingTarget = null;
    this.cooldowns = new Map(); // skillId -> turnsRemaining
    this.remainingMoveMeters = this.getMaxMoveMeters();

    // Three.js Articulated Humanoid Rig + Faction/Arc/Collision Rings
    this.mesh = this._createCapsuleMesh(blueprint.color, blueprint.faction);
    if (this._spawnWorldPos && grid?.isNavWorld3D) {
      const samp = grid.sampleWalkableSurface(this._spawnWorldPos.x, this._spawnWorldPos.z, this._spawnWorldPos.y, 2.5);
      const wy = samp ? samp.y : (this._spawnWorldPos.y ?? 0);
      this.mesh.position.set(this._spawnWorldPos.x, wy + 0.9, this._spawnWorldPos.z);
    } else {
      this.mesh.position.copy(grid.gridToWorld(startCell.x, startCell.y, 0.9, this.surfaceId));
    }
    this.scene.add(this.mesh);
    this.grid.setOccupant(startCell.x, startCell.y, this, this.surfaceId);
    this.setFacingAngle(blueprint.faction === Faction.RADIANT ? 270 : 90, false);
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

    if (profile?.isMagicCapable !== undefined) {
      this.isMagicCapable = Boolean(profile.isMagicCapable);
    }
    const sourceBelt = Array.isArray(this.loadout?.beltSlots) && this.loadout.beltSlots.length > 0
      ? this.loadout.beltSlots
      : (this.loadout?.consumables || []);
    const cap = resolved.satchelCapacity ?? 2;
    this.satchelCharges = sourceBelt
      .slice(0, cap)
      .map((entry) => this._buildSatchelSlot(entry, 2))
      .filter(Boolean);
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
    if (!this.grid) return false;
    if (this.grid.isNavWorld3D) {
      return this.grid.getBestAdjacentCover3D(this.mesh?.position || this.gridPos) === CoverType.HALF;
    }
    if (typeof this.grid.getCell !== 'function') return false;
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

  getMaxMoveMeters(hazardZones = null) {
    if (this.hasStatus?.(StatusType.IMMOBILIZED)) return 0;
    const tileRange = this.getEffectiveMoveRange();
    let meters = Math.max(4.0, Math.min(14.0, tileRange * 2.0));
    const zones = hazardZones ?? this.grid?.combatHazardZones ?? null;
    if (Array.isArray(zones) && zones.length > 0 && this.mesh?.position) {
      const pos = this.mesh.position;
      for (const hz of zones) {
        if (!hz || !isPointInHazardZone(pos, hz)) continue;
        if (hz.element === 'MUD' || hz.element === 'ROUGH_TERRAIN') {
          meters = Math.max(2.0, meters * 0.6);
          break;
        }
        if (hz.element === 'BLACK_ICE') {
          meters = Math.max(2.5, meters * 0.75);
          break;
        }
      }
    }
    return Math.round(meters * 10) / 10;
  }

  getEffectiveArmor() {
    const bonus = this.getStatus(StatusType.IRON_ARMOR)?.magnitude ?? 0;
    const acidPenalty = this.hasStatus(StatusType.ACID_CORRODED) ? 2 : 0;
    return Math.max(0, this.armor + bonus - acidPenalty);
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
    const gained = Math.min(Math.floor(amount), Math.max(0, 5 - this.focus));
    this.focus += gained;
    return gained;
  }

  canUseDirectionalArt(tier) {
    const cost = DIRECTIONAL_ART_TIERS[tier];
    return Boolean(
      cost &&
      !this.isDead() &&
      !this.isStaggered &&
      !this.hasStatus(StatusType.STAGGERED) &&
      !this.hasStatus(StatusType.INCAPACITATED) &&
      this.ap >= cost.apCost &&
      this.focus >= cost.focusCost &&
      (this.cooldowns.get(`directional_${tier.toLowerCase()}`) ?? 0) === 0
    );
  }

  canUseUltimate(maxUses = Infinity) {
    const ultimate = CLASS_ULTIMATES[this.data.archetype];
    const focusCost = this.hasParagonUltimateCapstone() ? 0 : 2;
    return Boolean(
      ultimate &&
      !this.isDead() &&
      !this.isStaggered &&
      !this.hasStatus(StatusType.STAGGERED) &&
      !this.hasStatus(StatusType.SILENCED) &&
      !this.hasStatus(StatusType.INCAPACITATED) &&
      (this.overdriveExhaustionTurns || 0) === 0 &&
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

  _buildSatchelSlot(rawEntry, maxStack = 2) {
    const legacyMap = {
      concussion_flask: 'cryo_frost_canister',
      catalyst_vial: 'grease_oil_flask',
      field_bandage: 'coagulant_draught',
      aether_capacitor_cell: 'adrenaline_injector',
      smoke_canister: 'smoke_steam_bomb'
    };
    const rawId = typeof rawEntry === 'string' ? rawEntry : rawEntry?.id;
    const id = legacyMap[rawId] || rawId;
    if (!id) return null;
    const count = typeof rawEntry === 'string'
      ? maxStack
      : Math.max(0, Math.min(maxStack, Math.round(Number(rawEntry?.count ?? maxStack))));
    const slot = { id, count, maxStack };
    Object.defineProperty(slot, 'used', {
      enumerable: true,
      configurable: true,
      get() { return this.count <= 0; },
      set(val) {
        if (val) this.count = Math.max(0, this.count - 1);
        else if (this.count <= 0) this.count = 1;
      }
    });
    return slot;
  }

  hasConsumableCharge(consumableId) {
    return (this.satchelCharges || []).some((c) => c.id === consumableId && (c.count ?? (c.used ? 0 : 1)) > 0);
  }

  getConsumableChargeCount(consumableId) {
    return (this.satchelCharges || [])
      .filter((c) => c.id === consumableId)
      .reduce((sum, c) => sum + Math.max(0, c.count ?? (c.used ? 0 : 1)), 0);
  }

  consumeSatchelCharge(consumableId) {
    const slot = (this.satchelCharges || []).find((c) => c.id === consumableId && (c.count ?? (c.used ? 0 : 1)) > 0);
    if (!slot) return false;
    if (typeof slot.count === 'number') {
      slot.count = Math.max(0, slot.count - 1);
    } else {
      slot.used = true;
    }
    return true;
  }

  reviveInCombat(hpPct = 0.25, targetCell = null) {
    if (!this.isDead()) return false;
    if (targetCell) {
      this.gridPos = { x: targetCell.x, y: targetCell.y };
      this.surfaceId = targetCell.surfaceId || this.surfaceId;
    }
    this.hp = Math.max(1, Math.round(this.maxHp * Math.max(0.05, Math.min(1, hpPct))));
    this.poise = Math.max(1, Math.floor(this.maxPoise * 0.5));
    this.revivedWithPhoenix = true;
    this.cleanseNegativeStatuses();
    this.grid?.setOccupant?.(this.gridPos.x, this.gridPos.y, this, this.surfaceId);
    this.reviveVisuals();
    return true;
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

    if (patch.loadout && (patch.resetHp || patch.refreshSatchel)) {
      const sourceBelt = Array.isArray(this.loadout?.beltSlots) && this.loadout.beltSlots.length > 0
        ? this.loadout.beltSlots
        : (this.loadout?.consumables || []);
      const cap = resolved.satchelCapacity ?? 2;
      this.satchelCharges = sourceBelt
        .slice(0, cap)
        .map((entry) => this._buildSatchelSlot(entry, 2))
        .filter(Boolean);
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

  queueFatigueNextTurn(duration = 2) {
    this._pendingFatigueDuration = Math.max(this._pendingFatigueDuration || 0, duration);
  }

  // --- Turn Lifecycle (Trails AT-Bar) ---
  onTurnStart() {
    this.ap = 2;
    this.maxAp = 2;
    this.canMove = true;
    this.hasMovedThisTurn = false;
    this.canAct = true;
    this.turnActionDelay = 0;
    this.hasAtCritBonus = false;
    this.hasZeroApAvailable = false;
    this.isOverwatching = false;
    this.overwatchCone = null;
    this.reactionCharges = 1;
    this.quickStepUsedThisTurn = false;
    this.coatingUsedThisTurn = false;
    if (this.coverState) this.coverState.isBraced = false;
    this.remainingMoveMeters = this.getMaxMoveMeters();

    if (this.activeWeaponCoating) {
      this.activeWeaponCoating.usedThisTurn = false;
      if (this.activeWeaponCoating.remainingTurns !== undefined) {
        this.activeWeaponCoating.remainingTurns -= 1;
        if (this.activeWeaponCoating.remainingTurns <= 0) {
          this.activeWeaponCoating = null;
        }
      }
    }
    this.clearSuppressionLink();
    if (this._pendingFatigueDuration > 0) {
      this.addStatus(StatusType.FATIGUED, this._pendingFatigueDuration);
      this._pendingFatigueDuration = 0;
    }
    if (this.nextTurnApPenalty > 0) {
      this.nextTurnApPenalty -= 1;
      this.ap = Math.max(0, this.ap - 1);
      this.canAct = this.ap > 0;
    }
    const fatiguedStatus = this.getStatus(StatusType.FATIGUED);
    if (fatiguedStatus && !fatiguedStatus._turnPenaltyApplied) {
      fatiguedStatus._turnPenaltyApplied = true;
      this.ap = Math.max(0, this.ap - 1);
      this.canAct = this.ap > 0;
      this.turnActionDelay += 15;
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
    this.isStaggered = this.hasStatus(StatusType.STAGGERED);
    if (!this.isStaggered && (this.posture ?? 0) >= (this.maxPosture ?? 100)) {
      this.posture = 0;
      this.poise = this.maxPoise;
    }
    if (statusExpired) this._syncStatusRing();
    return dotDamage;
  }

  computeNextATDelay() {
    // Action-Summed Delay with minimum floor of 15
    return Math.round(Math.max(15, this.turnActionDelay) * (100 / this.spd));
  }

  spendMove(atDelay = 10, _isSprint = false) {
    // Movement in meters costs 0 AP (pure-action AP economy)
    this.hasMovedThisTurn = true;
    this.canMove = false;
    this.remainingMoveMeters = 0;
    this.turnActionDelay += atDelay;
  }

  spendAction(atDelay = 20, endsTurn = false) {
    const cost = endsTurn ? Math.max(1, this.ap) : 1;
    this.spendAp(cost, atDelay);
  }

  spendAp(cost, atDelay = 15) {
    const c = Math.max(0, Number(cost) || 0);
    this.ap = Math.max(0, this.ap - c);
    this.canAct = this.ap > 0;
    this.turnActionDelay += atDelay;
  }

  getConsumableApCost(consumableId) {
    const item = CONSUMABLES[consumableId];
    if (!item) return 1;
    if (item.isMagicRelic && !this.isMagicCapable) {
      return Math.max(2, item.apCost ?? 1);
    }
    return item.apCost ?? 1;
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
    const rawCost = (skill.isTrophy && !this.isMagicCapable) ? 2 : skill.apCost;
    const effectiveCost = this.hasZeroApAvailable ? 0 : rawCost;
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

  takePostureDamage(postureAmt) {
    if (this.isDead() || postureAmt <= 0) {
      return {
        broke: false,
        posture: this.posture ?? 0,
        maxPosture: this.maxPosture ?? 100,
        remaining: this.poise,
        maxPoise: this.maxPoise
      };
    }
    const maxP = Math.max(25, this.maxPosture || (this.maxPoise || 4) * 25);
    this.maxPosture = maxP;
    if (this.isStaggered) {
      this.posture = maxP;
      return { broke: false, posture: this.posture, maxPosture: maxP, remaining: 0, maxPoise: this.maxPoise };
    }
    this.posture = Math.min(maxP, (this.posture || 0) + postureAmt);
    this.poise = Math.max(0, Math.ceil(this.maxPoise * (1 - this.posture / maxP)));
    if (this.posture >= maxP) {
      this.poise = this.maxPoise;
      this.isStaggered = true;
      this.overwatchCone = null;
      this.isOverwatching = false;
      if (this.coverState) this.coverState.isBraced = false;
      this.removeStatus(StatusType.BRACED);
      this.addStatus(StatusType.STAGGERED, 2);
      return { broke: true, posture: this.posture, maxPosture: maxP, remaining: this.poise, maxPoise: this.maxPoise };
    }
    return { broke: false, posture: this.posture, maxPosture: maxP, remaining: this.poise, maxPoise: this.maxPoise };
  }

  takePoiseDamage(amount) {
    if (this.isDead() || amount <= 0) {
      return {
        broke: false,
        posture: this.posture ?? 0,
        maxPosture: this.maxPosture ?? 100,
        remaining: this.poise,
        maxPoise: this.maxPoise
      };
    }
    const step = (this.maxPosture || Math.max(25, (this.maxPoise || 4) * 25)) / Math.max(1, this.maxPoise || 4);
    const postureDelta = Math.ceil(amount * step - 1e-6);
    return this.takePostureDamage(postureDelta);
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
    if (type === StatusType.STAGGERED) {
      this.isStaggered = true;
      this.overwatchCone = null;
      this.isOverwatching = false;
      if (this.coverState) this.coverState.isBraced = false;
    } else if (type === StatusType.BRACED && this.coverState) {
      this.coverState.isBraced = true;
    }
    this._syncStatusRing();
    return true;
  }

  cleanseNegativeStatuses() {
    const before = this.statuses.length;
    this.statuses = this.statuses.filter((s) => !NEGATIVE_STATUSES.has(s.type));
    const removed = before - this.statuses.length;
    if (removed > 0) {
      if (!this.hasStatus(StatusType.STAGGERED) && this.isStaggered) {
        this.isStaggered = false;
        this.posture = 0;
        this.poise = this.maxPoise;
      }
      this._syncStatusRing();
    }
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
    if (this.statuses.length !== before) {
      if (type === StatusType.STAGGERED) {
        this.isStaggered = false;
        this.posture = 0;
        this.poise = this.maxPoise;
      } else if (type === StatusType.BRACED && this.coverState) {
        this.coverState.isBraced = false;
      }
      this._syncStatusRing();
    }
  }

  clearStatuses() {
    if (this.statuses.length === 0) return;
    this.statuses = [];
    this.isStaggered = false;
    this.posture = 0;
    this.poise = this.maxPoise;
    if (this.coverState) this.coverState.isBraced = false;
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
    const end = cell.worldPos && this.grid?.isNavWorld3D
      ? new THREE.Vector3(cell.worldPos.x, cell.worldPos.y + 0.9, cell.worldPos.z)
      : this.grid.gridToWorld(cell.x, cell.y, 0.9, surfId);
    if (typeof requestAnimationFrame === 'undefined') {
      this.mesh.position.copy(end);
      this._isMovingAnim = false;
      return Promise.resolve();
    }
    this._isMovingAnim = true;
    return gsapPromise(this.mesh.position, {
      x: end.x,
      y: end.y,
      z: end.z,
      ease: 'power2.inOut'
    }, durationMs).finally(() => {
      this._isMovingAnim = false;
    });
  }

  async moveAlongWorldPath(worldPoints, opts = {}) {
    const pts = (worldPoints || []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z));
    if (!pts.length || !this.mesh) return;
    const speedMps = opts.speedMps ?? 8.5;
    const last = pts[pts.length - 1];

    if (typeof requestAnimationFrame === 'undefined' || opts.instant) {
      if (pts.length >= 2) {
        const prev = pts[pts.length - 2];
        const dx = last.x - prev.x;
        const dz = last.z - prev.z;
        if (dx * dx + dz * dz > 1e-4) this.faceWorldDirection(dx, dz, false);
      }
      const samp = this.grid?.isNavWorld3D
        ? this.grid.sampleWalkableSurface(last.x, last.z, last.y ?? 0, 2.5)
        : null;
      const wy = samp ? samp.y : (last.y ?? 0);
      this.mesh.position.set(last.x, wy + 0.9, last.z);
      if (this.grid?.worldToGrid) {
        const gp = this.grid.worldToGrid(last);
        this.gridPos = { x: gp.x, y: gp.y };
      }
      this._isMovingAnim = false;
      return;
    }

    this._isMovingAnim = true;
    try {
      const startIdx = Math.hypot(pts[0].x - this.mesh.position.x, pts[0].z - this.mesh.position.z) < 0.35 ? 1 : 0;
      for (let i = startIdx; i < pts.length; i++) {
        const pt = pts[i];
        const dx = pt.x - this.mesh.position.x;
        const dz = pt.z - this.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.04) continue;
        this.faceWorldDirection(dx, dz, false);
        const samp = this.grid?.isNavWorld3D
          ? this.grid.sampleWalkableSurface(pt.x, pt.z, pt.y ?? (this.mesh.position.y - 0.9), 2.5)
          : null;
        const wy = samp ? samp.y : (pt.y ?? 0);
        const segMs = Math.max(45, Math.min(340, Math.round((dist / speedMps) * 1000)));
        await Promise.race([
          gsapPromise(this.mesh.position, {
            x: pt.x,
            y: wy + 0.9,
            z: pt.z,
            ease: 'none'
          }, segMs),
          new Promise((resolve) => setTimeout(resolve, segMs + 250))
        ]);
        this.mesh.position.set(pt.x, wy + 0.9, pt.z);
      }
    } finally {
      this._isMovingAnim = false;
      if (this.grid?.worldToGrid) {
        const gp = this.grid.worldToGrid(this.mesh.position);
        this.gridPos = { x: gp.x, y: gp.y };
      }
    }
  }

  moveToWorldPosition(worldPos, surfaceId = null, grid = this.grid) {
    if (!worldPos) return Promise.resolve();
    const targetSurface = grid?.isNavWorld3D ? 'nav3d' : (surfaceId || this.surfaceId || 'surface_0');
    const ts = grid?.tileSize || 2;
    const gp = grid?.worldToGrid
      ? grid.worldToGrid(worldPos)
      : {
          x: Math.floor((worldPos.x ?? 0) / ts),
          y: Math.floor((worldPos.z ?? 0) / ts)
        };
    const gx = gp.x;
    const gy = gp.y;

    let destY;
    if (grid?.isNavWorld3D) {
      const refY = worldPos.y ?? (this.mesh ? this.mesh.position.y - 0.9 : 0);
      const samp = grid.sampleWalkableSurface(worldPos.x, worldPos.z, refY, 2.8);
      const groundY = samp ? samp.y : refY;
      destY = groundY + 0.9;
    } else {
      const targetCell = grid?.getCell?.(gx, gy, targetSurface);
      const cellElev = targetCell ? (targetCell.elevation ?? 0) * 3.0 : (worldPos.y ?? 0);
      destY = (typeof worldPos.y === 'number' && worldPos.y > 0.5) ? worldPos.y : cellElev + 0.9;
    }

    const curPos = this.mesh?.position;
    if (curPos) {
      const dx = worldPos.x - curPos.x;
      const dz = worldPos.z - curPos.z;
      if (dx * dx + dz * dz > 1e-4) {
        this.faceWorldDirection(dx, dz, false);
      }
    }

    if (grid && this.gridPos) {
      grid.setOccupant?.(this.gridPos.x, this.gridPos.y, null, this.surfaceId);
      this.surfaceId = targetSurface;
      this.gridPos = { x: gx, y: gy };
      grid.setOccupant?.(gx, gy, this, this.surfaceId);
    } else {
      this.surfaceId = targetSurface;
      this.gridPos = { x: gx, y: gy };
    }

    if (!this.mesh) return Promise.resolve();
    if (typeof requestAnimationFrame === 'undefined') {
      this.mesh.position.set(worldPos.x, destY, worldPos.z);
      this._isMovingAnim = false;
      return Promise.resolve();
    }

    this._isMovingAnim = true;
    const dist = Math.hypot((worldPos.x ?? 0) - this.mesh.position.x, (worldPos.z ?? 0) - this.mesh.position.z);
    const dur = Math.max(120, Math.min(480, Math.round(dist * 45)));
    return gsapPromise(this.mesh.position, {
      x: worldPos.x,
      y: destY,
      z: worldPos.z,
      ease: 'power2.out'
    }, dur).finally(() => {
      this._isMovingAnim = false;
    });
  }

  setFacingAngle(angleDeg, animate = false) {
    const num = Number(angleDeg);
    if (!Number.isFinite(num)) return;
    const normalized = ((num % 360) + 360) % 360;
    this.facingAngleDeg = normalized;
    if (!this.mesh) return;
    const rad = (normalized * Math.PI) / 180;
    const targetRotY = Math.atan2(Math.cos(rad), Math.sin(rad));
    if (animate) {
      let delta = targetRotY - this.mesh.rotation.y;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      gsap.killTweensOf(this.mesh.rotation);
      gsap.to(this.mesh.rotation, {
        y: this.mesh.rotation.y + delta,
        duration: gsapDuration(140),
        ease: 'power2.out'
      });
    } else {
      this.mesh.rotation.y = targetRotY;
    }
  }

  faceWorldDirection(dx, dz, animate = false) {
    if (dx * dx + dz * dz < 1e-6) return;
    const angleDeg = ((Math.atan2(dz, dx) * 180) / Math.PI + 360) % 360;
    this.setFacingAngle(angleDeg, animate);
  }

  faceCell(cell, animate = false) {
    if (!cell || !this.gridPos) return;
    this.faceWorldDirection(cell.x - this.gridPos.x, cell.y - this.gridPos.y, animate);
  }

  faceTarget(targetOrWorldPos, animate = false) {
    if (!targetOrWorldPos) return;
    const worldPos = targetOrWorldPos?.mesh?.position || (targetOrWorldPos.z !== undefined ? targetOrWorldPos : null);
    if (worldPos && this.mesh) {
      const dx = worldPos.x - this.mesh.position.x;
      const dz = worldPos.z - this.mesh.position.z;
      if (dx * dx + dz * dz >= 1e-6) {
        this.faceWorldDirection(dx, dz, animate);
        return;
      }
    }
    const cell = targetOrWorldPos?.gridPos || targetOrWorldPos;
    if (cell && cell.x !== undefined && cell.y !== undefined) {
      this.faceCell(cell, animate);
    }
  }

  playAttackLunge(targetWorldPos) {
    if (!this.mesh || !targetWorldPos || this.isDead()) return Promise.resolve();
    const origin = this.mesh.position.clone();
    const dir = new THREE.Vector3(targetWorldPos.x - origin.x, 0, targetWorldPos.z - origin.z);
    if (dir.lengthSq() > 0.001) {
      dir.normalize();
      this.faceWorldDirection(dir.x, dir.z);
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
    if (this.mesh?.rotation) gsap.killTweensOf(this.mesh.rotation);
    if (this._statusRing) {
      gsap.killTweensOf(this._statusRing.scale);
      gsap.killTweensOf(this._statusRingMat);
    }
    this.scene.remove(this.mesh);
    if (this._bodyMat) this._bodyMat.dispose();
    if (this._silMat) this._silMat.dispose();
    if (this._statusRingMat) this._statusRingMat.dispose();
  }

  _createFaceRig(isEnemy, isArchon) {
    const faceGroup = new THREE.Group();
    faceGroup.name = 'faceGroup';
    faceGroup.position.set(0, isArchon ? 0.56 : 0.42, 0);
    const arch = this.data.archetype;

    if (this.isDummy) {
      const mask = new THREE.Mesh(SHARED_GEOS.dummyMaskPlate, SHARED_MATS.dummyMaskWood);
      mask.name = 'dummyMaskPlate';
      faceGroup.add(mask);

      const target = new THREE.Mesh(SHARED_GEOS.dummyTargetRing, SHARED_MATS.dummyTargetRed);
      target.position.set(0, 0.01, 0.468);
      faceGroup.add(target);

      const barH = new THREE.Mesh(SHARED_GEOS.dummyCrossBar, SHARED_MATS.dummyTargetRed);
      barH.position.set(0, 0.01, 0.468);
      const barV = new THREE.Mesh(SHARED_GEOS.dummyCrossBar, SHARED_MATS.dummyTargetRed);
      barV.rotation.z = Math.PI / 2;
      barV.position.set(0, 0.01, 0.468);
      faceGroup.add(barH, barV);
      return faceGroup;
    }

    if (isEnemy) {
      if (isArchon) {
        const visor = new THREE.Mesh(SHARED_GEOS.visorPlateArchon, SHARED_MATS.visorDarkSteel);
        faceGroup.add(visor);
        const brow = new THREE.Mesh(SHARED_GEOS.visorBrowCrest, SHARED_MATS.visorCrestGold);
        brow.position.set(0, 0.14, 0.49);
        brow.scale.set(1.2, 1.0, 1.1);
        faceGroup.add(brow);
        const eyeC = new THREE.Mesh(SHARED_GEOS.eyeOrbStandard, SHARED_MATS.eyeArchonGold);
        eyeC.position.set(0, 0.03, 0.535);
        const eyeL = new THREE.Mesh(SHARED_GEOS.eyeSlitEnemy, SHARED_MATS.eyeEnemyMagenta);
        eyeL.position.set(-0.17, -0.02, 0.505);
        eyeL.rotation.y = -0.3;
        const eyeR = new THREE.Mesh(SHARED_GEOS.eyeSlitEnemy, SHARED_MATS.eyeEnemyMagenta);
        eyeR.position.set(0.17, -0.02, 0.505);
        eyeR.rotation.y = 0.3;
        faceGroup.add(eyeC, eyeL, eyeR);
      } else if (arch === 'aether_fusilier') {
        const visor = new THREE.Mesh(SHARED_GEOS.visorPlateStandard, SHARED_MATS.visorDarkSteel);
        faceGroup.add(visor);
        const mono = new THREE.Mesh(SHARED_GEOS.eyeMonoLens, SHARED_MATS.visorGoggleFrame);
        mono.position.set(0.14, 0.02, 0.44);
        mono.rotation.y = 0.28;
        const glowLens = new THREE.Mesh(SHARED_GEOS.eyeOrbStandard, SHARED_MATS.eyeEnemyMagenta);
        glowLens.position.set(0.14, 0.02, 0.455);
        glowLens.scale.setScalar(1.08);
        const slitL = new THREE.Mesh(SHARED_GEOS.eyeSlitEnemy, SHARED_MATS.eyeEnemyMagenta);
        slitL.position.set(-0.14, 0.02, 0.435);
        slitL.rotation.y = -0.28;
        faceGroup.add(mono, glowLens, slitL);
      } else {
        // Striker-Shell & other Magitech troopers
        const visor = new THREE.Mesh(SHARED_GEOS.visorPlateStandard, SHARED_MATS.visorDarkSteel);
        faceGroup.add(visor);
        const slitL = new THREE.Mesh(SHARED_GEOS.eyeSlitEnemy, SHARED_MATS.eyeEnemyRed);
        slitL.position.set(-0.13, 0.03, 0.435);
        slitL.rotation.set(0, -0.26, -0.22);
        const slitR = new THREE.Mesh(SHARED_GEOS.eyeSlitEnemy, SHARED_MATS.eyeEnemyRed);
        slitR.position.set(0.13, 0.03, 0.435);
        slitR.rotation.set(0, 0.26, 0.22);
        const jaw = new THREE.Mesh(SHARED_GEOS.jawGuard, SHARED_MATS.visorGoggleFrame);
        jaw.position.set(0, -0.14, 0.40);
        faceGroup.add(slitL, slitR, jaw);
      }
      return faceGroup;
    }

    // Radiant Operatives
    const visor = new THREE.Mesh(SHARED_GEOS.visorPlateStandard, SHARED_MATS.visorDarkSteel);
    faceGroup.add(visor);

    const eyeMat =
      arch === 'knight' ? SHARED_MATS.eyeRadiantGold
      : arch === 'pyromancer' || arch === 'lithomancer' ? SHARED_MATS.eyeRadiantAmber
      : arch === 'illusionist' ? SHARED_MATS.eyeRadiantViolet
      : arch === 'ranger' ? SHARED_MATS.eyeRadiantEmerald
      : SHARED_MATS.eyeRadiantCyan;

    if (arch === 'ranger') {
      const gogL = new THREE.Mesh(SHARED_GEOS.eyeMonoLens, SHARED_MATS.visorGoggleFrame);
      gogL.position.set(-0.13, 0.02, 0.435);
      gogL.rotation.y = -0.25;
      const gogR = new THREE.Mesh(SHARED_GEOS.eyeMonoLens, SHARED_MATS.visorGoggleFrame);
      gogR.position.set(0.13, 0.02, 0.435);
      gogR.rotation.y = 0.25;
      faceGroup.add(gogL, gogR);
    }

    const eyeL = new THREE.Mesh(SHARED_GEOS.eyeOrbStandard, eyeMat);
    eyeL.position.set(-0.13, 0.02, 0.445);
    const eyeR = new THREE.Mesh(SHARED_GEOS.eyeOrbStandard, eyeMat);
    eyeR.position.set(0.13, 0.02, 0.445);
    faceGroup.add(eyeL, eyeR);

    if (arch === 'knight') {
      const brow = new THREE.Mesh(SHARED_GEOS.visorBrowCrest, SHARED_MATS.visorCrestGold);
      brow.position.set(0, 0.13, 0.42);
      const tBridge = new THREE.Mesh(SHARED_GEOS.visorVerticalT, SHARED_MATS.visorCrestGold);
      tBridge.position.set(0, -0.01, 0.45);
      faceGroup.add(brow, tBridge);
    } else if (arch === 'pyromancer') {
      const brow = new THREE.Mesh(SHARED_GEOS.visorBrowCrest, SHARED_MATS.eyeRadiantAmber);
      brow.position.set(0, 0.13, 0.42);
      faceGroup.add(brow);
    } else if (arch === 'stormcaller') {
      const finL = new THREE.Mesh(SHARED_GEOS.browFin, SHARED_MATS.eyeRadiantCyan);
      finL.position.set(-0.24, 0.14, 0.36);
      finL.rotation.set(0.25, 0, 0.32);
      const finR = new THREE.Mesh(SHARED_GEOS.browFin, SHARED_MATS.eyeRadiantCyan);
      finR.position.set(0.24, 0.14, 0.36);
      finR.rotation.set(0.25, 0, -0.32);
      faceGroup.add(finL, finR);
    } else if (arch === 'lithomancer') {
      const jaw = new THREE.Mesh(SHARED_GEOS.jawGuard, SHARED_MATS.visorGoggleFrame);
      jaw.position.set(0, -0.14, 0.40);
      faceGroup.add(jaw);
    } else if (arch === 'illusionist') {
      const brow = new THREE.Mesh(SHARED_GEOS.visorBrowCrest, SHARED_MATS.eyeRadiantViolet);
      brow.position.set(0, 0.12, 0.42);
      brow.scale.set(0.85, 0.7, 0.9);
      faceGroup.add(brow);
    }

    return faceGroup;
  }

  _createCapsuleMesh(colorHex, faction) {
    const group = new THREE.Group();
    const isEnemy = faction === Faction.MAGITECH_AI;
    const isArchon = this.data.archetype === 'archon_vessel';
    const arch = this.data.archetype;
    const scaleMult = isArchon ? 1.18 : 1.0;

    let stripeTex = null;
    if (isEnemy) {
      if (arch === 'aether_fusilier') {
        stripeTex = SHARED_TEXTURES.enemyStripeHorizontal;
      } else if (isArchon) {
        stripeTex = SHARED_TEXTURES.enemyStripeChevron;
      } else {
        stripeTex = SHARED_TEXTURES.enemyStripeDiagonal;
      }
    }

    this._baseEmissiveIntensity = isEnemy ? 0.24 : 0.06;
    const primaryMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      map: stripeTex,
      emissive: isEnemy ? colorHex : 0x000000,
      emissiveMap: stripeTex,
      emissiveIntensity: this._baseEmissiveIntensity,
      roughness: isEnemy ? 0.36 : 0.42,
      metalness: isEnemy ? 0.48 : 0.25
    });
    this._bodyMat = primaryMat;

    const armorMat = new THREE.MeshStandardMaterial({
      color: isEnemy ? 0x1e293b : 0x334155,
      roughness: 0.48,
      metalness: 0.45
    });
    const limbMat = new THREE.MeshStandardMaterial({
      color: isEnemy ? 0x263142 : 0x1e293b,
      roughness: 0.56,
      metalness: 0.28
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: isEnemy ? 0x94a3b8 : 0xe2e8f0,
      roughness: 0.28,
      metalness: 0.82
    });
    const accentColor =
      isArchon ? 0xfacc15
      : arch === 'knight' ? 0xf5c976
      : arch === 'pyromancer' ? 0xf97316
      : arch === 'lithomancer' ? 0xf59e0b
      : arch === 'illusionist' ? 0xc084fc
      : arch === 'ranger' ? 0x34d399
      : arch === 'stormcaller' ? 0x38bdf8
      : 0xef4444;
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.55,
      roughness: 0.3,
      metalness: 0.4
    });

    if (this.isDummy) {
      // Wooden & padded iron training post (flush with y=-0.88 ground)
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.38, 10), armorMat);
      post.position.y = -0.18;
      post.castShadow = true;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.72, 12), primaryMat);
      body.position.y = 0.06;
      body.castShadow = true;
      body.userData.unitId = this.id;
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.14), armorMat);
      cross.position.y = 0.25;
      const headCore = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), primaryMat);
      headCore.position.y = 0.54;
      group.add(post, body, cross, headCore);

      const faceGroup = this._createFaceRig(isEnemy, isArchon);
      faceGroup.scale.setScalar(0.68);
      faceGroup.position.set(0, 0.54, 0.02);
      this._faceGroup = faceGroup;
      group.add(faceGroup);
    } else {
      // Articulated Humanoid Rig (pelvis sits near y=-0.12, feet at y=-0.86)
      const rigRoot = new THREE.Group();
      rigRoot.scale.setScalar(scaleMult);
      this._rigRoot = rigRoot;
      group.add(rigRoot);

      const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.24), armorMat);
      pelvis.position.set(0, -0.14, 0);
      pelvis.castShadow = true;
      rigRoot.add(pelvis);

      const makeLeg = (side) => {
        const hipPivot = new THREE.Group();
        hipPivot.position.set(side * 0.12, -0.16, 0);
        const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.34, 8), limbMat);
        thigh.position.y = -0.17;
        thigh.castShadow = true;
        const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.34, 8), armorMat);
        shin.position.y = -0.49;
        shin.castShadow = true;
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.2), armorMat);
        boot.position.set(0, -0.66, 0.03);
        boot.castShadow = true;
        hipPivot.add(thigh, shin, boot);
        return hipPivot;
      };
      this._leftLeg = makeLeg(-1);
      this._rightLeg = makeLeg(1);
      rigRoot.add(this._leftLeg, this._rightLeg);

      const torsoPivot = new THREE.Group();
      torsoPivot.position.set(0, -0.06, 0);
      this._torso = torsoPivot;
      rigRoot.add(torsoPivot);

      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.48, 10), primaryMat);
      chest.position.y = 0.24;
      chest.castShadow = true;
      chest.receiveShadow = true;
      chest.userData.unitId = this.id;
      torsoPivot.add(chest);

      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.08, 10), accentMat);
      belt.position.y = 0.04;
      torsoPivot.add(belt);

      // Shoulders / Pauldrons
      for (const side of [-1, 1]) {
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), isEnemy ? armorMat : primaryMat);
        pauldron.scale.set(1.1, 0.85, 1.0);
        pauldron.position.set(side * 0.27, 0.42, 0);
        pauldron.castShadow = true;
        torsoPivot.add(pauldron);
      }

      // Sculpted Head + Neck
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.1, 8), limbMat);
      neck.position.y = 0.51;
      torsoPivot.add(neck);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), armorMat);
      head.position.set(0, 0.66, 0);
      head.castShadow = true;
      this._head = head;
      torsoPivot.add(head);

      // Attach preserved _faceGroup directly on group so children lookup & traverse both succeed cleanly
      const faceGroup = this._createFaceRig(isEnemy, isArchon);
      faceGroup.scale.setScalar(0.56 * scaleMult);
      const faceY = (-0.06 + 0.66) * scaleMult;
      faceGroup.position.set(0, faceY, 0.02 * scaleMult);
      this._faceBaseY = faceY;
      this._faceGroup = faceGroup;
      group.add(faceGroup);

      // Articulated Arms + Class Weapons & Energy Shield
      const makeArm = (side) => {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.28, 0.41, 0);
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.056, 0.26, 8), limbMat);
        upper.position.y = -0.13;
        upper.castShadow = true;
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.24, 8), armorMat);
        forearm.position.set(0, -0.34, 0.04);
        forearm.rotation.x = -0.3;
        forearm.castShadow = true;
        shoulder.add(upper, forearm);
        return shoulder;
      };
      this._leftArm = makeArm(-1);
      this._rightArm = makeArm(1);
      torsoPivot.add(this._leftArm, this._rightArm);

      // Class-specific Right-Hand Weapon & Left-Hand Focus/Shield
      if (arch === 'knight') {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 0.12), metalMat);
        blade.position.set(0, -0.35, 0.35);
        blade.rotation.x = Math.PI / 2 - 0.35;
        const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.06), accentMat);
        hilt.position.set(0, -0.38, 0.06);
        this._rightArm.add(blade, hilt);

        const shieldMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.72,
          roughness: 0.2,
          metalness: 0.5
        });
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.05, 6), shieldMat);
        shield.rotation.x = Math.PI / 2;
        shield.position.set(-0.08, -0.28, 0.22);
        this._shieldMesh = shield;
        this._leftArm.add(shield);
      } else if (arch === 'pyromancer' || arch === 'stormcaller') {
        const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.35, 8), armorMat);
        staff.position.set(0, -0.15, 0.18);
        staff.rotation.x = 0.2;
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), accentMat);
        orb.position.set(0, 0.56, 0.04);
        this._rightArm.add(staff, orb);
      } else if (arch === 'lithomancer') {
        const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 8), limbMat);
        haft.position.set(0, -0.25, 0.25);
        haft.rotation.x = Math.PI / 2 - 0.5;
        const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.22), accentMat);
        hammerHead.position.set(0, -0.02, 0.52);
        this._rightArm.add(haft, hammerHead);
      } else if (arch === 'ranger') {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 6, 16, Math.PI * 1.1), metalMat);
        bow.rotation.z = -Math.PI * 0.55;
        bow.position.set(0.05, -0.32, 0.22);
        this._leftArm.add(bow);
      } else if (arch === 'illusionist') {
        const focusOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), accentMat);
        focusOrb.position.set(0, -0.34, 0.22);
        const dagger = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.42, 6), metalMat);
        dagger.rotation.x = Math.PI / 2;
        dagger.position.set(0, -0.36, 0.26);
        this._leftArm.add(focusOrb);
        this._rightArm.add(dagger);
      } else {
        // Enemy Magitech Carbine / Halberd
        const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.72), metalMat);
        rifle.position.set(0, -0.34, 0.28);
        const barrelGlow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.24), accentMat);
        barrelGlow.position.set(0, -0.32, 0.56);
        this._rightArm.add(rifle, barrelGlow);
      }

      // Floating Archon halo
      if (isArchon) {
        const crown = new THREE.Mesh(SHARED_GEOS.archonCrownRing, SHARED_MATS.archonCrown);
        crown.rotation.x = Math.PI / 2;
        crown.position.y = 1.05;
        rigRoot.add(crown);
      }

      // Subtle X-ray torso silhouette so units remain legible behind tall buildings
      const silMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.16,
        depthTest: false,
        depthWrite: false
      });
      const sil = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.9, 10), silMat);
      sil.position.y = 0.04;
      sil.renderOrder = 2;
      this._silMat = silMat;
      rigRoot.add(sil);
    }

    // Faction base ring & directional chevron
    const ringGeo = isEnemy ? SHARED_GEOS.enemyBaseRing : SHARED_GEOS.unitBaseRing;
    const ringMat = isEnemy ? SHARED_MATS.enemyRing : SHARED_MATS.radiantRing;
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.84;
    group.add(ring);

    const chevron = new THREE.Mesh(
      SHARED_GEOS.facingChevron,
      isEnemy ? SHARED_MATS.enemyChevron : SHARED_MATS.radiantChevron
    );
    chevron.position.set(0, -0.825, 0.72);
    chevron.name = 'facingChevron';
    this._facingChevron = chevron;
    group.add(chevron);

    // Solid collision bodyRadius debug ring (r = this.bodyRadius)
    const bodyRingMat = new THREE.MeshBasicMaterial({
      color: isEnemy ? 0xf87171 : 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const bodyRing = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.1, this.bodyRadius - 0.04), this.bodyRadius, 28),
      bodyRingMat
    );
    bodyRing.rotation.x = -Math.PI / 2;
    bodyRing.position.y = -0.835;
    bodyRing.visible = false;
    this._bodyRadiusRing = bodyRing;
    group.add(bodyRing);

    // Enemy 3-Zone Block Arc Indicator (Front <=60 deg Green, Flank 60-135 Amber, Rear >135 Red)
    if (isEnemy && !this.isDummy) {
      const arcGroup = new THREE.Group();
      arcGroup.position.y = -0.838;
      // Note: rotation.x = -PI/2 maps theta = -PI/2 to local +Z (unit forward)
      const degToRad = (d) => (d * Math.PI) / 180;
      const forwardTheta = -Math.PI / 2;
      const makeArcSector = (startDegOffset, lengthDeg, hex, opacity = 0.34) => {
        const seg = new THREE.Mesh(
          new THREE.RingGeometry(0.56, 0.86, 20, 1, forwardTheta + degToRad(startDegOffset), degToRad(lengthDeg)),
          new THREE.MeshBasicMaterial({
            color: hex,
            transparent: true,
            opacity,
            side: THREE.DoubleSide,
            depthWrite: false
          })
        );
        seg.rotation.x = -Math.PI / 2;
        return seg;
      };
      arcGroup.add(
        makeArcSector(-60, 120, 0x22c55e, 0.36),  // Front <= 60°
        makeArcSector(60, 75, 0xf59e0b, 0.3),    // Flank +60°..+135°
        makeArcSector(-135, 75, 0xf59e0b, 0.3),  // Flank -135°..-60°
        makeArcSector(135, 90, 0xef4444, 0.34)   // Rear > 135°
      );
      arcGroup.visible = false;
      this._blockArcRing = arcGroup;
      group.add(arcGroup);
    }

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

  setBlockArcVisible(visible) {
    if (this._blockArcRing) this._blockArcRing.visible = Boolean(visible);
  }

  setDebugRingsVisible(visible) {
    if (this._bodyRadiusRing) this._bodyRadiusRing.visible = Boolean(visible);
    if (this._blockArcRing) this._blockArcRing.visible = Boolean(visible);
  }

  updateRigAnimation(dt = 0.016, nowSec = 0) {
    if (!this._rigRoot || this.isDead()) return;
    const t = (nowSec || 0) + (this._animPhase || 0);
    const braced = Boolean(this.coverState?.isBraced || this.hasStatus?.(StatusType.BRACED));
    const staggered = Boolean(this.isStaggered || this.hasStatus?.(StatusType.STAGGERED));
    const crouched = Boolean(this.hasStatus?.(StatusType.CROUCH) || this.roamStance === 'CROUCH');

    if (this._isMovingAnim) {
      const stride = Math.sin(t * 11) * 0.65;
      if (this._leftLeg) this._leftLeg.rotation.x = stride;
      if (this._rightLeg) this._rightLeg.rotation.x = -stride;
      if (this._leftArm) this._leftArm.rotation.x = -stride * 0.6;
      if (this._rightArm) this._rightArm.rotation.x = stride * 0.6;
      if (this._torso) this._torso.position.y = -0.06 + Math.abs(Math.cos(t * 11)) * 0.04;
    } else if (staggered) {
      if (this._torso) {
        this._torso.rotation.x = 0.34;
        this._torso.rotation.z = Math.sin(t * 4.5) * 0.09;
      }
      if (this._leftArm) this._leftArm.rotation.x = 0.35;
      if (this._rightArm) this._rightArm.rotation.x = 0.25;
      if (this._leftLeg) this._leftLeg.rotation.x = 0;
      if (this._rightLeg) this._rightLeg.rotation.x = 0;
    } else {
      const breathe = Math.sin(t * 2.4) * 0.025;
      if (this._torso) {
        this._torso.rotation.x = crouched ? 0.2 : 0;
        this._torso.rotation.z = 0;
        this._torso.position.y = (crouched ? -0.14 : -0.06) + breathe;
      }
      if (this._leftLeg) this._leftLeg.rotation.x = crouched ? -0.25 : 0;
      if (this._rightLeg) this._rightLeg.rotation.x = crouched ? 0.25 : 0;
      if (this._leftArm) {
        this._leftArm.rotation.x = braced ? -0.85 : breathe * 1.4;
        this._leftArm.rotation.z = braced ? 0.25 : 0;
      }
      if (this._rightArm) this._rightArm.rotation.x = -breathe * 1.4;
      if (this._shieldMesh) {
        this._shieldMesh.scale.setScalar(braced ? 1.18 : 1.0);
      }
    }

    if (this._faceGroup && this._faceBaseY !== undefined && this._torso) {
      this._faceGroup.position.y = this._faceBaseY + (this._torso.position.y + 0.06) * 0.75;
    }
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
