import * as THREE from 'three';

export class VfxManager {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.effects = [];
  }

  /**
   * Expanding 3D shockwave ring + floor pulse (used for Gale Surge, Bulwark, Rift).
   */
  spawnShockwave(worldPos, colorHex = 0x38bdf8, maxRadius = 3.2, duration = 0.52) {
    const ringGeo = new THREE.RingGeometry(0.4, 0.72, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(worldPos.x, 0.12, worldPos.z);
    this.group.add(ring);

    const discGeo = new THREE.CircleGeometry(1, 32);
    const discMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(worldPos.x, 0.08, worldPos.z);
    this.group.add(disc);

    this.effects.push({
      age: 0,
      duration,
      update: (t) => {
        const eased = 1 - Math.pow(1 - t, 3);
        const s = 0.5 + eased * maxRadius;
        ring.scale.setScalar(s);
        ringMat.opacity = 0.9 * (1 - t);
        disc.scale.setScalar(0.6 + eased * maxRadius * 0.85);
        discMat.opacity = 0.32 * (1 - t);
      },
      cleanup: () => {
        this.group.remove(ring);
        this.group.remove(disc);
        ringGeo.dispose();
        ringMat.dispose();
        discGeo.dispose();
        discMat.dispose();
      }
    });
  }

  /**
   * Dramatic 3x3 Rift Detonation: magenta shockwave, rising energy pillar, and burst shards.
   */
  spawnRiftDetonation(worldPos) {
    this.spawnShockwave(worldPos, 0xe879f9, 3.8, 0.65);

    const pillarGeo = new THREE.CylinderGeometry(0.35, 1.8, 5.5, 24, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xd946ef,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(worldPos.x, 2.75, worldPos.z);
    this.group.add(pillar);

    // Burst shards
    const shardGeo = new THREE.OctahedronGeometry(0.2, 0);
    const shardMat = new THREE.MeshBasicMaterial({
      color: 0xf5d0fe,
      transparent: true,
      opacity: 0.95
    });
    const shards = [];
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(shardGeo, shardMat);
      const angle = (i / 12) * Math.PI * 2;
      const speed = 2.4 + Math.random() * 2.2;
      m.position.set(worldPos.x, 0.4, worldPos.z);
      this.group.add(m);
      shards.push({
        mesh: m,
        vx: Math.cos(angle) * speed,
        vy: 3.5 + Math.random() * 3.0,
        vz: Math.sin(angle) * speed
      });
    }

    this.effects.push({
      age: 0,
      duration: 0.68,
      update: (t, dt) => {
        const s = 1 + t * 0.8;
        pillar.scale.set(s, 1 + t * 0.4, s);
        pillarMat.opacity = 0.65 * (1 - t);
        shardMat.opacity = 0.95 * (1 - t);
        for (const sh of shards) {
          sh.mesh.position.x += sh.vx * dt;
          sh.mesh.position.y += sh.vy * dt;
          sh.mesh.position.z += sh.vz * dt;
          sh.vy -= 9.5 * dt;
          sh.mesh.rotation.x += dt * 6;
          sh.mesh.rotation.y += dt * 5;
        }
      },
      cleanup: () => {
        this.group.remove(pillar);
        pillarGeo.dispose();
        pillarMat.dispose();
        for (const sh of shards) this.group.remove(sh.mesh);
        shardGeo.dispose();
        shardMat.dispose();
      }
    });
  }

  /**
   * Jagged lightning arc or crisp laser tracer between two world points.
   */
  spawnBolt(startPos, endPos, colorHex = 0x38bdf8, jagged = false, duration = 0.28) {
    const segments = jagged ? 8 : 2;
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = new THREE.Vector3().lerpVectors(startPos, endPos, t);
      if (jagged && i > 0 && i < segments) {
        p.x += (Math.random() - 0.5) * 0.7;
        p.y += (Math.random() - 0.5) * 0.5;
        p.z += (Math.random() - 0.5) * 0.7;
      }
      pts.push(p);
    }

    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95
    });
    const line = new THREE.Line(geo, mat);
    this.group.add(line);

    this.effects.push({
      age: 0,
      duration,
      update: (t) => {
        mat.opacity = 0.95 * (1 - t);
      },
      cleanup: () => {
        this.group.remove(line);
        geo.dispose();
        mat.dispose();
      }
    });
  }

  /**
   * Animated 3D energy projectile that travels from startPos to endPos and resolves on impact.
   */
  spawnProjectile(startPos, endPos, colorHex = 0x38bdf8, speed = 46) {
    const dist = startPos.distanceTo(endPos);
    const duration = Math.max(0.12, Math.min(0.45, dist / speed));

    const geo = new THREE.CylinderGeometry(0.07, 0.07, 0.85, 8);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const bolt = new THREE.Mesh(geo, mat);

    const haloGeo = new THREE.SphereGeometry(0.16, 8, 8);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    bolt.add(halo);

    bolt.position.copy(startPos);
    bolt.lookAt(endPos);
    this.group.add(bolt);

    return new Promise((resolve) => {
      this.effects.push({
        age: 0,
        duration,
        update: (t) => {
          bolt.position.lerpVectors(startPos, endPos, t);
        },
        cleanup: () => {
          this.group.remove(bolt);
          geo.dispose();
          mat.dispose();
          haloGeo.dispose();
          haloMat.dispose();
          this.spawnShockwave(new THREE.Vector3(endPos.x, 0, endPos.z), colorHex, 0.85, 0.24);
          resolve();
        }
      });
    });
  }

  update(delta) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += delta;
      const t = Math.min(1, fx.age / fx.duration);
      fx.update(t, delta);
      if (t >= 1) {
        fx.cleanup();
        this.effects.splice(i, 1);
      }
    }
  }
}
