import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { Faction, RADIANT_CLASS_KEYS, UNIT_BLUEPRINTS } from '../src/data/units.js';
import { BASIC_ATTACKS } from '../src/data/basicAttacks.js';
import { SKILLS, EffectType } from '../src/data/skills.js';
import { StatusType } from '../src/data/statuses.js';
import {
  WEAPON_TIERS,
  CATALYSTS,
  OFF_HANDS,
  ARMOR_RIGS,
  TROPHY_TOMES,
  CONSUMABLES,
  WEAPON_THEMES,
  getThemesForClass,
  getWeaponTheme
} from '../src/data/equipment.js';
import {
  ATTRIBUTE_BREAKPOINTS,
  getActiveBreakpoints,
  evaluateSoftStatFloor,
  getBeltSatchelCapacity,
  getUnlockedSkillCount,
  getRankMasteryBonuses,
  canEquipOffHand
} from '../src/data/breakpoints.js';
import {
  GUILD_RANKS,
  CLASS_RECOMMENDED_BUILDS,
  RESPEC_COST,
  CampaignProgression
} from '../src/data/progression.js';
import { GridManager, CoverType } from '../src/battle/gridManager.js';
import { UnitController } from '../src/battle/unitController.js';
import { resolveUnitStats } from '../src/battle/statResolver.js';
import { calculateAttackPreview } from '../src/battle/damageCalculator.js';
import { CombatManager } from '../src/battle/combatManager.js';
import { EnemyAI } from '../src/battle/enemyAI.js';

function createMockStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    }
  };
}

function makeBattleHarness(rng = () => 0.1) {
  const scene = new THREE.Scene();
  const grid = new GridManager(scene, 2);
  grid.initialize(12, 12);
  const cm = new CombatManager(grid, new EnemyAI(), scene, () => {}, null, null, { rng });
  cm.fowDisabled = true;
  return { scene, grid, cm };
}

function spawnUnit(scene, grid, id, key, pos, attrs = null) {
  const bp = UNIT_BLUEPRINTS[key];
  const u = new UnitController(id, bp, pos, grid, scene);
  if (attrs) {
    u.applyStatUpdate({ attributes: attrs, resetHp: true });
  }
  return u;
}

describe('Weapons, Gear, Breakpoints & 7-Rank Progression', () => {
  it('validates all 6 classes × 3 Weapon Themes (18 kits) and 4 Boss Trophy Tomes', () => {
    assert.deepEqual([...RADIANT_CLASS_KEYS], [
      'knight',
      'pyromancer',
      'stormcaller',
      'lithomancer',
      'illusionist',
      'ranger'
    ]);
    assert.equal(Object.keys(WEAPON_THEMES).length, 18);

    for (const classKey of RADIANT_CLASS_KEYS) {
      assert.ok(UNIT_BLUEPRINTS[classKey], `Blueprint exists for ${classKey}`);
      const themes = getThemesForClass(classKey);
      assert.equal(themes.length, 3, `${classKey} must have 3 weapon kits`);
      for (const theme of themes) {
        assert.ok(BASIC_ATTACKS[theme.basicProjectile], `${theme.id} projectile ${theme.basicProjectile} exists`);
        assert.ok(BASIC_ATTACKS[theme.basicMelee], `${theme.id} melee ${theme.basicMelee} exists`);
        assert.equal(theme.skills.length, 4, `${theme.id} defines 4 skills`);
        for (const sid of theme.skills) {
          assert.ok(SKILLS[sid], `${theme.id} skill ${sid} exists in SKILLS`);
        }
        assert.ok(
          theme.skills.includes(theme.signatureSkillId),
          `${theme.id} signature ${theme.signatureSkillId} is part of its skills`
        );
      }
    }

    const tomes = Object.values(TROPHY_TOMES);
    assert.equal(tomes.length, 4);
    for (const tome of tomes) {
      const sk = SKILLS[tome.skillId];
      assert.ok(sk, `Trophy skill ${tome.skillId} exists`);
      assert.equal(sk.isTrophy, true);
      assert.equal(sk.cooldown, 3, `Trophy skill ${tome.skillId} has 3T cooldown`);
    }
  });

  it('enforces Weapon Tiers I-V scaling, Catalyst socket T3+ gating, 2H Off-Hand STR 7 rule, and Armor Rigs', async () => {
    const { scene, grid, cm } = makeBattleHarness(() => 0.01); // 0.01 triggers CRIT when crit > 1%
    const knight = spawnUnit(scene, grid, 'p_k', 'knight', { x: 2, y: 2 }, { str: 8, dex: 4, int: 4, fai: 4 });
    const target = spawnUnit(scene, grid, 'e_s', 'striker_shell', { x: 5, y: 2 });
    target.armor = 0;
    target.maxHp = 80;
    target.hp = 80;
    target.shield = 0;
    cm.units.push(knight, target);

    const expectedMults = [1.0, 1.15, 1.3, 1.5, 1.65];
    const dmgSeries = [];
    for (let tier = 1; tier <= 5; tier++) {
      knight.applyOperativeProfile(
        {
          rank: 5,
          attributes: { str: 8, dex: 4, int: 4, fai: 4 },
          loadout: {
            themeId: 'paladin_warhammer',
            tier,
            catalystId: 'conductive',
            offHandId: 'focus_lens',
            armorId: 'medium_carapace'
          }
        },
        { enableMastery: true }
      );
      const st = knight.getResolvedStats();
      assert.equal(st.weaponDmgMult, expectedMults[tier - 1]);
      assert.equal(st.gearPoiseBonus, tier >= 2 ? 1 : 0);
      assert.equal(st.catalyst?.id || null, tier >= 3 ? 'conductive' : null, `Catalyst T${tier} gating`);
      assert.equal(st.gearRangeBonus, (tier >= 4 ? 1 : 0) + 1); // tier IV+ + focus_lens (+1)
      assert.equal(st.gearAoeBonus, tier >= 4 ? 1 : 0);
      assert.equal(st.critElemPulse, tier === 5);

      const preview = calculateAttackPreview(knight, target, BASIC_ATTACKS.radiant_halberd, {
        cover: CoverType.NONE,
        isFlanked: true,
        isMelee: true,
        distance: 1
      });
      assert.equal(preview.formulaBreakdown.tierMult, expectedMults[tier - 1]);
      dmgSeries.push(preview.minDamage);
    }
    for (let i = 1; i < dmgSeries.length; i++) {
      assert.ok(dmgSeries[i] > dmgSeries[i - 1], `Tier ${i + 1} damage (${dmgSeries[i]}) > Tier ${i} (${dmgSeries[i - 1]})`);
    }

    // Tier V Crit triggers 3x3 Elemental Rupture Burst on adjacent enemies
    target.shield = 10;
    const bystander = spawnUnit(scene, grid, 'e_b', 'aether_fusilier', { x: 6, y: 2 });
    const byHpBefore = bystander.hp;
    cm.units.push(bystander);
    await cm._resolveAttack(knight, target, {
      ...BASIC_ATTACKS.aether_javelin,
      isProjectile: true
    });
    assert.ok(bystander.hp < byHpBefore, 'Tier V Crit triggers 3x3 elemental pulse on bystander');

    // 2H vs 1H Off-Hand gating (STR 6 blocked vs STR 7 allowed)
    const gs = WEAPON_THEMES.paladin_greatsword;
    assert.equal(canEquipOffHand(gs, { str: 6 }), false);
    assert.equal(canEquipOffHand(gs, { str: 7 }), true);

    const lowStrResolved = resolveUnitStats(UNIT_BLUEPRINTS.knight, {
      attributes: { str: 6, dex: 2, int: 1, fai: 1 },
      loadout: { themeId: 'paladin_greatsword', tier: 1, offHandId: 'tower_shield', armorId: 'juggernaut_bulwark' }
    });
    assert.equal(lowStrResolved.offHand.id, 'none', '2H + Off-Hand stripped below STR 7');
    assert.equal(lowStrResolved.gearArmor, 3, 'Juggernaut Bulwark grants 3 armor');
    assert.equal(lowStrResolved.hazardFlatResist, 2, 'Juggernaut Bulwark grants +2 hazard flat resist');
    assert.equal(lowStrResolved.moveRange, 5 + ARMOR_RIGS.juggernaut_bulwark.moveDelta);

    const highStrResolved = resolveUnitStats(UNIT_BLUEPRINTS.knight, {
      attributes: { str: 7, dex: 2, int: 1, fai: 1 },
      loadout: { themeId: 'paladin_greatsword', tier: 1, offHandId: 'tower_shield', armorId: 'light_weave' }
    });
    assert.equal(highStrResolved.offHand.id, 'tower_shield', 'Titan Frame allows 2H + Tower Shield at STR 7');
    assert.equal(highStrResolved.gearArmor, 1, 'light_weave (0) + tower_shield (1) = 1');
    assert.equal(highStrResolved.gearStartingShield, 5, 'light_weave (3) + tower_shield (2) = 5');
  });

  it('applies Soft Stat Floor friction without hard-blocking gear across STR, DEX, INT, and FAI', async () => {
    const { scene, grid, cm } = makeBattleHarness(() => 0.5);

    // 1. Under-STR (Tier IV requires floor 4; STR 1 gives -1 Move & forfeits Tier +1 Poise)
    const underStrFloor = evaluateSoftStatFloor({ str: 1 }, WEAPON_THEMES.paladin_greatsword, 4);
    assert.equal(underStrFloor.underStr, true);
    assert.equal(underStrFloor.warnings.length, 1);
    const underStrStats = resolveUnitStats(UNIT_BLUEPRINTS.knight, {
      attributes: { str: 1, dex: 0, int: 0, fai: 0 },
      loadout: { themeId: 'paladin_greatsword', tier: 4 }
    });
    assert.equal(underStrStats.weaponDmgMult, 1.5, 'Weapon equips cleanly despite under-stat');
    assert.equal(underStrStats.moveRange, UNIT_BLUEPRINTS.knight.moveRange - 1, 'Under-STR imposes -1 Move');
    assert.equal(underStrStats.gearPoiseBonus, 0, 'Under-STR forfeits Tier Poise bonus');

    // 2. Under-DEX (long-range -15% Aim & 0% Crit through cover)
    const sniper = spawnUnit(scene, grid, 'p_r', 'ranger', { x: 1, y: 5 });
    sniper.applyOperativeProfile(
      { rank: 5, attributes: { str: 0, dex: 1, int: 0, fai: 0 }, loadout: { themeId: 'pathfinder_longbow', tier: 4 } },
      { enableMastery: true }
    );
    const dummy = spawnUnit(scene, grid, 'e_d', 'striker_shell', { x: 9, y: 5 }); // distance = 8 >= 7
    const underDexPreview = calculateAttackPreview(sniper, dummy, BASIC_ATTACKS.longbow_shot, {
      cover: CoverType.HALF,
      isFlanked: false,
      hasAtCritBonus: true,
      distance: 8
    });
    assert.equal(underDexPreview.attackerStats.softFloor.underDex, true);
    assert.ok(underDexPreview.aimBreakdown.some((b) => b.label === 'Under-DEX Long Range' && b.value === -15));
    assert.equal(underDexPreview.critChance, 0, 'Under-DEX prevents Crits through Cover even with AT CRIT');

    // 3. Under-INT (adds +15 Tile Volatility to caster tile per offensive cast)
    const pyro = spawnUnit(scene, grid, 'p_pyro', 'pyromancer', { x: 3, y: 3 });
    pyro.applyOperativeProfile(
      { rank: 5, attributes: { str: 0, dex: 0, int: 1, fai: 0 }, loadout: { themeId: 'pyromancer_cinder', tier: 4 } },
      { enableMastery: true }
    );
    cm.units.push(sniper, dummy, pyro);
    await cm._executeSkill(pyro, SKILLS.blaze_of_rapture, { x: 5, y: 3 }, null);
    assert.ok(cm.getTileVolatility(3, 3) >= 15, 'Under-INT adds +15 Tile Volatility on caster tile');

    // 4. Under-FAI (-25% Heal/Ward power & +15% enemy Aim vs shields)
    const priest = spawnUnit(scene, grid, 'p_pr', 'knight', { x: 4, y: 4 });
    priest.applyOperativeProfile(
      {
        rank: 5,
        attributes: { str: 2, dex: 0, int: 0, fai: 1 },
        loadout: { themeId: 'paladin_staff', tier: 4, armorId: 'medium_carapace' }
      },
      { enableMastery: true }
    );
    const priestStats = priest.getResolvedStats();
    assert.equal(priestStats.softFloor.underFai, true);
    assert.equal(priestStats.supportMult, +(1.05 * 0.75).toFixed(4));
    assert.ok(priest.shield > 0);
    const enemyVsPriest = calculateAttackPreview(dummy, priest, BASIC_ATTACKS.pulse_rifle, {
      cover: CoverType.NONE,
      isFlanked: true,
      distance: 5
    });
    assert.ok(enemyVsPriest.aimBreakdown.some((b) => b.label === 'Target Under-FAI Ward' && b.value === 15));
  });

  it('verifies all 12 Attribute Breakpoints (3 / 5 / 7 across STR, DEX, INT, FAI)', async () => {
    const bp357 = getActiveBreakpoints({ str: 7, dex: 7, int: 7, fai: 7 });
    assert.equal(bp357.unlockedList.length, 12);
    assert.equal(Object.values(ATTRIBUTE_BREAKPOINTS).flat().length, 12);

    const { scene, grid, cm } = makeBattleHarness(() => 0.9);

    // STR 3 (Heavy Anchor): target immune to 1-tile knockback, attacker pushes +1 tile (2 tiles total)
    const bruiser = spawnUnit(scene, grid, 'p_str', 'knight', { x: 2, y: 2 }, { str: 5, dex: 5, int: 0, fai: 0 });
    const anchoredVictim = spawnUnit(scene, grid, 'e_anc', 'striker_shell', { x: 3, y: 2 }, { str: 3, dex: 0, int: 0, fai: 0 });
    const weakPushAttacker = spawnUnit(scene, grid, 'e_wk', 'knight', { x: 4, y: 2 }, { str: 1, dex: 0, int: 0, fai: 0 });
    cm.units.push(bruiser, anchoredVictim, weakPushAttacker);

    await cm._executeSkill(weakPushAttacker, SKILLS.shield_bash, anchoredVictim.gridPos, anchoredVictim);
    assert.deepEqual(anchoredVictim.gridPos, { x: 3, y: 2 }, 'STR 3 Heavy Anchor resists 1-tile knockback');

    const mobileEnemy = spawnUnit(scene, grid, 'e_mob', 'striker_shell', { x: 2, y: 3 }, { str: 0, dex: 0, int: 0, fai: 0 });
    mobileEnemy.armor = 2;
    cm.units.push(mobileEnemy);

    // STR 5 (Armor-Breaker): physical STR hit shreds +1 armor against Flanked/Staggered
    const str5BasicPreview = calculateAttackPreview(bruiser, mobileEnemy, BASIC_ATTACKS.warhammer_slam, {
      cover: CoverType.NONE,
      isFlanked: true,
      isMelee: true,
      distance: 1
    });
    assert.equal(str5BasicPreview.effectiveArmor, 1, 'STR 5 Armor-Breaker shreds 1 Armor on warhammer_slam');
    const str5Preview = calculateAttackPreview(bruiser, mobileEnemy, SKILLS.shield_bash, {
      cover: CoverType.NONE,
      isFlanked: true,
      isMelee: true,
      distance: 1
    });
    assert.equal(str5Preview.effectiveArmor, 0, 'STR 5 Armor-Breaker stacks +1 with shield_bash shred (2 -> 0)');

    // Bruiser with STR 3 pushes mobileEnemy 2 tiles (y: 3 -> 5)
    await cm._executeSkill(bruiser, SKILLS.shield_bash, mobileEnemy.gridPos, mobileEnemy);
    assert.equal(mobileEnemy.gridPos.y, 5, 'STR 3 Heavy Anchor increases shove distance +1 tile');

    // DEX 3 (Quick-Step) & DEX 5 (Deadeye) & DEX 7 (Shadow Reflex)
    grid.cells[6][2].cover = CoverType.HALF;
    const rogue = spawnUnit(scene, grid, 'p_dex', 'ranger', { x: 7, y: 2 }, { str: 0, dex: 7, int: 0, fai: 0 });
    assert.equal(rogue.isAdjacentToHalfCover(), true);
    assert.equal(
      rogue.getEffectiveMoveRange(),
      UNIT_BLUEPRINTS.ranger.moveRange + 1,
      'DEX 3 Quick-Step grants +1 Move adjacent to Half Cover'
    );

    const deadeyePreview = calculateAttackPreview(rogue, mobileEnemy, BASIC_ATTACKS.longbow_shot, {
      cover: CoverType.HALF,
      isFlanked: false,
      distance: 9
    });
    assert.ok(deadeyePreview.aimBreakdown.some((b) => b.label.includes('Deadeye') && b.value === -10));

    cm.units.push(rogue);
    rogue.ap = 2;
    await cm.executeAction(rogue, { type: 'overwatch' });
    assert.equal(rogue.isOverwatching, true);
    assert.equal(rogue.reactionCharges, 2, 'DEX 7 Shadow Reflex grants 2 Overwatch charges');

    // INT 3 (Catalyst Conduct), INT 5 (Volatile Mastery), INT 7 (Overclocked Mind)
    const mage = spawnUnit(scene, grid, 'p_int', 'stormcaller', { x: 4, y: 7 });
    mage.applyOperativeProfile(
      { rank: 5, attributes: { str: 0, dex: 0, int: 7, fai: 0 }, loadout: { themeId: 'tempest_fulgurite', tier: 1 } },
      { enableMastery: true }
    );
    assert.equal(mage.getEffectiveRangeBonus(SKILLS.arc_bolt), 1, 'INT 3 +1 Range on INT/elem skills');
    assert.equal(mage.getEffectiveAoeBonus(SKILLS.glacial_rime), 1, 'INT 3 +1 AoE radius on AoE skills');

    cm.units.push(mage);
    mage.cooldowns.set(mage.getSignatureSkillId(), 3);
    await cm._executeSkill(mage, SKILLS.glacial_rime, { x: 6, y: 7 }, null);
    assert.equal(cm.getTileVolatility(6, 7), 50, 'INT 5 Volatile Mastery adds +50 Tile Volatility');

    const ruptureRes = await cm.addTileVolatility(6, 7, 50, mage, 'ICE');
    assert.equal(ruptureRes.ruptured, true, '100 Tile Volatility triggers Rupture');
    assert.equal(
      mage.cooldowns.get(mage.getSignatureSkillId()),
      2,
      'INT 7 Overclocked Mind decrements Signature CD on Rupture'
    );

    // FAI 3 (Steadfast Ward 2d100 advantage), FAI 5 (Sanctified Surge cleanse), FAI 7 (Miracle Conduit)
    let callIdx = 0;
    const advRng = () => [0.95, 0.1][callIdx++] ?? 0.95; // First roll fails (95 >= 44), second roll saves (10 < 44)
    const noFai3 = spawnUnit(scene, grid, 'p_nfai', 'knight', { x: 8, y: 8 }, { str: 0, dex: 0, int: 0, fai: 2 });
    const appliedWithout = noFai3.addStatus(StatusType.PANICKED, 1, 0, null, () => 0.95);
    assert.equal(appliedWithout, true, 'Single failing roll inflicts PANICKED without FAI 3');

    const cleric = spawnUnit(scene, grid, 'p_fai', 'knight', { x: 9, y: 9 }, { str: 0, dex: 0, int: 0, fai: 7 });
    const appliedWithFai3 = cleric.addStatus(StatusType.PANICKED, 1, 0, null, advRng);
    assert.equal(appliedWithFai3, false, 'FAI 3 Steadfast Ward rolls 2d100 best and resists PANICKED');

    cleric.addStatus(StatusType.BURNING, 2, 2);
    assert.equal(cleric.hasStatus(StatusType.BURNING), true);
    cm.units.push(cleric);
    await cm._triggerSanctifiedSurge(cleric, cleric);
    assert.equal(cleric.hasStatus(StatusType.BURNING), false, 'FAI 5 Sanctified Surge cleanses Burning');

    cleric.shield = 0;
    cleric.armor = 0;
    cleric.takeDamage(999, true);
    assert.equal(cleric.isDead(), false, 'FAI 7 Miracle Conduit prevents lethal defeat once per mission');
    assert.equal(cleric.hp, 1);
    assert.ok(cleric.shield >= 4, 'FAI 7 Miracle Conduit grants Radiant Shield');
    assert.equal(cleric.miracleConduitUsed, true);
    cleric.shield = 0;
    cleric.takeDamage(999, true);
    assert.equal(cleric.isDead(), true, 'Second lethal blow kills unit normally');
  });

  it('handles Posture/Poise Break (STAGGERED 2.25× cap), Tile Volatility Ruptures, and PANICKED penalties', async () => {
    const { scene, grid, cm } = makeBattleHarness(() => 0.1);
    const attacker = spawnUnit(scene, grid, 'p_att', 'pyromancer', { x: 2, y: 2 }, { str: 0, dex: 5, int: 8, fai: 0 });
    const dummy = spawnUnit(scene, grid, 'e_p', 'archon_vessel', { x: 4, y: 2 });
    cm.units.push(attacker, dummy);

    const p1 = dummy.takePoiseDamage(dummy.maxPoise - 1);
    assert.equal(p1.broke, false);
    assert.equal(dummy.hasStatus(StatusType.STAGGERED), false);

    const p2 = dummy.takePoiseDamage(1);
    assert.equal(p2.broke, true);
    assert.equal(dummy.hasStatus(StatusType.STAGGERED), true);
    assert.equal(dummy.poise, dummy.maxPoise, 'Poise refills after Stagger break');

    const staggeredPreview = calculateAttackPreview(attacker, dummy, SKILLS.blaze_of_rapture, {
      cover: CoverType.NONE,
      isFlanked: true,
      distance: 2
    });
    assert.equal(staggeredPreview.multCap, 2.25, 'STAGGERED raises multiplier cap to 2.25x');

    // Tile Volatility accumulation -> 3x3 Rupture
    const r1 = await cm.addTileVolatility(4, 2, 60, attacker, 'FIRE');
    assert.equal(r1.ruptured, false);
    assert.equal(cm.getTileVolatility(4, 2), 60);
    const hpBefore = dummy.hp;
    grid.cells[5][2].cover = CoverType.HALF;
    grid.cells[4][3].cover = CoverType.FULL;
    const r2 = await cm.addTileVolatility(4, 2, 40, attacker, 'FIRE');
    assert.equal(r2.ruptured, true);
    assert.equal(cm.getTileVolatility(4, 2), 0);
    assert.equal(dummy.hp, hpBefore - 12, 'Rupture deals 12 armor-ignoring concussion damage');
    assert.equal(grid.cells[5][2].cover, CoverType.NONE, 'Rupture breaks Low Cover');
    assert.equal(grid.cells[4][3].cover, CoverType.HALF, 'Rupture weakens High Cover');
    assert.ok(cm.lingeringZones.some((zone) =>
      zone.kind === 'SCORCHED_EARTH' && zone.cells.some((cell) => cell.x === 4 && cell.y === 2)
    ), 'Rupture leaves Scorched Earth');
    assert.equal(attacker.overdrive, 20, 'Rupture charges the triggering operative');

    // PANICKED: -20% Aim, -1 Move, blocks Overwatch
    const baseAim = attacker.getEffectiveAim();
    const baseMove = attacker.getEffectiveMoveRange();
    attacker.addStatus(StatusType.PANICKED, 2, 0, null, () => 0.99);
    assert.equal(attacker.hasStatus(StatusType.PANICKED), true);
    assert.equal(attacker.getEffectiveAim(), Math.max(5, baseAim - 20));
    assert.equal(attacker.getEffectiveMoveRange(), Math.max(1, baseMove - 1));
    attacker.ap = 2;
    await cm.executeAction(attacker, { type: 'overwatch' });
    assert.equal(attacker.isOverwatching, false, 'PANICKED blocks entering Overwatch');
  });

  it('implements 7-Rank Guild Progression, Strict Rank Skill Gating, Catch-Up XP, Auto-Assign, Respec, Forge & LocalStorage Round-Trip', () => {
    const storage = createMockStorage();
    const prog = new CampaignProgression(storage);

    // 4-of-6 Active Squad enforcement & swapping
    assert.equal(prog.getActiveSquadKeys().length, 4);
    assert.equal(prog.getReserveKeys().length, 2);
    assert.equal(prog.setActiveSquad(['knight', 'ranger']).ok, false, 'Rejects <4 squad');
    assert.equal(prog.setActiveSquad([...RADIANT_CLASS_KEYS]).ok, false, 'Rejects >4 squad');
    const swappedKey = prog.getReserveKeys()[0];
    const swapRes = prog.toggleSquadMember(swappedKey);
    assert.equal(swapRes.ok, true);
    assert.ok(prog.getActiveSquadKeys().includes(swappedKey));

    // No XP Loss on Defeat + 1.5x Catch-Up XP to benched operatives
    const reserveKey = prog.getReserveKeys()[0];
    const activeKey = prog.getActiveSquadKeys()[0];
    const defeatSummary = prog.awardMissionRewards({
      victory: false,
      turnsTaken: 8,
      alliesDowned: 4,
      enemiesKilled: 2,
      bossesDefeated: []
    });
    const actAfterDefeat = prog.getOperative(activeKey);
    const resAfterDefeat = prog.getOperative(reserveKey);
    assert.ok(defeatSummary.goldEarned > 0 && actAfterDefeat.xp > 0, 'Grants XP & loot even on defeat');
    assert.equal(resAfterDefeat.xp, Math.round(actAfterDefeat.xp * 1.5), 'Reserve gets 1.5x Catch-Up XP');

    // Rank 1..7 strict Skill Gating & Rank 4/6/7 Mastery Bonuses
    assert.equal(getUnlockedSkillCount(1), 1);
    assert.equal(getUnlockedSkillCount(2), 2);
    assert.equal(getUnlockedSkillCount(3), 3);
    assert.equal(getUnlockedSkillCount(4), 3);
    assert.equal(getUnlockedSkillCount(5), 4);
    assert.deepEqual(getRankMasteryBonuses(4), {
      rank: 4,
      unlockedSkillCount: 3,
      reactionAimBonus: 10,
      skillPowerMult: 1.0,
      signatureCdReduction: 0,
      poiseBonus: 0
    });
    assert.deepEqual(getRankMasteryBonuses(6), {
      rank: 6,
      unlockedSkillCount: 4,
      reactionAimBonus: 10,
      skillPowerMult: 1.15,
      signatureCdReduction: 0,
      poiseBonus: 0
    });
    assert.deepEqual(getRankMasteryBonuses(7), {
      rank: 7,
      unlockedSkillCount: 4,
      reactionAimBonus: 10,
      skillPowerMult: 1.15,
      signatureCdReduction: 1,
      poiseBonus: 1
    });

    const { scene, grid } = makeBattleHarness();
    const u = spawnUnit(scene, grid, 'p_g', 'knight', { x: 2, y: 2 });
    const e = spawnUnit(scene, grid, 'e_g', 'striker_shell', { x: 4, y: 2 });
    for (const rank of [1, 2, 3, 5]) {
      u.applyOperativeProfile(
        { rank, attributes: { str: 0, dex: 0, int: 0, fai: 0 }, loadout: { themeId: 'paladin_greatsword', tier: 1 } },
        { enableMastery: true }
      );
      u.ap = 2;
      u.canAct = true;
      u.cooldowns.clear();
      const sids = u.getSkillIds();
      const allowedCount = getUnlockedSkillCount(rank);
      for (let i = 0; i < 4; i++) {
        assert.equal(u.canUseSkill(sids[i]), i < allowedCount, `Rank ${rank} skill slot ${i} lock check`);
      }
    }

    // Rank 4 Reaction Aim (+10% net Overwatch penalty = -5 instead of -15), Rank 6 +15% Skill Power, Rank 7 -1 Sig CD & +1 Poise
    u.applyOperativeProfile({ rank: 4, attributes: {}, loadout: { themeId: 'paladin_greatsword', tier: 1 } }, { enableMastery: true });
    const r4Reaction = calculateAttackPreview(u, e, BASIC_ATTACKS.aether_javelin, { isReactionShot: true, cover: CoverType.NONE, distance: 2 });
    assert.ok(r4Reaction.aimBreakdown.some((b) => b.label.includes('Rank 4 Mastery') && b.value === -5));

    u.applyOperativeProfile({ rank: 6, attributes: {}, loadout: { themeId: 'paladin_greatsword', tier: 1 } }, { enableMastery: true });
    const r6Skill = calculateAttackPreview(u, e, SKILLS.radiant_wave, { cover: CoverType.NONE, distance: 2 });
    assert.equal(r6Skill.formulaBreakdown.masterArtMult, 1.15);
    const r6Basic = calculateAttackPreview(u, e, BASIC_ATTACKS.aether_javelin, { cover: CoverType.NONE, distance: 2 });
    assert.equal(r6Basic.formulaBreakdown.masterArtMult, 1.0, 'Rank 6 Master Art does not apply to basic attacks');

    u.applyOperativeProfile({ rank: 7, attributes: {}, loadout: { themeId: 'paladin_greatsword', tier: 1 } }, { enableMastery: true });
    assert.equal(u.getResolvedStats().gearPoiseBonus, 1, 'Rank 7 grants +1 Poise');
    const sigId = u.getSignatureSkillId();
    assert.equal(u.getSkillEffectiveCooldown(sigId), Math.max(1, SKILLS[sigId].cooldown - 1), 'Rank 7 gives -1 Signature CD');

    // Push campaign XP to Rank 7 (1400+ XP), grant currencies, test Auto-Assign, Respec, Forge, Catalyst, Trophy & Satchel
    for (let m = 0; m < 10; m++) {
      prog.awardMissionRewards({
        victory: true,
        turnsTaken: 5,
        alliesDowned: 0,
        enemiesKilled: 5,
        bossesDefeated: ['archon_vessel']
      });
    }
    const knightOp = prog.getOperative('knight');
    assert.equal(knightOp.rank, 7);
    assert.equal(prog.getUnspentPoints('knight'), 18);

    // Satchel scaling by STR: 2 at STR 0, 3 at STR 3, 4 at STR 6
    assert.equal(getBeltSatchelCapacity(0), 2);
    assert.equal(getBeltSatchelCapacity(3), 3);
    assert.equal(getBeltSatchelCapacity(6), 4);

    // Auto-Assign Paladin: 7 STR / 3 DEX / 1 INT / 7 FAI
    const autoRes = prog.autoAssignBuild('knight');
    assert.equal(autoRes.ok, true);
    assert.deepEqual(autoRes.attributes, { str: 7, dex: 3, int: 1, fai: 7 });
    assert.equal(prog.getUnspentPoints('knight'), 0);
    assert.ok(CLASS_RECOMMENDED_BUILDS.knight.summary.includes('7 STR'));

    // Respec costs Gold + Raw Aether and refunds all 18 points
    const curBeforeRespec = prog.getCurrencies();
    const respecRes = prog.respecOperative('knight');
    assert.equal(respecRes.ok, true);
    assert.equal(prog.getUnspentPoints('knight'), 18);
    assert.equal(prog.getCurrencies().gold, curBeforeRespec.gold - RESPEC_COST.gold);
    assert.equal(prog.getCurrencies().rawAether, curBeforeRespec.rawAether - RESPEC_COST.rawAether);
    prog.autoAssignBuild('knight');

    // Forge greatsword up to Tier III, research catalyst, slot trophy & 4 satchel items (STR 7 -> 4 slots)
    assert.equal(prog.forgeWeaponTier('paladin_greatsword').newTier, 2);
    assert.equal(prog.forgeWeaponTier('paladin_greatsword').newTier, 3);
    assert.equal(prog.researchCatalyst('blazing').ok, true);
    assert.equal(prog.synthesizeTrophy('trophy_gorgon_magma').ok, true);
    const eqRes = prog.equipLoadout('knight', {
      tier: 3,
      catalystId: 'blazing',
      offHandId: 'tower_shield',
      armorId: 'heavy_plate',
      trophyId: 'trophy_archon_singularity',
      consumables: ['concussion_flask', 'catalyst_vial', 'field_bandage', 'aether_capacitor_cell']
    });
    assert.equal(eqRes.ok, true);
    assert.equal(eqRes.loadout.consumables.length, 4);

    // LocalStorage Persistence Round-Trip
    const reloaded = new CampaignProgression(storage);
    const rKnight = reloaded.getOperative('knight');
    assert.equal(rKnight.rank, 7);
    assert.deepEqual(rKnight.attributes, { str: 7, dex: 3, int: 1, fai: 7 });
    assert.equal(rKnight.loadout.tier, 3);
    assert.equal(rKnight.loadout.catalystId, 'blazing');
    assert.equal(rKnight.loadout.trophyId, 'trophy_archon_singularity');
    assert.equal(reloaded.getForgedTier('paladin_greatsword'), 3);
    assert.deepEqual(reloaded.getCurrencies(), prog.getCurrencies());
  });

  it('keeps Damage Lab sandboxed from CampaignProgression and executes Belt Consumables', async () => {
    const storage = createMockStorage();
    const prog = new CampaignProgression(storage);
    const snapBefore = JSON.stringify(prog.state);

    const scene = new THREE.Scene();
    const grid = new GridManager(scene, 2);
    const cm = new CombatManager(grid, new EnemyAI(), scene, () => {}, null, null, {
      rng: () => 0.1,
      progression: prog
    });

    const { player, dummies } = cm.startDamageLab('knight');
    assert.equal(player.useProgressionMastery, false);

    cm.updateLabPlayerLoadout({
      themeId: 'paladin_warhammer',
      tier: 5,
      catalystId: 'blazing',
      trophyId: 'trophy_archon_singularity',
      consumables: ['concussion_flask', 'aether_capacitor_cell']
    });
    cm.setLabPlayerRank(4, true);
    assert.equal(player.getWeaponTheme().id, 'paladin_warhammer');
    assert.equal(player.rank, 4);
    assert.equal(player.useProgressionMastery, true);
    assert.equal(player.getTrophySkillId(), 'trophy_archon_singularity');

    // Execute Concussion Flask (1 AP, 4 Poise break -> Staggers dummy) & Aether Surge Cell (0 AP, +1 AP & +2 Shield)
    const targetDummy = dummies[0];
    targetDummy.maxPoise = 4;
    targetDummy.poise = 4;
    const dummyHpBefore = targetDummy.hp;
    await cm.executeAction(player, {
      type: 'consumable',
      consumableId: 'concussion_flask',
      targetCell: { ...targetDummy.gridPos },
      targetUnit: null
    });
    assert.ok(targetDummy.hp < dummyHpBefore, 'Concussion Flask damages enemy dummy');
    assert.equal(targetDummy.hasStatus(StatusType.STAGGERED), true, 'Concussion Flask breaks poise -> STAGGERED');

    const shieldBefore = player.shield;
    const apAfterFlask = player.ap;
    await cm.executeAction(player, {
      type: 'consumable',
      consumableId: 'aether_capacitor_cell',
      targetCell: { ...player.gridPos },
      targetUnit: player
    });
    assert.equal(player.ap, Math.min(2, apAfterFlask + CONSUMABLES.aether_capacitor_cell.grantAp));
    assert.equal(player.shield, shieldBefore + CONSUMABLES.aether_capacitor_cell.grantShield);

    // CampaignProgression must remain untouched by Damage Lab edits/actions
    assert.equal(JSON.stringify(prog.state), snapBefore, 'Damage Lab does not mutate CampaignProgression state');
  });
});
