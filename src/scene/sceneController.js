import * as THREE from 'three';
import { GridManager, CoverType, ELEVATION_HEIGHT } from '../battle/gridManager.js';
import { NavWorld3D } from '../dungeon/navWorld3D.js';
import { VfxManager } from '../battle/vfxManager.js';
import { Faction } from '../data/units.js';
import { SKILLS, TargetType } from '../data/skills.js';
import { BASIC_ATTACKS } from '../data/basicAttacks.js';
import { CONSUMABLES } from '../data/equipment.js';
import { CLASS_ULTIMATES, DIRECTIONAL_ART_TIERS } from '../battle/directionalCombat.js';
import { TimeScale } from '../utils/rng.js';
import gsap from 'gsap';
import { gsapDuration } from '../utils/gsapAnimation.js';

function createShieldTexture(isFull) {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(32, 6);
  ctx.lineTo(54, 14);
  ctx.lineTo(52, 34);
  ctx.quadraticCurveTo(46, 50, 32, 58);
  ctx.quadraticCurveTo(18, 50, 12, 34);
  ctx.lineTo(10, 14);
  ctx.closePath();

  ctx.fillStyle = isFull ? 'rgba(56, 189, 248, 0.92)' : 'rgba(15, 23, 42, 0.75)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#38bdf8';
  ctx.stroke();

  if (!isFull) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.92)';
    ctx.fillRect(0, 0, 32, size);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SceneController {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.onTileHover = callbacks.onTileHover || null;
    this.onTileClick = callbacks.onTileClick || null;
    this.onRightClick = callbacks.onRightClick || null;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x24344d);
    this.scene.fog = new THREE.FogExp2(0x24344d, 0.0026);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.58;

    // Isometric Perspective Camera (45° Y / -35.264° X default)
    this.camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.5, 1600);
    this.currentRadius = 42;
    this.desiredRadius = 42;
    this.cameraYaw = Math.PI / 4;
    this.desiredYaw = Math.PI / 4;
    this.cameraPitch = Math.atan(1 / Math.SQRT2);
    this.desiredPitch = this.cameraPitch;
    this.cameraTarget = new THREE.Vector3(24, 0, 24);
    this.desiredTarget = new THREE.Vector3(24, 0, 24);

    // Micro screen shake state
    this._shakeTime = 0;
    this._shakeDuration = 0;
    this._shakeIntensity = 0;
    this._shakeOffset = new THREE.Vector3();

    this._setupLights();

    this.navWorld = new NavWorld3D(this.scene);
    this.labGrid = new GridManager(this.scene, 24, 24, 2.0);
    this.labGrid.geometryGroup.visible = false;
    this.labGrid.vfxGroup.visible = false;
    this.grid = this.navWorld;
    this.worldMode = 'nav3d';
    this.vfx = new VfxManager(this.scene);

    // Spatial overlays (collapsed into 2 InstancedMeshes for < 50 draw calls)
    this.overlayGroup = new THREE.Group();
    this.hoverGroup = new THREE.Group();
    this.lockedGroup = new THREE.Group();
    this.scene.add(this.overlayGroup, this.hoverGroup, this.lockedGroup);

    this.halfShieldTex = createShieldTexture(false);
    this.fullShieldTex = createShieldTexture(true);

    this._initOverlayMaterials();

    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();
    this.lastPointerClient = { x: 0, y: 0 };
    this.pointerDirty = false;
    this.raycastLocked = false;
    this.hoveredCell = null;
    this.hoveredWorldPoint = null;
    this.keysPressed = new Set();
    this.panKeysEnabled = true;

    this.isPanning = false;
    this.isRotating = false;
    this.dragLast = { x: 0, y: 0 };
    this.pointerDown = { x: 0, y: 0 };

    this.cachedReachable = new Map();
    this.cachedTargets = new Map();

    this._bindEvents();
    this._syncCameraTransform();
  }

  _setupLights() {
    this.ambientLight = new THREE.AmbientLight(0xf8fbff, 1.15);
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x6d7d96, 1.85);
    this.scene.add(this.ambientLight, this.hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfffbf0, 2.75);
    dirLight.position.set(42, 66, 38);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 180;
    const dShadow = 52;
    dirLight.shadow.camera.left = -dShadow;
    dirLight.shadow.camera.right = dShadow;
    dirLight.shadow.camera.top = dShadow;
    dirLight.shadow.camera.bottom = -dShadow;
    dirLight.shadow.bias = -0.0005;
    this.dirLight = dirLight;
    this.scene.add(dirLight);
    this.scene.add(dirLight.target);
    dirLight.target.position.set(24, 0, 24);

    this.rimLight = new THREE.DirectionalLight(0xbae6fd, 1.35);
    this.rimLight.position.set(-42, 34, -40);
    this.scene.add(this.rimLight);

    // Local warm-neutral fill light tracking cameraTarget so active units & stonework stay clear
    this.cameraFillLight = new THREE.PointLight(0xf8fbff, 2.45, 140, 1.0);
    this.cameraFillLight.position.set(16, 18, 34);
    this.scene.add(this.cameraFillLight);
  }

  useWorldMode(mode = 'nav3d') {
    const useLab = mode === 'lab_grid';
    this.worldMode = useLab ? 'lab_grid' : 'nav3d';
    const navVis = !useLab;
    if (this.navWorld) {
      if (this.navWorld.geometryGroup) this.navWorld.geometryGroup.visible = navVis;
      if (this.navWorld.vfxGroup) this.navWorld.vfxGroup.visible = navVis;
      if (this.navWorld.routeGroup) this.navWorld.routeGroup.visible = navVis;
      if (this.navWorld.navDebugGroup) this.navWorld.navDebugGroup.visible = navVis && Boolean(this.navWorld.navDebugEnabled);
      if (this.navWorld.lightPoolGroup) this.navWorld.lightPoolGroup.visible = navVis;
    }
    if (this.labGrid) {
      if (this.labGrid.geometryGroup) this.labGrid.geometryGroup.visible = useLab;
      if (this.labGrid.vfxGroup) this.labGrid.vfxGroup.visible = useLab;
    }
    this.grid = useLab ? this.labGrid : this.navWorld;
    this.clearOverlays();
    return this.grid;
  }

  setLightingPreset(mode = 'dungeon') {
    if (mode === 'town_hub') {
      this.scene.background.setHex(0xc5dde4);
      this.scene.fog = new THREE.FogExp2(0xc5dde4, 0.00085);
      if (this.ambientLight) {
        this.ambientLight.color.setHex(0xf8fbff);
        this.ambientLight.intensity = 0.92;
      }
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0xffffff);
        this.hemiLight.groundColor.setHex(0x829199);
        this.hemiLight.intensity = 1.65;
      }
      if (this.dirLight) {
        this.dirLight.color.setHex(0xfffbf0);
        this.dirLight.intensity = 2.45;
      }
      if (this.rimLight) {
        this.rimLight.color.setHex(0xbae6fd);
        this.rimLight.intensity = 0.80;
      }
      if (this.cameraFillLight) {
        this.cameraFillLight.color.setHex(0xf8fbff);
        this.cameraFillLight.intensity = 0.78;
        this.cameraFillLight.distance = 220;
        this.cameraFillLight.decay = 1.0;
      }
      this.renderer.toneMappingExposure = 1.38;
    } else {
      this.scene.background.setHex(0x2b3f5e);
      this.scene.fog = new THREE.FogExp2(0x2b3f5e, 0.00085);
      if (this.ambientLight) {
        this.ambientLight.color.setHex(0xf8fbff);
        this.ambientLight.intensity = 1.15;
      }
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0xffffff);
        this.hemiLight.groundColor.setHex(0x6d7d96);
        this.hemiLight.intensity = 1.85;
      }
      if (this.dirLight) {
        this.dirLight.color.setHex(0xfffbf0);
        this.dirLight.intensity = 2.75;
      }
      if (this.rimLight) {
        this.rimLight.color.setHex(0xbae6fd);
        this.rimLight.intensity = 1.35;
      }
      if (this.cameraFillLight) {
        this.cameraFillLight.color.setHex(0xf8fbff);
        this.cameraFillLight.intensity = 2.45;
        this.cameraFillLight.distance = 140;
        this.cameraFillLight.decay = 1.0;
      }
      this.renderer.toneMappingExposure = 1.58;
    }
  }

  _initOverlayMaterials() {
    this.tilePlaneGeo = new THREE.PlaneGeometry(1.82, 1.82);
    this.tileEdgeGeo = new THREE.EdgesGeometry(this.tilePlaneGeo);

    this.mats = {
      moveTile: new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }),
      moveEdge: new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 }),
      sprintTile: new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
      sprintEdge: new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.72 }),
      pathTile: new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false }),
      sprintPathTile: new THREE.MeshBasicMaterial({ color: 0xfcd34d, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
      attackTile: new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }),
      attackEdge: new THREE.LineBasicMaterial({ color: 0xf87171 }),
      allyTile: new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false }),
      allyEdge: new THREE.LineBasicMaterial({ color: 0x34d399 }),
      skillAreaTile: new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }),
      skillAreaEdge: new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.7 }),
      hoverCursor: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
      lockedEdge: new THREE.LineBasicMaterial({ color: 0xffffff })
    };
  }

  _bindEvents() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('pointerdown', (e) => {
      this.pointerDown = { x: e.clientX, y: e.clientY };
      this.dragLast = { x: e.clientX, y: e.clientY };
      if (e.button === 0) this.isRotating = true;
      else if (e.button === 1 || e.button === 2) this.isPanning = true;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const dx = e.clientX - this.dragLast.x;
      const dy = e.clientY - this.dragLast.y;
      this.dragLast = { x: e.clientX, y: e.clientY };

      if (this.isRotating && Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) > 4) {
        this.desiredYaw -= dx * 0.0065;
        this.desiredPitch = THREE.MathUtils.clamp(this.desiredPitch + dy * 0.0055, 0.35, 1.32);
        return;
      }

      if (this.isPanning) {
        const scale = (this.currentRadius * 0.72) / window.innerHeight;
        const right = new THREE.Vector3(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));
        const forward = new THREE.Vector3(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw));
        this.desiredTarget.addScaledVector(right, -dx * scale);
        this.desiredTarget.addScaledVector(forward, dy * scale * 1.4);
        return;
      }

      this._updatePointerNDC(e);
      this.pointerDirty = true;
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (e.button === 0) this.isRotating = false;
      if (e.button === 1 || e.button === 2) {
        this.isPanning = false;
        if (e.button === 2 && Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) <= 6) {
          if (this.onRightClick) this.onRightClick();
        }
        return;
      }
      if (e.button !== 0) return;
      if (Math.hypot(e.clientX - this.pointerDown.x, e.clientY - this.pointerDown.y) > 6) return;

      this._updatePointerNDC(e);
      const hit = this.raycastWorldPoint();
      if (hit && this.onTileClick) this.onTileClick(hit.cell, hit.point);
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.1 : 0.9;
      this.desiredRadius = THREE.MathUtils.clamp(this.desiredRadius * factor, 16, 240);
    }, { passive: false });

    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.setSize(w, h, false);
    });
  }

  _updatePointerNDC(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.lastPointerClient = { x: e.clientX, y: e.clientY };
  }

  raycastWorldPoint() {
    if (!this.grid?.walkableMeshes?.length) return null;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.grid.walkableMeshes, false);

    if (this.grid.isNavWorld3D) {
      for (const hit of hits) {
        if (hit.object.material?.transparent && hit.object.material.opacity < 0.5) continue;
        let vis = true;
        let p = hit.object;
        while (p) {
          if (!p.visible) {
            vis = false;
            break;
          }
          p = p.parent;
        }
        if (!vis) continue;
        const samp = this.grid.sampleWalkableSurface(hit.point.x, hit.point.z, hit.point.y, 1.5);
        if (!samp) continue;
        const wp = new THREE.Vector3(hit.point.x, samp.y, hit.point.z);
        return {
          point: wp,
          worldPos: wp.clone(),
          cell: { ...this.grid.worldToGrid(wp), worldPos: wp.clone(), surfaceId: 'nav3d' },
          surfaceId: 'nav3d'
        };
      }
      return null;
    }

    for (const hit of hits) {
      if (hit.object.material?.transparent && hit.object.material.opacity < 0.5) continue;
      const surfaceId = hit.object.userData?.surfaceId || 'surface_0';
      const cell = hit.object.userData?.gridCell ?? this.grid.worldToGrid(hit.point);
      const navCell = this.grid.getCell(cell.x, cell.y, surfaceId);
      if (!navCell || navCell.isVoid) continue;
      return {
        point: hit.point.clone(),
        cell: { x: cell.x, y: cell.y, surfaceId },
        surfaceId
      };
    }
    return null;
  }

  raycastFloor() {
    return this.raycastWorldPoint()?.cell || null;
  }

  snapRotate(dir) {
    gsap.to(this, {
      desiredYaw: this.desiredYaw + dir * (Math.PI / 2),
      duration: gsapDuration(260),
      ease: 'power2.out'
    });
  }

  focusOnWorldPos(pos) {
    if (!pos) return;
    gsap.killTweensOf(this.desiredTarget);
    gsap.to(this.desiredTarget, {
      x: pos.x ?? 0,
      y: pos.y ?? 0,
      z: pos.z ?? 0,
      duration: gsapDuration(420),
      ease: 'power2.out'
    });
  }

  focusOnCell(cell) {
    if (!cell) return;
    if (cell.worldPos || typeof cell.z === 'number') {
      this.focusOnWorldPos(cell.worldPos || cell);
      return;
    }
    const target = this.grid.gridToWorld(cell.x, cell.y, 0, cell.surfaceId || null);
    this.focusOnWorldPos(target);
  }

  shake(intensity = 0.18, durationMs = 120) {
    this._shakeIntensity = intensity;
    this._shakeDuration = durationMs / 1000;
    this._shakeTime = this._shakeDuration;
  }

  projectToScreen(worldPos) {
    const v = worldPos.clone().project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight
    };
  }

  clearOverlays() {
    this._clearGroup(this.overlayGroup);
    this._clearGroup(this.hoverGroup);
    this._clearGroup(this.lockedGroup);
    this.cachedReachable.clear();
    this.cachedTargets.clear();
  }

  showReachableCells(cells) {
    this._clearGroup(this.overlayGroup);
    for (const cell of cells) {
      this._addTileOverlay(
        this.overlayGroup,
        cell.x,
        cell.y,
        this.mats.moveTile,
        this.mats.moveEdge,
        0.03,
        cell.surfaceId || 'surface_0'
      );
    }
  }

  clearHover() {
    this._clearGroup(this.hoverGroup);
  }

  clearLockedPreview() {
    this._clearGroup(this.lockedGroup);
  }

  showLockedPreview(stagedAction) {
    this._clearGroup(this.lockedGroup);
    if (!stagedAction) return;

    if (this.grid?.isNavWorld3D) {
      if (stagedAction.type === 'move' || stagedAction.type === 'move_and_attack') {
        const pts = Array.isArray(stagedAction.worldPath) && stagedAction.worldPath.length >= 2
          ? stagedAction.worldPath.map((p) => ({ x: p.x, y: p.y ?? 0, z: p.z }))
          : (Array.isArray(stagedAction.path) && stagedAction.path.length >= 2)
          ? this.buildWorldLineFromPath(stagedAction.path)
          : (stagedAction.originWorld && stagedAction.worldDestination)
          ? [stagedAction.originWorld, stagedAction.worldDestination]
          : [];
        if (pts.length >= 2) {
          this._ensureHoverLineAssets();
          const geo = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p.x, (p.y ?? 0) + 0.11, p.z)));
          const line = new THREE.Line(geo, stagedAction.apCost === 2 ? this._hoverLineMats.sprint : this._hoverLineMats.emerald);
          line.computeLineDistances();
          line.renderOrder = 4;
          line.userData.disposeGeo = true;
          this.lockedGroup.add(line);
          const endPt = pts[pts.length - 1];
          const ring = new THREE.Mesh(this._hoverRingGeo, this._hoverRingMats.emerald);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(endPt.x, (endPt.y ?? 0) + 0.08, endPt.z);
          this.lockedGroup.add(ring);
        }
      }
      return;
    }

    if ((stagedAction.type === 'move' || stagedAction.type === 'move_and_attack') && stagedAction.path) {
      const isSprint = stagedAction.apCost === 2;
      for (let i = 1; i < stagedAction.path.length; i++) {
        const p = stagedAction.path[i];
        this._addTileOverlay(
          this.lockedGroup,
          p.x,
          p.y,
          isSprint ? this.mats.sprintPathTile : this.mats.pathTile,
          this.mats.lockedEdge,
          0.055
        );
      }
    }
    if (stagedAction.type !== 'move' && stagedAction.targetCell) {
      const rad = stagedAction.aoeRadius ?? 0;
      for (let dx = -rad; dx <= rad; dx++) {
        for (let dy = -rad; dy <= rad; dy++) {
          const ax = stagedAction.targetCell.x + dx;
          const ay = stagedAction.targetCell.y + dy;
          if (this.grid.inBounds(ax, ay)) {
            this._addTileOverlay(this.lockedGroup, ax, ay, this.mats.hoverCursor, this.mats.lockedEdge, 0.06);
          }
        }
      }
    }
  }

  refreshSpatialOverlays(unit, inputMode, units, isPlayerInput, meleeDirection = null, extra = {}) {
    this._clearGroup(this.overlayGroup);
    this.cachedReachable.clear();
    this.cachedTargets.clear();

    if (!unit || unit.data.faction !== Faction.RADIANT || !isPlayerInput) return;
    const isNav3D = Boolean(this.grid?.isNavWorld3D);
    const isGridless = Boolean(extra?.gridless) || isNav3D;

    if (inputMode === 'move' && ((unit.canMove && !unit.hasMovedThisTurn) || unit.ap >= 1)) {
      const moveRange = unit.getEffectiveMoveRange();
      const maxRange = isGridless ? moveRange : (unit.ap >= 2 ? moveRange * 2 : moveRange);
      if (!isNav3D) {
        const cells = this.grid.getReachableCells({ ...unit.gridPos, surfaceId: unit.surfaceId }, maxRange);
        for (const c of cells) {
          const isSprint = !isGridless && c.dist > moveRange;
          const apCost = isGridless ? 0 : (isSprint ? 2 : 1);
          this.cachedReachable.set(`${c.x},${c.y}`, { ...c, apCost });
          if (!isGridless) {
            this._addTileOverlay(
              this.overlayGroup,
              c.x,
              c.y,
              isSprint ? this.mats.sprintTile : this.mats.moveTile,
              isSprint ? this.mats.sprintEdge : this.mats.moveEdge,
              0.03,
              c.surfaceId
            );
            const cov = this.grid.getBestAdjacentCover(c.x, c.y);
            if (cov !== CoverType.NONE) this._addShieldSprite(this.overlayGroup, c.x, c.y, cov);
          }
        }
      }

      if (isGridless ? unit.ap >= 1 : unit.ap >= 2) {
        for (const u of units) {
          if (u.isDead() || u.data.faction === Faction.RADIANT) continue;
          const visible = isNav3D ? this.grid.isWorldPosVisible(u.mesh.position) : this.grid.isCellVisible(u.gridPos.x, u.gridPos.y);
          if (!visible) continue;

          if (isNav3D) {
            const distM = Math.hypot(u.mesh.position.x - unit.mesh.position.x, u.mesh.position.z - unit.mesh.position.z);
            const dy = Math.abs(u.mesh.position.y - unit.mesh.position.y);
            if (distM <= 2.65 && dy <= 2.2) {
              this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: null });
            } else {
              const approach = this.grid.findDirectionalMeleeApproach(unit.mesh.position, u.mesh.position, moveRange, meleeDirection);
              if (approach) {
                this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: approach.path });
              }
            }
          } else {
            const dist = Math.abs(u.gridPos.x - unit.gridPos.x) + Math.abs(u.gridPos.y - unit.gridPos.y);
            if (dist === 1 && this.grid.canStep(unit.gridPos.x, unit.gridPos.y, u.gridPos.x, u.gridPos.y)) {
              this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: null });
              if (!isGridless) {
                this._addTileOverlay(this.overlayGroup, u.gridPos.x, u.gridPos.y, this.mats.attackTile, this.mats.attackEdge, 0.04);
              }
            } else {
              const approach = this.grid.findDirectionalMeleeApproach(unit.gridPos, u.gridPos, moveRange, meleeDirection);
              if (approach) {
                this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: approach.path });
                if (!isGridless) {
                  this._addTileOverlay(this.overlayGroup, u.gridPos.x, u.gridPos.y, this.mats.attackTile, this.mats.sprintEdge, 0.04);
                }
              }
            }
          }
        }
      }
      return;
    }

    if (inputMode.startsWith('directional:') || inputMode.startsWith('ultimate:') || inputMode === 'ultimate') {
      if (isNav3D) return; // Continuous 360° free aim across walkable world
      const isUltimate = inputMode.startsWith('ultimate:') || inputMode === 'ultimate';
      const tier = isUltimate
        ? (inputMode.startsWith('ultimate:') ? inputMode.slice('ultimate:'.length) : '')
        : inputMode.slice('directional:'.length);
      const range = isUltimate
        ? CLASS_ULTIMATES[unit.data.archetype]?.range ?? 0
        : DIRECTIONAL_ART_TIERS[tier]?.range ?? 0;
      if (range <= 0) return;
      for (let x = Math.max(0, unit.gridPos.x - range); x <= Math.min(this.grid.width - 1, unit.gridPos.x + range); x++) {
        for (let y = Math.max(0, unit.gridPos.y - range); y <= Math.min(this.grid.height - 1, unit.gridPos.y + range); y++) {
          const distance = Math.hypot(x - unit.gridPos.x, y - unit.gridPos.y);
          const cell = this.grid.getCell(x, y, unit.surfaceId);
          if (distance <= range && distance > 0 && cell && !cell.isVoid) {
            this.cachedTargets.set(`${x},${y}`, { cell: { x, y, surfaceId: unit.surfaceId } });
            if (!isGridless) {
              this._addTileOverlay(
                this.overlayGroup,
                x,
                y,
                this.mats.attackTile,
                this.mats.attackEdge,
                0.04,
                unit.surfaceId
              );
            }
          }
        }
      }
      return;
    }

    if ((inputMode === 'projectile' || inputMode === 'melee') && unit.ap >= 1) {
      const atkId = inputMode === 'projectile'
        ? (unit.getBasicProjectileId ? unit.getBasicProjectileId() : unit.data.basicProjectile)
        : (unit.getBasicMeleeId ? unit.getBasicMeleeId() : unit.data.basicMelee);
      const atk = BASIC_ATTACKS[atkId];
      if (!atk) return;
      const rangeBonus = inputMode === 'projectile'
        ? (unit.getEffectiveRangeBonus ? unit.getEffectiveRangeBonus(atk) : (unit.hasStatus?.('FOCUSED') ? 1 : 0))
        : 0;
      const moveRange = unit.getEffectiveMoveRange();
      for (const u of units) {
        if (u.isDead() || u.data.faction === Faction.RADIANT) continue;
        const visible = isNav3D ? this.grid.isWorldPosVisible(u.mesh.position) : this.grid.isCellVisible(u.gridPos.x, u.gridPos.y);
        if (!visible) continue;

        if (isNav3D) {
          const distM = Math.hypot(u.mesh.position.x - unit.mesh.position.x, u.mesh.position.z - unit.mesh.position.z);
          const effM = inputMode === 'projectile'
            ? this.grid.getElevationScaledRangeMeters((atk.range + rangeBonus) * 2.0, unit.mesh.position, u.mesh.position)
            : 2.65;
          if (distM <= effM && (!atk.requiresLos || this.grid.hasLineOfSight3D(unit.mesh.position, u.mesh.position, this.grid.combatHazardZones))) {
            this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: null });
          } else if (inputMode === 'melee' && unit.ap >= 2) {
            const approach = this.grid.findDirectionalMeleeApproach(unit.mesh.position, u.mesh.position, moveRange, meleeDirection);
            if (approach) {
              this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: approach.path });
            }
          }
        } else {
          const dist = Math.abs(u.gridPos.x - unit.gridPos.x) + Math.abs(u.gridPos.y - unit.gridPos.y);
          const effRange = inputMode === 'projectile'
            ? this.grid.getElevationScaledRange(atk.range + rangeBonus, unit.gridPos, u.gridPos)
            : atk.range;
          if (dist <= effRange && (!atk.requiresLos || this.grid.hasLineOfSight(unit.gridPos, u.gridPos))) {
            this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: null });
            if (!isGridless) this._addTileOverlay(this.overlayGroup, u.gridPos.x, u.gridPos.y, this.mats.attackTile, this.mats.attackEdge, 0.04);
          } else if (inputMode === 'melee' && unit.ap >= 2) {
            const approach = this.grid.findDirectionalMeleeApproach(unit.gridPos, u.gridPos, moveRange, meleeDirection);
            if (approach) {
              this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: approach.path });
              if (!isGridless) this._addTileOverlay(this.overlayGroup, u.gridPos.x, u.gridPos.y, this.mats.attackTile, this.mats.sprintEdge, 0.04);
            }
          }
        }
      }
      return;
    }

    if (inputMode.startsWith('skill:')) {
      const skillId = inputMode.slice(6);
      const skill = SKILLS[skillId];
      if (!skill || !unit.canUseSkill(skillId)) return;
      const rangeBonus = skill.range > 1
        ? (unit.getEffectiveRangeBonus ? unit.getEffectiveRangeBonus(skill) : (unit.hasStatus?.('FOCUSED') ? 1 : 0))
        : 0;

      if (skill.targetType === TargetType.ENEMY) {
        const moveRange = unit.getEffectiveMoveRange();
        for (const u of units) {
          if (u.isDead() || u.data.faction === Faction.RADIANT) continue;
          const visible = isNav3D ? this.grid.isWorldPosVisible(u.mesh.position) : this.grid.isCellVisible(u.gridPos.x, u.gridPos.y);
          if (!visible) continue;

          if (isNav3D) {
            const distM = Math.hypot(u.mesh.position.x - unit.mesh.position.x, u.mesh.position.z - unit.mesh.position.z);
            const effM = skill.range > 1
              ? this.grid.getElevationScaledRangeMeters((skill.range + rangeBonus) * 2.0, unit.mesh.position, u.mesh.position)
              : 2.65;
            if (distM <= effM && (!skill.requiresLos || this.grid.hasLineOfSight3D(unit.mesh.position, u.mesh.position, this.grid.combatHazardZones))) {
              this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: null });
            } else if (skill.range === 1 && unit.ap >= 2) {
              const approach = this.grid.findDirectionalMeleeApproach(unit.mesh.position, u.mesh.position, moveRange, meleeDirection);
              if (approach) {
                this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: approach.path });
              }
            }
          } else {
            const dist = Math.abs(u.gridPos.x - unit.gridPos.x) + Math.abs(u.gridPos.y - unit.gridPos.y);
            const effRange = skill.range > 1
              ? this.grid.getElevationScaledRange(skill.range + rangeBonus, unit.gridPos, u.gridPos)
              : skill.range;
            if (dist <= effRange && (!skill.requiresLos || this.grid.hasLineOfSight(unit.gridPos, u.gridPos))) {
              this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: null });
              if (!isGridless) this._addTileOverlay(this.overlayGroup, u.gridPos.x, u.gridPos.y, this.mats.attackTile, this.mats.attackEdge, 0.04);
            } else if (skill.range === 1 && unit.ap >= 2) {
              const approach = this.grid.findDirectionalMeleeApproach(unit.gridPos, u.gridPos, moveRange, meleeDirection);
              if (approach) {
                this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos, movePath: approach.path });
                if (!isGridless) this._addTileOverlay(this.overlayGroup, u.gridPos.x, u.gridPos.y, this.mats.attackTile, this.mats.sprintEdge, 0.04);
              }
            }
          }
        }
      } else if (skill.targetType === TargetType.ALLY) {
        for (const u of units) {
          if (u.isDead() || u.data.faction !== Faction.RADIANT) continue;
          if (skill.allowSelf === false && u === unit) continue;
          const distM = isNav3D
            ? Math.hypot(u.mesh.position.x - unit.mesh.position.x, u.mesh.position.z - unit.mesh.position.z)
            : (Math.abs(u.gridPos.x - unit.gridPos.x) + Math.abs(u.gridPos.y - unit.gridPos.y)) * 2.0;
          if (distM <= (skill.range || 1) * 2.0 + 0.6) {
            this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos });
            if (!isNav3D) this._addTileOverlay(this.overlayGroup, u.gridPos.x, u.gridPos.y, this.mats.allyTile, this.mats.allyEdge, 0.04);
          }
        }
      } else if (!isNav3D && (skill.targetType === TargetType.EMPTY_TILE || skill.targetType === TargetType.GROUND_AOE)) {
        for (let x = 0; x < this.grid.width; x++) {
          for (let y = 0; y < this.grid.height; y++) {
            const dist = Math.abs(x - unit.gridPos.x) + Math.abs(y - unit.gridPos.y);
            const effRange = this.grid.getElevationScaledRange(skill.range + rangeBonus, unit.gridPos, { x, y });
            if (dist > effRange || dist === 0) continue;
            if (skill.targetType === TargetType.EMPTY_TILE && this.grid.isSolid(x, y)) continue;
            if (skill.requiresLos && !this.grid.hasLineOfSight(unit.gridPos, { x, y })) continue;
            this.cachedTargets.set(`${x},${y}`, { unit: null, cell: { x, y } });
            this._addTileOverlay(this.overlayGroup, x, y, this.mats.skillAreaTile, this.mats.skillAreaEdge, 0.032);
          }
        }
      }
      return;
    }

    if (inputMode.startsWith('consumable:')) {
      const cid = inputMode.slice(11);
      const item = CONSUMABLES[cid];
      const hasUnused = unit.hasConsumableCharge
        ? unit.hasConsumableCharge(cid)
        : (unit.satchelCharges || []).some((c) => c.id === cid && !c.used);
      const apCost = unit.getConsumableApCost ? unit.getConsumableApCost(cid) : (item?.apCost ?? 1);
      if (!item || !hasUnused || (unit.ap < apCost && !unit.hasZeroApAvailable)) return;
      if (item.targetType === 'ALLY') {
        for (const u of units) {
          if (u.isDead() || u.data.faction !== Faction.RADIANT) continue;
          const distM = isNav3D
            ? Math.hypot(u.mesh.position.x - unit.mesh.position.x, u.mesh.position.z - unit.mesh.position.z)
            : (Math.abs(u.gridPos.x - unit.gridPos.x) + Math.abs(u.gridPos.y - unit.gridPos.y)) * 2.0;
          if (distM <= item.range * 2.0 + 0.6) {
            this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos });
            if (!isNav3D) this._addTileOverlay(this.overlayGroup, u.gridPos.x, u.gridPos.y, this.mats.allyTile, this.mats.allyEdge, 0.04);
          }
        }
      } else if (item.targetType === 'DOWNED_ALLY') {
        for (const u of units) {
          if (!u.isDead() || u.data.faction !== Faction.RADIANT) continue;
          const distM = isNav3D
            ? Math.hypot(u.mesh.position.x - unit.mesh.position.x, u.mesh.position.z - unit.mesh.position.z)
            : Math.max(Math.abs(u.gridPos.x - unit.gridPos.x), Math.abs(u.gridPos.y - unit.gridPos.y)) * 2.0;
          if (distM <= ((item.range ?? 1) * 2.0 + 0.6)) {
            this.cachedTargets.set(`${u.gridPos.x},${u.gridPos.y}`, { unit: u, cell: u.gridPos });
            if (!isNav3D) this._addTileOverlay(this.overlayGroup, u.gridPos.x, u.gridPos.y, this.mats.allyTile, this.mats.allyEdge, 0.04);
          }
        }
      } else if (item.targetType === 'SELF' || item.targetType === 'OUT_OF_COMBAT') {
        this.cachedTargets.set(`${unit.gridPos.x},${unit.gridPos.y}`, { unit, cell: unit.gridPos });
        if (!isNav3D) this._addTileOverlay(this.overlayGroup, unit.gridPos.x, unit.gridPos.y, this.mats.allyTile, this.mats.allyEdge, 0.04);
      } else if (!isNav3D) {
        for (let x = 0; x < this.grid.width; x++) {
          for (let y = 0; y < this.grid.height; y++) {
            const dist = Math.abs(x - unit.gridPos.x) + Math.abs(y - unit.gridPos.y);
            if (dist > item.range || dist === 0) continue;
            if (this.grid.getCell(x, y)?.isVoid) continue;
            this.cachedTargets.set(`${x},${y}`, { unit: null, cell: { x, y } });
            this._addTileOverlay(this.overlayGroup, x, y, this.mats.skillAreaTile, this.mats.skillAreaEdge, 0.032);
          }
        }
      }
      return;
    }

    if (inputMode === 'face') {
      this.previewFaceDirection(unit, null);
      return;
    }

    if (inputMode === 'loot_cache' && unit.ap >= 1) {
      const caches = extra.adjacentCaches || [];
      for (const cache of caches) {
        const key = `${cache.x},${cache.y}`;
        this.cachedTargets.set(key, { cache, cell: { x: cache.x, y: cache.y } });
        if (!isNav3D) this._addTileOverlay(this.overlayGroup, cache.x, cache.y, this.mats.allyTile, this.mats.allyEdge, 0.04);
      }
    }
  }

  _ensureHoverLineAssets() {
    if (this._hoverLineAssetsReady) return;
    this._hoverLineAssetsReady = true;
    this._hoverRingGeo = new THREE.RingGeometry(0.42, 0.56, 28);
    this._hoverRingGeo.rotateX(-Math.PI / 2);
    this._hoverSnapGeo = new THREE.OctahedronGeometry(0.30, 0);
    this._hoverLineMats = {
      cyan: new THREE.LineDashedMaterial({ color: 0x7dd3fc, dashSize: 0.45, gapSize: 0.25, transparent: true, opacity: 0.94 }),
      sprint: new THREE.LineDashedMaterial({ color: 0xfacc15, dashSize: 0.45, gapSize: 0.25, transparent: true, opacity: 0.94 }),
      emerald: new THREE.LineDashedMaterial({ color: 0x34d399, dashSize: 0.45, gapSize: 0.25, transparent: true, opacity: 0.96 }),
      blocked: new THREE.LineDashedMaterial({ color: 0xf87171, dashSize: 0.45, gapSize: 0.25, transparent: true, opacity: 0.92 })
    };
    this._hoverRingMats = {
      cyan: new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
      sprint: new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
      emerald: new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }),
      blocked: new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    };
    this._hoverSnapMat = new THREE.MeshBasicMaterial({ color: 0x34d399, wireframe: true, transparent: true, opacity: 0.95 });
  }

  _canWalkDirectSegment(pA, pB, surfId = 'surface_0') {
    const dx = pB.x - pA.x;
    const dz = pB.z - pA.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return true;
    const steps = Math.max(2, Math.ceil(dist / 0.85));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = pA.x + dx * t;
      const sz = pA.z + dz * t;
      const c = this.grid.worldToGrid({ x: sx, z: sz });
      if (!this.grid.inBounds(c.x, c.y)) return false;
      const cell = this.grid.getCell(c.x, c.y, surfId);
      if (!cell || cell.isVoid || cell.cover === CoverType.WALL || cell.cover === CoverType.FULL) return false;
      const elev = this.grid.getElevationY(c.x, c.y, surfId);
      if (Math.abs(elev - pA.y) > 0.35) return false;
    }
    return true;
  }

  buildWorldLineFromPath(path, startPoint = null, endPoint = null) {
    if (!path || path.length === 0) return [];
    if (this.grid?.isNavWorld3D) {
      const pts = path.map((c) => {
        if (c.worldPos) return new THREE.Vector3(c.worldPos.x, c.worldPos.y ?? 0, c.worldPos.z);
        if (typeof c.xWorld === 'number' && typeof c.zWorld === 'number') {
          return new THREE.Vector3(c.xWorld, c.yWorld ?? 0, c.zWorld);
        }
        if (typeof c.z === 'number') return new THREE.Vector3(c.x, c.y ?? 0, c.z);
        const w = this.grid.gridToWorld(c.x, c.y, 0);
        return new THREE.Vector3(w.x, w.y, w.z);
      });
      if (startPoint && pts.length > 0) {
        pts[0].set(startPoint.x, startPoint.y ?? pts[0].y, startPoint.z);
      }
      if (endPoint && pts.length > 0) {
        const last = pts[pts.length - 1];
        last.set(endPoint.x, endPoint.y ?? last.y, endPoint.z);
      }
      return pts;
    }
    const raw = path.map((c) => {
      const surf = c.surfaceId || 'surface_0';
      const w = this.grid.gridToWorld(c.x, c.y, 0, surf);
      return { x: w.x, y: this.grid.getElevationY(c.x, c.y, surf), z: w.z, surf };
    });
    if (startPoint) {
      raw[0].x = startPoint.x;
      raw[0].z = startPoint.z;
    }
    if (endPoint && raw.length > 0) {
      const last = raw[raw.length - 1];
      last.x = endPoint.x;
      last.z = endPoint.z;
    }
    if (raw.length <= 2) {
      return raw.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    }
    const simplified = [raw[0]];
    let curr = 0;
    while (curr < raw.length - 1) {
      let furthest = curr + 1;
      for (let j = raw.length - 1; j > curr + 1; j--) {
        if (raw[j].surf === raw[curr].surf && this._canWalkDirectSegment(raw[curr], raw[j], raw[curr].surf)) {
          furthest = j;
          break;
        }
      }
      simplified.push(raw[furthest]);
      curr = furthest;
    }
    return simplified.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  }

  showHoverWorldLinePath(points, options = {}) {
    if (!options.keepExisting) this._clearGroup(this.hoverGroup);
    if (!points || points.length < 2) return;
    this._ensureHoverLineAssets();
    const variant = options.snapAnchor
      ? 'emerald'
      : options.blocked
        ? 'blocked'
        : options.isSprint
          ? 'sprint'
          : (options.variant || 'cyan');

    const vec3s = points.map((p) => new THREE.Vector3(p.x, (p.y ?? 0) + 0.09, p.z));
    const geo = new THREE.BufferGeometry().setFromPoints(vec3s);
    const line = new THREE.Line(geo, this._hoverLineMats[variant] || this._hoverLineMats.cyan);
    line.computeLineDistances();
    line.renderOrder = 4;
    line.userData.disposeGeo = true;
    this.hoverGroup.add(line);

    const endPt = vec3s[vec3s.length - 1];
    const rp = options.targetRingPoint || endPt;
    const ringMat = options.targetRingVariant
      ? (this._hoverRingMats[options.targetRingVariant] || this._hoverRingMats.sprint)
      : (this._hoverRingMats[variant] || this._hoverRingMats.cyan);
    const ring = new THREE.Mesh(this._hoverRingGeo, ringMat);
    ring.position.set(rp.x, (rp.y ?? endPt.y) + 0.01, rp.z);
    ring.renderOrder = 4;
    this.hoverGroup.add(ring);

    if (options.snapAnchor?.snapPosition) {
      const sp = options.snapAnchor.snapPosition;
      const diamond = new THREE.Mesh(this._hoverSnapGeo, this._hoverSnapMat);
      diamond.position.set(sp.x, endPt.y + 0.68, sp.z);
      diamond.rotation.y = Math.PI / 4;
      diamond.renderOrder = 5;
      this.hoverGroup.add(diamond);
    }
  }

  showHoverPath(path, isSprint = false, options = {}) {
    const pts = this.buildWorldLineFromPath(path, options.startPoint || null, options.endPoint || null);
    this.showHoverWorldLinePath(pts, { ...options, isSprint });
  }

  showHoverArea(center, radius = 0, centerWorldPos = null) {
    this._clearGroup(this.hoverGroup);
    if (this.grid?.isNavWorld3D) {
      const wp = centerWorldPos || center?.worldPos || (typeof center?.z === 'number' ? center : this.grid.gridToWorld(center.x, center.y, 0));
      const rM = Math.max(1.2, (radius || 0) * 2.0 + 1.0);
      const geo = new THREE.RingGeometry(Math.max(0.25, rM - 0.16), rM, 32);
      geo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(geo, this._hoverRingMats?.sprint || this.mats.attackEdge);
      ring.position.set(wp.x, (wp.y ?? 0) + 0.12, wp.z);
      ring.renderOrder = 4;
      ring.userData.disposeGeo = true;
      this.hoverGroup.add(ring);
      return;
    }
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        const ax = center.x + dx;
        const ay = center.y + dy;
        if (this.grid.inBounds(ax, ay)) {
          this._addTileOverlay(this.hoverGroup, ax, ay, this.mats.hoverCursor, this.mats.attackEdge, 0.05);
        }
      }
    }
  }

  showHoverMoveAndTarget(path, targetCell, options = {}) {
    const pts = this.buildWorldLineFromPath(path, options.startPoint || null, options.endPoint || null);
    const targetWorld = targetCell
      ? (targetCell.worldPos
          ? new THREE.Vector3(targetCell.worldPos.x, (targetCell.worldPos.y ?? 0) + 0.09, targetCell.worldPos.z)
          : this.grid.gridToWorld(targetCell.x, targetCell.y, 0.09, targetCell.surfaceId || 'surface_0'))
      : null;
    this.showHoverWorldLinePath(pts, {
      ...options,
      targetRingPoint: options.targetRingPoint || targetWorld,
      targetRingVariant: options.targetMode === 'enemy' ? 'sprint' : undefined
    });
  }

  showGhostSightlines(fromCell, targets) {
    if (!targets || targets.length === 0) return;
    const origin = this.grid.gridToWorld(fromCell.x, fromCell.y, 1.05, fromCell.surfaceId || null);
    for (const item of targets) {
      const end = this.grid.gridToWorld(item.unit.gridPos.x, item.unit.gridPos.y, 1.05, item.unit.surfaceId || null);
      const geo = new THREE.BufferGeometry().setFromPoints([origin, end]);
      const color = item.flanked ? 0x38bdf8 : 0xf59e0b;
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.72 });
      const line = new THREE.Line(geo, mat);
      this.hoverGroup.add(line);
    }
  }

  showKnockbackPreview(landingCell, isWallSlam = false, dropTiers = 0) {
    if (!landingCell) return;
    if (this.grid?.isNavWorld3D) {
      const wp = landingCell.worldPos || (typeof landingCell.z === 'number' ? landingCell : this.grid.gridToWorld(landingCell.x, landingCell.y, 0));
      this._ensureHoverLineAssets();
      const mat = (isWallSlam || dropTiers >= 2) ? this._hoverRingMats.blocked : this._hoverRingMats.sprint;
      const ring = new THREE.Mesh(this._hoverRingGeo, mat);
      ring.position.set(wp.x, (wp.y ?? 0) + 0.14, wp.z);
      ring.renderOrder = 4;
      this.hoverGroup.add(ring);
      return;
    }
    if (!this.grid.inBounds(landingCell.x, landingCell.y)) return;
    const fillMat = isWallSlam || dropTiers >= 2 ? this.mats.attackTile : this.mats.sprintPathTile;
    const edgeMat = isWallSlam || dropTiers >= 2 ? this.mats.attackEdge : this.mats.sprintEdge;
    this._addTileOverlay(this.hoverGroup, landingCell.x, landingCell.y, fillMat, edgeMat, 0.065);
  }

  previewFaceDirection(unit, targetCell = null) {
    this._clearGroup(this.hoverGroup);
    if (!unit?.gridPos) return;
    let angleDeg = unit.facingAngleDeg ?? 0;
    if (targetCell && (targetCell.x !== unit.gridPos.x || targetCell.y !== unit.gridPos.y)) {
      angleDeg = ((Math.atan2(targetCell.y - unit.gridPos.y, targetCell.x - unit.gridPos.x) * 180) / Math.PI + 360) % 360;
    }
    const rad = (angleDeg * Math.PI) / 180;
    const surfId = unit.surfaceId || 'surface_0';
    const origin = this.grid.gridToWorld(unit.gridPos.x, unit.gridPos.y, 0.11, surfId);

    const sectorGeo = new THREE.RingGeometry(0.45, 2.35, 16, 1, -rad - Math.PI / 4, Math.PI / 2);
    sectorGeo.rotateX(-Math.PI / 2);
    const sectorMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const sector = new THREE.Mesh(sectorGeo, sectorMat);
    sector.position.copy(origin);
    this.hoverGroup.add(sector);

    const end = new THREE.Vector3(
      origin.x + Math.cos(rad) * 2.7,
      origin.y + 0.02,
      origin.z + Math.sin(rad) * 2.7
    );
    const lineGeo = new THREE.BufferGeometry().setFromPoints([origin, end]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.92 });
    this.hoverGroup.add(new THREE.Line(lineGeo, lineMat));

    if (targetCell && (targetCell.x !== unit.gridPos.x || targetCell.y !== unit.gridPos.y)) {
      this._addTileOverlay(
        this.hoverGroup,
        targetCell.x,
        targetCell.y,
        this.mats.moveTile,
        this.mats.moveEdge,
        0.05,
        targetCell.surfaceId || surfId
      );
    }
  }

  update(delta, elapsed) {
    if (this.pointerDirty && !this.raycastLocked) {
      this.pointerDirty = false;
      const hit = this.raycastWorldPoint();
      if (!hit && this.hoveredCell) {
        this.hoveredCell = null;
        this.hoveredWorldPoint = null;
        if (this.onTileHover) this.onTileHover(null, this.lastPointerClient, null);
      } else if (hit) {
        this.hoveredCell = hit.cell;
        this.hoveredWorldPoint = hit.point;
        if (this.onTileHover) this.onTileHover(hit.cell, this.lastPointerClient, hit.point);
      }
    }

    if (this.panKeysEnabled) {
      const panSpeed = 18 * delta;
      const right = new THREE.Vector3(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));
      const forward = new THREE.Vector3(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw));
      if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) this.desiredTarget.addScaledVector(forward, panSpeed);
      if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) this.desiredTarget.addScaledVector(forward, -panSpeed);
      if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) this.desiredTarget.addScaledVector(right, -panSpeed);
      if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) this.desiredTarget.addScaledVector(right, panSpeed);
    }

    if (this.grid?.isNavWorld3D) {
      const wb = this.grid.worldBounds || { minX: -120, maxX: 120, minZ: -120, maxZ: 120 };
      this.desiredTarget.x = THREE.MathUtils.clamp(this.desiredTarget.x, wb.minX, wb.maxX);
      this.desiredTarget.z = THREE.MathUtils.clamp(this.desiredTarget.z, wb.minZ, wb.maxZ);
    } else {
      const maxX = this.grid.width * this.grid.tileSize;
      const maxZ = this.grid.height * this.grid.tileSize;
      this.desiredTarget.x = THREE.MathUtils.clamp(this.desiredTarget.x, 0, maxX);
      this.desiredTarget.z = THREE.MathUtils.clamp(this.desiredTarget.z, 0, maxZ);
    }

    // Subtle pitch auto-lift when the focus target sits behind a tall y>=2 tower
    let pitchLift = 0;
    if (!this.grid?.isNavWorld3D && this.grid?.worldToGrid) {
      const tgtCell = this.grid.worldToGrid(this.desiredTarget);
      if (this.grid.inBounds(tgtCell.x, tgtCell.y)) {
        const tgtElev = this.grid.getElevation(tgtCell.x, tgtCell.y);
        const camStepX = Math.round(Math.sin(this.cameraYaw));
        const camStepZ = Math.round(Math.cos(this.cameraYaw));
        const frontX = tgtCell.x + camStepX;
        const frontY = tgtCell.y + camStepZ;
        if (this.grid.inBounds(frontX, frontY) && this.grid.getElevation(frontX, frontY) >= tgtElev + 2) {
          pitchLift = 0.22;
        }
      }
    }

    const smooth = Math.min(1, delta * 10);
    this.currentRadius = THREE.MathUtils.lerp(this.currentRadius, this.desiredRadius, smooth);
    this.cameraYaw = THREE.MathUtils.lerp(this.cameraYaw, this.desiredYaw, smooth);
    this.cameraPitch = THREE.MathUtils.lerp(this.cameraPitch, Math.min(1.18, this.desiredPitch + pitchLift), smooth);
    this.cameraTarget.lerp(this.desiredTarget, Math.min(1, delta * 8));

    if (this.dirLight) {
      this.dirLight.target.position.copy(this.cameraTarget);
      this.dirLight.position.set(this.cameraTarget.x + 26, this.cameraTarget.y + 58, this.cameraTarget.z + 18);
      this.dirLight.target.updateMatrixWorld();
    }
    if (this.cameraFillLight) {
      this.cameraFillLight.position.set(this.cameraTarget.x - 8, this.cameraTarget.y + 18, this.cameraTarget.z + 10);
    }

    if (this._shakeTime > 0) {
      this._shakeTime = Math.max(0, this._shakeTime - delta);
      const decay = this._shakeTime / this._shakeDuration;
      const amp = this._shakeIntensity * decay;
      this._shakeOffset.set((Math.random() - 0.5) * 2 * amp, (Math.random() - 0.5) * amp, (Math.random() - 0.5) * 2 * amp);
    } else {
      this._shakeOffset.set(0, 0, 0);
    }

    this._syncCameraTransform();
    this.grid.updateVfx(elapsed, delta, this.cameraTarget);
    this.grid?.updateAnimatedProps?.(elapsed);
    this.vfx.update(delta * TimeScale.speed);
    if (this.debugOverlay) this.debugOverlay.update(delta, elapsed);
    this.renderer.render(this.scene, this.camera);
  }

  snapCameraTarget(targetVec) {
    this.desiredTarget.copy(targetVec);
    this.cameraTarget.copy(targetVec);
    this._syncCameraTransform();
  }

  _syncCameraTransform() {
    const horiz = this.currentRadius * Math.cos(this.cameraPitch);
    const tx = this.cameraTarget.x + this._shakeOffset.x;
    const ty = this.cameraTarget.y + this._shakeOffset.y;
    const tz = this.cameraTarget.z + this._shakeOffset.z;
    this.camera.position.set(
      tx + horiz * Math.sin(this.cameraYaw),
      ty + this.currentRadius * Math.sin(this.cameraPitch),
      tz + horiz * Math.cos(this.cameraYaw)
    );
    this.camera.lookAt(tx, ty, tz);
    this.camera.updateMatrixWorld();
  }

  _addTileOverlay(group, x, y, fillMat, edgeMat = null, yOffset = 0.03, surfaceId = null) {
    const cell = this.grid.getCell(x, y, surfaceId);
    const tile = new THREE.Mesh(this.tilePlaneGeo, fillMat);
    tile.rotation.x = -Math.PI / 2;
    tile.position.copy(this.grid.gridToWorld(x, y, yOffset, surfaceId));

    if (cell?.isStair && cell.stairDir) {
      const slope = Math.atan2(ELEVATION_HEIGHT, this.grid.tileSize);
      tile.rotation.order = 'YXZ';
      tile.rotation.y = Math.atan2(cell.stairDir.x, cell.stairDir.y);
      tile.rotation.x = -Math.PI / 2 - slope;
      tile.position.y += 0.08;
    }
    group.add(tile);

    if (edgeMat) {
      const border = new THREE.LineSegments(this.tileEdgeGeo, edgeMat);
      border.rotation.copy(tile.rotation);
      border.position.copy(tile.position);
      border.position.y += 0.005;
      group.add(border);
    }
  }

  _addShieldSprite(group, x, y, coverType) {
    const mat = new THREE.SpriteMaterial({
      map: coverType === CoverType.FULL ? this.fullShieldTex : this.halfShieldTex,
      transparent: true,
      depthTest: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(0.62, 0.62, 1);
    sprite.position.copy(this.grid.gridToWorld(x, y, 0.55));
    group.add(sprite);
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child.userData?.disposeGeo && child.geometry) child.geometry.dispose();
    }
  }
}
