import * as THREE from 'three';

const _vStart = new THREE.Vector3();
const _vEnd = new THREE.Vector3();

export class VfxManager {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    this._initPools();
    this.active = [];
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
  }

  spawnShockwave(worldPos, colorHex = 0x38bdf8, maxRadius = 3.2, duration = 0.52) {
    const slot = this.shockwavePool.find((s) => !s.inUse);
    if (!slot) return;
    slot.inUse = true;
    slot.ringMat.color.setHex(colorHex);
    slot.discMat.color.setHex(colorHex);
    slot.holder.position.set(worldPos.x, 0.1, worldPos.z);
    slot.holder.visible = true;

    this.active.push({
      age: 0,
      duration,
      update: (t) => {
        const eased = 1 - Math.pow(1 - t, 3);
        slot.ring.scale.setScalar(0.5 + eased * maxRadius);
        slot.ringMat.opacity = 0.9 * (1 - t);
        slot.disc.scale.setScalar(0.6 + eased * maxRadius * 0.85);
        slot.discMat.opacity = 0.32 * (1 - t);
      },
      cleanup: () => {
        slot.holder.visible = false;
        slot.inUse = false;
      }
    });
  }

  spawnRiftDetonation(worldPos) {
    this.spawnShockwave(worldPos, 0xe879f9, 3.8, 0.65);
    const slot = this.pillarPool.find((s) => !s.inUse);
    if (!slot) return;
    slot.inUse = true;
    slot.mesh.position.set(worldPos.x, 2.75, worldPos.z);
    slot.mesh.scale.set(1, 1, 1);
    slot.mesh.visible = true;

    this.active.push({
      age: 0,
      duration: 0.65,
      update: (t) => {
        const s = 1 + t * 0.8;
        slot.mesh.scale.set(s, 1 + t * 0.4, s);
        slot.mat.opacity = 0.65 * (1 - t);
      },
      cleanup: () => {
        slot.mesh.visible = false;
        slot.inUse = false;
      }
    });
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

    this.active.push({
      age: 0,
      duration,
      update: (t) => {
        lineMat.opacity = 0.95 * (1 - t);
      },
      cleanup: () => {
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
      this.active.push({
        age: 0,
        duration,
        update: (t) => {
          _vStart.set(sx, sy, sz);
          _vEnd.set(ex, ey, ez);
          slot.mesh.position.lerpVectors(_vStart, _vEnd, t);
        },
        cleanup: (aborted = false) => {
          slot.mesh.visible = false;
          slot.inUse = false;
          if (!aborted) {
            _vEnd.set(ex, 0, ez);
            this.spawnShockwave(_vEnd, colorHex, 0.85, 0.24);
          }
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
