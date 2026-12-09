import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  INVENTORY_CONFIG,
  THREAT_TIERS,
  ENEMY_FACTIONS,
  WEAPON_MODS,
  BOSS_SIGNATURE_WEAPONS,
  CRAFTING_RECIPES
} from '../src/data/inventoryAndDropsData.js';
import {
  createEmptyPouch,
  addToPouch,
  replacePouchSlot,
  discardPouchSlot,
  getPouchSummary,
  normalizeBeltSlots,
  getOutpostTierMeta
} from '../src/data/inventoryManager.js';
import {
  resolveFloorFaction,
  assignPodThreatTiers,
  rollEnemyDrops,
  rollPrecursorSupplyChest
} from '../src/battle/lootDropSystem.js';
import { CONSUMABLES } from '../src/data/equipment.js';
import { CampaignProgression } from '../src/data/progression.js';
import { Faction, UNIT_BLUEPRINTS } from '../src/data/units.js';
import { StatusType } from '../src/data/statuses.js';
import { GridManager } from '../src/battle/gridManager.js';
import { EnemyAI } from '../src/battle/enemyAI.js';
import { CombatManager } from '../src/battle/combatManager.js';
import { UnitController } from '../src/battle/unitController.js';
import { calculateAttackPreview } from '../src/battle/damageCalculator.js';

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

function makeTestCombat({ rng = () => 0.5, progression = null } = {}) {
  const scene = new THREE.Scene();
  const grid = new GridManager(scene, 2);
  grid.initialize(12, 12);
  grid.fogEnabled = false;
  const cm = new CombatManager(grid, new EnemyAI(), scene, () => {}, null, null, {
    rng,
    progression
  });
  cm.fowDisabled = true;
  cm.pods = [{ id: 0, role: 'COMBAT', enemies: [], activated: true }];
  cm.timeline = [];
  cm.units = [];
  return { scene, grid, cm };
}

describe('Inventory Architecture, Migration & 4-Tab Hub Stash', () => {
  it('enforces STR belt slots (2/3/4 x2), 12-slot pouch caps, overflow swap, and 4-tab banking', () => {
    assert.equal(normalizeBeltSlots(['grease_oil_flask', 'coagulant_draught', 'cryo_frost_canister', 'adrenaline_injector'], 0).length, 2);
    assert.equal(normalizeBeltSlots(['grease_oil_flask', 'coagulant_draught', 'cryo_frost_canister', 'adrenaline_injector'], 3).length, 3);
    assert.equal(normalizeBeltSlots(['grease_oil_flask', 'coagulant_draught', 'cryo_frost_canister', 'adrenaline_injector'], 6).length, 4);

    const slots4 = normalizeBeltSlots(['grease_oil_flask', 'coagulant_draught'], 6);
    assert.equal(slots4[0].count, 2);

    const pouch = createEmptyPouch();
    // Reagent cap 10 -> 15 spawns 2 slots (10 + 5)
    const r1 = addToPouch(pouch, 'cinder_ash', 15);
    assert.equal(r1.added, 15);
    assert.equal(r1.overflow.length, 0);
    assert.equal(pouch[0].count, 10);
    assert.equal(pouch[1].count, 5);

    // Mod cap 3
    addToPouch(pouch, 'mod_chitin_plate', 4);
    assert.equal(pouch[2].count, 3);
    assert.equal(pouch[3].count, 1);

    // Consumable cap 2, Keystone/Signature/Relic cap 1
    addToPouch(pouch, 'runic_keystone', 2);
    assert.equal(pouch[4].count, 1);
    assert.equal(pouch[5].count, 1);

    // Fill remaining 6 slots (indices 6..11)
    addToPouch(pouch, 'sig_ignis_cleaver', 1);
    addToPouch(pouch, 'sig_archon_scepter', 1);
    addToPouch(pouch, 'sig_ophanim_halberd', 1);
    addToPouch(pouch, 'sig_dreadnought_maul', 1);
    addToPouch(pouch, 'sig_blight_longbow', 1);
    addToPouch(pouch, 'sig_sovereign_carbine', 1);
    assert.equal(getPouchSummary(pouch).isFull, true);

    // 13th distinct item overflows cleanly
    const over = addToPouch(pouch, 'phoenix_aether_vial', 1);
    assert.equal(over.added, 0);
    assert.equal(over.overflow.length, 1);
    assert.equal(over.overflow[0].itemId, 'phoenix_aether_vial');

    // Swap slot 1 (5 cinder_ash) with incoming phoenix_aether_vial
    const swapped = replacePouchSlot(pouch, 1, over.overflow[0]);
    assert.equal(swapped.ok, true);
    assert.equal(swapped.replaced.itemId, 'cinder_ash');
    assert.equal(pouch[1].itemId, 'phoenix_aether_vial');

    // Discard slot 5 cleanly
    const disc = discardPouchSlot(pouch, 5);
    assert.equal(disc.ok, true);
    assert.equal(getPouchSummary(pouch).usedSlots, 11);

    // Bank into 4-tab Hub Stash & verify auto-unlock of Signature Weapons & Keystones
    const prog = new CampaignProgression(createMockStorage());
    const banked = prog.bankExpeditionPouch(pouch);
    assert.equal(banked.bankedCount, 11);
    assert.equal(getPouchSummary(pouch).usedSlots, 0);
    assert.ok(prog.state.unlockedSignatureWeapons.includes('sig_ignis_cleaver'));
    assert.ok(prog.getStashTab('gear').some((e) => e.itemId === 'mod_chitin_plate'));
    assert.ok(prog.getStashTab('tomes_relics').some((e) => e.itemId === 'phoenix_aether_vial'));
    assert.ok(prog.getStashTab('reagents').some((e) => e.itemId === 'cinder_ash'));
    assert.ok(prog.getStashTab('munitions').some((e) => e.itemId === 'turret_ammo_pack'));
  });

  it('migrates v1 saves with legacy 5 consumables to v2 catalog & beltSlots cleanly', () => {
    const legacySave = {
      version: 1,
      currencies: { gold: 100, rawAether: 30, precursorAlloys: 2 },
      activeSquad: ['knight', 'ranger', 'stormcaller', 'lithomancer'],
      operatives: {
        knight: {
          xp: 0,
          rank: 1,
          attributes: { str: 3, dex: 0, int: 0, fai: 0 },
          loadout: {
            themeId: 'paladin_greatsword',
            tier: 1,
            catalystId: null,
            offHandId: 'none',
            armorId: 'medium_carapace',
            trophyId: null,
            consumables: ['concussion_flask', 'catalyst_vial', 'field_bandage']
          }
        },
        ranger: {
          xp: 0,
          rank: 1,
          attributes: { str: 0, dex: 0, int: 0, fai: 0 },
          loadout: {
            consumables: ['aether_capacitor_cell', 'smoke_canister']
          }
        }
      }
    };
    const storage = createMockStorage({ aether_fracture_campaign_v1: JSON.stringify(legacySave) });
    const prog = new CampaignProgression(storage);
    assert.equal(prog.state.version, 2);
    const k = prog.getOperative('knight');
    assert.deepEqual(k.loadout.consumables, ['cryo_frost_canister', 'grease_oil_flask', 'coagulant_draught']);
    assert.equal(k.loadout.beltSlots.length, 3);
    assert.equal(k.loadout.beltSlots[0].count, 2);

    const r = prog.getOperative('ranger');
    assert.deepEqual(r.loadout.consumables, ['adrenaline_injector', 'smoke_steam_bomb']);
  });
});

describe('6 Threat Tiers, 6 Factions & Precursor Supply Chests', () => {
  it('rolls correct loot across all 6 Threat Tiers and 6 Factions plus organ-broken Apex Carves', () => {
    assert.equal(Object.keys(THREAT_TIERS).length, 6);
    assert.equal(Object.keys(ENEMY_FACTIONS).length, 6);

    assert.equal(resolveFloorFaction('obsidian_cathedral', 'sanctum', 'auto'), 'star_veiled_hegemony');
    assert.equal(resolveFloorFaction('obsidian_cathedral', 'sanctum', 'iron_barrow'), 'iron_barrow');

    // Endemic critter 20% fail vs pass
    assert.equal(rollEnemyDrops({ threatTier: 'ENDEMIC_CRITTER', enemyFactionId: 'blight_wood' }, () => 0.5).length, 0);
    assert.ok(rollEnemyDrops({ threatTier: 'ENDEMIC_CRITTER', enemyFactionId: 'blight_wood' }, () => 0.1).length >= 1);

    // Pod Captain 100% elite drop + 2 faction reagents
    for (const factionId of Object.keys(ENEMY_FACTIONS)) {
      const capDrops = rollEnemyDrops({ threatTier: 'POD_CAPTAIN', enemyFactionId: factionId }, () => 0.1);
      assert.equal(capDrops.length, 2);
      assert.equal(capDrops[1].count, 2);

      // Apex Boss 3-Part Bundle + bonus Anatomical Carve on organBroken
      const apexPlain = rollEnemyDrops({ threatTier: 'APEX_BOSS', enemyFactionId: factionId, organBroken: false }, () => 0.2);
      assert.equal(apexPlain.length, 3);
      assert.ok(BOSS_SIGNATURE_WEAPONS[apexPlain[0].itemId], `Apex signature weapon for ${factionId}`);

      const apexCarve = rollEnemyDrops({ threatTier: 'APEX_BOSS', enemyFactionId: factionId, organBroken: true }, () => 0.2);
      assert.equal(apexCarve.length, 4, `Apex organ break adds Anatomical Carve for ${factionId}`);
    }

    // Mini-Boss grants keystone + signature/tome + phoenix vial
    const miniDrops = rollEnemyDrops({ threatTier: 'MINI_BOSS', enemyFactionId: 'siphon_cult' }, () => 0.2);
    assert.equal(miniDrops[0].itemId, 'runic_keystone');
    assert.equal(miniDrops[2].itemId, 'phoenix_aether_vial');

    // Sub-Boss grants signature + tome + 2 rare catalysts
    const subDrops = rollEnemyDrops({ threatTier: 'SUB_BOSS', enemyFactionId: 'iron_barrow' }, () => 0.3);
    assert.equal(subDrops.length, 3);
    assert.equal(subDrops[2].count, 2);

    // Precursor Supply Chest guarantees 3-4 components + 1 field consumable
    const chest = rollPrecursorSupplyChest('primeval_behemoths', () => 0.25);
    assert.ok(chest.length >= 2);
    const last = chest[chest.length - 1];
    assert.ok(CONSUMABLES[last.itemId], 'Precursor chest includes 1 field consumable');
  });
});

describe('3D Loot Caches, 10 Consumables, Smoke LoS, Coatings & Non-Mage Attunement', () => {
  it('supports 1-AP mid-combat loot pickup and automatic room-clear sweep', async () => {
    const prog = new CampaignProgression(createMockStorage());
    const { cm, grid } = makeTestCombat({ rng: () => 0.1, progression: prog });

    const knight = new UnitController('p_0', UNIT_BLUEPRINTS.knight, { x: 2, y: 2 }, grid, cm.scene);
    knight.applyOperativeProfile(prog.getOperativeCombatProfile('knight'));
    const cap = new UnitController('e_0', UNIT_BLUEPRINTS.archon_vessel, { x: 3, y: 2 }, grid, cm.scene);
    const guard = new UnitController('e_1', UNIT_BLUEPRINTS.striker_shell, { x: 8, y: 8 }, grid, cm.scene);
    assignPodThreatTiers([cap], 'COMBAT', 1, 3, 'iron_barrow');
    assert.equal(cap.threatTier, 'POD_CAPTAIN');

    cm.units = [knight, cap, guard];
    cm.pods = [{ id: 0, roomId: 1, role: 'COMBAT', enemies: [cap, guard], activated: true }];
    knight.onTurnStart();

    // Kill Pod Captain -> drops 3D Loot Cache on (3,2)
    cap.hp = 0;
    cm._recordEnemyKill(knight, cap);
    assert.equal(cm.droppedCaches.length, 1);
    assert.equal(cm.getAdjacentLootCaches(knight).length, 1);

    // 1 AP Mid-Combat Pickup
    await cm.executeAction(knight, { type: 'loot_cache', cacheId: cm.droppedCaches[0].id, targetCell: { x: 3, y: 2 } });
    assert.equal(cm.droppedCaches.length, 0);
    assert.ok(getPouchSummary(cm.expeditionPouch).usedSlots >= 1);

    // Spawn a second cache and verify automatic room-clear sweep
    cm.spawnLootCacheAt(5, 5, [{ itemId: 'cinder_ash', count: 2 }], 'STANDARD_MOB');
    assert.equal(cm.droppedCaches.length, 1);
    const sweep = cm.sweepRoomLootCaches('Room Cleared');
    assert.equal(cm.droppedCaches.length, 0);
    assert.ok(sweep.items.some((i) => i.itemId === 'cinder_ash' && i.count === 2));
  });

  it('executes all 10 consumables, Wildfire Oil+Fire, Smoke -40% Aim, 0-AP Coatings, and Fatigue turn reset', async () => {
    const prog = new CampaignProgression(createMockStorage());
    const { cm, grid } = makeTestCombat({ rng: () => 0.05, progression: prog });

    const knight = new UnitController('p_0', UNIT_BLUEPRINTS.knight, { x: 1, y: 2 }, grid, cm.scene);
    knight.applyOperativeProfile({
      rank: 4,
      attributes: { str: 6, dex: 2, int: 2, fai: 2 },
      loadout: {
        themeId: 'paladin_greatsword',
        tier: 2,
        armorId: 'heavy_plate',
        consumables: ['grease_oil_flask', 'pyre_resin_coating', 'coagulant_draught', 'adrenaline_injector']
      }
    });
    const ranger = new UnitController('p_1', UNIT_BLUEPRINTS.ranger, { x: 1, y: 5 }, grid, cm.scene);
    ranger.applyOperativeProfile({
      rank: 4,
      attributes: { str: 6, dex: 4, int: 0, fai: 0 },
      loadout: {
        themeId: 'pathfinder_longbow',
        tier: 1,
        consumables: ['caustic_acid_vial', 'cryo_frost_canister', 'smoke_steam_bomb', 'conductive_blade_oil']
      }
    });
    const allyDead = new UnitController('p_2', UNIT_BLUEPRINTS.pyromancer, { x: 2, y: 2 }, grid, cm.scene);
    allyDead.applyOperativeProfile({
      rank: 1,
      attributes: { str: 0, dex: 0, int: 1, fai: 0 },
      loadout: { consumables: ['phoenix_aether_vial', 'soul_tether_crystal'] }
    });

    const enemy = new UnitController('e_0', UNIT_BLUEPRINTS.striker_shell, { x: 5, y: 2 }, grid, cm.scene);
    const enemyAdj = new UnitController('e_1', UNIT_BLUEPRINTS.aether_fusilier, { x: 5, y: 3 }, grid, cm.scene);
    enemy.armor = 3;
    grid.setOccupant(1, 2, knight);
    grid.setOccupant(1, 5, ranger);
    grid.setOccupant(5, 2, enemy);
    grid.setOccupant(5, 3, enemyAdj);
    grid.cells[5][2].terrain = 'WATER';

    cm.units = [knight, ranger, allyDead, enemy, enemyAdj];
    cm.timeline = [
      { kind: 'unit', at: 0, ref: knight },
      { kind: 'unit', at: 10, ref: ranger },
      { kind: 'unit', at: 20, ref: enemy }
    ];

    // 1. Grease Oil Flask + Pyre Resin Coating (0 AP) -> Attack ignites Oil into Wildfire (+35 Vol)
    knight.onTurnStart();
    await cm._executeConsumable(knight, 'grease_oil_flask', { x: 5, y: 2 }, null);
    assert.equal(cm.getLingeringZoneAt(5, 2)?.kind, 'OIL');
    const coatOk = await cm._executeConsumable(knight, 'pyre_resin_coating', knight.gridPos, knight);
    assert.equal(coatOk, true);
    const coatSecondSameTurn = await cm._executeConsumable(knight, 'pyre_resin_coating', knight.gridPos, knight);
    assert.equal(coatSecondSameTurn, false, 'Max 1 coating per turn');
    assert.equal(knight.activeWeaponCoating.element, 'FIRE');
    await cm._resolveAttack(knight, enemy, { name: 'Ignite Strike', damageMult: 1.0, isProjectile: true });
    assert.equal(cm.getLingeringZoneAt(5, 2)?.kind, 'WILDFIRE');
    assert.equal(cm.getTileVolatility(5, 2), 35);

    // 2. Caustic Acid Vial -> ACID zone + ACID_CORRODED (-2 Armor in preview & effectiveArmor)
    ranger.onTurnStart();
    await cm._executeConsumable(ranger, 'caustic_acid_vial', { x: 5, y: 2 }, null);
    assert.equal(enemy.hasStatus(StatusType.ACID_CORRODED), true);
    assert.equal(enemy.getEffectiveArmor(), 1, '3 base armor - 2 ACID_CORRODED = 1');

    // 3. Cryo-Frost Canister -> BLACK_ICE + CHILLED
    ranger.onTurnStart();
    await cm._executeConsumable(ranger, 'cryo_frost_canister', { x: 5, y: 2 }, null);
    assert.equal(enemy.hasStatus(StatusType.CHILLED), true);

    // 4. Smoke / Steam Bomb -> L2 SMOKE_CLOUD -> -40% Ranged Aim across cloud
    const clearPreview = calculateAttackPreview(ranger, enemy, null, { cover: 0, isFlanked: true, isMelee: false, distance: 4 });
    ranger.onTurnStart();
    await cm._executeConsumable(ranger, 'smoke_steam_bomb', { x: 3, y: 3 }, null);
    assert.equal(cm.isRangedLineBlockedBySmoke(ranger.gridPos, enemy.gridPos), true);
    const smokedPreview = calculateAttackPreview(ranger, enemy, null, {
      cover: 0, isFlanked: true, isMelee: false, distance: 4, smokeBlocked: true
    });
    assert.ok(smokedPreview.hitChance <= clearPreview.hitChance - 40);

    // 5. Conductive Blade Oil (0 AP) -> Lightning arc across wet/water tile to adjacent enemy
    ranger.onTurnStart();
    await cm._executeConsumable(ranger, 'conductive_blade_oil', ranger.gridPos, ranger);
    const hpAdjBefore = enemyAdj.hp;
    await cm._resolveAttack(ranger, enemy, { name: 'Shock Shot', damageMult: 1.0, isProjectile: true });
    assert.ok(enemyAdj.hp < hpAdjBefore, 'Conductive Blade Oil arcs across WATER tile to adjacent enemy');

    // 6. Coagulant Draught -> Heals & cleanses Bleed/Poison
    knight.hp = 5;
    knight.addStatus(StatusType.BLEEDING, 2, 2);
    knight.addStatus(StatusType.POISONED, 2, 0);
    knight.onTurnStart();
    await cm._executeConsumable(knight, 'coagulant_draught', knight.gridPos, knight);
    assert.ok(knight.hp > 5);
    assert.equal(knight.hasStatus(StatusType.BLEEDING), false);
    assert.equal(knight.hasStatus(StatusType.POISONED), false);

    // 7. Adrenaline Injector -> +1 AP now, clears control, queues Fatigue next turn (1 AP, +15 AT, -1 Move ONCE)
    const baseMoveBefore = knight.getEffectiveMoveRange();
    knight.onTurnStart();
    knight.addStatus(StatusType.PINNED, 2);
    knight.spendAction(15, false); // AP: 2 -> 1
    assert.equal(knight.ap, 1);
    await cm._executeConsumable(knight, 'adrenaline_injector', knight.gridPos, knight);
    assert.equal(knight.ap, 2, '+1 AP surge');
    assert.equal(knight.hasStatus(StatusType.PINNED), false);
    assert.equal(knight.hasStatus(StatusType.FATIGUED), false, 'Turn 1 move stays unpenalized');

    // Turn 2 reset: FATIGUED activates -> 1 AP, +15 AT, -1 Move (not double subtracted!)
    knight.onTurnStart();
    assert.equal(knight.hasStatus(StatusType.FATIGUED), true);
    assert.equal(knight.ap, 1);
    assert.equal(knight.turnActionDelay, 15);
    assert.equal(knight.getEffectiveMoveRange(), baseMoveBefore - 1, 'FATIGUED reduces Move by exact 1 (no double count)');

    // 8. Phoenix Aether-Vial -> revives dead ally at 25% HP
    allyDead.hp = 0;
    grid.setOccupant(2, 2, null);
    knight.satchelCharges.push(knight._buildSatchelSlot('phoenix_aether_vial', 2));
    knight.onTurnStart();
    knight.ap = 2;
    knight.canAct = true;
    await cm._executeConsumable(knight, 'phoenix_aether_vial', allyDead.gridPos, allyDead);
    assert.equal(allyDead.isDead(), false);
    assert.equal(allyDead.hp, Math.max(1, Math.round(allyDead.maxHp * 0.25)));
    assert.equal(allyDead.revivedWithPhoenix, true);

    // 9. Soul Tether Crystal -> extracts 100% pouch into Hub Stash
    addToPouch(cm.expeditionPouch, 'sovereign_logic_core', 2);
    knight.satchelCharges.push(knight._buildSatchelSlot('soul_tether_crystal', 2));
    knight.ap = 2;
    await cm._executeConsumable(knight, 'soul_tether_crystal', knight.gridPos, knight);
    assert.equal(getPouchSummary(cm.expeditionPouch).usedSlots, 0);
    assert.equal(prog.getStashCount('sovereign_logic_core'), 2);
  });

  it('enforces Non-Mage Attunement (2 AP, +15 AT, 65% potency, -35% Aim, 25%/12.5% Miscast) on Pathfinder', async () => {
    // Seeded rng 0.18 falls between 0.125 (halved near mage) and 0.25 (solo Non-Mage)
    const { cm, grid } = makeTestCombat({ rng: () => 0.18 });

    const ranger = new UnitController('p_0', UNIT_BLUEPRINTS.ranger, { x: 2, y: 2 }, grid, cm.scene);
    ranger.applyOperativeProfile({
      rank: 7,
      attributes: { str: 2, dex: 4, int: 2, fai: 0 },
      loadout: { trophyId: 'trophy_archon_singularity', consumables: ['phoenix_aether_vial'] }
    });
    const knight = new UnitController('p_1', UNIT_BLUEPRINTS.knight, { x: 5, y: 5 }, grid, cm.scene);
    const enemy = new UnitController('e_0', UNIT_BLUEPRINTS.striker_shell, { x: 4, y: 2 }, grid, cm.scene);

    cm.units = [ranger, knight, enemy];
    grid.setOccupant(2, 2, ranger);
    grid.setOccupant(5, 5, knight);
    grid.setOccupant(4, 2, enemy);

    assert.equal(ranger.isMagicCapable, false);
    assert.equal(knight.isMagicCapable, true);
    assert.equal(ranger.getConsumableApCost('phoenix_aether_vial'), 2);

    // Solo ranger attunement -> 2 AP, +15 AT, 0.65x, 25% miscast (0.18 < 0.25 -> triggers +35 self-Vol)
    const soloAttune = cm.evaluateMagicAttunement(ranger, { isTrophy: true, apCost: 1 });
    assert.equal(soloAttune.isPenalized, true);
    assert.equal(soloAttune.apCost, 2);
    assert.equal(soloAttune.atDelayPenalty, 15);
    assert.equal(soloAttune.potencyMult, 0.65);
    assert.equal(soloAttune.miscastChance, 0.25);

    ranger.onTurnStart();
    await cm._executeSkill(ranger, { id: 'trophy_archon_singularity', name: 'Archon Singularity', isTrophy: true, apCost: 1, effectType: 'DAMAGE', basePower: 8, aoeRadius: 1, range: 5, primaryStat: 'int', element: 'ARCANE' }, enemy.gridPos, enemy);
    assert.equal(ranger.ap, 0, 'Non-Mage Trophy uses full 2 AP');
    assert.equal(ranger.turnActionDelay, 40, '25 base + 15 Non-Mage AT delay = 40');
    assert.equal(cm.getTileVolatility(2, 2), 35, '0.18 < 0.25 triggers +35 self-Volatility miscast');

    // Damage calculator -35% Aim & 0.65x potency
    const normalPrev = calculateAttackPreview(ranger, enemy, { name: 'Tome', isTrophy: true, basePower: 10, primaryStat: 'int', range: 5 }, { cover: 0, isFlanked: true, distance: 2 });
    const penPrev = calculateAttackPreview(ranger, enemy, { name: 'Tome', isTrophy: true, basePower: 10, primaryStat: 'int', range: 5 }, { cover: 0, isFlanked: true, distance: 2, nonMagePenalty: true });
    assert.ok(penPrev.hitChance <= normalPrev.hitChance - 35);
    assert.ok(penPrev.scaledBase < normalPrev.scaledBase);

    // Moving Magic-Capable ally adjacent halves miscast chance to 12.5% (0.18 > 0.125 -> safe!)
    knight.gridPos = { x: 3, y: 2 };
    const assistedAttune = cm.evaluateMagicAttunement(ranger, { isTrophy: true, apCost: 1 });
    assert.equal(assistedAttune.adjacentMagicAlly, true);
    assert.equal(assistedAttune.miscastChance, 0.125);
  });
});

describe('Weapon Mods, Signature Weapons, Outpost Burn Chest, Safe Haven & Wipe Penalties', () => {
  it('applies Weapon Mods + Boss Signatures, brews Alt recipes, hits Outpost Tier 2/3, and enforces Standard vs Hardcore Wipe', () => {
    const prog = new CampaignProgression(createMockStorage());

    // Equip Weapon Mod & Boss Signature Weapon from Stash/Unlock
    prog.state.stash.mod_chitin_plate = 1;
    prog.unlockSignatureWeapon('sig_dreadnought_maul');
    prog.equipLoadout('knight', {
      weaponModId: 'mod_chitin_plate',
      signatureWeaponId: 'sig_dreadnought_maul'
    });
    const prof = prog.getOperativeCombatProfile('knight');
    assert.equal(prof.loadout.weaponMod.id, 'mod_chitin_plate');
    assert.equal(prof.loadout.signatureWeapon.id, 'sig_dreadnought_maul');

    // Safe Haven Brewing from Pouch using Alt Grease Oil recipe (2x Amber Resin)
    prog.equipLoadout('ranger', { consumables: ['adrenaline_injector'] });
    const pouch = createEmptyPouch();
    addToPouch(pouch, 'amber_resin', 4);
    const brewRes = prog.craftRecipe('recipe_grease_oil_flask', {
      targetClassKey: 'ranger',
      useAlt: true,
      pouch,
      isSafeHaven: true
    });
    assert.equal(brewRes.ok, true);
    assert.equal(brewRes.placedOnBelt, true);
    assert.equal(pouch[0].count, 2, 'Spent 2x Amber Resin from Expedition Pouch');

    // Outpost Ammo Burn Chest Tier 2 (-40% Heat @ 50+ pts) & Tier 3 (-60% Heat @ 120+ pts)
    prog.donateToOutpost('ferry_supply_crate', 2); // fails unless in stash -> add ferry crates first
    prog.state.stash.ferry_supply_crate = 5;
    const d2 = prog.donateToOutpost('ferry_supply_crate', 2); // 2 * 28 = 56 pts -> Tier 2!
    assert.equal(d2.ok, true);
    assert.equal(d2.tier, 2);
    assert.equal(d2.heatReductionPct, 40);

    const d3 = prog.donateToOutpost('ferry_supply_crate', 3); // +84 = 140 pts -> Tier 3!
    assert.equal(d3.ok, true);
    assert.equal(d3.tier, 3);
    assert.equal(d3.heatReductionPct, 60);
    assert.equal(getOutpostTierMeta(prog.state.outpost.garrisonPoints).tier, 3);

    // Blueprint Unlock + Craft
    assert.equal(prog.unlockBlueprint('bp_turret_ammo').ok, true);
    prog.state.stash.slag_ingot = 2;
    prog.state.stash.blackpowder_pouch = 2;
    assert.ok(CRAFTING_RECIPES.some((r) => r.id === 'recipe_turret_ammo_pack'));
    const bpCraft = prog.craftRecipe('recipe_turret_ammo_pack');
    assert.equal(bpCraft.ok, true);
    assert.ok(prog.getStashCount('turret_ammo_pack') >= 3);

    // Standard Wipe: 50% common reagents lost, Keystones & Boss Signatures preserved
    const stdPouch = createEmptyPouch();
    addToPouch(stdPouch, 'cinder_ash', 6);
    addToPouch(stdPouch, 'runic_keystone', 1);
    addToPouch(stdPouch, 'sig_ignis_cleaver', 1);
    const cinderBefore = prog.getStashCount('cinder_ash');
    const stdWipe = prog.applySquadWipe(stdPouch, 'standard', { wave: 1, roomType: 'dungeon_floor' });
    assert.equal(stdWipe.mode, 'standard');
    assert.equal(stdWipe.lostItems[0].count, 3, 'Lost 50% of 6 cinder_ash');
    assert.equal(prog.getStashCount('cinder_ash'), cinderBefore + 3, 'Surviving 50% reagents banked');
    assert.equal(prog.getStashCount('runic_keystone'), 1, 'Keystone preserved');

    // Hardcore Wipe: full drop to Salvage Marker + Reclaim
    const hcPouch = createEmptyPouch();
    addToPouch(hcPouch, 'sig_archon_scepter', 1);
    addToPouch(hcPouch, 'amber_resin', 4);
    const hcWipe = prog.applySquadWipe(hcPouch, 'hardcore', { wave: 2, roomType: 'sunken_orrery' });
    assert.equal(hcWipe.mode, 'hardcore');
    assert.ok(hcWipe.salvageMarker);
    assert.equal(prog.state.salvageMarkers.length, 1);
    assert.equal(getPouchSummary(hcPouch).usedSlots, 0);

    const reclaim = prog.reclaimSalvageMarker(hcWipe.salvageMarker.id, hcPouch);
    assert.equal(reclaim.ok, true);
    assert.equal(prog.state.salvageMarkers.length, 0);
    assert.equal(getPouchSummary(hcPouch).usedSlots, 2);
  });
});
