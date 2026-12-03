import { CoverType } from '../battle/gridManager.js';
import { ROOM_ARCHETYPES, generateSingleRoomPreview } from '../battle/dungeonGenerator.js';

export class RoomViewer {
  constructor(onSpawnRoom) {
    this.onSpawnRoom = onSpawnRoom;
    this.modalEl = document.getElementById('hud-room-viewer-modal');
    this.listEl = document.getElementById('room-viewer-list');
    this.canvasEl = document.getElementById('room-preview-canvas');
    this.ctx = this.canvasEl ? this.canvasEl.getContext('2d') : null;
    this.titleEl = document.getElementById('room-preview-title');
    this.metaEl = document.getElementById('room-preview-meta');
    this.descEl = document.getElementById('room-preview-desc');
    this.btnSpawn = document.getElementById('btn-spawn-preview-room');

    this.selectedId = ROOM_ARCHETYPES[0].id;
    this.activeFilter = 'All';
    this._bindEvents();
  }

  _bindEvents() {
    document.getElementById('btn-room-viewer')?.addEventListener('click', () => this.open());
    document.getElementById('btn-close-room-viewer')?.addEventListener('click', () => this.close());
    this.modalEl?.querySelectorAll('.room-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeFilter = btn.dataset.filter;
        this.modalEl.querySelectorAll('.room-filter-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
        this._renderList();
      });
    });
    this.btnSpawn?.addEventListener('click', () => {
      this.close();
      this.onSpawnRoom?.(`preview:${this.selectedId}`);
    });
  }

  isOpen() {
    return Boolean(this.modalEl && !this.modalEl.hidden);
  }

  open() {
    if (!this.modalEl) return;
    this._renderList();
    this._renderPreview();
    this.modalEl.hidden = false;
  }

  close() {
    if (this.modalEl) this.modalEl.hidden = true;
  }

  _renderList() {
    if (!this.listEl) return;
    const items = ROOM_ARCHETYPES.filter((r) => this.activeFilter === 'All' || r.role === this.activeFilter);
    this.listEl.innerHTML = items
      .map(
        (r) => `
      <button class="room-list-item ${r.id === this.selectedId ? 'is-selected' : ''}" data-id="${r.id}" type="button">
        <strong>${r.name}</strong>
        <span>${r.role} · ${r.biome}</span>
      </button>`
      )
      .join('');

    this.listEl.querySelectorAll('.room-list-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedId = btn.dataset.id;
        this._renderList();
        this._renderPreview();
      });
    });
  }

  _renderPreview() {
    const meta = ROOM_ARCHETYPES.find((r) => r.id === this.selectedId) || ROOM_ARCHETYPES[0];
    if (this.titleEl) this.titleEl.textContent = meta.name;
    if (this.metaEl) this.metaEl.textContent = `${meta.role} · Biome: ${meta.biome}`;
    if (this.descEl) this.descEl.textContent = meta.desc;

    if (!this.ctx || !this.canvasEl) return;
    const floor = generateSingleRoomPreview(meta.id, () => 0.45);
    const { ctx, canvasEl } = this;
    const scale = canvasEl.width / floor.width;
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);

    for (let y = 0; y < floor.height; y++) {
      for (let x = 0; x < floor.width; x++) {
        const t = floor.tiles[y][x];
        if (t.isVoid) {
          ctx.fillStyle = '#070b14';
        } else if (t.cover === CoverType.WALL) {
          ctx.fillStyle = '#1e293b';
        } else if (t.isStair) {
          ctx.fillStyle = '#0ea5e9';
        } else if (t.isBridge) {
          ctx.fillStyle = t.isFragileBridge ? '#b45309' : '#64748b';
        } else if (t.elevation === -1) {
          ctx.fillStyle = '#164e63';
        } else if (t.elevation >= 3) {
          ctx.fillStyle = '#94a3b8';
        } else if (t.elevation === 2) {
          ctx.fillStyle = '#64748b';
        } else if (t.elevation === 1) {
          ctx.fillStyle = '#475569';
        } else {
          ctx.fillStyle = '#283142';
        }
        ctx.fillRect(x * scale, y * scale, scale - 0.5, scale - 0.5);

        if (t.cover === CoverType.HALF) {
          ctx.fillStyle = t.isBrazier ? '#f97316' : t.isConduit ? '#38bdf8' : '#a8a29e';
          ctx.fillRect((x + 0.2) * scale, (y + 0.3) * scale, scale * 0.6, scale * 0.4);
        } else if (t.cover === CoverType.FULL) {
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect((x + 0.18) * scale, (y + 0.18) * scale, scale * 0.64, scale * 0.64);
        }
      }
    }

    const room = floor.rooms[0];
    if (room.terminal) {
      ctx.fillStyle = room.terminal.kind === 'KEY' ? '#eab308' : '#22c55e';
      ctx.beginPath();
      ctx.arc((room.terminal.x + 0.5) * scale, (room.terminal.y + 0.5) * scale, scale * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    if (room.mechanism) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc((room.mechanism.plateX + 0.5) * scale, (room.mechanism.plateY + 0.5) * scale, scale * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
