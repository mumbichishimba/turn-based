import { Faction, RADIANT_CLASS_KEYS, UNIT_BLUEPRINTS, DUMMY_BLUEPRINTS } from '../data/units.js';
import { BASIC_ATTACKS } from '../data/basicAttacks.js';
import { StatusType } from '../data/statuses.js';
import { CoverType } from '../battle/gridManager.js';
import { calculateAttackPreview } from '../battle/damageCalculator.js';
import {
  WEAPON_TIERS,
  CATALYSTS,
  OFF_HANDS,
  ARMOR_RIGS,
  TROPHY_TOMES,
  getThemesForClass
} from '../data/equipment.js';
import { canEquipOffHand } from '../data/breakpoints.js';
import { GUILD_RANKS } from '../data/progression.js';

const RANK_DISTRIBUTIONS = {
  knight: {
    r4: { str: 4, dex: 0, int: 0, fai: 3 },
    r7: { str: 7, dex: 3, int: 1, fai: 7 }
  },
  pyromancer: {
    r4: { str: 0, dex: 0, int: 4, fai: 3 },
    r7: { str: 1, dex: 3, int: 7, fai: 7 }
  },
  stormcaller: {
    r4: { str: 0, dex: 3, int: 4, fai: 0 },
    r7: { str: 1, dex: 5, int: 7, fai: 5 }
  },
  lithomancer: {
    r4: { str: 4, dex: 0, int: 3, fai: 0 },
    r7: { str: 7, dex: 1, int: 5, fai: 5 }
  },
  illusionist: {
    r4: { str: 0, dex: 1, int: 5, fai: 1 },
    r7: { str: 1, dex: 5, int: 7, fai: 5 }
  },
  ranger: {
    r4: { str: 1, dex: 5, int: 0, fai: 1 },
    r7: { str: 3, dex: 7, int: 3, fai: 5 }
  }
};

function esc(val) {
  return String(val ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export class DamageLabPanel {
  constructor(combatManager, { onRefreshOverlays, onExitLab } = {}) {
    this.combatManager = combatManager;
    this.onRefreshOverlays = onRefreshOverlays || (() => {});
    this.onExitLab = onExitLab || (() => {});
    this.el = document.getElementById('hud-damage-lab-panel');

    this.selectedDummyId = 'dummy_0';
    this.currentHover = null; // { defender, skill, preview }
    this.lastResult = null;   // { attacker, defender, skill, result }
    this._built = false;
  }

  isOpen() {
    return Boolean(this.el && !this.el.hidden);
  }

  open() {
    if (!this.el) return;
    this.selectedDummyId = 'dummy_0';
    this.currentHover = null;
    this.lastResult = null;
    this.el.hidden = false;
    this._buildDom();
    this.sync();
  }

  close() {
    if (!this.el) return;
    this.el.hidden = true;
    this.currentHover = null;
  }

  getPlayer() {
    return this.combatManager.units.find((u) => u.data.faction === Faction.RADIANT) || null;
  }

  getDummies() {
    return this.combatManager.units.filter((u) => u.isDummy);
  }

  getSelectedDummy() {
    const dummies = this.getDummies();
    return dummies.find((d) => d.id === this.selectedDummyId) || dummies[0] || null;
  }

  showPreview(defender, skill, preview) {
    if (!this.isOpen()) return;
    if (defender?.isDummy) {
      if (this.selectedDummyId !== defender.id) {
        this.selectedDummyId = defender.id;
        this._syncDummySection();
      }
    }
    this.currentHover = defender && preview ? { defender, skill, preview } : null;
    this._renderFormulaCard();
  }

  clearPreview() {
    if (!this.isOpen() || !this.currentHover) return;
    this.currentHover = null;
    this._renderFormulaCard();
  }

  showLastResult(report) {
    if (!this.isOpen()) return;
    this.lastResult = report || null;
    if (report?.defender?.isDummy) {
      this.selectedDummyId = report.defender.id;
    }
    this.sync();
  }

  sync() {
    if (!this.isOpen()) return;
    if (!this._built) this._buildDom();
    this._syncPlayerSection();
    this._syncDummySection();
    this._renderFormulaCard();
  }

  _buildDom() {
    if (!this.el) return;
    this._built = true;
    this.el.innerHTML = `
      <div class="lab-header">
        <div>
          <div class="lab-title">DAMAGE LAB</div>
          <div class="lab-sub">1-Room Proving Ground</div>
        </div>
        <div class="lab-head-actions">
          <button id="lab-btn-reset-ap" class="lab-mini-btn" type="button" title="Restore AP & Clear Cooldowns">AP/CD</button>
          <button id="lab-btn-heal-all" class="lab-mini-btn is-accent" type="button" title="Heal & Respawn All Dummies">Heal</button>
          <button id="lab-btn-exit" class="lab-mini-btn is-danger" type="button">Exit</button>
        </div>
      </div>

      <section class="lab-section">
        <div class="lab-sec-title">1. Operative &amp; Attributes</div>
        <div id="lab-class-pills" class="lab-pill-row"></div>
        <div class="lab-preset-row">
          <span class="lab-mini-label">Preset:</span>
          <button data-preset="starter" class="lab-chip" type="button">Starter</button>
          <button data-preset="r1" class="lab-chip" type="button">R1 (0)</button>
          <button data-preset="r4" class="lab-chip" type="button">R4 (7)</button>
          <button data-preset="r7" class="lab-chip" type="button">R7 (18)</button>
        </div>
        <div class="lab-sliders">
          ${['str', 'dex', 'int', 'fai']
            .map(
              (stat) => `
            <label class="lab-slider-row">
              <span class="lab-stat-key">${stat.toUpperCase()}</span>
              <input id="lab-range-${stat}" data-attr="${stat}" type="range" min="0" max="20" step="1" />
              <input id="lab-num-${stat}" data-attr-num="${stat}" class="lab-num-in" type="number" min="0" max="40" step="1" />
            </label>`
            )
            .join('')}
        </div>
        <div class="lab-gear-grid">
          <label class="lab-gear-field">
            <span>Weapon Kit</span>
            <select id="lab-gear-theme" class="top-select lab-select"></select>
          </label>
          <label class="lab-gear-field">
            <span>Weapon Tier</span>
            <select id="lab-gear-tier" class="top-select lab-select"></select>
          </label>
          <label class="lab-gear-field">
            <span>Catalyst (T3+)</span>
            <select id="lab-gear-catalyst" class="top-select lab-select"></select>
          </label>
          <label class="lab-gear-field">
            <span>Off-Hand</span>
            <select id="lab-gear-offhand" class="top-select lab-select"></select>
          </label>
          <label class="lab-gear-field">
            <span>Armor Rig</span>
            <select id="lab-gear-armor" class="top-select lab-select"></select>
          </label>
          <label class="lab-gear-field">
            <span>Trophy Tome</span>
            <select id="lab-gear-trophy" class="top-select lab-select"></select>
          </label>
          <label class="lab-gear-field">
            <span>Guild Rank</span>
            <select id="lab-gear-rank" class="top-select lab-select"></select>
          </label>
        </div>
        <div id="lab-derived-grid" class="lab-derived-grid"></div>
        <div id="lab-softfloor-warn"></div>
        <div class="lab-overrides-row">
          <label class="lab-mini-field"><span>Pwr±</span><input id="lab-ovr-power" class="lab-num-in" type="number" min="-10" max="30" step="1" /></label>
          <label class="lab-mini-field"><span>Armor</span><input id="lab-ovr-armor" class="lab-num-in" type="number" min="0" max="15" step="1" /></label>
          <label class="lab-mini-field"><span>Mov±</span><input id="lab-ovr-move" class="lab-num-in" type="number" min="-3" max="8" step="1" /></label>
        </div>
        <div id="lab-player-buffs" class="lab-pill-row"></div>
        <div class="lab-sandbox-bar">
          <label class="lab-check"><input id="lab-chk-sandbox" type="checkbox" /> <span>Inf AP / 0 CD</span></label>
          <div id="lab-roll-pills" class="lab-roll-row"></div>
        </div>
      </section>

      <section class="lab-section">
        <div class="lab-sec-head">
          <span class="lab-sec-title">2. Dumb Training Enemies</span>
          <label class="lab-check"><input id="lab-chk-autoheal" type="checkbox" /> <span>Auto-Heal</span></label>
        </div>
        <div id="lab-dummy-tabs" class="lab-pill-row"></div>
        <div class="lab-dummy-controls">
          <select id="lab-dummy-type" class="top-select lab-select"></select>
          <div class="lab-overrides-row">
            <label class="lab-mini-field"><span>HP</span><input id="lab-dum-hp" class="lab-num-in" type="number" min="1" max="200" step="1" /></label>
            <label class="lab-mini-field"><span>SHD</span><input id="lab-dum-shd" class="lab-num-in" type="number" min="0" max="50" step="1" /></label>
            <label class="lab-mini-field"><span>ARM</span><input id="lab-dum-arm" class="lab-num-in" type="number" min="0" max="20" step="1" /></label>
            <label class="lab-mini-field"><span>DEX</span><input id="lab-dum-dex" class="lab-num-in" type="number" min="0" max="20" step="1" /></label>
          </div>
          <div id="lab-dummy-affinities" class="lab-affinities"></div>
          <div id="lab-dummy-statuses" class="lab-pill-row"></div>
        </div>
      </section>

      <section id="lab-formula-card" class="lab-section lab-formula-card"></section>
    `;

    this._bindStaticEvents();
  }

  _bindStaticEvents() {
    this.el.querySelector('#lab-btn-reset-ap')?.addEventListener('click', () => {
      this.combatManager.resetLabPlayerTurn();
      this.onRefreshOverlays();
    });
    this.el.querySelector('#lab-btn-heal-all')?.addEventListener('click', () => {
      this.combatManager.healOrRespawnLabDummies();
      this._syncDummySection();
      this._renderFormulaCard();
      this.onRefreshOverlays();
    });
    this.el.querySelector('#lab-btn-exit')?.addEventListener('click', () => {
      this.onExitLab();
    });

    // Presets
    this.el.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const player = this.getPlayer();
        if (!player) return;
        const pKey = player.data.archetype;
        const mode = btn.dataset.preset;
        let attrs = { ...(UNIT_BLUEPRINTS[pKey]?.attributes || { str: 0, dex: 0, int: 0, fai: 0 }) };
        if (mode === 'r1') attrs = { str: 0, dex: 0, int: 0, fai: 0 };
        else if (mode === 'r4') attrs = { ...(RANK_DISTRIBUTIONS[pKey]?.r4 || attrs) };
        else if (mode === 'r7') attrs = { ...(RANK_DISTRIBUTIONS[pKey]?.r7 || attrs) };
        player.applyStatUpdate({ attributes: attrs, clearStatOverrides: true, resetHp: true });
        this._syncPlayerSection();
        this._renderFormulaCard();
        this.onRefreshOverlays();
      });
    });

    // Attribute sliders & numeric inputs
    ['str', 'dex', 'int', 'fai'].forEach((stat) => {
      const range = this.el.querySelector(`#lab-range-${stat}`);
      const num = this.el.querySelector(`#lab-num-${stat}`);
      const applyAttr = (raw) => {
        const player = this.getPlayer();
        if (!player) return;
        const val = Math.max(0, Math.min(40, Math.round(Number(raw) || 0)));
        if (range) range.value = String(Math.min(20, val));
        if (num) num.value = String(val);
        player.applyStatUpdate({ attributes: { [stat]: val }, resetHp: stat === 'str' });
        this._syncDerivedOnly(player);
        this._renderFormulaCard();
        this.onRefreshOverlays();
      };
      range?.addEventListener('input', (e) => applyAttr(e.target.value));
      num?.addEventListener('change', (e) => applyAttr(e.target.value));
    });

    // Direct player overrides
    const applyOverride = (field, raw) => {
      const player = this.getPlayer();
      if (!player) return;
      const val = Math.round(Number(raw) || 0);
      if (field === 'armor') {
        player.applyStatUpdate({ armor: Math.max(0, val) });
      } else {
        player.applyStatUpdate({ statOverrides: { [field]: val } });
      }
      this._syncDerivedOnly(player);
      this._renderFormulaCard();
      this.onRefreshOverlays();
    };
    this.el.querySelector('#lab-ovr-power')?.addEventListener('change', (e) => applyOverride('powerBonus', e.target.value));
    this.el.querySelector('#lab-ovr-armor')?.addEventListener('change', (e) => applyOverride('armor', e.target.value));
    this.el.querySelector('#lab-ovr-move')?.addEventListener('change', (e) => applyOverride('moveBonus', e.target.value));

    const bindGearSelect = (selId, getPatch) => {
      this.el.querySelector(selId)?.addEventListener('change', (e) => {
        this.combatManager.updateLabPlayerLoadout(getPatch(e.target.value));
        this.lastResult = null;
        this._syncPlayerSection();
        this._renderFormulaCard();
        this.onRefreshOverlays();
      });
    };
    bindGearSelect('#lab-gear-theme', (v) => ({ themeId: v }));
    bindGearSelect('#lab-gear-tier', (v) => ({ tier: Number(v) || 1 }));
    bindGearSelect('#lab-gear-catalyst', (v) => ({ catalystId: v || null }));
    bindGearSelect('#lab-gear-offhand', (v) => ({ offHandId: v || 'none' }));
    bindGearSelect('#lab-gear-armor', (v) => ({ armorId: v || null }));
    bindGearSelect('#lab-gear-trophy', (v) => ({ trophyId: v || null }));

    this.el.querySelector('#lab-gear-rank')?.addEventListener('change', (e) => {
      const raw = e.target.value;
      if (raw === 'sandbox') {
        this.combatManager.setLabPlayerRank(7, false);
      } else {
        this.combatManager.setLabPlayerRank(Number(raw) || 7, true);
      }
      this._syncPlayerSection();
      this._renderFormulaCard();
      this.onRefreshOverlays();
    });

    // Sandbox & Auto-Heal toggles
    this.el.querySelector('#lab-chk-sandbox')?.addEventListener('change', (e) => {
      this.combatManager.damageLabConfig.sandboxInfiniteAp = Boolean(e.target.checked);
      if (e.target.checked) this.combatManager.resetLabPlayerTurn();
      this.onRefreshOverlays();
    });
    this.el.querySelector('#lab-chk-autoheal')?.addEventListener('change', (e) => {
      this.combatManager.damageLabConfig.autoHealDummies = Boolean(e.target.checked);
    });

    // Dummy archetype switcher
    const dumSelect = this.el.querySelector('#lab-dummy-type');
    if (dumSelect) {
      dumSelect.innerHTML = Object.values(DUMMY_BLUEPRINTS)
        .map((bp) => `<option value="${bp.archetype}">${bp.name} (${bp.enemyCategory})</option>`)
        .join('');
      dumSelect.addEventListener('change', (e) => {
        const d = this.getSelectedDummy();
        if (!d) return;
        const next = this.combatManager.updateLabDummy(d.id, { archetypeKey: e.target.value });
        if (next) this.selectedDummyId = next.id;
        this._syncDummySection();
        this._renderFormulaCard();
        this.onRefreshOverlays();
      });
    }

    // Dummy stat steppers
    this.el.querySelector('#lab-dum-hp')?.addEventListener('change', (e) => {
      const d = this.getSelectedDummy();
      if (!d) return;
      const val = Math.max(1, Math.round(Number(e.target.value) || 1));
      this.combatManager.updateLabDummy(d.id, { maxHp: val, hp: val });
      this._syncDummySection();
      this._renderFormulaCard();
      this.onRefreshOverlays();
    });
    this.el.querySelector('#lab-dum-shd')?.addEventListener('change', (e) => {
      const d = this.getSelectedDummy();
      if (!d) return;
      const val = Math.max(0, Math.round(Number(e.target.value) || 0));
      this.combatManager.updateLabDummy(d.id, { shield: val });
      this._syncDummySection();
      this._renderFormulaCard();
      this.onRefreshOverlays();
    });
    this.el.querySelector('#lab-dum-arm')?.addEventListener('change', (e) => {
      const d = this.getSelectedDummy();
      if (!d) return;
      const val = Math.max(0, Math.round(Number(e.target.value) || 0));
      this.combatManager.updateLabDummy(d.id, { armor: val });
      this._syncDummySection();
      this._renderFormulaCard();
      this.onRefreshOverlays();
    });
    this.el.querySelector('#lab-dum-dex')?.addEventListener('change', (e) => {
      const d = this.getSelectedDummy();
      if (!d) return;
      const val = Math.max(0, Math.round(Number(e.target.value) || 0));
      this.combatManager.updateLabDummy(d.id, { attributes: { dex: val } });
      this._syncDummySection();
      this._renderFormulaCard();
      this.onRefreshOverlays();
    });
  }

  _syncPlayerSection() {
    const player = this.getPlayer();
    if (!player) return;

    const classRow = this.el.querySelector('#lab-class-pills');
    if (classRow) {
      classRow.innerHTML = RADIANT_CLASS_KEYS.map((key) => {
        const bp = UNIT_BLUEPRINTS[key];
        return `<button data-class="${key}" class="lab-pill ${player.data.archetype === key ? 'is-active' : ''}" type="button">${bp.name}</button>`;
      }).join('');
      classRow.querySelectorAll('[data-class]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.combatManager.swapLabPlayer(btn.dataset.class, false);
          this.lastResult = null;
          this._syncPlayerSection();
          this._renderFormulaCard();
          this.onRefreshOverlays();
        });
      });
    }

    const themeSel = this.el.querySelector('#lab-gear-theme');
    if (themeSel) {
      const themes = getThemesForClass(player.data.archetype);
      const activeTheme = player.getWeaponTheme();
      themeSel.innerHTML = themes
        .map((t) => `<option value="${t.id}">${esc(t.name)} (${t.hands}H)</option>`)
        .join('');
      themeSel.value = activeTheme?.id || themes[0]?.id || '';
    }

    const tierSel = this.el.querySelector('#lab-gear-tier');
    const curTier = player.loadout?.tier || 1;
    if (tierSel) {
      tierSel.innerHTML = Object.values(WEAPON_TIERS)
        .map((t) => `<option value="${t.tier}">T${t.roman} ${esc(t.name)} (×${t.dmgMult.toFixed(2)})</option>`)
        .join('');
      tierSel.value = String(curTier);
    }

    const catSel = this.el.querySelector('#lab-gear-catalyst');
    if (catSel) {
      const lockNote = curTier < 3 ? ' [T3+]' : '';
      catSel.innerHTML = `<option value="">None (No Catalyst)</option>` +
        Object.values(CATALYSTS)
          .map((c) => `<option value="${c.id}">${esc(c.name)} (${c.element})${lockNote}</option>`)
          .join('');
      catSel.value = player.loadout?.catalystId || '';
    }

    this._syncOffHandOptions(player);

    const armorSel = this.el.querySelector('#lab-gear-armor');
    if (armorSel) {
      armorSel.innerHTML = `<option value="">Class Default</option>` +
        Object.values(ARMOR_RIGS)
          .map((a) => `<option value="${a.id}">${esc(a.name)} (A${a.armor}/S${a.shield})</option>`)
          .join('');
      armorSel.value = player.loadout?.armorId || '';
    }

    const trophySel = this.el.querySelector('#lab-gear-trophy');
    if (trophySel) {
      trophySel.innerHTML = `<option value="">None</option>` +
        Object.values(TROPHY_TOMES)
          .map((t) => `<option value="${t.id}">${esc(t.name)}</option>`)
          .join('');
      trophySel.value = player.loadout?.trophyId || '';
    }

    const rankSel = this.el.querySelector('#lab-gear-rank');
    if (rankSel) {
      rankSel.innerHTML =
        `<option value="sandbox">Free Test (All Skills)</option>` +
        GUILD_RANKS.map((r) => `<option value="${r.rank}">R${r.rank} · ${esc(r.title)}</option>`).join('');
      rankSel.value = player.useProgressionMastery ? String(player.rank || 7) : 'sandbox';
    }

    ['str', 'dex', 'int', 'fai'].forEach((stat) => {
      const val = player.attributes?.[stat] ?? 0;
      const r = this.el.querySelector(`#lab-range-${stat}`);
      const n = this.el.querySelector(`#lab-num-${stat}`);
      if (r && document.activeElement !== r) r.value = String(Math.min(20, val));
      if (n && document.activeElement !== n) n.value = String(val);
    });

    const pwrEl = this.el.querySelector('#lab-ovr-power');
    const armEl = this.el.querySelector('#lab-ovr-armor');
    const movEl = this.el.querySelector('#lab-ovr-move');
    if (pwrEl && document.activeElement !== pwrEl) pwrEl.value = String(player.statOverrides?.powerBonus ?? 0);
    if (armEl && document.activeElement !== armEl) armEl.value = String(player.armor ?? 0);
    if (movEl && document.activeElement !== movEl) movEl.value = String(player.statOverrides?.moveBonus ?? 0);

    const chkSandbox = this.el.querySelector('#lab-chk-sandbox');
    if (chkSandbox) chkSandbox.checked = Boolean(this.combatManager.damageLabConfig.sandboxInfiniteAp);

    const buffRow = this.el.querySelector('#lab-player-buffs');
    if (buffRow) {
      const buffs = [
        { id: StatusType.FOCUSED, label: '+FOCUS' },
        { id: 'AT_CRIT', label: 'AT CRIT' },
        { id: StatusType.HUNKERED, label: 'HUNKER' },
        { id: StatusType.HASTED, label: '+HASTE' }
      ];
      buffRow.innerHTML = buffs
        .map((b) => {
          const active = b.id === 'AT_CRIT' ? player.hasAtCritBonus : player.hasStatus(b.id);
          return `<button data-pbuff="${b.id}" class="lab-chip ${active ? 'is-active' : ''}" type="button">${b.label}</button>`;
        })
        .join('');
      buffRow.querySelectorAll('[data-pbuff]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.pbuff;
          if (id === 'AT_CRIT') {
            player.hasAtCritBonus = !player.hasAtCritBonus;
          } else if (player.hasStatus(id)) {
            player.removeStatus(id);
          } else {
            player.addStatus(id, 3, 0, player);
          }
          this._syncPlayerSection();
          this._renderFormulaCard();
          this.onRefreshOverlays();
        });
      });
    }

    const rollRow = this.el.querySelector('#lab-roll-pills');
    if (rollRow) {
      const modes = [
        { val: '', label: 'RNG' },
        { val: 'HIT', label: 'Hit' },
        { val: 'CRIT', label: 'Crit' },
        { val: 'GRAZE', label: 'Graze' },
        { val: 'MISS', label: 'Miss' }
      ];
      const cur = this.combatManager.damageLabConfig.forcedRoll || '';
      rollRow.innerHTML = modes
        .map((m) => `<button data-roll="${m.val}" class="lab-chip ${cur === m.val ? 'is-active' : ''}" type="button">${m.label}</button>`)
        .join('');
      rollRow.querySelectorAll('[data-roll]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.combatManager.damageLabConfig.forcedRoll = btn.dataset.roll || null;
          this._syncPlayerSection();
        });
      });
    }

    this._syncDerivedOnly(player);
  }

  _syncOffHandOptions(player) {
    const offSel = this.el.querySelector('#lab-gear-offhand');
    if (!offSel || !player) return;
    const activeTheme = player.getWeaponTheme();
    const allowed = canEquipOffHand(activeTheme, player.attributes);
    const curOff = player.loadout?.offHandId || 'none';
    offSel.innerHTML = Object.values(OFF_HANDS)
      .map((o) => {
        const disabled = !allowed && o.id !== 'none' ? ' disabled' : '';
        const note = !allowed && o.id !== 'none' ? ' (2H Req STR 7)' : '';
        return `<option value="${o.id}"${disabled}>${esc(o.name)}${note}</option>`;
      })
      .join('');
    offSel.value = allowed ? curOff : 'none';
  }

  _syncDerivedOnly(player) {
    this._syncOffHandOptions(player);
    const grid = this.el.querySelector('#lab-derived-grid');
    if (grid && player) {
      const s = player.getResolvedStats();
      grid.innerHTML = `
        <span>HP <strong>${player.hp}/${s.maxHp}</strong></span>
        <span>AIM <strong>${player.getEffectiveAim()}%</strong></span>
        <span>EVA <strong>${s.evasion}%</strong></span>
        <span>CRIT <strong>${s.critChance}%</strong></span>
        <span>FIN <strong>${s.critMultFinesse.toFixed(2)}×</strong></span>
        <span>ELEM <strong>${s.elemMult.toFixed(2)}×</strong></span>
        <span>SUPP <strong>${s.supportMult.toFixed(2)}×</strong></span>
        <span>WARD <strong>${s.antiWardMult.toFixed(2)}×</strong></span>
        <span>+PHYS <strong>+${s.flatPhysBonus}</strong></span>
        <span>HAZ-R <strong>${s.hazardResistPct}%</strong></span>
      `;
    }
    const warnEl = this.el.querySelector('#lab-softfloor-warn');
    if (warnEl && player) {
      const warnings = player.getResolvedStats()?.softFloor?.warnings || [];
      warnEl.innerHTML = warnings.length
        ? `<div class="ws-warn-box">${warnings.map(esc).join('<br>')}</div>`
        : '';
    }
  }

  _syncDummySection() {
    const dummies = this.getDummies();
    const sel = this.getSelectedDummy();

    const chkAuto = this.el.querySelector('#lab-chk-autoheal');
    if (chkAuto) chkAuto.checked = Boolean(this.combatManager.damageLabConfig.autoHealDummies);

    const tabs = this.el.querySelector('#lab-dummy-tabs');
    if (tabs) {
      tabs.innerHTML = dummies
        .map((d, i) => {
          const short = d.labLabel ? d.labLabel.split(' ')[0] : `#${i + 1}`;
          const cls = ['lab-pill', sel?.id === d.id ? 'is-active' : '', d.isDead() ? 'is-dead' : ''].filter(Boolean).join(' ');
          return `<button data-did="${d.id}" class="${cls}" type="button">#${i + 1} ${esc(short)}${d.isDead() ? '✕' : ''}</button>`;
        })
        .join('');
      tabs.querySelectorAll('[data-did]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedDummyId = btn.dataset.did;
          this._syncDummySection();
          this._renderFormulaCard();
        });
      });
    }

    if (!sel) return;

    const selType = this.el.querySelector('#lab-dummy-type');
    if (selType) selType.value = sel.data.archetype;

    const hpEl = this.el.querySelector('#lab-dum-hp');
    const shdEl = this.el.querySelector('#lab-dum-shd');
    const armEl = this.el.querySelector('#lab-dum-arm');
    const dexEl = this.el.querySelector('#lab-dum-dex');
    if (hpEl && document.activeElement !== hpEl) hpEl.value = String(sel.maxHp);
    if (shdEl && document.activeElement !== shdEl) shdEl.value = String(sel.shield);
    if (armEl && document.activeElement !== armEl) armEl.value = String(sel.armor);
    if (dexEl && document.activeElement !== dexEl) dexEl.value = String(sel.attributes?.dex ?? 0);

    const affEl = this.el.querySelector('#lab-dummy-affinities');
    if (affEl) {
      const weakStr = sel.weaknesses?.length ? sel.weaknesses.join(', ') : 'None';
      const resStr = sel.resistances?.length ? sel.resistances.join(', ') : 'None';
      affEl.innerHTML = `
        <span class="lab-badge-weak">WEAK 1.30×: ${esc(weakStr)}</span>
        <span class="lab-badge-resist">RES 0.75×: ${esc(resStr)}</span>
        <span>Eva ${sel.getEffectiveEvasion()}% · HP ${sel.hp}/${sel.maxHp}</span>
      `;
    }

    const stRow = this.el.querySelector('#lab-dummy-statuses');
    if (stRow) {
      const dummyStatuses = [
        { id: StatusType.MARKED, label: 'MARKED' },
        { id: StatusType.SHOCKED, label: 'SHOCKED' },
        { id: StatusType.HUNKERED, label: 'HUNKER' },
        { id: StatusType.STAGGERED, label: 'STAGGER 2.25×' }
      ];
      stRow.innerHTML = dummyStatuses
        .map((st) => `<button data-dstatus="${st.id}" class="lab-chip ${sel.hasStatus(st.id) ? 'is-active' : ''}" type="button">${st.label}</button>`)
        .join('');
      stRow.querySelectorAll('[data-dstatus]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.combatManager.updateLabDummy(sel.id, { toggleStatus: btn.dataset.dstatus });
          this._syncDummySection();
          this._renderFormulaCard();
          this.onRefreshOverlays();
        });
      });
    }
  }

  _renderFormulaCard() {
    const card = this.el.querySelector('#lab-formula-card');
    if (!card) return;

    let preview = this.currentHover?.preview || null;
    let skill = this.currentHover?.skill || null;
    let target = this.currentHover?.defender || null;
    let headerTag = 'HOVER PREVIEW';
    let lastStrikeNote = '';

    if (this.lastResult?.result) {
      const lr = this.lastResult.result;
      lastStrikeNote = `Last: ${lr.outcome} ${lr.totalDamage} DMG (SHD -${lr.shieldDamage}, HP -${lr.hpDamage})`;
    }

    const player = this.getPlayer();
    if (!preview) {
      const selDummy = this.getSelectedDummy();
      if (player && selDummy && !selDummy.isDead()) {
        target = selDummy;
        skill = this.lastResult?.skill || BASIC_ATTACKS[player.getBasicProjectileId()] || BASIC_ATTACKS[player.getBasicMeleeId()];
        const grid = this.combatManager.grid;
        const dist = Math.abs(player.gridPos.x - selDummy.gridPos.x) + Math.abs(player.gridPos.y - selDummy.gridPos.y);
        const cover = grid.getCoverAgainst(player.gridPos, selDummy.gridPos);
        preview = calculateAttackPreview(player, selDummy, skill, {
          cover,
          isFlanked: cover === CoverType.NONE,
          isMelee: Boolean(skill?.isMelee),
          hasAtCritBonus: Boolean(player.hasAtCritBonus),
          attackerElevation: grid.getElevation(player.gridPos.x, player.gridPos.y),
          defenderElevation: grid.getElevation(selDummy.gridPos.x, selDummy.gridPos.y),
          distance: dist
        });
        headerTag = 'LIVE TARGET PREVIEW';
      } else if (this.lastResult?.result?.preview) {
        preview = this.lastResult.result.preview;
        skill = this.lastResult.skill;
        target = this.lastResult.defender;
        headerTag = `LAST STRIKE · ${this.lastResult.result.outcome}`;
      }
    }

    if (!preview || !preview.formulaBreakdown) {
      card.innerHTML = `
        <div class="lab-sec-title">3. Dynamic Formula Inspector</div>
        <div class="lab-empty-formula">Hover or attack any training dummy to inspect live Stat Scaling, Weakness/Resistance, Multiplier Cap &amp; Shield→Armor split.</div>
      `;
      return;
    }

    const fb = preview.formulaBreakdown;
    const scaleTag = [
      fb.primaryStat ? fb.primaryStat.toUpperCase() : null,
      fb.secondaryStat ? fb.secondaryStat.toUpperCase() : null
    ].filter(Boolean).join(' + ') || 'FLAT';

    const affClass =
      fb.affinity.label === 'WEAK'
        ? 'lab-badge-weak'
        : fb.affinity.label === 'RESIST'
        ? 'lab-badge-resist'
        : 'lab-badge-neutral';

    const capBadge = fb.capApplied
      ? `<span class="lab-badge-cap">${fb.isBossStagger ? 'STAGGER' : ''} CAP ${fb.multCap.toFixed(2)}×</span>`
      : `<span>Cap ${fb.multCap.toFixed(2)}×</span>`;

    const tierMult = fb.tierMult ?? 1.0;
    const masterArtMult = fb.masterArtMult ?? 1.0;
    const poiseDmg = fb.poiseDamage ?? 0;
    const tierPart = tierMult !== 1 ? ` × ${tierMult.toFixed(2)} (Tier)` : '';
    const masterPart = masterArtMult !== 1 ? ` × ${masterArtMult.toFixed(2)} (R6)` : '';
    const physStr = fb.flatPhysBonus > 0 ? ` + ${fb.flatPhysBonus} (STR)` : '';
    const extraStr = fb.extraFlat !== 0 ? ` ${fb.extraFlat > 0 ? '+' : '-'} ${Math.abs(fb.extraFlat)}` : '';
    const softWarnings = player?.getResolvedStats?.()?.softFloor?.warnings || [];

    card.innerHTML = `
      <div class="lab-sec-head">
        <span class="lab-sec-title">3. Formula Inspector</span>
        <span class="lab-tag-mode">${esc(headerTag)}</span>
      </div>
      <div class="lab-formula-target">
        <strong>${esc(skill?.name || fb.skillName)}</strong> (${esc(scaleTag)}) → <span>${esc(target?.data?.name || 'Target')}</span>
      </div>
      <div class="lab-formula-lines">
        <div>
          <span>Accuracy:</span>
          <strong>${preview.hitChance}% HIT</strong> · Graze ≤${preview.grazeCeiling}% · Crit <strong>${preview.critChance}%</strong> (Eva -${preview.evasion}%)
        </div>
        <div>
          <span>ScaledBase:</span>
          ${fb.basePower} × ${fb.statScaleMult.toFixed(3)}${tierPart}${masterPart}${physStr}${extraStr} = <strong>${fb.scaledBase}</strong>
        </div>
        <div>
          <span>Gear / Poise:</span>
          Tier <strong>${tierMult.toFixed(2)}×</strong> · Master <strong>${masterArtMult.toFixed(2)}×</strong> · Poise <strong>-${poiseDmg}</strong>
        </div>
        <div class="lab-formula-mults">
          <span class="${affClass}">${fb.affinity.label} ${fb.affinity.dmgMult.toFixed(2)}×</span>
          <span>Normal ${fb.normalMult.toFixed(2)}× · Crit ${fb.critTotalMult.toFixed(2)}×</span>
          ${capBadge}
        </div>
        <div class="lab-waterfall">
          <span><strong>HIT: ${fb.normalSplit.totalDamage} DMG</strong> (SHD -${fb.normalSplit.shieldDamage}, ARM ${fb.effectiveArmor} → HP -${fb.normalSplit.hpDamage})</span>
          <span class="lab-wf-sub">Crit: ${fb.critSplit.totalDamage} DMG (SHD -${fb.critSplit.shieldDamage}, HP -${fb.critSplit.hpDamage}) · Graze: ${fb.grazeSplit.totalDamage} DMG · Ward ×${fb.normalSplit.wardFactor.toFixed(2)}</span>
          ${lastStrikeNote ? `<span class="lab-wf-sub" style="color:#fcd34d">${esc(lastStrikeNote)}</span>` : ''}
        </div>
        ${softWarnings.length ? `<div class="ws-warn-box">${softWarnings.map(esc).join('<br>')}</div>` : ''}
      </div>
    `;
  }
}
