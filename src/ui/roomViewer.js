import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GridManager } from '../battle/gridManager.js';
import { ROOM_ARCHETYPES, generateSingleRoomPreview } from '../battle/dungeonGenerator.js';
import { LANDMARK_STRUCTURES } from '../dungeon/structures/structureRegistry.js';
import { buildStandaloneFixedStructureRoom } from '../dungeon/fixedStructureRoom.js';

export class RoomViewer {
  constructor(onSpawnRoom, opts = {}) {
    this.onSpawnRoom = onSpawnRoom;
    this.getCliffside = opts.getCliffside || null;
    this.onToggleCliffside = opts.onToggleCliffside || null;
    this.modalEl = document.getElementById('hud-room-viewer-modal');
    this.modalTitleEl = document.getElementById('room-viewer-title');
    this.listEl = document.getElementById('room-viewer-list');
    this.canvasEl = document.getElementById('room-preview-canvas');
    this.titleEl = document.getElementById('room-preview-title');
    this.metaEl = document.getElementById('room-preview-meta');
    this.descEl = document.getElementById('room-preview-desc');
    this.btnSpawn = document.getElementById('btn-spawn-preview-room');
    this.btnExterior = document.getElementById('btn-room-viewer-exterior');

    if (this.modalTitleEl) {
      this.modalTitleEl.textContent = `3D Room Type Viewer (${ROOM_ARCHETYPES.length} Rooms + ${LANDMARK_STRUCTURES.length} Landmarks)`;
    }

    this.selectedId = ROOM_ARCHETYPES[0].id;
    this.activeFilter = 'All';
    this.cliffside = Boolean(this.getCliffside?.());

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.controls = null;
    this.grid = null;
    this.propsGroup = null;
    this._rafId = null;

    this._bindEvents();
    this._syncExteriorBtn();
  }

  _getAllEntries() {
    const landmarkEntries = LANDMARK_STRUCTURES.map((s) => ({
      id: `landmark:${s.id}`,
      structureId: s.id,
      name: s.name,
      role: 'Landmark',
      biome: s.biome,
      stories: s.stories,
      desc: s.desc,
      isLandmark: true
    }));
    return [...ROOM_ARCHETYPES, ...landmarkEntries];
  }

  _syncExteriorBtn() {
    if (!this.btnExterior) return;
    this.btnExterior.textContent = this.cliffside ? 'Exterior: Cliffside' : 'Exterior: Walled';
    this.btnExterior.classList.toggle('is-active', this.cliffside);
  }

  _bindEvents() {
    document.getElementById('btn-close-room-viewer')?.addEventListener('click', () => this.close());
    this.btnExterior?.addEventListener('click', () => {
      this.cliffside = !this.cliffside;
      this._syncExteriorBtn();
      this.onToggleCliffside?.(this.cliffside);
      this._renderPreview();
    });
    this.modalEl?.querySelectorAll('.room-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeFilter = btn.dataset.filter;
        this.modalEl.querySelectorAll('.room-filter-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
        const filtered = this._getAllEntries().filter((r) => this.activeFilter === 'All' || r.role === this.activeFilter);
        const switched = filtered.length > 0 && !filtered.some((r) => r.id === this.selectedId);
        if (switched) {
          this.selectedId = filtered[0].id;
        }
        this._renderList();
        if (switched) {
          this._renderPreview();
        }
      });
    });
    this.btnSpawn?.addEventListener('click', () => {
      this.close();
      const target = this.selectedId.startsWith('landmark:') ? this.selectedId : `preview:${this.selectedId}`;
      this.onSpawnRoom?.(target);
    });
  }

  _init3D() {
    if (this.renderer || !this.canvasEl) return;

    const w = this.canvasEl.width || 340;
    const h = this.canvasEl.height || 320;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvasEl, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.58;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x24344d);
    this.scene.fog = new THREE.FogExp2(0x24344d, 0.0024);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 420);
    this.camera.position.set(34, 28, 34);

    this.controls = new OrbitControls(this.camera, this.canvasEl);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 160;
    this.controls.maxPolarAngle = Math.PI * 0.46;

    const hemi = new THREE.HemisphereLight(0xffffff, 0x6d7d96, 1.85);
    const ambient = new THREE.AmbientLight(0xf8fbff, 1.15);
    const dir = new THREE.DirectionalLight(0xfffbf0, 2.75);
    dir.position.set(32, 54, 28);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    const fill = new THREE.DirectionalLight(0xbae6fd, 1.35);
    fill.position.set(-28, 22, -26);
    this.scene.add(hemi, ambient, dir, fill);

    this.grid = new GridManager(this.scene, 2);
    this.propsGroup = new THREE.Group();
    this.scene.add(this.propsGroup);
    this._startTime = performance.now();
  }

  _startLoop() {
    if (this._rafId !== null) return;
    const tick = (now = performance.now()) => {
      if (!this.isOpen()) {
        this._rafId = null;
        return;
      }
      this.controls?.update();
      const elapsed = (now - (this._startTime || now)) * 0.001;
      this.grid?.updateVfx?.(elapsed);
      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _stopLoop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  isOpen() {
    return Boolean(this.modalEl && !this.modalEl.hidden);
  }

  open() {
    if (!this.modalEl) return;
    if (this.getCliffside) {
      this.cliffside = Boolean(this.getCliffside());
      this._syncExteriorBtn();
    }
    this.modalEl.hidden = false;
    this._init3D();
    this._renderList();
    this._renderPreview();
    this._startLoop();
  }

  close() {
    this._stopLoop();
    if (this.modalEl) this.modalEl.hidden = true;
  }

  _renderList() {
    if (!this.listEl) return;
    const items = this._getAllEntries().filter((r) => this.activeFilter === 'All' || r.role === this.activeFilter);
    this.listEl.innerHTML = items
      .map(
        (r) => `
      <button class="room-list-item ${r.id === this.selectedId ? 'is-selected' : ''}" data-id="${r.id}" type="button">
        <strong>${r.name}</strong>
        <span>${r.isLandmark ? `Landmark (${r.stories}F)` : r.role} · ${r.biome}</span>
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

  _clearProps() {
    if (!this.propsGroup) return;
    const geos = new Set();
    const mats = new Set();
    while (this.propsGroup.children.length > 0) {
      const child = this.propsGroup.children[0];
      this.propsGroup.remove(child);
      if (child.geometry) geos.add(child.geometry);
      if (Array.isArray(child.material)) child.material.forEach((m) => m && mats.add(m));
      else if (child.material) mats.add(child.material);
    }
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  _renderPreview() {
    const entries = this._getAllEntries();
    const entry = entries.find((r) => r.id === this.selectedId) || entries[0];
    if (!entry) return;
    if (this.titleEl) this.titleEl.textContent = entry.name;
    if (this.metaEl) {
      this.metaEl.textContent = entry.isLandmark
        ? `Landmark · ${entry.stories} Storeys · Biome: ${entry.biome}${this.cliffside ? ' · Cliffside' : ''}`
        : `${entry.role} · Biome: ${entry.biome}${this.cliffside ? ' · Cliffside' : ''}`;
    }
    if (this.descEl) this.descEl.textContent = entry.desc;

    if (!this.grid || !this.renderer) return;
    this._clearProps();

    if (entry.isLandmark) {
      buildStandaloneFixedStructureRoom(this.grid, entry.structureId, { cliffside: this.cliffside });
      this.grid.setFogEnabled(false);

      const cx = this.grid.width * this.grid.tileSize * 0.5;
      const cz = this.grid.height * this.grid.tileSize * 0.5;
      this.controls.target.set(cx, 2.2, cz);
      this.camera.position.set(cx + 42, 40, cz + 42);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const floor = generateSingleRoomPreview(entry.id, () => 0.45, { cliffside: this.cliffside });
    this.grid.initialize(floor.width, floor.height);

    for (let y = 0; y < floor.height; y++) {
      for (let x = 0; x < floor.width; x++) {
        const t = floor.tiles[y][x];
        const cell = this.grid.cells[x][y];
        cell.cover = t.cover;
        cell.elevation = t.elevation;
        cell.isBridge = Boolean(t.isBridge);
        cell.isFragileBridge = Boolean(t.isFragileBridge);
        cell.bridgeIntact = t.bridgeIntact !== false;
        if (t.underElevation !== undefined) cell.underElevation = t.underElevation;
        if (t.underIsVoid !== undefined) cell.underIsVoid = Boolean(t.underIsVoid);
        cell.isVoid = Boolean(t.isVoid);
        cell.isConduit = Boolean(t.isConduit);
        cell.roomId = t.roomId;
        if (t.isStair && t.stairDir) {
          this.grid.setStair(x, y, t.stairDir, true, t.elevation ?? 0);
        }
      }
    }

    const theme = entry.biome === 'cliffside' ? 'cliffside' : entry.biome === 'orrery' ? 'orrery' : entry.biome === 'sanctum' ? 'sanctum' : 'default';
    const roomBiomes = new Map(floor.rooms.map((r) => [r.id, r.biome]));
    this.grid.buildThemedFloor(theme, roomBiomes, { cliffside: this.cliffside });
    this.grid.setFogEnabled(false);

    const conduitGeo = new THREE.CylinderGeometry(0.22, 0.32, 1.35, 8);
    const conduitMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2, roughness: 0.3
    });
    const flameGeo = new THREE.OctahedronGeometry(0.26, 0);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    let hasConduits = false;
    let hasBraziers = false;
    for (let y = 0; y < floor.height; y++) {
      for (let x = 0; x < floor.width; x++) {
        const t = floor.tiles[y][x];
        if (t.isConduit) {
          hasConduits = true;
          const cMesh = new THREE.Mesh(conduitGeo, conduitMat);
          cMesh.position.copy(this.grid.gridToWorld(x, y, 0.72));
          this.propsGroup.add(cMesh);
        } else if (t.isBrazier) {
          hasBraziers = true;
          const fMesh = new THREE.Mesh(flameGeo, flameMat);
          fMesh.position.copy(this.grid.gridToWorld(x, y, 1.05));
          this.propsGroup.add(fMesh);
        }
      }
    }
    if (!hasConduits) { conduitGeo.dispose(); conduitMat.dispose(); }
    if (!hasBraziers) { flameGeo.dispose(); flameMat.dispose(); }

    const room = floor.rooms[0];
    if (room?.prop === 'orrery') {
      const wp = this.grid.gridToWorld(room.center.x, room.center.y, 0);
      this.grid.spawnOrreryProp(wp.x, wp.z);
    } else if (room?.prop === 'relic_altar') {
      const wp = this.grid.gridToWorld(room.center.x - 2, room.center.y - 2, 0);
      this.grid.spawnRelicAltarProp(wp.x, wp.z, wp.y);
    } else if (room?.prop === 'gatehouse') {
      const wp = this.grid.gridToWorld(room.center.x, room.rect.y + 1, 1.3);
      const arch = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 2.4),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
      );
      arch.position.copy(wp);
      this.propsGroup.add(arch);
    }

    if (room?.terminal) {
      const wp = this.grid.gridToWorld(room.terminal.x, room.terminal.y, 0.8);
      const col = room.terminal.kind === 'KEY' ? 0xeab308 : 0x22c55e;
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.55, 1.4, 8),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45 })
      );
      ped.position.copy(wp);
      this.propsGroup.add(ped);
    }

    if (room?.mechanism) {
      const wp = this.grid.gridToWorld(room.mechanism.plateX, room.mechanism.plateY, 0.08);
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.14, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.5 })
      );
      plate.position.copy(wp);
      this.propsGroup.add(plate);
    }

    const cx = floor.width * this.grid.tileSize * 0.5;
    const cz = floor.height * this.grid.tileSize * 0.5;
    this.controls.target.set(cx, 1.2, cz);
    this.camera.position.set(cx + 22, 22, cz + 22);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
