// Auto-extracted & modularized from snap_dungeon_v2.html (3D Prop & Set-Piece Meshes)
import * as THREE from 'three';
import { FACTIONS, isWaterText } from './roomCatalog.js';

const PROP_MATS = {
  stoneDark: new THREE.MeshLambertMaterial({ color: 0x334155 }),
  wallTrim:  new THREE.MeshLambertMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 }),
  barrelMat: new THREE.MeshLambertMaterial({ color: 0x7c2d12 }),
  sandbag:   new THREE.MeshLambertMaterial({ color: 0xc2b280 }),
  iron:      new THREE.MeshLambertMaterial({ color: 0x94a3b8 }),
  lootDark:  new THREE.MeshLambertMaterial({ color: 0x78350f }),
  lootGold:  new THREE.MeshLambertMaterial({ color: 0xfbbf24, emissive: 0x7a5200, emissiveIntensity: 0.4 }),
  boulder:   new THREE.MeshLambertMaterial({ color: 0x64748b }),
  crystal:   new THREE.MeshLambertMaterial({ color: 0xc084fc, emissive: 0x7e22ce, emissiveIntensity: 0.85 }),
  foliage:   new THREE.MeshLambertMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.25 }),
  trunk:     new THREE.MeshLambertMaterial({ color: 0x92400e }),
  hullMetal: new THREE.MeshLambertMaterial({ color: 0x64748b }),
  hullGlow:  new THREE.MeshLambertMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 }),
  magma:     new THREE.MeshLambertMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.95 })
};

function buildDetailedCoverMesh(shape, wx, topY, wz, rotY, hashVal, faction) {
  const g = new THREE.Group();
  g.position.set(wx, topY, wz);
  g.rotation.y = rotY;
  const fullMat = new THREE.MeshLambertMaterial({ color: faction.highCover });
  const halfMat = new THREE.MeshLambertMaterial({ color: faction.lowCover });
  const S = 1.65;
  const B = (w, h, d) => new THREE.BoxGeometry(w * S, h * S, d * S);
  const C = (rt, rb, h, sg = 10) => new THREE.CylinderGeometry(rt * S, rb * S, h * S, sg);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x * S, y * S, z * S);
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };

  switch (shape) {
    case "obelisk":
      add(B(0.62, 0.16, 0.62), PROP_MATS.stoneDark, 0, 0.08, 0);
      add(C(0.13, 0.36, 1.55, 4), fullMat, 0, 0.92, 0, 0, Math.PI * 0.25, 0);
      add(new THREE.ConeGeometry(0.13 * S, 0.32 * S, 4), PROP_MATS.wallTrim, 0, 1.85, 0, 0, Math.PI * 0.25, 0);
      break;
    case "broken_column":
      add(B(0.62, 0.16, 0.62), PROP_MATS.stoneDark, 0, 0.08, 0);
      add(C(0.3, 0.32, 1.2), fullMat, 0, 0.75, 0);
      add(B(0.48, 0.2, 0.44), fullMat, 0, 1.4, 0, 0, 0, 0.42);
      add(C(0.18, 0.18, 0.45), fullMat, 0.2, 0.18, 0.28, 0, 0, Math.PI * 0.5);
      break;
    case "statue":
      add(B(0.6, 0.42, 0.6), PROP_MATS.stoneDark, 0, 0.21, 0);
      add(C(0.16, 0.24, 0.9, 10), fullMat, 0, 0.88, 0);
      add(B(0.58, 0.12, 0.14), fullMat, 0, 1.15, 0);
      add(new THREE.SphereGeometry(0.16 * S, 10, 8), fullMat, 0, 1.48, 0);
      break;
    case "stalagmite":
      add(new THREE.ConeGeometry(0.36 * S, 1.65 * S, 7), PROP_MATS.boulder, 0, 0.82, 0);
      add(new THREE.ConeGeometry(0.2 * S, 0.95 * S, 6), PROP_MATS.boulder, 0.24, 0.47, 0.12);
      add(new THREE.ConeGeometry(0.16 * S, 0.68 * S, 6), PROP_MATS.boulder, -0.22, 0.34, -0.16);
      break;
    case "crystal": {
      const spike = (x, y, z, sx, sy) => {
        const m = add(new THREE.OctahedronGeometry(0.28 * S, 0), PROP_MATS.crystal, x, y, z);
        m.scale.set(sx, sy, sx);
      };
      spike(0, 0.78, 0, 1.0, 2.5);
      spike(0.24, 0.48, 0.12, 0.6, 1.6);
      spike(-0.22, 0.38, -0.18, 0.5, 1.3);
      break;
    }
    case "machine":
      add(B(0.78, 0.85, 0.68), fullMat, 0, 0.42, 0);
      add(B(0.82, 0.1, 0.72), PROP_MATS.wallTrim, 0, 0.9, 0);
      add(C(0.16, 0.18, 0.65, 10), PROP_MATS.iron, 0.16, 1.22, 0);
      add(B(0.48, 0.12, 0.04), PROP_MATS.hullGlow, 0, 0.56, 0.35);
      break;
    case "tree":
      add(C(0.14, 0.2, 0.82, 8), PROP_MATS.trunk, 0, 0.41, 0);
      add(new THREE.ConeGeometry(0.54 * S, 1.08 * S, 7), PROP_MATS.foliage, 0, 1.2, 0);
      break;
    case "crate":
      add(B(0.62, 0.56, 0.62), halfMat, 0, 0.28, 0);
      add(B(0.66, 0.08, 0.66), PROP_MATS.lootDark, 0, 0.56, 0);
      break;
    case "low_wall":
      add(B(0.86, 0.58, 0.36), halfMat, 0, 0.29, 0);
      add(B(0.92, 0.08, 0.42), PROP_MATS.wallTrim, 0, 0.6, 0);
      break;
    case "barrel":
      [[-0.18, -0.1], [0.2, 0.12]].forEach(([x, z], idx) => {
        add(C(0.23, 0.23, 0.56), PROP_MATS.barrelMat, x, 0.28, z);
        if (idx === 0) {
          add(C(0.25, 0.25, 0.06), PROP_MATS.iron, x, 0.18, z);
          add(C(0.25, 0.25, 0.06), PROP_MATS.iron, x, 0.38, z);
        }
      });
      break;
    case "sandbags":
      [-0.16, 0.16].forEach((z, idx) => {
        add(B(0.46, 0.18, 0.28), PROP_MATS.sandbag, -0.22, 0.09, z, 0, 0.05 * (idx ? 1 : -1), 0);
        add(B(0.46, 0.18, 0.28), PROP_MATS.sandbag, 0.22, 0.09, z, 0, -0.05 * (idx ? 1 : -1), 0);
      });
      add(B(0.66, 0.18, 0.32), PROP_MATS.sandbag, 0, 0.27, 0, 0, 0.04, 0);
      break;
    case "rubble":
      for (let i = 0; i < 4; i++) {
        const sz = 0.16 + (((hashVal >>> (i * 3)) & 7) / 7) * 0.12;
        const px = ((((hashVal >>> (i * 4)) & 15) / 15) - 0.5) * 0.65;
        const pz = ((((hashVal >>> (i * 4 + 2)) & 15) / 15) - 0.5) * 0.65;
        add(new THREE.DodecahedronGeometry(sz * S, 0), PROP_MATS.boulder, px, sz * 0.75, pz, i, i * 2, 0);
      }
      break;
    case "table":
      add(B(0.86, 0.07, 0.52), PROP_MATS.lootDark, 0, 0.34, 0, 0, 0, 0.18);
      add(B(0.06, 0.42, 0.06), PROP_MATS.lootDark, -0.35, 0.5, 0.14, 0, 0, 0.28);
      add(B(0.06, 0.42, 0.06), PROP_MATS.lootDark, -0.35, 0.5, -0.14, 0, 0, 0.28);
      break;
    case "sarcophagus":
      add(B(0.48, 0.32, 0.9), PROP_MATS.stoneDark, 0, 0.16, 0);
      add(B(0.54, 0.13, 0.96), halfMat, 0, 0.38, 0);
      break;
    case "boulder":
      add(new THREE.DodecahedronGeometry(0.4 * S, 0), PROP_MATS.boulder, 0, 0.26, 0);
      break;
    case "bunk":
      add(B(0.86, 0.1, 0.48), PROP_MATS.lootDark, 0, 0.22, 0);
      add(B(0.8, 0.09, 0.42), PROP_MATS.sandbag, 0, 0.31, 0);
      [[-0.36, -0.18], [0.36, -0.18], [-0.36, 0.18], [0.36, 0.18]].forEach(([x, z]) => {
        add(B(0.06, 0.22, 0.06), PROP_MATS.lootDark, x, 0.11, z);
      });
      add(B(0.18, 0.08, 0.28), halfMat, -0.25, 0.39, 0);
      break;
    default:
      add(B(0.68, 1.55, 0.68), fullMat, 0, 0.78, 0);
      add(B(0.78, 0.13, 0.78), PROP_MATS.wallTrim, 0, 1.55, 0);
  }
  return g;
}

let sceneAnimRefs = {
  spinRings: [],
  bobMeshes: [],
  flames: [],
  bubbles: [],
  steam: [],
  waterfalls: [],
  pendulums: [],
  cageCars: [],
  bridges: [],
  projectiles: [],
  bursts: []
};

function resetSceneAnimRefs() {
  sceneAnimRefs.spinRings.length = 0;
  sceneAnimRefs.bobMeshes.length = 0;
  sceneAnimRefs.flames.length = 0;
  sceneAnimRefs.bubbles.length = 0;
  sceneAnimRefs.steam.length = 0;
  sceneAnimRefs.waterfalls.length = 0;
  sceneAnimRefs.pendulums.length = 0;
  sceneAnimRefs.cageCars.length = 0;
  sceneAnimRefs.bridges.length = 0;
  sceneAnimRefs.projectiles.length = 0;
  sceneAnimRefs.bursts.length = 0;
}

function addAnimatedFlame(parent, lx, ly, lz, scaleM = 1.0, col = 0xff8a1f) {
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22 * scaleM, 0.58 * scaleM, 7),
    new THREE.MeshBasicMaterial({ color: col })
  );
  flame.position.set(lx, ly + 0.24 * scaleM, lz);
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.36 * scaleM, 8, 6),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.24, depthWrite: false })
  );
  halo.position.set(lx, ly + 0.22 * scaleM, lz);
  parent.add(flame, halo);
  sceneAnimRefs.flames.push({ flame, halo, phase: Math.abs(lx * 3.1 + lz * 5.7) });
}

function addRisingBubbles(parent, lx, ly, lz, colorHex, count = 3, riseH = 1.1) {
  const bMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.78 });
  for (let i = 0; i < count; i++) {
    const rad = 0.09 + (i % 3) * 0.04;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(rad, 7, 6), bMat);
    const ox = ((i * 37) % 10 - 5) * 0.11;
    const oz = ((i * 53) % 10 - 5) * 0.11;
    mesh.position.set(lx + ox, ly, lz + oz);
    parent.add(mesh);
    sceneAnimRefs.bubbles.push({
      mesh,
      baseY: ly,
      riseH,
      speed: 0.45 + (i % 3) * 0.18,
      phase: (i * 0.37 + Math.abs(lx + lz) * 0.23) % 1.0
    });
  }
}

function buildDetailedSetPieceMesh(kind, wx, topY, wz, levelH, spMeta = null) {
  const g = new THREE.Group();
  g.position.set(wx, topY, wz);
  if (spMeta && spMeta.yaw) g.rotation.y = spMeta.yaw;

  if (kind === "dreadnought_hull") {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.0, 12.6), PROP_MATS.hullMetal);
    hull.position.y = 3.0;
    const prow = new THREE.Mesh(new THREE.ConeGeometry(3.2, 4.2, 4), PROP_MATS.hullMetal);
    prow.rotation.x = -Math.PI * 0.5;
    prow.rotation.y = Math.PI * 0.25;
    prow.position.set(0, 3.0, -8.4);
    const thruster = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 0.45), PROP_MATS.hullGlow);
    thruster.position.set(0, 3.0, 6.4);
    g.add(hull, prow, thruster);
    [[-2.4, -4.2], [2.4, -4.2], [-2.4, 4.2], [2.4, 4.2]].forEach(([sx, sz]) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 3.2, 8), PROP_MATS.iron);
      strut.position.set(sx, 1.5, sz);
      g.add(strut);
    });
  } else if (kind === "smelting_vat") {
    const vat = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 1.8, 20), PROP_MATS.stoneDark);
    vat.position.y = 0.9;
    const moltenTop = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.95, 0.14, 20), PROP_MATS.magma);
    moltenTop.position.y = 1.82;
    g.add(vat, moltenTop);
  } else if (kind === "watchtower") {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, levelH * 1.35, 8), PROP_MATS.stoneDark);
    tower.position.y = levelH * 0.67;
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.22, 8), PROP_MATS.wallTrim);
    trim.position.y = levelH * 1.35;
    g.add(tower, trim);
  } else if (kind === "sanctuary_ring") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.12, 10, 32), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 0.15;
    g.add(ring);
    [[-3.8, -3.8], [3.8, -3.8], [-3.8, 3.8], [3.8, 3.8]].forEach(([cx, cz]) => {
      const chest = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.75, 0.8), PROP_MATS.lootGold);
      chest.position.set(cx, 0.38, cz);
      g.add(chest);
    });
  } else if (kind === "warding_crystal") {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 1.1), PROP_MATS.stoneDark);
    ped.position.y = 0.3;
    const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), PROP_MATS.hullGlow);
    crys.position.y = 1.35;
    g.add(ped, crys);
    sceneAnimRefs.bobMeshes.push({ mesh: crys, baseY: 1.35, amp: 0.18, speed: 2.2, phase: wx * 0.4 + wz * 0.3 });
    sceneAnimRefs.spinRings.push({ mesh: crys, axis: "y", speed: 1.1 });
  } else if (kind === "portal_cyan" || kind === "portal_magenta") {
    const col = kind === "portal_cyan" ? 0x22d3ee : 0xf472b6;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.4, 0.22, 20), new THREE.MeshBasicMaterial({ color: col }));
    pad.position.y = 0.11;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 8, 24), new THREE.MeshBasicMaterial({ color: col }));
    halo.rotation.x = Math.PI * 0.5;
    halo.position.y = 1.1;
    g.add(pad, halo);
    sceneAnimRefs.bobMeshes.push({ mesh: halo, baseY: 1.1, amp: 0.16, speed: 2.4, phase: wx * 0.5 });
  } else if (kind === "forge_anvil") {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 0.9), PROP_MATS.lootDark);
    base.position.y = 0.28;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.68), PROP_MATS.iron);
    body.position.y = 0.76;
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.75, 6), PROP_MATS.iron);
    horn.rotation.z = -Math.PI * 0.5;
    horn.position.set(0.95, 0.82, 0);
    g.add(base, body, horn);
  } else if (kind === "bellows_furnace") {
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 1.4), PROP_MATS.stoneDark);
    hearth.position.y = 0.8;
    const fire = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 0.25), PROP_MATS.magma);
    fire.position.set(0, 0.55, 0.65);
    g.add(hearth, fire);
    addAnimatedFlame(g, 0, 0.65, 0.7, 1.15, 0xff6b2b);
  } else if (kind === "mechanical_winch") {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 12), PROP_MATS.iron);
    drum.rotation.z = Math.PI * 0.5;
    drum.position.y = 0.65;
    g.add(drum);
  } else if (kind === "lava_waterfall") {
    const stream = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, levelH * 1.15, 0.3),
      new THREE.MeshBasicMaterial({ color: 0xff6b2b, transparent: true, opacity: 0.85 })
    );
    stream.position.y = levelH * 0.55;
    const splash = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.95, 0.16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.75 })
    );
    splash.position.y = 0.08;
    g.add(stream, splash);
    sceneAnimRefs.waterfalls.push({ sheet: stream, splash, phase: wx * 0.4 + wz * 0.3 });
    addRisingBubbles(g, 0, 0.15, 0, 0xfb923c, 3, 1.2);
  } else if (kind === "astrolabe") {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.8, 12), PROP_MATS.lootGold);
    ped.position.y = 0.4;
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 24), PROP_MATS.lootGold);
    ring1.position.y = 1.4;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 8, 20), PROP_MATS.wallTrim);
    ring2.rotation.y = Math.PI * 0.4;
    ring2.position.y = 1.4;
    g.add(ped, ring1, ring2);
    sceneAnimRefs.spinRings.push({ mesh: ring1, axis: "y", speed: 0.85 }, { mesh: ring2, axis: "x", speed: -1.1 });
  } else if (kind === "astral_rift") {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.88 }));
    core.position.y = 1.3;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.07, 8, 28), new THREE.MeshBasicMaterial({ color: 0xe879f9 }));
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 0.25;
    g.add(core, ring);
    sceneAnimRefs.spinRings.push({ mesh: core, axis: "y", speed: 1.4 }, { mesh: ring, axis: "z", speed: 0.9 });
    sceneAnimRefs.bobMeshes.push({ mesh: core, baseY: 1.3, amp: 0.2, speed: 2.6, phase: 0.4 });
  } else if (kind === "scaffolding_tall") {
    const h = levelH * 2.0;
    [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].forEach(([sx, sz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.14), PROP_MATS.lootDark);
      post.position.set(sx, h * 0.5, sz);
      g.add(post);
    });
  } else if (kind === "cage_lift_tower") {
    const botOff = -2 * levelH;
    const topOff = 2 * levelH;
    const totalH = topOff - botOff;
    for (const sx of [-1.4, 1.4]) {
      for (const sz of [-1.4, 1.4]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.36, totalH + 0.6, 0.36), PROP_MATS.stoneDark);
        pier.position.set(sx, 0, sz);
        g.add(pier);
      }
    }
    for (let p = -2; p <= 2; p++) {
      const collar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 3.2), PROP_MATS.wallTrim);
      collar.position.set(0, p * levelH, 0);
      g.add(collar);
    }
    const car = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.35, 2.5), PROP_MATS.lootGold);
    car.position.y = 0.25;
    g.add(car);
    sceneAnimRefs.cageCars.push({ mesh: car, minY: botOff + 0.3, maxY: topOff - 0.3, speed: 0.55, phase: 0 });
  } else if (kind === "arcane_circle") {
    const col = (spMeta && spMeta.color) || 0xc084fc;
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const outer = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.68, 28), mat);
    outer.rotation.x = -Math.PI * 0.5;
    outer.position.y = 0.05;
    const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 }));
    crys.position.y = 1.05;
    g.add(outer, crys);
    sceneAnimRefs.spinRings.push({ mesh: outer, axis: "z", speed: 0.7 }, { mesh: crys, axis: "y", speed: 1.5 });
    sceneAnimRefs.bobMeshes.push({ mesh: crys, baseY: 1.05, amp: 0.16, speed: 2.3, phase: wx * 0.2 });
  } else if (kind === "aether_pool") {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.24, 8, 24), PROP_MATS.stoneDark);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.22;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.32, 20), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.8 }));
    pool.position.y = 0.16;
    g.add(rim, pool);
    addRisingBubbles(g, 0, 0.28, 0, 0x67e8f9, 3, 1.0);
  } else if (kind === "alchemical_reactor") {
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 0.4, 18), PROP_MATS.stoneDark);
    dais.position.y = 0.2;
    const vessel = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 2.0, 16), new THREE.MeshLambertMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.7, transparent: true, opacity: 0.62 }));
    vessel.position.y = 1.4;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.85, 16), PROP_MATS.lootGold);
    cap.position.y = 2.82;
    g.add(dais, vessel, cap);
    addRisingBubbles(g, 0, 0.55, 0, 0x6ee7b7, 4, 1.65);
  } else if (kind === "alchemical_vat_emerald" || kind === "alchemical_vat_amber") {
    const vatCol = kind === "alchemical_vat_amber" ? 0xf59e0b : 0x10b981;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.65, 14), new THREE.MeshLambertMaterial({ color: vatCol, emissive: vatCol, emissiveIntensity: 0.45, transparent: true, opacity: 0.62 }));
    tank.position.y = 1.05;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.2, 14), PROP_MATS.lootGold);
    lid.position.y = 1.95;
    g.add(tank, lid);
    addRisingBubbles(g, 0, 0.35, 0, vatCol, 3, 1.35);
  } else if (kind === "grand_telescope" || kind === "armillary") {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 0.6, 14), PROP_MATS.stoneDark);
    plinth.position.y = 0.3;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 3.2, 14), PROP_MATS.lootGold);
    barrel.position.set(0, 1.9, 0.2);
    barrel.rotation.x = Math.PI * 0.32;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 14), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    lens.position.set(0, 2.75, 1.5);
    lens.rotation.x = Math.PI * 0.32;
    g.add(plinth, barrel, lens);
  } else if (kind === "observatory_dome") {
    const rad = (spMeta && spMeta.radius) || 6.5;
    const domeRing = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.72, 0.14, 8, 28), PROP_MATS.lootGold);
    domeRing.rotation.x = Math.PI * 0.5;
    domeRing.position.y = 0.2;
    const rib1 = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.72, 0.11, 8, 24, Math.PI), PROP_MATS.lootGold);
    const rib2 = new THREE.Mesh(new THREE.TorusGeometry(rad * 0.72, 0.11, 8, 24, Math.PI), PROP_MATS.lootGold);
    rib2.rotation.y = Math.PI * 0.5;
    g.add(domeRing, rib1, rib2);
  } else if (kind === "distillery_bench" || kind === "study_desk") {
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 1.0), PROP_MATS.lootDark);
    tbl.position.y = 0.42;
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.1, 1.1), PROP_MATS.lootGold);
    top.position.y = 0.88;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
    orb.position.set(-0.5, 1.2, 0);
    g.add(tbl, top, orb);
  } else if (kind === "ornate_bookshelf") {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, 0.6), PROP_MATS.lootDark);
    frame.position.y = 1.25;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.15, 0.65), PROP_MATS.lootGold);
    trim.position.y = 2.4;
    g.add(frame, trim);
  } else if (kind === "rope_anchor") {
    const dropLen = levelH * 2.0;
    const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.75), PROP_MATS.iron);
    cleat.position.y = 0.11;
    const pivot = new THREE.Group();
    pivot.position.y = 0.18;
    const ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, dropLen, 8), new THREE.MeshLambertMaterial({ color: 0xc9a063 }));
    ropeMesh.position.y = -dropLen * 0.5;
    pivot.add(ropeMesh);
    const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.05, 24), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide }));
    targetRing.rotation.x = -Math.PI * 0.5;
    targetRing.position.y = -dropLen + 0.05;
    g.add(cleat, pivot, targetRing);
    sceneAnimRefs.pendulums.push({ pivot, phase: wx * 0.4 });
  } else if (kind === "leviathan_skull") {
    const boneMat = new THREE.MeshLambertMaterial({ color: 0xe2d9c5 });
    const cranium = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3, 1), boneMat);
    cranium.scale.set(1.2, 0.9, 1.3);
    cranium.position.y = 2.6;
    for (const sx of [-1.4, 1.4]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.2, 7), boneMat);
      horn.position.set(sx, 3.8, -0.8);
      horn.rotation.set(-0.6, 0, sx > 0 ? -0.35 : 0.35);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.4, 1.2), boneMat);
      jaw.position.set(sx * 1.15, 1.2, 0.3);
      g.add(horn, jaw);
    }
    g.add(cranium);
    addRisingBubbles(g, 0, 0.25, 0.5, 0xa3e635, 3, 1.4);
  } else if (kind === "bone_spire") {
    const boneMat = new THREE.MeshLambertMaterial({ color: 0xe2d9c5 });
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.5, 16), PROP_MATS.stoneDark);
    dais.position.y = 0.25;
    const acidRing = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.12, 8, 24), new THREE.MeshBasicMaterial({ color: 0x84cc16 }));
    acidRing.rotation.x = Math.PI * 0.5;
    acidRing.position.y = 0.52;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.0, 4.0, 8), boneMat);
    spire.position.y = 2.3;
    g.add(dais, acidRing, spire);
    sceneAnimRefs.spinRings.push({ mesh: acidRing, axis: "z", speed: 0.65 });
    addRisingBubbles(g, 0, 0.55, 0, 0xa3e635, 4, 1.7);
  } else if (kind === "ribcage_arcade") {
    const boneMat = new THREE.MeshLambertMaterial({ color: 0xe2d9c5 });
    const rad = (spMeta && spMeta.radius) || 2.0;
    const len = spMeta && spMeta.spanLen ? spMeta.spanLen : 8.0;
    const count = Math.max(4, Math.round(len / 2.0));
    for (let i = 0; i <= count; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.18, 7, 18, Math.PI), boneMat);
      rib.position.set(0, 0.1, (i / count - 0.5) * len);
      g.add(rib);
    }
  } else if (kind === "colossus_face") {
    const head = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.4, 2.0), PROP_MATS.stoneDark);
    head.position.y = 2.2;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.9, 2.2), PROP_MATS.wallTrim);
    crown.position.y = 4.5;
    for (const sx of [-0.8, 0.8]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.22), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
      eye.position.set(sx, 2.85, 1.02);
      g.add(eye);
    }
    g.add(head, crown);
  } else if (kind === "waterfall") {
    const wW = (spMeta && spMeta.width) || 3.0;
    const h = levelH * 2.1;
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(wW, h, 0.24), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 }));
    sheet.position.y = h * 0.5;
    const splash = new THREE.Mesh(new THREE.CylinderGeometry(wW * 0.55, wW * 0.75, 0.22, 16), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.65 }));
    splash.position.y = 0.12;
    g.add(sheet, splash);
    sceneAnimRefs.waterfalls.push({ sheet, splash, phase: wx * 0.35 + wz * 0.25 });
  } else if (kind === "glow_mushrooms" || kind === "glow_crystals") {
    const col = kind === "glow_crystals" ? 0x22d3ee : 0xc084fc;
    for (const [ox, oz, s] of [[0, 0, 1.0], [0.45, 0.25, 0.72], [-0.38, 0.3, 0.65]]) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.32 * s, 0), new THREE.MeshBasicMaterial({ color: col }));
      m.position.set(ox, 0.45 * s, oz);
      g.add(m);
    }
  } else if (kind === "jungle_palms") {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 2.5, 7), PROP_MATS.lootDark);
    trunk.position.y = 1.25;
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x3f6b36 });
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5;
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 1.7), leafMat);
      fr.position.set(Math.cos(ang) * 0.75, 2.45, Math.sin(ang) * 0.75);
      fr.rotation.y = -ang + Math.PI * 0.5;
      fr.rotation.x = 0.35;
      g.add(fr);
    }
    g.add(trunk);
  } else if (kind === "wooden_dock") {
    const dk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 2.0), PROP_MATS.lootDark);
    dk.position.y = 0.12;
    g.add(dk);
  } else if (kind === "steam_plume") {
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.32, depthWrite: false }));
      puff.position.y = 0.4 + i * 0.7;
      g.add(puff);
      sceneAnimRefs.steam.push({ mesh: puff, baseY: 0.25, riseH: 2.6, speed: 0.55, phase: i * 0.33 + Math.abs(wx * 0.2) });
    }
  } else if (kind === "portcullis") {
    for (let gx = -1.2; gx <= 1.2; gx += 0.6) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, levelH * 0.9, 6), PROP_MATS.iron);
      bar.position.set(gx, levelH * 0.45, 0);
      g.add(bar);
    }
  } else if (kind === "graviton_lift" || kind === "hydraulic_lock") {
    const ringCol = kind === "hydraulic_lock" ? 0x22d3ee : 0x38bdf8;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 8, 20), new THREE.MeshBasicMaterial({ color: ringCol }));
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = levelH;
    const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, levelH * 2.0, 12), new THREE.MeshBasicMaterial({ color: ringCol, transparent: true, opacity: 0.28, depthWrite: false }));
    colMesh.position.y = 0;
    g.add(ring, colMesh);
    sceneAnimRefs.spinRings.push({ mesh: ring, axis: "z", speed: 1.2 });
    sceneAnimRefs.cageCars.push({ mesh: ring, minY: -levelH * 0.85, maxY: levelH * 0.85, speed: 0.85, phase: wx * 0.3 });
  } else if (kind === "hanging_astrolabe") {
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.08, 8, 28), PROP_MATS.lootGold);
    ring1.position.y = levelH * 0.9;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.06, 8, 24), PROP_MATS.wallTrim);
    ring2.position.y = levelH * 0.9;
    ring2.rotation.y = Math.PI * 0.35;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    core.position.y = levelH * 0.9;
    g.add(ring1, ring2, core);
    sceneAnimRefs.spinRings.push({ mesh: ring1, axis: "y", speed: 0.7 }, { mesh: ring2, axis: "x", speed: -0.95 }, { mesh: core, axis: "y", speed: 1.6 });
  } else if (kind === "puz_brazier") {
    const active = !spMeta || spMeta.active !== false;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.35, 0.65, 10), PROP_MATS.stoneDark);
    bowl.position.y = 0.38;
    g.add(bowl);
    if (active) {
      addAnimatedFlame(g, 0, 0.68, 0, 1.05, 0xff7b29);
      addRisingBubbles(g, 0, 0.8, 0, 0xfbbf24, 2, 0.9);
    } else {
      const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.14, 10), PROP_MATS.stoneDark);
      ash.position.y = 0.72;
      g.add(ash);
    }
  } else if (kind === "puz_valve") {
    const active = Boolean(spMeta && spMeta.active);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.1, 8), PROP_MATS.iron);
    stem.position.y = 0.55;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.07, 6, 16), new THREE.MeshBasicMaterial({ color: active ? 0x10b981 : 0xf59e0b }));
    wheel.position.y = 1.15;
    g.add(stem, wheel);
    if (active) sceneAnimRefs.spinRings.push({ mesh: wheel, axis: "z", speed: 1.8 });
  } else if (kind === "puz_lever") {
    const active = Boolean(spMeta && spMeta.active);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.25, 0.75), PROP_MATS.stoneDark);
    base.position.y = 0.12;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.05, 8), PROP_MATS.iron);
    arm.position.set(0, 0.6, 0);
    arm.rotation.z = active ? -0.5 : 0.5;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: active ? 0x10b981 : 0xfbbf24 }));
    tip.position.set(active ? 0.28 : -0.28, 1.05, 0);
    g.add(base, arm, tip);
  } else if (kind === "puz_plate") {
    const active = Boolean(spMeta && spMeta.active);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 1.35), new THREE.MeshBasicMaterial({ color: active ? 0x10b981 : 0xfbbf24 }));
    plate.position.y = active ? 0.04 : 0.09;
    g.add(plate);
  } else if (kind === "puz_ice_barrier") {
    const cleared = Boolean(spMeta && spMeta.active);
    if (!cleared) {
      const ice = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.8, 1.35), new THREE.MeshLambertMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.68, depthWrite: false }));
      ice.position.y = 0.9;
      g.add(ice);
    } else {
      const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.08, 12), new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.6 }));
      puddle.position.y = 0.04;
      g.add(puddle);
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 7, 6), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.28, depthWrite: false }));
      g.add(puff);
      sceneAnimRefs.steam.push({ mesh: puff, baseY: 0.2, riseH: 1.5, speed: 0.6, phase: 0.2 });
    }
  } else if (kind === "puz_rope_restraint" || kind === "puz_counterweight") {
    const dropped = Boolean(spMeta && spMeta.active);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 1.4), PROP_MATS.lootDark);
    frame.position.set(-0.7, 1.1, 0);
    const weight = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), dropped ? new THREE.MeshBasicMaterial({ color: 0x10b981 }) : PROP_MATS.iron);
    weight.position.set(0, dropped ? 0.44 : 1.75, 0);
    g.add(frame, weight);
  } else if (kind === "puz_waterwheel") {
    const spinning = Boolean(spMeta && spMeta.active);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.1, 8, 16), new THREE.MeshBasicMaterial({ color: spinning ? 0x22d3ee : 0x78350f }));
    rim.position.y = 0.95;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 10), PROP_MATS.iron);
    hub.rotation.x = Math.PI * 0.5;
    hub.position.y = 0.95;
    g.add(rim, hub);
    if (spinning) sceneAnimRefs.spinRings.push({ mesh: rim, axis: "z", speed: 2.2 });
  } else if (kind === "puz_generator" || kind === "puz_crystal_chain") {
    const lit = Boolean(spMeta && spMeta.active);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.72, 0.65, 10), PROP_MATS.stoneDark);
    base.position.y = 0.32;
    const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: lit ? 0x22d3ee : 0x7e22ce }));
    crys.position.y = 1.25;
    g.add(base, crys);
    sceneAnimRefs.spinRings.push({ mesh: crys, axis: "y", speed: lit ? 2.4 : 0.7 });
    sceneAnimRefs.bobMeshes.push({ mesh: crys, baseY: 1.25, amp: lit ? 0.2 : 0.08, speed: 2.6, phase: wx * 0.2 });
  } else if (kind === "puz_crate") {
    const taken = Boolean(spMeta && spMeta.active);
    if (taken) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 1.05), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 }));
      pad.position.y = 0.04;
      g.add(pad);
    } else {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.0, 1.05), PROP_MATS.lootDark);
      crate.position.y = 0.5;
      g.add(crate);
    }
  } else if (kind === "puz_trap_emitter") {
    const disarmed = Boolean(spMeta && spMeta.active);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 1.15, 8), PROP_MATS.stoneDark);
    turret.position.y = 0.58;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: disarmed ? 0x10b981 : 0xf43f5e }));
    eye.position.y = 1.25;
    g.add(turret, eye);
    if (!disarmed) addRisingBubbles(g, 0, 1.15, 0, 0xf43f5e, 2, 0.85);
  } else if (kind === "puz_reservoir") {
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.75, 14), PROP_MATS.stoneDark);
    basin.position.y = 0.38;
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.2, 14), new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.78 }));
    water.position.y = 0.72;
    g.add(basin, water);
    addRisingBubbles(g, 0, 0.78, 0, 0x67e8f9, 2, 0.65);
  } else if (kind === "puz_key_pedestal") {
    const taken = Boolean(spMeta && spMeta.active);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.95), PROP_MATS.stoneDark);
    ped.position.y = 0.45;
    const keyGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), new THREE.MeshBasicMaterial({ color: taken ? 0x475569 : 0xfacc15 }));
    keyGem.position.y = 1.25;
    g.add(ped, keyGem);
    if (!taken) {
      sceneAnimRefs.spinRings.push({ mesh: keyGem, axis: "y", speed: 1.6 });
      sceneAnimRefs.bobMeshes.push({ mesh: keyGem, baseY: 1.25, amp: 0.16, speed: 2.5, phase: 0.7 });
    }
  } else if (kind === "puz_clue") {
    const decalCol = (spMeta && spMeta.color) || 0xf59e0b;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.68, 12), new THREE.MeshBasicMaterial({ color: decalCol, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.05;
    g.add(ring);
  } else if (kind && kind.startsWith("puz_alt_")) {
    const altCol = kind === "puz_alt_fire" ? 0xf97316
      : kind === "puz_alt_water" ? 0x06b6d4
      : kind === "puz_alt_lightning" ? 0xa855f7
      : kind === "puz_alt_blade" ? 0xfbbf24
      : 0x34d399;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.55, 0.35, 10), PROP_MATS.stoneDark);
    ped.position.y = 0.18;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 16), new THREE.MeshBasicMaterial({ color: altCol, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }));
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.05;
    const collected = Boolean(spMeta && spMeta.collected);
    g.add(ped, ring);
    if (!collected) {
      const orbGeo = kind === "puz_alt_blade" ? new THREE.BoxGeometry(0.56, 0.14, 0.56) : new THREE.OctahedronGeometry(0.32, 0);
      const orb = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: altCol }));
      orb.position.y = 0.92;
      g.add(orb);
      sceneAnimRefs.spinRings.push({ mesh: orb, axis: "y", speed: 1.9 });
      sceneAnimRefs.bobMeshes.push({ mesh: orb, baseY: 0.92, amp: 0.15, speed: 2.8, phase: wx * 0.25 });
    }
  } else if (kind === "puz_wildfire") {
    addAnimatedFlame(g, 0, 0.08, 0, 1.35, 0xff5a1f);
    addAnimatedFlame(g, 0.28, 0.05, -0.22, 0.9, 0xfbbf24);
  } else if (kind === "puz_solar_emitter") {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.85, 10), PROP_MATS.stoneDark);
    ped.position.y = 0.42;
    const lens = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    lens.position.y = 1.25;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.06, 8, 20), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    ring.position.y = 1.25;
    g.add(ped, lens, ring);
    sceneAnimRefs.spinRings.push({ mesh: ring, axis: "y", speed: 1.5 });
  } else if (kind === "puz_mirror_pylon") {
    const dir = Number((spMeta && spMeta.dir) || 0);
    const lit = Boolean(spMeta && spMeta.active);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.65, 0.65, 10), PROP_MATS.stoneDark);
    base.position.y = 0.32;
    const pivot = new THREE.Group();
    pivot.position.y = 1.15;
    pivot.rotation.y = dir * (Math.PI * 0.5);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.16), PROP_MATS.iron);
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.2), new THREE.MeshBasicMaterial({ color: lit ? 0xfef08a : 0x67e8f9 }));
    const ptr = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 6), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    ptr.rotation.x = -Math.PI * 0.5;
    ptr.position.set(0, 0.52, -0.25);
    pivot.add(frame, face, ptr);
    g.add(base, pivot);
  } else if (kind === "puz_light_sensor") {
    const lit = Boolean(spMeta && spMeta.active);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.68, 0.72, 8), PROP_MATS.stoneDark);
    base.position.y = 0.36;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), new THREE.MeshBasicMaterial({ color: lit ? 0x10b981 : 0x6366f1 }));
    orb.position.y = 1.15;
    g.add(base, orb);
    sceneAnimRefs.spinRings.push({ mesh: orb, axis: "y", speed: lit ? 2.6 : 0.6 });
    if (lit) sceneAnimRefs.bobMeshes.push({ mesh: orb, baseY: 1.15, amp: 0.16, speed: 3.0, phase: wx * 0.2 });
  } else if (kind === "puz_rotating_x") {
    const elec = Boolean(spMeta && spMeta.active);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.92, 0.75, 12), PROP_MATS.iron);
    hub.position.y = 0.38;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.08, 8, 24), new THREE.MeshBasicMaterial({ color: elec ? 0x22d3ee : 0xd97706 }));
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 0.8;
    g.add(hub, ring);
    if (elec) sceneAnimRefs.spinRings.push({ mesh: ring, axis: "z", speed: 2.8 });
  } else if (kind === "puz_track_lift") {
    const powered = Boolean(spMeta && spMeta.active);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 1.75), new THREE.MeshLambertMaterial({ color: powered ? 0x10b981 : 0x64748b }));
    deck.position.y = powered ? 1.05 : 0.14;
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 16), new THREE.MeshBasicMaterial({ color: powered ? 0x22d3ee : 0x94a3b8 }));
    coil.rotation.x = Math.PI * 0.5;
    coil.position.y = (powered ? 1.05 : 0.14) + 0.28;
    g.add(deck, coil);
    if (powered) sceneAnimRefs.spinRings.push({ mesh: coil, axis: "z", speed: 2.4 });
  } else if (kind === "puz_rune_pillar") {
    const lit = Boolean(spMeta && spMeta.active);
    const order = Number((spMeta && spMeta.order) || 1);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.62, 1.25, 8), PROP_MATS.stoneDark);
    ped.position.y = 0.62;
    g.add(ped);
    for (let r = 0; r < order; r++) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.5 - r * 0.03, 0.055, 6, 16),
        new THREE.MeshBasicMaterial({ color: lit ? 0x10b981 : 0xfbbf24 })
      );
      band.rotation.x = Math.PI * 0.5;
      band.position.y = 0.42 + r * 0.28;
      g.add(band);
    }
    const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: lit ? 0x22d3ee : 0xf59e0b }));
    crys.position.y = 1.62;
    g.add(crys);
    sceneAnimRefs.spinRings.push({ mesh: crys, axis: "y", speed: lit ? 2.6 : 0.7 });
    sceneAnimRefs.bobMeshes.push({ mesh: crys, baseY: 1.62, amp: lit ? 0.18 : 0.06, speed: 2.5, phase: order * 0.8 });
  } else if (kind === "puz_siphon_drain") {
    const drained = Boolean(spMeta && spMeta.active);
    const grate = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.82, 0.18, 12), PROP_MATS.iron);
    grate.position.y = 0.09;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.92, 8), PROP_MATS.iron);
    stem.position.y = 0.52;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.075, 6, 16), new THREE.MeshBasicMaterial({ color: drained ? 0x22d3ee : 0xf97316 }));
    wheel.rotation.x = Math.PI * 0.5;
    wheel.position.y = 1.02;
    g.add(grate, stem, wheel);
    if (drained) sceneAnimRefs.spinRings.push({ mesh: wheel, axis: "z", speed: 1.9 });
  } else if (kind === "puz_powder_keg") {
    const blown = Boolean(spMeta && spMeta.active);
    if (blown) {
      const scorch = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.06, 12), new THREE.MeshBasicMaterial({ color: 0x3f2e21, transparent: true, opacity: 0.75 }));
      scorch.position.y = 0.03;
      g.add(scorch);
    } else {
      const keg = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 1.02, 12), new THREE.MeshLambertMaterial({ color: 0xb91c1c, emissive: 0x7f1d1d, emissiveIntensity: 0.45 }));
      keg.position.y = 0.51;
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 6, 14), PROP_MATS.iron);
      hoop.rotation.x = Math.PI * 0.5;
      hoop.position.y = 0.72;
      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
      spark.position.y = 1.15;
      g.add(keg, hoop, spark);
      sceneAnimRefs.bobMeshes.push({ mesh: spark, baseY: 1.15, amp: 0.08, speed: 4.5, phase: wx * 0.3 });
    }
  } else if (kind === "puz_cracked_wall") {
    const breached = Boolean(spMeta && spMeta.active);
    if (breached) {
      for (const [rx, rz] of [[-0.4, -0.3], [0.45, 0.25], [0.05, -0.1]]) {
        const rb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.42), PROP_MATS.stoneDark);
        rb.position.set(rx, 0.12, rz);
        g.add(rb);
      }
    } else {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.95, 1.35), PROP_MATS.stoneDark);
      wall.position.y = 0.98;
      const crack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.65, 1.42), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      crack.position.y = 0.96;
      crack.rotation.z = 0.22;
      g.add(wall, crack);
    }
  } else if (kind === "puz_phase_warp") {
    const powered = Boolean(spMeta && spMeta.active);
    const col = powered ? ((spMeta && spMeta.color) || 0x22d3ee) : 0x475569;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.95, 0.16, 18), PROP_MATS.stoneDark);
    base.position.y = 0.08;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.075, 8, 22), new THREE.MeshBasicMaterial({ color: col }));
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 0.22;
    g.add(base, ring);
    if (powered) {
      const aura = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.65, 14), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, depthWrite: false }));
      aura.position.y = 0.98;
      g.add(aura);
      sceneAnimRefs.spinRings.push({ mesh: ring, axis: "z", speed: 2.2 });
    }
  }
  return g;
}


function build3DLadderMesh(wx, baseY, wz, dirX, dirZ, height, woodStyle = false) {
  const g = new THREE.Group();
  const h = Math.max(0.8, height);
  const dx = Number(dirX) || 0;
  const dz = Number(dirZ) || 0;
  const isShaft = (dx === 0 && dz === 0);
  const offset = isShaft ? 0 : 0.78;
  g.position.set(wx + dx * offset, baseY, wz + dz * offset);
  // Always keep ladder rails strictly vertical along world +Y; orient face toward wall normal
  g.rotation.set(0, isShaft ? 0 : Math.atan2(dx, dz), 0);
  const railMat = woodStyle ? PROP_MATS.lootDark : PROP_MATS.iron;
  const rungMat = woodStyle ? PROP_MATS.lootGold : PROP_MATS.lootDark;
  [-0.36, 0.36].forEach(rx => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.09), railMat);
    rail.position.set(rx, h * 0.5, 0);
    g.add(rail);
  });
  for (let ry = 0.32; ry < h - 0.12; ry += 0.42) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.07, 0.07), rungMat);
    rung.position.set(0, ry, 0);
    g.add(rung);
  }
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.16), PROP_MATS.iron);
  topCap.position.set(0, h - 0.04, 0);
  g.add(topCap);
  return g;
}


function evalQuadStairPt(startVec, endVec, ctrlVec, t) {
  if (!ctrlVec) return new THREE.Vector3().lerpVectors(startVec, endVec, t);
  const u = 1 - t;
  return new THREE.Vector3(
    u * u * startVec.x + 2 * u * t * ctrlVec.x + t * t * endVec.x,
    startVec.y + (endVec.y - startVec.y) * t,
    u * u * startVec.z + 2 * u * t * ctrlVec.z + t * t * endVec.z
  );
}

function buildStairFlight(parent, startVec, endVec, width, stepCount, treadColor, railColor, ctrlVec = null) {
  const flightGroup = new THREE.Group();
  const delta = new THREE.Vector3().subVectors(endVec, startVec);
  const horizLen = ctrlVec
    ? Math.hypot(ctrlVec.x - startVec.x, ctrlVec.z - startVec.z) + Math.hypot(endVec.x - ctrlVec.x, endVec.z - ctrlVec.z)
    : Math.hypot(delta.x, delta.z);
  const baseYaw = Math.atan2(delta.x, delta.z);

  const stepDepth = Math.max(0.28, horizLen / stepCount);
  const stepRise = Math.abs(delta.y) / stepCount;
  const dir = delta.y >= 0 ? 1 : -1;

  const stepGeo = new THREE.BoxGeometry(width, Math.max(0.14, stepRise * 0.85), stepDepth * 1.12);
  const treadMat = new THREE.MeshLambertMaterial({ color: treadColor });
  const trimGeo = new THREE.BoxGeometry(width * 1.02, 0.04, 0.08);
  const trimMat = new THREE.MeshBasicMaterial({ color: railColor });
  const railMat = new THREE.MeshLambertMaterial({ color: railColor });

  for (let s = 0; s < stepCount; s++) {
    const t = (s + 0.5) / stepCount;
    const pos = evalQuadStairPt(startVec, endVec, ctrlVec, t);
    pos.y = startVec.y + dir * (s + 0.5) * stepRise;

    let stepYaw = baseYaw;
    if (ctrlVec) {
      const pPrev = evalQuadStairPt(startVec, endVec, ctrlVec, Math.max(0, s / stepCount));
      const pNext = evalQuadStairPt(startVec, endVec, ctrlVec, Math.min(1, (s + 1) / stepCount));
      stepYaw = Math.atan2(pNext.x - pPrev.x, pNext.z - pPrev.z);
    }

    const stepMesh = new THREE.Mesh(stepGeo, treadMat);
    stepMesh.position.copy(pos);
    stepMesh.rotation.y = stepYaw;
    flightGroup.add(stepMesh);

    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.position.copy(pos);
    trimMesh.position.y += Math.max(0.08, stepRise * 0.44);
    trimMesh.rotation.y = stepYaw;
    flightGroup.add(trimMesh);
  }

  if (ctrlVec) {
    const segs = Math.max(4, Math.floor(stepCount * 0.6));
    for (let s = 0; s < segs; s++) {
      const a = evalQuadStairPt(startVec, endVec, ctrlVec, s / segs);
      const b = evalQuadStairPt(startVec, endVec, ctrlVec, (s + 1) / segs);
      const d = new THREE.Vector3().subVectors(b, a);
      const segH = Math.hypot(d.x, d.z);
      const segLen = Math.hypot(segH, d.y);
      const syaw = Math.atan2(d.x, d.z);
      const spitch = Math.atan2(d.y, Math.max(0.01, segH));
      const rGeo = new THREE.BoxGeometry(0.11, 0.22, segLen * 1.04);
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(rGeo, railMat);
        rail.position.addVectors(a, b).multiplyScalar(0.5);
        rail.position.y += 0.42;
        rail.rotation.order = "YXZ";
        rail.rotation.y = syaw;
        rail.rotation.x = -spitch;
        rail.translateX(side * (width * 0.48));
        flightGroup.add(rail);
      }
    }

  } else {
    const slopeLen = Math.hypot(horizLen, delta.y);
    const pitch = Math.atan2(delta.y, horizLen);
    const railGeo = new THREE.BoxGeometry(0.11, 0.24, slopeLen);
    const mid = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
    mid.y += 0.42;

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.copy(mid);
      rail.rotation.order = "YXZ";
      rail.rotation.y = baseYaw;
      rail.rotation.x = -pitch;
      rail.translateX(side * (width * 0.48));
      flightGroup.add(rail);
    }
  }

  parent.add(flightGroup);
  return flightGroup;
}


function buildPortalArchway3D(portal, px, baseY, pz) {
  const g = new THREE.Group();
  g.position.set(px, baseY, pz);
  g.rotation.y = portal.yaw || 0;

  const isIn = portal.role === "ingress";
  const isWarp = portal.role === "warp";
  const mainCol = portal.locked === true ? 0xf43f5e
    : portal.locked === false ? 0x10b981
    : isWarp ? 0xe879f9 : isIn ? 0x22d3ee : 0xf59e0b;
  const trimMat = new THREE.MeshBasicMaterial({ color: mainCol });
  const stoneMat = PROP_MATS.stoneDark;

  if (isWarp) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.45, 0.2, 24), trimMat);
    pad.position.y = 0.1;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 8, 28), trimMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 1.25;
    g.add(pad, ring);
    return g;
  }

  // Twin jamb pillars + overhead lintel arch + glowing threshold strip
  for (const side of [-1.05, 1.05]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.5, 0.48), stoneMat);
    jamb.position.set(side, 1.25, 0.75);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 0.52), trimMat);
    strip.position.set(side * 0.86, 1.25, 0.75);
    g.add(jamb, strip);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.38, 0.56), stoneMat);
  lintel.position.set(0, 2.55, 0.75);
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.6), trimMat);
  beacon.position.set(0, 2.34, 0.75);
  const thresh = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.45), trimMat);
  thresh.position.set(0, 0.04, 0.75);
  g.add(lintel, beacon, thresh);

  if (portal.locked === true) {
    const sealMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.38, depthWrite: false });
    const seal = new THREE.Mesh(new THREE.BoxGeometry(1.76, 2.15, 0.14), sealMat);
    seal.position.set(0, 1.15, 0.75);
    g.add(seal);
    sceneAnimRefs.bridges.push({ mat: sealMat, baseOpacity: 0.38, amp: 0.18, speed: 3.1, phase: px * 0.2 });
  }

  // Exterior cantilevered landing & support buttress when portal sits on an elevated plane (Y >= 1)
  if (portal.elev >= 1) {
    const extDeck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 1.8), stoneMat);
    extDeck.position.set(0, -0.1, 1.65);
    const colH = portal.elev * 1.2 + 0.2;
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.9, colH, 1.4), stoneMat);
    buttress.position.set(0, -colH * 0.5 - 0.1, 1.75);
    g.add(extDeck, buttress);
  }

  return g;
}

function buildTransitionStairMesh(px, lowY, highY, pz, yaw) {
  const g = new THREE.Group();
  g.position.set(px, lowY, pz);
  g.rotation.y = yaw || 0;
  const rise = Math.max(0.4, highY - lowY);
  const steps = 6;
  const stepH = rise / steps;
  const stepD = 2.0 / steps;
  const stepMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  const nosingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  // Steps ascend smoothly from -Z (lowY edge) up to +Z (highY edge)
  for (let s = 0; s < steps; s++) {
    const hCur = (s + 1) * stepH;
    const zCur = -1.0 + (s + 0.5) * stepD;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(1.78, hCur, stepD * 1.04), stepMat);
    tread.position.set(0, hCur * 0.5, zCur);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.05, 0.08), nosingMat);
    trim.position.set(0, hCur + 0.02, zCur + stepD * 0.45);
    g.add(tread, trim);
  }
  return g;
}

function buildTrapSetPieceMesh(kind, px, baseY, pz, extra = {}) {
  const g = new THREE.Group();
  g.position.set(px, baseY, pz);

  if (kind === "pressure_plate") {
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.08, 1.5),
      new THREE.MeshLambertMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.45 })
    );
    plate.position.y = 0.04;
    const rune = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.52, 4),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide })
    );
    rune.rotation.x = -Math.PI * 0.5;
    rune.rotation.z = Math.PI * 0.25;
    rune.position.y = 0.09;
    g.add(plate, rune);
  } else if (kind === "tripwire") {
    for (const side of [-0.85, 0.85]) {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.45, 8), PROP_MATS.iron);
      peg.position.set(side, 0.22, 0);
      g.add(peg);
    }
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.75, 6),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    wire.rotation.z = Math.PI * 0.5;
    wire.position.y = 0.34;
    g.add(wire);
  } else if (kind === "proximity_rune") {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.68, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.05;
    const inner = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.3, 6),
      new THREE.MeshBasicMaterial({ color: 0xe879f9, side: THREE.DoubleSide })
    );
    inner.rotation.x = -Math.PI * 0.5;
    inner.position.y = 0.06;
    g.add(ring, inner);
  } else if (kind === "arrow_slit") {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.2, 0.85), PROP_MATS.stoneDark);
    housing.position.y = 0.7;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.5, 8), PROP_MATS.iron);
    barrel.rotation.z = Math.PI * 0.5;
    barrel.position.set(extra.dir * 0.22, 0.75, 0);
    g.add(housing, barrel);
  } else if (kind === "arrow_streak") {
    const len = extra.len || 10;
    const streak = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, len, 6),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 })
    );
    streak.rotation.z = Math.PI * 0.5;
    if (extra.diag) streak.rotation.y = extra.diag;
    streak.position.y = 0.75;
    g.add(streak);
    for (let s = -len * 0.35; s <= len * 0.35; s += 2.2) {
      const dart = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 6), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      dart.rotation.z = -Math.PI * 0.5 * (extra.dir || 1);
      dart.position.set(s, 0.75, 0);
      g.add(dart);
    }
  } else if (kind === "spike_cluster") {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 1.85), PROP_MATS.stoneDark);
    base.position.y = 0.07;
    g.add(base);
    for (const ox of [-0.52, 0, 0.52]) {
      for (const oz of [-0.52, 0, 0.52]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.05, 6), PROP_MATS.iron);
        spike.position.set(ox, 0.6, oz);
        g.add(spike);
      }
    }

  } else if (kind === "fireball_furnace") {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.0, 0.65, 16), PROP_MATS.stoneDark);
    base.position.y = 0.32;
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.35, 0.9, 16),
      new THREE.MeshLambertMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.9 })
    );
    core.position.y = 0.75;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.09, 8, 32), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 0.12;
    g.add(base, core, ring);

    for (let a = 0; a < 3; a++) {
      const ang = (a * Math.PI * 2) / 3 + 0.4;
      const arcGroup = new THREE.Group();
      arcGroup.rotation.y = ang;
      for (let t = 1; t <= 6; t++) {
        const dist = t * 1.1;
        const arcY = 1.1 + Math.sin((t / 6) * Math.PI) * 2.1;
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(t === 5 ? 0.36 : 0.14, 10, 8),
          new THREE.MeshBasicMaterial({ color: t === 5 ? 0xfef08a : 0xf97316 })
        );
        orb.position.set(dist, arcY, 0);
        arcGroup.add(orb);
      }
      g.add(arcGroup);
    }
  } else if (kind === "poison_vent") {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.45, 12), PROP_MATS.iron);
    vent.position.y = 0.22;
    const glow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.48, 12),
      new THREE.MeshBasicMaterial({ color: 0x84cc16 })
    );
    glow.position.y = 0.23;
    g.add(vent, glow);
  } else if (kind === "vent_valve") {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.35, 0.35), PROP_MATS.stoneDark);
    post.position.y = 0.68;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 8, 16), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    wheel.position.set(0, 1.05, 0.22);
    g.add(post, wheel);
  } else if (kind === "poison_cloud") {
    const cloud = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.25, 1.9),
      new THREE.MeshLambertMaterial({ color: 0x84cc16, emissive: 0x4d7c0f, emissiveIntensity: 0.45, transparent: true, opacity: 0.36 })
    );
    cloud.position.y = 0.68;
    g.add(cloud);
  } else if (kind === "saw_blade") {
    const side = extra.side || 1;
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.7), PROP_MATS.stoneDark);
    mount.position.set(side * 0.55, 0.75, 0);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.12, 0.52),
      new THREE.MeshLambertMaterial({ color: 0xe2e8f0, emissive: 0x94a3b8, emissiveIntensity: 0.25 })
    );
    blade.position.set(-side * 1.1, 0.78, 0);
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(3.45, 0.04, 0.58),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    edge.position.set(-side * 1.1, 0.78, 0);
    g.add(mount, blade, edge);
  } else if (kind === "unstable_slab") {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(1.86, 0.26, 1.86),
      new THREE.MeshLambertMaterial({ color: 0x78716c, emissive: 0xea580c, emissiveIntensity: 0.28 })
    );
    slab.position.y = extra.dropOffset || -0.15;
    slab.rotation.z = extra.tilt || 0.08;
    const crack = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.05, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    crack.position.y = (extra.dropOffset || -0.15) + 0.14;
    crack.rotation.y = 0.6;
    g.add(slab, crack);
  }
  return g;
}


export const SHARED_PROP_MATS = new Set(Object.values(PROP_MATS));

export {
  PROP_MATS,
  sceneAnimRefs,
  resetSceneAnimRefs,
  addAnimatedFlame,
  addRisingBubbles,
  buildDetailedCoverMesh,
  buildDetailedSetPieceMesh,
  build3DLadderMesh,
  evalQuadStairPt,
  buildStairFlight,
  buildPortalArchway3D,
  buildTransitionStairMesh,
  buildTrapSetPieceMesh
};
