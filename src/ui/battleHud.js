import { SKILLS } from '../data/skills.js';
import { BASIC_ATTACKS } from '../data/basicAttacks.js';
import { Faction, UNIT_BLUEPRINTS } from '../data/units.js';
import { StatusType } from '../data/statuses.js';
import { CombatState } from '../battle/combatManager.js';
import { TimeScale } from '../utils/rng.js';
import gsap from 'gsap';
import { gsapDuration, gsapFadeIn, gsapFadeOut } from '../utils/gsapAnimation.js';
import { downloadActionLog } from '../utils/actionLog.js';
import { DUNGEON_FLOOR_TYPES } from '../data/floorTypes.js';
import { getHudIcon, getSkillIcon, getUnitPortraitSvg, getLogIcon } from './hudIcons.js';

function esc(val) {
  return String(val ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

function fmtElev(val) {
  const n = Number(val ?? 0);
  return `y:${n}`;
}

export class BattleHUD {
  constructor(callbacks = {}) {
    this.onActionSelected = callbacks.onActionSelected || null;
    this.onConfirmAction = callbacks.onConfirmAction || null;
    this.onCancelAction = callbacks.onCancelAction || null;
    this.onSpeedToggle = callbacks.onSpeedToggle || null;
    this.onRedeploy = callbacks.onRedeploy || null;
    this.onExportActionLog = callbacks.onExportActionLog || null;
    this.onMeleeDirection = callbacks.onMeleeDirection || null;
    this.onRoomChange = callbacks.onRoomChange || null;
    this.onMissionDeploy = callbacks.onMissionDeploy || null;

    this.unitPlatesEl = document.getElementById('unit-plates');
    this.floatingNumbersEl = document.getElementById('floating-numbers');
    this.ghostBadgesEl = document.getElementById('hud-ghost-badges');
    this.atBarEl = document.getElementById('hud-at-bar');
    this.actionBarEl = document.getElementById('hud-action-bar');
    this.unitCardEl = document.getElementById('hud-unit-card');
    this.economyCardEl = document.getElementById('hud-economy-card');
    this.meleeTrayEl = document.getElementById('hud-melee-tray');
    this.targetStripEl = document.getElementById('hud-target-strip');
    this.floorReadoutEl = document.getElementById('hud-floor-readout');

    this.combatLogWrapEl = document.getElementById('hud-combat-log-wrap');
    this.combatLogEl = document.getElementById('hud-combat-log');
    this.logCountEl = document.getElementById('hud-log-count');
    this.btnToggleLog = document.getElementById('btn-toggle-log');
    this.hoverTipEl = document.getElementById('hud-hover-tip');

    this.btnHudMenu = document.getElementById('btn-hud-menu');
    this.menuDrawerEl = document.getElementById('hud-menu-drawer');

    this.selectRoomType = document.getElementById('select-room-type');
    this.missionRoomGridEl = document.getElementById('mission-room-grid');
    this.btnSpeed = document.getElementById('btn-speed');
    this.btnSfxToggle = document.getElementById('btn-sfx-toggle');
    this.seedBadgeEl = document.getElementById('seed-badge');
    this.relicPillsEl = document.getElementById('hud-relic-pills');
    this.relicModalEl = document.getElementById('hud-relic-modal');
    this.relicDraftGridEl = document.getElementById('relic-draft-grid');

    this.academyModalEl = document.getElementById('hud-academy-modal');
    this.academyContentEl = document.getElementById('academy-content');
    this.btnAcademy = document.getElementById('btn-academy');
    this.btnCloseAcademy = document.getElementById('btn-close-academy');
    this.btnNewMap = document.getElementById('btn-new-map');

    this.missionModalEl = document.getElementById('hud-mission-modal');
    this.btnMissionSetup = document.getElementById('btn-mission-setup');
    this.btnCloseMission = document.getElementById('btn-close-mission');
    this.btnDeployMission = document.getElementById('btn-deploy-mission');
    this.modFortifiedEl = document.getElementById('mod-fortified');
    this.modAcceleratedEl = document.getElementById('mod-accelerated');

    this.battleEndEl = document.getElementById('hud-battle-end');
    this.battleEndTitleEl = document.getElementById('battle-end-title');
    this.battleEndSubtitleEl = document.getElementById('battle-end-subtitle');
    this.btnRedeploy = document.getElementById('btn-redeploy');
    this.btnExportActions = document.getElementById('btn-export-actions');

    this._renderFloorTypeOptions();
    this.selectedRoom = this.selectRoomType?.value || 'standard_patrol';
    this.selectedSquad = 'standard';
    this.activeAcademyTab = 'squad';
    this.inputMode = 'move';
    this.stagedAction = null;
    this.latestPayload = null;
    this.meleeDirection = null;
    this._lastRenderedUnitId = null;
    this._lastStagedState = false;
    this._lastAtSignature = '';
    this._logCollapsed = false;

    this._bindEvents();
  }

  _renderFloorTypeOptions() {
    if (this.selectRoomType) {
      this.selectRoomType.innerHTML = `${DUNGEON_FLOOR_TYPES.map(
        (type) => `<option value="${type.id}"${type.id === 'standard_patrol' ? ' selected' : ''}>${type.name}</option>`
      ).join('')}<option value="ancient_fortress">Ancient Fortress (Multi-Level)</option>`;
    }

    if (this.missionRoomGridEl) {
      const floorCards = DUNGEON_FLOOR_TYPES.map(
        (type) => `
          <button class="mission-card${type.id === 'standard_patrol' ? ' is-selected' : ''}" data-room="${type.id}" type="button">
            <strong>${type.name}</strong>
            <span>${type.description}</span>
          </button>`
      );
      floorCards.push(`
        <button class="mission-card" data-room="ancient_fortress" type="button">
          <strong>Ancient Fortress</strong>
          <span>Fixed multi-level fortress arena with patrol encounters.</span>
        </button>`);
      this.missionRoomGridEl.innerHTML = floorCards.join('');
    }
  }

  setSeed(seed) {
    if (this.seedBadgeEl) this.seedBadgeEl.textContent = `SEED: #${seed}`;
  }

  setFloorReadout(primary, badge = '') {
    if (!this.floorReadoutEl) return;
    this.floorReadoutEl.innerHTML = `<span class="floor-main">${esc(primary)}</span>${badge ? `<span class="floor-sub">${esc(badge)}</span>` : ''}`;
  }

  isMenuDrawerOpen() {
    return Boolean(this.menuDrawerEl && !this.menuDrawerEl.hidden);
  }

  toggleMenuDrawer(force) {
    if (!this.menuDrawerEl) return;
    const open = force !== undefined ? Boolean(force) : this.menuDrawerEl.hidden;
    this.menuDrawerEl.hidden = !open;
    this.btnHudMenu?.setAttribute('aria-expanded', open ? 'true' : 'false');
    this.btnHudMenu?.classList.toggle('is-active', open);
  }

  closeMenuDrawer() {
    if (this.isMenuDrawerOpen()) this.toggleMenuDrawer(false);
  }

  setInputMode(mode) {
    this.inputMode = mode;
    if (mode !== 'melee') this.meleeDirection = null;
    if (this.latestPayload) {
      this.renderActionBar(this.latestPayload.activeUnit, this.latestPayload.state);
    }
  }

  setStagedAction(staged) {
    this.stagedAction = staged;
    if (this.latestPayload) {
      this.renderActionBar(this.latestPayload.activeUnit, this.latestPayload.state);
    }
  }

  getMissionOptions() {
    return {
      enemySquad: this.selectedSquad,
      dungeonSize: document.getElementById('opt-dungeon-size')?.value || '3x3',
      roomSize: document.getElementById('opt-room-size')?.value || 'mixed',
      verticality: document.getElementById('opt-verticality')?.value || 'standard',
      coverDensity: document.getElementById('opt-cover-density')?.value || 'normal',
      fortifiedEnemies: Boolean(this.modFortifiedEl?.checked),
      acceleratedAT: Boolean(this.modAcceleratedEl?.checked)
    };
  }

  isModalOpen() {
    return !this.academyModalEl.hidden || !this.missionModalEl.hidden;
  }

  closeModals() {
    this.closeMenuDrawer();
    this.animateModalClose(this.academyModalEl);
    this.animateModalClose(this.missionModalEl);
  }

  animateModalOpen(modal) {
    if (!modal) return;
    modal.hidden = false;
    gsapFadeIn(modal, { durationMs: 180, fromOpacity: 0 });
    gsapFadeIn(modal.querySelector('.modal-panel, .end-panel, .relic-modal-panel'), {
      durationMs: 260,
      fromY: 14,
      fromScale: 0.97
    });
  }

  animateModalClose(modal) {
    if (!modal || modal.hidden) return;
    const panel = modal.querySelector('.modal-panel, .end-panel, .relic-modal-panel');
    gsapFadeOut(panel, { durationMs: 140, toY: 8, toScale: 0.98 }).then(() => {
      gsap.killTweensOf(modal);
      gsap.to(modal, {
        opacity: 0,
        duration: gsapDuration(80),
        onComplete: () => {
          modal.hidden = true;
          gsap.set(modal, { opacity: 1 });
        }
      });
    });
  }

  showHoverTip(text, pos) {
    if (this.targetStripEl) {
      this.targetStripEl.innerHTML = `<span class="target-strip-dot"></span><span class="target-strip-kicker">TARGET PREVIEW</span><span class="target-strip-msg">${esc(text)}</span>`;
      this.targetStripEl.classList.add('is-visible');
    }
    if (!this.hoverTipEl || !pos) return;
    this.hoverTipEl.textContent = text;
    this.hoverTipEl.hidden = false;

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const rect = this.hoverTipEl.getBoundingClientRect();
    const w = rect.width || 220;
    const h = rect.height || 30;
    const dockSafeBottom = vh - 148;
    const left = Math.max(12, Math.min(pos.x + 14, vw - w - 12));
    let top = pos.y - h - 10;
    if (top < 54) top = Math.min(pos.y + 18, dockSafeBottom - h);
    top = Math.max(54, Math.min(top, dockSafeBottom - h));
    this.hoverTipEl.style.left = `${left.toFixed(0)}px`;
    this.hoverTipEl.style.top = `${top.toFixed(0)}px`;
  }

  hideHoverTip() {
    if (this.hoverTipEl) this.hoverTipEl.hidden = true;
    if (this.targetStripEl) {
      this.targetStripEl.classList.remove('is-visible');
      this.targetStripEl.innerHTML = '';
    }
  }

  spawnFloatingNumber(worldPos, text, tone = 'damage', projectFn) {
    const p = worldPos.clone();
    p.y += 1.75;
    const screen = projectFn(p);

    const el = document.createElement('span');
    el.className = `float-num ${tone}`;
    el.textContent = text;
    el.style.left = `${screen.x.toFixed(1)}px`;
    el.style.top = `${screen.y.toFixed(1)}px`;
    this.floatingNumbersEl.appendChild(el);
    gsap.timeline({
      onComplete: () => el.remove()
    }).fromTo(el, {
      opacity: 0,
      y: 8,
      scale: 0.82
    }, {
      opacity: 1,
      y: 0,
      scale: tone === 'crit' ? 1.18 : 1,
      duration: gsapDuration(180),
      ease: 'back.out(1.8)'
    }).to(el, {
      y: -36,
      opacity: 0,
      duration: gsapDuration(800),
      ease: 'power1.out'
    }, gsapDuration(160));
  }

  renderFreeRoam(
    leader,
    wave = 1,
    maxWaves = 3,
    onFieldStrike = null,
    dungeonState = null,
    onStartAmbush = null,
    setupAvailable = false
  ) {
    this.latestPayload = null;
    this.setFloorReadout(`FLOOR ${String(wave).padStart(2, '0')}/${String(maxWaves).padStart(2, '0')}`, 'ROAM');
    if (this.meleeTrayEl) {
      this.meleeTrayEl.hidden = true;
      this.meleeTrayEl.innerHTML = '';
    }
    this.actionBarEl.classList.remove('is-combat-actions', 'is-staged-actions', 'is-ambush-setup');
    this.atBarEl.classList.add('is-compact');

    const keyBadge = dungeonState ? `Keys ${dungeonState.keys}/2` : 'Keys 0/2';
    const buffBadge = dungeonState?.hasteNextCombat ? '<span class="at-mode-pill is-ready">HASTE</span>' : '';
    this.atBarEl.innerHTML = `
      <div class="at-header">FREE ROAM</div>
      <div class="at-mode-card">
        <div class="at-mode-title">Floor ${wave} of ${maxWaves}</div>
        <div class="at-mode-meta">${keyBadge} ${buffBadge}</div>
      </div>
    `;
    this.renderUnitCard(leader);
    this.renderEconomyCard(leader, null, { mode: 'FREE_ROAM', wave, maxWaves, dungeonState });
    this.renderCombatLog([]);
    this.actionBarEl.innerHTML = `
      <div class="roam-summary">
        <span class="action-key">EXPLORATION</span>
        <span class="action-label">WASD / Click · Shift: Sprint · 1–4: Swap</span>
        <span class="action-meta">Leader: ${esc(leader?.data?.name || 'Knight')}</span>
      </div>
      <div class="roam-actions">
        <button id="btn-field-strike" class="action-btn is-primary" type="button">
          <span class="action-btn-icon tone-crimson">${getHudIcon('action')}</span>
          <span class="action-btn-copy">
            <span class="action-key">[SPC / F]</span>
            <span class="action-label" id="field-strike-label">Field Strike</span>
          </span>
        </button>
        <button id="btn-start-ambush" class="action-btn" type="button" ${setupAvailable ? '' : 'disabled'}>
          <span class="action-btn-icon tone-cyan">${getHudIcon('compass')}</span>
          <span class="action-btn-copy">
            <span class="action-key">[P]</span>
            <span class="action-label">Tactical Setup</span>
          </span>
        </button>
      </div>
    `;
    document.getElementById('btn-field-strike')?.addEventListener('click', () => onFieldStrike?.());
    document.getElementById('btn-start-ambush')?.addEventListener('click', () => onStartAmbush?.());
  }

  renderAmbushSetup({ units, selectedUnit, round, actedIds, busy, onSelect, onHold, onCancel, onCommit, onNextRound }) {
    this.latestPayload = null;
    this.setFloorReadout(`AMBUSH · CYCLE ${round}`, 'SETUP');
    if (this.meleeTrayEl) {
      this.meleeTrayEl.hidden = true;
      this.meleeTrayEl.innerHTML = '';
    }
    this.actionBarEl.classList.remove('is-combat-actions', 'is-staged-actions');
    this.actionBarEl.classList.add('is-ambush-setup');
    this.atBarEl.classList.add('is-compact');

    const readyCount = units.filter((u) => !u.isDead() && !actedIds.has(u.id)).length;
    this.atBarEl.innerHTML = `
      <div class="at-header">AMBUSH · C${round}</div>
      <div class="at-mode-card is-ambush">
        <div class="at-mode-title">${readyCount} Ready</div>
        <div class="at-mode-meta">Move or Click Foe</div>
      </div>
    `;
    this.renderUnitCard(selectedUnit);
    this.renderEconomyCard(selectedUnit, null, { mode: 'AMBUSH_SETUP', round, units, actedIds });
    const allActed = units.filter((unit) => !unit.isDead()).every((unit) => actedIds.has(unit.id));
    const roster = units.map((unit, index) => {
      const acted = unit.isDead() || actedIds.has(unit.id);
      const selected = unit === selectedUnit;
      return `
        <button class="ambush-unit-btn${selected ? ' is-selected' : ''}${acted ? ' is-acted' : ''}" type="button"
          data-unit-index="${index}" ${acted || busy ? 'disabled' : ''}>
          <span class="ambush-unit-index">${index + 1}</span>
          <span class="ambush-unit-name">${esc(unit.data.name)}</span>
          <span class="ambush-unit-status">${unit.isDead() ? 'DOWN' : acted ? 'SET' : 'READY'}</span>
        </button>
      `;
    }).join('');
    this.actionBarEl.innerHTML = `
      <div class="ambush-setup-panel">
        <div class="ambush-setup-heading">
          <span>SETUP · CYCLE ${round}</span>
          <span>Position squad members or strike a patrolling enemy directly.</span>
        </div>
        <div class="ambush-unit-roster">${roster}</div>
        <div class="ambush-setup-actions">
          <button id="btn-ambush-hold" class="action-btn" type="button" ${busy || !selectedUnit || actedIds.has(selectedUnit.id) ? 'disabled' : ''}>
            <span class="action-key">[H]</span><span class="action-label">Hold</span>
          </button>
          <button id="btn-ambush-cancel" class="action-btn" type="button" ${busy ? 'disabled' : ''}>
            <span class="action-key">[ESC]</span><span class="action-label">Cancel</span>
          </button>
          ${allActed
            ? `<button id="btn-ambush-next" class="action-btn" type="button" ${busy ? 'disabled' : ''}>
                <span class="action-label">Next Cycle</span>
              </button>
              <button id="btn-ambush-commit" class="action-btn is-primary" type="button" ${busy ? 'disabled' : ''}>
                <span class="action-label">Begin Ambush</span>
              </button>`
            : ''}
        </div>
      </div>
    `;
    this.actionBarEl.querySelectorAll('[data-unit-index]').forEach((button) => {
      button.addEventListener('click', () => onSelect?.(Number(button.dataset.unitIndex)));
    });
    document.getElementById('btn-ambush-hold')?.addEventListener('click', () => onHold?.());
    document.getElementById('btn-ambush-cancel')?.addEventListener('click', () => onCancel?.());
    document.getElementById('btn-ambush-next')?.addEventListener('click', () => onNextRound?.());
    document.getElementById('btn-ambush-commit')?.addEventListener('click', () => onCommit?.());
  }

  updateAmbushSetupAvailability(available) {
    const button = document.getElementById('btn-start-ambush');
    if (button) button.disabled = !available;
  }

  updateFreeRoamStrikeReady(targetUnit) {
    const btn = document.getElementById('btn-field-strike');
    const lbl = document.getElementById('field-strike-label');
    if (!btn || !lbl) return;
    const ready = Boolean(targetUnit);
    btn.classList.toggle('is-ready', ready);
    lbl.textContent = ready ? `Strike ${targetUnit.data.name}` : 'Field Strike';
  }

  showEncounterBanner(opening) {
    const label =
      opening === 'PREEMPTIVE'
        ? 'PREEMPTIVE STRIKE!'
        : opening === 'AMBUSH'
        ? 'AMBUSH!'
        : 'ENCOUNTER!';
    const cls = opening === 'PREEMPTIVE' ? 'preemptive' : opening === 'AMBUSH' ? 'ambush' : 'standard';
    const banner = document.createElement('div');
    banner.className = `encounter-banner ${cls}`;
    banner.textContent = label;
    document.getElementById('app')?.appendChild(banner);
    gsap.timeline({
      onComplete: () => banner.remove()
    }).fromTo(banner, {
      opacity: 0,
      scale: 0.82,
      y: 12
    }, {
      opacity: 1,
      scale: 1,
      y: 0,
      duration: gsapDuration(220),
      ease: 'back.out(2)'
    }).to(banner, {
      opacity: 0,
      scale: 1.08,
      y: -18,
      duration: gsapDuration(180),
      ease: 'power2.in'
    }, gsapDuration(720));
  }

  render(payload) {
    this.latestPayload = payload;
    this.atBarEl.classList.remove('is-compact');
    if (payload.damageLabMode) {
      this.setFloorReadout('DAMAGE LAB', '1-ROOM');
    } else {
      const waveNum = payload.wave || 1;
      const maxW = payload.maxWaves || 3;
      this.setFloorReadout(`FLOOR ${String(waveNum).padStart(2, '0')}/${String(maxW).padStart(2, '0')}`, 'COMBAT');
    }

    this.renderATBar(payload.turnOrder || [], payload.wave || 1, payload.maxWaves || 3);
    this.renderUnitCard(payload.activeUnit);
    this.renderEconomyCard(payload.activeUnit, payload.state);
    this.renderActionBar(payload.activeUnit, payload.state);
    this.renderCombatLog(payload.logs || []);

    if (payload.state === CombatState.BATTLE_END) {
      const won = payload.winner === Faction.RADIANT;
      const wave = payload.wave || 1;
      const maxWaves = payload.maxWaves || 3;
      if (won && wave < maxWaves) {
        this.battleEndTitleEl.textContent = `Wave ${wave} Cleared!`;
        this.battleEndSubtitleEl.textContent = `Radiant Squad auto-revived & cooldowns reset. Ready for Wave ${wave + 1}/${maxWaves}.`;
        this.btnRedeploy.textContent = `Next Skirmish (Wave ${wave + 1})`;
        this.btnRedeploy.dataset.nextWave = String(wave + 1);
      } else if (won) {
        this.battleEndTitleEl.textContent = 'Skirmish Series Complete!';
        this.battleEndSubtitleEl.textContent = 'All 3 escalating Magitech-AI waves neutralized.';
        this.btnRedeploy.textContent = 'Start New Wave 1';
        this.btnRedeploy.dataset.nextWave = '1';
      } else {
        this.battleEndTitleEl.textContent = `Wave ${wave} Failed`;
        this.battleEndSubtitleEl.textContent = 'The Radiant squad fell in combat. Retry this wave.';
        this.btnRedeploy.textContent = `Retry Wave ${wave}`;
        this.btnRedeploy.dataset.nextWave = String(wave);
      }
      if (this.battleEndEl.hidden) this.animateModalOpen(this.battleEndEl);
    } else {
      if (!this.battleEndEl.hidden) this.animateModalClose(this.battleEndEl);
    }
  }

  renderATBar(turnOrder, wave = 1, maxWaves = 3) {
    const bonusLabels = { CRIT: 'CRIT', HEAL: 'HEAL', ZERO_AP: '0 AP' };
    const sig = turnOrder.map((e) => `${e.id}:${e.at}:${e.isGhost ? 1 : 0}`).join('|');
    const shouldAnimate = sig !== this._lastAtSignature;
    this._lastAtSignature = sig;

    const rows = turnOrder
      .map((entry, i) => {
        const isCurrent = i === 0 && !entry.isGhost;
        const isEnemy = entry.faction === Faction.MAGITECH_AI && !entry.isDummy;
        const cls = [
          'at-slot',
          isCurrent ? 'is-current' : '',
          entry.isGhost ? 'is-ghost' : '',
          entry.kind === 'rift' ? 'is-rift' : entry.isDummy ? 'is-dummy' : isEnemy ? 'is-enemy' : 'is-radiant'
        ]
          .filter(Boolean)
          .join(' ');
        const badge = entry.bonus
          ? `<span class="at-bonus-badge ${entry.bonus.toLowerCase()}">${bonusLabels[entry.bonus]}</span>`
          : '';
        const atLabel = entry.isGhost ? `+${entry.at}` : `AT ${entry.at}`;
        const hpPct =
          entry.hp != null && entry.maxHp > 0
            ? Math.max(0, Math.min(100, (entry.hp / entry.maxHp) * 100))
            : null;
        const hpCls = entry.isDummy ? 'dummy' : isEnemy ? 'enemy' : 'radiant';

        return `
          <div class="${cls}" title="${esc(entry.name)} · ${atLabel} · ${fmtElev(entry.elevation)}">
            <span class="at-rank">${i + 1}</span>
            <div class="at-portrait-wrap">
              ${getUnitPortraitSvg(entry.archetype, entry.faction)}
              ${hpPct !== null ? `<span class="at-hp-track"><span class="at-hp-fill ${hpCls}" style="width:${hpPct.toFixed(0)}%"></span></span>` : ''}
            </div>
            <div class="at-info">
              <span class="at-name">${esc(entry.name)}</span>
              <span class="at-meta-row">
                <span class="at-elev">${fmtElev(entry.elevation)}</span>
                <span class="at-at">${atLabel}</span>
              </span>
            </div>
            ${badge}
          </div>
        `;
      })
      .join('');

    this.atBarEl.innerHTML = `<div class="at-header"><span>AT ORDER</span><span class="at-wave-tag">W${wave}/${maxWaves}</span></div><div class="at-list">${rows}</div>`;
    if (shouldAnimate) {
      gsap.fromTo(this.atBarEl.querySelectorAll('.at-slot'), {
        opacity: 0.4,
        x: -6
      }, {
        opacity: 1,
        x: 0,
        duration: gsapDuration(160),
        stagger: 0.02,
        ease: 'power2.out'
      });
    }
  }

  _renderMeleeTray(visible) {
    if (!this.meleeTrayEl) return;
    if (!visible) {
      this.meleeTrayEl.hidden = true;
      this.meleeTrayEl.innerHTML = '';
      return;
    }
    this.meleeTrayEl.hidden = false;
    const dirs = [
      { key: 'auto', label: 'Auto' },
      { key: 'N', label: 'N' },
      { key: 'E', label: 'E' },
      { key: 'S', label: 'S' },
      { key: 'W', label: 'W' }
    ];
    this.meleeTrayEl.innerHTML = `
      <span class="melee-tray-label">ATTACK FROM</span>
      ${dirs
        .map((d) => {
          const active = d.key === 'auto' ? !this.meleeDirection : this.meleeDirection === d.key;
          return `<button class="melee-dir-btn ${active ? 'is-active' : ''}" data-act="melee-direction:${d.key}" type="button">${d.label}</button>`;
        })
        .join('')}
    `;
    this.meleeTrayEl.querySelectorAll('.melee-dir-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const direction = btn.dataset.act.slice(16);
        this.meleeDirection = direction === 'auto' || this.meleeDirection === direction ? null : direction;
        this.onActionSelected?.(btn.dataset.act);
        if (this.latestPayload) {
          this.renderActionBar(this.latestPayload.activeUnit, this.latestPayload.state);
        } else {
          this._renderMeleeTray(true);
        }
      });
    });
  }

  renderActionBar(unit, state) {
    const isPlayerTurn = unit && unit.data.faction === Faction.RADIANT && state === CombatState.PLAYER_INPUT;
    const isMelee = Boolean(isPlayerTurn && !this.stagedAction && this.inputMode === 'melee');
    this._renderMeleeTray(isMelee);

    const prevUnitId = this._lastRenderedUnitId;
    const prevStaged = this._lastStagedState;
    const unitChanged = (unit?.id || null) !== prevUnitId;
    const stagedChanged = Boolean(this.stagedAction) !== prevStaged;
    this._lastRenderedUnitId = unit?.id || null;
    this._lastStagedState = Boolean(this.stagedAction);

    if (!isPlayerTurn) {
      this.actionBarEl.classList.remove('is-combat-actions', 'is-staged-actions', 'is-ambush-setup');
      const msg =
        state === CombatState.AI_THINKING
          ? 'Magitech-AI executing turn…'
          : state === CombatState.EXECUTING_ACTION
          ? 'Resolving action…'
          : 'Advancing AT Timeline…';
      this.actionBarEl.innerHTML = `<div class="action-wait-banner">${getHudIcon('wait', 'tone-cyan')}<span>${msg}</span></div>`;
      return;
    }

    if (this.stagedAction) {
      this.actionBarEl.classList.remove('is-combat-actions', 'is-ambush-setup');
      this.actionBarEl.classList.add('is-staged-actions');
      this.actionBarEl.innerHTML = `
        <div class="confirm-summary">
          <span class="action-key">STAGED ACTION</span>
          <span class="action-label">${esc(this.stagedAction.label)}</span>
          <span class="action-meta">+${this.stagedAction.atDelay} AT Delay</span>
        </div>
        <div class="confirm-buttons">
          <button id="btn-confirm-staged" class="action-btn is-primary" type="button">
            <span class="action-btn-icon tone-cyan">${getHudIcon('action')}</span>
            <span class="action-btn-copy">
              <span class="action-key">[SPC / CLICK]</span>
              <span class="action-label">Confirm</span>
            </span>
          </button>
          <button id="btn-cancel-staged" class="action-btn" type="button">
            <span class="action-btn-copy">
              <span class="action-key">[ESC / RMB]</span>
              <span class="action-label">Cancel</span>
            </span>
          </button>
        </div>
      `;
      document.getElementById('btn-confirm-staged')?.addEventListener('click', () => this.onConfirmAction?.());
      document.getElementById('btn-cancel-staged')?.addEventListener('click', () => this.onCancelAction?.());
      return;
    }

    this.actionBarEl.classList.remove('is-staged-actions', 'is-ambush-setup');
    this.actionBarEl.classList.add('is-combat-actions');

    const proj = BASIC_ATTACKS[unit.data.basicProjectile];
    const melee = BASIC_ATTACKS[unit.data.basicMelee];
    const pinned = unit.hasStatus(StatusType.PINNED);
    const freeLabel = unit.hasZeroApAvailable ? 'FREE' : null;
    const moveRng = unit.getEffectiveMoveRange();

    const projIcon = getSkillIcon(proj);
    const meleeIcon = getSkillIcon(melee);
    const projDmg = proj.basePower ?? proj.baseDamageOverride;
    const meleeDmg = melee.basePower ?? melee.baseDamageOverride;

    const skillCards = unit.data.skills
      .map((sid, idx) => {
        const sk = SKILLS[sid];
        if (!sk) return '';
        const cd = unit.cooldowns.get(sk.id) || 0;
        const iconObj = getSkillIcon(sk);
        const costText = cd > 0 ? `CD ${cd}` : (freeLabel ?? `${sk.apCost}AP`);
        const metaRight = sk.isSupport
          ? 'SUPP'
          : sk.basePower
          ? `${sk.basePower} PWR`
          : `R${sk.range}`;
        return `
      <button class="action-card ${this.inputMode === `skill:${sk.id}` ? 'is-active' : ''} ${iconObj.tone}" data-act="skill${idx}" title="${esc(sk.desc)}" ${!unit.canUseSkill(sk.id) ? 'disabled' : ''}>
        <span class="card-top-row">
          <span class="card-key">${5 + idx}</span>
          <span class="card-cost ${cd > 0 ? 'is-cd' : freeLabel ? 'is-free' : ''}">${costText}</span>
        </span>
        <span class="card-icon-wrap">${iconObj.svg}</span>
        <span class="card-title">${esc(sk.name)}</span>
        <span class="card-sub">${metaRight}</span>
      </button>`;
      })
      .join('');

    this.actionBarEl.innerHTML = `
      <div class="action-utility-grid">
        <button class="util-btn ${this.inputMode === 'move' ? 'is-active' : ''}" data-act="move" title="Move or Sprint" ${!unit.canMove ? 'disabled' : ''}>
          <span class="util-icon tone-cyan">${getHudIcon('move')}</span>
          <span class="util-copy">
            <span class="util-title">Move <kbd>1</kbd></span>
            <span class="util-meta">${unit.canMove && unit.canAct ? `${moveRng}/${moveRng * 2}t` : `${moveRng}t`}</span>
          </span>
        </button>
        <button class="util-btn" data-act="overwatch" title="${pinned ? 'Blocked while Pinned' : 'Reaction fire on enemy movement (Ends Turn)'}" ${!unit.canAct || pinned ? 'disabled' : ''}>
          <span class="util-icon tone-amber">${getHudIcon('overwatch')}</span>
          <span class="util-copy">
            <span class="util-title">Watch <kbd>4</kbd></span>
            <span class="util-meta">${pinned ? 'PINNED' : 'End Turn'}</span>
          </span>
        </button>
        <button class="util-btn" data-act="hunker" title="Doubles active cover defense + status resistance" ${!unit.canAct ? 'disabled' : ''}>
          <span class="util-icon tone-amber">${getHudIcon('hunker')}</span>
          <span class="util-copy">
            <span class="util-title">Hunker <kbd>H</kbd></span>
            <span class="util-meta">2× Cover</span>
          </span>
        </button>
        <button class="util-btn" data-act="wait" title="End turn early (+15 AT)">
          <span class="util-icon tone-cyan">${getHudIcon('wait')}</span>
          <span class="util-copy">
            <span class="util-title">Wait <kbd>SPC</kbd></span>
            <span class="util-meta">+15 AT</span>
          </span>
        </button>
      </div>
      <span class="action-divider" aria-hidden="true"></span>
      <div class="action-skills-strip">
        <button class="action-card ${this.inputMode === 'projectile' ? 'is-active' : ''} ${projIcon.tone}" data-act="projectile" title="${esc(proj.desc)}" ${!unit.canAct ? 'disabled' : ''}>
          <span class="card-top-row">
            <span class="card-key">2</span>
            <span class="card-cost">1AP</span>
          </span>
          <span class="card-icon-wrap">${projIcon.svg}</span>
          <span class="card-title">${esc(proj.name)}</span>
          <span class="card-sub">${projDmg} PWR · R${proj.range}</span>
        </button>
        <button class="action-card ${this.inputMode === 'melee' ? 'is-active' : ''} ${meleeIcon.tone}" data-act="melee" title="${esc(melee.desc)}" ${!unit.canAct ? 'disabled' : ''}>
          <span class="card-top-row">
            <span class="card-key">3</span>
            <span class="card-cost">1AP</span>
          </span>
          <span class="card-icon-wrap">${meleeIcon.svg}</span>
          <span class="card-title">${esc(melee.name)}</span>
          <span class="card-sub">${meleeDmg} PWR · R1</span>
        </button>
        ${skillCards}
      </div>
    `;

    this.actionBarEl.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => this.onActionSelected?.(btn.dataset.act));
    });

    if (unitChanged || stagedChanged) {
      gsap.fromTo(this.actionBarEl.querySelectorAll('.util-btn, .action-card'), {
        opacity: 0.5,
        y: 5
      }, {
        opacity: 1,
        y: 0,
        duration: gsapDuration(140),
        stagger: 0.015,
        ease: 'power2.out'
      });
    }
  }

  renderUnitCard(unit) {
    if (!this.unitCardEl) return;
    if (!unit) {
      this.unitCardEl.innerHTML = `<div class="hud-pod-tab">ACTIVE UNIT</div><div class="unit-card-empty">Advancing timeline…</div>`;
      return;
    }

    const isDummy = Boolean(unit.isDummy);
    const isEnemy = unit.data.faction === Faction.MAGITECH_AI && !isDummy;
    const tabLabel = isDummy ? 'DUMMY TARGET' : isEnemy ? 'HOSTILE UNIT' : 'ACTIVE UNIT';
    const elev = unit.grid?.getElevation?.(unit.gridPos?.x ?? 0, unit.gridPos?.y ?? 0, unit.surfaceId) ?? 0;

    const hpPct = Math.max(0, Math.min(100, (unit.hp / Math.max(1, unit.maxHp)) * 100));
    const armor = unit.getEffectiveArmor ? unit.getEffectiveArmor() : (unit.armor ?? 0);
    const shield = unit.shield ?? 0;
    const shdArmMax = Math.max(10, shield + armor, 6);
    const shdPct = Math.min(100, (shield / shdArmMax) * 100);

    const resolved = unit.getResolvedStats ? unit.getResolvedStats() : null;
    const aim = unit.getEffectiveAim ? unit.getEffectiveAim() : (resolved?.aim ?? 75);
    const mov = unit.getEffectiveMoveRange ? unit.getEffectiveMoveRange() : (resolved?.moveRange ?? 4);
    const eva = resolved?.evasion ?? 5;
    const crt = resolved?.critChance ?? 10;

    const attrChips = resolved
      ? isEnemy || isDummy
        ? `<span class="unit-attr-tag">${esc(unit.data.enemyCategory || 'AI')}</span>`
        : `<span class="unit-attr-tag">STR ${resolved.str} · DEX ${resolved.dex} · INT ${resolved.int} · FAI ${resolved.fai}</span>`
      : '';

    const statusTags = (unit.statuses || [])
      .map((s) => `<span class="unit-status-chip">${esc(s.type.replace('_', ' '))} ${s.turnsLeft}T</span>`)
      .join('');

    this.unitCardEl.innerHTML = `
      <div class="hud-pod-tab ${isEnemy ? 'is-enemy' : ''}">${tabLabel}</div>
      <div class="unit-card-top">
        <div class="unit-portrait-box ${isEnemy ? 'is-enemy' : ''}">
          ${getUnitPortraitSvg(unit.data?.archetype, unit.data?.faction)}
        </div>
        <div class="unit-id-col">
          <div class="unit-card-head">
            <span class="unit-card-name">${esc(unit.data.name)}</span>
            <span class="unit-elev-pill">${fmtElev(elev)}</span>
          </div>
          <div class="unit-bars-stack">
            <div class="vital-row">
              <span class="vital-icon tone-crimson">${getHudIcon('health')}</span>
              <div class="vital-track"><div class="vital-fill hp" style="width:${hpPct.toFixed(0)}%"></div></div>
              <span class="vital-val">${unit.hp}/${unit.maxHp}</span>
            </div>
            <div class="vital-row">
              <span class="vital-icon tone-cyan">${getHudIcon('shield')}</span>
              <div class="vital-track"><div class="vital-fill shield" style="width:${shdPct.toFixed(0)}%"></div></div>
              <span class="vital-val">SHD ${shield} · ARM ${armor}</span>
            </div>
          </div>
        </div>
      </div>
      <div class="unit-telemetry-row">
        <span>AIM <strong>${aim}%</strong></span>
        <span>EVA <strong>${eva}%</strong></span>
        <span>CRT <strong>${crt}%</strong></span>
        <span>MOV <strong>${mov}</strong></span>
        <span>SPD <strong>${unit.spd}</strong></span>
      </div>
      <div class="unit-card-footer">
        ${attrChips}
        ${statusTags}
      </div>
    `;
  }

  renderEconomyCard(unit, _state, modeMeta = null) {
    if (!this.economyCardEl) return;

    if (modeMeta?.mode === 'FREE_ROAM') {
      const keys = modeMeta.dungeonState?.keys ?? 0;
      const haste = modeMeta.dungeonState?.hasteNextCombat;
      this.economyCardEl.innerHTML = `
        <div class="hud-pod-tab">EXPLORATION</div>
        <div class="econ-tiles">
          <div class="econ-tile is-move">
            <span class="econ-num">${modeMeta.wave}/${modeMeta.maxWaves}</span>
            <span class="econ-lbl">FLOOR</span>
          </div>
          <div class="econ-tile ${keys >= 1 ? 'is-action' : 'is-spent'}">
            <span class="econ-num">${keys}/2</span>
            <span class="econ-lbl">KEYS</span>
          </div>
        </div>
        <div class="econ-gauge-row">
          <span class="econ-gauge-lbl">ROAM</span>
          <span class="econ-gauge-val">${haste ? 'HASTE READY' : '1–4 LEADER'}</span>
        </div>
      `;
      return;
    }

    if (modeMeta?.mode === 'AMBUSH_SETUP') {
      const units = modeMeta.units || [];
      const total = units.filter((u) => !u.isDead()).length;
      const ready = units.filter((u) => !u.isDead() && !modeMeta.actedIds?.has(u.id)).length;
      this.economyCardEl.innerHTML = `
        <div class="hud-pod-tab is-amber">AMBUSH SETUP</div>
        <div class="econ-tiles">
          <div class="econ-tile is-move">
            <span class="econ-num">C${modeMeta.round}</span>
            <span class="econ-lbl">CYCLE</span>
          </div>
          <div class="econ-tile ${ready > 0 ? 'is-action' : 'is-spent'}">
            <span class="econ-num">${ready}/${total}</span>
            <span class="econ-lbl">READY</span>
          </div>
        </div>
        <div class="econ-gauge-row">
          <span class="econ-gauge-lbl">ORDER</span>
          <span class="econ-gauge-val">STEALTH PHASE</span>
        </div>
      `;
      return;
    }

    if (!unit) {
      this.economyCardEl.innerHTML = `<div class="hud-pod-tab">TURN ECONOMY</div><div class="unit-card-empty">Timeline…</div>`;
      return;
    }

    const apPct = Math.max(0, Math.min(100, ((unit.ap || 0) / 2) * 100));
    const bonusChip = unit.hasAtCritBonus
      ? '<span class="econ-bonus">AT CRIT</span>'
      : unit.hasZeroApAvailable
      ? '<span class="econ-bonus">0 AP</span>'
      : '';

    this.economyCardEl.innerHTML = `
      <div class="hud-pod-tab">TURN ECONOMY</div>
      <div class="econ-tiles">
        <div class="econ-tile ${unit.canMove ? 'is-move' : 'is-spent'}">
          <span class="econ-top">
            <span class="econ-icon">${getHudIcon('move')}</span>
            <span class="econ-num">${unit.canMove ? '1' : '0'}</span>
          </span>
          <span class="econ-lbl">MOVE</span>
          <span class="econ-sub">${unit.getEffectiveMoveRange()} tiles</span>
        </div>
        <div class="econ-tile ${unit.canAct ? 'is-action' : 'is-spent'}">
          <span class="econ-top">
            <span class="econ-icon">${getHudIcon('action')}</span>
            <span class="econ-num">${unit.canAct ? '1' : '0'}</span>
          </span>
          <span class="econ-lbl">ACTION</span>
          <span class="econ-sub">${unit.hasZeroApAvailable ? 'FREE' : unit.canAct ? 'READY' : 'USED'}</span>
        </div>
      </div>
      <div class="econ-gauge-row">
        <span class="econ-gauge-lbl">AP</span>
        <div class="econ-gauge-track"><div class="econ-gauge-fill" style="width:${apPct.toFixed(0)}%"></div></div>
        <span class="econ-gauge-val">${unit.ap}/2</span>
        ${bonusChip}
      </div>
    `;
  }

  renderCombatLog(logs) {
    if (this.combatLogWrapEl) {
      this.combatLogWrapEl.hidden = !logs || logs.length === 0;
    }
    if (this.logCountEl) {
      this.logCountEl.textContent = String(logs?.length || 0);
    }
    if (!this.combatLogEl) return;
    this.combatLogEl.innerHTML = (logs || [])
      .slice(0, 16)
      .map((l) => `<div class="log-line ${l.tone || 'system'}">${getLogIcon(l.tone)}<span class="log-text">${esc(l.text)}</span></div>`)
      .join('');
  }

  updateUnitPlates(units, grid, projectFn, patrolPods = null) {
    let html = '';
    for (const u of units) {
      if (u.isDead() || !u.mesh.visible) continue;
      if (u.data.faction === Faction.MAGITECH_AI) {
        const c = grid.worldToGrid(u.mesh.position);
        if (!grid.isCellVisible(c.x, c.y)) continue;
      }
      const pos = u.mesh.position.clone();
      pos.y += 1.45;
      const screen = projectFn(pos);
      const pct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
      const factionCls = u.data.faction === Faction.RADIANT ? 'radiant' : 'enemy';

      const tags = [];
      if (u.isOverwatching) tags.push('<span class="plate-tag overwatch">OW</span>');
      for (const st of u.statuses) {
        tags.push(`<span class="plate-tag debuff">${esc(st.type.slice(0, 4))}</span>`);
      }

      let alertHtml = '';
      if (patrolPods && u.data.faction === Faction.MAGITECH_AI) {
        const pod = patrolPods.find((p) => p.units[0] === u);
        if (pod && (pod.alertMeter > 0.02 || pod.state !== 'PATROL')) {
          const isAlert = pod.state === 'ALERT';
          const fillPct = Math.round(Math.min(1, Math.max(0, pod.alertMeter)) * 100);
          alertHtml = `
            <div class="plate-alert-wrap">
              <span class="plate-tag ${isAlert ? 'alert-ex' : 'alert-q'}">${isAlert ? '!' : '?'}</span>
              <div class="plate-alert-track">
                <div class="plate-alert-fill ${isAlert ? 'is-alert' : ''}" style="width:${fillPct}%"></div>
              </div>
            </div>
          `;
        }
      }

      html += `
        <div class="unit-plate" style="left:${screen.x.toFixed(1)}px;top:${screen.y.toFixed(1)}px;">
          <span class="plate-name">${esc(u.data.name)}</span>
          <div class="plate-bars">
            <div class="plate-hp-track"><div class="plate-hp-fill ${factionCls}" style="width:${pct}%"></div></div>
            ${u.shield > 0 ? `<span class="plate-shield-badge">+${u.shield}</span>` : ''}
          </div>
          ${alertHtml}
          ${tags.length ? `<div class="plate-tags">${tags.join('')}</div>` : ''}
        </div>
      `;
    }
    this.unitPlatesEl.innerHTML = html;
  }

  showGhostTargetBadges(matches, projectFn) {
    if (!this.ghostBadgesEl) return;
    if (!matches || matches.length === 0) {
      this.ghostBadgesEl.innerHTML = '';
      return;
    }
    this.ghostBadgesEl.innerHTML = matches
      .map((m) => {
        const pos = m.unit.mesh.position.clone();
        pos.y += 2.05;
        const screen = projectFn(pos);
        const tag = m.flanked ? 'FLANK' : m.coverLabel;
        const cls = m.flanked ? 'ghost-badge' : 'ghost-badge is-covered';
        return `<div class="${cls}" style="left:${screen.x.toFixed(1)}px;top:${screen.y.toFixed(1)}px;">${m.hitChance}% · ${tag}</div>`;
      })
      .join('');
  }

  clearGhostTargetBadges() {
    if (this.ghostBadgesEl) this.ghostBadgesEl.innerHTML = '';
  }

  renderRelicPills(relics) {
    if (!this.relicPillsEl) return;
    this.relicPillsEl.innerHTML = (relics || [])
      .map((r) => `<span class="relic-pill" title="${esc(r.desc)}">${esc(r.name)}</span>`)
      .join('');
  }

  showRelicDraft(choices, onPick) {
    if (!this.relicModalEl || !this.relicDraftGridEl) {
      onPick?.(null);
      return;
    }
    this.relicDraftGridEl.innerHTML = choices
      .map(
        (r) => `
      <button class="relic-card" data-relic="${r.id}" type="button">
        <strong>${esc(r.name)}</strong>
        <span class="relic-card-tag">${esc(r.short)}</span>
        <p>${esc(r.desc)}</p>
      </button>`
      )
      .join('');
    this.animateModalOpen(this.relicModalEl);
    this.relicDraftGridEl.querySelectorAll('.relic-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.animateModalClose(this.relicModalEl);
        onPick?.(btn.dataset.relic);
      });
    });
  }

  setSfxMuted(muted) {
    if (this.btnSfxToggle) {
      this.btnSfxToggle.textContent = muted ? 'SFX: Off' : 'SFX: On';
    }
  }

  _bindEvents() {
    this.btnHudMenu?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleMenuDrawer();
    });

    document.addEventListener('click', (e) => {
      if (!this.isMenuDrawerOpen()) return;
      if (this.menuDrawerEl?.contains(e.target) || this.btnHudMenu?.contains(e.target)) return;
      this.closeMenuDrawer();
    });

    this.btnToggleLog?.addEventListener('click', () => {
      this._logCollapsed = !this._logCollapsed;
      this.combatLogWrapEl?.classList.toggle('is-collapsed', this._logCollapsed);
      this.btnToggleLog.textContent = this._logCollapsed ? 'Show' : 'Hide';
      this.btnToggleLog.setAttribute('aria-expanded', this._logCollapsed ? 'false' : 'true');
    });

    this.btnSpeed?.addEventListener('click', () => {
      const next = TimeScale.speed === 1 ? 2 : 1;
      TimeScale.speed = next;
      this.btnSpeed.textContent = `${next}× Speed`;
      this.onSpeedToggle?.(next);
    });

    this.btnAcademy?.addEventListener('click', () => {
      this.closeMenuDrawer();
      this._renderAcademyTab(this.activeAcademyTab);
      this.animateModalOpen(this.academyModalEl);
    });
    this.btnCloseAcademy?.addEventListener('click', () => {
      this.animateModalClose(this.academyModalEl);
    });
    this.academyModalEl?.querySelectorAll('.academy-tab').forEach((btn) => {
      btn.addEventListener('click', () => this._renderAcademyTab(btn.dataset.tab));
    });

    this.btnMissionSetup?.addEventListener('click', () => {
      this.closeMenuDrawer();
      this.selectedRoom = this.selectRoomType.value;
      this.missionModalEl.querySelectorAll('#mission-room-grid .mission-card').forEach((c) => {
        c.classList.toggle('is-selected', c.dataset.room === this.selectedRoom);
      });
      this.animateModalOpen(this.missionModalEl);
    });
    this.btnCloseMission?.addEventListener('click', () => {
      this.animateModalClose(this.missionModalEl);
    });
    this.missionModalEl?.querySelectorAll('#mission-room-grid .mission-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.selectedRoom = card.dataset.room;
        this.missionModalEl.querySelectorAll('#mission-room-grid .mission-card').forEach((c) => c.classList.remove('is-selected'));
        card.classList.add('is-selected');
      });
    });
    this.missionModalEl?.querySelectorAll('#mission-squad-grid .mission-card').forEach((card) => {
      card.addEventListener('click', () => {
        this.selectedSquad = card.dataset.squad;
        this.missionModalEl.querySelectorAll('#mission-squad-grid .mission-card').forEach((c) => c.classList.remove('is-selected'));
        card.classList.add('is-selected');
      });
    });

    this.btnDeployMission?.addEventListener('click', () => {
      this.animateModalClose(this.missionModalEl);
      this.selectRoomType.value = this.selectedRoom;
      this.onMissionDeploy?.(this.selectedRoom, this.getMissionOptions());
    });

    this.selectRoomType?.addEventListener('change', () => {
      this.selectedRoom = this.selectRoomType.value;
      this.onRoomChange?.(this.selectedRoom, this.getMissionOptions());
    });

    this.btnNewMap?.addEventListener('click', () => {
      this.closeMenuDrawer();
      this.onRoomChange?.(this.selectRoomType.value, this.getMissionOptions());
    });

    this.btnRedeploy?.addEventListener('click', () => {
      this.animateModalClose(this.battleEndEl);
      const nextWave = Number(this.btnRedeploy.dataset.nextWave || 1);
      this.onRedeploy?.(this.selectRoomType.value, this.getMissionOptions(), nextWave);
    });

    this.btnExportActions?.addEventListener('click', () => {
      const payload = this.onExportActionLog?.();
      if (payload) downloadActionLog(payload);
    });
  }

  _renderAcademyTab(tab) {
    this.activeAcademyTab = tab;
    this.academyModalEl.querySelectorAll('.academy-tab').forEach((t) => {
      t.classList.toggle('is-active', t.dataset.tab === tab);
    });

    if (tab === 'squad') {
      const radiants = Object.values(UNIT_BLUEPRINTS).filter((b) => b.faction === Faction.RADIANT);
      this.academyContentEl.innerHTML = `<div class="academy-grid">${radiants
        .map(
          (u) => `
        <div class="academy-card">
          <h3>${u.name}</h3>
          <div>HP ${u.maxHp} · Armor ${u.armor} · SPD ${u.spd} · Move ${u.moveRange}</div>
          <div>Aim ${u.aim}% · Ranged: ${BASIC_ATTACKS[u.basicProjectile].name} · Melee: ${BASIC_ATTACKS[u.basicMelee].name}</div>
          <div style="margin-top:6px;color:var(--ink-secondary)">
            <strong>Skills:</strong> ${u.skills.map((id) => SKILLS[id].name).join(', ')}
          </div>
        </div>`
        )
        .join('')}</div>`;
    } else if (tab === 'armory') {
      this.academyContentEl.innerHTML = `
        <div class="academy-grid">
          <div class="academy-card"><h3>Two-Step Confirm & AT Ghost</h3><div>Click once to preview your action and AT-Bar shift; click again or press Space to commit.</div></div>
          <div class="academy-card"><h3>Cover, Evasion & Affinities</h3><div>Low Cover -20% · High Cover -40% · High Ground ±15% · Flank +25% Crit · 10% Graze · Weak 1.30× / Resist 0.75× · Cap 1.75× (2.25× Staggered).</div></div>
        </div>`;
    } else if (tab === 'research') {
      this.academyContentEl.innerHTML = `
        <div class="academy-grid">
          <div class="academy-card"><h3>Striker-Shell</h3><div>Heavy Shell (Weak: STR/Fire/Poison) · Phase Lunge &amp; Rending Slash (Bleed, Armor Shred W2+).</div></div>
          <div class="academy-card"><h3>Aether-Fusilier</h3><div>Arcane Caster (Weak: FAI/Radiant/DEX) · Suppressive Beam &amp; Arcane Mark (-10% Cover, +15% Aim).</div></div>
          <div class="academy-card"><h3>Archon-Vessel</h3><div>Arcane Caster (Weak: FAI/Radiant/DEX) · Telegraphed Rift (3×3 blast) &amp; Siphon Ward (Shield).</div></div>
        </div>`;
    } else {
      this.academyContentEl.innerHTML = `
        <div class="academy-card">
          <h3>Controls</h3>
          <p>LMB Drag: Orbit · Q/E: 90° Snap · WASD/RMB Drag: Pan · Wheel: Zoom · 1-6: Actions · Space: Confirm/Wait · F9: Debug</p>
        </div>`;
    }
  }
}
