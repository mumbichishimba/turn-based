import { Faction, UNIT_BLUEPRINTS, DUMMY_BLUEPRINTS } from '../data/units.js';
import { BASIC_ATTACKS } from '../data/basicAttacks.js';
import { StatusType } from '../data/statuses.js';
import { CoverType } from '../battle/gridManager.js';
import { calculateAttackPreview } from '../battle/damageCalculator.js';

const RADIANT_CLASSES = ['knight', 'ranger', 'stormcaller', 'lithomancer'];

const RANK_DISTRIBUTIONS = {
  knight: {
    r4: { str: 4, dex: 1, int: 0, fai: 2 },
    r7: { str: 8, dex: 3, int: 1, fai: 6 }
  },
  ranger: {
    r4: { str: 1, dex: 5, int: 1, fai: 0 },
    r7: { str: 2, dex: 10, int: 3, fai: 3 }
  },
  stormcaller: {
    r4: { str: 0, dex: 2, int: 5, fai: 0 },
    r7: { str: 1, dex: 4, int: 10, fai: 3 }
  },
  lithomancer: {
    r4: { str: 3, dex: 0, int: 3, fai: 1 },
    r7: { str: 6, dex: 2, int: 6, fai: 4 }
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
        <div id="lab-derived-grid" class="lab-derived-grid"></div>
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
      classRow.innerHTML = RADIANT_CLASSES.map((key) => {
        const bp = UNIT_BLUEPRINTS[key];
        return `<button data-class="${key}" class="lab-pill ${player.data.archetype === key ? 'is-active' : ''}" type="button">${bp.name}</button>`;
      }).join('');
      classRow.querySelectorAll('[data-class]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.combatManager.swapLabPlayer(btn.dataset.class, false);
          this._syncPlayerSection();
          this._renderFormulaCard();
          this.onRefreshOverlays();
        });
      });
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

  _syncDerivedOnly(player) {
    const grid = this.el.querySelector('#lab-derived-grid');
    if (!grid || !player) return;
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

    if (!preview) {
      const player = this.getPlayer();
      const selDummy = this.getSelectedDummy();
      if (player && selDummy && !selDummy.isDead()) {
        target = selDummy;
        skill = this.lastResult?.skill || BASIC_ATTACKS[player.data.basicProjectile] || BASIC_ATTACKS[player.data.basicMelee];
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

    const physStr = fb.flatPhysBonus > 0 ? ` + ${fb.flatPhysBonus} (STR)` : '';
    const extraStr = fb.extraFlat !== 0 ? ` ${fb.extraFlat > 0 ? '+' : '-'} ${Math.abs(fb.extraFlat)}` : '';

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
          ${fb.basePower} × ${fb.statScaleMult.toFixed(3)}${physStr}${extraStr} = <strong>${fb.scaledBase}</strong>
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
      </div>
    `;
  }
}
