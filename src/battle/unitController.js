import * as THREE from 'three';
import { StatusEffect, StatusType, NEGATIVE_STATUSES } from '../data/statuses.js';
import { SKILLS } from '../data/skills.js';
import { Faction } from '../data/units.js';
import { resolveUnitStats, scaleHazardDamage } from './statResolver.js';
import gsap from 'gsap';
import { gsapDuration, gsapPromise } from '../utils/gsapAnimation.js';
import { SHARED_GEOS, SHARED_MATS, SHARED_TEXTURES } from '../scene/assetCache.js';

export class UnitController {
  constructor(id, blueprint, startCell, grid, scene) {
    this.id = id;
    this.data = blueprint;
    this.grid = grid;
    this.scene = scene;

    // Mutable Dynamic Attributes & Overrides
    this.attributes = {
      str: 0,
      dex: 0,
      int: 0,
      fai: 0,
      ...(blueprint.attributes || {})
    };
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
    this.spd = blueprint.spd;
    this.ap = 2;
    this.canMove = true;
    this.canAct = true;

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

  isDead() {
    return this.hp <= 0;
  }

  setVisibleInFoW(visible) {
    if (this.mesh) this.mesh.visible = visible;
  }

  getEffectiveMoveRange() {
    const resolved = this.getResolvedStats();
    const pinnedPenalty = this.hasStatus(StatusType.PINNED) ? 2 : 0;
    const chilledPenalty = this.hasStatus(StatusType.CHILLED) ? 2 : 0;
    const hastedBonus = this.hasStatus(StatusType.HASTED) ? 1 : 0;
    return Math.max(1, resolved.moveRange - pinnedPenalty - chilledPenalty + hastedBonus);
  }

  getEffectiveArmor() {
    const bonus = this.getStatus(StatusType.IRON_ARMOR)?.magnitude ?? 0;
    return Math.max(0, this.armor + bonus);
  }

  getEffectiveAim() {
    let aim = this.getResolvedStats().baseAim;
    if (this.hasStatus(StatusType.FOCUSED)) aim += 15;
    if (this.hasStatus(StatusType.POISONED)) aim -= 15;
    if (this.hasStatus(StatusType.SHOCKED)) aim -= 20;
    if (this.hasStatus(StatusType.SUPPRESSED)) aim -= 25;
    return Math.max(5, aim);
  }

  getEffectiveEvasion() {
    return this.getResolvedStats().evasion;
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

    if (patch.resetHp) {
      this.hp = this.maxHp;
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
    this.clearSuppressionLink();

    // Tick cooldowns
    for (const [skillId, cd] of this.cooldowns.entries()) {
      if (cd <= 1) this.cooldowns.delete(skillId);
      else this.cooldowns.set(skillId, cd - 1);
    }

    // Tick statuses (Bleeding & Burning deal damage at start of turn)
    let dotDamage = 0;
    for (let i = this.statuses.length - 1; i >= 0; i--) {
      const st = this.statuses[i];
      if (st.type === StatusType.BLEEDING) {
        dotDamage += this.takeDamage(st.magnitude || 1, true);
      } else if (st.type === StatusType.BURNING) {
        dotDamage += this.takeDamage(st.magnitude || 2, true, true);
      }
      if (st.tick()) {
        this.statuses.splice(i, 1);
      }
    }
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
    if (!this.canAct && !this.hasZeroApAvailable) return false;
    const effectiveCost = this.hasZeroApAvailable ? 0 : skill.apCost;
    if (this.ap < effectiveCost) return false;
    if ((this.cooldowns.get(skillId) ?? 0) > 0) return false;
    return true;
  }

  triggerCooldown(skillId) {
    const skill = SKILLS[skillId];
    if (skill && skill.cooldown > 0) {
      this.cooldowns.set(skillId, skill.cooldown);
    }
  }

  // --- Damage, Healing, Shield & Statuses ---
  takeDamage(rawAmount, ignoreArmor = false, isElementalHazard = false) {
    if (this.isDead()) return 0;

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
    this._flashDamage();

    if (this.isDead()) {
      this.grid.setOccupant(this.gridPos.x, this.gridPos.y, null);
      this._playDeathAnimation();
    }
    return totalApplied;
  }

  applyResolvedDamage(shieldDamage, hpDamage) {
    if (this.isDead()) return 0;
    this.clearSuppressionLink();
    this.shield = Math.max(0, this.shield - shieldDamage);
    this.hp = Math.max(0, this.hp - hpDamage);
    this._flashDamage();

    if (this.isDead()) {
      this.grid.setOccupant(this.gridPos.x, this.gridPos.y, null);
      this._playDeathAnimation();
    }
    return shieldDamage + hpDamage;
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
    this.removeStatus(type);
    this.statuses.push(new StatusEffect(type, duration, magnitude, sourceUnit));
    return true;
  }

  cleanseNegativeStatuses() {
    const before = this.statuses.length;
    this.statuses = this.statuses.filter((s) => !NEGATIVE_STATUSES.has(s.type));
    return before - this.statuses.length;
  }

  hasStatus(type) {
    return this.statuses.some((s) => s.type === type);
  }

  getStatus(type) {
    return this.statuses.find((s) => s.type === type) ?? null;
  }

  removeStatus(type) {
    this.statuses = this.statuses.filter((s) => s.type !== type);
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
    this.scene.remove(this.mesh);
    if (this._bodyMat) this._bodyMat.dispose();
    if (this._silMat) this._silMat.dispose();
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
