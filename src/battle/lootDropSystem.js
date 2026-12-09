import {
  THREAT_TIERS,
  ENEMY_FACTIONS,
  BIOME_DEFAULT_FACTION,
  FACTION_DROP_TABLES,
  UNIVERSAL_CRITTER_REAGENTS,
  UNIVERSAL_MOB_COMPONENTS,
  getItemDef
} from '../data/inventoryAndDropsData.js';

function pick(arr, rng) {
  if (!arr || arr.length === 0) return null;
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export function resolveFloorFaction(floorTheme = 'mixed', floorBiome = null, overrideFactionId = 'auto') {
  if (overrideFactionId && overrideFactionId !== 'auto' && ENEMY_FACTIONS[overrideFactionId]) {
    return overrideFactionId;
  }
  if (floorTheme && BIOME_DEFAULT_FACTION[floorTheme]) {
    return BIOME_DEFAULT_FACTION[floorTheme];
  }
  if (floorBiome && BIOME_DEFAULT_FACTION[floorBiome]) {
    return BIOME_DEFAULT_FACTION[floorBiome];
  }
  return 'magitech_ai';
}

export function assignPodThreatTiers(
  podUnits = [],
  podRole = 'COMBAT',
  wave = 1,
  maxWaves = 3,
  factionId = 'magitech_ai',
  opts = {}
) {
  const applyStatBoost = opts.applyStatBoost !== false;
  const cleanFaction = ENEMY_FACTIONS[factionId] ? factionId : 'magitech_ai';
  podUnits.forEach((unit, idx) => {
    let tierId = 'STANDARD_MOB';
    if (podRole === 'ANTECHAMBER') {
      if (idx === 0) tierId = wave >= maxWaves ? 'APEX_BOSS' : 'MINI_BOSS';
      else if (idx === 1) tierId = 'POD_CAPTAIN';
      else tierId = 'STANDARD_MOB';
    } else if (podRole === 'KEY_A' || podRole === 'KEY_B') {
      tierId = idx === 0 ? 'MINI_BOSS' : 'STANDARD_MOB';
    } else if (podRole === 'BONUS') {
      tierId = idx === 0 ? 'SUB_BOSS' : 'STANDARD_MOB';
    } else {
      if (idx === 0 && (unit.data?.archetype === 'archon_vessel' || podUnits.length >= 2)) {
        tierId = 'POD_CAPTAIN';
      } else if (idx >= 2) {
        tierId = 'ENDEMIC_CRITTER';
      } else {
        tierId = 'STANDARD_MOB';
      }
    }

    const tierMeta = THREAT_TIERS[tierId] || THREAT_TIERS.STANDARD_MOB;
    unit.threatTier = tierId;
    unit.tierLabel = tierMeta.label;
    unit.enemyFactionId = cleanFaction;
    unit.organBroken = false;

    if (applyStatBoost && tierMeta.hpMult > 1.0 && !unit._tierScaled) {
      unit._tierScaled = true;
      unit.maxHp = Math.max(1, Math.round(unit.maxHp * tierMeta.hpMult));
      unit.hp = unit.maxHp;
      unit.maxPoise = (unit.maxPoise ?? 6) + (tierMeta.poiseBonus || 0);
      unit.poise = unit.maxPoise;
    }
  });
}

export function rollEnemyDrops(unit, rng = Math.random, opts = {}) {
  const tierId = opts.threatTier || unit?.threatTier || 'STANDARD_MOB';
  const factionId = opts.factionId || unit?.enemyFactionId || 'magitech_ai';
  const organBroken = Boolean(opts.organBroken ?? unit?.organBroken);
  const tierMeta = THREAT_TIERS[tierId] || THREAT_TIERS.STANDARD_MOB;
  const table = FACTION_DROP_TABLES[factionId] || FACTION_DROP_TABLES.magitech_ai;

  const roll = rng();
  if (roll > tierMeta.dropChance) return [];

  const drops = [];
  const pushDrop = (itemId, count = 1) => {
    if (!itemId || !getItemDef(itemId)) return;
    drops.push({ itemId, count });
  };

  if (tierId === 'ENDEMIC_CRITTER') {
    const qty = rng() < 0.45 ? 2 : 1;
    const pool = [...UNIVERSAL_CRITTER_REAGENTS, ...table.commonReagents];
    pushDrop(pick(pool, rng), qty);
    return drops;
  }

  if (tierId === 'STANDARD_MOB') {
    const qty = rng() < 0.5 ? 2 : 1;
    const pool = [...UNIVERSAL_MOB_COMPONENTS, ...table.commonReagents];
    pushDrop(pick(pool, rng), qty);
    return drops;
  }

  if (tierId === 'POD_CAPTAIN') {
    const catRoll = rng();
    if (catRoll < 0.4) {
      pushDrop(pick(table.eliteMods, rng), 1);
    } else if (catRoll < 0.72) {
      pushDrop(pick(table.bossCatalysts, rng), 1);
    } else {
      pushDrop(pick(table.eliteBlueprints, rng), 1);
    }
    pushDrop(pick(table.eliteReagents, rng), 2);
    return drops;
  }

  if (tierId === 'MINI_BOSS') {
    pushDrop('runic_keystone', 1);
    pushDrop(rng() < 0.5 ? table.signatureWeaponId : table.trophyId, 1);
    pushDrop('phoenix_aether_vial', 1);
    if (organBroken) pushDrop(pick(table.bossCarves, rng), 1);
    return drops;
  }

  if (tierId === 'SUB_BOSS') {
    pushDrop(table.signatureWeaponId, 1);
    pushDrop(table.trophyId, 1);
    pushDrop(pick(table.bossCatalysts, rng), 2);
    if (organBroken) pushDrop(pick(table.bossCarves, rng), 1);
    return drops;
  }

  // APEX_BOSS: Guaranteed 3-part bundle + anatomical carves if organ broken
  pushDrop(table.signatureWeaponId, 1);
  pushDrop(table.trophyId, 1);
  pushDrop(rng() < 0.5 ? 'phoenix_aether_vial' : 'soul_tether_crystal', 1);
  if (organBroken) {
    pushDrop(pick(table.bossCarves, rng), 2);
  }
  return drops;
}

export function rollPrecursorSupplyChest(factionId = 'magitech_ai', rng = Math.random) {
  const table = FACTION_DROP_TABLES[factionId] || FACTION_DROP_TABLES.magitech_ai;
  const drops = [];
  const compCount = 3 + (rng() < 0.5 ? 1 : 0);
  for (let i = 0; i < compCount; i++) {
    const pool = [...table.commonReagents, ...table.eliteReagents];
    const picked = pick(pool, rng);
    if (picked) drops.push({ itemId: picked, count: 1 });
  }
  const fieldCons = pick(
    ['grease_oil_flask', 'caustic_acid_vial', 'cryo_frost_canister', 'smoke_steam_bomb', 'coagulant_draught'],
    rng
  );
  if (fieldCons) drops.push({ itemId: fieldCons, count: 1 });
  return drops;
}
