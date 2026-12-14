import * as THREE from 'three';
import { hash2D } from '../scene/showcasePbrEngine.js';

export const FLOOR_ROOM_POOLS = Object.freeze({
  all: [
    'room01', 'room02', 'room03', 'room04', 'room05', 'room06', 'room07',
    'room09', 'room10', 'room11', 'room12', 'room13', 'room14', 'room15', 'room16',
    'room17', 'room18', 'room19', 'room20', 'room21', 'room22', 'room23',
    'room24', 'room25', 'room26', 'room27', 'room28', 'room29', 'room30', 'room31', 'room32'
  ],
  fortress: ['room01', 'room02', 'room03', 'room04', 'room05', 'room06', 'room11', 'room26', 'room27', 'room30'],
  cliffs:   ['room04', 'room05', 'room09', 'room11', 'room12', 'room13', 'room14', 'room15', 'room16', 'room17', 'room25', 'room28'],
  traps:    ['room18', 'room19', 'room20', 'room21', 'room22', 'room23', 'room24', 'room31'],
  arcane:   ['room03', 'room05', 'room07', 'room10', 'room25', 'room28', 'room29', 'room30', 'room32']
});

export function createRoomStampHelpers(world, container, ctx) {
  const MATS = world.pbr.mats;
  const pbrState = world.pbr.state;
  const boxG = world.sharedGeos.box;
  const roomId = ctx.roomIndex ?? -1;
  const s = ctx.xzScale ?? 1.0;

  const reg = (m, tier = 0) => {
    container.add(m);
    world.registerToTier(m, tier);
    return m;
  };

  const _registerObstacleRaw = (x, z, hw, hd, yMin, yMax, optsOrShape = 'box', mesh = null) => {
    const baseOpts = typeof optsOrShape === 'string' ? { shape: optsOrShape } : (optsOrShape || {});
    return world.registerObstacle(x, z, hw, hd, yMin, yMax, {
      ...baseOpts,
      mesh: mesh || baseOpts.mesh || null,
      roomId
    });
  };

  const registerObstacle = (x, z, hw, hd, yMin, yMax, optsOrShape = 'box', mesh = null) =>
    _registerObstacleRaw(x * s, z * s, hw * s, hd * s, yMin, yMax, optsOrShape, mesh);

  const tagWalkable = (mesh, kind, bridgeId = null) => {
    mesh.userData.navSurface = { kind, roomId, bridgeId };
    world.walkableMeshes.push(mesh);
  };

  const addTacticalGridRuler = (size = 46, y = -3.5) => {
    if (ctx.isStamp) return;
    const sz = size * s;
    const grid = new THREE.GridHelper(sz, Math.round(sz / 2), 0x38bdf8, 0x1e293b);
    grid.position.y = y;
    grid.material.transparent = true;
    grid.material.opacity = 0.28;
    world.geometryGroup.add(grid);
  };

  const addDeck = (w, d, x, y, z, thickness = 1.2, withCliffSkirt = true, mat = MATS.flagstone, nav = true) => {
    w *= s;
    d *= s;
    x *= s;
    z *= s;
    const g = new THREE.Group();
    const slab = new THREE.Mesh(boxG, mat);
    slab.scale.set(w, thickness, d);
    slab.position.set(x, y - thickness * 0.5, z);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);
    if (nav) {
      tagWalkable(slab, 'deck');
      world.decks.push({ x, y, z, w, d, roomId });
    }

    const trim = new THREE.Mesh(boxG, MATS.trim);
    trim.scale.set(w + 0.22, 0.22, d + 0.22);
    trim.position.set(x, y - 0.16, z);
    trim.receiveShadow = true;
    g.add(trim);

    if (withCliffSkirt && y > -2.5) {
      const skirtH = Math.max(1.8, y - thickness + 3.8);
      const seedBase = Math.abs(Math.round(x * 13 + z * 29 + y * 7)) + 17;
      const skirt = new THREE.Mesh(boxG, world.pbr.getRandomCliffMat(seedBase));
      skirt.scale.set(Math.max(1.2, w * 0.92), skirtH, Math.max(1.2, d * 0.92));
      skirt.position.set(x, y - thickness - skirtH * 0.5 - 0.03, z);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      g.add(skirt);

      const perim = 2 * (w + d);
      const rockCount = Math.min(ctx.isStamp ? 6 : 10, Math.max(3, Math.round(perim / 12.0)));
      for (let ri = 0; ri < rockCount; ri++) {
        const h1 = hash2D(ri, seedBase, 1024, 11);
        const h2 = hash2D(ri, seedBase, 1024, 29);
        const h3 = hash2D(ri, seedBase, 1024, 53);
        const side = ri % 4;
        const t = (h1 - 0.5) * 1.7;
        let rx = x;
        let rz = z;
        if (side === 0) { rx = x + t * w * 0.44; rz = z + d * 0.46; }
        else if (side === 1) { rx = x + t * w * 0.44; rz = z - d * 0.46; }
        else if (side === 2) { rx = x + w * 0.46; rz = z + t * d * 0.44; }
        else { rx = x - w * 0.46; rz = z + t * d * 0.44; }

        const baseSX = 1.0 + h2 * 1.3;
        const baseSY = Math.min(skirtH * 0.6, 1.3 + h3 * 2.0);
        const baseSZ = 1.0 + h1 * 1.25;
        const rock = new THREE.Mesh(world.sharedGeos.rock, world.pbr.getRandomCliffMat(seedBase + ri * 17));
        rock.position.set(rx, y - thickness - baseSY * (0.45 + h2 * 0.5), rz);
        rock.rotation.set((h1 - 0.5) * 0.4, h2 * Math.PI * 2, (h3 - 0.5) * 0.4);
        rock.castShadow = true;
        rock.receiveShadow = true;
        rock.userData.baseRockScale = new THREE.Vector3(baseSX, baseSY, baseSZ);
        rock.userData.skipWorldUV = true;
        const rs = pbrState.rockSize;
        const crag = pbrState.rockCrag;
        rock.visible = crag > 0.04;
        rock.scale.set(
          baseSX * rs * (0.45 + crag * 0.55),
          baseSY * (0.65 + rs * 0.35),
          baseSZ * rs * (0.45 + crag * 0.55)
        );
        g.add(rock);
        world.dynamicRockOutcrops.push(rock);
      }
    }

    if (nav && mat !== MATS.grass && w >= 4.5 && d >= 4.5) {
      const mossSeed = Math.abs(Math.round(x * 19 + z * 37 + y * 11)) + 41;
      const patchCount = Math.min(ctx.isStamp ? 5 : 8, Math.max(2, Math.floor((w + d) / 9.5)));
      for (let mi = 0; mi < patchCount; mi++) {
        const mh1 = hash2D(mi, mossSeed, 1024, 13);
        const mh2 = hash2D(mi, mossSeed, 1024, 31);
        const mh3 = hash2D(mi, mossSeed, 1024, 59);
        const side = mi % 4;
        const along = (mh1 - 0.5) * 0.78;
        let mx = x;
        let mz = z;
        if (side === 0) { mx = x + along * w; mz = z + d * (0.42 - mh2 * 0.14); }
        else if (side === 1) { mx = x + along * w; mz = z - d * (0.42 - mh2 * 0.14); }
        else if (side === 2) { mx = x + w * (0.42 - mh2 * 0.14); mz = z + along * d; }
        else { mx = x - w * (0.42 - mh2 * 0.14); mz = z + along * d; }

        const mg = new THREE.Group();
        mg.position.set(mx, y + 0.025, mz);
        const rad = 0.65 + mh3 * 0.95;
        const pad = new THREE.Mesh(world.sharedGeos.mossPad, MATS.mossPatch);
        pad.scale.set(rad, 1, rad);
        pad.rotation.y = mh1 * Math.PI * 2;
        pad.receiveShadow = true;
        mg.add(pad);

        const tufts = 2 + (mi % 2);
        for (let ti = 0; ti < tufts; ti++) {
          const ta = (ti / tufts) * Math.PI * 2 + mh2 * 3.1;
          const blade = new THREE.Mesh(world.sharedGeos.mossBlade, MATS.grassTuft);
          blade.scale.set(1, 0.88 + mh3 * 0.55, 1);
          blade.position.set(Math.cos(ta) * rad * 0.35, 0.18, Math.sin(ta) * rad * 0.35);
          blade.rotation.set((mh1 - 0.5) * 0.35, ta, (mh2 - 0.5) * 0.35);
          mg.add(blade);
        }

        mg.userData.mossThreshold = mh2 * 0.85;
        const ma = pbrState.mossAmount;
        mg.visible = ma > mg.userData.mossThreshold && ma > 0.04;
        const ms = 0.55 + ma * 0.75;
        mg.scale.set(ms, ms, ms);
        g.add(mg);
        world.dynamicMossPatches.push(mg);
      }
    }

    reg(g, y);
    return g;
  };

  const addParapetWall = (x1, z1, x2, z2, y, h = 1.6, crenellated = true, blocksNav = true) => {
    x1 *= s; z1 *= s; x2 *= s; z2 *= s;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return null;
    const g = new THREE.Group();
    const wall = new THREE.Mesh(boxG, MATS.wall);
    wall.scale.set(len, h, 0.65);
    wall.position.set((x1 + x2) * 0.5, y + h * 0.5, (z1 + z2) * 0.5);
    wall.rotation.y = -Math.atan2(dz, dx);
    wall.castShadow = true;
    wall.receiveShadow = true;
    g.add(wall);
    if (crenellated) {
      const count = Math.max(2, Math.floor(len / 1.8));
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const m = new THREE.Mesh(boxG, MATS.trim);
        m.scale.set(0.85, 0.52, 0.72);
        m.position.set(x1 + dx * t, y + h + 0.26, z1 + dz * t);
        m.rotation.y = wall.rotation.y;
        m.castShadow = true;
        g.add(m);
      }
    }
    if (blocksNav) world.registerWall(x1, z1, x2, z2, y, h, { mesh: g, roomId });
    reg(g, y + h * 0.5);
    return g;
  };

  const addArchway = (x, y, z, rotY = 0, width = 3.2, height = 3.8) => {
    x *= s; z *= s; width *= s;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const pw = 0.85;
    const hs = width * 0.5 + pw * 0.5;
    for (const px of [-hs, hs]) {
      const p = new THREE.Mesh(boxG, MATS.wall);
      p.scale.set(pw, height, 1.15);
      p.position.set(px, height * 0.5, 0);
      p.castShadow = true;
      p.receiveShadow = true;
      g.add(p);
    }
    const lintel = new THREE.Mesh(boxG, MATS.trim);
    lintel.scale.set(width + pw * 2 + 0.3, 0.88, 1.28);
    lintel.position.set(0, height + 0.35, 0);
    lintel.castShadow = true;
    g.add(lintel);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(width * 0.5, 0.26, 8, 16, Math.PI), MATS.trim);
    arch.position.set(0, height - width * 0.24, 0);
    g.add(arch);
    reg(g, y + 1.5);
    return g;
  };

  const addStairFlight = (x1, y1, z1, x2, y2, z2, width = 2.6, steps = 8) => {
    x1 *= s; z1 *= s; x2 *= s; z2 *= s; width *= s;
    steps = Math.max(steps, Math.round(steps * s));
    const g = new THREE.Group();
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const horiz = Math.hypot(dx, dz);
    const ang = -Math.atan2(dz, dx);
    const run = horiz / steps;
    const rise = dy / steps;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sy = y1 + rise * (i + 0.5);
      const sh = Math.abs(rise) + 0.42;
      const tread = new THREE.Mesh(boxG, MATS.trim);
      tread.scale.set(run + 0.14, sh, width);
      tread.position.set(x1 + dx * t, sy - sh * 0.25, z1 + dz * t);
      tread.rotation.y = ang;
      tread.castShadow = true;
      tread.receiveShadow = true;
      g.add(tread);
      tagWalkable(tread, 'stair');
    }
    world.stairs.push({ x1, y1, z1, x2, y2, z2, width, roomId });
    reg(g, Math.max(y1, y2));
    return g;
  };

  const addBridge = (x1, z1, x2, z2, y, width = 2.8, style = 'wood', opts = {}) => {
    x1 *= s; z1 *= s; x2 *= s; z2 *= s; width *= s;
    const g = new THREE.Group();
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.max(0.1, Math.hypot(dx, dz));
    const ang = -Math.atan2(dz, dx);
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const isFragile = Boolean(opts.isFragile);
    const isCutEdge = Boolean(opts.isCutEdge);
    const bridgeId = opts.id || `br_${world.bridges.length}`;

    const matDeck = style === 'wood' ? MATS.wood : style === 'glow' ? MATS.waterChannel : MATS.flagstone;
    const matRail = style === 'wood' ? MATS.woodDark : MATS.trim;

    const deck = new THREE.Mesh(boxG, matDeck);
    deck.scale.set(len, 0.36, width);
    deck.position.set(cx, y - 0.14, cz);
    deck.rotation.y = ang;
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);
    tagWalkable(deck, 'bridge', bridgeId);

    const ux = -dz / len;
    const uz = dx / len;
    for (const off of [-width * 0.46, width * 0.46]) {
      const r = new THREE.Mesh(boxG, matRail);
      r.scale.set(len, 0.72, 0.22);
      r.position.set(cx + ux * off, y + 0.4, cz + uz * off);
      r.rotation.y = ang;
      r.castShadow = true;
      g.add(r);
    }

    if (style !== 'glow' && len >= 3.2) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(len * 0.44, 0.22, 8, 16, Math.PI),
        style === 'wood' ? MATS.woodDark : MATS.wall
      );
      arch.position.set(cx, y - len * 0.34, cz);
      arch.rotation.y = ang;
      g.add(arch);
    }

    if (isFragile && !isCutEdge) {
      const warn = new THREE.Mesh(
        boxG,
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: true, transparent: true, opacity: 0.26 })
      );
      warn.scale.set(len * 0.92, 0.06, width * 0.92);
      warn.position.set(cx, y + 0.05, cz);
      warn.rotation.y = ang;
      g.add(warn);
    }

    const brObj = {
      id: bridgeId,
      x1,
      z1,
      x2,
      z2,
      y,
      width,
      style,
      roomId: opts.roomId ?? roomId,
      edgeId: opts.edgeId ?? null,
      isFragile,
      isCutEdge,
      intact: true,
      splintered: false,
      mesh: g,
      deckMesh: deck
    };
    world.bridges.push(brObj);
    world.bridgeById.set(bridgeId, brObj);
    reg(g, y);
    return brObj;
  };

  const addBrazier = (x, y, z, withLight = false) => {
    x *= s; z *= s;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const ped = new THREE.Mesh(world.sharedGeos.brazierPed, MATS.iron);
    ped.position.y = 0.45;
    g.add(ped);
    const bowl = new THREE.Mesh(world.sharedGeos.brazierBowl, MATS.darkStone);
    bowl.position.y = 1.05;
    g.add(bowl);
    const flame = new THREE.Mesh(world.sharedGeos.brazierFlame, MATS.flame);
    flame.position.y = 1.55;
    g.add(flame);
    world.animatedFlames.push(flame);
    if (withLight) {
      world.addLightAnchor(x, y + 2.0, z, 0xfb923c, 1.4, 18);
    }
    _registerObstacleRaw(x, z, 0.8, 0.8, y, y + 2.0, { tier: 'LOW', destructible: false, mesh: g });
    reg(g, y);
    return g;
  };

  const addCrystalCluster = (x, y, z, scale = 1.0, isViolet = false) => {
    x *= s; z *= s;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const mat = isViolet ? MATS.crystalViolet : MATS.crystalCyan;
    const specs = [
      [world.sharedGeos.crystalMain, 0, 0.9, 0, 0, 0],
      [world.sharedGeos.crystalSideA, 0.36, 0.6, 0.18, 0.22, -0.25],
      [world.sharedGeos.crystalSideB, -0.32, 0.55, -0.2, -0.28, 0.2]
    ];
    for (const [geo, sx, sy, sz, rx, rz] of specs) {
      const m = new THREE.Mesh(geo, mat);
      m.scale.setScalar(scale);
      m.position.set(sx * scale, sy * scale, sz * scale);
      m.rotation.set(rx, 0, rz);
      g.add(m);
    }
    if (y >= 0) {
      _registerObstacleRaw(x, z, 0.9 * scale, 0.9 * scale, y, y + 2.0 * scale, { tier: 'HIGH', destructible: false, mesh: g });
    }
    reg(g, y);
    return g;
  };

  const addWaterfallRibbon = (x, topY, z, height = 7.5, width = 2.6, rotY = 0) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width * s, height), MATS.waterfall);
    mesh.position.set(x * s, topY - height * 0.5, z * s);
    mesh.rotation.y = rotY;
    reg(mesh, Math.min(4, topY));
    world.animatedWaterfalls.push(mesh);
    return mesh;
  };

  const addSupplyCrateCluster = (x, y, z) => {
    x *= s; z *= s;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const c1 = new THREE.Mesh(world.sharedGeos.crateA, MATS.wood);
    c1.position.set(0, 0.5, 0);
    c1.castShadow = true;
    g.add(c1);
    const c2 = new THREE.Mesh(world.sharedGeos.crateB, MATS.woodDark);
    c2.position.set(1.0, 0.425, 0.3);
    c2.rotation.y = 0.25;
    g.add(c2);
    const bar = new THREE.Mesh(world.sharedGeos.barrel, MATS.wood);
    bar.position.set(-0.85, 0.525, 0.5);
    g.add(bar);
    _registerObstacleRaw(x, z, 1.4, 1.2, y, y + 1.5, { tier: 'LOW', destructible: true, mesh: g });
    reg(g, y);
    return g;
  };

  const addGuardianStatue = (x, y, z, rotY = 0) => {
    x *= s; z *= s;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const pl = new THREE.Mesh(boxG, MATS.trim);
    pl.scale.set(1.7, 1.2, 1.7);
    pl.position.y = 0.6;
    g.add(pl);
    const tr = new THREE.Mesh(boxG, MATS.wall);
    tr.scale.set(1.1, 2.2, 0.85);
    tr.position.y = 2.3;
    g.add(tr);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), MATS.trim);
    hd.position.y = 3.75;
    g.add(hd);
    const bl = new THREE.Mesh(boxG, MATS.iron);
    bl.scale.set(0.16, 2.6, 0.35);
    bl.position.set(0, 2.2, 0.65);
    g.add(bl);
    _registerObstacleRaw(x, z, 1.0, 1.0, y, y + 4.0, { tier: 'HIGH', destructible: false, mesh: g });
    reg(g, y + 2);
    return g;
  };

  const box = (w, h, d, x, y, z, mat, tier = y, ry = 0, cast = true) => {
    const m = new THREE.Mesh(boxG, mat);
    m.scale.set(w * s, h, d * s);
    m.position.set(x * s, y + h / 2, z * s);
    m.rotation.y = ry;
    m.castShadow = cast;
    m.receiveShadow = true;
    return reg(m, tier);
  };

  const cyl = (rt, rb, h, x, y, z, mat, seg = 16, tier = y) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt * s, rb * s, h, seg), mat);
    m.position.set(x * s, y + h / 2, z * s);
    m.castShadow = true;
    m.receiveShadow = true;
    return reg(m, tier);
  };

  const cone = (r, h, x, y, z, mat, seg = 6, tier = y, ry = 0) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r * s, h, seg), mat);
    m.position.set(x * s, y + h / 2, z * s);
    m.rotation.y = ry;
    m.castShadow = true;
    return reg(m, tier);
  };

  const beam = (x1, y1, z1, x2, y2, z2, r, mat, tier = Math.max(y1, y2)) => {
    const a = new THREE.Vector3(x1 * s, y1, z1 * s);
    const b = new THREE.Vector3(x2 * s, y2, z2 * s);
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.castShadow = true;
    return reg(m, tier);
  };

  const chasmBase = (size) => {
    if (ctx.isStamp) return;
    addTacticalGridRuler(size, -3.5);
    box(size, 1, size, 0, -5, 0, MATS.abyss, 0, 0, false);
    const v = box(1.6, 0.3, size * 0.72, 2, -4, 0, MATS.riftViolet, 0, 0, false);
    world.animatedRiftVeins.push(v);
    addCrystalCluster(-8, -4, 12, 1.4, false);
    addCrystalCluster(9, -4, -12, 1.4, true);
  };

  const registerDisc = (mesh, x, y, z, r) => {
    tagWalkable(mesh, 'disc');
    world.discs.push({ x: x * s, y, z: z * s, r: r * s, roomId });
  };

  const finalizeRoom = (portals, fallbackWaypoints = [], stepSize = 2.0) => {
    ctx.portals = portals.map((p) => ({ ...p, x: p.x * s, z: p.z * s, roomId }));
    ctx.fallbackWaypoints = fallbackWaypoints.map(([wx, wy, wz]) => [wx * s, wy, wz * s]);
    ctx.stepSize = stepSize;
  };

  return {
    MATS,
    boxG,
    reg,
    box,
    cyl,
    cone,
    beam,
    chasmBase,
    addTacticalGridRuler,
    addDeck,
    addParapetWall,
    addArchway,
    addStairFlight,
    addBridge,
    addBrazier,
    addCrystalCluster,
    addWaterfallRibbon,
    addSupplyCrateCluster,
    addGuardianStatue,
    registerObstacle,
    registerDisc,
    finalizeRoom
  };
}

// =========================================================================
// ALL 32 SHOWCASE ROOM DEFINITIONS
// =========================================================================

function buildRoom01Gatehouse(h) {
  const { MATS, chasmBase, addDeck, addArchway, addParapetWall, addSupplyCrateCluster, addStairFlight, addBridge, addBrazier, addCrystalCluster, finalizeRoom } = h;
  chasmBase(44);
  addDeck(11, 14, -11.5, 4, 0, 1.4, true, MATS.flagstone);
  addArchway(-16.4, 4, 0, Math.PI / 2, 3.2, 3.8);
  addParapetWall(-16.5, -6.8, -6.2, -6.8, 4, 1.6, true);
  addParapetWall(-16.5, 6.8, -6.2, 6.8, 4, 1.6, true);
  addSupplyCrateCluster(-13.2, 4, -4.2);

  addDeck(8.5, 13, 8.2, 4, 0, 1.4, true, MATS.flagstone);
  addDeck(8, 12, 15.6, 8, 0, 1.4, true, MATS.sandstone);
  addStairFlight(10.2, 4, 0, 12.0, 8, 0, 3.0, 8);
  addArchway(19.0, 8, 0, Math.PI / 2, 3.2, 3.8);
  addParapetWall(11.8, -5.8, 19.2, -5.8, 8, 1.7, true);
  addParapetWall(11.8, 5.8, 19.2, 5.8, 8, 1.7, true);

  addBridge(-6.0, 3.2, 4.0, 3.2, 4.05, 2.8, 'wood', { isFragile: true });
  addBridge(-6.0, -3.2, 4.0, -3.2, 4.05, 2.6, 'stone');

  addDeck(8, 6.5, -10.5, 8, -11.5, 1.2, true, MATS.sandstone);
  addDeck(8, 6.5, -10.5, 8, 11.5, 1.2, true, MATS.sandstone);
  addStairFlight(-10.5, 4, -6.4, -10.5, 8, -8.4, 2.4, 7);
  addStairFlight(-10.5, 4, 6.4, -10.5, 8, 8.4, 2.4, 7);

  addBrazier(-7.4, 4, 5.2, true);
  addBrazier(-7.4, 4, -5.2, true);
  addBrazier(13.0, 8, 4.2, true);
  addBrazier(13.0, 8, -4.2, false);
  addCrystalCluster(7.8, 4, -4.8, 1.0, false);
  addCrystalCluster(7.8, 4, 4.8, 1.0, false);

  finalizeRoom(
    [{ type: 'entrance', label: 'West Entry (+4m)', x: -15.5, y: 4, z: 0 }, { type: 'exit', label: 'East Gatehouse (+8m)', x: 18.2, y: 8, z: 0 }],
    [[-15.5, 4, 0], [-9.5, 4, 0], [-6.0, 4.05, 3.2], [4.0, 4.05, 3.2], [8.2, 4, 0], [12.0, 8, 0], [18.2, 8, 0]]
  );
}

function buildRoom02ThroneSanctum(h) {
  const { MATS, chasmBase, addDeck, addArchway, addBridge, addStairFlight, box, cyl, addGuardianStatue, addBrazier, registerObstacle, finalizeRoom } = h;
  chasmBase(46);
  addDeck(14, 8.5, 0, 4, 14.5, 1.4, true, MATS.flagstone);
  addArchway(0, 4, 18.2, 0, 3.8, 4.2);
  addDeck(16, 10.5, 0, 4, 2.5, 1.4, true, MATS.flagstone);
  addBridge(-3.2, 10.4, -3.2, 7.6, 4.05, 2.6, 'stone');
  addBridge(3.2, 10.4, 3.2, 7.6, 4.05, 2.6, 'stone');

  addDeck(16, 10, 0, 8, -10.5, 1.4, true, MATS.sandstone);
  addStairFlight(0, 4, -2.5, 0, 8, -5.8, 4.6, 8);
  box(3.4, 0.12, 9.2, 0, 8, -9.8, MATS.carpetViolet, 8, 0, false);
  box(4.4, 1.2, 3.6, 0, 8, -13.2, MATS.trim, 12);
  box(2.4, 3.4, 0.65, 0, 9.2, -14.2, MATS.gold, 12);
  registerObstacle(0, -13.2, 2.4, 2.0, 8, 13, { tier: 'HIGH', destructible: false });
  addArchway(0, 8, -15.2, 0, 4.6, 5.2);
  addGuardianStatue(-4.8, 8, -11.8, 0);
  addGuardianStatue(4.8, 8, -11.8, 0);

  for (const rx of [-7.2, 7.2]) {
    cyl(2.1, 2.3, 0.9, rx, 8, -8.2, MATS.trim, 8, 8);
    cyl(1.65, 1.65, 0.3, rx, 8.75, -8.2, MATS.waterChannel, 8, 8);
    registerObstacle(rx, -8.2, 2.2, 2.2, 8, 10, { tier: 'LOW', destructible: false });
  }

  addDeck(8.5, 13, -15.5, 8, 2, 1.4, true, MATS.sandstone);
  addDeck(8.5, 13, 15.5, 8, 2, 1.4, true, MATS.sandstone);
  addStairFlight(-8.0, 4, 2, -11.4, 8, 2, 3.2, 8);
  addStairFlight(8.0, 4, 2, 11.4, 8, 2, 3.2, 8);
  addArchway(-19.2, 8, 2, Math.PI / 2, 3.0, 3.6);
  addArchway(19.2, 8, 2, Math.PI / 2, 3.0, 3.6);
  addBrazier(-5.6, 4, 12.2, true);
  addBrazier(5.6, 4, 12.2, true);

  finalizeRoom(
    [{ type: 'entrance', label: 'South Portico (+4m)', x: 0, y: 4, z: 17.2 }, { type: 'exit', label: 'West Crypt (+8m)', x: -18.2, y: 8, z: 2 }, { type: 'exit', label: 'East Crypt (+8m)', x: 18.2, y: 8, z: 2 }],
    [[0, 4, 17.2], [-3.2, 4.05, 9.0], [0, 4, 2], [-11.4, 8, 2], [-18.2, 8, 2]]
  );
}

function buildRoom03ZigguratSanctuary(h, world, ctx) {
  const { MATS, addTacticalGridRuler, box, addDeck, addParapetWall, addStairFlight, addArchway, addBrazier, addCrystalCluster, reg, registerObstacle, finalizeRoom } = h;
  addTacticalGridRuler(56, -3.5);
  if (!ctx.isStamp) box(56, 1.0, 56, 0, -4.5, 0, MATS.abyss, 0, 0, false);
  const moatRing = new THREE.Mesh(new THREE.TorusGeometry(21.5, 0.78, 8, 40), MATS.riftViolet);
  moatRing.rotation.x = Math.PI / 2;
  moatRing.position.y = -3.3;
  reg(moatRing, 0);
  world.animatedRiftVeins.push(moatRing);

  const tiers = [
    { size: 37.6, y: 3.0, h: 3.0, coreHalf: 14.5 },
    { size: 29.0, y: 6.0, h: 2.94, coreHalf: 10.2 },
    { size: 20.4, y: 9.0, h: 2.94, coreHalf: 5.9 },
    { size: 11.8, y: 12.0, h: 2.94, coreHalf: 2.3 }
  ];
  tiers.forEach((t, idx) => {
    addDeck(t.size, t.size, 0, t.y, 0, t.h, idx === 0, idx % 2 === 0 ? MATS.sandstone : MATS.flagstone);
    registerObstacle(0, 0, t.coreHalf, t.coreHalf, t.y - 0.1, t.y + 2.5, { tier: 'HIGH', destructible: false });
    const hs = t.size * 0.5 - 0.35;
    const gap = 2.4;
    addParapetWall(-hs, hs, -gap, hs, t.y, 0.9, true); addParapetWall(gap, hs, hs, hs, t.y, 0.9, true);
    addParapetWall(-hs, -hs, -gap, -hs, t.y, 0.9, true); addParapetWall(gap, -hs, hs, -hs, t.y, 0.9, true);
    addParapetWall(-hs, -hs, -hs, -gap, t.y, 0.9, true); addParapetWall(-hs, gap, -hs, hs, t.y, 0.9, true);
    addParapetWall(hs, -hs, hs, -gap, t.y, 0.9, true); addParapetWall(hs, gap, hs, hs, t.y, 0.9, true);
  });

  const flights = [[22.4, 0, 18.6, 3], [16.8, 3, 14.3, 6], [12.5, 6, 10.0, 9], [8.2, 9, 5.8, 12]];
  for (const [r1, y1, r2, y2] of flights) {
    addStairFlight(0, y1, r1, 0, y2, r2, 3.2, 6);
    addStairFlight(0, y1, -r1, 0, y2, -r2, 3.2, 6);
    addStairFlight(r1, y1, 0, r2, y2, 0, 3.2, 6);
    addStairFlight(-r1, y1, 0, -r2, y2, 0, 3.2, 6);
  }

  const shrine = new THREE.Group();
  shrine.position.set(0, 12, 0);
  for (const [px, pz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) {
    const col = new THREE.Mesh(h.boxG, MATS.trim);
    col.scale.set(0.65, 3.4, 0.65);
    col.position.set(px, 1.7, pz);
    col.castShadow = true;
    shrine.add(col);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.8, 4), MATS.sandstone);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.3;
  roof.castShadow = true;
  shrine.add(roof);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), MATS.crystalCyan);
  core.position.y = 1.9;
  shrine.add(core);
  world.animatedBeacons.push(core);
  reg(shrine, 12);

  addDeck(14, 6, 0, 0, 25, 1.2, true, MATS.flagstone);
  addDeck(14, 6, 0, 0, -25, 1.2, true, MATS.flagstone);
  addDeck(6, 14, -25, 0, 0, 1.2, true, MATS.flagstone);
  addDeck(6, 14, 25, 0, 0, 1.2, true, MATS.flagstone);
  addArchway(0, 0, 27.4, 0, 3.6, 4.0);
  addArchway(0, 0, -27.4, 0, 3.6, 4.0);
  [[-4.5, 12, 4.5], [4.5, 12, 4.5], [-4.5, 12, -4.5], [4.5, 12, -4.5]].forEach(([bx, by, bz], i) => addBrazier(bx, by, bz, i < 2));
  addCrystalCluster(19, -3.2, 16, 1.5, false);
  addCrystalCluster(-19, -3.2, -16, 1.5, true);

  finalizeRoom(
    [{ type: 'entrance', label: 'South Gate (+0m)', x: 0, y: 0, z: 26.2 }, { type: 'exit', label: 'North Gate (+0m)', x: 0, y: 0, z: -26.2 }],
    [[0, 0, 26.2], [0, 3, 17.5], [0, 6, 13.5], [0, 9, 9.2], [0, 12, 4.8], [4.6, 12, 0], [0, 12, -4.8], [0, 9, -9.2], [0, 6, -13.5], [0, 3, -17.5], [0, 0, -26.2]]
  );
}

function buildRoom04MilitaryOutpost(h) {
  const { MATS, chasmBase, addDeck, box, cone, addParapetWall, addSupplyCrateCluster, addWaterfallRibbon, addBridge, addCrystalCluster, addBrazier, registerObstacle, finalizeRoom } = h;
  chasmBase(46);
  addDeck(21, 24, -9.5, 4, 0, 1.4, true, MATS.sandstone);
  box(5.6, 8.2, 5.6, -15.5, 4, -7.2, MATS.wall, 12);
  registerObstacle(-15.5, -7.2, 3.0, 3.0, 4, 13, { tier: 'HIGH', destructible: false });
  box(6.2, 2.2, 5.2, -7.5, 4, -3.5, MATS.canvasTent, 4);
  cone(4.6, 2.2, -7.5, 6.2, -3.5, MATS.canvasTent, 4, 8, Math.PI / 4);
  registerObstacle(-7.5, -3.5, 3.3, 2.8, 4, 9, { tier: 'HIGH', destructible: false });
  addParapetWall(-19.5, -11.5, -0.2, -11.5, 4, 2.0, false);
  addParapetWall(-19.5, 11.5, -2.5, 11.5, 4, 1.8, false);
  addSupplyCrateCluster(-8.5, 4, 7.2);
  addWaterfallRibbon(-10.5, 4.1, 12.2, 7.8, 3.0, 0);
  addBridge(0.8, 1.5, 10.2, 1.5, 4.05, 2.8, 'wood');
  addDeck(11, 22, 15.5, 4, 0, 1.4, true, MATS.flagstone);
  addCrystalCluster(14, 4, -6.5, 1.35, false);
  addCrystalCluster(15.2, 4, 6.8, 1.4, false);
  box(0.65, 0.18, 13.5, 14.8, 4, 0.2, MATS.waterChannel, 4, 0, false);
  addBrazier(0.2, 4, -1.2, true);
  addBrazier(0.2, 4, 4.2, true);

  finalizeRoom(
    [{ type: 'entrance', label: 'West Guardpost (+4m)', x: -18.5, y: 4, z: 1.5 }, { type: 'exit', label: 'East Cliff Crossing (+4m)', x: 19.6, y: 4, z: 1.5 }],
    [[-18.5, 4, 1.5], [-10, 4, 1.5], [0.8, 4.05, 1.5], [10.2, 4.05, 1.5], [19.6, 4, 1.5]]
  );
}

function buildRoom05CliffsideTemple(h, world) {
  const { MATS, chasmBase, addDeck, addArchway, addCrystalCluster, addBridge, addStairFlight, addGuardianStatue, cyl, box, addWaterfallRibbon, addBrazier, reg, finalizeRoom } = h;
  chasmBase(46);
  addDeck(14, 9.5, 0, 4, 15, 1.4, true, MATS.flagstone);
  addArchway(0, 4, 19.2, 0, 3.6, 4.0);
  addDeck(9.5, 11, -15, 4, 2, 1.4, true, MATS.sandstone);
  addDeck(9.5, 11, 15, 4, 2, 1.4, true, MATS.sandstone);
  addCrystalCluster(-16.5, 4, 2, 1.2, false);
  addCrystalCluster(16.5, 4, 2, 1.2, false);
  addDeck(6, 6, 0, 4, 2, 1.2, true, MATS.flagstone);
  addBridge(0, 10.4, 0, 4.8, 4.05, 3.0, 'stone');
  addBridge(-10.4, 2, -2.8, 2, 4.05, 2.8, 'stone');
  addBridge(2.8, 2, 10.4, 2, 4.05, 2.8, 'stone');

  addDeck(15, 13, 0, 8, -11, 1.5, true, MATS.sandstone);
  addStairFlight(0, 4, -0.8, 0, 8, -4.6, 3.8, 8);
  addGuardianStatue(-5.8, 8, -7.8, 0);
  addGuardianStatue(5.8, 8, -7.8, 0);
  for (const [px, pz] of [[-3.8, -14.9], [3.8, -14.9], [-3.8, -10.1], [3.8, -10.1]]) cyl(0.45, 0.5, 4.2, px, 8, pz, MATS.trim, 10, 12);
  box(9.2, 1.1, 6.2, 0, 12.2, -12.5, MATS.sandstone, 12);
  const rel = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), MATS.crystalCyan);
  rel.position.set(0, 10.2, -12.5);
  reg(rel, 12);
  world.animatedBeacons.push(rel);
  addWaterfallRibbon(-7.2, 8.1, -4.4, 11.4, 2.8, 0);
  addWaterfallRibbon(7.2, 8.1, -4.4, 11.4, 2.8, 0);
  addBrazier(-4.8, 4, 14.5, true);
  addBrazier(4.8, 4, 14.5, true);

  finalizeRoom(
    [{ type: 'entrance', label: 'South Colonnade (+4m)', x: 0, y: 4, z: 18.2 }, { type: 'exit', label: 'East Chapel (+4m)', x: 18.5, y: 4, z: 2 }],
    [[0, 4, 18.2], [0, 4.05, 7.6], [0, 4, 2], [7, 4.05, 2], [18.5, 4, 2]]
  );
}

function buildRoom06WatchtowerCitadel(h, world) {
  const { MATS, chasmBase, addDeck, addArchway, addParapetWall, addSupplyCrateCluster, addStairFlight, addBridge, cyl, registerDisc, registerObstacle, addWaterfallRibbon, addBrazier, reg, finalizeRoom } = h;
  chasmBase(46);
  addDeck(16, 9, 0, 0, 11.5, 1.2, true, MATS.flagstone);
  addArchway(0, 0, 15.6, 0, 3.4, 3.8);
  addParapetWall(-12.5, 15.6, -2.2, 15.6, 0, 1.8, true);
  addParapetWall(2.2, 15.6, 12.5, 15.6, 0, 1.8, true);
  addSupplyCrateCluster(-5.5, 0, 11.8);

  addDeck(6.5, 18, -11.5, 4, -1.5, 1.4, true, MATS.sandstone);
  addDeck(6.5, 18, 11.5, 4, -1.5, 1.4, true, MATS.sandstone);
  addStairFlight(-10.8, 0, 9.2, -10.8, 4, 5.5, 2.8, 8);
  addStairFlight(0, 0, 7.2, 0, 4, 3.0, 3.2, 8);
  addBridge(-8.2, -3.5, -3.5, -3.5, 4.05, 2.6, 'wood');
  addBridge(3.5, -3.5, 8.2, -3.5, 4.05, 2.6, 'wood');

  const baseOct = cyl(6.8, 7.4, 4.8, 0, -0.8, -3.5, MATS.sandstone, 8, 4);
  registerDisc(baseOct, 0, 4, -3.5, 6.5);
  cyl(4.0, 4.4, 8.2, 0, 4, -3.5, MATS.wall, 8, 8);
  registerObstacle(0, -3.5, 4.2, 4.2, 4, 16, { shape: 'circle', tier: 'HIGH', destructible: false });
  cyl(4.6, 4.2, 4.0, 0, 12.2, -3.5, MATS.trim, 8, 12);
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), MATS.crystalCyan);
  beacon.position.set(0, 17.8, -3.5);
  reg(beacon, 12);
  world.animatedBeacons.push(beacon);
  addWaterfallRibbon(-12.5, 4.1, 14.5, 7.8, 2.8, 0);
  addWaterfallRibbon(12.5, 4.1, 14.5, 7.8, 2.8, 0);
  addBrazier(-3.6, 0, 9.2, true);
  addBrazier(3.6, 0, 9.2, true);

  finalizeRoom(
    [{ type: 'entrance', label: 'South Gate (+0m)', x: 0, y: 0, z: 14.5 }, { type: 'exit', label: 'East Cliff Exit (+4m)', x: 13.5, y: 4, z: -3.5 }],
    [[0, 0, 14.5], [0, 4, 2.2], [5.5, 4, -3.5], [13.5, 4, -3.5]]
  );
}

function buildRoom07AqueductPumpingStation(h, world) {
  const { MATS, chasmBase, addDeck, addStairFlight, addArchway, box, addWaterfallRibbon, cyl, registerObstacle, addBridge, addBrazier, reg, finalizeRoom } = h;
  chasmBase(44);
  addDeck(16, 22, -11.5, 4, 1, 1.4, true, MATS.sandstone);
  addDeck(8.5, 18, 8.2, 4, 1, 1.4, true, MATS.flagstone);
  addDeck(4.8, 5.2, 7.8, 6, -5.2, 2.0, false, MATS.trim);
  addStairFlight(7.8, 4, -1, 7.8, 6, -2.6, 2.2, 5);
  addDeck(6.5, 13, 19.2, 4, 4.5, 1.4, true, MATS.sandstone);
  addArchway(21.4, 4, 2, Math.PI / 2, 3.0, 3.4);

  box(19.5, 0.75, 3.2, -9.75, 11, -2.2, MATS.wall, 12);
  box(19.8, 0.42, 2.2, -9.6, 11.8, -2.2, MATS.waterChannel, 12, 0, false);
  for (const px of [-17.2, -12.6, -8.0, -3.4]) box(1.5, 7.2, 2.9, px, 4, -2.2, MATS.wall, 8);
  addWaterfallRibbon(0.25, 12.1, -2.2, 5.2, 2.1, 0);
  addWaterfallRibbon(1.2, 4.2, 1.8, 7.8, 3.2, 0);
  addWaterfallRibbon(-12.2, 4.1, 12.2, 7.8, 3.0, 0);

  const wheel = new THREE.Group();
  wheel.position.set(0.3, 6.8, -2.2);
  for (const rz of [-1.05, 1.05]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.28, 10, 26), MATS.wood);
    rim.position.z = rz;
    wheel.add(rim);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const sp = new THREE.Mesh(h.boxG, MATS.woodDark);
    sp.scale.set(0.24, 7.4, 0.24);
    sp.rotation.z = a;
    wheel.add(sp);
  }
  reg(wheel, 8);
  world.animatedWheels.push(wheel);

  for (const [tx, tz, r] of [[-9.5, -7.8, 1.4], [-6.2, -7.6, 1.3], [8.8, -0.5, 1.15], [8.8, 2.8, 1.15]]) {
    cyl(r, r, 2.6, tx, 4, tz, MATS.brass, 14, 8);
    registerObstacle(tx, tz, r + 0.2, r + 0.2, 4, 8, { tier: 'HIGH', destructible: false });
  }

  addBridge(-3.6, 5.8, 4.2, 5.8, 4.05, 2.8, 'wood');
  addBridge(-3.6, 1.4, 4.2, 1.4, 4.05, 2.4, 'wood', { isFragile: true });
  addBridge(12.2, 4.8, 16.4, 4.8, 4.05, 2.6, 'wood');
  addBrazier(-4.4, 4, 7.6, true);
  addBrazier(5.2, 4, 7.6, true);

  finalizeRoom(
    [{ type: 'entrance', label: 'East Entry Tunnel (+4m)', x: 20.4, y: 4, z: 2.0 }, { type: 'exit', label: 'East Exit Platform (+4m)', x: 19.5, y: 4, z: 8.6 }],
    [[20.4, 4, 2.0], [17.5, 4, 4.8], [8, 4, 5.8], [-5, 4, 5.8], [8, 4, 1.4], [19.5, 4, 8.6]]
  );
}

function buildRoom08VeridianHaven(h, world) {
  const { MATS, addTacticalGridRuler, addDeck, cyl, box, cone, addParapetWall, addArchway, registerDisc, registerObstacle, reg, finalizeRoom } = h;
  addTacticalGridRuler(120, -0.05);
  // Outer sunlit meadow horizon beyond perimeter walls
  box(340, 0.4, 340, 0, -0.72, 0, MATS.grass, 0, 0, false);

  // Full 116x116 town courtyard (grass + cobblestone cross avenues + fountain plaza ALL walkable)
  addDeck(116, 116, 0, 0, 0, 1.6, false, MATS.grass, true);
  addDeck(114, 10, 0, 0.08, 0, 0.16, false, MATS.cobble, true);
  addDeck(10, 114, 0, 0.11, 0, 0.16, false, MATS.cobble, true);
  const plaza = cyl(24, 24, 0.22, 0, -0.06, 0, MATS.cobble, 36, 0);
  registerDisc(plaza, 0, 0.16, 0, 23.5);

  // Central Fountain
  cyl(4.6, 5.0, 1.1, 0, 0.2, 0, MATS.trim, 20, 0);
  cyl(4.0, 4.0, 0.9, 0, 0.4, 0, MATS.waterChannel, 20, 0);
  cyl(0.65, 0.9, 2.8, 0, 0.5, 0, MATS.trim, 10, 0);
  registerObstacle(0, 0, 5.2, 5.2, 0, 5, { shape: 'circle', tier: 'HIGH', destructible: false });

  function townHouse(x, z, w, d, height, ry, rMat) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    const b = new THREE.Mesh(h.boxG, MATS.plaster);
    b.scale.set(w, height, d);
    b.position.y = height / 2;
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
    const trim = new THREE.Mesh(h.boxG, MATS.woodDark);
    trim.scale.set(w + 0.25, 0.35, d + 0.25);
    trim.position.y = height * 0.55;
    g.add(trim);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, height * 0.65, 4), rMat || MATS.terracotta);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = height + height * 0.32;
    roof.castShadow = true;
    g.add(roof);
    reg(g, 0);
    registerObstacle(x, z, w * 0.54, d * 0.54, 0, height + 4, { tier: 'HIGH', destructible: false, mesh: g });
  }

  // Hunters' Guild Hall & Blacksmith Forge
  townHouse(18, -32, 18, 12, 9, 0, MATS.roof2);
  townHouse(36, -14, 12, 9, 6, -0.25, MATS.roof2);
  const forgeFire = cone(0.8, 1.5, 31, 0.3, -9, MATS.flame, 7, 0);
  world.animatedFlames.push(forgeFire);
  world.addLightAnchor(31, 2.4, -9, 0xfb923c, 1.6, 20);

  // Market Stalls around Plaza
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.35;
    const sx = Math.cos(a) * 18.5;
    const sz = Math.sin(a) * 18.5;
    box(3.8, 1.1, 1.8, sx, 0.2, sz, MATS.wood, 0, -a + Math.PI / 2);
    box(4.2, 0.25, 2.6, sx, 3.0, sz, MATS.awnings[i % 5], 0, -a + Math.PI / 2);
    registerObstacle(sx, sz, 2.2, 2.2, 0, 4, { tier: 'HIGH', destructible: false });
  }

  // Surrounding Half-Timbered Houses & West Training Yard Sparring Dummies
  const houseCoords = [
    [-24, -26, 10, 8, 6], [-42, -24, 11, 9, 6.5], [-26, 26, 10, 8, 5.5], [-44, 24, 11, 9, 6],
    [24, 26, 10, 8, 6], [42, 24, 11, 8, 6.5], [-26, -44, 10, 8, 5.5], [38, -38, 10, 9, 6]
  ];
  houseCoords.forEach(([hx, hz, hw, hd, hh], i) => townHouse(hx, hz, hw, hd, hh, (i % 4) * 0.3, i % 2 ? MATS.terracotta : MATS.roof2));

  // Training Yard Sparring Dummies (-24, -14 neighborhood)
  for (const dz of [-16.5, -11.5]) {
    cyl(0.24, 0.28, 1.9, -27.5, 0, dz, MATS.woodDark, 8, 0);
    box(1.45, 0.24, 0.24, -27.5, 1.35, dz, MATS.wood, 0);
    registerObstacle(-27.5, dz, 0.7, 0.7, 0, 2.2, { tier: 'LOW', destructible: false });
  }

  // Perimeter trees
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const rr = 46 + (i % 3) * 4.5;
    const tx = Math.cos(a) * rr;
    const tz = Math.sin(a) * rr;
    if (Math.abs(tx) < 8 || Math.abs(tz) < 8) continue;
    cyl(0.45, 0.65, 3.6, tx, 0, tz, MATS.woodDark, 6, 0);
    cone(3.2, 6.8, tx, 3.0, tz, i % 2 ? MATS.foliage : MATS.foliage2, 7, 0);
    registerObstacle(tx, tz, 0.8, 0.8, 0, 5, { shape: 'circle', tier: 'HIGH', destructible: false });
  }

  // Perimeter Curtain Walls & Four Cardinal Gates
  addParapetWall(-58, -58, -6, -58, 0, 4.5, true); addParapetWall(6, -58, 58, -58, 0, 4.5, true);
  addParapetWall(-58, 58, -6, 58, 0, 4.5, true); addParapetWall(6, 58, 58, 58, 0, 4.5, true);
  addParapetWall(-58, -58, -58, -6, 0, 4.5, true); addParapetWall(-58, 6, -58, 58, 0, 4.5, true);
  addParapetWall(58, -58, 58, -6, 0, 4.5, true); addParapetWall(58, 6, 58, 58, 0, 4.5, true);
  addArchway(0, 0, 58, 0, 6.5, 6.5);
  addArchway(0, 0, -58, 0, 6.5, 6.5);

  finalizeRoom(
    [{ type: 'entrance', label: 'South Town Gate (+0m)', x: 0, y: 0.2, z: 54 }, { type: 'exit', label: 'North Town Gate (+0m)', x: 0, y: 0.2, z: -54 }],
    [[0, 0.2, 54], [0, 0.2, 16], [8, 0.2, 0], [0, 0.2, -16], [0, 0.2, -54]],
    3.5
  );
}

function buildRoom09Relay(h, world) {
  const { MATS, chasmBase, addDeck, box, cone, beam, registerObstacle, reg, addBridge, addSupplyCrateCluster, addWaterfallRibbon, addBrazier, finalizeRoom } = h;
  chasmBase(46);
  addDeck(22, 26, -11, 4, 0, 1.4, true, MATS.sandstone);
  addDeck(12, 20, 15, 4, -2, 1.4, true, MATS.flagstone);
  box(9, 5, 8, -15, 4, -6, MATS.wall, 8);
  cone(7.2, 3.4, -15, 9, -6, MATS.wood, 4, 8, Math.PI / 4);
  registerObstacle(-15, -6, 4.8, 4.3, 4, 12, { tier: 'HIGH', destructible: false });

  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(-10.2, 6.8, -6 + s * 2.2);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.7, 14), MATS.brass);
    c.rotation.x = Math.PI / 2;
    g.add(c);
    reg(g, 8);
    world.animatedWheels.push(g);
  }
  const pylon = (x, z, hp) => {
    for (const [dx, dz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) beam(x + dx, 4, z + dz, x, 4 + hp, z, 0.13, MATS.iron, 8);
    registerObstacle(x, z, 1.6, 1.6, 4, 4 + hp, { tier: 'HIGH', destructible: false });
  };
  pylon(-3, 10, 10);
  pylon(16, -6, 14);
  const A = new THREE.Vector3(-3, 14, 10);
  const B = new THREE.Vector3(16, 18, -6);
  for (const o of [-0.5, 0.5]) beam(A.x, A.y, A.z + o, B.x, B.y, B.z + o, 0.09, MATS.iron, 12);
  const car = new THREE.Group();
  const cab = new THREE.Mesh(h.boxG, MATS.copper);
  cab.scale.set(2.6, 2.1, 2.2);
  cab.position.y = -2.4;
  car.add(cab);
  const hang = new THREE.Mesh(h.boxG, MATS.iron);
  hang.scale.set(0.15, 1.3, 0.15);
  hang.position.y = -0.7;
  car.add(hang);
  reg(car, 12);
  world.animatedFns.push((t) => { car.position.lerpVectors(A, B, 0.5 + 0.4 * Math.sin(t * 0.35)); });

  addBridge(0, 6, 9, 6, 4.05, 4, 'wood');
  addSupplyCrateCluster(-3, 4, 0);
  addSupplyCrateCluster(18, 4, 6);
  addWaterfallRibbon(-6, 4, 13.2, 8, 3, 0);
  addBrazier(0.8, 4, 3.5, true);

  finalizeRoom(
    [{ type: 'entrance', label: 'West Relay Gate (+4m)', x: -20.5, y: 4, z: 2 }, { type: 'exit', label: 'East Boarding Exit (+4m)', x: 19.5, y: 4, z: 6 }],
    [[-20.5, 4, 2], [-8, 4, 4], [0.5, 4.05, 6], [9, 4.05, 6], [19.5, 4, 6]]
  );
}

function buildRoom10Observatory(h, world) {
  const { MATS, chasmBase, registerDisc, registerObstacle, cyl, beam, addDeck, addStairFlight, addWaterfallRibbon, reg, finalizeRoom } = h;
  chasmBase(62);
  const prof = [[7, -3], [7, 4], [9, 4], [9, 4.9], [11, 4.9], [11, 5.8], [13, 5.8], [13, 6.7], [15, 6.7], [15, 7.6], [20, 7.6], [20, -1]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), MATS.sandstone);
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  reg(bowl, 4);
  registerDisc(bowl, 0, 7.6, 0, 19.4);
  registerObstacle(0, 0, 14.2, 14.2, 4, 9, { shape: 'circle', tier: 'HIGH', destructible: false });

  const core = new THREE.Mesh(new THREE.SphereGeometry(1.5, 18, 14), MATS.crystalCyan);
  core.position.y = 2.5;
  reg(core, 4);
  for (let i = 0; i < 3; i++) {
    const r = [3, 4.3, 5.5][i];
    const g = new THREE.Group();
    g.position.y = 2.5;
    g.rotation.x = 0.5 + i * 0.5;
    g.rotation.y = i;
    const inner = new THREE.Group();
    inner.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.1, 6, 40), MATS.brass));
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), MATS.gold);
    orb.position.x = r;
    inner.add(orb);
    g.add(inner);
    reg(g, 4);
    world.animatedWheels.push(inner);
  }

  cyl(2.9, 2.9, 3, -3, 7.6, 17.3, MATS.plaster, 16, 8);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), MATS.brass);
  dome.position.set(-3, 10.6, 17.3);
  reg(dome, 8);
  beam(-3.6, 11.4, 17.6, 1.4, 14.2, 21.5, 0.5, MATS.gold, 12);
  registerObstacle(-3, 17.3, 3.2, 3.2, 7, 14, { shape: 'circle', tier: 'HIGH', destructible: false });

  addDeck(10, 9, -25, 4, 0, 1.4, true, MATS.sandstone);
  addStairFlight(-20.2, 4, 0, -17.5, 7.6, 0, 3.4, 8);
  addDeck(10, 9, 25, 7.6, 0, 1.4, true, MATS.sandstone);
  addWaterfallRibbon(-10, -1, 19.8, 7, 3, 0);

  finalizeRoom(
    [{ type: 'entrance', label: 'West Deck (+4m)', x: -28.5, y: 4, z: 0 }, { type: 'exit', label: 'East Terrace (+8m)', x: 27, y: 7.6, z: 0 }],
    [[-28.5, 4, 0], [-20.2, 4, 0], [-17.5, 7.6, 0], [0, 7.6, -17.2], [17.5, 7.6, 0], [27, 7.6, 0]]
  );
}

function buildCliffVariant(h, v) {
  const { MATS, chasmBase, addDeck, addStairFlight, reg, addParapetWall, addArchway, box, registerObstacle, addBridge, addBrazier, finalizeRoom } = h;
  chasmBase(46);
  addDeck(8, 16, 0, 4, 17, 1.2, true, MATS.flagstone);
  addStairFlight(0, 4, 9, 0, 8, 3.4, 4.4, 8);
  addDeck(22, 20, 0, 8, -7, 1.6, true, MATS.flagstone);
  for (const r of [4.5, 2.6]) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.16, 6, 36), MATS.gold);
    t.rotation.x = Math.PI / 2;
    t.position.set(0, 8.08, -7);
    reg(t, 8);
  }
  if (v === 'fort') {
    addParapetWall(-11, -17, -2, -17, 8, 4, false);
    addParapetWall(2, -17, 11, -17, 8, 4, false);
    addParapetWall(-11, -17, -11, -5, 8, 3, false);
    addParapetWall(11, -17, 11, -5, 8, 3, false);
    addArchway(0, 8, -16.8, 0, 3, 3.4);
    for (const x of [-7, 7]) box(0.2, 2.6, 1.6, x, 10.2, -16.6, MATS.banner, 8, 0, false);
  } else if (v === 'open') {
    for (const x of [-10, 10]) {
      for (const z of [-15, -9, -3]) {
        const m = box(1.2, 3.4, 1.2, x, 8, z, MATS.wall, 8);
        registerObstacle(x, z, 0.8, 0.8, 8, 12, { tier: 'HIGH', destructible: false, mesh: m });
      }
    }
  } else {
    addDeck(10, 8, 0, 12, -12.5, 1.4, true, MATS.flagstone);
    addStairFlight(0, 8, -0.5, 0, 12, -8.5, 3.4, 8);
    addDeck(8, 8, 22, 8, -7, 1.4, true, MATS.flagstone);
    addBridge(11, -7, 18, -7, 8.05, 3, 'stone');
  }
  [[-10, 2], [10, 2], [-10, -16], [10, -16]].forEach(([x, z], i) => addBrazier(x, 8, z, i === 0));
  const exitZ = v === 'multi' ? -12.5 : -15.5;
  finalizeRoom(
    [{ type: 'entrance', label: 'South Causeway (+4m)', x: 0, y: 4, z: 23 }, { type: 'exit', label: v === 'multi' ? 'North Tier (+12m)' : 'North Gate (+8m)', x: 0, y: v === 'multi' ? 12 : 8, z: exitZ }],
    v === 'multi' ? [[0, 4, 23], [0, 4, 9], [0, 8, 3.4], [0, 8, -0.5], [0, 12, -8.5], [0, 12, -12.5]] : [[0, 4, 23], [0, 4, 9], [0, 8, 3.4], [0, 8, exitZ]]
  );
}

function buildTotemVariant(h, world, v) {
  const { MATS, chasmBase, cyl, registerDisc, cone, registerObstacle, box, addDeck, addBridge, finalizeRoom } = h;
  chasmBase(46);
  const peak = (x, z, r) => {
    cyl(r * 0.72, r, 7.4, x, -3.4, z, MATS.cliff, 9, 0);
    const top = cyl(r * 0.92, r * 0.92, 0.6, x, 3.4, z, MATS.sandstone, 18, 4);
    registerDisc(top, x, 4, z, r * 0.88);
  };
  const tent = (x, z, ry, s = 1) => {
    const m = cone(2.4 * s, 2.5 * s, x, 4, z, MATS.canvasTent, 4, 4, ry + Math.PI / 4);
    registerObstacle(x, z, 1.7 * s, 1.7 * s, 4, 7, { tier: 'HIGH', destructible: false, mesh: m });
  };
  const campfire = (x, z) => {
    const f = cone(0.55, 1.4, x, 4.2, z, MATS.flame, 7, 4);
    world.animatedFlames.push(f);
    world.addLightAnchor(x, 5.4, z, 0xfb923c, 1.35, 16);
    registerObstacle(x, z, 0.8, 0.8, 4, 6, { tier: 'LOW', destructible: false, mesh: f });
  };
  const totem = (x, z) => {
    for (let i = 0; i < 5; i++) box(1.7, 1.5, 1.7, x, 4 + i * 1.5, z, i % 2 ? MATS.woodDark : MATS.wood, 4);
    box(7, 0.6, 0.7, x, 10.6, z, MATS.wood, 8);
    box(2.2, 1, 2.2, x, 11.2, z, MATS.gold, 8);
    registerObstacle(x, z, 1.2, 1.2, 4, 12, { tier: 'HIGH', destructible: false });
  };

  if (v === 'spire') {
    for (const [x, z] of [[0, 12], [-12, -4], [10, -8]]) peak(x, z, 5.4);
    addDeck(8, 8, 0, 4, 22, 1.2, true, MATS.flagstone);
    addBridge(0, 17.5, 0, 18, 4.05, 2.6, 'wood');
    addBridge(-3, 8, -9, 0, 4.05, 2.6, 'wood');
    addBridge(2.2, 7.5, 7.8, -3.5, 4.05, 2.6, 'wood');
    addDeck(7, 7, 13, 4, -17, 1.2, true, MATS.flagstone);
    addBridge(10, -12.5, 12, -14, 4.05, 2.4, 'wood');
    tent(-12, -4, 1, 0.85);
    campfire(-10, -2);
    finalizeRoom(
      [{ type: 'entrance', label: 'South Approach (+4m)', x: 0, y: 4, z: 23 }, { type: 'exit', label: 'NE Ledge (+4m)', x: 13, y: 4, z: -18 }],
      [[0, 4, 23], [0, 4, 12], [2.2, 4.05, 7.5], [7.8, 4.05, -3.5], [10, 4, -8], [13, 4, -18]]
    );
    return;
  }

  peak(0, 0, 9);
  addDeck(8, 8, 0, 4, 22, 1.2, true, MATS.flagstone);
  addBridge(0, 9, 0, 18, 4.05, 2.8, 'wood');
  addDeck(8, 8, 0, 4, -22, 1.2, true, MATS.flagstone);
  addBridge(0, -9, 0, -18, 4.05, 2.8, 'wood');
  if (v === 'totem') { totem(-3.5, -2); tent(4, -3, 0.5); campfire(-2, 3.5); }
  if (v === 'rest') { tent(-4, -2, 0.4, 1.1); tent(4.5, -3, -0.3, 1.0); campfire(0, -1); }
  if (v === 'sentinel') {
    totem(0, -1);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + 0.3;
      const sx = Math.cos(a) * 6;
      const sz = Math.sin(a) * 6 - 1;
      const m = box(1, 2.8, 0.8, sx, 4, sz, MATS.darkStone, 4, -a);
      registerObstacle(sx, sz, 0.65, 0.65, 4, 7, { tier: 'HIGH', destructible: false, mesh: m });
    }
  }
  finalizeRoom(
    [{ type: 'entrance', label: 'South Approach (+4m)', x: 0, y: 4, z: 23 }, { type: 'exit', label: 'North Ledge (+4m)', x: 0, y: 4, z: -23 }],
    [[0, 4, 23], [0, 4.05, 14], [3, 4, 0], [0, 4.05, -14], [0, 4, -23]]
  );
}

function buildTrapVariant(h, world, type) {
  const { MATS, chasmBase, addDeck, addParapetWall, addArchway, addBrazier, box, cone, reg, registerObstacle, finalizeRoom } = h;
  chasmBase(46);
  addDeck(16, 10, 0, 4, 17, 1.2, true, MATS.flagstone);
  addDeck(16, 10, 0, 4, -17, 1.2, true, MATS.flagstone);
  addParapetWall(-8, -22, -8, 22, 4, 3, false);
  addParapetWall(8, -22, 8, 22, 4, 3, false);
  addArchway(0, 4, 22.4, 0, 3.6, 4);
  addArchway(0, 4, -22.4, 0, 3.6, 4);
  [[-7, 14], [7, 14], [-7, -14], [7, -14]].forEach(([x, z], i) => addBrazier(x, 4, z, i === 0));
  let path = [[0, 4, 20], [0, 4, -20]];
  const strip = () => addDeck(16, 24, 0, 4, 0, 1.2, true, MATS.flagstone);

  if (type === 'arrow') {
    strip();
    box(2, 0.1, 2, 0, 4, 6, MATS.gold, 4, 0.78, false);
    for (const z of [-9, -4, 1]) box(13, 0.08, 0.08, 0, 5.8, z, MATS.flame, 4, 0, false);
  } else if (type === 'spike') {
    addDeck(3, 24, -6.5, 4, 0, 1.2, true, MATS.flagstone);
    addDeck(3, 24, 6.5, 4, 0, 1.2, true, MATS.flagstone);
    box(10, 1, 24, 0, -3, 0, MATS.iron, 0);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) cone(0.3, 2.6, -3.6 + i * 1.8, -2, -9.5 + j * 2.3, MATS.trim, 5, 0);
    path = [[0, 4, 20], [-6.5, 4, 10], [-6.5, 4, -10], [0, 4, -20]];
  } else if (type === 'fire') {
    strip();
    for (const r of [4, 2.2]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.14, 6, 36), MATS.flame);
      t.rotation.x = Math.PI / 2;
      t.position.set(0, 4.1, 0);
      reg(t, 4);
    }
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), MATS.flame);
      reg(b, 4);
      world.animatedFns.push((t) => {
        const p = (t * 0.35 + i * 0.25) % 1;
        b.position.set(-7 + 14 * p * (i % 2 ? 1 : -1) * -1, 5 + Math.sin(p * Math.PI) * 5, -8 + i * 5);
      });
    }
  } else if (type === 'gas') {
    strip();
    box(15, 3.4, 24, 0, 4, 0, MATS.gasCloud, 4, 0, false);
    for (const [x, z] of [[-4, -8], [4, -8], [-4, 0], [4, 0], [-4, 8], [4, 8]]) {
      const m = box(1.6, 3, 1.6, x, 4, z, MATS.darkStone, 4);
      registerObstacle(x, z, 1.0, 1.0, 4, 7, { tier: 'HIGH', destructible: false, mesh: m });
    }
  } else if (type === 'collapse') {
    addDeck(3, 24, -6.5, 4, 0, 1.2, true, MATS.flagstone);
    addDeck(3, 24, 6.5, 4, 0, 1.2, true, MATS.flagstone);
    box(10, 0.3, 24, 0, -1.5, 0, MATS.lavaGlow, 0, 0, false);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 10; j++) if ((i + j) % 2 === 0) box(1.8, 1.2, 1.8, -4 + i * 2, 2.8, -9 + j * 2, MATS.darkStone, 4);
    path = [[0, 4, 20], [-6.5, 4, 10], [-6.5, 4, -10], [0, 4, -20]];
  } else {
    strip();
    for (const [i, z] of [-9, -4.5, 0, 4.5, 9].entries()) {
      const side = i % 2 ? 1 : -1;
      const g = new THREE.Group();
      g.position.set(side * 7.4, 5.2, z);
      const bl = new THREE.Mesh(h.boxG, MATS.trim);
      bl.scale.set(5.4, 0.5, 0.2);
      bl.position.x = -side * 2.7;
      g.add(bl);
      reg(g, 4);
      world.animatedFns.push((t) => { g.rotation.y = Math.sin(t * 1.6 + i) * 0.5; });
    }
  }

  finalizeRoom(
    [{ type: 'entrance', label: 'South Archway (+4m)', x: 0, y: 4, z: 20 }, { type: 'exit', label: 'North Archway (+4m)', x: 0, y: 4, z: -20 }],
    path
  );
}

function buildRoom24Forge(h, world) {
  const { MATS, chasmBase, addDeck, addBridge, addStairFlight, cyl, registerObstacle, cone, addCrystalCluster, addSupplyCrateCluster, addBrazier, finalizeRoom } = h;
  chasmBase(46);
  addDeck(18, 14, 0, 4, -14, 1.4, true, MATS.sandstone);
  addDeck(11, 11, -17, 4, 0, 1.4, true, MATS.sandstone);
  addDeck(11, 11, 17, 4, 0, 1.4, true, MATS.sandstone);
  addDeck(8, 8, 0, 4, 0, 1.4, true, MATS.flagstone);
  addDeck(18, 12, 0, 0, 16, 1.4, true, MATS.flagstone);
  addBridge(-11.5, 0, -4, 0, 4.05, 3, 'stone');
  addBridge(4, 0, 11.5, 0, 4.05, 3, 'stone');
  addBridge(0, -4, 0, -7, 4.05, 3, 'stone');
  addStairFlight(0, 4, 4.2, 0, 0, 10, 4, 6);
  cyl(3, 3.6, 6, 0, 4, -15, MATS.iron, 16, 8);
  registerObstacle(0, -15, 3.6, 3.6, 4, 11, { shape: 'circle', tier: 'HIGH', destructible: false });
  cyl(0.8, 1, 10, -5, 4, -18, MATS.darkStone, 8, 8);
  cyl(0.8, 1, 10, 5, 4, -18, MATS.darkStone, 8, 8);
  const fCone = cone(0.9, 1.8, 0, 4.2, -11.3, MATS.flame, 7, 4);
  world.animatedFlames.push(fCone);
  addCrystalCluster(-20, 4, 0, 1.2, false);
  addSupplyCrateCluster(-18, 4, 3);
  addBrazier(-5, 0, 13, true);
  addBrazier(5, 0, 13, false);

  finalizeRoom(
    [{ type: 'entrance', label: 'Entry Workshop (+0m)', x: 0, y: 0, z: 20 }, { type: 'exit', label: 'Output Storehouse (+4m)', x: -18, y: 4, z: 0 }],
    [[0, 0, 20], [0, 0, 10], [0, 4, 4.2], [0, 4, 0], [-18, 4, 0]]
  );
}

function buildRoom25FloatingIsles(h) {
  const { MATS, chasmBase, cyl, registerDisc, reg, addBridge, addStairFlight, addBrazier, finalizeRoom } = h;
  chasmBase(46);
  const isle = (x, y, z, r) => {
    const top = cyl(r, r, 1, x, y - 1, z, MATS.flagstone, 18, y);
    registerDisc(top, x, y, z, r - 0.5);
    const m = new THREE.Mesh(new THREE.ConeGeometry(r * 0.95, r * 1.5, 9), MATS.cliff);
    m.rotation.x = Math.PI;
    m.position.set(x, y - 1 - r * 0.75, z);
    reg(m, y);
  };
  isle(-16, 8, -6, 7);
  isle(0, 8, -14, 8);
  isle(17, 8, -5, 7);
  isle(2, 4, 4, 6);
  isle(-14, 0, 14, 7);
  isle(14, 0, 12, 7);
  addBridge(-10, -9, -6, -11, 8.05, 2.8, 'glow');
  addBridge(6, -11, 11, -8, 8.05, 2.8, 'glow');
  addStairFlight(0, 8, -6.2, 2, 4, -2.2, 3, 8);
  addStairFlight(-4, 4, 6, -9, 0, 10, 3, 6);
  addStairFlight(6, 4, 6.2, 10.2, 0, 9.8, 3, 6);
  cyl(3, 3, 0.25, -14, 0, 14, MATS.acidGreen, 18, 0);
  cyl(3, 3, 0.25, 14, 0, 12, MATS.acidGreen, 18, 0);
  addBrazier(-16, 8, -2, true);
  addBrazier(17, 8, -1, false);

  finalizeRoom(
    [{ type: 'entrance', label: 'West Isle (+8m)', x: -19, y: 8, z: -6 }, { type: 'exit', label: 'East Isle (+8m)', x: 20, y: 8, z: -5 }],
    [[-19, 8, -6], [-16, 8, -6], [0, 8, -14], [17, 8, -5], [20, 8, -5]]
  );
}

function buildRoom26BridgeVault(h, world) {
  const { MATS, chasmBase, addDeck, addBridge, addArchway, box, addStairFlight, addBrazier, finalizeRoom } = h;
  chasmBase(50);
  addDeck(14, 10, 0, 8, -18, 1.6, true, MATS.darkStone);
  addDeck(14, 10, 0, 8, 18, 1.6, true, MATS.darkStone);
  addDeck(12, 10, -18, 8, 0, 1.6, true, MATS.darkStone);
  addDeck(12, 10, 18, 8, 0, 1.6, true, MATS.darkStone);
  addDeck(8, 8, 0, 8, 0, 1.6, true, MATS.flagstone);
  addBridge(0, -4, 0, -13, 8.05, 3.4, 'stone');
  addBridge(0, 4, 0, 13, 8.05, 3.4, 'stone');
  addBridge(-4, 0, -12, 0, 8.05, 3.4, 'stone');
  addBridge(4, 0, 12, 0, 8.05, 3.4, 'stone');
  addArchway(0, 8, -22.6, 0, 4, 5);
  const rift = box(4, 5.5, 0.2, 0, 8, -23.2, MATS.riftViolet, 8, 0, false);
  world.animatedRiftVeins.push(rift);
  for (const s of [-1, 1]) {
    addDeck(8, 6, s * 18, 12, -11, 1.4, true, MATS.darkStone);
    addStairFlight(s * 18, 8, -5, s * 18, 12, -8, 3.4, 8);
  }
  addBrazier(-8, 8, 18, true);
  addBrazier(8, 8, 18, false);

  finalizeRoom(
    [{ type: 'entrance', label: 'South Landing (+8m)', x: 0, y: 8, z: 21 }, { type: 'exit', label: 'North Rift Arch (+8m)', x: 0, y: 8, z: -21 }],
    [[0, 8, 21], [0, 8, 0], [0, 8, -21]]
  );
}

function buildRoom27StairPlatform(h, world) {
  const { MATS, chasmBase, addDeck, addStairFlight, beam, addSupplyCrateCluster, addCrystalCluster, addBrazier, finalizeRoom } = h;
  chasmBase(46);
  addDeck(30, 30, 0, 4, 0, 1.4, true, MATS.darkStone);
  addDeck(14, 12, 8, 8, -8, 1.2, false, MATS.flagstone);
  addStairFlight(4, 4, 6, 4, 8, -2, 4, 10);
  for (const o of [-0.5, 0.5]) beam(14.2 + o, 4, -2.3, 14.2 + o, 8.2, -2.3, 0.07, MATS.iron, 4);
  for (let i = 0; i < 6; i++) beam(13.7, 4.5 + i * 0.65, -2.3, 14.7, 4.5 + i * 0.65, -2.3, 0.05, MATS.iron, 4);
  world.stairs.push({ x1: 14.2, y1: 4, z1: -1.4, x2: 14.2, y2: 8, z2: -2.8, width: 1.4, roomId: world.rooms.length });
  addSupplyCrateCluster(-8, 4, 8);
  addCrystalCluster(-12, 4, -10, 1.1, true);
  addBrazier(-4, 4, 12, true);
  addBrazier(11, 8, -12, false);

  finalizeRoom(
    [{ type: 'entrance', label: 'SW Landing (+4m)', x: -12, y: 4, z: 10 }, { type: 'exit', label: 'Raised Platform (+8m)', x: 10, y: 8, z: -9 }],
    [[-12, 4, 10], [4, 4, 6], [4, 8, -2], [10, 8, -9]]
  );
}

function buildRoom28LavaSpire(h, world, ctx) {
  const { MATS, addTacticalGridRuler, box, addDeck, reg, registerObstacle, addBridge, addBrazier, finalizeRoom } = h;
  addTacticalGridRuler(48, -3.5);
  box(ctx.isStamp ? 38 : 48, 1, ctx.isStamp ? 38 : 48, 0, -4.5, 0, MATS.lavaGlow, 0, 0, false);
  addDeck(14, 14, 0, 6, 0, 1.6, true, MATS.darkStone);
  const mono = new THREE.Mesh(new THREE.OctahedronGeometry(1.7, 0), MATS.crystalCyan);
  mono.position.set(0, 9.2, 0);
  reg(mono, 8);
  world.animatedBeacons.push(mono);
  registerObstacle(0, 0, 2.2, 2.2, 6, 12, { shape: 'circle', tier: 'HIGH', destructible: false, mesh: mono });
  for (const [bx, bz] of [[-19, 0], [19, 0], [0, 19], [0, -19]]) addDeck(10, 10, bx, 6, bz, 1.4, true, MATS.sandstone);
  addBridge(-14, 0, -7, 0, 6.05, 3.0, 'stone');
  addBridge(7, 0, 14, 0, 6.05, 3.0, 'stone');
  addBridge(0, 7, 0, 14, 6.05, 3.0, 'stone');
  addBridge(0, -14, 0, -7, 6.05, 3.0, 'stone');
  addBrazier(-5, 6, 5, true);
  addBrazier(5, 6, -5, true);

  finalizeRoom(
    [{ type: 'entrance', label: 'South Bastion (+6m)', x: 0, y: 6, z: 22 }, { type: 'exit', label: 'North Bastion (+6m)', x: 0, y: 6, z: -22 }],
    [[0, 6, 22], [0, 6, 5], [4, 6, 0], [0, 6, -5], [0, 6, -22]]
  );
}

function buildRoom29BotanicalConservatory(h) {
  const { MATS, chasmBase, addDeck, addBridge, reg, cyl, registerObstacle, box, addWaterfallRibbon, addCrystalCluster, finalizeRoom } = h;
  chasmBase(48);
  addDeck(18, 22, -10, 4, 0, 1.4, true, MATS.sandstone);
  addDeck(16, 22, 12, 4, 0, 1.4, true, MATS.flagstone);
  addBridge(-1, -4, 4, -4, 4.05, 3.0, 'stone');
  addBridge(-1, 5, 4, 5, 4.05, 3.0, 'wood', { isFragile: true });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7.2, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), MATS.glassDome);
  dome.position.set(-10, 4.1, 0);
  reg(dome, 8);
  cyl(0.85, 1.35, 7.5, 4.5, 4, 0, MATS.woodDark, 10, 8);
  const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(4.2, 1), MATS.foliageAether);
  canopy.position.set(4.5, 11.8, 0);
  reg(canopy, 12);
  registerObstacle(4.5, 0, 1.6, 1.6, 4, 12, { shape: 'circle', tier: 'HIGH', destructible: false });
  box(1.6, 0.5, 11, 14, 4, 0, MATS.waterChannel, 4, 0, false);
  addWaterfallRibbon(-10, 4.1, 11.2, 7.8, 3.0, 0);
  addWaterfallRibbon(12, 4.1, 11.2, 7.8, 3.0, 0);
  addCrystalCluster(14, 4, -8, 1.2, false);

  finalizeRoom(
    [{ type: 'entrance', label: 'West Conservatory (+4m)', x: -17.5, y: 4, z: 0 }, { type: 'exit', label: 'East Terrace (+4m)', x: 18.5, y: 4, z: 0 }],
    [[-17.5, 4, 0], [-1, 4.05, 5], [4, 4.05, 5], [18.5, 4, 0]]
  );
}

function buildRoom30RelicBastion(h, world) {
  const { MATS, chasmBase, addDeck, addStairFlight, addBridge, reg, registerObstacle, box, addBrazier, finalizeRoom } = h;
  chasmBase(48);
  addDeck(18, 16, -6, 4, 6, 1.4, true, MATS.darkStone);
  addDeck(16, 12, 6, 8, -10, 1.4, true, MATS.sandstone);
  addStairFlight(-1, 4, -1.5, 2, 8, -4.5, 4.2, 8);
  addDeck(10, 12, 17, 4, 6, 1.4, true, MATS.flagstone);
  addBridge(3, 6, 12, 6, 4.05, 3.4, 'stone');
  const ob = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), MATS.crystalCyan);
  ob.position.set(6, 11, -11);
  reg(ob, 12);
  world.animatedBeacons.push(ob);
  registerObstacle(6, -11, 1.8, 1.8, 8, 13, { shape: 'circle', tier: 'HIGH', destructible: false, mesh: ob });
  for (const [cx, cz] of [[-10, 8], [-4, 10], [-8, 2]]) {
    const m = box(1.8, 1.4, 1.8, cx, 4, cz, MATS.wall, 4);
    registerObstacle(cx, cz, 1.1, 1.1, 4, 6, { tier: 'LOW', destructible: true, mesh: m });
  }
  addBrazier(1, 8, -6, true);
  addBrazier(11, 8, -6, true);

  finalizeRoom(
    [{ type: 'entrance', label: 'SW Bastion (+4m)', x: -13, y: 4, z: 12 }, { type: 'exit', label: 'East Viaduct (+4m)', x: 20, y: 4, z: 6 }],
    [[-13, 4, 12], [-1, 4, 6], [12, 4.05, 6], [20, 4, 6]]
  );
}

function buildRoom31SixTrapComplex(h) {
  const { MATS, chasmBase, addDeck, addParapetWall, box, reg, addBrazier, addArchway, finalizeRoom } = h;
  chasmBase(54);
  addDeck(46, 30, 0, 4, 0, 1.4, true, MATS.darkStone);
  addParapetWall(-23, -15, 23, -15, 4, 2.5, false);
  addParapetWall(-23, 15, 23, 15, 4, 2.5, false);
  addParapetWall(-7, -15, -7, -3, 4, 2.2, false);
  addParapetWall(-7, 3, -7, 15, 4, 2.2, false);
  addParapetWall(7, -15, 7, -3, 4, 2.2, false);
  addParapetWall(7, 3, 7, 15, 4, 2.2, false);
  box(8, 2.8, 8, -15, 4, -8, MATS.gasCloud, 4, 0, false);
  const fRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.16, 6, 28), MATS.flame);
  fRing.rotation.x = Math.PI / 2;
  fRing.position.set(0, 4.1, -8);
  reg(fRing, 4);
  box(8, 0.25, 8, 15, 4, -8, MATS.lavaGlow, 4, 0, false);
  addBrazier(-15, 4, 8, true);
  addBrazier(15, 4, 8, true);
  addArchway(-22.5, 4, 0, Math.PI / 2, 3.6, 4);
  addArchway(22.5, 4, 0, Math.PI / 2, 3.6, 4);

  finalizeRoom(
    [{ type: 'entrance', label: 'West Gauntlet Entry (+4m)', x: -21, y: 4, z: 0 }, { type: 'exit', label: 'East Gauntlet Exit (+4m)', x: 21, y: 4, z: 0 }],
    [[-21, 4, 0], [0, 4, 0], [21, 4, 0]]
  );
}

function buildRoom32CartographyArchive(h, world) {
  const { MATS, chasmBase, box, addCrystalCluster, addDeck, addArchway, cyl, registerDisc, addParapetWall, reg, registerObstacle, addBrazier, addBridge, beam, addWaterfallRibbon, finalizeRoom } = h;
  chasmBase(52);

  const cleftVein = box(1.8, 0.32, 34, 11.2, -4.0, 0, MATS.riftViolet, 0, 0.08, false);
  world.animatedRiftVeins.push(cleftVein);
  addCrystalCluster(11.5, -3.9, 9.5, 1.5, false);
  addCrystalCluster(10.5, -3.9, -10.5, 1.35, true);
  addCrystalCluster(-16.5, -3.9, 10.0, 1.35, false);

  addDeck(11.0, 9.0, -17.5, 4.0, 0.0, 1.4, true, MATS.sandstone);
  addArchway(-22.2, 4.0, 0.0, Math.PI / 2, 3.4, 4.2);
  box(0.18, 3.6, 2.8, -22.5, 4.0, 0.0, MATS.waterChannel, 4, 0, false);

  for (const cz of [-4.1, 4.1]) {
    for (const cx of [-20.5, -17.5, -14.5]) box(0.85, 4.6, 0.85, cx, 4.0, cz, MATS.wall, 8);
    box(7.8, 0.75, 0.95, -17.5, 8.6, cz, MATS.trim, 8);
    addParapetWall(-22.0, cz, -13.0, cz, 4.0, 1.5, false);
  }

  const archCX = -3.0;
  const octSlab = cyl(10.2, 10.6, 1.4, archCX, 2.6, 0.0, MATS.flagstone, 8, 4);
  registerDisc(octSlab, archCX, 4.0, 0.0, 9.2);
  cyl(9.6, 8.6, 6.8, archCX, -4.2, 0.0, world.pbr.getRandomCliffMat(321), 8, 0);

  const octR = 9.5;
  for (let i = 0; i < 8; i++) {
    const a1 = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const a2 = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
    const x1 = archCX + Math.cos(a1) * octR;
    const z1 = Math.sin(a1) * octR;
    const x2 = archCX + Math.cos(a2) * octR;
    const z2 = Math.sin(a2) * octR;
    const midA = (a1 + a2) * 0.5;
    const mx = Math.cos(midA);
    const mz = Math.sin(midA);
    if (Math.abs(mx) > 0.85) continue;

    const isNorthHalf = mz < -0.15;
    const wallH = isNorthHalf ? 6.4 : 1.55;
    addParapetWall(x1, z1, x2, z2, 4.0, wallH, !isNorthHalf, true);
    const bx = archCX + Math.cos(a1) * (octR + 0.65);
    const bz = Math.sin(a1) * (octR + 0.65);
    box(1.1, isNorthHalf ? 6.8 : 2.2, 1.1, bx, 4.0, bz, MATS.trim, isNorthHalf ? 8 : 4);
  }

  for (const ang of [-0.55, 0.55]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(8.8, 0.36, 8, 22, Math.PI), MATS.trim);
    rib.position.set(archCX, 4.2, 0);
    rib.rotation.y = ang;
    reg(rib, 12);
  }

  const alcoveAngles = [-Math.PI * 0.72, -Math.PI * 0.5, -Math.PI * 0.28, Math.PI * 0.28, Math.PI * 0.72];
  alcoveAngles.forEach((ang, idx) => {
    const sx = archCX + Math.cos(ang) * 7.4;
    const sz = Math.sin(ang) * 7.4;
    const rot = -ang + Math.PI / 2;
    const rackH = idx < 3 ? 4.6 : 2.4;
    box(3.4, rackH, 0.9, sx, 4.0, sz, MATS.woodDark, idx < 3 ? 8 : 4, rot);
    for (let sh = 0.8; sh < rackH - 0.4; sh += 0.95) {
      box(3.1, 0.16, 0.98, sx, 4.0 + sh, sz, MATS.wood, idx < 3 ? 8 : 4, rot);
    }
    registerObstacle(sx, sz, 1.6, 1.2, 4, 9, { tier: 'HIGH', destructible: false });
    const dx = archCX + Math.cos(ang) * 5.6;
    const dz = Math.sin(ang) * 5.6;
    box(1.8, 0.9, 0.9, dx, 4.0, dz, MATS.wood, 4, rot);
  });

  addCrystalCluster(archCX - 6.8, 4.0, -3.6, 0.9, false);
  addCrystalCluster(archCX + 6.8, 4.0, -3.6, 0.9, false);
  addBrazier(archCX - 6.6, 4.0, 3.8, true);
  addBrazier(archCX + 6.4, 4.0, 3.8, false);

  cyl(2.6, 3.0, 0.32, archCX, 4.0, 0.0, MATS.trim, 16, 4);
  cyl(1.85, 2.05, 1.05, archCX, 4.32, 0.0, MATS.wall, 16, 4);
  cyl(2.1, 2.1, 0.2, archCX, 5.35, 0.0, MATS.brass, 20, 4);
  cyl(1.78, 1.78, 0.12, archCX, 5.5, 0.0, MATS.waterChannel, 20, 4);
  registerObstacle(archCX, 0.0, 2.5, 2.5, 4, 8, { shape: 'circle', tier: 'HIGH', destructible: false });

  const holoGroup = new THREE.Group();
  holoGroup.position.set(archCX, 6.7, 0.0);
  const hRing1 = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.07, 8, 32), MATS.crystalCyan);
  hRing1.rotation.x = Math.PI / 2 + 0.22;
  const hRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.06, 8, 28), MATS.riftViolet);
  hRing2.rotation.x = Math.PI / 2 - 0.35;
  const hCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), MATS.crystalCyan);
  holoGroup.add(hRing1, hRing2, hCore);
  reg(holoGroup, 8);
  world.animatedFns.push((t) => {
    hRing1.rotation.z = t * 0.7;
    hRing2.rotation.z = -t * 1.1;
    hCore.rotation.y = t * 1.4;
    holoGroup.position.y = 6.7 + Math.sin(t * 2.2) * 0.18;
  });

  addDeck(4.8, 6.4, 7.6, 4.0, 0.0, 1.4, true, MATS.sandstone);
  addArchway(6.6, 4.0, 0.0, Math.PI / 2, 3.2, 4.0);
  addBridge(9.8, 0.0, 15.8, 0.0, 4.05, 3.2, 'wood');

  beam(8.8, 4.0, -3.2, 11.8, 7.4, -4.8, 0.18, MATS.iron, 8);
  const suspAstro = new THREE.Group();
  suspAstro.position.set(11.8, 6.4, -4.8);
  for (let idx = 0; idx < 2; idx++) {
    const r = idx === 0 ? 1.1 : 0.75;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 6, 20), MATS.brass);
    ring.rotation.x = idx * 0.9;
    suspAstro.add(ring);
  }
  reg(suspAstro, 8);
  world.animatedWheels.push(suspAstro);

  const balcX = 19.6;
  const balcSlab = cyl(5.6, 5.8, 1.4, balcX, 2.6, 0.0, MATS.sandstone, 8, 4);
  registerDisc(balcSlab, balcX, 4.0, 0.0, 5.1);
  cyl(4.6, 3.8, 6.8, balcX, -4.2, 0.0, world.pbr.getRandomCliffMat(322), 8, 0);

  const astroX = balcX - 0.2;
  const astroZ = -1.6;
  cyl(1.15, 1.35, 1.1, astroX, 4.0, astroZ, MATS.trim, 12, 4);
  registerObstacle(astroX, astroZ, 1.4, 1.4, 4, 9, { shape: 'circle', tier: 'HIGH', destructible: false });
  const grandAstro = new THREE.Group();
  grandAstro.position.set(astroX, 6.9, astroZ);
  for (let i = 0; i < 3; i++) {
    const r = [1.8, 1.45, 1.1][i];
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 8, 28), i === 0 ? MATS.gold : MATS.brass);
    ring.rotation.x = 0.55 + i * 0.65;
    ring.rotation.y = i * 0.8;
    grandAstro.add(ring);
  }
  const astroCore = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), MATS.crystalCyan);
  grandAstro.add(astroCore);
  reg(grandAstro, 8);
  world.animatedFns.push((t) => {
    grandAstro.rotation.y = t * 0.55;
    grandAstro.children[0].rotation.z = t * 0.4;
    grandAstro.children[1].rotation.x = t * 0.65;
  });

  addWaterfallRibbon(-14.5, 4.1, 7.6, 8.2, 3.0, 0.25);
  addWaterfallRibbon(13.2, 4.1, -9.2, 8.2, 2.8, 0);
  addWaterfallRibbon(19.8, 4.1, 5.4, 8.2, 2.6, 0.2);

  finalizeRoom(
    [
      { type: 'entrance', label: 'West Archive Entry Portal (+4m)', x: -20.8, y: 4.0, z: 0.0 },
      { type: 'exit', label: 'East Observation Balcony Exit (+4m)', x: 23.0, y: 4.0, z: 1.2 }
    ],
    [[-20.8, 4.0, 0.0], [-13.0, 4.0, 0.0], [-3.0, 4.0, 3.6], [7.6, 4.0, 0.0], [15.8, 4.05, 0.0], [19.6, 4.0, 1.6], [23.0, 4.0, 1.2]]
  );
}

export const SHOWCASE_ROOMS = {
  room01: { id: 'room01', category: 'Fortress', label: '01. Multi-Tiered Gatehouse Chamber', title: '01. MULTI-TIERED GATEHOUSE CHAMBER', desc: 'Subterranean chasm spanned by twin parallel bridges (timber & stone), +4m central plaza, +8m battlements, and E/W archways.', footprintRadius: 24, build: (h, w, c) => buildRoom01Gatehouse(h, w, c) },
  room02: { id: 'room02', category: 'Fortress', label: '02. Grand Throne Sanctum', title: '02. GRAND THRONE SANCTUM', desc: 'Elevated +8m Throne Dais with Guardian Statues and glowing cyan Aether Reservoirs, flanking crypts, and Chasm Bridges.', footprintRadius: 24, build: (h, w, c) => buildRoom02ThroneSanctum(h, w, c) },
  room03: { id: 'room03', category: 'Arcane', label: '03. Ziggurat Temple Sanctuary', title: '03. ZIGGURAT TEMPLE SANCTUARY', desc: '4-tier stepped Ziggurat (+3m to +12m) with 4.0m wrap-around navigable promenades, cardinal stairs, Summit Shrine, and Aether moat.', footprintRadius: 29, k: 1.15, build: (h, w, c) => buildRoom03ZigguratSanctuary(h, w, c) },
  room04: { id: 'room04', category: 'Fortress', label: '04. Cliffside Military Outpost', title: '04. CLIFFSIDE MILITARY OUTPOST', desc: 'Western cliff compound with Watchtower (+12m), Command Bunker tent, crates, waterfall, and eastern Aether Crystal Conduits.', footprintRadius: 24, build: (h, w, c) => buildRoom04MilitaryOutpost(h, w, c) },
  room05: { id: 'room05', category: 'Cliffs', label: '05. Cliffside Temple Complex', title: '05. CLIFFSIDE TEMPLE COMPLEX', desc: 'Sheer cliff sanctuary with twin waterfalls, South Entry Colonnade (+4m), Twin Chapels, and Central Reliquary Hall (+8m to +12m).', footprintRadius: 24, build: (h, w, c) => buildRoom05CliffsideTemple(h, w, c) },
  room06: { id: 'room06', category: 'Fortress', label: '06. High Aether Watchtower Citadel', title: '06. HIGH AETHER WATCHTOWER CITADEL', desc: 'Fortified Courtyard (+0m) & Outer Battlements (+4m), Ascending Stairs, wooden walkways, and octagonal Citadel Tower (+16m).', footprintRadius: 24, build: (h, w, c) => buildRoom06WatchtowerCitadel(h, w, c) },
  room07: { id: 'room07', category: 'Arcane', label: '07. Aether-Harvesting Aqueduct', title: '07. AETHER-HARVESTING AQUEDUCT & PUMPING STATION', desc: 'Elevated +12m arched stone Aqueduct Channel feeding an animated Waterwheel Turbine, brass storage tanks, and waterfalls.', footprintRadius: 24, initialHazards: [{ element: 'WATER', layer: 'L0', x: 8.2, y: 4, z: 2.5, radiusMeters: 3.0, volatility: 20 }], build: (h, w, c) => buildRoom07AqueductPumpingStation(h, w, c) },
  room08: { id: 'room08', category: 'Town', label: '08. Veridian Haven — Grand Hub Town', title: '08. VERIDIAN HAVEN — GRAND HUB TOWN', desc: 'Expansive 120m sunlit walled hub town with central Fountain Plaza, Hunters\' Guild Hall, Blacksmith Forge, market stalls, houses, and trees.', footprintRadius: 60, k: 2.35, build: (h, w, c) => buildRoom08VeridianHaven(h, w, c) },
  room09: { id: 'room09', category: 'Cliffs', label: '09. Cliffside Relay Post & Cable Car', title: '09. CLIFFSIDE RIFT RELAY POST & CABLE CAR', desc: 'Stone winch station (+8m) with geared brass drums, timber boarding bridge over the rift, and animated cable gondola car.', footprintRadius: 24, build: (h, w, c) => buildRoom09Relay(h, w, c) },
  room10: { id: 'room10', category: 'Arcane', label: '10. Astral Observatory & Rift Orrery', title: '10. ASTRAL OBSERVATORY & RIFT ORRERY', desc: 'Tiered stone amphitheater ringing a deep rift pit, a gyrating 3-ring armillary orrery, and a brass dome telescope.', footprintRadius: 31, k: 1.25, build: (h, w, c) => buildRoom10Observatory(h, w, c) },
  room11: { id: 'room11', category: 'Cliffs', label: '11. High Cliff Platform — Fortified', title: '11. HIGH CLIFF PLATFORM — FORTIFIED', desc: 'Raised +8m platform with gold medallion floor, fortified back walls, crimson banners, braziers, and ceremonial stairs.', footprintRadius: 24, build: (h) => buildCliffVariant(h, 'fort') },
  room12: { id: 'room12', category: 'Cliffs', label: '12. Open Cliff Platform', title: '12. OPEN CLIFF PLATFORM', desc: 'Open-sided raised cliff floor ringed with cover pillars and braziers, offering long sightlines and exposed chasm edges.', footprintRadius: 24, build: (h) => buildCliffVariant(h, 'open') },
  room13: { id: 'room13', category: 'Cliffs', label: '13. Multi-Tier Cliff Room', title: '13. MULTI-TIER CLIFF ROOM', desc: 'Elevated +8m cliff platform rising to a +12m command tier with an eastern side terrace joined by a stone bridge.', footprintRadius: 24, build: (h) => buildCliffVariant(h, 'multi') },
  room14: { id: 'room14', category: 'Cliffs', label: '14. Totem Peak Room', title: '14. TOTEM PEAK ROOM', desc: 'Mountain summit featuring a carved winged totem pole, canvas rest tents, glowing campfire, and timber bridges.', footprintRadius: 24, build: (h, w) => buildTotemVariant(h, w, 'totem') },
  room15: { id: 'room15', category: 'Cliffs', label: '15. Cliffside Rest Area', title: '15. CLIFFSIDE REST AREA', desc: 'Sheltered high-altitude camp peak with canvas rest tents, glowing campfire, and twin timber bridges.', footprintRadius: 24, build: (h, w) => buildTotemVariant(h, w, 'rest') },
  room16: { id: 'room16', category: 'Cliffs', label: '16. Totem Sentinel Peak', title: '16. TOTEM SENTINEL PEAK', desc: 'High-ground shrine with a carved totem ringed by ancient standing stones overlooking the abyss.', footprintRadius: 24, build: (h, w) => buildTotemVariant(h, w, 'sentinel') },
  room17: { id: 'room17', category: 'Cliffs', label: '17. Multi-Spire Haven', title: '17. MULTI-SPIRE HAVEN', desc: 'Three steep rock spires linked by suspended timber bridges from the southern approach to the north-eastern ledge.', footprintRadius: 24, build: (h, w) => buildTotemVariant(h, w, 'spire') },
  room18: { id: 'room18', category: 'Traps', label: '18. Trap: Arrow Gauntlet', title: '18. TRAP CHAMBER — ARROW GAUNTLET', desc: 'Pressure plates and hidden wall arrow slits lining a fortified stone corridor.', footprintRadius: 24, build: (h, w) => buildTrapVariant(h, w, 'arrow') },
  room19: { id: 'room19', category: 'Traps', label: '19. Trap: Spike Pit', title: '19. TRAP CHAMBER — SPIKE PIT', desc: 'Recessed central spike pit flanked by narrow navigable stone ledges along both walls.', footprintRadius: 24, build: (h, w) => buildTrapVariant(h, w, 'spike') },
  room20: { id: 'room20', category: 'Traps', label: '20. Trap: Fireball Furnace', title: '20. TRAP CHAMBER — FIREBALL FURNACE', desc: 'Ignited central rune ring launching animated fireball arcs across the chamber.', footprintRadius: 24, initialHazards: [{ element: 'WILDFIRE', layer: 'L0', x: 0, y: 4, z: 0, radiusMeters: 3.6, volatility: 45 }], build: (h, w) => buildTrapVariant(h, w, 'fire') },
  room21: { id: 'room21', category: 'Traps', label: '21. Trap: Poison Gas Chamber', title: '21. TRAP CHAMBER — POISON GAS CHAMBER', desc: 'Pillared stone hall shrouded in glowing green toxic gas vents and smoke occlusion.', footprintRadius: 24, initialHazards: [{ element: 'SMOKE', layer: 'L2', x: 0, y: 4, z: -2, radiusMeters: 3.8, volatility: 25 }, { element: 'POISON', layer: 'L0', x: 0, y: 4, z: 4, radiusMeters: 3.4, volatility: 30 }], build: (h, w) => buildTrapVariant(h, w, 'gas') },
  room22: { id: 'room22', category: 'Traps', label: '22. Trap: Collapsing Floor', title: '22. TRAP CHAMBER — COLLAPSING FLOOR', desc: 'Fractured floor tiles suspended above molten lava, with safe navigable stone ledges along the sides.', footprintRadius: 24, initialHazards: [{ element: 'OIL', layer: 'L0', x: -6.5, y: 4, z: 0, radiusMeters: 2.5, volatility: 35 }], build: (h, w) => buildTrapVariant(h, w, 'collapse') },
  room23: { id: 'room23', category: 'Traps', label: '23. Trap: Blade Corridor', title: '23. TRAP CHAMBER — BLADE CORRIDOR', desc: 'Alternating animated swinging blades slicing through a fortified stone passage.', footprintRadius: 24, build: (h, w) => buildTrapVariant(h, w, 'blade') },
  room24: { id: 'room24', category: 'Traps', label: '24. Aether Forge & Crystal Foundry', title: '24. AETHER FORGE & CRYSTAL FOUNDRY', desc: 'Cross-shaped cliff stacks housing a northern smelting furnace with twin chimneys and lower workshop.', footprintRadius: 24, initialHazards: [{ element: 'OIL', layer: 'L0', x: 0, y: 4, z: 0, radiusMeters: 2.6, volatility: 35 }], build: (h, w, c) => buildRoom24Forge(h, w, c) },
  room25: { id: 'room25', category: 'Arcane', label: '25. Floating Cliff Isles & Acid Pools', title: '25. FLOATING CLIFF ISLES & ACID POOLS', desc: 'Multi-tier floating rock archipelago (+0m, +4m, +8m) connected by hard-light bridges down to acid-vat isles.', footprintRadius: 24, initialHazards: [{ element: 'POISON', layer: 'L0', x: -14, y: 0, z: 14, radiusMeters: 3.0, volatility: 35 }, { element: 'POISON', layer: 'L0', x: 14, y: 0, z: 12, radiusMeters: 3.0, volatility: 35 }], build: (h, w, c) => buildRoom25FloatingIsles(h, w, c) },
  room26: { id: 'room26', category: 'Fortress', label: '26. Gothic Bridge Vault', title: '26. GOTHIC BRIDGE VAULT', desc: 'Five +8m dark-stone cliff landings linked by balustraded stone bridges, +12m balconies, and a rift archway.', footprintRadius: 25, build: (h, w, c) => buildRoom26BridgeVault(h, w, c) },
  room27: { id: 'room27', category: 'Fortress', label: '27. Stair & Ladder Tactical Platform', title: '27. STAIR & LADDER TACTICAL PLATFORM', desc: 'Cliff plateau with a raised +8m platform accessible via both a stone staircase and climbable iron ladder.', footprintRadius: 24, build: (h, w, c) => buildRoom27StairPlatform(h, w, c) },
  room28: { id: 'room28', category: 'Arcane', label: '28. Lava-Chasm Aether Spire Nexus', title: '28. LAVA-CHASM AETHER SPIRE NEXUS', desc: 'Central fortified spire housing a glowing Aether monolith above a molten lava canyon, linked by four stone bridges.', footprintRadius: 25, initialHazards: [{ element: 'WILDFIRE', layer: 'L0', x: -19, y: 6, z: 0, radiusMeters: 2.6, volatility: 40 }], build: (h, w, c) => buildRoom28LavaSpire(h, w, c) },
  room29: { id: 'room29', category: 'Arcane', label: '29. Aether-Grafted Botanical Conservatory', title: '29. AETHER-GRAFTED BOTANICAL CONSERVATORY', desc: 'Crystal-glass Bio-Dome paired with an Aether Great Tree, twin bridges, water troughs, and cliff waterfalls.', footprintRadius: 24, initialHazards: [{ element: 'WATER', layer: 'L0', x: 14, y: 4, z: 0, radiusMeters: 3.0, volatility: 25 }], build: (h, w, c) => buildRoom29BotanicalConservatory(h, w, c) },
  room30: { id: 'room30', category: 'Fortress', label: '30. Fortified Relic Bastion & Viaduct', title: '30. FORTIFIED RELIC BASTION & VIADUCT', desc: 'Lower courtyard with destructible cover, stairs up to a Relic Obelisk Dais (+8m), and eastern viaduct.', footprintRadius: 25, build: (h, w, c) => buildRoom30RelicBastion(h, w, c) },
  room31: { id: 'room31', category: 'Traps', label: '31. Six-Chamber Trap Gauntlet Complex', title: '31. SIX-CHAMBER TRAP GAUNTLET COMPLEX', desc: 'Multi-bay fortified gauntlet combining poison gas, furnace fire, lava pit, and brazier bays.', footprintRadius: 27, initialHazards: [{ element: 'SMOKE', layer: 'L2', x: -15, y: 4, z: -8, radiusMeters: 3.6, volatility: 25 }, { element: 'WILDFIRE', layer: 'L0', x: 0, y: 4, z: -8, radiusMeters: 3.0, volatility: 45 }, { element: 'OIL', layer: 'L0', x: 15, y: 4, z: 8, radiusMeters: 2.8, volatility: 35 }], build: (h, w, c) => buildRoom31SixTrapComplex(h, w, c) },
  room32: { id: 'room32', category: 'Arcane', label: '32. Cliffside Aether Cartography & Rift Archive', title: '32. CLIFFSIDE AETHER CARTOGRAPHY & RIFT ARCHIVE', desc: 'West colonnade entry into an octagonal vaulted archive with holographic Rift Map, tall scroll racks, bridge, and east astrolabe balcony.', footprintRadius: 26, k: 1.08, build: (h, w, c) => buildRoom32CartographyArchive(h, w, c) }
};

export const SHOWCASE_ROOM_LIST = Object.freeze(Object.values(SHOWCASE_ROOMS));

export function stampRoomIntoWorld(world, roomId, ox = 0, oy = 0, oz = 0, roomIndex = 0, opts = {}) {
  const entry = SHOWCASE_ROOMS[roomId] || SHOWCASE_ROOMS.room01;
  const xzScale = entry.id === 'room08' ? 1.0 : (opts.xzScale ?? 1.5);
  const wrapper = new THREE.Group();
  wrapper.position.set(ox, oy, oz);
  world.geometryGroup.add(wrapper);

  const dStart = world.decks.length;
  const bStart = world.bridges.length;
  const sStart = world.stairs.length;
  const cStart = world.discs.length;
  const oStart = world.obstacles.length;
  const wStart = world.walls.length;
  const laStart = world.lightAnchors.length;

  const ctx = {
    roomIndex,
    ox,
    oy,
    oz,
    xzScale,
    isStamp: Boolean(opts.isStamp),
    portals: [],
    fallbackWaypoints: [],
    stepSize: 2.0
  };
  const h = createRoomStampHelpers(world, wrapper, ctx);
  entry.build(h, world, ctx);

  if (ox !== 0 || oy !== 0 || oz !== 0) {
    for (let i = dStart; i < world.decks.length; i++) {
      world.decks[i].x += ox;
      world.decks[i].y += oy;
      world.decks[i].z += oz;
    }
    for (let i = bStart; i < world.bridges.length; i++) {
      world.bridges[i].x1 += ox;
      world.bridges[i].z1 += oz;
      world.bridges[i].x2 += ox;
      world.bridges[i].z2 += oz;
      world.bridges[i].y += oy;
    }
    for (let i = sStart; i < world.stairs.length; i++) {
      world.stairs[i].x1 += ox;
      world.stairs[i].y1 += oy;
      world.stairs[i].z1 += oz;
      world.stairs[i].x2 += ox;
      world.stairs[i].y2 += oy;
      world.stairs[i].z2 += oz;
    }
    for (let i = cStart; i < world.discs.length; i++) {
      world.discs[i].x += ox;
      world.discs[i].y += oy;
      world.discs[i].z += oz;
    }
    for (let i = oStart; i < world.obstacles.length; i++) {
      world.obstacles[i].x += ox;
      world.obstacles[i].z += oz;
      world.obstacles[i].yMin += oy;
      world.obstacles[i].yMax += oy;
    }
    for (let i = wStart; i < world.walls.length; i++) {
      world.walls[i].x1 += ox;
      world.walls[i].z1 += oz;
      world.walls[i].x2 += ox;
      world.walls[i].z2 += oz;
      world.walls[i].y += oy;
    }
    for (let i = laStart; i < world.lightAnchors.length; i++) {
      world.lightAnchors[i].x += ox;
      world.lightAnchors[i].y += oy;
      world.lightAnchors[i].z += oz;
    }
    for (let i = 0; i < ctx.portals.length; i++) {
      ctx.portals[i].x += ox;
      ctx.portals[i].y += oy;
      ctx.portals[i].z += oz;
    }
    ctx.fallbackWaypoints = ctx.fallbackWaypoints.map(([wx, wy, wz]) => [wx + ox, wy + oy, wz + oz]);
  }

  const localHazards = (entry.initialHazards || []).map((hz) => ({
    ...hz,
    x: hz.x * xzScale + ox,
    y: hz.y + oy,
    z: hz.z * xzScale + oz,
    radiusMeters: (hz.radiusMeters || 2.8) * Math.min(1.25, xzScale)
  }));

  return {
    id: roomIndex,
    roomId: entry.id,
    label: entry.label,
    title: entry.title,
    desc: entry.desc,
    category: entry.category,
    footprintRadius: Math.round((entry.footprintRadius || 25) * xzScale),
    ox,
    oy,
    oz,
    group: wrapper,
    decks: world.decks.slice(dStart),
    discs: world.discs.slice(cStart),
    portals: ctx.portals,
    fallbackWaypoints: ctx.fallbackWaypoints,
    stepSize: ctx.stepSize,
    initialHazards: localHazards,
    discovered: false
  };
}
