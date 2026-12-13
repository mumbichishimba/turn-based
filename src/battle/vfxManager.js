import * as THREE from 'three';
import gsap from 'gsap';
import { gsapDuration } from '../utils/gsapAnimation.js';

const _vStart = new THREE.Vector3();
const _vEnd = new THREE.Vector3();

export class VfxManager {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    this._initPools();
    this.active = [];
    this._transientObjects = new Set();
    this._timelines = new Set();
    this._groundEffects = new Set();
  }

  _initPools() {
    // 1. Shockwave Ring Pool (8)
    const ringGeo = new THREE.RingGeometry(0.4, 0.72, 28);
    const discGeo = new THREE.CircleGeometry(1, 24);
    this.shockwavePool = Array.from({ length: 8 }, () => {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false
      });
      const discMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.x = -Math.PI / 2;
      const holder = new THREE.Group();
      holder.add(ring, disc);
      holder.visible = false;
      this.group.add(holder);
      return { inUse: false, holder, ring, disc, ringMat, discMat };
    });

    // 2. Projectile Tracer Pool (12)
    const boltGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.85, 8);
    boltGeo.rotateX(Math.PI / 2);
    const haloGeo = new THREE.SphereGeometry(0.16, 8, 8);
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    this.projectilePool = Array.from({ length: 12 }, () => {
      const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const mesh = new THREE.Mesh(boltGeo, mat);
      mesh.add(new THREE.Mesh(haloGeo, haloMat));
      mesh.visible = false;
      this.group.add(mesh);
      return { inUse: false, mesh, mat };
    });

    // 3. Rift Pillar Pool (4)
    const pillarGeo = new THREE.CylinderGeometry(0.35, 1.8, 5.5, 20, 1, true);
    this.pillarPool = Array.from({ length: 4 }, () => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd946ef, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false
      });
      const mesh = new THREE.Mesh(pillarGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      return { inUse: false, mesh, mat };
    });
  }

  reset() {
    for (const fx of this.active) fx.cleanup(true);
    this.active.length = 0;
    for (const effect of [...this._groundEffects]) effect.dispose();
    for (const timeline of this._timelines) timeline.kill();
    this._timelines.clear();
    for (const slot of [...this.shockwavePool, ...this.projectilePool, ...this.pillarPool]) {
      gsap.killTweensOf(slot.holder || slot.mesh);
      gsap.killTweensOf(slot.mesh?.position);
      gsap.killTweensOf(slot.ringMat || slot.mat);
      gsap.killTweensOf(slot.discMat || null);
      if (slot.holder) slot.holder.visible = false;
      if (slot.mesh) slot.mesh.visible = false;
      slot.inUse = false;
    }
    for (const obj of this._transientObjects) {
      gsap.killTweensOf(obj);
      if (obj.material) {
        gsap.killTweensOf(obj.material);
        obj.material.dispose();
      }
      obj.geometry?.dispose();
      this.group.remove(obj);
    }
    this._transientObjects.clear();
  }

  spawnShockwave(worldPos, colorHex = 0x38bdf8, maxRadius = 3.2, duration = 0.52) {
    const slot = this.shockwavePool.find((s) => !s.inUse);
    if (!slot) return;
    slot.inUse = true;
    slot.ringMat.color.setHex(colorHex);
    slot.discMat.color.setHex(colorHex);
    slot.holder.position.set(worldPos.x, 0.1, worldPos.z);
    slot.holder.visible = true;

    const state = { ringScale: 0.5, discScale: 0.6 };
    const timeline = gsap.timeline({
      onComplete: () => {
        slot.holder.visible = false;
        slot.inUse = false;
        this._timelines.delete(timeline);
      }
    });
    this._timelines.add(timeline);
    timeline.to(state, {
      ringScale: maxRadius,
      discScale: maxRadius * 0.85,
      duration: gsapDuration(duration * 1000),
      ease: 'power3.out',
      onUpdate: () => {
        slot.ring.scale.setScalar(state.ringScale);
        slot.disc.scale.setScalar(state.discScale);
      }
    }, 0).to([slot.ringMat, slot.discMat], {
      opacity: 0,
      duration: gsapDuration(duration * 1000),
      ease: 'power1.out'
    }, 0);
  }

  spawnRiftDetonation(worldPos) {
    this.spawnShockwave(worldPos, 0xe879f9, 3.8, 0.65);
    const slot = this.pillarPool.find((s) => !s.inUse);
    if (!slot) return;
    slot.inUse = true;
    slot.mesh.position.set(worldPos.x, 2.75, worldPos.z);
    slot.mesh.scale.set(1, 1, 1);
    slot.mesh.visible = true;

    const state = { scale: 1, height: 1, opacity: 0.65 };
    const timeline = gsap.timeline({
      onComplete: () => {
        slot.mesh.visible = false;
        slot.inUse = false;
        this._timelines.delete(timeline);
      }
    });
    this._timelines.add(timeline);
    timeline.to(state, {
      scale: 1.8,
      height: 1.4,
      duration: gsapDuration(650),
      ease: 'power3.out',
      onUpdate: () => {
        slot.mesh.scale.set(state.scale, state.height, state.scale);
        slot.mat.opacity = state.opacity;
      }
    }).to(state, {
      opacity: 0,
      duration: gsapDuration(650),
      ease: 'power1.out',
      onUpdate: () => {
        slot.mat.opacity = state.opacity;
      }
    }, 0);
  }

  spawnBolt(startPos, endPos, colorHex = 0x38bdf8, jagged = false, duration = 0.28) {
    // Use pooled projectile tracer for zero-allocation bolt display
    const pts = jagged ? 6 : 2;
    const lineGeo = new THREE.BufferGeometry().setFromPoints([startPos, endPos]);
    if (jagged) {
      const arr = [];
      for (let i = 0; i <= pts; i++) {
        const t = i / pts;
        const p = new THREE.Vector3().lerpVectors(startPos, endPos, t);
        if (i > 0 && i < pts) {
          p.x += (Math.random() - 0.5) * 0.65;
          p.y += (Math.random() - 0.5) * 0.45;
          p.z += (Math.random() - 0.5) * 0.65;
        }
        arr.push(p);
      }
      lineGeo.setFromPoints(arr);
    }
    const lineMat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
    const line = new THREE.Line(lineGeo, lineMat);
    this.group.add(line);
    this._transientObjects.add(line);
    gsap.to(lineMat, {
      opacity: 0,
      duration: gsapDuration(duration * 1000),
      ease: 'power1.out',
      onComplete: () => {
        this._transientObjects.delete(line);
        this.group.remove(line);
        lineGeo.dispose();
        lineMat.dispose();
      }
    });
  }

  spawnProjectile(startPos, endPos, colorHex = 0x38bdf8, speed = 46) {
    const slot = this.projectilePool.find((s) => !s.inUse);
    if (!slot) return Promise.resolve();

    const dist = startPos.distanceTo(endPos);
    const duration = Math.max(0.12, Math.min(0.45, dist / speed));

    slot.inUse = true;
    slot.mat.color.setHex(colorHex);
    slot.mesh.position.copy(startPos);
    slot.mesh.lookAt(endPos);
    slot.mesh.visible = true;

    const sx = startPos.x, sy = startPos.y, sz = startPos.z;
    const ex = endPos.x, ey = endPos.y, ez = endPos.z;

    return new Promise((resolve) => {
      gsap.to(slot.mesh.position, {
        x: ex,
        y: ey,
        z: ez,
        duration: gsapDuration(duration * 1000),
        ease: 'power1.in',
        onUpdate: () => slot.mesh.lookAt(ex, ey, ez),
        onComplete: () => {
          slot.mesh.visible = false;
          slot.inUse = false;
          _vEnd.set(ex, 0, ez);
          this.spawnShockwave(_vEnd, colorHex, 0.85, 0.24);
          resolve();
        },
        onInterrupt: () => {
          slot.mesh.visible = false;
          slot.inUse = false;
          resolve();
        }
      });
    });
  }

  createLingeringZoneVisual(kind, worldPositions, tileSize) {
    const colors = {
      RIFT: 0xe879f9,
      WARD: 0x22c55e,
      MOLTEN_SLAG: 0xf97316,
      TOXIC_MIRE: 0x22c55e,
      BLACK_ICE: 0x38bdf8,
      CONSECRATED: 0xfacc15,
      ELECTRIFIED: 0x06b6d4,
      WILDFIRE: 0xfb6a22,
      SCORCHED_EARTH: 0xf97316,
      OIL: 0x78552b,
      ACID: 0x84cc16,
      SMOKE_CLOUD: 0x94a3b8,
      HAZARD: 0x38bdf8
    };
    const color = colors[kind] ?? colors.HAZARD;
    const group = new THREE.Group();
    const tileGeometry = new THREE.PlaneGeometry(tileSize * 0.88, tileSize * 0.88);
    const tileMaterial = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: kind === 'OIL' ? 0.34 : 0.24, side: THREE.DoubleSide, depthWrite: false
    });
    const geometries = new Set([tileGeometry]);
    const materials = new Set([tileMaterial]);
    const particles = [];

    let particleGeometry;
    let particleMaterial;
    let particleType;
    if (kind === 'TOXIC_MIRE' || kind === 'ACID') {
      particleGeometry = new THREE.SphereGeometry(kind === 'ACID' ? 0.14 : 0.13, 8, 6);
      particleMaterial = new THREE.MeshBasicMaterial({
        color: kind === 'ACID' ? 0xa3e635 : 0x86efac,
        transparent: true,
        opacity: 0.8,
        depthWrite: false
      });
      particleType = 'bubble';
    } else if (kind === 'OIL') {
      particleGeometry = new THREE.CylinderGeometry(0.16, 0.2, 0.04, 10);
      particleMaterial = new THREE.MeshBasicMaterial({
        color: 0xb45309,
        transparent: true,
        opacity: 0.56,
        depthWrite: false
      });
      particleType = 'slick';
    } else if (kind === 'SMOKE_CLOUD') {
      particleGeometry = new THREE.DodecahedronGeometry(0.42, 1);
      particleMaterial = new THREE.MeshBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.46,
        depthWrite: false
      });
      particleType = 'smoke';
    } else if (['MOLTEN_SLAG', 'WILDFIRE', 'SCORCHED_EARTH'].includes(kind)) {
      particleGeometry = new THREE.IcosahedronGeometry(0.11, 0);
      particleMaterial = new THREE.MeshBasicMaterial({ color: 0xffb454, transparent: true, opacity: 0.9, depthWrite: false });
      particleType = 'ember';
    } else if (kind === 'ELECTRIFIED') {
      particleGeometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-0.3, 0, -0.22),
        new THREE.Vector3(-0.12, 0.12, -0.08),
        new THREE.Vector3(-0.2, 0.05, 0.03),
        new THREE.Vector3(0.08, 0.15, 0.12),
        new THREE.Vector3(0.3, 0.02, 0.24)
      ]);
      particleMaterial = new THREE.LineBasicMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.95 });
      particleType = 'spark';
    } else if (kind === 'BLACK_ICE') {
      particleGeometry = new THREE.OctahedronGeometry(0.19, 0);
      particleMaterial = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.8, depthWrite: false });
      particleType = 'crystal';
    } else if (kind === 'CONSECRATED' || kind === 'WARD') {
      particleGeometry = new THREE.RingGeometry(tileSize * 0.12, tileSize * 0.16, 20);
      particleMaterial = new THREE.MeshBasicMaterial({
        color: kind === 'WARD' ? 0x86efac : 0xfef08a,
        transparent: true,
        opacity: 0.76,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      particleType = 'ring';
    } else {
      particleGeometry = new THREE.SphereGeometry(0.1, 7, 5);
      particleMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78, depthWrite: false });
      particleType = 'mote';
    }
    geometries.add(particleGeometry);
    materials.add(particleMaterial);

    for (const [index, position] of worldPositions.entries()) {
      const tile = new THREE.Mesh(tileGeometry, tileMaterial);
      tile.rotation.x = -Math.PI / 2;
      tile.position.copy(position);
      tile.position.y += 0.05;
      group.add(tile);

      const count = particleType === 'spark' || particleType === 'ring' ? 1 : 2;
      for (let particleIndex = 0; particleIndex < count; particleIndex++) {
        const mesh = particleType === 'spark'
          ? new THREE.Line(particleGeometry, particleMaterial)
          : new THREE.Mesh(particleGeometry, particleMaterial);
        const phase = ((index * 0.618 + particleIndex * 0.47) % 1) * Math.PI * 2;
        mesh.position.copy(position);
        if (particleType === 'ring') {
          mesh.rotation.x = -Math.PI / 2;
          mesh.position.y += 0.09;
        } else if (particleType === 'smoke') {
          mesh.position.y += 0.36 + particleIndex * 0.44;
        } else if (particleType === 'slick') {
          mesh.position.y += 0.06;
        } else {
          mesh.position.y += 0.12 + particleIndex * 0.15;
        }
        if (particleType === 'spark') mesh.scale.setScalar(0.8 + (index % 3) * 0.15);
        group.add(mesh);
        particles.push({
          mesh,
          phase,
          baseX: position.x,
          baseY: position.y,
          baseZ: position.z,
          particleIndex
        });
      }
    }

    this.group.add(group);
    const effect = {
      group,
      age: 0,
      update: (delta) => {
        effect.age += delta;
        tileMaterial.opacity = (kind === 'OIL' ? 0.3 : 0.2) + (Math.sin(effect.age * 2.4) + 1) * 0.035;
        if (particleType === 'ring') {
          particleMaterial.opacity = 0.58 + (Math.sin(effect.age * 2.8) + 1) * 0.1;
        }
        for (const particle of particles) {
          const { mesh, phase, baseX, baseY, baseZ, particleIndex } = particle;
          const wave = Math.sin(effect.age * 2.8 + phase);
          if (particleType === 'bubble') {
            const rise = (effect.age * 0.34 + particleIndex * 0.5 + phase / (Math.PI * 2)) % 1;
            mesh.position.set(baseX + Math.sin(effect.age + phase) * 0.08, baseY + 0.1 + rise * 0.48, baseZ + Math.cos(effect.age * 0.8 + phase) * 0.08);
            mesh.scale.setScalar(0.65 + (wave + 1) * 0.2);
          } else if (particleType === 'slick') {
            mesh.position.y = baseY + 0.06;
            mesh.rotation.y = phase + effect.age * 0.25;
            mesh.scale.setScalar(0.85 + (wave + 1) * 0.14);
          } else if (particleType === 'smoke') {
            mesh.position.x = baseX + Math.sin(effect.age * 0.9 + phase) * 0.22;
            mesh.position.y = baseY + 0.38 + particleIndex * 0.42 + Math.sin(effect.age * 1.1 + phase) * 0.08;
            mesh.position.z = baseZ + Math.cos(effect.age * 0.85 + phase) * 0.22;
            mesh.rotation.y = effect.age * 0.4 + phase;
            mesh.scale.setScalar(0.85 + (wave + 1) * 0.18);
          } else if (particleType === 'ember') {
            const rise = (effect.age * 0.72 + particleIndex * 0.5 + phase / (Math.PI * 2)) % 1;
            mesh.position.set(baseX + Math.sin(effect.age * 1.8 + phase) * 0.14, baseY + 0.1 + rise * 0.7, baseZ + Math.cos(effect.age * 1.5 + phase) * 0.14);
            mesh.scale.setScalar(Math.max(0.15, 0.9 - rise) * (0.65 + Math.max(0, wave) * 0.55));
          } else if (particleType === 'spark') {
            mesh.visible = wave > -0.15;
            mesh.position.y = baseY + 0.16 + Math.max(0, wave) * 0.08;
            mesh.rotation.y = phase + effect.age * 0.3;
            mesh.scale.setScalar(0.72 + Math.max(0, wave) * 0.38);
          } else if (particleType === 'crystal') {
            mesh.position.y = baseY + 0.13 + Math.max(0, wave) * 0.14;
            mesh.rotation.y = effect.age * 0.8 + phase;
            mesh.rotation.z = Math.sin(effect.age + phase) * 0.22;
          } else if (particleType === 'ring') {
            mesh.rotation.y = effect.age * 0.38 + phase;
            mesh.scale.setScalar(0.82 + (wave + 1) * 0.13);
          } else {
            mesh.position.y = baseY + 0.12 + Math.max(0, wave) * 0.32;
            mesh.position.x = baseX + Math.sin(effect.age + phase) * 0.12;
            mesh.position.z = baseZ + Math.cos(effect.age + phase) * 0.12;
            mesh.scale.setScalar(0.55 + (wave + 1) * 0.22);
          }
        }
      },
      dispose: () => {
        if (!this._groundEffects.has(effect)) return;
        this._groundEffects.delete(effect);
        this.group.remove(group);
        for (const geometry of geometries) geometry.dispose();
        for (const material of materials) material.dispose();
      }
    };
    this._groundEffects.add(effect);
    return effect;
  }

  _pushTemporaryGroup(durationSec, setupFn) {
    if (!this.group) return;
    const holder = new THREE.Group();
    const geos = [];
    const mats = [];
    const trackGeo = (g) => { geos.push(g); return g; };
    const trackMat = (m) => { mats.push(m); return m; };
    const onUpdate = setupFn(holder, trackGeo, trackMat) || (() => {});
    this.group.add(holder);
    this.active.push({
      age: 0,
      duration: Math.max(0.12, durationSec),
      update: (t, dt) => onUpdate(t, dt, holder),
      cleanup: () => {
        this.group.remove(holder);
        geos.forEach((g) => g.dispose?.());
        mats.forEach((m) => m.dispose?.());
      }
    });
  }

  spawnAstralSwordSwing(origin, aimAngleDeg = 0, mode = 'HORIZONTAL') {
    if (!origin) return;
    const rad = (aimAngleDeg * Math.PI) / 180;
    this._pushTemporaryGroup(0.65, (holder, g, m) => {
      holder.position.set(origin.x, origin.y ?? 1.0, origin.z);
      holder.rotation.y = -rad;
      const mat = m(new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide
      }));
      const blade = new THREE.Mesh(
        g(new THREE.BoxGeometry(mode === 'VERTICAL' ? 10.0 : 8.0, 0.28, mode === 'VERTICAL' ? 1.2 : 0.7)),
        mat
      );
      blade.position.set(mode === 'VERTICAL' ? 5.0 : 4.2, 2.2, 0);
      holder.add(blade);
      return (t) => {
        if (mode === 'VERTICAL') {
          blade.position.y = Math.max(0.3, 4.5 * (1 - t * 1.4));
        } else {
          holder.rotation.y = -rad + (t - 0.5) * 2.1;
          blade.position.y = 1.0;
        }
        mat.opacity = Math.max(0, 1 - t);
      };
    });
  }

  spawnBijuuDama(origin, targetPos, blastRadius = 4.0) {
    if (!origin || !targetPos) return;
    this._pushTemporaryGroup(0.75, (holder, g, m) => {
      const orbMat = m(new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.95 }));
      const coreMat = m(new THREE.MeshBasicMaterial({ color: 0x3b0764 }));
      const orb = new THREE.Mesh(g(new THREE.SphereGeometry(0.65, 14, 12)), coreMat);
      const aura = new THREE.Mesh(g(new THREE.SphereGeometry(0.95, 14, 12)), orbMat);
      orb.add(aura);
      holder.add(orb);

      const ringMat = m(new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0, side: THREE.DoubleSide }));
      const blastRing = new THREE.Mesh(g(new THREE.RingGeometry(0.5, blastRadius, 28)), ringMat);
      blastRing.rotation.x = -Math.PI / 2;
      blastRing.position.set(targetPos.x, (targetPos.y ?? 0.2) + 0.12, targetPos.z);
      holder.add(blastRing);

      return (t) => {
        if (t < 0.55) {
          const p = t / 0.55;
          orb.position.set(
            origin.x + (targetPos.x - origin.x) * p,
            (origin.y ?? 1.2) + ((targetPos.y ?? 1.2) - (origin.y ?? 1.2)) * p + Math.sin(p * Math.PI) * 1.4,
            origin.z + (targetPos.z - origin.z) * p
          );
          orb.scale.setScalar(1 + p * 0.5);
        } else {
          const b = (t - 0.55) / 0.45;
          orb.visible = false;
          blastRing.scale.setScalar(0.35 + b * 0.85);
          ringMat.opacity = Math.max(0, (1 - b) * 0.85);
        }
      };
    });
  }

  spawnStormBeam(origin, endPoint, width = 2.0) {
    if (!origin || !endPoint) return;
    const dx = endPoint.x - origin.x;
    const dz = endPoint.z - origin.z;
    const len = Math.max(0.5, Math.hypot(dx, dz));
    this._pushTemporaryGroup(0.6, (holder, g, m) => {
      const mat = m(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 }));
      const coreMat = m(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
      const outer = new THREE.Mesh(g(new THREE.CylinderGeometry(width * 0.42, width * 0.42, len, 12, 1, true)), mat);
      outer.rotation.z = Math.PI / 2;
      const inner = new THREE.Mesh(g(new THREE.CylinderGeometry(width * 0.18, width * 0.18, len, 10)), coreMat);
      inner.rotation.z = Math.PI / 2;
      holder.add(outer, inner);
      holder.position.set((origin.x + endPoint.x) * 0.5, (origin.y ?? 1.0) + 0.25, (origin.z + endPoint.z) * 0.5);
      holder.rotation.y = -Math.atan2(dz, dx);
      return (t) => {
        const pulse = 1 + Math.sin(t * 28) * 0.14;
        outer.scale.set(pulse, 1, pulse);
        mat.opacity = Math.max(0, (1 - t) * 0.9);
        coreMat.opacity = Math.max(0, 1 - t);
      };
    });
  }

  spawnSeismicSunder(origin, aimAngleDeg = 0, radius = 7.0, fissureLen = 10.0) {
    if (!origin) return;
    const rad = (aimAngleDeg * Math.PI) / 180;
    this._pushTemporaryGroup(0.7, (holder, g, m) => {
      holder.position.set(origin.x, Math.max(0.08, (origin.y ?? 0.9) - 0.78), origin.z);
      const ringMat = m(new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      const ring = new THREE.Mesh(g(new THREE.RingGeometry(0.6, 1.35, 32)), ringMat);
      ring.rotation.x = -Math.PI / 2;
      const crackMat = m(new THREE.MeshBasicMaterial({ color: 0xea580c, transparent: true, opacity: 0.9 }));
      const fissure = new THREE.Mesh(g(new THREE.BoxGeometry(fissureLen, 0.12, 1.4)), crackMat);
      fissure.rotation.y = -rad;
      fissure.position.set(Math.cos(rad) * fissureLen * 0.5, 0.04, Math.sin(rad) * fissureLen * 0.5);
      holder.add(ring, fissure);
      return (t) => {
        ring.scale.setScalar(0.5 + t * (radius / 1.35));
        ringMat.opacity = Math.max(0, 0.9 * (1 - t));
        crackMat.opacity = Math.max(0, 0.9 * (1 - t * 0.85));
      };
    });
  }

  spawnSingularityPull(centerPos, radius = 5.0) {
    if (!centerPos) return;
    this._pushTemporaryGroup(0.7, (holder, g, m) => {
      holder.position.set(centerPos.x, centerPos.y ?? 1.1, centerPos.z);
      const orbMat = m(new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.9 }));
      const ringMat = m(new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
      const orb = new THREE.Mesh(g(new THREE.SphereGeometry(0.8, 16, 14)), orbMat);
      const pullRing = new THREE.Mesh(g(new THREE.RingGeometry(radius * 0.82, radius, 32)), ringMat);
      pullRing.rotation.x = -Math.PI / 2;
      pullRing.position.y = -0.8;
      holder.add(orb, pullRing);
      return (t) => {
        if (t < 0.6) {
          const p = t / 0.6;
          pullRing.scale.setScalar(1 - p * 0.78);
          orb.scale.setScalar(0.6 + p * 0.8);
        } else {
          const b = (t - 0.6) / 0.4;
          pullRing.scale.setScalar(0.3 + b * 1.15);
          ringMat.opacity = Math.max(0, 1 - b);
          orbMat.opacity = Math.max(0, 1 - b);
        }
      };
    });
  }

  spawnShieldHexFlash(targetPos) {
    if (!targetPos) return;
    this._pushTemporaryGroup(0.45, (holder, g, m) => {
      holder.position.set(targetPos.x, targetPos.y ?? 1.0, targetPos.z);
      const mat = m(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8, wireframe: true }));
      const hex = new THREE.Mesh(g(new THREE.CylinderGeometry(0.85, 0.85, 1.8, 6)), mat);
      holder.add(hex);
      return (t) => {
        hex.rotation.y = t * 2.4;
        hex.scale.setScalar(1 + t * 0.35);
        mat.opacity = Math.max(0, (1 - t) * 0.85);
      };
    });
  }

  spawnSlashArc(origin, aimAngleDeg = 0, radius = 3.0, colorHex = 0x38bdf8) {
    if (!origin) return;
    const rad = (aimAngleDeg * Math.PI) / 180;
    this._pushTemporaryGroup(0.35, (holder, g, m) => {
      holder.position.set(origin.x, origin.y ?? 1.0, origin.z);
      const mat = m(new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
      const arc = new THREE.Mesh(g(new THREE.RingGeometry(radius * 0.55, radius, 20, 1, -rad - 0.95, 1.9)), mat);
      arc.rotation.x = -Math.PI / 2;
      holder.add(arc);
      return (t) => {
        arc.scale.setScalar(0.8 + t * 0.35);
        mat.opacity = Math.max(0, (1 - t) * 0.9);
      };
    });
  }

  spawnLobbedArc(startPos, endPos, colorHex = 0xf59e0b) {
    if (!startPos || !endPos) return;
    this._pushTemporaryGroup(0.45, (holder, g, m) => {
      const mat = m(new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 }));
      const proj = new THREE.Mesh(g(new THREE.SphereGeometry(0.24, 10, 10)), mat);
      holder.add(proj);
      return (t) => {
        proj.position.set(
          startPos.x + (endPos.x - startPos.x) * t,
          (startPos.y ?? 1.1) + ((endPos.y ?? 0.5) - (startPos.y ?? 1.1)) * t + Math.sin(t * Math.PI) * 2.2,
          startPos.z + (endPos.z - startPos.z) * t
        );
      };
    });
  }

  spawnVolatilityRupture(centerPos, radius = 5.5) {
    if (!centerPos) return;
    this._pushTemporaryGroup(0.8, (holder, g, m) => {
      holder.position.set(centerPos.x, Math.max(0.12, centerPos.y ?? 0.2), centerPos.z);
      const mat = m(new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
      const shock = new THREE.Mesh(g(new THREE.RingGeometry(0.4, 1.2, 32)), mat);
      shock.rotation.x = -Math.PI / 2;
      const domeMat = m(new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.55, wireframe: true }));
      const dome = new THREE.Mesh(g(new THREE.SphereGeometry(1.0, 14, 10)), domeMat);
      holder.add(shock, dome);
      return (t) => {
        shock.scale.setScalar(0.6 + t * (radius / 1.1));
        dome.scale.setScalar(0.5 + t * radius);
        mat.opacity = Math.max(0, (1 - t) * 0.95);
        domeMat.opacity = Math.max(0, (1 - t) * 0.65);
      };
    });
  }

  update(delta) {
    for (const effect of this._groundEffects) effect.update(delta);
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i];
      fx.age += delta;
      const t = Math.min(1, fx.age / fx.duration);
      fx.update(t, delta);
      if (t >= 1) {
        fx.cleanup(false);
        this.active.splice(i, 1);
      }
    }
  }
}
