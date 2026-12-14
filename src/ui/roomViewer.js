import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { NavWorld3D } from '../dungeon/navWorld3D.js';
import { ShowcasePbrEngine, PBR_THEMES } from '../scene/showcasePbrEngine.js';
import { SHOWCASE_ROOM_LIST } from '../dungeon/showcaseRooms.js';
import {
  buildShowcaseDungeonFloor,
  buildSingleShowcaseRoomPlayable,
  FLOOR_SIZE_SPECS
} from '../dungeon/showcaseFloorBuilder.js';
import { buildTownHub } from '../scene/townHubBuilder.js';

export class RoomViewer {
  constructor(onSpawnRoom, opts = {}) {
    this.onSpawnRoom = onSpawnRoom;
    this.onDeployFloor = opts.onDeployFloor || null;
    this.getMissionOptions = opts.getMissionOptions || (() => ({}));

    this.modalEl = document.getElementById('hud-room-viewer-modal');
    this.modalTitleEl = document.getElementById('room-viewer-title');
    this.listEl = document.getElementById('room-viewer-list');
    this.canvasEl = document.getElementById('room-preview-canvas');
    this.titleEl = document.getElementById('room-preview-title');
    this.metaEl = document.getElementById('room-preview-meta');
    this.descEl = document.getElementById('room-preview-desc');
    this.floorControlsEl = document.getElementById('room-viewer-floor-controls');
    this.btnSpawn = document.getElementById('btn-spawn-preview-room');
    this.btnDeployFloor = document.getElementById('btn-deploy-preview-floor');
    this.themeSelect = document.getElementById('room-viewer-theme');
    this.btnNav = document.getElementById('btn-room-viewer-nav');

    if (this.modalTitleEl) {
      this.modalTitleEl.textContent = `32-Room Showcase & Floor Builder (${SHOWCASE_ROOM_LIST.length} Rooms)`;
    }

    this.selectedId = SHOWCASE_ROOM_LIST[0]?.id || 'room01';
    this.activeFilter = 'All';
    this.selectedTheme = 'classic';
    this.activeSlice = 'all';
    this.showNavDebug = false;
    this.floorSeed = 1042;

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.controls = null;
    this.pbr = null;
    this.world = null;
    this._rafId = null;
    this._startTime = 0;
    this._lastTime = 0;

    this._populateThemeSelect();
    this._bindEvents();
  }

  _populateThemeSelect() {
    if (!this.themeSelect) return;
    this.themeSelect.innerHTML = Object.entries(PBR_THEMES)
      .map(([k, cfg]) => `<option value="${k}"${k === this.selectedTheme ? ' selected' : ''}>${cfg.label}</option>`)
      .join('');
  }

  _getFloorBuilderOptions() {
    const base = this.getMissionOptions?.() || {};
    const size = document.getElementById('rv-floor-size')?.value || base.dungeonSize || '4x4';
    const topology = document.getElementById('rv-floor-topology')?.value || base.topology || 'branching';
    const bridgeStyle = document.getElementById('rv-floor-bridge')?.value || base.bridgeStyle || 'mixed';
    const extraLoops = Number(document.getElementById('rv-floor-loops')?.value ?? base.extraLoops ?? 2);
    const elevVariance = Number(document.getElementById('rv-floor-elev')?.value ?? base.elevVariance ?? 4);
    const seedRaw = document.getElementById('rv-floor-seed')?.value;
    const seed = seedRaw && !Number.isNaN(Number(seedRaw)) ? Number(seedRaw) : this.floorSeed;
    return {
      dungeonSize: size,
      topology,
      bridgeStyle,
      extraLoops,
      elevVariance,
      pbrTheme: this.selectedTheme,
      seed
    };
  }

  _bindEvents() {
    document.getElementById('btn-close-room-viewer')?.addEventListener('click', () => this.close());

    this.themeSelect?.addEventListener('change', () => {
      this.selectedTheme = this.themeSelect.value;
      this.pbr?.rebuildTextures(this.selectedTheme, this.pbr.state.seed);
      this.world?.applyMossTransforms?.();
      this._renderPreview();
    });

    this.btnNav?.addEventListener('click', () => {
      this.showNavDebug = !this.showNavDebug;
      this.btnNav.textContent = `NavGraph: ${this.showNavDebug ? 'On' : 'Off'}`;
      this.btnNav.classList.toggle('is-active', this.showNavDebug);
      this._renderPreview();
    });

    this.modalEl?.querySelectorAll('[data-slice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeSlice = btn.dataset.slice || 'all';
        this.modalEl.querySelectorAll('[data-slice]').forEach((b) => b.classList.toggle('is-active', b === btn));
        this.world?.applyTierSlice?.(this.activeSlice);
      });
    });

    this.modalEl?.querySelectorAll('.room-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeFilter = btn.dataset.filter || 'All';
        this.modalEl.querySelectorAll('.room-filter-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
        const isFloor = this.activeFilter === 'FloorBuilder';
        if (this.floorControlsEl) this.floorControlsEl.hidden = !isFloor;
        if (this.btnSpawn) this.btnSpawn.hidden = isFloor;
        if (this.btnDeployFloor) this.btnDeployFloor.hidden = !isFloor;
        if (!isFloor) {
          const filtered = SHOWCASE_ROOM_LIST.filter((r) => this.activeFilter === 'All' || r.category === this.activeFilter);
          if (filtered.length && !filtered.some((r) => r.id === this.selectedId)) {
            this.selectedId = filtered[0].id;
          }
        }
        this._renderList();
        this._renderPreview();
      });
    });

    [
      'rv-floor-size',
      'rv-floor-topology',
      'rv-floor-bridge',
      'rv-floor-loops',
      'rv-floor-elev'
    ].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', () => {
        if (this.activeFilter === 'FloorBuilder') this._renderPreview();
      });
    });

    document.getElementById('btn-rv-regen-floor')?.addEventListener('click', () => {
      this.floorSeed = Math.floor(Math.random() * 89999) + 1000;
      const seedEl = document.getElementById('rv-floor-seed');
      if (seedEl) seedEl.value = String(this.floorSeed);
      this._renderPreview();
    });

    this.btnSpawn?.addEventListener('click', () => {
      this.close();
      const target = this.selectedId === 'room08' ? 'town_hub' : `preview:${this.selectedId}`;
      this.onSpawnRoom?.(target, { pbrTheme: this.selectedTheme });
    });

    this.btnDeployFloor?.addEventListener('click', () => {
      const floorOpts = this._getFloorBuilderOptions();
      this.close();
      this.onDeployFloor?.(floorOpts);
    });
  }

  _init3D() {
    if (this.renderer || !this.canvasEl) return;

    const w = this.canvasEl.width || 420;
    const h = this.canvasEl.height || 340;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvasEl, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x26354d);
    this.scene.fog = new THREE.FogExp2(0x26354d, 0.00085);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 1400);
    this.camera.position.set(36, 30, 36);

    this.controls = new OrbitControls(this.camera, this.canvasEl);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 420;
    this.controls.maxPolarAngle = Math.PI * 0.47;

    const hemi = new THREE.HemisphereLight(0xffffff, 0x6d7d96, 1.65);
    const ambient = new THREE.AmbientLight(0xf8fbff, 0.85);
    const dir = new THREE.DirectionalLight(0xfffbf0, 2.4);
    dir.position.set(42, 68, 36);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    const fill = new THREE.DirectionalLight(0xbae6fd, 1.1);
    fill.position.set(-34, 26, -30);
    this.scene.add(hemi, ambient, dir, fill);

    this.pbr = new ShowcasePbrEngine({ theme: this.selectedTheme });
    this.world = new NavWorld3D(this.scene, this.pbr);
    this._startTime = performance.now();
    this._lastTime = this._startTime;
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
      const delta = Math.min(0.1, Math.max(0.001, (now - (this._lastTime || now)) * 0.001));
      this._lastTime = now;
      this.world?.updateVfx?.(elapsed, delta, this.controls?.target);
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

  open(opts = {}) {
    if (!this.modalEl) return;
    if (opts.theme && PBR_THEMES[opts.theme]) {
      this.selectedTheme = opts.theme;
      if (this.themeSelect) this.themeSelect.value = opts.theme;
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
    if (this.activeFilter === 'FloorBuilder') {
      const specs = Object.entries(FLOOR_SIZE_SPECS);
      this.listEl.innerHTML = specs
        .map(([k, spec]) => `
          <button class="room-list-item ${document.getElementById('rv-floor-size')?.value === k ? 'is-selected' : ''}" data-floor-size="${k}" type="button">
            <strong>${spec.label}</strong>
            <span>Size Key: ${k} · Loops: ${spec.extraLoops}</span>
          </button>`)
        .join('');
      this.listEl.querySelectorAll('[data-floor-size]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sel = document.getElementById('rv-floor-size');
          if (sel) sel.value = btn.dataset.floorSize;
          this._renderList();
          this._renderPreview();
        });
      });
      return;
    }

    const items = SHOWCASE_ROOM_LIST.filter((r) => this.activeFilter === 'All' || r.category === this.activeFilter);
    this.listEl.innerHTML = items
      .map(
        (r) => `
      <button class="room-list-item ${r.id === this.selectedId ? 'is-selected' : ''}" data-id="${r.id}" type="button">
        <strong>${r.label}</strong>
        <span>${r.category} · ${(r.footprintRadius || 24) * 2}m${r.initialHazards?.length ? ' · Hazards' : ''}</span>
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

  _drawRouteTube(startPos, endPos) {
    if (!this.world || !startPos || !endPos) return;
    this.world._clearGroup(this.world.routeGroup);
    const nav = this.world.findNavPath(startPos, endPos);
    if (!nav.reachable || nav.points.length < 2) return;
    const pts = nav.points.map((p) => new THREE.Vector3(p.x, p.y + 0.35, p.z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, Math.max(12, pts.length * 3), 0.18, 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
    this.world.routeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
  }

  _renderPreview() {
    if (!this.world || !this.renderer) return;
    this.world.fogEnabled = false;

    if (this.activeFilter === 'FloorBuilder') {
      const opts = this._getFloorBuilderOptions();
      const res = buildShowcaseDungeonFloor(this.world, opts);
      this.world.navDebugGroup.visible = this.showNavDebug;
      if (this.showNavDebug) this._drawRouteTube(res.playerSpawn, res.exitPos);
      else this.world._clearGroup(this.world.routeGroup);
      this.world.applyTierSlice(this.activeSlice);

      const wb = res.worldBounds || { minX: -80, maxX: 80, minZ: -80, maxZ: 80 };
      const cx = (wb.minX + wb.maxX) * 0.5;
      const cz = (wb.minZ + wb.maxZ) * 0.5;
      const span = Math.max(wb.maxX - wb.minX, wb.maxZ - wb.minZ);
      this.controls.target.set(cx, 3, cz);
      this.camera.position.set(cx + span * 0.45, span * 0.52, cz + span * 0.55);
      this.controls.update();

      if (this.titleEl) this.titleEl.textContent = `STITCHED FLOOR (${res.rooms.length} ROOMS · ${opts.topology.toUpperCase()})`;
      if (this.metaEl) {
        this.metaEl.textContent = `${res.bridges.length} Chasm Bridges · ${res.sealEdges?.length || 0} Aether Seal(s) · NavGraph ${res.navCoveragePct}% (${res.navNodeCount} nodes)`;
      }
      if (this.descEl) {
        this.descEl.textContent = `Bridge Style: ${opts.bridgeStyle} · Elevation Step: ±${opts.elevVariance}m · Theme: ${PBR_THEMES[this.selectedTheme]?.label || this.selectedTheme}.`;
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const entry = SHOWCASE_ROOM_LIST.find((r) => r.id === this.selectedId) || SHOWCASE_ROOM_LIST[0];
    if (!entry) return;

    let res;
    if (entry.id === 'room08') {
      res = buildTownHub(this.world, { pbrTheme: this.selectedTheme });
      res.playerSpawn = res.spawnPoints?.[0] || { x: 0, y: 0, z: 14 };
      res.exitPos = { x: 0, y: 0, z: 46 };
    } else {
      res = buildSingleShowcaseRoomPlayable(this.world, entry.id, { pbrTheme: this.selectedTheme });
    }

    this.world.navDebugGroup.visible = this.showNavDebug;
    if (this.showNavDebug) this._drawRouteTube(res.playerSpawn, res.exitPos);
    else this.world._clearGroup(this.world.routeGroup);
    this.world.applyTierSlice(this.activeSlice);

    if (this.titleEl) this.titleEl.textContent = entry.title || entry.label;
    if (this.metaEl) {
      this.metaEl.textContent = `${entry.category} · ${Math.round((res.rooms?.[0]?.footprintRadius || entry.footprintRadius || 36) * 2)}m Span · NavGraph ${res.navCoveragePct}% (${res.navNodeCount} nodes)`;
    }
    if (this.descEl) this.descEl.textContent = entry.desc || '';

    const k = (entry.k || 1.0) * (entry.id === 'room08' ? 1.0 : 1.35);
    const dist = 42 * k;
    this.controls.target.set(0, 3.0, 0);
    this.camera.position.set(dist, dist * 0.78, dist);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}

