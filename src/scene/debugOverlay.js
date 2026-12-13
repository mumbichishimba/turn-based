import * as THREE from 'three';

function disposeChildren(group) {
  if (!group) return;
  while (group.children.length > 0) {
    const child = group.children.pop();
    child.traverse?.((node) => {
      node.geometry?.dispose?.();
      if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose?.());
      else node.material?.dispose?.();
    });
  }
}

export class DebugOverlay {
  constructor(scene, combatManager, freeRoam, callbacks = {}) {
    this.scene = scene;
    this.combat = combatManager;
    this.freeRoam = freeRoam;
    this.onDebugAction = callbacks.onDebugAction || null;
    this.onToggle = callbacks.onToggle || null;

    this.enabled = false;
    this.drawerCollapsed = false;
    this._pulseTime = 0;

    this.layers = {
      facingArcs: true,
      visionCones: true,
      collisionRings: true,
      coverAnchors: true,
      hazardZones: true,
      moveBounds: true,
      overwatchCones: true
    };
    this.mechanics = {
      infiniteOverdrive: false,
      showReserveGhosts: false
    };

    // Always-visible tactical overlays (concentric cyan move bounds, straight aim laser, 3-tier AoE, cover snaps)
    this.tacticalGroup = new THREE.Group();
    this.tacticalGroup.name = 'tacticalOverlayGroup';
    this.moveBoundsGroup = new THREE.Group();
    this.aimPreviewGroup = new THREE.Group();
    this.coverMarkerGroup = new THREE.Group();
    this.overwatchGroup = new THREE.Group();
    this.ghostGroup = new THREE.Group();
    this.tacticalGroup.add(
      this.moveBoundsGroup,
      this.aimPreviewGroup,
      this.coverMarkerGroup,
      this.overwatchGroup,
      this.ghostGroup
    );
    this.scene?.add(this.tacticalGroup);

    // F1 Debug Overlay Group
    this.debugGroup = new THREE.Group();
    this.debugGroup.name = 'f1DebugOverlayGroup';
    this.debugGroup.visible = false;
    this.scene?.add(this.debugGroup);

    this._pulseRingMeshes = [];
    this.drawerEl = null;
    if (typeof document !== 'undefined') {
      this._buildDrawerDom();
    }
  }

  _buildDrawerDom() {
    const existing = document.getElementById('f1-debug-drawer');
    if (existing) existing.remove();

    const el = document.createElement('aside');
    el.id = 'f1-debug-drawer';
    el.className = 'f1-debug-drawer';
    el.hidden = true;
    el.innerHTML = `
      <div class="f1-drawer-head">
        <span>[F1] TACTICAL DEBUG</span>
        <div class="f1-drawer-actions">
          <button id="f1-collapse-btn" type="button" title="Collapse drawer">▾</button>
          <button id="f1-close-btn" type="button" title="Close [F1]">✕</button>
        </div>
      </div>
      <div id="f1-drawer-body" class="f1-drawer-body">
        <div id="f1-telemetry" class="f1-telemetry">Mode: FREE_EXPLORE</div>
        <div class="f1-section-title">3D VISUAL LAYERS</div>
        <label><input type="checkbox" data-layer="facingArcs" checked> Enemy Facing & 60°/135° Arcs</label>
        <label><input type="checkbox" data-layer="visionCones" checked> Vision Cones & Suspicion %</label>
        <label><input type="checkbox" data-layer="collisionRings" checked> Solid Body Radius (0.45m)</label>
        <label><input type="checkbox" data-layer="coverAnchors" checked> CoverAnchorNodes & Normals</label>
        <label><input type="checkbox" data-layer="hazardZones" checked> L0/L2 Hazards & Volatility</label>
        <label><input type="checkbox" data-layer="moveBounds" checked> Movement Bounds (Meters)</label>
        <label><input type="checkbox" data-layer="overwatchCones" checked> Overwatch Cones</label>
        <div class="f1-section-title">SANDBOX TOGGLES</div>
        <label><input type="checkbox" data-mech="infiniteOverdrive"> Infinite Overdrive & Focus</label>
        <label><input type="checkbox" data-mech="showReserveGhosts"> Show Reserve Materialization Ghosts</label>
        <div class="f1-section-title">QUICK ACTIONS</div>
        <div class="f1-btn-grid">
          <button type="button" data-quick="fill_overdrive">100% Overdrive + Focus</button>
          <button type="button" data-quick="spawn_hazards">Spawn Oil+Water+Smoke</button>
          <button type="button" data-quick="trigger_rupture">Trigger Rupture (100+)</button>
          <button type="button" data-quick="load_courtyard">Load Cliffside Outpost (Room 04)</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    this.drawerEl = el;

    el.querySelector('#f1-close-btn')?.addEventListener('click', () => this.setEnabled(false));
    el.querySelector('#f1-collapse-btn')?.addEventListener('click', () => {
      this.drawerCollapsed = !this.drawerCollapsed;
      const body = el.querySelector('#f1-drawer-body');
      if (body) body.hidden = this.drawerCollapsed;
    });
    el.querySelectorAll('input[data-layer]').forEach((cb) => {
      cb.addEventListener('change', () => {
        this.layers[cb.dataset.layer] = cb.checked;
        this._rebuildDebugGeometry();
      });
    });
    el.querySelectorAll('input[data-mech]').forEach((cb) => {
      cb.addEventListener('change', () => {
        this.mechanics[cb.dataset.mech] = cb.checked;
        if (cb.dataset.mech === 'infiniteOverdrive' && cb.checked) {
          this.onDebugAction?.('fill_overdrive');
        }
        this._rebuildDebugGeometry();
      });
    });
    el.querySelectorAll('button[data-quick]').forEach((btn) => {
      btn.addEventListener('click', () => this.onDebugAction?.(btn.dataset.quick));
    });
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.debugGroup) this.debugGroup.visible = this.enabled;
    if (this.drawerEl) this.drawerEl.hidden = !this.enabled;
    this._syncUnitDebugRings();
    if (this.enabled) this._rebuildDebugGeometry();
    this.onToggle?.(this.enabled);
  }

  _syncUnitDebugRings() {
    for (const u of this.combat?.units || []) {
      if (!u || u.isDead?.()) continue;
      if (this.enabled) {
        if (u._bodyRadiusRing) u._bodyRadiusRing.visible = Boolean(this.layers.collisionRings);
        if (u._blockArcRing) u._blockArcRing.visible = Boolean(this.layers.facingArcs);
      } else {
        u.setDebugRingsVisible?.(false);
      }
    }
  }

  clearTactical() {
    disposeChildren(this.moveBoundsGroup);
    disposeChildren(this.aimPreviewGroup);
    disposeChildren(this.coverMarkerGroup);
    disposeChildren(this.overwatchGroup);
    disposeChildren(this.ghostGroup);
    this._pulseRingMeshes = [];
  }

  clearMoveAndAim() {
    disposeChildren(this.moveBoundsGroup);
    disposeChildren(this.aimPreviewGroup);
    disposeChildren(this.coverMarkerGroup);
    this._pulseRingMeshes = [];
  }

  /**
   * Concentric glowing cyan rings around active unit showing gridless meter movement budget.
   */
  renderMoveBounds(unit) {
    disposeChildren(this.moveBoundsGroup);
    disposeChildren(this.aimPreviewGroup);
    this._pulseRingMeshes = [];
    if (!unit || unit.isDead?.() || unit.hasMovedThisTurn || !unit.mesh?.position) return;

    const maxM = Math.max(1.5, unit.getMaxMoveMeters?.(this.combat?.hazardZones) ?? 8.0);
    const baseY = unit.mesh.position.y - 0.84;
    const cx = unit.mesh.position.x;
    const cz = unit.mesh.position.z;

    const outer = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.2, maxM - 0.12), maxM, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(cx, baseY + 0.02, cz);

    const mid = new THREE.Mesh(
      new THREE.RingGeometry(maxM * 0.55 - 0.06, maxM * 0.55, 48),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false })
    );
    mid.rotation.x = -Math.PI / 2;
    mid.position.set(cx, baseY + 0.015, cz);

    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(maxM, 48),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(cx, baseY + 0.01, cz);

    this.moveBoundsGroup.add(fill, mid, outer);
  }

  /**
   * Renders EITHER a crisp straight parallel laser beam ('BEAM'|'LINE') OR a 3-tier AoE telegraph ('CIRCLE'|'CONE'|'ARC').
   */
  renderAimPreview({
    origin,
    aimAngleDeg = 0,
    shape = 'BEAM',
    lengthMeters = 10.0,
    widthMeters = 1.6,
    radiusMeters = 4.0,
    arcDeg = 120,
    endPoint = null,
    colorHex = 0x38bdf8
  } = {}) {
    disposeChildren(this.aimPreviewGroup);
    this._pulseRingMeshes = [];
    if (!origin) return;

    const baseY = Math.max(0.12, (origin.y ?? 0.9) - 0.8);
    const rad = (aimAngleDeg * Math.PI) / 180;

    if (shape === 'BEAM' || shape === 'LINE') {
      const len = endPoint
        ? Math.max(0.5, Math.hypot(endPoint.x - origin.x, endPoint.z - origin.z))
        : Math.max(0.5, lengthMeters);
      const w = Math.max(0.4, widthMeters);
      const midX = origin.x + Math.cos(rad) * len * 0.5;
      const midZ = origin.z + Math.sin(rad) * len * 0.5;

      // Straight parallel laser ribbon (NO widening/spreading wedge!)
      const holder = new THREE.Group();
      holder.position.set(midX, baseY + 0.04, midZ);
      holder.rotation.y = -rad;

      const beamFill = new THREE.Mesh(
        new THREE.PlaneGeometry(len, w),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
      );
      beamFill.rotation.x = -Math.PI / 2;

      const coreLine = new THREE.Mesh(
        new THREE.PlaneGeometry(len, Math.max(0.14, w * 0.2)),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
      );
      coreLine.rotation.x = -Math.PI / 2;
      coreLine.position.y = 0.01;

      const railGeo = new THREE.PlaneGeometry(len, 0.07);
      const railMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
      const railL = new THREE.Mesh(railGeo, railMat);
      railL.rotation.x = -Math.PI / 2;
      railL.position.set(0, 0.015, w * 0.5);
      const railR = new THREE.Mesh(railGeo, railMat);
      railR.rotation.x = -Math.PI / 2;
      railR.position.set(0, 0.015, -w * 0.5);

      holder.add(beamFill, coreLine, railL, railR);
      this.aimPreviewGroup.add(holder);
      return;
    }

    if (shape === 'CONE' || shape === 'ARC') {
      const arcRad = ((arcDeg || 120) * Math.PI) / 180;
      const r = Math.max(1.0, radiusMeters);
      const fill = new THREE.Mesh(
        new THREE.CircleGeometry(r, 28, -rad - arcRad * 0.5, arcRad),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
      );
      fill.rotation.x = -Math.PI / 2;
      fill.position.set(origin.x, baseY + 0.02, origin.z);

      const border = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.14, r, 28, 1, -rad - arcRad * 0.5, arcRad),
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
      );
      border.rotation.x = -Math.PI / 2;
      border.position.set(origin.x, baseY + 0.03, origin.z);

      const pulseRing = new THREE.Mesh(
        new THREE.RingGeometry(r * 0.55 - 0.08, r * 0.55, 28, 1, -rad - arcRad * 0.5, arcRad),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
      );
      pulseRing.rotation.x = -Math.PI / 2;
      pulseRing.position.set(origin.x, baseY + 0.04, origin.z);
      this._pulseRingMeshes.push(pulseRing);

      this.aimPreviewGroup.add(fill, border, pulseRing);
      return;
    }

    // 3-Tier Circular AoE Telegraph
    const r = Math.max(0.8, radiusMeters);
    const center = endPoint || origin;
    const cy = Math.max(0.12, (center.y ?? 0.9) - 0.8);

    const tier1Fill = new THREE.Mesh(
      new THREE.CircleGeometry(r, 36),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
    );
    tier1Fill.rotation.x = -Math.PI / 2;
    tier1Fill.position.set(center.x, cy + 0.02, center.z);

    const tier2Border = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.14, r, 42),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
    );
    tier2Border.rotation.x = -Math.PI / 2;
    tier2Border.position.set(center.x, cy + 0.03, center.z);

    const tier3Pulse = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.45, r * 0.45 + 0.1, 36),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    tier3Pulse.rotation.x = -Math.PI / 2;
    tier3Pulse.position.set(center.x, cy + 0.04, center.z);
    this._pulseRingMeshes.push(tier3Pulse);

    this.aimPreviewGroup.add(tier1Fill, tier2Border, tier3Pulse);
  }

  renderCoverAnchorMarkers(anchors = [], hoveredAnchor = null, showAll = false) {
    disposeChildren(this.coverMarkerGroup);
    if (!Array.isArray(anchors) || anchors.length === 0) return;

    const list = showAll ? anchors : (hoveredAnchor ? [hoveredAnchor] : []);
    for (const a of list) {
      if (!a || a.destroyed) continue;
      const isHovered = hoveredAnchor && hoveredAnchor.id === a.id;
      const color = a.coverType === 'HIGH' ? 0x38bdf8 : 0xf59e0b;
      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(isHovered ? 0.34 : 0.22, 0),
        new THREE.MeshBasicMaterial({ color: isHovered ? 0xfacc15 : color, transparent: true, opacity: isHovered ? 0.95 : 0.65 })
      );
      marker.position.set(a.snapPosition.x, (a.snapPosition.y ?? 0) + 0.42, a.snapPosition.z);
      this.coverMarkerGroup.add(marker);

      if (isHovered) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.58, 20),
          new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(a.snapPosition.x, (a.snapPosition.y ?? 0) + 0.06, a.snapPosition.z);
        this.coverMarkerGroup.add(ring);
      }
    }
  }

  renderOverwatchCones(units = []) {
    disposeChildren(this.overwatchGroup);
    for (const u of units) {
      if (!u || u.isDead?.() || !u.overwatchCone) continue;
      const cone = u.overwatchCone;
      const o = cone.origin || u.mesh?.position;
      if (!o) continue;
      const r = cone.rangeMeters ?? 11.0;
      const halfRad = ((cone.halfAngleDeg ?? 38) * Math.PI) / 180;
      const aimRad = ((cone.aimAngleDeg ?? 0) * Math.PI) / 180;
      const sector = new THREE.Mesh(
        new THREE.CircleGeometry(r, 24, -aimRad - halfRad, halfRad * 2),
        new THREE.MeshBasicMaterial({
          color: (u.data?.faction === 0 || u.data?.faction === 'RADIANT') ? 0x38bdf8 : 0xef4444,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      sector.rotation.x = -Math.PI / 2;
      sector.position.set(o.x, Math.max(0.08, (o.y ?? 0.9) - 0.82), o.z);
      this.overwatchGroup.add(sector);
    }
  }

  renderReserveGhosts(scout, grid) {
    disposeChildren(this.ghostGroup);
    if (!this.mechanics.showReserveGhosts || !scout?.mesh?.position || !scout.isHiddenInReserve === false) {
      // Only show ghost positions around active stealth scout when toggled on
    }
    if (!this.mechanics.showReserveGhosts || !this.freeRoam?.active || !this.freeRoam?.singleScoutEnabled) return;
    if (!scout?.mesh?.position) return;

    const offsets = [{ dx: -1.8, dz: -1.3 }, { dx: 1.8, dz: -1.3 }, { dx: 0.0, dz: -2.2 }];
    const ghostGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.4, 10);
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, wireframe: true });
    const scoutFootY = scout.mesh.position.y - 0.9;
    for (const o of offsets) {
      const gx = scout.mesh.position.x + o.dx;
      const gz = scout.mesh.position.z + o.dz;
      let gy = scout.mesh.position.y - 0.1;
      if (grid?.isNavWorld3D && grid.sampleWalkableSurface) {
        const surf = grid.sampleWalkableSurface(gx, gz, scoutFootY);
        if (surf) gy = surf.y + 0.8;
      }
      const m = new THREE.Mesh(ghostGeo, ghostMat);
      m.position.set(gx, gy, gz);
      this.ghostGroup.add(m);
    }
  }

  _rebuildDebugGeometry() {
    disposeChildren(this.debugGroup);
    if (!this.enabled) return;

    this._syncUnitDebugRings();

    // 1. CoverAnchorNodes + outward normal arrows
    if (this.layers.coverAnchors) {
      const anchors = this.combat?.coverAnchors || [];
      const focus = this.sceneCtrl?.cameraTarget || this.combat?.activeUnit?.mesh?.position || null;
      const cullDist = anchors.length > 80 ? 38 : Infinity;
      for (const a of anchors) {
        if (!a || a.destroyed) continue;
        if (focus && cullDist < Infinity && a.snapPosition &&
          Math.hypot(a.snapPosition.x - focus.x, a.snapPosition.z - focus.z) > cullDist) {
          continue;
        }
        const col = a.coverType === 'HIGH' ? 0x38bdf8 : 0xf59e0b;
        const dot = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.22, 0.22),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })
        );
        dot.position.set(a.snapPosition.x, (a.snapPosition.y ?? 0) + 0.15, a.snapPosition.z);
        this.debugGroup.add(dot);

        const dir = new THREE.Vector3(a.outwardNormal.x, 0, a.outwardNormal.z).normalize();
        const arrow = new THREE.ArrowHelper(dir, dot.position, 0.75, col, 0.2, 0.14);
        this.debugGroup.add(arrow);
      }
    }

    // 2. Continuous HazardZoneContracts (L0 / L2 outlines)
    if (this.layers.hazardZones) {
      for (const hz of this.combat?.hazardZones || []) {
        if (!hz || !hz.origin) continue;
        const ringCol = hz.element === 'SMOKE' ? 0xcbd5e1
          : hz.element === 'WATER' || hz.element === 'ELECTRIFIED' ? 0x38bdf8
          : hz.element === 'OIL' ? 0xa16207
          : 0xf97316;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(Math.max(0.2, (hz.radiusMeters || 2.5) - 0.1), hz.radiusMeters || 2.5, 32),
          new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(hz.origin.x, (hz.origin.y ?? 0) + (hz.layer === 'L2' ? 1.15 : 0.12), hz.origin.z);
        this.debugGroup.add(ring);
      }
    }

    // 3. Enemy Facing Vectors & Sight Ranges
    if (this.layers.facingArcs) {
      for (const u of this.combat?.units || []) {
        if (!u || u.isDead?.() || u.isHiddenInReserve || !u.mesh?.position) continue;
        const rad = ((u.facingAngleDeg ?? 0) * Math.PI) / 180;
        const dir = new THREE.Vector3(Math.cos(rad), 0, Math.sin(rad));
        const origin = new THREE.Vector3(u.mesh.position.x, u.mesh.position.y + 0.25, u.mesh.position.z);
        const col = (u.data?.faction === 0 || u.data?.faction === 'RADIANT') ? 0x38bdf8 : 0xef4444;
        this.debugGroup.add(new THREE.ArrowHelper(dir, origin, 1.5, col, 0.32, 0.2));
      }
    }

    if (this.layers.overwatchCones) {
      this.renderOverwatchCones(this.combat?.units || []);
    }
  }

  update(dt = 0.016, elapsed = 0) {
    this._pulseTime = elapsed;
    for (const m of this._pulseRingMeshes) {
      const s = 0.75 + ((elapsed * 1.4) % 1) * 0.55;
      m.scale.setScalar(s);
    }

    if (this.freeRoam?.active && this.mechanics.showReserveGhosts) {
      this.renderReserveGhosts(this.freeRoam.activeScout, this.combat?.grid);
    } else if (this.ghostGroup.children.length > 0) {
      disposeChildren(this.ghostGroup);
    }

    if (this.enabled) {
      if (Math.floor(elapsed * 4) !== Math.floor((elapsed - dt) * 4)) {
        this._rebuildDebugGeometry();
      }
      const tel = this.drawerEl?.querySelector('#f1-telemetry');
      if (tel) {
        const mode = (this.combat?.state && this.combat.state !== 'IDLE' && !this.freeRoam?.active)
          ? 'TACTICAL_COMBAT'
          : (this.freeRoam?.mode || this.combat?.state || 'IDLE');
        const scout = this.freeRoam?.activeScout?.data?.name || this.combat?.activeUnit?.data?.name || 'None';
        const maxSus = Math.max(0, ...((this.combat?.units || []).map((u) => u.suspicionPct || 0)));
        const anchorsCount = (this.combat?.coverAnchors || []).filter((a) => !a.destroyed).length;
        const hzCount = (this.combat?.hazardZones || []).length;
        tel.innerHTML = `Mode: <b>${mode}</b> · Unit: <b>${scout}</b><br>Suspicion: <b>${maxSus}%</b> · Anchors: <b>${anchorsCount}</b> · Hazards: <b>${hzCount}</b>`;
      }
    }
  }

  dispose() {
    this.clearTactical();
    disposeChildren(this.debugGroup);
    this.scene?.remove(this.tacticalGroup);
    this.scene?.remove(this.debugGroup);
    this.drawerEl?.remove();
  }
}
