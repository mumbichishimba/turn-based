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

  update(delta) {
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
