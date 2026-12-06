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
    this.combatLogEl = document.getElementById('hud-combat-log');
    this.hoverTipEl = document.getElementById('hud-hover-tip');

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
    if (this.seedBadgeEl) this.seedBadgeEl.textContent = `Seed: ${seed}`;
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
    this.hoverTipEl.textContent = text;
    this.hoverTipEl.style.left = `${pos.x + 14}px`;
    this.hoverTipEl.style.top = `${pos.y - 12}px`;
    this.hoverTipEl.hidden = false;
  }

  hideHoverTip() {
    this.hoverTipEl.hidden = true;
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
    this.actionBarEl.classList.remove('is-ambush-setup');
    const keyBadge = dungeonState ? ` · Keys ${dungeonState.keys}/2` : '';
    const buffBadge = dungeonState?.hasteNextCombat ? ' · Haste' : '';
    this.atBarEl.innerHTML = `<div class="at-header">FREE ROAM · Floor ${wave}/${maxWaves}${keyBadge}${buffBadge}</div>`;
    this.renderUnitCard(leader);
    this.actionBarEl.innerHTML = `
      <div class="confirm-summary">
        <span class="action-key">EXPLORATION</span>
        <span class="action-label">WASD / Click · Shift: Sprint · 1–4: Swap</span>
        <span class="action-meta">Leader: ${leader?.data?.name || 'Knight'}</span>
      </div>
      <button id="btn-field-strike" class="action-btn is-primary" type="button">
        <span class="action-key">[SPC / F]</span>
        <span class="action-label" id="field-strike-label">Field Strike</span>
      </button>
      <button id="btn-start-ambush" class="action-btn" type="button" ${setupAvailable ? '' : 'disabled'}>
        <span class="action-key">[P]</span>
        <span class="action-label">Tactical Setup</span>
      </button>
    `;
    document.getElementById('btn-field-strike')?.addEventListener('click', () => onFieldStrike?.());
    document.getElementById('btn-start-ambush')?.addEventListener('click', () => onStartAmbush?.());
  }

  renderAmbushSetup({ units, selectedUnit, round, actedIds, busy, onSelect, onHold, onCancel, onCommit, onNextRound }) {
    this.actionBarEl.classList.add('is-ambush-setup');
    this.atBarEl.innerHTML = `<div class="at-header">AMBUSH SETUP · CYCLE ${round}</div>`;
    this.renderUnitCard(selectedUnit);
    const allActed = units.filter((unit) => !unit.isDead()).every((unit) => actedIds.has(unit.id));
    const roster = units.map((unit, index) => {
      const acted = unit.isDead() || actedIds.has(unit.id);
      const selected = unit === selectedUnit;
      return `
        <button class="ambush-unit-btn${selected ? ' is-selected' : ''}${acted ? ' is-acted' : ''}" type="button"
          data-unit-index="${index}" ${acted || busy ? 'disabled' : ''}>
          <span class="ambush-unit-index">${index + 1}</span>
          <span class="ambush-unit-name">${unit.data.name}</span>
          <span class="ambush-unit-status">${unit.isDead() ? 'DOWN' : acted ? 'SET' : 'READY'}</span>
        </button>
      `;
    }).join('');
    this.actionBarEl.innerHTML = `
      <div class="ambush-setup-panel">
        <div class="ambush-setup-heading">
          <span>SETUP · CYCLE ${round}</span>
          <span>Move or hold each squad member; click an enemy or press F to attack and enter combat.</span>
        </div>
        <div class="ambush-unit-roster">${roster}</div>
        <div class="ambush-setup-actions">
          <button id="btn-ambush-hold" class="action-btn" type="button" ${busy || !selectedUnit || actedIds.has(selectedUnit.id) ? 'disabled' : ''}>
            <span class="action-key">[H]</span><span class="action-label">Hold Position</span>
          </button>
          <button id="btn-ambush-cancel" class="action-btn" type="button" ${busy ? 'disabled' : ''}>
            <span class="action-label">Cancel Setup</span>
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
    this.renderATBar(payload.turnOrder || [], payload.wave || 1, payload.maxWaves || 3);
    this.renderActionBar(payload.activeUnit, payload.state);
    this.renderUnitCard(payload.activeUnit);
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
    const bonusLabels = { CRIT: 'CRIT', HEAL: 'HEAL +25%', ZERO_AP: 'ZERO AP' };
    const rows = turnOrder
      .map((entry, i) => {
        const cls = [
          'at-slot',
          i === 0 && !entry.isGhost ? 'is-current' : '',
          entry.isGhost ? 'is-ghost' : '',
          entry.kind === 'rift' ? 'is-rift' : entry.faction === Faction.MAGITECH_AI ? 'is-enemy' : ''
        ]
          .filter(Boolean)
          .join(' ');
        const hex = `#${entry.color.toString(16).padStart(6, '0')}`;
        const badge = entry.bonus
          ? `<span class="at-bonus-badge ${entry.bonus.toLowerCase()}">${bonusLabels[entry.bonus]}</span>`
          : '';
        const atLabel = entry.isGhost ? `+${entry.at} AT (NEXT)` : `AT ${entry.at}`;
        return `
          <div class="${cls}">
            <span class="at-dot" style="background:${hex}; box-shadow:0 0 8px ${hex}"></span>
            <div class="at-info">
              <span class="at-name">${entry.name}</span>
              <span class="at-meta">${entry.kind === 'rift' ? '3×3 BLAST' : 'UNIT'} · ${atLabel}</span>
            </div>
            ${badge}
          </div>
        `;
      })
      .join('');

    this.atBarEl.innerHTML = `<div class="at-header">AT Timeline · Wave ${wave}/${maxWaves}</div>${rows}`;
    gsap.fromTo(this.atBarEl.querySelectorAll('.at-slot'), {
      opacity: 0,
      x: -8
    }, {
      opacity: 1,
      x: 0,
      duration: gsapDuration(180),
      stagger: 0.025,
      ease: 'power2.out'
    });
  }

  renderActionBar(unit, state) {
    const isPlayerTurn = unit && unit.data.faction === Faction.RADIANT && state === CombatState.PLAYER_INPUT;

    if (!isPlayerTurn) {
      const msg =
        state === CombatState.AI_THINKING
          ? 'Magitech-AI executing turn…'
          : state === CombatState.EXECUTING_ACTION
          ? 'Resolving action…'
          : 'Advancing AT Timeline…';
      this.actionBarEl.innerHTML = `<div class="action-label" style="padding:8px 16px;color:var(--ink-secondary)">${msg}</div>`;
      return;
    }

    if (this.stagedAction) {
      this.actionBarEl.innerHTML = `
        <div class="confirm-summary">
          <span class="action-key">STAGED ACTION</span>
          <span class="action-label">${this.stagedAction.label}</span>
          <span class="action-meta">+${this.stagedAction.atDelay} AT</span>
        </div>
        <button id="btn-confirm-staged" class="action-btn is-primary" type="button">
          <span class="action-key">[SPC / CLICK]</span>
          <span class="action-label">Confirm</span>
        </button>
        <button id="btn-cancel-staged" class="action-btn" type="button" style="min-width:82px">
          <span class="action-key">[ESC / RMB]</span>
          <span class="action-label">Cancel</span>
        </button>
      `;
      document.getElementById('btn-confirm-staged')?.addEventListener('click', () => this.onConfirmAction?.());
      document.getElementById('btn-cancel-staged')?.addEventListener('click', () => this.onCancelAction?.());
      return;
    }

    const proj = BASIC_ATTACKS[unit.data.basicProjectile];
    const melee = BASIC_ATTACKS[unit.data.basicMelee];
    const pinned = unit.hasStatus(StatusType.PINNED);
    const freeLabel = unit.hasZeroApAvailable ? '0 AP (FREE)' : null;
    const moveRng = unit.getEffectiveMoveRange();

    this.actionBarEl.innerHTML = `
      <button class="action-btn ${this.inputMode === 'move' ? 'is-active' : ''}" data-act="move" ${!unit.canMove ? 'disabled' : ''}>
        <span class="action-key">[1] MOVE</span>
        <span class="action-label">${unit.canMove && unit.canAct ? 'Move / Sprint' : 'Move'}</span>
        <span class="action-meta">${unit.canMove && unit.canAct ? `1 Move: ${moveRng} · Sprint: ${moveRng * 2}` : `1 Move · ${moveRng} tiles`}</span>
      </button>
      <button class="action-btn ${this.inputMode === 'projectile' ? 'is-active' : ''}" data-act="projectile" title="${proj.desc}" ${!unit.canAct ? 'disabled' : ''}>
        <span class="action-key">[2] RANGED</span>
        <span class="action-label">${proj.name}</span>
        <span class="action-meta">Action · ${proj.baseDamageOverride} DMG · Rng ${proj.range}</span>
      </button>
      <button class="action-btn ${this.inputMode === 'melee' ? 'is-active' : ''}" data-act="melee" title="${melee.desc}" ${!unit.canAct ? 'disabled' : ''}>
        <span class="action-key">[3] MELEE</span>
        <span class="action-label">${melee.name}</span>
        <span class="action-meta">Action · ${melee.baseDamageOverride} DMG · Rng 1</span>
      </button>
      ${this.inputMode === 'melee' ? `
      <div class="melee-direction-controls" aria-label="Melee approach direction">
        <span class="action-key">ATTACK FROM</span>
        ${['N', 'E', 'S', 'W'].map((direction) => `
          <button class="action-btn melee-direction-btn ${this.meleeDirection === direction ? 'is-active' : ''}" data-act="melee-direction:${direction}" type="button">
            <span class="action-label">${direction}</span>
          </button>`).join('')}
      </div>
      ` : ''}
      <button class="action-btn" data-act="overwatch" ${!unit.canAct || pinned ? 'disabled' : ''}>
        <span class="action-key">[4] OW</span>
        <span class="action-label">Overwatch</span>
        <span class="action-meta">${pinned ? 'PINNED' : 'Ends Turn'}</span>
      </button>
      <button class="action-btn" data-act="hunker" title="Doubles active cover mitigation + 1T status resistance (0 CD)" ${!unit.canAct ? 'disabled' : ''}>
        <span class="action-key">[H] GUARD</span>
        <span class="action-label">Hunker</span>
        <span class="action-meta">2× Cover</span>
      </button>
      ${unit.data.skills
        .map((sid, idx) => {
          const sk = SKILLS[sid];
          if (!sk) return '';
          const cd = unit.cooldowns.get(sk.id) || 0;
          const tag = sk.isSupport ? 'SUPPORT' : `SKILL ${idx + 1}`;
          return `
      <button class="action-btn ${this.inputMode === `skill:${sk.id}` ? 'is-active' : ''}" data-act="skill${idx}" title="${sk.desc}" ${!unit.canUseSkill(sk.id) ? 'disabled' : ''}>
        <span class="action-key">[${5 + idx}] ${tag}</span>
        <span class="action-label">${sk.name}</span>
        <span class="action-meta ${cd > 0 ? 'cd' : ''}">${cd > 0 ? `CD ${cd}` : (freeLabel ?? `${sk.apCost} AP`)}</span>
      </button>`;
        })
        .join('')}
      <button class="action-btn" data-act="wait" style="min-width:68px">
        <span class="action-key">[SPC]</span>
        <span class="action-label">Wait</span>
        <span class="action-meta">+15 AT</span>
      </button>
    `;

    this.actionBarEl.querySelectorAll('.action-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.act?.startsWith('melee-direction:')) {
          const direction = btn.dataset.act.slice(16);
          this.meleeDirection = this.meleeDirection === direction ? null : direction;
        }
        this.onActionSelected?.(btn.dataset.act);
        if (btn.dataset.act?.startsWith('melee-direction:')) this.renderActionBar(unit, state);
      });
    });
    gsap.fromTo(this.actionBarEl.querySelectorAll('.action-btn'), {
      opacity: 0,
      y: 6
    }, {
      opacity: 1,
      y: 0,
      duration: gsapDuration(160),
      stagger: 0.018,
      ease: 'power2.out'
    });
  }

  renderUnitCard(unit) {
    if (!unit) {
      this.unitCardEl.innerHTML = `<div class="ap-label">Advancing timeline…</div>`;
      return;
    }
    const isEnemy = unit.data.faction === Faction.MAGITECH_AI;
    const pips = [0, 1].map((i) => `<span class="ap-pip ${i < unit.ap ? 'filled' : ''}"></span>`).join('');
    const statusTags = unit.statuses
      .map((s) => `<span class="plate-tag debuff">${s.type.replace('_', ' ')} (${s.turnsLeft})</span>`)
      .join('');

    const resolved = unit.getResolvedStats ? unit.getResolvedStats() : null;
    const attrTag = resolved
      ? `<div class="unit-statuses"><span class="plate-tag">${isEnemy ? (unit.data.enemyCategory || 'AI') : `STR ${resolved.str} · DEX ${resolved.dex} · INT ${resolved.int} · FAI ${resolved.fai}`}</span><span class="plate-tag">EVA ${resolved.evasion}% · CRT ${resolved.critChance}%</span></div>`
      : '';

    this.unitCardEl.innerHTML = `
      <div class="unit-card-head">
        <span class="unit-card-name">${unit.data.name}</span>
        <span class="unit-card-faction ${isEnemy ? 'enemy' : ''}">${isEnemy ? 'Magitech-AI' : 'Radiant'}</span>
      </div>
      <div class="ap-row">
        <span class="ap-label">ACTION POINTS</span>
        <div class="ap-pips">${pips}</div>
      </div>
      <div class="unit-stats-grid">
        <div class="unit-stat">HP <strong>${unit.hp}/${unit.maxHp}</strong></div>
        <div class="unit-stat">ARM <strong>${unit.getEffectiveArmor()}</strong></div>
        <div class="unit-stat">SHD <strong>${unit.shield}</strong></div>
        <div class="unit-stat">AIM <strong>${unit.getEffectiveAim()}%</strong></div>
        <div class="unit-stat">MOV <strong>${unit.getEffectiveMoveRange()}</strong></div>
        <div class="unit-stat">SPD <strong>${unit.spd}</strong></div>
      </div>
      ${attrTag}
      ${statusTags ? `<div class="unit-statuses">${statusTags}</div>` : ''}
    `;
    gsap.fromTo(this.unitCardEl.querySelectorAll('.unit-stat'), {
      opacity: 0.45
    }, {
      opacity: 1,
      duration: gsapDuration(180),
      stagger: 0.012,
      ease: 'power1.out'
    });
  }

  renderCombatLog(logs) {
    this.combatLogEl.innerHTML = logs
      .slice(0, 12)
      .map((l) => `<div class="log-line ${l.tone}">${l.text}</div>`)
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
        tags.push(`<span class="plate-tag debuff">${st.type.slice(0, 4)}</span>`);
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
          <span class="plate-name">${u.data.name}</span>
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
      .map((r) => `<span class="relic-pill" title="${r.desc}">${r.name}</span>`)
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
        <strong>${r.name}</strong>
        <span class="relic-card-tag">${r.short}</span>
        <p>${r.desc}</p>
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
    this.btnSpeed?.addEventListener('click', () => {
      const next = TimeScale.speed === 1 ? 2 : 1;
      TimeScale.speed = next;
      this.btnSpeed.textContent = `${next}× Speed`;
      this.onSpeedToggle?.(next);
    });

    this.btnAcademy?.addEventListener('click', () => {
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
