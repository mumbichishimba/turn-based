import { SKILLS } from '../data/skills.js';
import { BASIC_ATTACKS } from '../data/basicAttacks.js';
import { Faction, RADIANT_CLASS_KEYS, UNIT_BLUEPRINTS } from '../data/units.js';
import { StatusType } from '../data/statuses.js';
import {
  WEAPON_TIERS,
  CATALYSTS,
  OFF_HANDS,
  ARMOR_RIGS,
  TROPHY_TOMES,
  CONSUMABLES,
  getThemesForClass,
  getWeaponTheme,
  getWeaponTierData
} from '../data/equipment.js';
import {
  INVENTORY_CONFIG,
  ITEM_CATALOG,
  getItemDef,
  WEAPON_MODS,
  BOSS_SIGNATURE_WEAPONS,
  CRAFTING_BLUEPRINTS,
  CRAFTING_RECIPES,
  OUTPOST_GARRISON_TIERS,
  ENEMY_FACTIONS
} from '../data/inventoryAndDropsData.js';
import {
  getPouchSummary,
  evaluateRecipeAvailability,
  getOutpostTierMeta,
  createEmptyPouch
} from '../data/inventoryManager.js';
import {
  ATTRIBUTE_BREAKPOINTS,
  getBeltSatchelCapacity,
  getUnlockedSkillCount,
  canEquipOffHand
} from '../data/breakpoints.js';
import {
  GUILD_RANKS,
  CLASS_RECOMMENDED_BUILDS,
  RESPEC_COST,
  getNextRankMeta
} from '../data/progression.js';
import { CombatState } from '../battle/combatManager.js';
import { TimeScale } from '../utils/rng.js';
import gsap from 'gsap';
import { gsapDuration, gsapFadeIn, gsapFadeOut } from '../utils/gsapAnimation.js';
import { downloadActionLog } from '../utils/actionLog.js';
import { DUNGEON_FLOOR_TYPES } from '../data/floorTypes.js';
import { SHOWCASE_ROOM_LIST } from '../dungeon/showcaseRooms.js';
import { LANDMARK_STRUCTURES, getLandmarkStructure } from '../dungeon/structures/structureRegistry.js';
import { getHudIcon, getSkillIcon, getUnitPortraitSvg, getLogIcon } from './hudIcons.js';
import { CLASS_ULTIMATES, DIRECTIONAL_ART_TIERS } from '../battle/directionalCombat.js';

const MAP_PREFS_STORAGE_KEY = 'aether_fracture_map_prefs_v1';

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
    this.onLiveStructureSwap = callbacks.onLiveStructureSwap || null;
    this.onMissionDeploy = callbacks.onMissionDeploy || null;
    this.progression = callbacks.progression || null;
    this.onProgressionChanged = callbacks.onProgressionChanged || null;
    this.onDeployActiveSquad = callbacks.onDeployActiveSquad || null;
    this.onReturnToHub = callbacks.onReturnToHub || null;
    this.onOpenPouch = callbacks.onOpenPouch || null;

    this.unitPlatesEl = document.getElementById('unit-plates');
    this.floatingNumbersEl = document.getElementById('floating-numbers');
    this.ghostBadgesEl = document.getElementById('hud-ghost-badges');
    this.atBarEl = document.getElementById('hud-at-bar');
    this.actionBarEl = document.getElementById('hud-action-bar');
    this.unitCardEl = document.getElementById('hud-unit-card');
    this.economyCardEl = document.getElementById('hud-economy-card');
    this.loadoutTrayEl = document.getElementById('hud-loadout-tray');
    this.meleeTrayEl = document.getElementById('hud-melee-tray');
    this.targetStripEl = document.getElementById('hud-target-strip');
    this.floorReadoutEl = document.getElementById('hud-floor-readout');

    this.combatLogWrapEl = document.getElementById('hud-combat-log-wrap');
    this.combatLogEl = document.getElementById('hud-combat-log');
    this.logCountEl = document.getElementById('hud-log-count');
    this.btnToggleLog = document.getElementById('btn-toggle-log');
    this.btnF1Debug = document.getElementById('btn-f1-debug');
    this.hoverTipEl = document.getElementById('hud-hover-tip');

    this.stealthBarEl = document.getElementById('hud-stealth-bar');
    this.stealthScoutPillsEl = document.getElementById('stealth-scout-pills');
    this.btnStealthStance = document.getElementById('btn-stealth-stance');
    this.stealthSuspicionFillEl = document.getElementById('stealth-suspicion-fill');
    this.stealthSuspicionPctEl = document.getElementById('stealth-suspicion-pct');

    this.overwatchBarEl = document.getElementById('hud-overwatch-bar');
    this.overwatchAmbushHintEl = document.getElementById('overwatch-ambush-hint');
    this.btnLaunchAmbush = document.getElementById('btn-launch-ambush');
    this.livePointerPillEl = document.getElementById('live-pointer-pill');

    this.btnHudMenu = document.getElementById('btn-hud-menu');
    this.menuDrawerEl = document.getElementById('hud-menu-drawer');

    this.selectRoomType = document.getElementById('select-room-type');
    this.selectLiveStructure = document.getElementById('select-live-structure');
    this._activeLandmarkLabel = null;
    this.missionRoomGridEl = document.getElementById('mission-room-grid');
    this.btnSpeed = document.getElementById('btn-speed');
    this.btnSfxToggle = document.getElementById('btn-sfx-toggle');
    this.btnPouchInspector = document.getElementById('btn-pouch-inspector');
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

    this.lootSweepBannerEl = document.getElementById('hud-loot-sweep-banner');
    this.pouchModalEl = document.getElementById('hud-pouch-modal');
    this.pouchModalTitleEl = document.getElementById('pouch-modal-title');
    this.pouchModalMetaEl = document.getElementById('pouch-modal-meta');
    this.pouchGridEl = document.getElementById('pouch-grid');
    this.btnClosePouch = document.getElementById('btn-close-pouch');
    this.btnSoulTetherExtract = document.getElementById('btn-soul-tether-extract');

    this.overflowModalEl = document.getElementById('hud-overflow-modal');
    this.overflowIncomingCardEl = document.getElementById('overflow-incoming-card');
    this.overflowPouchGridEl = document.getElementById('overflow-pouch-grid');
    this.btnDiscardIncoming = document.getElementById('btn-discard-incoming');

    this.safeHavenModalEl = document.getElementById('hud-safe-haven-modal');
    this.safeHavenTitleEl = document.getElementById('safe-haven-title');
    this.safeHavenContentEl = document.getElementById('safe-haven-content');
    this.btnHavenExtract = document.getElementById('btn-haven-extract');
    this.btnHavenDeeper = document.getElementById('btn-haven-deeper');

    this.battleEndEl = document.getElementById('hud-battle-end');
    this.battleEndTitleEl = document.getElementById('battle-end-title');
    this.battleEndSubtitleEl = document.getElementById('battle-end-subtitle');
    this.btnRedeploy = document.getElementById('btn-redeploy');
    this.btnReturnToHub = document.getElementById('btn-return-hub');
    this.btnExportActions = document.getElementById('btn-export-actions');

    this.activeStashTab = 'gear';
    this.havenSelectedClass = 'knight';
    this.havenToast = '';

    this._renderFloorTypeOptions();
    this.selectedRoom = this.selectRoomType?.value || 'standard_patrol';
    this.selectedSquad = 'standard';
    this.activeAcademyTab = 'squad';
    this.workshopSelectedClass = 'knight';
    this.workshopToast = '';
    this.resetConfirmArmed = false;
    this.inputMode = 'move';
    this.paladinUltimateMode = 'VERTICAL';
    this.stagedAction = null;
    this.latestPayload = null;
    this.meleeDirection = null;
    this._lastRenderedUnitId = null;
    this._lastStagedState = false;
    this._lastAtSignature = '';
    this._logCollapsed = false;

    this._loadMapPrefs();
    this._bindEvents();
  }

  _renderFloorTypeOptions() {
    if (this.selectRoomType) {
      const floorGroup = `<optgroup label="Stitched Multi-Room Floors">${DUNGEON_FLOOR_TYPES.map(
        (type) => `<option value="${type.id}"${type.id === 'standard_patrol' ? ' selected' : ''}>${esc(type.name)}</option>`
      ).join('')}</optgroup>`;
      const showcaseGroup = `<optgroup label="Showcase Single Rooms (32)">${SHOWCASE_ROOM_LIST.map((r) => {
        const val = r.id === 'room08' ? 'town_hub' : `preview:${r.id}`;
        return `<option value="${val}">${esc(r.label)}</option>`;
      }).join('')}</optgroup>`;
      const legacyGroup = `<optgroup label="Special Arenas"><option value="ruined_courtyard">Cliffside Outpost (Stealth Sandbox)</option><option value="fixed_structure">Fixed Landmark Room (Swappable)</option><option value="ancient_fortress">Ancient Fortress (Multi-Level)</option></optgroup>`;
      this.selectRoomType.innerHTML = `${floorGroup}${showcaseGroup}${legacyGroup}`;
    }

    if (this.selectLiveStructure) {
      this.selectLiveStructure.innerHTML = LANDMARK_STRUCTURES.map(
        (s) => `<option value="${s.id}">Building: ${esc(s.shortName)}</option>`
      ).join('');
    }

    const optLandmark = document.getElementById('opt-landmark-structure');
    if (optLandmark) {
      const prev = optLandmark.value || 'auto';
      optLandmark.innerHTML = `<option value="auto">Auto / Rotate Landmarks</option>${LANDMARK_STRUCTURES.map(
        (s) => `<option value="${s.id}">${esc(s.name)}</option>`
      ).join('')}`;
      if ([...optLandmark.options].some((o) => o.value === prev)) optLandmark.value = prev;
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
        <button class="mission-card" data-room="ruined_courtyard" type="button">
          <strong>Ruined Courtyard (Stealth Sandbox)</strong>
          <span>Vertical-slice 36×36 courtyard with chasm bridge, ramparts, banners, crystals, and stealth hazards.</span>
        </button>`);
      floorCards.push(`
        <button class="mission-card" data-room="fixed_structure" type="button">
          <strong>Fixed Landmark Room</strong>
          <span>36×36 swappable mega-building shell (${LANDMARK_STRUCTURES.length} landmarks: Sanctums, Observatories, Aqueducts, Keeps & more).</span>
        </button>`);
      floorCards.push(`
        <button class="mission-card" data-room="ancient_fortress" type="button">
          <strong>Ancient Fortress</strong>
          <span>Fixed multi-level fortress arena with patrol encounters.</span>
        </button>`);
      this.missionRoomGridEl.innerHTML = floorCards.join('');
    }
  }

  setLiveStructureControl(visible, activeId = null) {
    if (this.selectLiveStructure) {
      this.selectLiveStructure.hidden = !visible;
      if (visible && activeId) {
        const hasOption = [...this.selectLiveStructure.options].some((o) => o.value === activeId);
        if (hasOption) this.selectLiveStructure.value = activeId;
      }
    }
    if (visible && activeId) {
      this._activeLandmarkLabel = getLandmarkStructure(activeId).shortName.toUpperCase();
    } else {
      this._activeLandmarkLabel = null;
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

  _loadMapPrefs() {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(MAP_PREFS_STORAGE_KEY) : null;
      if (!raw) return;
      const prefs = JSON.parse(raw);
      const applySelect = (id, val) => {
        const el = document.getElementById(id);
        if (!el || !val) return;
        if ([...el.options].some((o) => o.value === val)) {
          el.value = val;
        }
      };
      applySelect('opt-exterior-mode', prefs.exteriorMode);
      applySelect('opt-landmark-structure', prefs.landmarkStructure);
      applySelect('opt-dungeon-size', prefs.dungeonSize);
      applySelect('opt-topology', prefs.topology);
      applySelect('opt-bridge-style', prefs.bridgeStyle);
      applySelect('opt-extra-loops', prefs.extraLoops !== undefined ? String(prefs.extraLoops) : null);
      applySelect('opt-elev-variance', prefs.elevVariance !== undefined ? String(prefs.elevVariance) : null);
      applySelect('opt-pbr-theme', prefs.pbrTheme);
      applySelect('opt-room-size', prefs.roomSize);
      applySelect('opt-verticality', prefs.verticality);
      applySelect('opt-cover-density', prefs.coverDensity);
      applySelect('opt-enemy-faction', prefs.enemyFaction);
      applySelect('opt-extraction-mode', prefs.extractionMode);
    } catch {
      // Ignore storage failures in non-browser or restricted environments
    }
  }

  _saveMapPrefs() {
    try {
      if (typeof localStorage === 'undefined') return;
      const prefs = {
        exteriorMode: document.getElementById('opt-exterior-mode')?.value || 'walled',
        landmarkStructure: document.getElementById('opt-landmark-structure')?.value || 'auto',
        dungeonSize: document.getElementById('opt-dungeon-size')?.value || '3x3',
        topology: document.getElementById('opt-topology')?.value || 'branching',
        bridgeStyle: document.getElementById('opt-bridge-style')?.value || 'mixed',
        extraLoops: Number(document.getElementById('opt-extra-loops')?.value ?? 2),
        elevVariance: Number(document.getElementById('opt-elev-variance')?.value ?? 4),
        pbrTheme: document.getElementById('opt-pbr-theme')?.value || 'auto',
        roomSize: document.getElementById('opt-room-size')?.value || 'mixed',
        verticality: document.getElementById('opt-verticality')?.value || 'standard',
        coverDensity: document.getElementById('opt-cover-density')?.value || 'normal',
        enemyFaction: document.getElementById('opt-enemy-faction')?.value || 'auto',
        extractionMode: document.getElementById('opt-extraction-mode')?.value || 'standard'
      };
      localStorage.setItem(MAP_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage failures
    }
  }

  setExteriorMode(mode) {
    const el = document.getElementById('opt-exterior-mode');
    if (el) {
      el.value = mode === 'cliffside' ? 'cliffside' : 'walled';
    }
    this._saveMapPrefs();
  }

  getMissionOptions() {
    return {
      enemySquad: this.selectedSquad,
      dungeonSize: document.getElementById('opt-dungeon-size')?.value || '3x3',
      topology: document.getElementById('opt-topology')?.value || 'branching',
      bridgeStyle: document.getElementById('opt-bridge-style')?.value || 'mixed',
      extraLoops: Number(document.getElementById('opt-extra-loops')?.value ?? 2),
      elevVariance: Number(document.getElementById('opt-elev-variance')?.value ?? 4),
      pbrTheme: document.getElementById('opt-pbr-theme')?.value || 'auto',
      roomSize: document.getElementById('opt-room-size')?.value || 'mixed',
      verticality: document.getElementById('opt-verticality')?.value || 'standard',
      coverDensity: document.getElementById('opt-cover-density')?.value || 'normal',
      cliffside: (document.getElementById('opt-exterior-mode')?.value || 'walled') === 'cliffside',
      landmarkStructure: document.getElementById('opt-landmark-structure')?.value || 'auto',
      enemyFaction: document.getElementById('opt-enemy-faction')?.value || 'auto',
      extractionMode: document.getElementById('opt-extraction-mode')?.value || 'standard',
      fortifiedEnemies: Boolean(this.modFortifiedEl?.checked),
      acceleratedAT: Boolean(this.modAcceleratedEl?.checked)
    };
  }

  isModalOpen() {
    return Boolean(
      (this.academyModalEl && !this.academyModalEl.hidden) ||
      (this.missionModalEl && !this.missionModalEl.hidden) ||
      (this.pouchModalEl && !this.pouchModalEl.hidden) ||
      (this.overflowModalEl && !this.overflowModalEl.hidden) ||
      (this.safeHavenModalEl && !this.safeHavenModalEl.hidden)
    );
  }

  closeModals() {
    this.closeMenuDrawer();
    this.animateModalClose(this.academyModalEl);
    this.animateModalClose(this.missionModalEl);
    this.animateModalClose(this.pouchModalEl);
  }

  openAcademy(tab = this.activeAcademyTab) {
    this.closeMenuDrawer();
    this.activeAcademyTab = tab;
    this._renderAcademyTab(tab);
    this.animateModalOpen(this.academyModalEl);
  }

  openMissionSetup() {
    this.closeMenuDrawer();
    this.selectedRoom = this.selectRoomType.value;
    this.missionModalEl.querySelectorAll('#mission-room-grid .mission-card').forEach((card) => {
      card.classList.toggle('is-selected', card.dataset.room === this.selectedRoom);
    });
    this.animateModalOpen(this.missionModalEl);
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
    this.atBarEl.hidden = false;
    this.combatLogWrapEl.hidden = false;
    if (this._activeLandmarkLabel) {
      this.setFloorReadout(`LANDMARK · ${this._activeLandmarkLabel}`, 'ROAM');
    } else {
      this.setFloorReadout(`FLOOR ${String(wave).padStart(2, '0')}/${String(maxWaves).padStart(2, '0')}`, 'ROAM');
    }
    if (this.meleeTrayEl) {
      this.meleeTrayEl.hidden = true;
      this.meleeTrayEl.innerHTML = '';
    }
    if (this.loadoutTrayEl) {
      this.loadoutTrayEl.hidden = true;
      this.loadoutTrayEl.innerHTML = '';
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
        <span class="action-meta">Leader: ${esc(leader?.data?.name || 'Paladin')}</span>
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

  renderTownHub(leader, units = [], stations = [], onFastTravel = null) {
    this.latestPayload = null;
    this.updateStealthBar({ visible: false });
    this.updateOverwatchAmbushBar({ visible: false });
    this.updatePointerTooltip(null);
    this.setFloorReadout('UPPER CITADEL', 'GUILD HALL');
    this.atBarEl.hidden = true;
    this.combatLogWrapEl.hidden = true;
    this.atBarEl.classList.add('is-compact');
    this.loadoutTrayEl.hidden = true;
    this.meleeTrayEl.hidden = true;
    this.loadoutTrayEl.innerHTML = '';
    this.meleeTrayEl.innerHTML = '';
    this.actionBarEl.classList.remove('is-combat-actions', 'is-staged-actions', 'is-ambush-setup');
    this.renderUnitCard(leader);
    this.renderEconomyCard(leader, null, { mode: 'TOWN_HUB', units });
    this.renderCombatLog([]);
    const travelBtns = stations
      .map(
        (s) =>
          `<button class="town-travel-btn" data-station-id="${s.id}" type="button" title="Fast travel to ${esc(s.title)}">${esc(s.shortLabel || s.title)}</button>`
      )
      .join('');
    this.actionBarEl.innerHTML = `
      <div class="roam-summary town-hub-summary">
        <span class="action-key">VERIDIAN HAVEN HUB</span>
        <span class="action-label">WASD / Click: Move · Shift: Sprint · E: Interact · 1–4: Select</span>
        ${travelBtns ? `<div class="town-fast-travel">${travelBtns}</div>` : '<span class="action-meta">Explore the districts or visit any station.</span>'}
      </div>
    `;
    if (onFastTravel && stations.length > 0) {
      this.actionBarEl.querySelectorAll('.town-travel-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = stations.find((s) => s.id === btn.dataset.stationId);
          if (target) onFastTravel(target);
        });
      });
    }
  }

  renderAmbushSetup({ units, selectedUnit, round, actedIds, busy, onSelect, onHold, onCancel, onCommit, onNextRound }) {
    this.latestPayload = null;
    this.setFloorReadout(`AMBUSH · CYCLE ${round}`, 'SETUP');
    if (this.meleeTrayEl) {
      this.meleeTrayEl.hidden = true;
      this.meleeTrayEl.innerHTML = '';
    }
    if (this.loadoutTrayEl) {
      this.loadoutTrayEl.hidden = true;
      this.loadoutTrayEl.innerHTML = '';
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

  setF1DebugActive(active) {
    this.btnF1Debug?.classList.toggle('is-active', Boolean(active));
  }

  updateStealthBar({ visible = false, units = [], activeScoutId = null, stance = 'WALK', suspicionPct = 0, alertState = 'UNAWARE' } = {}) {
    if (!this.stealthBarEl) return;
    this.stealthBarEl.hidden = !visible;
    if (!visible) return;
    const clampedSusp = Math.max(0, Math.min(100, Math.round(suspicionPct)));
    const lockedBySusp = clampedSusp >= 100;
    if (this.stealthScoutPillsEl) {
      const signature = `${activeScoutId}|${lockedBySusp ? 1 : 0}|${units.map((u) => `${u.id}:${u.isDead() ? 0 : 1}`).join(',')}`;
      if (this._lastStealthSig !== signature) {
        this._lastStealthSig = signature;
        this.stealthScoutPillsEl.innerHTML = units.map((u, idx) => {
          const isActive = u.id === activeScoutId;
          const disabled = u.isDead() || (lockedBySusp && !isActive);
          return `<button type="button" class="scout-swap-btn${isActive ? ' is-active' : ''}" data-scout-idx="${idx}" title="${lockedBySusp ? 'Combat alert reached 100% — scout swap locked' : `Swap scout [${idx + 1}]`}" ${disabled ? 'disabled' : ''}>[${idx + 1}] ${esc(u.data.name.split(' ')[0])}</button>`;
        }).join('');
        this.stealthScoutPillsEl.querySelectorAll('[data-scout-idx]').forEach((btn) => {
          btn.addEventListener('click', () => this.onSwapScout?.(Number(btn.dataset.scoutIdx)));
        });
      }
    }
    if (this.btnStealthStance) {
      this.btnStealthStance.textContent = `${stance} [C]`;
      this.btnStealthStance.classList.toggle('is-sprint', stance === 'SPRINT');
    }
    if (this.stealthSuspicionFillEl) {
      this.stealthSuspicionFillEl.style.width = `${clampedSusp}%`;
    }
    if (this.stealthSuspicionPctEl) {
      this.stealthSuspicionPctEl.textContent = `${clampedSusp}% ${alertState}`;
    }
  }

  updateOverwatchAmbushBar({ visible = false, unitCount = 0, selectedName = '' } = {}) {
    if (!this.overwatchBarEl) return;
    this.overwatchBarEl.hidden = !visible;
    if (!visible) return;
    if (this.overwatchAmbushHintEl) {
      this.overwatchAmbushHintEl.textContent = `${unitCount} operatives deployed${selectedName ? ` · Aiming: ${selectedName}` : ''} · Aim cones with mouse, Space to launch`;
    }
  }

  updatePointerTooltip(info = null) {
    if (!this.livePointerPillEl) return;
    if (!info || !info.summary) {
      this.livePointerPillEl.hidden = true;
      return;
    }
    this.livePointerPillEl.hidden = false;
    const arcCls = info.arc === 'REAR' ? 'is-rear' : info.arc === 'FLANK' ? 'is-flank' : info.arc === 'FRONT' ? 'is-front' : '';
    const arcHtml = info.arc ? `<span class="pill-tag ${arcCls}">${esc(info.arc)}${info.blockPct != null ? ` ${Math.round(info.blockPct * 100)}% BLK` : ''}</span>` : '';
    const hazHtml = info.hazardSummary ? `<span class="pill-tag">${esc(info.hazardSummary)}</span>` : '';
    const covHtml = info.coverSummary ? `<span class="pill-tag">${esc(info.coverSummary)}</span>` : '';
    this.livePointerPillEl.innerHTML = `${arcHtml}${covHtml}${hazHtml}<span>${esc(info.summary)}</span>`;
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

  updatePouchPill(pouchOrSummary) {
    if (!this.btnPouchInspector) return;
    const summary = Array.isArray(pouchOrSummary)
      ? getPouchSummary(pouchOrSummary)
      : (pouchOrSummary || getPouchSummary(createEmptyPouch()));
    const used = summary.usedSlots ?? 0;
    const max = summary.maxSlots ?? INVENTORY_CONFIG.expeditionPouchSlots;
    this.btnPouchInspector.textContent = `Pouch ${used}/${max}`;
    this.btnPouchInspector.classList.toggle('is-full', used >= max);
  }

  showLootSweepBanner(sweep) {
    if (!this.lootSweepBannerEl || !sweep?.text) return;
    this.lootSweepBannerEl.innerHTML = `<span class="sweep-kicker">${esc(sweep.reason || 'ROOM CLEARED')} — LOOT SWEPT</span><span class="sweep-text">${esc(sweep.text)}</span>`;
    this.lootSweepBannerEl.hidden = false;
    clearTimeout(this._sweepBannerTimer);
    this._sweepBannerTimer = setTimeout(() => {
      if (this.lootSweepBannerEl) this.lootSweepBannerEl.hidden = true;
    }, 3400);
  }

  openPouchModal(pouch, { canSoulTether = false, hasSoulTether = false, onDiscard = null, onSoulTether = null } = {}) {
    if (!this.pouchModalEl) return;
    const summary = getPouchSummary(pouch || []);
    this.updatePouchPill(summary);
    if (this.pouchModalTitleEl) {
      this.pouchModalTitleEl.textContent = `Expedition Loot Pouch (${summary.usedSlots}/${summary.maxSlots} · Unbanked)`;
    }
    if (this.pouchModalMetaEl) {
      this.pouchModalMetaEl.textContent = 'Reagents stack ×10 · Mods/Catalysts/Blueprints ×3 · Keystones/Signatures/Relics ×1 · Consumables ×2';
    }
    if (this.btnSoulTetherExtract) {
      this.btnSoulTetherExtract.hidden = !canSoulTether;
      this.btnSoulTetherExtract.disabled = !hasSoulTether;
      this.btnSoulTetherExtract.onclick = () => {
        this.animateModalClose(this.pouchModalEl);
        onSoulTether?.();
      };
    }
    if (this.pouchGridEl) {
      const cells = [];
      for (let i = 0; i < INVENTORY_CONFIG.expeditionPouchSlots; i++) {
        const slot = pouch?.[i];
        if (!slot || !slot.itemId) {
          cells.push(`<div class="pouch-slot is-empty"><span>Empty Slot ${i + 1}</span></div>`);
          continue;
        }
        const def = getItemDef(slot.itemId);
        const cap = def?.stackCap ?? 10;
        cells.push(`
          <div class="pouch-slot">
            <div class="pouch-slot-head">
              <strong>${esc(def?.name || slot.itemId)}</strong>
              <span class="pouch-qty">${slot.count}/${cap}</span>
            </div>
            <div class="ws-op-sub">${esc(def?.category || 'item')}</div>
            <button class="ws-btn is-danger" data-pouch-discard="${i}" type="button">Drop</button>
          </div>
        `);
      }
      this.pouchGridEl.innerHTML = cells.join('');
      this.pouchGridEl.querySelectorAll('[data-pouch-discard]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.pouchDiscard);
          onDiscard?.(idx);
          this.openPouchModal(pouch, { canSoulTether, hasSoulTether, onDiscard, onSoulTether });
        });
      });
    }
    this.animateModalOpen(this.pouchModalEl);
  }

  openOverflowModal(queue = [], pouch = [], onResolve = null) {
    if (!this.overflowModalEl) return;
    if (!queue.length) {
      this.animateModalClose(this.overflowModalEl);
      return;
    }
    const incoming = queue[0];
    const incDef = getItemDef(incoming.itemId);
    if (this.overflowIncomingCardEl) {
      this.overflowIncomingCardEl.innerHTML = `
        <div class="ws-slot-label"><span>Incoming Drop (${queue.length} queued)</span><span>×${incoming.count}</span></div>
        <div><strong>${esc(incDef?.name || incoming.itemId)}</strong> — ${esc(incDef?.desc || incDef?.category || '')}</div>
      `;
    }
    if (this.overflowPouchGridEl) {
      this.overflowPouchGridEl.innerHTML = Array.from({ length: INVENTORY_CONFIG.expeditionPouchSlots }, (_, i) => {
        const slot = pouch?.[i];
        const def = slot ? getItemDef(slot.itemId) : null;
        return `
          <button class="pouch-slot is-swap-target" data-swap-slot="${i}" type="button">
            <div class="pouch-slot-head">
              <strong>${esc(def?.name || slot?.itemId || `Slot ${i + 1}`)}</strong>
              <span class="pouch-qty">×${slot?.count ?? 0}</span>
            </div>
            <div class="ws-op-sub">Click to replace slot ${i + 1}</div>
          </button>
        `;
      }).join('');
      this.overflowPouchGridEl.querySelectorAll('[data-swap-slot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          onResolve?.('replace', Number(btn.dataset.swapSlot));
        });
      });
    }
    if (this.btnDiscardIncoming) {
      this.btnDiscardIncoming.onclick = () => onResolve?.('discard_incoming', -1);
    }
    if (this.overflowModalEl.hidden) this.animateModalOpen(this.overflowModalEl);
  }

  openSafeHavenModal({ completedFloor = 1, nextFloor = 2, pouch = [], progression = null, onBrew = null, onDonate = null, onExtractNow = null, onPressDeeper = null } = {}) {
    if (!this.safeHavenModalEl) return;
    if (this.safeHavenTitleEl) {
      this.safeHavenTitleEl.textContent = `Safe Haven Sanctuary — Floor ${completedFloor} Cleared`;
    }

    const renderBody = () => {
      if (!this.safeHavenContentEl || !progression) return;
      const pouchSummary = getPouchSummary(pouch);
      const classKeys = progression.getActiveSquadKeys();
      if (!classKeys.includes(this.havenSelectedClass)) this.havenSelectedClass = classKeys[0];
      const op = progression.getOperative(this.havenSelectedClass);
      const beltSlots = op?.loadout?.beltSlots || [];
      const beltCap = getBeltSatchelCapacity(op?.attributes?.str ?? 0);
      const pouchReagents = pouchSummary.items.map((it) => `${it.count}× ${it.def?.name || it.itemId}`).join(', ') || 'No reagents in Pouch';

      const opButtons = classKeys.map((k) => {
        const o = progression.getOperative(k);
        return `<button class="ws-btn ${k === this.havenSelectedClass ? 'is-primary' : ''}" data-haven-op="${k}" type="button">${esc(o.name)} (${o.loadout.beltSlots?.length ?? 0}/${getBeltSatchelCapacity(o.attributes.str)})</button>`;
      }).join('');

      const craftCards = Object.values(CRAFTING_RECIPES)
        .filter((r) => CONSUMABLES[r.outputId])
        .map((r) => {
          const check = evaluateRecipeAvailability(r.id, {
            container: pouch,
            currencies: progression.getCurrencies(),
            unlockedBlueprints: progression.state.unlockedBlueprints,
            isSafeHaven: true
          });
          const ingText = (r.ingredients || []).map((g) => `${g.qty}× ${getItemDef(g.itemId)?.name || g.itemId}`).join(' + ');
          return `
            <div class="craft-card">
              <div class="ws-slot-label"><span>${esc(r.name)}</span><span>×${r.outputQty}</span></div>
              <div class="ws-op-sub">${esc(ingText || 'Currencies only')}</div>
              <button class="ws-btn is-primary" data-haven-brew="${r.id}" type="button" ${check.ok ? '' : 'disabled'}>Brew from Pouch → Belt</button>
            </div>
          `;
        })
        .join('');

      const outpostTier = getOutpostTierMeta(progression.state.outpost?.garrisonPoints || 0);
      const donatables = pouchSummary.items.filter((it) => (it.def?.outpostBurnValue ?? 0) > 0);

      this.safeHavenContentEl.innerHTML = `
        <div class="ws-slot-row" style="margin-bottom:8px;">
          <div class="ws-slot-label"><span>Expedition Loot Pouch (${pouchSummary.usedSlots}/${pouchSummary.maxSlots} Unbanked)</span><span>Next: Floor ${nextFloor}</span></div>
          <div class="ws-op-sub">${esc(pouchReagents)}</div>
          <div class="ws-msg-toast">${esc(this.havenToast)}</div>
        </div>
        <div class="ws-slot-row" style="margin-bottom:8px;">
          <div class="ws-slot-label"><span>Field Brewing — Select Operative Belt (${beltSlots.length}/${beltCap} Slots)</span></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">${opButtons}</div>
          <div class="ws-op-sub">Current Belt: ${beltSlots.map((s) => `${getItemDef(s.id)?.name || s.id} ×${s.count}`).join(' · ') || 'Empty'}</div>
        </div>
        <div class="ws-layout-two">
          <div class="ws-panel-box">
            <h4 style="margin:0;color:var(--accent-cyan)">Field Brewing (Uses Pouch Reagents)</h4>
            <div class="haven-craft-list">${craftCards}</div>
          </div>
          <div class="ws-panel-box">
            <h4 style="margin:0;color:var(--accent-amber)">Forward Outpost Ammo Burn Chest (${esc(outpostTier.label)})</h4>
            <div class="ws-op-sub">Garrison Points: ${progression.state.outpost?.garrisonPoints || 0} · Heat Reduction: -${outpostTier.heatReductionPct}% · Heat: ${progression.state.outpost?.heat ?? 25}%</div>
            ${donatables.length
              ? donatables.map((d) => `<button class="ws-btn" data-haven-donate="${d.itemId}" type="button">Donate 1× ${esc(d.def?.name || d.itemId)} (${d.count} in Pouch)</button>`).join('')
              : '<div class="ws-op-sub">No munitions or reagents available to transfer from Pouch.</div>'}
          </div>
        </div>
      `;

      this.safeHavenContentEl.querySelectorAll('[data-haven-op]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.havenSelectedClass = btn.dataset.havenOp;
          renderBody();
        });
      });
      this.safeHavenContentEl.querySelectorAll('[data-haven-brew]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = onBrew?.(btn.dataset.havenBrew, this.havenSelectedClass);
          this.havenToast = res?.ok ? `Brewed ${getItemDef(res.outputId)?.name || res.outputId}!` : (res?.reason || 'Cannot brew.');
          this.updatePouchPill(pouch);
          renderBody();
        });
      });
      this.safeHavenContentEl.querySelectorAll('[data-haven-donate]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = onDonate?.(btn.dataset.havenDonate);
          this.havenToast = res?.ok ? `Transferred to Outpost Chest (Tier ${res.tier}, -${res.heatReductionPct}% Heat).` : (res?.reason || 'Transfer failed.');
          this.updatePouchPill(pouch);
          renderBody();
        });
      });
    };

    if (this.btnHavenExtract) {
      this.btnHavenExtract.onclick = () => {
        this.animateModalClose(this.safeHavenModalEl);
        onExtractNow?.();
      };
    }
    if (this.btnHavenDeeper) {
      this.btnHavenDeeper.onclick = () => {
        this.animateModalClose(this.safeHavenModalEl);
        onPressDeeper?.();
      };
    }
    renderBody();
    this.animateModalOpen(this.safeHavenModalEl);
  }

  render(payload) {
    this.latestPayload = payload;
    this.updateStealthBar({ visible: false });
    this.updateOverwatchAmbushBar({ visible: false });
    if (payload.pouchSummary) this.updatePouchPill(payload.pouchSummary);
    this.atBarEl.classList.remove('is-compact');
    if (payload.damageLabMode) {
      this.setFloorReadout('DAMAGE LAB', '1-ROOM');
    } else if (this._activeLandmarkLabel) {
      this.setFloorReadout(`LANDMARK · ${this._activeLandmarkLabel}`, 'COMBAT');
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
      let summaryText = '';
      if (won && wave < maxWaves) {
        this.battleEndTitleEl.textContent = `Wave ${wave} Cleared!`;
        summaryText = `Radiant Squad advances cleanly. Ready for Wave ${wave + 1}/${maxWaves}.`;
        this.btnRedeploy.textContent = `Next Skirmish (Wave ${wave + 1})`;
        this.btnRedeploy.dataset.nextWave = String(wave + 1);
      } else if (won) {
        this.battleEndTitleEl.textContent = 'Skirmish Series Complete!';
        summaryText = 'All Magitech-AI waves neutralized.';
        this.btnRedeploy.textContent = 'Start New Wave 1';
        this.btnRedeploy.dataset.nextWave = '1';
      } else {
        this.battleEndTitleEl.textContent = `Wave ${wave} Failed`;
        summaryText = 'No XP lost on defeat. Regroup at Academy Workshop or retry.';
        this.btnRedeploy.textContent = `Retry Wave ${wave}`;
        this.btnRedeploy.dataset.nextWave = String(wave);
      }

      if (payload.rewardSummary) {
        const rs = payload.rewardSummary;
        const dropStr = rs.unlockedTrophyDrops?.length
          ? `<div class="end-reward-row" style="color:#fde047"><span>Trophy Unlocked</span><strong>${rs.unlockedTrophyDrops.map((id) => esc(TROPHY_TOMES[id]?.name || id)).join(', ')}</strong></div>`
          : '';
        const pouchStr = rs.bankedLoot?.bankedCount
          ? `<div class="end-reward-row" style="color:#7dd3fc"><span>Pouch Banked to Stash</span><strong>${rs.bankedLoot.bankedCount} stack(s)</strong></div>`
          : rs.wipeSummary?.mode === 'hardcore' && rs.wipeSummary.lostItems?.length
          ? `<div class="end-reward-row" style="color:#fca5a5"><span>Hardcore Wipe</span><strong>${rs.wipeSummary.lostItems.length} stack(s) dropped to Salvage Marker</strong></div>`
          : rs.wipeSummary?.lostItems?.length
          ? `<div class="end-reward-row" style="color:#fcd34d"><span>Standard Wipe (50% Lost)</span><strong>-${rs.wipeSummary.lostItems.length} stack(s) · Boss drops kept</strong></div>`
          : '';
        const opRows = (rs.perOperative || [])
          .map((row) => {
            const badges = [
              row.isReserve ? 'BENCH' : 'SQUAD',
              row.catchUpApplied ? '1.5× CATCH-UP' : '',
              row.rankedUp ? `RANK UP R${row.prevRank}→R${row.newRank}!` : `R${row.newRank}`
            ]
              .filter(Boolean)
              .join(' · ');
            return `<div class="end-reward-row"><span>${esc(row.name)} <small>(${badges})</small></span><strong>+${row.earnedXp} XP</strong></div>`;
          })
          .join('');
        this.battleEndSubtitleEl.innerHTML = `
          <div>${esc(summaryText)}</div>
          <div class="end-rewards-box">
            <div class="end-reward-row"><span>Loot Earned${rs.executionBonusPct ? ` (+${rs.executionBonusPct}% Exec Bonus)` : ''}</span><strong>+${rs.goldEarned} Gold · +${rs.aetherEarned} Aether · +${rs.alloysEarned} Alloys</strong></div>
            ${pouchStr}
            ${dropStr}
            ${opRows}
          </div>
        `;
      } else {
        this.battleEndSubtitleEl.textContent = summaryText;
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

  _renderLoadoutTray(unit, visible) {
    if (!this.loadoutTrayEl) return;
    if (!visible || !unit) {
      this.loadoutTrayEl.hidden = true;
      this.loadoutTrayEl.innerHTML = '';
      return;
    }

    const trophyId = unit.getTrophySkillId ? unit.getTrophySkillId() : null;
    const trophySkill = trophyId ? SKILLS[trophyId] : null;
    const charges = unit.satchelCharges || [];
    const adjacentCaches = this.latestPayload?.adjacentCaches || [];

    if (!trophySkill && charges.length === 0 && adjacentCaches.length === 0 && !unit.activeWeaponCoating) {
      this.loadoutTrayEl.hidden = true;
      this.loadoutTrayEl.innerHTML = '';
      return;
    }

    const parts = [];
    if (trophySkill) {
      const cd = unit.cooldowns.get(trophySkill.id) || 0;
      const ready = unit.canUseSkill(trophySkill.id);
      const activeCls = this.inputMode === `skill:${trophySkill.id}` ? 'is-active' : '';
      const nonMage = unit.isMagicCapable === false;
      const costStr = cd > 0 ? `CD ${cd}` : nonMage ? '2AP · 65% · Miscast!' : '1AP';
      const titleStr = nonMage
        ? `${trophySkill.desc} [NON-MAGE ATTUNEMENT: 2 AP, +15 AT, 65% potency, -35% Aim, 25% Miscast (+35 Self-Vol, 12.5% near Mage)]`
        : trophySkill.desc;
      parts.push(`<span class="loadout-tray-label">TROPHY</span>`);
      parts.push(`
        <button class="loadout-tray-btn is-trophy ${nonMage ? 'is-attune-warn' : ''} ${activeCls}" data-act="trophy" title="${esc(titleStr)}" ${ready ? '' : 'disabled'}>
          <kbd>T</kbd>
          <span>${esc(trophySkill.name)}</span>
          <span>(${costStr})</span>
        </button>
      `);
    }

    if (unit.activeWeaponCoating) {
      const coat = unit.activeWeaponCoating;
      parts.push(`<span class="coating-chip" title="Active Weapon Coating">${coat.element === 'FIRE' ? 'PYRE' : 'VOLT'} (${coat.remainingAttacks})</span>`);
    }

    if (charges.length > 0) {
      if (trophySkill || unit.activeWeaponCoating) parts.push('<span class="loadout-tray-sep" aria-hidden="true"></span>');
      parts.push(`<span class="loadout-tray-label">SATCHEL</span>`);
      const grouped = new Map();
      for (const ch of charges) {
        const entry = grouped.get(ch.id) || { total: 0, unused: 0 };
        const maxS = ch.maxStack ?? 2;
        const rem = ch.count ?? (ch.used ? 0 : 1);
        entry.total += maxS;
        entry.unused += Math.max(0, rem);
        grouped.set(ch.id, entry);
      }
      let assignedHotkey = false;
      for (const [cid, counts] of grouped.entries()) {
        const item = CONSUMABLES[cid];
        if (!item) continue;
        const apCost = unit.getConsumableApCost ? unit.getConsumableApCost(cid) : (item.apCost ?? 1);
        const coatingLocked = Boolean(item.isCoating && unit.coatingUsedThisTurn);
        const canUse = counts.unused > 0 && !coatingLocked && (unit.ap >= apCost || (apCost > 0 && unit.hasZeroApAvailable));
        const activeCls = this.inputMode === `consumable:${cid}` ? 'is-active' : '';
        const kbdTag = !assignedHotkey && canUse ? '<kbd>C</kbd>' : '';
        if (kbdTag) assignedHotkey = true;
        const qtyTag = `${counts.unused}/${counts.total}`;
        const nonMageRelic = Boolean(item.isMagicRelic && unit.isMagicCapable === false);
        const apTag = item.apCost === 0 ? '0AP' : nonMageRelic ? `${apCost}AP!` : `${apCost}AP`;
        parts.push(`
          <button class="loadout-tray-btn ${nonMageRelic ? 'is-attune-warn' : ''} ${activeCls}" data-act="consumable:${cid}" title="${esc(item.desc)} (${apTag})" ${canUse ? '' : 'disabled'}>
            ${kbdTag}
            <span>${esc(item.name)}</span>
            <span>[${qtyTag} · ${apTag}]</span>
          </button>
        `);
      }
    }

    if (adjacentCaches.length > 0) {
      parts.push('<span class="loadout-tray-sep" aria-hidden="true"></span>');
      const canLoot = unit.ap >= 1;
      const activeCls = this.inputMode === 'loot_cache' ? 'is-active' : '';
      parts.push(`
        <button class="loadout-tray-btn is-loot ${activeCls}" data-act="loot_cache" title="Collect adjacent 3D loot cache (1 AP)" ${canLoot ? '' : 'disabled'}>
          <span>Loot Cache (${adjacentCaches.length}) · 1AP</span>
        </button>
      `);
    }

    this.loadoutTrayEl.hidden = false;
    this.loadoutTrayEl.innerHTML = parts.join('');
    this.loadoutTrayEl.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => this.onActionSelected?.(btn.dataset.act));
    });
  }

  renderActionBar(unit, state) {
    const isPlayerTurn = unit && unit.data.faction === Faction.RADIANT && state === CombatState.PLAYER_INPUT;
    const isMelee = Boolean(isPlayerTurn && !this.stagedAction && this.inputMode === 'melee');
    this._renderMeleeTray(isMelee);
    this._renderLoadoutTray(unit, Boolean(isPlayerTurn && !this.stagedAction && !isMelee));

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

    const projId = unit.getBasicProjectileId ? unit.getBasicProjectileId() : unit.data.basicProjectile;
    const meleeId = unit.getBasicMeleeId ? unit.getBasicMeleeId() : unit.data.basicMelee;
    const skillIds = unit.getSkillIds ? unit.getSkillIds() : (unit.data.skills || []);

    const proj = BASIC_ATTACKS[projId];
    const melee = BASIC_ATTACKS[meleeId];
    const pinned = unit.hasStatus(StatusType.PINNED);
    const panicked = unit.hasStatus(StatusType.PANICKED);
    const watchBlocked = pinned || panicked;
    const freeLabel = unit.hasZeroApAvailable ? 'FREE' : null;
    const moveRng = unit.getEffectiveMoveRange();
    const moveMeters = unit.getMaxMoveMeters ? unit.getMaxMoveMeters() : Number(unit.maxMoveMeters ?? moveRng * 2);

    const projIcon = getSkillIcon(proj);
    const meleeIcon = getSkillIcon(melee);
    const projDmg = proj?.basePower ?? proj?.baseDamageOverride ?? unit.data.baseDamage;
    const meleeDmg = melee?.basePower ?? melee?.baseDamageOverride ?? unit.data.baseDamage;
    const projEffRng = (proj?.range ?? 6) + (unit.getEffectiveRangeBonus ? unit.getEffectiveRangeBonus(proj) : 0);
    const directionalCards = Object.entries(DIRECTIONAL_ART_TIERS).map(([tier, cost]) => {
      const cd = unit.cooldowns.get(`directional_${tier.toLowerCase()}`) ?? 0;
      const canUse = unit.canUseDirectionalArt(tier);
      return `
        <button class="action-card ${this.inputMode === `directional:${tier}` ? 'is-active' : ''} tone-cyan" data-act="directional:${tier}" title="360° Free-Aim Directional Art · ${(cost.range * 2).toFixed(0)}m · ${cost.focusCost} Focus · ${cost.cooldown}T CD" ${!canUse ? 'disabled' : ''}>
          <span class="card-top-row"><span class="card-key">AIM</span><span class="card-cost ${cd > 0 ? 'is-cd' : ''}">${cd > 0 ? `CD ${cd}` : `${cost.apCost}AP`}</span></span>
          <span class="card-icon-wrap">${getHudIcon('action')}</span>
          <span class="card-title">${tier} Directional</span>
          <span class="card-sub">${(cost.range * 2).toFixed(0)}m · ${cost.focusCost} FOC</span>
        </button>`;
    }).join('');
    const ultimate = CLASS_ULTIMATES[unit.data.archetype];
    const maxUltUses = this.latestPayload?.maxUltimateUses ?? Infinity;
    const ultimateModes = unit.data.archetype === 'knight'
      ? [['VERTICAL', 'Vertical Cleave'], ['HORIZONTAL', 'Horizontal Sweep']]
      : [['', ultimate?.name || 'Class Ultimate']];
    const ultimateCards = ultimate ? ultimateModes.map(([mode, label]) => {
      const cd = unit.cooldowns.get(ultimate.id) ?? 0;
      const canUse = unit.canUseUltimate(maxUltUses);
      const focusCost = unit.hasParagonUltimateCapstone?.() ? 0 : 2;
      const act = mode ? `ultimate:${mode}` : 'ultimate';
      const isModeActive = this.inputMode === act || (this.inputMode === 'ultimate' && mode && this.paladinUltimateMode === mode);
      const keyTag = mode === 'VERTICAL' ? 'ULT·V' : mode === 'HORIZONTAL' ? 'ULT·H' : 'ULT';
      return `
        <button class="action-card ${isModeActive ? 'is-active' : ''} tone-amber" data-act="${act}" title="${esc(ultimate.name)} · 100% Overdrive · 2 AP · ${focusCost} Focus · 4-turn cooldown · 1T Burnout" ${!canUse ? 'disabled' : ''}>
          <span class="card-top-row"><span class="card-key">${keyTag}</span><span class="card-cost ${cd > 0 ? 'is-cd' : ''}">${cd > 0 ? `CD ${cd}` : '2AP'}</span></span>
          <span class="card-icon-wrap">${getHudIcon('action')}</span>
          <span class="card-title">${esc(label)}</span>
          <span class="card-sub">${Math.floor(unit.overdrive)}% OD · ${focusCost} FOC</span>
        </button>`;
    }).join('') : '';

    const skillCards = skillIds
      .map((sid, idx) => {
        const sk = SKILLS[sid];
        if (!sk) return '';
        const unlocked = unit.isSkillUnlocked ? unit.isSkillUnlocked(idx) : true;
        const reqRank = idx === 1 ? 2 : idx === 2 ? 3 : idx >= 3 ? 5 : 1;
        const cd = unit.cooldowns.get(sk.id) || 0;
        const iconObj = getSkillIcon(sk);
        const costText = !unlocked
          ? `R${reqRank}`
          : cd > 0
          ? `CD ${cd}`
          : (freeLabel ?? `${sk.apCost}AP`);
        const metaRight = !unlocked
          ? `LOCKED`
          : sk.isSupport
          ? 'SUPP'
          : sk.basePower
          ? `${sk.basePower} PWR`
          : `R${sk.range}`;
        const tipText = !unlocked ? `Unlocks at Guild Rank ${reqRank} — ${sk.desc}` : sk.desc;
        return `
      <button class="action-card ${this.inputMode === `skill:${sk.id}` ? 'is-active' : ''} ${!unlocked ? 'is-locked' : ''} ${iconObj.tone}" data-act="skill${idx}" title="${esc(tipText)}" ${!unlocked || !unit.canUseSkill(sk.id) ? 'disabled' : ''}>
        <span class="card-top-row">
          <span class="card-key">${5 + idx}</span>
          <span class="card-cost ${!unlocked ? 'is-lock' : cd > 0 ? 'is-cd' : freeLabel ? 'is-free' : ''}">${costText}</span>
        </span>
        <span class="card-icon-wrap">${iconObj.svg}</span>
        <span class="card-title">${esc(sk.name)}</span>
        <span class="card-sub">${metaRight}</span>
      </button>`;
      })
      .join('');

    const canMoveThisTurn = unit.canMove && !unit.hasMovedThisTurn && !unit.hasStatus(StatusType.IMMOBILIZED);

    this.actionBarEl.innerHTML = `
      <div class="action-utility-grid">
        <button class="util-btn ${this.inputMode === 'move' ? 'is-active' : ''}" data-act="move" title="0 AP Movement up to ${moveMeters.toFixed(1)}m this turn" ${!canMoveThisTurn ? 'disabled' : ''}>
          <span class="util-icon tone-cyan">${getHudIcon('move')}</span>
          <span class="util-copy">
            <span class="util-title">Move <kbd>1</kbd></span>
            <span class="util-meta">0 AP · ${moveMeters.toFixed(1)}m</span>
          </span>
        </button>
        <button class="util-btn ${this.inputMode === 'face' ? 'is-active' : ''}" data-act="face" title="Rotate facing direction (0 AP · Frontal Shield Block ±60°)">
          <span class="util-icon tone-cyan">${getHudIcon('face')}</span>
          <span class="util-copy">
            <span class="util-title">Face <kbd>R</kbd></span>
            <span class="util-meta">0 AP · ±60°</span>
          </span>
        </button>
        <button class="util-btn" data-act="overwatch" title="${panicked ? 'Blocked while Panicked' : pinned ? 'Blocked while Pinned' : 'Reaction fire on enemy movement (1 AP)'}" ${!unit.canAct || watchBlocked ? 'disabled' : ''}>
          <span class="util-icon tone-amber">${getHudIcon('overwatch')}</span>
          <span class="util-copy">
            <span class="util-title">Watch <kbd>4</kbd></span>
            <span class="util-meta">${panicked ? 'PANIC' : pinned ? 'PINNED' : '1 AP'}</span>
          </span>
        </button>
        <button class="util-btn" data-act="take_cover" title="Snap & Brace to nearest CoverAnchorNode within 2.5m (1 AP)" ${!unit.canAct ? 'disabled' : ''}>
          <span class="util-icon tone-amber">${getHudIcon('hunker')}</span>
          <span class="util-copy">
            <span class="util-title">Take Cover <kbd>H</kbd></span>
            <span class="util-meta">1 AP · Snap</span>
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
        <button class="action-card ${this.inputMode === 'projectile' ? 'is-active' : ''} ${projIcon.tone}" data-act="projectile" title="${esc(proj?.desc || '')}" ${!unit.canAct ? 'disabled' : ''}>
          <span class="card-top-row">
            <span class="card-key">2</span>
            <span class="card-cost">1AP</span>
          </span>
          <span class="card-icon-wrap">${projIcon.svg}</span>
          <span class="card-title">${esc(proj?.name || 'Ranged')}</span>
          <span class="card-sub">${projDmg} PWR · R${projEffRng}</span>
        </button>
        <button class="action-card ${this.inputMode === 'melee' ? 'is-active' : ''} ${meleeIcon.tone}" data-act="melee" title="${esc(melee?.desc || '')}" ${!unit.canAct ? 'disabled' : ''}>
          <span class="card-top-row">
            <span class="card-key">3</span>
            <span class="card-cost">1AP</span>
          </span>
          <span class="card-icon-wrap">${meleeIcon.svg}</span>
          <span class="card-title">${esc(melee?.name || 'Melee')}</span>
          <span class="card-sub">${meleeDmg} PWR · R1</span>
        </button>
        ${skillCards}
        ${directionalCards}
        ${ultimateCards}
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
    const moveMeters = unit.getMaxMoveMeters ? unit.getMaxMoveMeters() : Number(unit.maxMoveMeters ?? ((unit.getEffectiveMoveRange ? unit.getEffectiveMoveRange() : (resolved?.moveRange ?? 4)) * 2));
    const eva = unit.getEffectiveEvasion ? unit.getEffectiveEvasion() : (resolved?.evasion ?? 5);
    const crt = resolved?.critChance ?? 10;
    const postureCur = Math.round(unit.posture ?? 0);
    const postureMax = Math.max(25, Math.round(unit.maxPosture ?? (unit.maxPoise ?? 4) * 25));
    const posturePct = Math.max(0, Math.min(100, (postureCur / postureMax) * 100));
    const focusCur = Math.max(0, Math.min(5, Math.round(unit.focus ?? 0)));
    const focusPips = '●'.repeat(focusCur) + '○'.repeat(5 - focusCur);
    const rxnCur = unit.reactionCharges ?? 1;
    const odPct = Math.max(0, Math.min(100, Math.floor(unit.overdrive ?? 0)));
    const staggeredBadge = unit.isStaggered ? '<span class="staggered-badge">STAGGERED (0% BLK)</span>' : '';

    const attrChips = resolved
      ? isEnemy || isDummy
        ? `<span class="unit-attr-tag">${esc(unit.data.enemyCategory || 'AI')} · Facing ${Math.round(unit.facingAngleDeg ?? unit.facingDeg ?? 0)}°</span>`
        : `<span class="unit-attr-tag">STR ${resolved.str} · DEX ${resolved.dex} · INT ${resolved.int} · FAI ${resolved.fai}</span>`
      : '';

    const rankPill = !isEnemy && !isDummy && unit.useProgressionMastery
      ? `<span class="unit-rank-pill" title="Guild Rank ${unit.rank}">R${unit.rank}</span>`
      : '';

    let gearLine = '';
    if (!isEnemy && !isDummy && resolved) {
      const theme = unit.getWeaponTheme ? unit.getWeaponTheme() : getWeaponTheme(null, unit.data.archetype);
      const tierData = getWeaponTierData(resolved.weaponTier || 1);
      const catText = resolved.catalyst ? ` · ${resolved.catalyst.name}` : '';
      const bpPips = (resolved.breakpoints?.unlockedList || [])
        .map((bp) => `<span class="bp-pip" title="${esc(bp.name)}: ${esc(bp.desc)}">${bp.stat.toUpperCase()}${bp.threshold}</span>`)
        .join('');
      const warnTag = resolved.softFloor?.hasPenalty
        ? `<span class="understat-warn" title="${esc(resolved.softFloor.warnings.join(' | '))}">⚠ UNDER-STAT</span>`
        : '';
      gearLine = `<div class="unit-gear-line"><span>${esc(theme.name)} [T${tierData.roman}]${esc(catText)}</span>${bpPips}${warnTag}</div>`;
    }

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
            ${rankPill}
            ${staggeredBadge}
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
            <div class="posture-bar-row" title="Posture accumulates upward; hitting max triggers Stagger (0% Block)">
              <span>POSTURE</span>
              <div class="posture-bar"><div class="posture-bar-fill" style="width:${posturePct.toFixed(0)}%"></div></div>
              <span>${postureCur}/${postureMax}</span>
            </div>
          </div>
        </div>
      </div>
      <div class="unit-telemetry-row">
        <span>AP <strong>${unit.ap ?? 2}/2</strong></span>
        <span>MOVE <strong>${moveMeters.toFixed(1)}m</strong> (0AP)</span>
        <span>FOC <strong title="${focusCur}/5 Focus">${focusPips}</strong></span>
        <span>RXN <strong>${rxnCur}/1</strong></span>
        <span>OD <strong>${odPct}%</strong></span>
      </div>
      ${gearLine}
      <div class="unit-card-footer">
        ${attrChips}
        <span class="unit-attr-tag">AIM ${aim}% · EVA ${eva}% · CRT ${crt}%</span>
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

    if (modeMeta?.mode === 'TOWN_HUB') {
      const ready = (modeMeta.units || []).filter((u) => !u.isDead()).length;
      this.economyCardEl.innerHTML = `
        <div class="hud-pod-tab">GUILD STATUS</div>
        <div class="econ-tiles">
          <div class="econ-tile is-move">
            <span class="econ-num">${ready}</span>
            <span class="econ-lbl">SQUAD READY</span>
          </div>
          <div class="econ-tile is-action">
            <span class="econ-num">SAFE</span>
            <span class="econ-lbl">NO PATROLS</span>
          </div>
        </div>
        <div class="econ-gauge-row">
          <span class="econ-gauge-lbl">NEXT</span>
          <span class="econ-gauge-val">NORTH GATE</span>
        </div>
      `;
      return;
    }

    if (!unit) {
      this.economyCardEl.innerHTML = `<div class="hud-pod-tab">TURN ECONOMY</div><div class="unit-card-empty">Timeline…</div>`;
      return;
    }

    const apPct = Math.max(0, Math.min(100, ((unit.ap || 0) / 2) * 100));
    const moveMeters = unit.getMaxMoveMeters ? unit.getMaxMoveMeters() : Number(unit.maxMoveMeters ?? (unit.getEffectiveMoveRange() * 2));
    const canMoveFree = Boolean(unit.canMove && !unit.hasMovedThisTurn);
    const bonusChip = unit.hasAtCritBonus
      ? '<span class="econ-bonus">AT CRIT</span>'
      : unit.hasZeroApAvailable
      ? '<span class="econ-bonus">0 AP</span>'
      : '';

    this.economyCardEl.innerHTML = `
      <div class="hud-pod-tab">TURN ECONOMY</div>
      <div class="econ-tiles">
        <div class="econ-tile ${canMoveFree ? 'is-move' : 'is-spent'}">
          <span class="econ-top">
            <span class="econ-icon">${getHudIcon('move')}</span>
            <span class="econ-num">${canMoveFree ? `${moveMeters.toFixed(0)}m` : '0m'}</span>
          </span>
          <span class="econ-lbl">MOVE (0 AP)</span>
          <span class="econ-sub">${canMoveFree ? `${moveMeters.toFixed(1)}m READY` : 'MOVED'}</span>
        </div>
        <div class="econ-tile ${unit.ap > 0 ? 'is-action' : 'is-spent'}">
          <span class="econ-top">
            <span class="econ-icon">${getHudIcon('action')}</span>
            <span class="econ-num">${unit.ap ?? 2}</span>
          </span>
          <span class="econ-lbl">PURE AP</span>
          <span class="econ-sub">${unit.hasZeroApAvailable ? 'FREE' : unit.ap > 0 ? `${unit.ap}/2 AP` : 'SPENT'}</span>
        </div>
      </div>
      <div class="econ-gauge-row">
        <span class="econ-gauge-lbl">AP</span>
        <div class="econ-gauge-track"><div class="econ-gauge-fill" style="width:${apPct.toFixed(0)}%"></div></div>
        <span class="econ-gauge-val">${unit.ap ?? 2}/2</span>
        ${bonusChip}
      </div>
      <div class="econ-gauge-row">
        <span class="econ-gauge-lbl">OD</span>
        <div class="econ-gauge-track"><div class="econ-gauge-fill" style="width:${Math.max(0, Math.min(100, unit.overdrive ?? 0)).toFixed(0)}%"></div></div>
        <span class="econ-gauge-val">${Math.floor(unit.overdrive ?? 0)}%</span>
      </div>
      <div class="econ-gauge-row">
        <span class="econ-gauge-lbl">FOC / RXN</span>
        <span class="econ-gauge-val">${unit.focus ?? 0}/5 · RXN ${unit.reactionCharges ?? 1}/1</span>
        ${unit.overdriveExhaustionTurns > 0 ? '<span class="econ-bonus">BURNOUT</span>' : ''}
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
        if (grid?.isNavWorld3D) {
          if (!grid.isWorldPosVisible(u.mesh.position)) continue;
        } else {
          const c = grid.worldToGrid(u.mesh.position);
          if (!grid.isCellVisible(c.x, c.y)) continue;
        }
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

      const poiseMax = Math.max(1, u.maxPoise ?? 6);
      const poisePct = Math.max(0, Math.min(100, ((u.poise ?? poiseMax) / poiseMax) * 100));
      const isStaggered = u.hasStatus?.(StatusType.STAGGERED);
      const poiseHtml = u.data.faction === Faction.MAGITECH_AI
        ? `<div class="plate-poise-track" title="Posture / Poise ${u.poise ?? poiseMax}/${poiseMax}"><div class="plate-poise-fill ${isStaggered ? 'is-staggered' : ''}" style="width:${poisePct.toFixed(0)}%"></div></div>`
        : '';

      html += `
        <div class="unit-plate" style="left:${screen.x.toFixed(1)}px;top:${screen.y.toFixed(1)}px;">
          <span class="plate-name">${esc(u.data.name)}</span>
          <div class="plate-bars">
            <div class="plate-hp-track"><div class="plate-hp-fill ${factionCls}" style="width:${pct}%"></div></div>
            ${u.shield > 0 ? `<span class="plate-shield-badge">+${u.shield}</span>` : ''}
          </div>
          ${poiseHtml}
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
    this.btnF1Debug?.addEventListener('click', () => {
      this.onToggleDebug?.();
    });

    this.btnStealthStance?.addEventListener('click', () => {
      this.onCycleStealthStance?.();
    });

    this.btnLaunchAmbush?.addEventListener('click', () => {
      this.onLaunchAmbush?.();
    });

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
      this.openAcademy();
    });
    this.btnPouchInspector?.addEventListener('click', () => {
      this.closeMenuDrawer();
      this.onOpenPouch?.();
    });
    this.btnClosePouch?.addEventListener('click', () => {
      this.animateModalClose(this.pouchModalEl);
    });
    this.btnCloseAcademy?.addEventListener('click', () => {
      this.animateModalClose(this.academyModalEl);
    });
    this.academyModalEl?.querySelectorAll('.academy-tab').forEach((btn) => {
      btn.addEventListener('click', () => this._renderAcademyTab(btn.dataset.tab));
    });

    this.btnMissionSetup?.addEventListener('click', () => {
      this.openMissionSetup();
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

    [
      'opt-exterior-mode',
      'opt-landmark-structure',
      'opt-dungeon-size',
      'opt-topology',
      'opt-bridge-style',
      'opt-extra-loops',
      'opt-elev-variance',
      'opt-pbr-theme',
      'opt-room-size',
      'opt-verticality',
      'opt-cover-density',
      'opt-enemy-faction',
      'opt-extraction-mode'
    ].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', () => this._saveMapPrefs());
    });

    this.selectLiveStructure?.addEventListener('change', () => {
      this.onLiveStructureSwap?.(this.selectLiveStructure.value);
    });

    this.btnDeployMission?.addEventListener('click', () => {
      this._saveMapPrefs();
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

    this.btnReturnToHub?.addEventListener('click', () => {
      this.animateModalClose(this.battleEndEl);
      this.onReturnToHub?.();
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

    if (!this.progression) {
      const radiants = Object.values(UNIT_BLUEPRINTS).filter((b) => b.faction === Faction.RADIANT);
      this.academyContentEl.innerHTML = `<div class="academy-grid">${radiants
        .map((u) => `<div class="academy-card"><h3>${esc(u.name)}</h3><div>HP ${u.maxHp} · SPD ${u.spd} · Move ${u.moveRange}</div></div>`)
        .join('')}</div>`;
      return;
    }

    const prog = this.progression;
    const currencies = prog.getCurrencies();
    const activeKeys = new Set(prog.getActiveSquadKeys());
    if (!RADIANT_CLASS_KEYS.includes(this.workshopSelectedClass)) {
      this.workshopSelectedClass = RADIANT_CLASS_KEYS[0];
    }

    const op = prog.getOperative(this.workshopSelectedClass);
    const profile = prog.getOperativeCombatProfile(this.workshopSelectedClass);
    const rankMeta = GUILD_RANKS.find((r) => r.rank === op.rank) || GUILD_RANKS[0];
    const nextRank = getNextRankMeta(op.rank);
    const unspent = prog.getUnspentPoints(op.classKey);
    const spent = prog.getSpentPoints(op.classKey);

    const notifyWorkshop = (msg = '') => {
      this.workshopToast = msg;
      this.onProgressionChanged?.();
      this._renderAcademyTab(this.activeAcademyTab);
    };

    const topBar = `
      <div class="workshop-top-bar">
        <div class="currency-group">
          <span class="currency-pill gold">Gold: ${currencies.gold}</span>
          <span class="currency-pill aether">Raw Aether: ${currencies.rawAether}</span>
          <span class="currency-pill alloy">Precursor Alloys: ${currencies.precursorAlloys}</span>
          <span class="currency-pill">Active Squad: ${prog.getActiveSquadKeys().length}/4</span>
        </div>
        <div class="ws-msg-toast">${esc(this.workshopToast)}</div>
      </div>
    `;

    const opStrip = `
      <div class="ws-operative-strip">
        ${RADIANT_CLASS_KEYS.map((key) => {
          const item = prog.getOperative(key);
          const isInSquad = activeKeys.has(key);
          const isSelected = key === this.workshopSelectedClass;
          const pts = prog.getUnspentPoints(key);
          const theme = getWeaponTheme(item.loadout.themeId, key);
          return `
            <button class="ws-op-pill ${isInSquad ? 'is-active' : ''} ${isSelected ? 'is-selected' : ''}" data-ws-op="${key}" type="button">
              <div class="ws-op-head">
                <span>${esc(item.name)}</span>
                <span class="unit-rank-pill">R${item.rank}${pts > 0 ? ` +${pts}` : ''}</span>
              </div>
              <div class="ws-op-sub">${isInSquad ? 'SQUAD' : 'BENCH 1.5×'} · ${esc(theme.slotLabel)} [T${getWeaponTierData(item.loadout.tier).roman}]</div>
            </button>
          `;
        }).join('')}
      </div>
    `;

    let bodyHtml = '';
    if (tab === 'squad') {
      const bpRows = ['str', 'dex', 'int', 'fai']
        .map((stat) => {
          const val = op.attributes[stat] || 0;
          const bps = ATTRIBUTE_BREAKPOINTS[stat]
            .map((bp) => `<span class="bp-pip" style="${val >= bp.threshold ? '' : 'opacity:0.35;border-color:rgba(148,163,184,0.3);color:#94a3b8;'}" title="${esc(bp.desc)}">${bp.threshold}: ${esc(bp.name)}</span>`)
            .join(' ');
          return `
            <div class="ws-stat-row">
              <strong>${stat.toUpperCase()}</strong>
              <span style="font-family:var(--font-mono);font-weight:700">${val}</span>
              <div style="display:flex;gap:4px;flex-wrap:wrap">${bps}</div>
              <button class="ws-btn is-primary" data-alloc-stat="${stat}" type="button" ${unspent <= 0 || val >= 12 ? 'disabled' : ''}>+1</button>
            </div>
          `;
        })
        .join('');

      const rankRows = GUILD_RANKS.map((r) => {
        const unlocked = op.rank >= r.rank;
        return `<div style="font-size:0.72rem;padding:4px 6px;border-radius:4px;background:rgba(20,30,46,0.6);opacity:${unlocked ? '1' : '0.45'};display:flex;justify-content:space-between;gap:8px;">
          <span><strong>R${r.rank} ${esc(r.title)}</strong> (${r.xpRequired} XP)</span>
          <span>${esc(r.unlock)}</span>
        </div>`;
      }).join('');

      const isActive = activeKeys.has(op.classKey);
      const squadSlots = prog.getActiveSquadKeys()
        .map((k, idx) => `<option value="${idx}" ${k === op.classKey ? 'selected' : ''}>Slot ${idx + 1}: ${esc(prog.getOperative(k)?.name)}</option>`)
        .join('');

      bodyHtml = `
        ${topBar}${opStrip}
        <div class="ws-layout-two">
          <div class="ws-panel-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <h3 style="margin:0">${esc(op.name)} · R${op.rank} ${esc(rankMeta.title)}</h3>
                <div class="ws-op-sub">${nextRank ? `${op.xp}/${nextRank.xpRequired} XP to R${nextRank.rank}` : `${op.xp} XP (MAX PARAGON)`} · Unspent Pts: <strong>${unspent}</strong></div>
              </div>
              ${isActive
                ? `<span class="currency-pill aether">Active Squad</span>`
                : `<div style="display:flex;gap:4px;align-items:center;">
                    <select id="ws-swap-slot" class="top-select">${squadSlots}</select>
                    <button id="ws-btn-swap-in" class="ws-btn is-primary" type="button">Swap Into Squad</button>
                  </div>`
              }
            </div>
            ${bpRows}
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
              <button id="ws-btn-auto-assign" class="ws-btn is-primary" type="button" ${unspent <= 0 ? 'disabled' : ''}>Auto-Assign Build (${unspent} pts)</button>
              <button id="ws-btn-respec" class="ws-btn" type="button" ${spent <= 0 ? 'disabled' : ''}>Respec (${RESPEC_COST.gold}G / ${RESPEC_COST.rawAether}AE)</button>
              <button id="ws-btn-reset-campaign" class="ws-btn is-danger" type="button">${this.resetConfirmArmed ? 'Confirm Reset All?' : 'Reset Campaign'}</button>
            </div>
            <div class="ws-op-sub">${esc(CLASS_RECOMMENDED_BUILDS[op.classKey]?.summary || '')}</div>
          </div>
          <div class="ws-panel-box">
            <h4 style="margin:0;color:var(--accent-cyan)">7-Rank Progression & Skill Unlocks</h4>
            ${rankRows}
          </div>
        </div>
      `;
    } else if (tab === 'armory') {
      const themes = getThemesForClass(op.classKey);
      const curTheme = getWeaponTheme(op.loadout.themeId, op.classKey);
      const forgedMax = prog.getForgedTier(curTheme.id);
      const nextTierData = forgedMax < 5 ? WEAPON_TIERS[forgedMax + 1] : null;
      const tierData = WEAPON_TIERS[op.loadout.tier];
      const offHandAllowed = canEquipOffHand(curTheme, op.attributes);
      const satchelCap = getBeltSatchelCapacity(op.attributes.str);
      const unlockedSkillsCount = getUnlockedSkillCount(op.rank);

      const themeOptions = themes
        .map((t) => `<option value="${t.id}" ${t.id === curTheme.id ? 'selected' : ''}>${t.slotLabel}: ${esc(t.name)} (${t.hands}H · ${t.primaryStat.toUpperCase()})</option>`)
        .join('');
      const tierOptions = [1, 2, 3, 4, 5]
        .filter((n) => n <= forgedMax)
        .map((n) => `<option value="${n}" ${n === op.loadout.tier ? 'selected' : ''}>Tier ${WEAPON_TIERS[n].roman}: ${WEAPON_TIERS[n].name} (${Math.round((WEAPON_TIERS[n].dmgMult - 1) * 100)}% DMG · Floor ${WEAPON_TIERS[n].statFloor})</option>`)
        .join('');
      const catOptions = `<option value="">None (Base Element)</option>${prog.state.unlockedCatalysts
        .map((cid) => `<option value="${cid}" ${op.loadout.catalystId === cid ? 'selected' : ''}>${esc(CATALYSTS[cid].name)} (${CATALYSTS[cid].element})</option>`)
        .join('')}`;
      const modOptions = `<option value="">None Equipped</option>${Object.values(WEAPON_MODS)
        .filter((m) => prog.getStashCount(m.id) > 0 || op.loadout.weaponModId === m.id)
        .map((m) => `<option value="${m.id}" ${op.loadout.weaponModId === m.id ? 'selected' : ''}>${esc(m.name)} (${prog.getStashCount(m.id)} in Stash) — ${esc(m.desc)}</option>`)
        .join('')}`;
      const unlockedSigs = prog.state.unlockedSignatureWeapons || [];
      const sigOptions = `<option value="">Standard Class Kit</option>${Object.values(BOSS_SIGNATURE_WEAPONS)
        .map((s) => {
          const owned = unlockedSigs.includes(s.id) || prog.getStashCount(s.id) > 0;
          return `<option value="${s.id}" ${op.loadout.signatureWeaponId === s.id ? 'selected' : ''} ${owned ? '' : 'disabled'}>${esc(s.name)}${owned ? '' : ' [Boss Drop / Blueprint]'}</option>`;
        })
        .join('')}`;
      const offHandOptions = Object.values(OFF_HANDS)
        .map((o) => `<option value="${o.id}" ${op.loadout.offHandId === o.id ? 'selected' : ''}>${esc(o.name)} — ${esc(o.desc)}</option>`)
        .join('');
      const armorOptions = Object.values(ARMOR_RIGS)
        .map((a) => `<option value="${a.id}" ${op.loadout.armorId === a.id ? 'selected' : ''}>${esc(a.name)} — ${esc(a.desc)}</option>`)
        .join('');
      const trophyOptions = `<option value="">None Equipped</option>${prog.state.unlockedTrophies
        .map((tid) => `<option value="${tid}" ${op.loadout.trophyId === tid ? 'selected' : ''}>${esc(TROPHY_TOMES[tid].name)} (3T CD)</option>`)
        .join('')}`;

      const beltSlots = op.loadout.beltSlots || [];
      const satchelSelects = Array.from({ length: satchelCap }, (_, idx) => {
        const slot = beltSlots[idx];
        const curCid = slot?.id || op.loadout.consumables?.[idx] || 'cryo_frost_canister';
        const curCount = slot?.count ?? 2;
        const opts = Object.values(CONSUMABLES)
          .map((c) => {
            const stashQty = prog.getStashCount(c.id);
            return `<option value="${c.id}" ${curCid === c.id ? 'selected' : ''}>${esc(c.name)} (${c.apCost}AP · Stash:${stashQty})</option>`;
          })
          .join('');
        return `<div style="display:flex;gap:4px;align-items:center;"><select class="top-select ws-satchel-select" data-satchel-idx="${idx}">${opts}</select><span class="bp-pip">×${curCount}/2</span></div>`;
      }).join('');

      const kitArtsHtml = curTheme.skills
        .map((sid, idx) => {
          const sk = SKILLS[sid];
          const unlk = idx < unlockedSkillsCount;
          return `<span class="bp-pip" style="${unlk ? '' : 'opacity:0.45;border-color:#64748b;color:#cbd5e1;'}">${idx + 1}. ${esc(sk?.name || sid)} ${unlk ? '' : `(R${idx === 1 ? 2 : idx === 2 ? 3 : 5})`}</span>`;
        })
        .join(' ');

      const floorWarnHtml = profile.softFloor.hasPenalty
        ? `<div class="ws-warn-box">${profile.softFloor.warnings.map((w) => `<div>⚠ ${esc(w)}</div>`).join('')}</div>`
        : '';
      const nonMageTrophyWarn = !profile.isMagicCapable && op.loadout.trophyId
        ? `<div class="ws-op-sub" style="color:#fcd34d;">⚠ Non-Mage Attunement: Trophy Tome costs 2 AP, +15 AT, 65% potency, 25% Miscast (+35 Self-Vol, halved near Mage).</div>`
        : '';

      bodyHtml = `
        ${topBar}${opStrip}
        ${floorWarnHtml}
        <div class="ws-layout-two">
          <div class="ws-panel-box">
            <div class="ws-slot-row">
              <div class="ws-slot-label"><span>1. Primary Weapon Kit (${curTheme.hands}H · ${curTheme.primaryStat.toUpperCase()}+${curTheme.secondaryStat.toUpperCase()})</span></div>
              <select id="ws-gear-theme" class="top-select">${themeOptions}</select>
              <div class="ws-op-sub">${esc(curTheme.desc)}</div>
              <div style="display:flex;gap:4px;flex-wrap:wrap">${kitArtsHtml}</div>
            </div>
            <div class="ws-slot-row">
              <div class="ws-slot-label">
                <span>Chassis Upgrade Tier (${tierData.roman}: ${esc(tierData.name)})</span>
                <span>Forged: ${WEAPON_TIERS[forgedMax].roman}/V</span>
              </div>
              <select id="ws-gear-tier" class="top-select">${tierOptions}</select>
              <div class="ws-op-sub">${esc(tierData.perk)} · Stat Floor: ${tierData.statFloor}</div>
              ${nextTierData
                ? `<button id="ws-btn-forge" class="ws-btn is-primary" type="button">Forge Tier ${nextTierData.roman} (${nextTierData.alloyCost} Alloy · ${nextTierData.aetherCost} AE · ${nextTierData.goldCost}G)</button>`
                : `<span class="bp-pip">Primordial Tier V Maxed</span>`
              }
            </div>
            <div class="ws-slot-row">
              <div class="ws-slot-label"><span>Boss Signature Weapon (Cross-Class Apex)</span></div>
              <select id="ws-gear-sigweapon" class="top-select">${sigOptions}</select>
            </div>
            <div class="ws-slot-row">
              <div class="ws-slot-label"><span>Elemental Catalyst Socket ${tierData.catalystSockets > 0 ? '(Open)' : '(Requires Tier III+)'}</span></div>
              <select id="ws-gear-catalyst" class="top-select" ${tierData.catalystSockets <= 0 ? 'disabled' : ''}>${catOptions}</select>
            </div>
            <div class="ws-slot-row">
              <div class="ws-slot-label"><span>Socketable Weapon Mod</span></div>
              <select id="ws-gear-weaponmod" class="top-select">${modOptions}</select>
            </div>
          </div>
          <div class="ws-panel-box">
            <div class="ws-slot-row">
              <div class="ws-slot-label"><span>2. Off-Hand Module ${offHandAllowed ? '(Available)' : '(2H Locked — Need STR 7)'}</span></div>
              <select id="ws-gear-offhand" class="top-select" ${offHandAllowed ? '' : 'disabled'}>${offHandOptions}</select>
            </div>
            <div class="ws-slot-row">
              <div class="ws-slot-label"><span>3. Armor Rig</span></div>
              <select id="ws-gear-armor" class="top-select">${armorOptions}</select>
            </div>
            <div class="ws-slot-row">
              <div class="ws-slot-label"><span>4. Trophy Skill Slot (Boss Soul Tome · 3T CD)</span></div>
              <select id="ws-gear-trophy" class="top-select">${trophyOptions}</select>
              ${nonMageTrophyWarn}
            </div>
            <div class="ws-slot-row">
              <div class="ws-slot-label">
                <span>5. Belt Satchel (${satchelCap} Slots × 2 Max · +1 at STR 3 &amp; STR 6)</span>
                <button id="ws-btn-refill-belt" class="ws-btn" type="button">Refill from Stash</button>
              </div>
              <div style="display:grid;grid-template-columns:1fr;gap:4px">${satchelSelects}</div>
            </div>
          </div>
        </div>
      `;
    } else if (tab === 'research') {
      const catCards = Object.values(CATALYSTS)
        .map((c) => {
          const unlocked = prog.state.unlockedCatalysts.includes(c.id);
          return `
            <div class="ws-slot-row">
              <div class="ws-slot-label"><span>${esc(c.name)} (${c.element})</span><span>${unlocked ? 'UNLOCKED' : '15 AE'}</span></div>
              <div class="ws-op-sub">${esc(c.desc)}</div>
              ${unlocked
                ? `<span class="bp-pip">Available at Tier III+</span>`
                : `<button class="ws-btn is-primary" data-research-cat="${c.id}" type="button">Synthesize (15 Aether)</button>`
              }
            </div>
          `;
        })
        .join('');

      const trophyCards = Object.values(TROPHY_TOMES)
        .map((t) => {
          const unlocked = prog.state.unlockedTrophies.includes(t.id);
          return `
            <div class="ws-slot-row">
              <div class="ws-slot-label"><span>${esc(t.name)}</span><span>${unlocked ? 'UNLOCKED' : 'Boss Drop / 35 AE'}</span></div>
              <div class="ws-op-sub">Origin: ${esc(t.bossOrigin)} · ${esc(t.desc)}</div>
              ${unlocked
                ? `<span class="bp-pip">Equippable in Armory</span>`
                : `<button class="ws-btn is-primary" data-research-trophy="${t.id}" type="button">Extract Tome (35 Aether)</button>`
              }
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        ${topBar}
        <div class="ws-layout-two">
          <div class="ws-panel-box">
            <h4 style="margin:0;color:var(--accent-cyan)">Catalyst Synthesis</h4>
            ${catCards}
          </div>
          <div class="ws-panel-box">
            <h4 style="margin:0;color:var(--accent-amber)">Boss Soul Tomes (Trophy Slot)</h4>
            ${trophyCards}
          </div>
        </div>
      `;
    } else if (tab === 'stash') {
      const stashTabsMeta = [
        { key: 'gear', label: 'Weapons & Mods' },
        { key: 'tomes_relics', label: 'Tomes & Relics' },
        { key: 'reagents', label: 'Reagents & Carves' },
        { key: 'munitions', label: 'Outpost Munitions' }
      ];
      if (!stashTabsMeta.some((t) => t.key === this.activeStashTab)) {
        this.activeStashTab = 'gear';
      }
      const stashSubTabs = stashTabsMeta
        .map(
          (t) => `<button class="ws-btn ${t.key === this.activeStashTab ? 'is-primary' : ''}" data-stash-tab="${t.key}" type="button">${esc(t.label)}</button>`
        )
        .join('');
      const stashEntries = prog.getStashTab(this.activeStashTab);
      const stashRows = stashEntries.length
        ? stashEntries
            .map(
              (entry) => `
              <div class="ws-slot-row">
                <div class="ws-slot-label">
                  <span>${esc(entry.def.name)}</span>
                  <span>×${entry.count} · Cap/Slot ${entry.def.stackCap ?? 10}</span>
                </div>
                <div class="ws-op-sub">${esc(entry.def.desc || entry.def.category)}</div>
                ${entry.def.outpostBurnValue > 0 ? `<button class="ws-btn" data-outpost-donate="${entry.itemId}" type="button">Transfer 1× to Outpost (+${entry.def.outpostBurnValue} Pts)</button>` : ''}
              </div>
            `
            )
            .join('')
        : `<div class="ws-op-sub">No items stored in this tab yet.</div>`;

      const unlockedBps = prog.state.unlockedBlueprints || [];
      const craftCards = Object.values(CRAFTING_RECIPES)
        .map((r) => {
          const evalMain = evaluateRecipeAvailability(r.id, {
            container: prog.state.stash,
            currencies,
            unlockedBlueprints: unlockedBps,
            useAlt: false,
            isSafeHaven: false
          });
          const evalAlt = r.altIngredients
            ? evaluateRecipeAvailability(r.id, {
                container: prog.state.stash,
                currencies,
                unlockedBlueprints: unlockedBps,
                useAlt: true,
                isSafeHaven: false
              })
            : null;
          const ingText = r.anyCatalystQty
            ? `${r.anyCatalystQty}× Catalyst Core`
            : (r.ingredients || [])
                .map((g) => `${g.qty}× ${getItemDef(g.itemId)?.name || g.itemId} (${prog.getStashCount(g.itemId)})`)
                .join(' + ');
          const altIngText = r.altIngredients
            ? (r.altIngredients || [])
                .map((g) => `${g.qty}× ${getItemDef(g.itemId)?.name || g.itemId} (${prog.getStashCount(g.itemId)})`)
                .join(' + ')
            : '';
          const costTags = [
            ingText,
            r.aetherCost ? `${r.aetherCost} Aether` : '',
            r.goldCost ? `${r.goldCost} Gold` : ''
          ]
            .filter(Boolean)
            .join(' · ');
          const bpLocked = r.requiresBlueprintId && !unlockedBps.includes(r.requiresBlueprintId);
          return `
            <div class="craft-card">
              <div class="ws-slot-label">
                <span>${esc(r.name)} (×${r.outputQty})</span>
                <span>${bpLocked ? 'LOCKED BLUEPRINT' : `In Stash: ${prog.getStashCount(r.outputId)}`}</span>
              </div>
              <div class="ws-op-sub">${esc(costTags)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
                <button class="ws-btn is-primary" data-craft-recipe="${r.id}" data-craft-alt="0" type="button" ${evalMain.ok ? '' : 'disabled'}>Craft</button>
                ${evalAlt ? `<button class="ws-btn" data-craft-recipe="${r.id}" data-craft-alt="1" type="button" ${evalAlt.ok ? '' : 'disabled'}>Alt (${esc(altIngText)})</button>` : ''}
              </div>
            </div>
          `;
        })
        .join('');

      const outpost = prog.state.outpost || { garrisonPoints: 0, tier: 1, heat: 25, heatReductionPct: 0, totalDonated: 0 };
      const tierMeta = getOutpostTierMeta(outpost.garrisonPoints);
      const pct = Math.min(100, Math.round((outpost.garrisonPoints / 120) * 100));
      const burnItems = ['turret_ammo_pack', 'barricade_repair_kit', 'ferry_supply_crate', 'slag_ingot', 'blackpowder_pouch']
        .filter((id) => prog.getStashCount(id) > 0)
        .map((id) => {
          const d = getItemDef(id);
          return `<button class="ws-btn" data-outpost-donate="${id}" type="button">Donate 1× ${esc(d.name)} (${prog.getStashCount(id)}) · +${d.outpostBurnValue} Pts</button>`;
        })
        .join('');

      bodyHtml = `
        ${topBar}
        <div class="ws-layout-two">
          <div class="ws-panel-box">
            <h4 style="margin:0;color:var(--accent-cyan)">Hub &amp; Outpost Unlimited Stash</h4>
            <div class="stash-subtabs">${stashSubTabs}</div>
            <div class="stash-items-list">${stashRows}</div>
          </div>
          <div class="ws-panel-box">
            <h4 style="margin:0;color:var(--accent-amber)">Forward Outpost Ammo Burn Chest</h4>
            <div class="ws-op-sub"><strong>${esc(tierMeta.label)}</strong> · Garrison: ${outpost.garrisonPoints}/120 Pts · Heat: ${outpost.heat}% (-${tierMeta.heatReductionPct}% Accumulated Heat)</div>
            <div class="outpost-meter"><div class="outpost-meter-fill" style="width:${pct}%"></div></div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;">${burnItems || '<span class="ws-op-sub">Farm or craft munitions &amp; kits to stock the Outpost Burn Chest.</span>'}</div>
            <h4 style="margin:8px 0 2px;color:var(--accent-cyan)">Alchemical Brewing &amp; Blueprint Forge</h4>
            <div class="haven-craft-list">${craftCards}</div>
          </div>
        </div>
      `;
    } else {
      const squadCards = prog.getActiveSquadKeys()
        .map((key) => {
          const p = prog.getOperativeCombatProfile(key);
          const beltSlots = p.loadout.beltSlots || [];
          const totalCharges = beltSlots.reduce((s, x) => s + (x.count ?? 0), 0);
          return `
            <div class="ws-slot-row">
              <div class="ws-slot-label"><span>${esc(p.name)} (R${p.rank})</span><span>${esc(p.loadout.theme.name)} [T${p.loadout.tierData.roman}]</span></div>
              <div class="ws-op-sub">STR ${p.attributes.str} · DEX ${p.attributes.dex} · INT ${p.attributes.int} · FAI ${p.attributes.fai} | Armor: ${esc(p.loadout.armorRig.name)} | Satchel: ${beltSlots.length}/${p.satchelCapacity} slots (${totalCharges} items)</div>
              ${p.softFloor.hasPenalty ? `<div class="understat-warn">⚠ ${esc(p.softFloor.warnings[0])}</div>` : '<span class="bp-pip">Build Ready (Meets Soft Floor)</span>'}
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        ${topBar}
        <div class="ws-layout-two">
          <div class="ws-panel-box">
            <h4 style="margin:0;color:var(--accent-cyan)">Active Squad Deployment Readiness (4/4)</h4>
            ${squadCards}
            <button id="ws-btn-deploy-now" class="action-btn is-primary" type="button">Deploy Updated Squad Now</button>
          </div>
          <div class="ws-panel-box">
            <h4 style="margin:0;color:var(--accent-cyan)">Combat Controls & Mechanics</h4>
            <div class="ws-op-sub">1–8: Move (0 AP Meters) / Attacks / Arts · T: Boss Trophy Tome · C: Belt Satchel</div>
            <div class="ws-op-sub">H: Take Cover (1 AP Snap Brace) · Space: Confirm / Wait · Q/E: Camera 90° · F1: Overlay · F9: Debug</div>
            <div class="ws-op-sub">Posture Break -> STAGGERED (0% Block) · Hazard Volatility 100 -> Rupture Burst</div>
          </div>
        </div>
      `;
    }

    this.academyContentEl.innerHTML = bodyHtml;

    // Bind interactive Workshop events
    this.academyContentEl.querySelectorAll('[data-ws-op]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.workshopSelectedClass = btn.dataset.wsOp;
        this.workshopToast = '';
        this.resetConfirmArmed = false;
        this._renderAcademyTab(this.activeAcademyTab);
      });
    });

    this.academyContentEl.querySelectorAll('[data-alloc-stat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = prog.allocateAttribute(op.classKey, btn.dataset.allocStat, 1);
        notifyWorkshop(res.ok ? `${op.name}: +1 ${btn.dataset.allocStat.toUpperCase()}` : res.reason);
      });
    });

    this.academyContentEl.querySelector('#ws-btn-auto-assign')?.addEventListener('click', () => {
      const res = prog.autoAssignBuild(op.classKey);
      notifyWorkshop(res.ok ? `${op.name}: Auto-assigned Class Build!` : res.reason);
    });

    this.academyContentEl.querySelector('#ws-btn-respec')?.addEventListener('click', () => {
      const res = prog.respecOperative(op.classKey);
      notifyWorkshop(res.ok ? `${op.name}: Attributes reset for reallocation.` : res.reason);
    });

    this.academyContentEl.querySelector('#ws-btn-reset-campaign')?.addEventListener('click', () => {
      if (!this.resetConfirmArmed) {
        this.resetConfirmArmed = true;
        this._renderAcademyTab(this.activeAcademyTab);
        return;
      }
      this.resetConfirmArmed = false;
      prog.resetCampaign();
      notifyWorkshop('Campaign reset to Rank 1 Initiates.');
    });

    this.academyContentEl.querySelector('#ws-btn-swap-in')?.addEventListener('click', () => {
      const slotIdx = Number(this.academyContentEl.querySelector('#ws-swap-slot')?.value ?? 3);
      const next = prog.getActiveSquadKeys();
      next[slotIdx] = op.classKey;
      const res = prog.setActiveSquad(next);
      notifyWorkshop(res.ok ? `${op.name} assigned to Active Slot ${slotIdx + 1}.` : res.reason);
    });

    this.academyContentEl.querySelector('#ws-gear-theme')?.addEventListener('change', (e) => {
      const res = prog.equipLoadout(op.classKey, { themeId: e.target.value });
      notifyWorkshop(res.ok ? 'Primary Weapon Kit equipped.' : res.reason);
    });

    this.academyContentEl.querySelector('#ws-gear-tier')?.addEventListener('change', (e) => {
      const res = prog.equipLoadout(op.classKey, { tier: Number(e.target.value) });
      notifyWorkshop(res.ok ? `Chassis set to Tier ${e.target.value}.` : res.reason);
    });

    this.academyContentEl.querySelector('#ws-btn-forge')?.addEventListener('click', () => {
      const curT = getWeaponTheme(op.loadout.themeId, op.classKey);
      const res = prog.forgeWeaponTier(curT.id);
      notifyWorkshop(res.ok ? `${curT.name} forged to Tier ${WEAPON_TIERS[res.newTier].roman}!` : res.reason);
    });

    this.academyContentEl.querySelector('#ws-gear-sigweapon')?.addEventListener('change', (e) => {
      const res = prog.equipLoadout(op.classKey, { signatureWeaponId: e.target.value || null });
      notifyWorkshop(res.ok ? 'Signature Weapon updated.' : res.reason);
    });

    this.academyContentEl.querySelector('#ws-gear-catalyst')?.addEventListener('change', (e) => {
      const res = prog.equipLoadout(op.classKey, { catalystId: e.target.value || null });
      notifyWorkshop(res.ok ? 'Catalyst updated.' : res.reason);
    });

    this.academyContentEl.querySelector('#ws-gear-weaponmod')?.addEventListener('change', (e) => {
      const res = prog.equipLoadout(op.classKey, { weaponModId: e.target.value || null });
      notifyWorkshop(res.ok ? 'Weapon Mod updated.' : res.reason);
    });

    this.academyContentEl.querySelector('#ws-gear-offhand')?.addEventListener('change', (e) => {
      const res = prog.equipLoadout(op.classKey, { offHandId: e.target.value });
      notifyWorkshop(res.ok ? 'Off-Hand updated.' : res.reason);
    });

    this.academyContentEl.querySelector('#ws-gear-armor')?.addEventListener('change', (e) => {
      const res = prog.equipLoadout(op.classKey, { armorId: e.target.value });
      notifyWorkshop(res.ok ? 'Armor Rig equipped.' : res.reason);
    });

    this.academyContentEl.querySelector('#ws-gear-trophy')?.addEventListener('change', (e) => {
      const res = prog.equipLoadout(op.classKey, { trophyId: e.target.value || null });
      notifyWorkshop(res.ok ? 'Trophy Tome slotted.' : res.reason);
    });

    this.academyContentEl.querySelectorAll('.ws-satchel-select').forEach((sel) => {
      sel.addEventListener('change', () => {
        const list = [...this.academyContentEl.querySelectorAll('.ws-satchel-select')].map((s) => s.value);
        const res = prog.equipLoadout(op.classKey, { consumables: list });
        notifyWorkshop(res.ok ? 'Belt Satchel updated.' : res.reason);
      });
    });

    this.academyContentEl.querySelector('#ws-btn-refill-belt')?.addEventListener('click', () => {
      const res = prog.refillOperativeBeltFromStash(op.classKey);
      notifyWorkshop(res.ok ? `Refilled ${res.refilled} consumable charge(s) from Hub Stash.` : res.reason);
    });

    this.academyContentEl.querySelectorAll('[data-stash-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeStashTab = btn.dataset.stashTab;
        this._renderAcademyTab('stash');
      });
    });

    this.academyContentEl.querySelectorAll('[data-craft-recipe]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = prog.craftRecipe(btn.dataset.craftRecipe, { useAlt: btn.dataset.craftAlt === '1' });
        notifyWorkshop(res.ok ? `Crafted ${res.outputQty}× ${getItemDef(res.outputId)?.name || res.outputId}!` : res.reason);
      });
    });

    this.academyContentEl.querySelectorAll('[data-outpost-donate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = prog.donateToOutpost(btn.dataset.outpostDonate, 1);
        notifyWorkshop(
          res.ok
            ? `Donated to Outpost Chest (Tier ${res.tier}, -${res.heatReductionPct}% Heat)!`
            : res.reason
        );
      });
    });

    this.academyContentEl.querySelectorAll('[data-research-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = prog.researchCatalyst(btn.dataset.researchCat);
        notifyWorkshop(res.ok ? 'Catalyst synthesized!' : res.reason);
      });
    });

    this.academyContentEl.querySelectorAll('[data-research-trophy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = prog.synthesizeTrophy(btn.dataset.researchTrophy);
        notifyWorkshop(res.ok ? 'Boss Soul Tome extracted!' : res.reason);
      });
    });

    this.academyContentEl.querySelector('#ws-btn-deploy-now')?.addEventListener('click', () => {
      this.animateModalClose(this.academyModalEl);
      this.onDeployActiveSquad?.();
    });
  }
}
