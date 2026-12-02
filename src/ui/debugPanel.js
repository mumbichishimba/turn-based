import { Faction } from '../data/units.js';
import { getPerfSnapshot } from '../scene/assetCache.js';

export class DebugPanel {
  constructor(combatManager, getRoomAndOptions, onRefresh, onJumpWave = null, renderer = null) {
    this.combatManager = combatManager;
    this.getRoomAndOptions = getRoomAndOptions;
    this.onRefresh = onRefresh;
    this.onJumpWave = onJumpWave;
    this.renderer = renderer;
    this.el = document.getElementById('hud-debug-panel');

    this._render();
  }

  toggle() {
    if (!this.el) return;
    this.el.hidden = !this.el.hidden;
    if (!this.el.hidden) this.updatePerf();
  }

  show() {
    if (this.el) {
      this.el.hidden = false;
      this.updatePerf();
    }
  }

  updatePerf() {
    if (!this.renderer || !this.el || this.el.hidden) return;
    const snap = getPerfSnapshot(this.renderer);
    const perfEl = document.getElementById('dbg-perf');
    if (perfEl) {
      perfEl.textContent = `Calls: ${snap.drawCalls} · Geos: ${snap.geometries} · Tex: ${snap.textures}`;
    }
  }

  _render() {
    if (!this.el) return;
    this.el.innerHTML = `
      <div class="debug-title">DEBUG [F9]</div>
      <div id="dbg-perf" class="seed-badge">Calls: - · Geos: -</div>
      <button id="dbg-fow" class="top-btn" type="button">Toggle FoW</button>
      <div class="debug-row">
        <button data-wave="1" class="top-btn dbg-wave" type="button">W1</button>
        <button data-wave="2" class="top-btn dbg-wave" type="button">W2</button>
        <button data-wave="3" class="top-btn dbg-wave" type="button">W3</button>
      </div>
      <button id="dbg-kill" class="top-btn" type="button">Kill Enemy (99)</button>
      <button id="dbg-ap" class="top-btn" type="button">Refill Squad AP</button>
    `;

    document.getElementById('dbg-fow')?.addEventListener('click', () => {
      this.combatManager.toggleFoW();
      this.onRefresh?.();
    });

    this.el.querySelectorAll('.dbg-wave').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wave = Number(btn.dataset.wave);
        if (this.onJumpWave) {
          this.onJumpWave(wave);
        } else {
          const { room, options } = this.getRoomAndOptions();
          this.combatManager.startBattle(room, options, wave);
        }
        this.onRefresh?.();
      });
    });

    document.getElementById('dbg-kill')?.addEventListener('click', () => {
      const target = this.combatManager.units.find(
        (u) => u.data.faction === Faction.MAGITECH_AI && !u.isDead()
      );
      if (target) {
        target.takeDamage(99, true);
        this.combatManager._log(`[DEBUG] Dealt 99 true DMG to ${target.data.name}.`, 'system');
        this.combatManager._notifyHud();
        this.combatManager._checkBattleEnd();
        this.onRefresh?.();
      }
    });

    document.getElementById('dbg-ap')?.addEventListener('click', () => {
      for (const u of this.combatManager.units) {
        if (u.data.faction === Faction.RADIANT && !u.isDead()) {
          u.ap = 2;
        }
      }
      this.combatManager._notifyHud();
      this.onRefresh?.();
    });
  }
}
