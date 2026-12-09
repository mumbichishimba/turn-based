import { CONSUMABLES, LEGACY_CONSUMABLE_MIGRATION_MAP } from './equipment.js';
import { getBeltSatchelCapacity } from './breakpoints.js';
import {
  INVENTORY_CONFIG,
  ITEM_CATALOG,
  CRAFTING_RECIPES,
  OUTPOST_GARRISON_TIERS,
  getItemDef,
  getPouchStackCap
} from './inventoryAndDropsData.js';

export function createEmptyPouch() {
  return Array.from({ length: INVENTORY_CONFIG.expeditionPouchSlots }, () => null);
}

export function getPouchSummary(pouch = []) {
  const items = [];
  let usedSlots = 0;
  for (let i = 0; i < INVENTORY_CONFIG.expeditionPouchSlots; i++) {
    const slot = pouch[i];
    if (slot && slot.itemId && slot.count > 0) {
      usedSlots += 1;
      items.push({
        slotIndex: i,
        itemId: slot.itemId,
        count: slot.count,
        meta: slot.meta ? { ...slot.meta } : {},
        def: getItemDef(slot.itemId)
      });
    }
  }
  return {
    usedSlots,
    maxSlots: INVENTORY_CONFIG.expeditionPouchSlots,
    isFull: usedSlots >= INVENTORY_CONFIG.expeditionPouchSlots,
    items
  };
}

export function addToPouch(pouch, itemId, qty = 1, meta = {}) {
  const cleanQty = Math.max(0, Math.round(Number(qty) || 0));
  const def = getItemDef(itemId);
  if (!def || cleanQty <= 0 || !Array.isArray(pouch)) {
    return { added: 0, overflow: [] };
  }

  const stackCap = Math.max(1, getPouchStackCap(itemId));
  let remaining = cleanQty;

  // 1. Top off existing compatible stacks
  for (let i = 0; i < INVENTORY_CONFIG.expeditionPouchSlots && remaining > 0; i++) {
    const slot = pouch[i];
    if (!slot || slot.itemId !== itemId || slot.count >= stackCap) continue;
    const space = stackCap - slot.count;
    const take = Math.min(space, remaining);
    slot.count += take;
    remaining -= take;
  }

  // 2. Occupy empty slots up to stackCap
  for (let i = 0; i < INVENTORY_CONFIG.expeditionPouchSlots && remaining > 0; i++) {
    if (pouch[i] !== null && pouch[i] !== undefined) continue;
    const take = Math.min(stackCap, remaining);
    pouch[i] = { itemId, count: take, meta: meta && Object.keys(meta).length ? { ...meta } : {} };
    remaining -= take;
  }

  const overflow = [];
  while (remaining > 0) {
    const chunk = Math.min(stackCap, remaining);
    overflow.push({
      itemId,
      count: chunk,
      meta: meta && Object.keys(meta).length ? { ...meta } : {}
    });
    remaining -= chunk;
  }

  return { added: cleanQty - overflow.reduce((s, o) => s + o.count, 0), overflow };
}

export function replacePouchSlot(pouch, slotIndex, incomingEntry) {
  if (!Array.isArray(pouch) || slotIndex < 0 || slotIndex >= INVENTORY_CONFIG.expeditionPouchSlots) {
    return { ok: false, reason: 'Invalid pouch slot index.' };
  }
  if (!incomingEntry?.itemId || !getItemDef(incomingEntry.itemId)) {
    return { ok: false, reason: 'Unknown incoming item.' };
  }
  const previous = pouch[slotIndex] ? { ...pouch[slotIndex] } : null;
  const cap = getPouchStackCap(incomingEntry.itemId);
  pouch[slotIndex] = {
    itemId: incomingEntry.itemId,
    count: Math.max(1, Math.min(cap, incomingEntry.count || 1)),
    meta: incomingEntry.meta ? { ...incomingEntry.meta } : {}
  };
  return { ok: true, replaced: previous, current: pouch[slotIndex] };
}

export function discardPouchSlot(pouch, slotIndex) {
  if (!Array.isArray(pouch) || slotIndex < 0 || slotIndex >= INVENTORY_CONFIG.expeditionPouchSlots) {
    return { ok: false, removed: null };
  }
  const removed = pouch[slotIndex] ? { ...pouch[slotIndex] } : null;
  pouch[slotIndex] = null;
  return { ok: true, removed };
}

export function migrateConsumableId(id) {
  if (!id) return null;
  const mapped = LEGACY_CONSUMABLE_MIGRATION_MAP[id] || id;
  return CONSUMABLES[mapped] ? mapped : null;
}

export function normalizeBeltSlots(rawSlots = [], str = 0) {
  const cap = getBeltSatchelCapacity(str);
  const maxStack = INVENTORY_CONFIG.maxStackPerBeltSlot;
  const normalized = [];
  for (const entry of rawSlots || []) {
    if (normalized.length >= cap) break;
    const rawId = typeof entry === 'string' ? entry : entry?.id;
    const id = migrateConsumableId(rawId);
    if (!id) continue;
    const rawCount = typeof entry === 'string' ? maxStack : (entry?.count ?? maxStack);
    const count = Math.max(1, Math.min(maxStack, Math.round(Number(rawCount) || maxStack)));
    normalized.push({ id, count });
  }
  return normalized;
}

export function createStarterStash() {
  return {
    cinder_ash: 4,
    amber_resin: 4,
    bile_sac: 4,
    spore_cap: 4,
    coagulant_herb: 2,
    conductive_wire: 4,
    glow_sap: 4,
    caustic_spore: 2,
    hard_light_shard: 2,
    boiler_valve: 2,
    receiver_coil: 2,
    venom_gland: 1,
    turret_ammo_pack: 2,
    barricade_repair_kit: 1,
    coagulant_draught: 2,
    grease_oil_flask: 2,
    cryo_frost_canister: 2,
    adrenaline_injector: 2,
    smoke_steam_bomb: 2,
    soul_tether_crystal: 1
  };
}

export function addToStash(stash, itemId, qty = 1) {
  const cleanQty = Math.max(0, Math.round(Number(qty) || 0));
  if (!stash || !itemId || cleanQty <= 0) return 0;
  stash[itemId] = Math.max(0, Number(stash[itemId] || 0)) + cleanQty;
  return stash[itemId];
}

export function removeFromStash(stash, itemId, qty = 1) {
  const cleanQty = Math.max(0, Math.round(Number(qty) || 0));
  if (!stash || !itemId || cleanQty <= 0) return false;
  const have = Number(stash[itemId] || 0);
  if (have < cleanQty) return false;
  const left = have - cleanQty;
  if (left <= 0) delete stash[itemId];
  else stash[itemId] = left;
  return true;
}

export function getStashEntriesByTab(stash = {}, tabKey = 'all') {
  const list = [];
  for (const [itemId, count] of Object.entries(stash)) {
    if (!count || count <= 0) continue;
    const def = getItemDef(itemId);
    if (!def) continue;
    if (tabKey !== 'all' && def.stashTab !== tabKey) continue;
    list.push({ itemId, count, def });
  }
  return list.sort((a, b) => a.def.name.localeCompare(b.def.name));
}

export function getContainerItemCount(container, itemId) {
  if (!container) return 0;
  if (Array.isArray(container)) {
    let total = 0;
    for (const slot of container) {
      if (slot && slot.itemId === itemId) total += slot.count;
    }
    return total;
  }
  return Math.max(0, Number(container[itemId] || 0));
}

export function consumeFromContainer(container, itemId, qty = 1) {
  let needed = Math.max(0, Math.round(Number(qty) || 0));
  if (needed <= 0) return true;
  if (getContainerItemCount(container, itemId) < needed) return false;

  if (Array.isArray(container)) {
    for (let i = 0; i < container.length && needed > 0; i++) {
      const slot = container[i];
      if (!slot || slot.itemId !== itemId) continue;
      const take = Math.min(slot.count, needed);
      slot.count -= take;
      needed -= take;
      if (slot.count <= 0) container[i] = null;
    }
    return true;
  }

  return removeFromStash(container, itemId, needed);
}

const CATALYST_ITEM_IDS = ['cat_blazing', 'cat_torrential', 'cat_conductive', 'cat_radiant', 'cat_astral'];

export function evaluateRecipeAvailability(recipeId, { container, currencies = {}, unlockedBlueprints = [], useAlt = false, isSafeHaven = false }) {
  const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, reason: 'Unknown recipe.' };
  if (isSafeHaven && !recipe.safeHavenAllowed) {
    return { ok: false, reason: 'Only field recipes may be brewed at a Safe Haven Sanctuary.' };
  }
  if (recipe.requiresBlueprintId && !unlockedBlueprints.includes(recipe.requiresBlueprintId)) {
    const bpDef = getItemDef(recipe.requiresBlueprintId);
    return { ok: false, reason: `Requires ${bpDef?.name || recipe.requiresBlueprintId}.` };
  }

  const aetherCost = recipe.aetherCost || 0;
  if ((currencies.rawAether ?? 0) < aetherCost) {
    return { ok: false, reason: `Requires ${aetherCost} Raw Aether.` };
  }

  let ingList = recipe.ingredients || [];
  let usingAlt = false;
  const hasPrimary = ingList.every((req) => getContainerItemCount(container, req.itemId) >= req.qty);
  if (!hasPrimary && recipe.altIngredients) {
    const hasAlt = recipe.altIngredients.every((req) => getContainerItemCount(container, req.itemId) >= req.qty);
    if (useAlt || hasAlt) {
      ingList = recipe.altIngredients;
      usingAlt = true;
    }
  }
  if (useAlt && recipe.altIngredients) {
    ingList = recipe.altIngredients;
    usingAlt = true;
  }

  for (const req of ingList) {
    const have = getContainerItemCount(container, req.itemId);
    if (have < req.qty) {
      const def = getItemDef(req.itemId);
      return { ok: false, reason: `Need ${req.qty}× ${def?.name || req.itemId} (have ${have}).` };
    }
  }

  let chosenCatalystId = null;
  if (recipe.anyCatalystQty > 0) {
    chosenCatalystId = CATALYST_ITEM_IDS.find((cid) => getContainerItemCount(container, cid) >= recipe.anyCatalystQty) || null;
    if (!chosenCatalystId) {
      return { ok: false, reason: 'Requires 1× Rare Catalyst Core.' };
    }
  }

  return { ok: true, recipe, ingredients: ingList, usingAlt, chosenCatalystId, aetherCost };
}

export function executeCraftRecipe(recipeId, opts = {}) {
  const check = evaluateRecipeAvailability(recipeId, opts);
  if (!check.ok) return check;

  const { container, currencies } = opts;
  for (const req of check.ingredients) {
    consumeFromContainer(container, req.itemId, req.qty);
  }
  if (check.chosenCatalystId) {
    consumeFromContainer(container, check.chosenCatalystId, check.recipe.anyCatalystQty);
  }
  if (check.aetherCost > 0 && currencies) {
    currencies.rawAether = Math.max(0, Number(currencies.rawAether || 0) - check.aetherCost);
  }

  return {
    ok: true,
    outputId: check.recipe.outputId,
    outputQty: check.recipe.outputQty || 1,
    recipe: check.recipe
  };
}

export function extractPouchToStash(pouch, stash, progressionState = null) {
  const bankedItems = [];
  const newUnlocks = { trophies: [], catalysts: [], blueprints: [], signatureWeapons: [] };

  for (let i = 0; i < (pouch?.length || 0); i++) {
    const slot = pouch[i];
    if (!slot || !slot.itemId || slot.count <= 0) continue;
    const def = getItemDef(slot.itemId);
    addToStash(stash, slot.itemId, slot.count);
    bankedItems.push({ itemId: slot.itemId, count: slot.count, name: def?.name || slot.itemId });

    if (progressionState && def) {
      if (def.category === 'trophy_tome' && !progressionState.unlockedTrophies.includes(slot.itemId)) {
        progressionState.unlockedTrophies.push(slot.itemId);
        newUnlocks.trophies.push(slot.itemId);
      } else if (def.category === 'catalyst' && def.catalystId && !progressionState.unlockedCatalysts.includes(def.catalystId)) {
        progressionState.unlockedCatalysts.push(def.catalystId);
        newUnlocks.catalysts.push(def.catalystId);
      } else if (def.category === 'blueprint' && !progressionState.unlockedBlueprints.includes(slot.itemId)) {
        progressionState.unlockedBlueprints.push(slot.itemId);
        newUnlocks.blueprints.push(slot.itemId);
      } else if (def.category === 'signature_weapon' && !progressionState.unlockedSignatureWeapons.includes(slot.itemId)) {
        progressionState.unlockedSignatureWeapons.push(slot.itemId);
        newUnlocks.signatureWeapons.push(slot.itemId);
      }
    }

    pouch[i] = null;
  }

  return { bankedCount: bankedItems.length, items: bankedItems, bankedItems, newUnlocks };
}

export function getOutpostTierMeta(garrisonPoints = 0) {
  let current = OUTPOST_GARRISON_TIERS[0];
  for (const tier of OUTPOST_GARRISON_TIERS) {
    if (garrisonPoints >= tier.minPoints) current = tier;
  }
  return current;
}

export function donateToOutpostChest({ itemId, qty = 1, container, outpost }) {
  const cleanQty = Math.max(1, Math.round(Number(qty) || 1));
  const def = getItemDef(itemId);
  if (!def || !def.outpostBurnValue) {
    return { ok: false, reason: 'This item cannot be burned in the Outpost Ammo Chest.' };
  }
  if (!consumeFromContainer(container, itemId, cleanQty)) {
    return { ok: false, reason: `Not enough ${def.name} to donate.` };
  }

  const pointsAdded = def.outpostBurnValue * cleanQty;
  outpost.garrisonPoints = Number(outpost.garrisonPoints || 0) + pointsAdded;
  outpost.totalDonated = Number(outpost.totalDonated || 0) + cleanQty;

  const tierMeta = getOutpostTierMeta(outpost.garrisonPoints);
  outpost.tier = tierMeta.tier;
  outpost.heatReductionPct = tierMeta.heatReductionPct;
  const baseHeat = Number(outpost.heat ?? 25);
  outpost.heat = Math.max(0, Math.round(baseHeat * (1 - tierMeta.heatReductionPct / 100)));

  return {
    ok: true,
    itemId,
    qty: cleanQty,
    pointsAdded,
    garrisonPoints: outpost.garrisonPoints,
    tier: outpost.tier,
    heatReductionPct: outpost.heatReductionPct,
    heat: outpost.heat
  };
}

const STANDARD_PRESERVED_CATEGORIES = new Set([
  'keystone',
  'signature_weapon',
  'trophy_tome',
  'recovery_relic',
  'weapon_mod',
  'catalyst',
  'blueprint'
]);

export function resolveSquadWipe(pouch = [], extractionMode = 'standard', floorMeta = {}, stash = null, progressionState = null) {
  const mode = extractionMode === 'hardcore' ? 'hardcore' : 'standard';

  if (mode === 'hardcore') {
    const dropped = [];
    for (let i = 0; i < pouch.length; i++) {
      const slot = pouch[i];
      if (slot && slot.itemId && slot.count > 0) {
        dropped.push({ itemId: slot.itemId, count: slot.count, meta: slot.meta ? { ...slot.meta } : {} });
        pouch[i] = null;
      }
    }
    const salvageMarker = dropped.length > 0
      ? {
          id: `salvage_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
          wave: floorMeta.wave ?? 1,
          roomType: floorMeta.roomType || 'dungeon_floor',
          factionId: floorMeta.factionId || 'magitech_ai',
          createdAt: Date.now(),
          items: dropped
        }
      : null;
    return {
      mode: 'hardcore',
      lostItems: dropped,
      preservedItems: [],
      salvageMarker,
      rescueCost: { gold: 0, rawAether: 0 }
    };
  }

  // Standard / Checkpoint Mode: lose 50% of unbanked common reagents/munitions/consumables; keep Keystones & Boss drops
  const lostItems = [];
  const preservedItems = [];
  for (let i = 0; i < pouch.length; i++) {
    const slot = pouch[i];
    if (!slot || !slot.itemId || slot.count <= 0) continue;
    const def = getItemDef(slot.itemId);
    if (def && STANDARD_PRESERVED_CATEGORIES.has(def.category)) {
      preservedItems.push({ itemId: slot.itemId, count: slot.count, name: def.name });
      continue;
    }
    const lostCount = Math.max(1, Math.ceil(slot.count * 0.5));
    const keptCount = slot.count - lostCount;
    lostItems.push({ itemId: slot.itemId, count: lostCount, name: def?.name || slot.itemId });
    if (keptCount > 0) {
      slot.count = keptCount;
      preservedItems.push({ itemId: slot.itemId, count: keptCount, name: def?.name || slot.itemId });
    } else {
      pouch[i] = null;
    }
  }

  if (stash) {
    extractPouchToStash(pouch, stash, progressionState);
  }

  return {
    mode: 'standard',
    lostItems,
    preservedItems,
    salvageMarker: null,
    rescueCost: { gold: 30, rawAether: 5 }
  };
}

export { ITEM_CATALOG };
