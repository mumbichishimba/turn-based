import { RADIANT_CLASS_KEYS, UNIT_BLUEPRINTS } from './units.js';
import {
  WEAPON_TIERS,
  CATALYSTS,
  OFF_HANDS,
  ARMOR_RIGS,
  TROPHY_TOMES,
  CONSUMABLES,
  WEAPON_MODS,
  BOSS_SIGNATURE_WEAPONS,
  DEFAULT_LOADOUT_BY_CLASS,
  getWeaponTheme
} from './equipment.js';
import {
  getActiveBreakpoints,
  evaluateSoftStatFloor,
  getBeltSatchelCapacity,
  getRankMasteryBonuses,
  canEquipOffHand
} from './breakpoints.js';
import {
  INVENTORY_CONFIG,
  CRAFTING_BLUEPRINTS,
  isMagicCapableClass,
  getItemDef
} from './inventoryAndDropsData.js';
import {
  createStarterStash,
  normalizeBeltSlots,
  addToStash,
  removeFromStash,
  getStashEntriesByTab,
  executeCraftRecipe,
  extractPouchToStash,
  donateToOutpostChest,
  resolveSquadWipe,
  addToPouch
} from './inventoryManager.js';

export const GUILD_RANKS = Object.freeze([
  { rank: 1, title: 'Initiate', xpRequired: 0, cumulativePoints: 0, unlock: 'Basic Attacks + Weapon Art I' },
  { rank: 2, title: 'Operative', xpRequired: 100, cumulativePoints: 2, unlock: 'Weapon Art II Unlocked (+2 Attr Pts)' },
  { rank: 3, title: 'Vanguard', xpRequired: 250, cumulativePoints: 4, unlock: 'Weapon Art III Unlocked (+2 Attr Pts)' },
  { rank: 4, title: 'Warden', xpRequired: 450, cumulativePoints: 7, unlock: 'Reaction Upgrade (+10% Overwatch Aim · +3 Pts)' },
  { rank: 5, title: 'Magister', xpRequired: 700, cumulativePoints: 10, unlock: 'Weapon Art IV Signature Unlocked (+3 Pts)' },
  { rank: 6, title: 'Exemplar', xpRequired: 1000, cumulativePoints: 14, unlock: 'Master Art (+15% Skill Power · +4 Pts)' },
  { rank: 7, title: 'Paragon', xpRequired: 1400, cumulativePoints: 18, unlock: 'Paragon Capstone (-1 Signature CD, +1 Poise · +4 Pts)' }
]);

export const CLASS_RECOMMENDED_BUILDS = Object.freeze({
  knight: Object.freeze({
    summary: 'Paladin Endgame Target: 7 STR / 3 DEX / 1 INT / 7 FAI',
    order: [
      'str', 'str', 'fai', 'str', 'fai', 'fai', 'str', 'str',
      'fai', 'fai', 'str', 'str', 'fai', 'fai', 'dex', 'dex', 'dex', 'int'
    ]
  }),
  pyromancer: Object.freeze({
    summary: 'Pyromancer Endgame Target: 1 STR / 3 DEX / 7 INT / 7 FAI',
    order: [
      'int', 'int', 'fai', 'int', 'fai', 'fai', 'int', 'int',
      'fai', 'int', 'int', 'fai', 'fai', 'fai', 'dex', 'dex', 'dex', 'str'
    ]
  }),
  stormcaller: Object.freeze({
    summary: 'Tempest Caller Endgame Target: 1 STR / 5 DEX / 7 INT / 5 FAI',
    order: [
      'int', 'int', 'dex', 'int', 'dex', 'int', 'int', 'dex',
      'fai', 'fai', 'int', 'fai', 'dex', 'dex', 'fai', 'fai', 'int', 'str'
    ]
  }),
  lithomancer: Object.freeze({
    summary: 'Lithomancer Endgame Target: 7 STR / 1 DEX / 5 INT / 5 FAI',
    order: [
      'str', 'str', 'int', 'str', 'int', 'int', 'str', 'str',
      'fai', 'fai', 'str', 'str', 'fai', 'int', 'int', 'fai', 'fai', 'dex'
    ]
  }),
  illusionist: Object.freeze({
    summary: 'Illusionist Endgame Target: 1 STR / 5 DEX / 7 INT / 5 FAI',
    order: [
      'int', 'int', 'dex', 'int', 'fai', 'int', 'int', 'dex',
      'dex', 'fai', 'fai', 'int', 'int', 'dex', 'dex', 'fai', 'fai', 'str'
    ]
  }),
  ranger: Object.freeze({
    summary: 'Pathfinder Endgame Target: 3 STR / 7 DEX / 3 INT / 5 FAI',
    order: [
      'dex', 'dex', 'dex', 'str', 'dex', 'dex', 'str', 'str',
      'fai', 'dex', 'dex', 'fai', 'fai', 'int', 'int', 'int', 'fai', 'fai'
    ]
  })
});

export const PROGRESSION_STORAGE_KEY = 'aether_fracture_campaign_v1';
export const RESPEC_COST = Object.freeze({ gold: 25, rawAether: 5 });

export function getRankForXp(xp = 0) {
  const cleanXp = Math.max(0, Number(xp) || 0);
  let current = 1;
  for (const row of GUILD_RANKS) {
    if (cleanXp >= row.xpRequired) current = row.rank;
  }
  return current;
}

export function getNextRankMeta(rank = 1) {
  return GUILD_RANKS.find((r) => r.rank === rank + 1) || null;
}

function createInitialState() {
  const operatives = {};
  const forgedTiers = {};

  for (const classKey of RADIANT_CLASS_KEYS) {
    const def = DEFAULT_LOADOUT_BY_CLASS[classKey] || DEFAULT_LOADOUT_BY_CLASS.knight;
    forgedTiers[def.themeId] = 1;
    const beltSlots = normalizeBeltSlots(def.consumables || [], 0);
    operatives[classKey] = {
      classKey,
      name: UNIT_BLUEPRINTS[classKey]?.name || classKey,
      xp: 0,
      rank: 1,
      attributes: { str: 0, dex: 0, int: 0, fai: 0 },
      loadout: {
        themeId: def.themeId,
        tier: 1,
        catalystId: null,
        weaponModId: null,
        signatureWeaponId: null,
        offHandId: def.offHandId || 'none',
        armorId: def.armorId || 'medium_carapace',
        trophyId: null,
        beltSlots,
        consumables: beltSlots.map((s) => s.id)
      }
    };
  }

  return {
    version: 2,
    activeSquad: ['knight', 'pyromancer', 'stormcaller', 'ranger'],
    currencies: {
      gold: 120,
      rawAether: 35,
      precursorAlloys: 2
    },
    forgedTiers,
    unlockedCatalysts: ['blazing', 'radiant'],
    unlockedTrophies: [],
    unlockedBlueprints: [],
    unlockedSignatureWeapons: [],
    stash: createStarterStash(),
    outpost: {
      garrisonPoints: 0,
      tier: 1,
      heatReductionPct: 0,
      heat: 25,
      totalDonated: 0
    },
    salvageMarkers: [],
    infirmaryTrauma: {},
    missionsCompleted: 0,
    missionsAttempted: 0,
    operatives
  };
}

export class CampaignProgression {
  constructor(storage = undefined) {
    this.storage = storage !== undefined
      ? storage
      : (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    this.state = createInitialState();
    this.load();
  }

  load() {
    if (!this.storage || typeof this.storage.getItem !== 'function') return;
    try {
      const raw = this.storage.getItem(PROGRESSION_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      const base = createInitialState();
      this.state = {
        ...base,
        ...parsed,
        version: 2,
        currencies: { ...base.currencies, ...(parsed.currencies || {}) },
        forgedTiers: { ...base.forgedTiers, ...(parsed.forgedTiers || {}) },
        unlockedCatalysts: Array.isArray(parsed.unlockedCatalysts)
          ? [...new Set(parsed.unlockedCatalysts)]
          : base.unlockedCatalysts,
        unlockedTrophies: Array.isArray(parsed.unlockedTrophies)
          ? [...new Set(parsed.unlockedTrophies)]
          : base.unlockedTrophies,
        unlockedBlueprints: Array.isArray(parsed.unlockedBlueprints)
          ? [...new Set(parsed.unlockedBlueprints)]
          : base.unlockedBlueprints,
        unlockedSignatureWeapons: Array.isArray(parsed.unlockedSignatureWeapons)
          ? [...new Set(parsed.unlockedSignatureWeapons)]
          : base.unlockedSignatureWeapons,
        stash: parsed.stash && typeof parsed.stash === 'object' ? { ...parsed.stash } : base.stash,
        outpost: { ...base.outpost, ...(parsed.outpost || {}) },
        salvageMarkers: Array.isArray(parsed.salvageMarkers) ? [...parsed.salvageMarkers] : [],
        infirmaryTrauma: parsed.infirmaryTrauma && typeof parsed.infirmaryTrauma === 'object'
          ? { ...parsed.infirmaryTrauma }
          : {},
        activeSquad: Array.isArray(parsed.activeSquad) && parsed.activeSquad.length === 4
          ? parsed.activeSquad.filter((k) => RADIANT_CLASS_KEYS.includes(k))
          : base.activeSquad,
        operatives: { ...base.operatives }
      };

      for (const classKey of RADIANT_CLASS_KEYS) {
        const savedOp = parsed.operatives?.[classKey];
        if (savedOp) {
          const attrs = { ...base.operatives[classKey].attributes, ...(savedOp.attributes || {}) };
          const rawBelt = savedOp.loadout?.beltSlots || savedOp.loadout?.consumables || base.operatives[classKey].loadout.beltSlots;
          const beltSlots = normalizeBeltSlots(rawBelt, attrs.str);
          this.state.operatives[classKey] = {
            ...base.operatives[classKey],
            ...savedOp,
            rank: getRankForXp(savedOp.xp ?? 0),
            attributes: attrs,
            loadout: {
              ...base.operatives[classKey].loadout,
              ...(savedOp.loadout || {}),
              weaponModId: WEAPON_MODS[savedOp.loadout?.weaponModId] ? savedOp.loadout.weaponModId : null,
              signatureWeaponId: BOSS_SIGNATURE_WEAPONS[savedOp.loadout?.signatureWeaponId]
                ? savedOp.loadout.signatureWeaponId
                : null,
              beltSlots,
              consumables: beltSlots.map((s) => s.id)
            }
          };
        }
      }
      if (this.state.activeSquad.length !== 4) {
        this.state.activeSquad = [...base.activeSquad];
      }
    } catch {
      this.state = createInitialState();
    }
  }

  save() {
    if (!this.storage || typeof this.storage.setItem !== 'function') return;
    try {
      this.storage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota / restricted environment errors
    }
  }

  resetCampaign() {
    this.state = createInitialState();
    if (this.storage && typeof this.storage.removeItem === 'function') {
      try {
        this.storage.removeItem(PROGRESSION_STORAGE_KEY);
      } catch {
        // Ignore storage error
      }
    }
    this.save();
    return this.state;
  }

  getActiveSquadKeys() {
    return [...this.state.activeSquad];
  }

  getReserveKeys() {
    const active = new Set(this.state.activeSquad);
    return RADIANT_CLASS_KEYS.filter((k) => !active.has(k));
  }

  setActiveSquad(keysArray = []) {
    const unique = [...new Set(keysArray)].filter((k) => RADIANT_CLASS_KEYS.includes(k));
    if (unique.length !== 4) {
      return { ok: false, reason: 'Active squad must contain exactly 4 distinct operatives.' };
    }
    this.state.activeSquad = unique;
    this.save();
    return { ok: true, activeSquad: unique };
  }

  toggleSquadMember(classKey) {
    if (!RADIANT_CLASS_KEYS.includes(classKey)) return { ok: false, reason: 'Unknown class' };
    const idx = this.state.activeSquad.indexOf(classKey);
    if (idx !== -1) {
      return { ok: false, reason: 'Select a benched operative to swap into a slot of 4.' };
    }
    const next = [...this.state.activeSquad];
    next[next.length - 1] = classKey;
    return this.setActiveSquad(next);
  }

  getOperative(classKey) {
    return this.state.operatives[classKey] || null;
  }

  getAllOperatives() {
    return RADIANT_CLASS_KEYS.map((k) => this.state.operatives[k]);
  }

  getCurrencies() {
    return { ...this.state.currencies };
  }

  getForgedTier(themeId) {
    return Math.max(1, Math.min(5, this.state.forgedTiers[themeId] || 1));
  }

  getSpentPoints(classKey) {
    const op = this.getOperative(classKey);
    if (!op) return 0;
    const a = op.attributes;
    return Number(a.str || 0) + Number(a.dex || 0) + Number(a.int || 0) + Number(a.fai || 0);
  }

  getTotalPointsForRank(rank = 1) {
    return GUILD_RANKS.find((r) => r.rank === rank)?.cumulativePoints ?? 0;
  }

  getUnspentPoints(classKey) {
    const op = this.getOperative(classKey);
    if (!op) return 0;
    return Math.max(0, this.getTotalPointsForRank(op.rank) - this.getSpentPoints(classKey));
  }

  allocateAttribute(classKey, statKey, amount = 1) {
    const op = this.getOperative(classKey);
    if (!op || !['str', 'dex', 'int', 'fai'].includes(statKey)) {
      return { ok: false, reason: 'Invalid operative or stat key.' };
    }
    const delta = Math.round(Number(amount) || 0);
    if (delta <= 0) return { ok: false, reason: 'Allocation delta must be positive.' };
    const unspent = this.getUnspentPoints(classKey);
    if (delta > unspent) return { ok: false, reason: 'Not enough unspent Attribute Points.' };
    const nextVal = Number(op.attributes[statKey] || 0) + delta;
    if (nextVal > 12) return { ok: false, reason: 'Attribute cap (12) reached.' };
    op.attributes[statKey] = nextVal;
    this._sanitizeConsumables(op);
    this.save();
    return { ok: true, attributes: { ...op.attributes }, unspent: this.getUnspentPoints(classKey) };
  }

  autoAssignBuild(classKey) {
    const op = this.getOperative(classKey);
    const build = CLASS_RECOMMENDED_BUILDS[classKey];
    if (!op || !build) return { ok: false, reason: 'No recommended build for class.' };
    let unspent = this.getUnspentPoints(classKey);
    if (unspent <= 0) return { ok: false, reason: 'No unspent Attribute Points.' };

    // Count how many points each stat is missing from its recommended rank distribution
    const totalGoal = this.getTotalPointsForRank(op.rank);
    const targetByRank = { str: 0, dex: 0, int: 0, fai: 0 };
    for (let i = 0; i < Math.min(totalGoal, build.order.length); i++) {
      targetByRank[build.order[i]] += 1;
    }

    for (const stat of ['str', 'dex', 'int', 'fai']) {
      while (unspent > 0 && op.attributes[stat] < targetByRank[stat] && op.attributes[stat] < 12) {
        op.attributes[stat] += 1;
        unspent -= 1;
      }
    }

    // If user already spent differently earlier, assign remaining points by build order preference
    let cursor = 0;
    while (unspent > 0 && cursor < 64) {
      const stat = build.order[cursor % build.order.length];
      if (op.attributes[stat] < 12) {
        op.attributes[stat] += 1;
        unspent -= 1;
      }
      cursor += 1;
    }

    this._sanitizeConsumables(op);
    this.save();
    return { ok: true, attributes: { ...op.attributes }, unspent: this.getUnspentPoints(classKey) };
  }

  respecOperative(classKey) {
    const op = this.getOperative(classKey);
    if (!op) return { ok: false, reason: 'Unknown operative.' };
    const spent = this.getSpentPoints(classKey);
    if (spent <= 0) return { ok: false, reason: 'No allocated attributes to reset.' };
    if (this.state.currencies.gold < RESPEC_COST.gold || this.state.currencies.rawAether < RESPEC_COST.rawAether) {
      return { ok: false, reason: `Requires ${RESPEC_COST.gold} Gold + ${RESPEC_COST.rawAether} Raw Aether.` };
    }
    this.state.currencies.gold -= RESPEC_COST.gold;
    this.state.currencies.rawAether -= RESPEC_COST.rawAether;
    op.attributes = { str: 0, dex: 0, int: 0, fai: 0 };
    const theme = getWeaponTheme(op.loadout.themeId, classKey);
    if (!canEquipOffHand(theme, op.attributes)) {
      op.loadout.offHandId = 'none';
    }
    this._sanitizeConsumables(op);
    this.save();
    return { ok: true, unspent: this.getUnspentPoints(classKey), currencies: this.getCurrencies() };
  }

  forgeWeaponTier(themeId) {
    const theme = getWeaponTheme(themeId);
    if (!theme || theme.id !== themeId) return { ok: false, reason: 'Unknown weapon kit.' };
    const curTier = this.getForgedTier(themeId);
    if (curTier >= 5) return { ok: false, reason: 'Weapon kit already at Primordial Tier V.' };
    const nextTier = curTier + 1;
    const cost = WEAPON_TIERS[nextTier];
    const c = this.state.currencies;
    if (c.gold < cost.goldCost || c.rawAether < cost.aetherCost || c.precursorAlloys < cost.alloyCost) {
      return {
        ok: false,
        reason: `Need ${cost.alloyCost} Alloys, ${cost.aetherCost} Aether, ${cost.goldCost} Gold.`
      };
    }
    c.gold -= cost.goldCost;
    c.rawAether -= cost.aetherCost;
    c.precursorAlloys -= cost.alloyCost;
    this.state.forgedTiers[themeId] = nextTier;
    const op = this.getOperative(theme.classKey);
    if (op && op.loadout.themeId === themeId) {
      op.loadout.tier = nextTier;
    }
    this.save();
    return { ok: true, themeId, newTier: nextTier, currencies: this.getCurrencies() };
  }

  researchCatalyst(catalystId) {
    if (!CATALYSTS[catalystId]) return { ok: false, reason: 'Unknown catalyst.' };
    if (this.state.unlockedCatalysts.includes(catalystId)) {
      return { ok: true, alreadyUnlocked: true };
    }
    const aetherCost = 15;
    if (this.state.currencies.rawAether < aetherCost) {
      return { ok: false, reason: `Need ${aetherCost} Raw Aether to synthesize Catalyst.` };
    }
    this.state.currencies.rawAether -= aetherCost;
    this.state.unlockedCatalysts.push(catalystId);
    this.save();
    return { ok: true, unlockedCatalysts: [...this.state.unlockedCatalysts], currencies: this.getCurrencies() };
  }

  unlockTrophy(trophyId) {
    if (!TROPHY_TOMES[trophyId]) return { ok: false, reason: 'Unknown Boss Soul Tome.' };
    if (this.state.unlockedTrophies.includes(trophyId)) return { ok: true, alreadyUnlocked: true };
    this.state.unlockedTrophies.push(trophyId);
    this.save();
    return { ok: true, unlockedTrophies: [...this.state.unlockedTrophies] };
  }

  synthesizeTrophy(trophyId) {
    if (!TROPHY_TOMES[trophyId]) return { ok: false, reason: 'Unknown Boss Soul Tome.' };
    if (this.state.unlockedTrophies.includes(trophyId)) return { ok: true, alreadyUnlocked: true };
    const aetherCost = 35;
    if (this.state.currencies.rawAether < aetherCost) {
      return { ok: false, reason: `Requires ${aetherCost} Raw Aether (or defeat the corresponding Elite/Boss).` };
    }
    this.state.currencies.rawAether -= aetherCost;
    this.state.unlockedTrophies.push(trophyId);
    this.save();
    return { ok: true, unlockedTrophies: [...this.state.unlockedTrophies], currencies: this.getCurrencies() };
  }

  equipLoadout(classKey, patch = {}) {
    const op = this.getOperative(classKey);
    if (!op) return { ok: false, reason: 'Unknown operative.' };

    const next = { ...op.loadout };
    if (patch.themeId !== undefined) {
      const theme = getWeaponTheme(patch.themeId, classKey);
      if (theme.classKey !== classKey) return { ok: false, reason: 'Weapon kit belongs to another class.' };
      next.themeId = theme.id;
      const forged = this.getForgedTier(theme.id);
      next.tier = Math.min(forged, Math.max(1, patch.tier ?? forged));
      if (!canEquipOffHand(theme, op.attributes)) {
        next.offHandId = 'none';
      }
    }

    if (patch.tier !== undefined) {
      const forged = this.getForgedTier(next.themeId);
      next.tier = Math.max(1, Math.min(forged, Number(patch.tier) || 1));
    }

    if (patch.catalystId !== undefined) {
      if (patch.catalystId === null || patch.catalystId === '') {
        next.catalystId = null;
      } else if (WEAPON_TIERS[next.tier].catalystSockets <= 0) {
        return { ok: false, reason: 'Requires Tier III+ Void-Forged Ceramic or higher to socket a Catalyst.' };
      } else if (!this.state.unlockedCatalysts.includes(patch.catalystId)) {
        return { ok: false, reason: 'Catalyst not researched yet.' };
      } else {
        next.catalystId = patch.catalystId;
      }
    }
    if (WEAPON_TIERS[next.tier].catalystSockets <= 0) {
      next.catalystId = null;
    }

    if (patch.weaponModId !== undefined) {
      const prevModId = next.weaponModId || null;
      const desiredModId = patch.weaponModId || null;
      if (desiredModId !== prevModId) {
        if (desiredModId) {
          if (!WEAPON_MODS[desiredModId]) return { ok: false, reason: 'Unknown Weapon Mod.' };
          if (!removeFromStash(this.state.stash, desiredModId, 1)) {
            return { ok: false, reason: 'Weapon Mod not available in Hub Stash.' };
          }
        }
        if (prevModId && WEAPON_MODS[prevModId]) {
          addToStash(this.state.stash, prevModId, 1);
        }
        next.weaponModId = desiredModId;
      }
    }

    if (patch.signatureWeaponId !== undefined) {
      if (!patch.signatureWeaponId) {
        next.signatureWeaponId = null;
      } else if (!BOSS_SIGNATURE_WEAPONS[patch.signatureWeaponId]) {
        return { ok: false, reason: 'Unknown Boss Signature Weapon.' };
      } else if (!this.state.unlockedSignatureWeapons.includes(patch.signatureWeaponId)) {
        return { ok: false, reason: 'Boss Signature Weapon not unlocked yet.' };
      } else {
        next.signatureWeaponId = patch.signatureWeaponId;
      }
    }

    if (patch.offHandId !== undefined) {
      const theme = getWeaponTheme(next.themeId, classKey);
      if (patch.offHandId !== 'none' && !OFF_HANDS[patch.offHandId]) {
        return { ok: false, reason: 'Unknown Off-Hand Module.' };
      }
      if (patch.offHandId !== 'none' && !canEquipOffHand(theme, op.attributes)) {
        return { ok: false, reason: 'Two-Handed kit requires STR 7 (Titan\'s Frame) to pair with an Off-Hand.' };
      }
      next.offHandId = patch.offHandId;
    }

    if (patch.armorId !== undefined) {
      if (!ARMOR_RIGS[patch.armorId]) return { ok: false, reason: 'Unknown Armor Rig.' };
      next.armorId = patch.armorId;
    }

    if (patch.trophyId !== undefined) {
      if (!patch.trophyId) {
        next.trophyId = null;
      } else if (!this.state.unlockedTrophies.includes(patch.trophyId)) {
        return { ok: false, reason: 'Trophy Tome not unlocked yet.' };
      } else {
        next.trophyId = patch.trophyId;
      }
    }

    if (Array.isArray(patch.beltSlots)) {
      next.beltSlots = normalizeBeltSlots(patch.beltSlots, op.attributes.str);
      next.consumables = next.beltSlots.map((s) => s.id);
    } else if (Array.isArray(patch.consumables)) {
      next.beltSlots = normalizeBeltSlots(patch.consumables, op.attributes.str);
      next.consumables = next.beltSlots.map((s) => s.id);
    }

    op.loadout = next;
    this._sanitizeConsumables(op);
    this.save();
    return { ok: true, loadout: { ...op.loadout, beltSlots: op.loadout.beltSlots.map((s) => ({ ...s })) } };
  }

  _sanitizeConsumables(op) {
    const beltSlots = normalizeBeltSlots(op.loadout.beltSlots || op.loadout.consumables || [], op.attributes.str);
    op.loadout.beltSlots = beltSlots;
    op.loadout.consumables = beltSlots.map((s) => s.id);
  }

  getStashTab(tabKey = 'all') {
    return getStashEntriesByTab(this.state.stash, tabKey);
  }

  getStashCount(itemId) {
    return Math.max(0, Number(this.state.stash?.[itemId] || 0));
  }

  unlockSignatureWeapon(sigId) {
    if (!BOSS_SIGNATURE_WEAPONS[sigId]) return { ok: false, reason: 'Unknown Signature Weapon.' };
    if (!this.state.unlockedSignatureWeapons.includes(sigId)) {
      this.state.unlockedSignatureWeapons.push(sigId);
      this.save();
    }
    return { ok: true, unlockedSignatureWeapons: [...this.state.unlockedSignatureWeapons] };
  }

  unlockBlueprint(bpId) {
    if (!CRAFTING_BLUEPRINTS[bpId]) return { ok: false, reason: 'Unknown Blueprint.' };
    if (!this.state.unlockedBlueprints.includes(bpId)) {
      this.state.unlockedBlueprints.push(bpId);
      this.save();
    }
    return { ok: true, unlockedBlueprints: [...this.state.unlockedBlueprints] };
  }

  craftRecipe(recipeId, { targetClassKey = null, useAlt = false, pouch = null, isSafeHaven = false } = {}) {
    const container = isSafeHaven && pouch ? pouch : this.state.stash;
    const res = executeCraftRecipe(recipeId, {
      container,
      currencies: this.state.currencies,
      unlockedBlueprints: this.state.unlockedBlueprints,
      useAlt,
      isSafeHaven
    });
    if (!res.ok) return res;

    let placedOnBelt = false;
    const outputDef = getItemDef(res.outputId);
    if (targetClassKey && CONSUMABLES[res.outputId]) {
      const op = this.getOperative(targetClassKey);
      if (op) {
        const cap = getBeltSatchelCapacity(op.attributes.str);
        const maxStack = INVENTORY_CONFIG.maxStackPerBeltSlot;
        const slots = normalizeBeltSlots(op.loadout.beltSlots || [], op.attributes.str);
        const existing = slots.find((s) => s.id === res.outputId && s.count < maxStack);
        if (existing) {
          existing.count = Math.min(maxStack, existing.count + res.outputQty);
          placedOnBelt = true;
        } else if (slots.length < cap) {
          slots.push({ id: res.outputId, count: Math.min(maxStack, res.outputQty) });
          placedOnBelt = true;
        }
        if (placedOnBelt) {
          op.loadout.beltSlots = slots;
          op.loadout.consumables = slots.map((s) => s.id);
        }
      }
    }

    if (!placedOnBelt) {
      if (isSafeHaven && pouch) {
        addToPouch(pouch, res.outputId, res.outputQty);
      } else {
        addToStash(this.state.stash, res.outputId, res.outputQty);
      }
    }

    if (!isSafeHaven && outputDef?.category === 'signature_weapon') {
      this.unlockSignatureWeapon(res.outputId);
    }

    this.save();
    return { ...res, placedOnBelt, currencies: this.getCurrencies() };
  }

  refillOperativeBeltFromStash(classKey) {
    const op = this.getOperative(classKey);
    if (!op) return { ok: false, reason: 'Unknown operative.' };
    const maxStack = INVENTORY_CONFIG.maxStackPerBeltSlot;
    const slots = normalizeBeltSlots(op.loadout.beltSlots || op.loadout.consumables || [], op.attributes.str);
    let refilled = 0;

    for (const slot of slots) {
      while (slot.count < maxStack && removeFromStash(this.state.stash, slot.id, 1)) {
        slot.count += 1;
        refilled += 1;
      }
    }

    op.loadout.beltSlots = slots;
    op.loadout.consumables = slots.map((s) => s.id);
    this.save();
    return { ok: true, refilled, beltSlots: slots.map((s) => ({ ...s })) };
  }

  bankExpeditionPouch(pouch) {
    const res = extractPouchToStash(pouch, this.state.stash, this.state);
    this.save();
    return res;
  }

  donateToOutpost(itemId, qty = 1, sourcePouch = null) {
    const container = sourcePouch || this.state.stash;
    const res = donateToOutpostChest({
      itemId,
      qty,
      container,
      outpost: this.state.outpost
    });
    if (res.ok) this.save();
    return res;
  }

  applySquadWipe(pouch, extractionMode = 'standard', floorMeta = {}) {
    const res = resolveSquadWipe(pouch, extractionMode, floorMeta, this.state.stash, this.state);
    if (res.mode === 'standard' && res.rescueCost) {
      this.state.currencies.gold = Math.max(0, this.state.currencies.gold - res.rescueCost.gold);
      this.state.currencies.rawAether = Math.max(0, this.state.currencies.rawAether - res.rescueCost.rawAether);
    } else if (res.mode === 'hardcore' && res.salvageMarker) {
      this.state.salvageMarkers.push(res.salvageMarker);
    }
    this.save();
    return res;
  }

  reclaimSalvageMarker(markerId, pouch) {
    const idx = this.state.salvageMarkers.findIndex((m) => m.id === markerId);
    if (idx < 0) return { ok: false, reason: 'Salvage marker not found.' };
    const [marker] = this.state.salvageMarkers.splice(idx, 1);
    const overflow = [];
    for (const entry of marker.items || []) {
      const addRes = addToPouch(pouch, entry.itemId, entry.count, entry.meta || {});
      overflow.push(...addRes.overflow);
    }
    this.save();
    return { ok: true, reclaimed: marker.items || [], overflow };
  }

  awardMissionRewards({ victory = false, turnsTaken = 6, alliesDowned = 0, enemiesKilled = 0, bossesDefeated = [] } = {}) {
    this.state.missionsAttempted += 1;
    if (victory) this.state.missionsCompleted += 1;

    // Execution Bonus (10% to 25%) based on clean tactics & turn efficiency
    let executionBonusPct = 0;
    if (victory) {
      executionBonusPct = 10;
      if (alliesDowned === 0) executionBonusPct += 8;
      if (turnsTaken <= 10) executionBonusPct += 7;
    } else if (enemiesKilled >= 2) {
      executionBonusPct = 10;
    }

    const baseXp = victory ? 120 : 50; // No XP Loss on Defeat
    const xpWithBonus = Math.round(baseXp * (1 + executionBonusPct / 100));

    const minActiveRank = Math.min(
      ...this.state.activeSquad.map((k) => this.state.operatives[k]?.rank ?? 1)
    );
    const activeSet = new Set(this.state.activeSquad);
    const perOperative = [];

    for (const classKey of RADIANT_CLASS_KEYS) {
      const op = this.state.operatives[classKey];
      const prevRank = op.rank;
      const isReserve = !activeSet.has(classKey);
      const catchUpApplied = isReserve || op.rank < (minActiveRank - 1);
      const earnedXp = catchUpApplied ? Math.round(xpWithBonus * 1.5) : xpWithBonus;

      op.xp += earnedXp;
      op.rank = getRankForXp(op.xp);
      perOperative.push({
        classKey,
        name: op.name,
        isReserve,
        catchUpApplied,
        earnedXp,
        prevRank,
        newRank: op.rank,
        rankedUp: op.rank > prevRank,
        totalXp: op.xp,
        unspentPoints: this.getUnspentPoints(classKey)
      });
    }

    const goldEarned = victory ? 90 + enemiesKilled * 8 : 30 + enemiesKilled * 5;
    const aetherEarned = victory ? 25 + enemiesKilled * 3 : 10;
    const alloysEarned = victory ? 2 + (bossesDefeated.length > 0 ? 1 : 0) : (enemiesKilled >= 2 ? 1 : 0);

    this.state.currencies.gold += goldEarned;
    this.state.currencies.rawAether += aetherEarned;
    this.state.currencies.precursorAlloys += alloysEarned;

    const unlockedTrophyDrops = [];
    const bossTrophyMap = {
      archon_vessel: 'trophy_archon_singularity',
      striker_shell: 'trophy_gorgon_magma',
      aether_fusilier: 'trophy_fulgurite_storm'
    };
    if (victory) {
      for (const arch of bossesDefeated) {
        const dropId = bossTrophyMap[arch];
        if (dropId && !this.state.unlockedTrophies.includes(dropId)) {
          this.state.unlockedTrophies.push(dropId);
          unlockedTrophyDrops.push(dropId);
        }
      }
      if (unlockedTrophyDrops.length === 0 && !this.state.unlockedTrophies.includes('trophy_archon_singularity') && this.state.missionsCompleted >= 1) {
        this.state.unlockedTrophies.push('trophy_archon_singularity');
        unlockedTrophyDrops.push('trophy_archon_singularity');
      }
    }

    this.save();
    return {
      victory,
      executionBonusPct,
      goldEarned,
      aetherEarned,
      alloysEarned,
      unlockedTrophyDrops,
      perOperative,
      currencies: this.getCurrencies()
    };
  }

  getOperativeCombatProfile(classKey) {
    const op = this.getOperative(classKey);
    if (!op) return null;
    const theme = getWeaponTheme(op.loadout.themeId, classKey);
    const tier = Math.max(1, Math.min(5, op.loadout.tier || 1));
    const catalyst = op.loadout.catalystId ? (CATALYSTS[op.loadout.catalystId] || null) : null;
    const weaponMod = op.loadout.weaponModId ? (WEAPON_MODS[op.loadout.weaponModId] || null) : null;
    const signatureWeapon = op.loadout.signatureWeaponId
      ? (BOSS_SIGNATURE_WEAPONS[op.loadout.signatureWeaponId] || null)
      : null;
    const offHand = OFF_HANDS[op.loadout.offHandId] || OFF_HANDS.none;
    const armorRig = ARMOR_RIGS[op.loadout.armorId] || ARMOR_RIGS.medium_carapace;
    const trophy = op.loadout.trophyId ? (TROPHY_TOMES[op.loadout.trophyId] || null) : null;
    const activeBreakpoints = getActiveBreakpoints(op.attributes);
    const softFloor = evaluateSoftStatFloor(op.attributes, theme, tier);
    const rankMastery = getRankMasteryBonuses(op.rank);
    const satchelCapacity = getBeltSatchelCapacity(op.attributes.str);
    const beltSlots = normalizeBeltSlots(op.loadout.beltSlots || op.loadout.consumables || [], op.attributes.str);

    return {
      classKey,
      name: op.name,
      isMagicCapable: UNIT_BLUEPRINTS[classKey]?.isMagicCapable ?? isMagicCapableClass(classKey),
      xp: op.xp,
      rank: op.rank,
      attributes: { ...op.attributes },
      activeBreakpoints,
      softFloor,
      rankMastery,
      satchelCapacity,
      loadout: {
        theme,
        tier,
        tierData: WEAPON_TIERS[tier],
        catalyst,
        weaponMod,
        signatureWeapon,
        offHand: canEquipOffHand(theme, op.attributes) ? offHand : OFF_HANDS.none,
        armorRig,
        trophy,
        beltSlots,
        consumables: beltSlots.map((s) => s.id)
      }
    };
  }
}
