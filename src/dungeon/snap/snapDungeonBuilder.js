// Auto-extracted & modularized from snap_dungeon_v2.html (Pure Snap Dungeon Builder — zero DOM)
import {
  CELL_SIZE,
  ROOM_CATALOG,
  ROOM_CATALOG_MAP,
  CONNECTOR_NODE_TYPES,
  SINGLE_PLANE_POOL,
  createRng,
  chooseConnectorStyle,
  roomMeta
} from './roomCatalog.js';
import {
  compileRoomInstance,
  getRoomPortalWorld,
  getEffectiveElev
} from './roomCompiler.js';

export function createSnapDungeonState(opts = {}) {
  return {
    canvasW: opts.canvasW ?? 72,
    canvasH: opts.canvasH ?? 72,
    storyH: opts.storyH ?? 1.6,
    wallH: opts.wallH ?? 4.6,
    faction: opts.faction ?? 'hegemony',
    substrate: opts.substrate ?? 'auto',
    selectedRoomId: null,
    selectedNodeId: null,
    selectedConnId: null,
    rooms: [],
    nodes: [],
    connections: [],
    nextRoomSeq: 1,
    nextNodeSeq: 1,
    nextConnSeq: 1,
    snap: {
      enabled: true,
      portalSnap: true,
      autoRotate: true,
      autoMatchY: true,
      autoLinkFlush: true,
      preventOverlap: true,
      radius: 4,
      gap: 0,
      ...(opts.snap || {})
    },
    algo: {
      mode: 'mst_loops',
      extraLoops: 1,
      style: 'auto',
      keepManual: true,
      avoidCrossing: true,
      ...(opts.algo || {})
    },
    view3d: {
      walls: true,
      cutaway: true,
      elevTint: true,
      grid: true,
      shadows: true,
      maxY: 12,
      ...(opts.view3d || {})
    },
    gen: {
      seed: opts.seed ?? 'snap-aether-01',
      count: opts.count ?? 7,
      mix: opts.mix ?? 'single_plane',
      spacing: opts.spacing ?? 'mixed'
    }
  };
}

/**
 * Instantiates an isolated SnapDungeonBuilder bound to its own state object (no global mutable state).
 */
export function createSnapDungeonBuilder(opts = {}) {
  const state = createSnapDungeonState(opts);
  const showToast = () => {};

function makeConnectorNode(nodeType, gx, gz, baseY = 0, opts = {}) {
  const meta = CONNECTOR_NODE_TYPES[nodeType] || CONNECTOR_NODE_TYPES.junction;
  const num = state.nextNodeSeq++;
  return {
    id: `n_${num}`,
    nodeType: meta.id,
    label: opts.label || `N${num} ${meta.short}`,
    gx: Math.max(2, Math.min(state.canvasW - 3, Math.round(gx))),
    gz: Math.max(2, Math.min(state.canvasH - 3, Math.round(gz))),
    baseY: Math.max(-5, Math.min(6, Math.round(baseY || 0)))
  };
}


function checkRoomPlacement(compiled, gx, gz, baseY, ignoreRoomId = null) {
  if (gx < 1 || gz < 1 || gx + compiled.w > state.canvasW - 1 || gz + compiled.h > state.canvasH - 1) {
    return { valid: false, reason: "Out of canvas bounds" };
  }
  // Cliff Platform Rule: every room sits on a solid cliff column down to the chasm floor, so rooms cannot be above/below one another
  for (const other of state.rooms) {
    if (other.id === ignoreRoomId) continue;
    const oc = compileRoomInstance(other, { faction: state.faction, substrate: state.substrate });
    if (gx + compiled.w <= other.gx || other.gx + oc.w <= gx || gz + compiled.h <= other.gz || other.gz + oc.h <= gz) {
      continue;
    }
    for (const [lx, lz] of compiled.footprintList) {
      const ox = gx + lx - other.gx;
      const oz = gz + lz - other.gz;
      if (ox >= 0 && oz >= 0 && ox < oc.w && oz < oc.h && oc.footprintSet.has(`${ox},${oz}`)) {
        return { valid: false, reason: `Cliff platform overlaps ${other.label}`, conflictId: other.id };
      }
    }
  }
  for (const n of state.nodes) {
    if (n.gx + 1 < gx || n.gx - 1 >= gx + compiled.w || n.gz + 1 < gz || n.gz - 1 >= gz + compiled.h) continue;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const lx = n.gx + dx - gx, lz = n.gz + dz - gz;
        if (lx >= 0 && lz >= 0 && lx < compiled.w && lz < compiled.h && compiled.footprintSet.has(`${lx},${lz}`)) {
          return { valid: false, reason: `Cliff platform overlaps ${n.label}`, conflictId: n.id };
        }
      }
    }
  }
  return { valid: true };
}

function getConnectedPartnerIds(entityId) {
  const partners = new Set();
  if (!entityId) return partners;
  for (const c of state.connections) {
    if (c.fromRoomId === entityId) partners.add(c.toRoomId);
    else if (c.toRoomId === entityId) partners.add(c.fromRoomId);
  }
  return partners;
}

function isPortalLinked(roomId, portalId) {
  return state.connections.some(c =>
    (c.fromRoomId === roomId && c.fromPortalId === portalId) ||
    (c.toRoomId === roomId && c.toPortalId === portalId)
  );
}

function computeSnapCandidate(draftRoom, rawGx, rawGz, bypassSnap = false) {
  const baseDraft = { ...draftRoom };
  const baseComp = compileRoomInstance(baseDraft, { faction: state.faction, substrate: state.substrate });
  const clampGx = x => Math.max(1, Math.min(state.canvasW - baseComp.w - 1, Math.round(x)));
  const clampGz = z => Math.max(1, Math.min(state.canvasH - baseComp.h - 1, Math.round(z)));

  const freeGx = clampGx(rawGx), freeGz = clampGz(rawGz);
  if (bypassSnap || !state.snap.enabled || (state.rooms.length === 0 && state.nodes.length === 0)) {
    const chk = checkRoomPlacement(baseComp, freeGx, freeGz, draftRoom.baseY, draftRoom.id);
    return {
      gx: freeGx, gz: freeGz, rot: draftRoom.rot || 0, baseY: draftRoom.baseY,
      compiled: baseComp, valid: chk.valid,
      overlapReason: chk.valid ? null : chk.reason, snapInfo: null, alignGuides: []
    };
  }

  let best = null;
  if (state.snap.portalSnap) {
    const rotList = state.snap.autoRotate ? [0, 1, 2, 3].map(i => ((draftRoom.rot || 0) + i) % 4) : [draftRoom.rot || 0];
    const g = state.snap.gap;
    for (const candRot of rotList) {
      const candDraft = { ...draftRoom, rot: candRot };
      const candComp = compileRoomInstance(candDraft, { faction: state.faction, substrate: state.substrate });
      const movPortals = candComp.portals.filter(p => p.connectable);
      // Compensate anchor around room center when rectangular dims swap
      const adjRawGx = rawGx + (baseComp.w - candComp.w) * 0.5;
      const adjRawGz = rawGz + (baseComp.h - candComp.h) * 0.5;

      // Priority 1A: Dock room portal onto another room's portal
      for (const other of state.rooms) {
        if (other.id === draftRoom.id) continue;
        const otherComp = compileRoomInstance(other, { faction: state.faction, substrate: state.substrate });
        const targPortals = otherComp.portals.filter(p => p.connectable);
        for (const pT of targPortals) {
          const tLinked = isPortalLinked(other.id, pT.id);
          const wantMx = other.gx + pT.lx + pT.dx * (g + 1);
          const wantMz = other.gz + pT.lz + pT.dz * (g + 1);
          for (const pM of movPortals) {
            if (pM.dx !== -pT.dx || pM.dz !== -pT.dz) continue;
            const snapGx = wantMx - pM.lx;
            const snapGz = wantMz - pM.lz;
            const dist = Math.hypot((adjRawGx + pM.lx) - wantMx, (adjRawGz + pM.lz) - wantMz);
            if (dist > state.snap.radius) continue;
            const snapBaseY = state.snap.autoMatchY
              ? Math.max(-5, Math.min(5, (other.baseY + pT.localY) - pM.localY))
              : draftRoom.baseY;
            const chk = checkRoomPlacement(candComp, snapGx, snapGz, snapBaseY, draftRoom.id);
            if (!chk.valid) continue;
            const score = dist + (candRot !== (draftRoom.rot || 0) ? 0.35 : 0) + (tLinked ? 2.5 : 0);
            if (!best || score < best.score) {
              best = {
                score,
                gx: snapGx, gz: snapGz, rot: candRot, baseY: snapBaseY,
                compiled: candComp, valid: chk.valid, overlapReason: chk.valid ? null : chk.reason,
                alignGuides: [],
                snapInfo: {
                  kind: "portal",
                  targetIsNode: false,
                  targetRoomId: other.id,
                  targetPortalId: pT.id,
                  movingPortalId: pM.id,
                  gap: g,
                  targetWorld: [other.gx + pT.lx, other.gz + pT.lz],
                  movingWorld: [wantMx, wantMz],
                  worldY: other.baseY + pT.localY,
                  label: `SNAP → ${other.label} (${pT.edge}) · Y=${other.baseY + pT.localY >= 0 ? "+" : ""}${other.baseY + pT.localY}`
                }
              };
            }
          }
        }
      }

      // Priority 1B: Dock room portal directly onto a Connector Node's cardinal port
      for (const n of state.nodes) {
        for (const [edge, ndx, ndz] of [["N", 0, -1], ["S", 0, 1], ["W", -1, 0], ["E", 1, 0]]) {
          const wantMx = n.gx + ndx * (g + 2);
          const wantMz = n.gz + ndz * (g + 2);
          for (const pM of movPortals) {
            if (pM.dx !== -ndx || pM.dz !== -ndz) continue;
            const snapGx = wantMx - pM.lx;
            const snapGz = wantMz - pM.lz;
            const dist = Math.hypot((adjRawGx + pM.lx) - wantMx, (adjRawGz + pM.lz) - wantMz);
            if (dist > state.snap.radius) continue;
            const snapBaseY = state.snap.autoMatchY
              ? Math.max(-5, Math.min(5, n.baseY - pM.localY))
              : draftRoom.baseY;
            const chk = checkRoomPlacement(candComp, snapGx, snapGz, snapBaseY, draftRoom.id);
            if (!chk.valid) continue;
            const score = dist + (candRot !== (draftRoom.rot || 0) ? 0.35 : 0) + 0.1;
            if (!best || score < best.score) {
              best = {
                score,
                gx: snapGx, gz: snapGz, rot: candRot, baseY: snapBaseY,
                compiled: candComp, valid: chk.valid, overlapReason: chk.valid ? null : chk.reason,
                alignGuides: [],
                snapInfo: {
                  kind: "portal",
                  targetIsNode: true,
                  targetRoomId: n.id,
                  targetPortalId: edge,
                  movingPortalId: pM.id,
                  gap: g,
                  targetWorld: [n.gx + ndx, n.gz + ndz],
                  movingWorld: [wantMx, wantMz],
                  worldY: n.baseY,
                  label: `SNAP → ${n.label} (${edge}) · Y=${n.baseY >= 0 ? "+" : ""}${n.baseY}`
                }
              };
            }
          }
        }
      }
    }
  }

  if (best) return best;

  // Priority 2A: Independent Portal-to-Portal & Portal-to-Node Axial Alignment
  const partners = getConnectedPartnerIds(draftRoom.id);
  const movPortals = baseComp.portals.filter(p => p.connectable);
  let bestPX = null; // { gx, score, guideVal, label }
  let bestPZ = null; // { gz, score, guideVal, label }
  const portTol = 2.25;

  for (const pM of movPortals) {
    if (pM.dz !== 0) {
      // N/S portal aligns along X axis
      const curPx = freeGx + pM.lx;
      for (const other of state.rooms) {
        if (other.id === draftRoom.id) continue;
        const oc = compileRoomInstance(other, { faction: state.faction, substrate: state.substrate });
        const connBonus = partners.has(other.id) ? -0.65 : 0;
        for (const pT of oc.portals) {
          if (!pT.connectable || pT.dz === 0) continue;
          const tX = other.gx + pT.lx;
          const d = Math.abs(tX - curPx);
          if (d <= portTol) {
            const facingBonus = (Math.sign((other.gz + pT.lz) - (freeGz + pM.lz)) === pM.dz && pT.dz === -pM.dz) ? -0.35 : 0;
            const sc = d + connBonus + facingBonus;
            if (!bestPX || sc < bestPX.score) {
              bestPX = { gx: clampGx(freeGx + (tX - curPx)), score: sc, guideVal: tX + 0.5, label: other.label };
            }
          }
        }
      }
      for (const n of state.nodes) {
        const connBonus = partners.has(n.id) ? -0.65 : 0;
        const d = Math.abs(n.gx - curPx);
        if (d <= portTol) {
          const facingBonus = (Math.sign(n.gz - (freeGz + pM.lz)) === pM.dz) ? -0.35 : 0;
          const sc = d + connBonus + facingBonus - 0.1;
          if (!bestPX || sc < bestPX.score) {
            bestPX = { gx: clampGx(freeGx + (n.gx - curPx)), score: sc, guideVal: n.gx + 0.5, label: n.label };
          }
        }
      }
    }
    if (pM.dx !== 0) {
      // E/W portal aligns along Z axis
      const curPz = freeGz + pM.lz;
      for (const other of state.rooms) {
        if (other.id === draftRoom.id) continue;
        const oc = compileRoomInstance(other, { faction: state.faction, substrate: state.substrate });
        const connBonus = partners.has(other.id) ? -0.65 : 0;
        for (const pT of oc.portals) {
          if (!pT.connectable || pT.dx === 0) continue;
          const tZ = other.gz + pT.lz;
          const d = Math.abs(tZ - curPz);
          if (d <= portTol) {
            const facingBonus = (Math.sign((other.gx + pT.lx) - (freeGx + pM.lx)) === pM.dx && pT.dx === -pM.dx) ? -0.35 : 0;
            const sc = d + connBonus + facingBonus;
            if (!bestPZ || sc < bestPZ.score) {
              bestPZ = { gz: clampGz(freeGz + (tZ - curPz)), score: sc, guideVal: tZ + 0.5, label: other.label };
            }
          }
        }
      }
      for (const n of state.nodes) {
        const connBonus = partners.has(n.id) ? -0.65 : 0;
        const d = Math.abs(n.gz - curPz);
        if (d <= portTol) {
          const facingBonus = (Math.sign(n.gx - (freeGx + pM.lx)) === pM.dx) ? -0.35 : 0;
          const sc = d + connBonus + facingBonus - 0.1;
          if (!bestPZ || sc < bestPZ.score) {
            bestPZ = { gz: clampGz(freeGz + (n.gz - curPz)), score: sc, guideVal: n.gz + 0.5, label: n.label };
          }
        }
      }
    }
  }

  // Priority 2B: Wall-Edge Alignment fallback ONLY on axes without a portal alignment
  let bestEX = null;
  let bestEZ = null;
  const edgeTol = 1.45;
  for (const other of state.rooms) {
    if (other.id === draftRoom.id) continue;
    const oc = compileRoomInstance(other, { faction: state.faction, substrate: state.substrate });
    if (!bestPX) {
      for (const [tx, mx] of [[other.gx, freeGx], [other.gx + oc.w, freeGx], [other.gx, freeGx + baseComp.w], [other.gx + oc.w, freeGx + baseComp.w]]) {
        const d = Math.abs(tx - mx);
        if (d <= edgeTol && (!bestEX || d < bestEX.score)) {
          bestEX = { gx: clampGx(freeGx + (tx - mx)), score: d, guideVal: tx };
        }
      }
    }
    if (!bestPZ) {
      for (const [tz, mz] of [[other.gz, freeGz], [other.gz + oc.h, freeGz], [other.gz, freeGz + baseComp.h], [other.gz + oc.h, freeGz + baseComp.h]]) {
        const d = Math.abs(tz - mz);
        if (d <= edgeTol && (!bestEZ || d < bestEZ.score)) {
          bestEZ = { gz: clampGz(freeGz + (tz - mz)), score: d, guideVal: tz };
        }
      }
    }
  }

  const candX = bestPX || (bestEX ? { ...bestEX, kind: "edge" } : null);
  const candZ = bestPZ || (bestEZ ? { ...bestEZ, kind: "edge" } : null);
  let alignedGx = freeGx, alignedGz = freeGz;
  const guides = [];
  const alignedTargets = [];

  const isFreeOk = checkRoomPlacement(baseComp, freeGx, freeGz, draftRoom.baseY, draftRoom.id).valid;
  const tryX = candX ? candX.gx : freeGx;
  const tryZ = candZ ? candZ.gz : freeGz;
  if (!isFreeOk || checkRoomPlacement(baseComp, tryX, tryZ, draftRoom.baseY, draftRoom.id).valid) {
    if (candX) { alignedGx = tryX; guides.push({ axis: "x", val: candX.guideVal, kind: bestPX ? "portal" : "edge" }); if (bestPX) alignedTargets.push(bestPX.label); }
    if (candZ) { alignedGz = tryZ; guides.push({ axis: "z", val: candZ.guideVal, kind: bestPZ ? "portal" : "edge" }); if (bestPZ) alignedTargets.push(bestPZ.label); }
  } else {
    if (candX && checkRoomPlacement(baseComp, tryX, freeGz, draftRoom.baseY, draftRoom.id).valid) {
      alignedGx = tryX; guides.push({ axis: "x", val: candX.guideVal, kind: bestPX ? "portal" : "edge" }); if (bestPX) alignedTargets.push(bestPX.label);
    }
    if (candZ && checkRoomPlacement(baseComp, alignedGx, tryZ, draftRoom.baseY, draftRoom.id).valid) {
      alignedGz = tryZ; guides.push({ axis: "z", val: candZ.guideVal, kind: bestPZ ? "portal" : "edge" }); if (bestPZ) alignedTargets.push(bestPZ.label);
    }
  }

  const chk = checkRoomPlacement(baseComp, alignedGx, alignedGz, draftRoom.baseY, draftRoom.id);
  const alignLabel = alignedTargets.length
    ? `PORTAL ALIGN → ${alignedTargets[0]}`
    : guides.length ? "Aligned to Edge" : null;
  return {
    gx: alignedGx, gz: alignedGz, rot: draftRoom.rot || 0, baseY: draftRoom.baseY,
    compiled: baseComp, valid: chk.valid,
    overlapReason: chk.valid ? null : chk.reason,
    snapInfo: guides.length ? { kind: "align", label: alignLabel } : null,
    alignGuides: guides
  };
}

// ----------------------------------------------------------------------------
// 5. 3D A* CORRIDOR ROUTER & AUTO-CONNECT ALGORITHMS
// ----------------------------------------------------------------------------
function buildRoomOccupancyGrid(ignoreEntityIds = []) {
  const N = state.canvasW * state.canvasH;
  const owner = new Int32Array(N).fill(-1);
  state.rooms.forEach((r, idx) => {
    if (ignoreEntityIds.includes(r.id)) return;
    const comp = compileRoomInstance(r, { faction: state.faction, substrate: state.substrate });
    for (const [lx, lz] of comp.footprintList) {
      const gx = r.gx + lx, gz = r.gz + lz;
      if (gx >= 0 && gz >= 0 && gx < state.canvasW && gz < state.canvasH) {
        owner[gz * state.canvasW + gx] = idx;
      }
    }
  });
  state.nodes.forEach((n, idx) => {
    if (ignoreEntityIds.includes(n.id)) return;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const gx = n.gx + dx, gz = n.gz + dz;
        if (gx >= 0 && gz >= 0 && gx < state.canvasW && gz < state.canvasH) {
          owner[gz * state.canvasW + gx] = 10000 + idx;
        }
      }
    }
  });
  return owner;
}

function checkNodePlacement(gx, gz, baseY, ignoreNodeId = null) {
  if (gx < 2 || gz < 2 || gx > state.canvasW - 3 || gz > state.canvasH - 3) {
    return { valid: false, reason: "Out of canvas bounds" };
  }
  for (const r of state.rooms) {
    const comp = compileRoomInstance(r, { faction: state.faction, substrate: state.substrate });
    if (gx + 1 < r.gx || gx - 1 >= r.gx + comp.w || gz + 1 < r.gz || gz - 1 >= r.gz + comp.h) continue;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const lx = gx + dx - r.gx, lz = gz + dz - r.gz;
        if (lx >= 0 && lz >= 0 && lx < comp.w && lz < comp.h && comp.footprintSet.has(`${lx},${lz}`)) {
          return { valid: false, reason: `Overlaps ${r.label}` };
        }
      }
    }
  }
  for (const n of state.nodes) {
    if (n.id === ignoreNodeId) continue;
    if (Math.abs(n.gx - gx) <= 2 && Math.abs(n.gz - gz) <= 2) {
      return { valid: false, reason: `Cliff platform overlaps ${n.label}` };
    }
  }
  return { valid: true };
}

function computeNodeAlignCandidate(rawGx, rawGz, ignoreNodeId = null, bypassSnap = false, nodeBaseY = 0) {
  const baseX = Math.max(2, Math.min(state.canvasW - 3, Math.round(rawGx)));
  const baseZ = Math.max(2, Math.min(state.canvasH - 3, Math.round(rawGz)));
  let gx = baseX, gz = baseZ;
  const guides = [];

  if (!bypassSnap && state.snap.enabled) {
    const gap = state.snap.gap || 0;
    const partners = getConnectedPartnerIds(ignoreNodeId);

    // Priority 1: Direct Portal Docking directly onto any connectable room portal
    if (state.snap.portalSnap) {
      let bestDock = null;
      for (const r of state.rooms) {
        const comp = compileRoomInstance(r, { faction: state.faction, substrate: state.substrate });
        for (const p of comp.portals) {
          if (!p.connectable) continue;
          const dockX = r.gx + p.lx + p.dx * (gap + 2);
          const dockZ = r.gz + p.lz + p.dz * (gap + 2);
          const d = Math.hypot(baseX - dockX, baseZ - dockZ);
          if (d <= state.snap.radius && checkNodePlacement(dockX, dockZ, r.baseY + p.localY, ignoreNodeId).valid) {
            if (!bestDock || d < bestDock.dist) {
              bestDock = { dist: d, gx: dockX, gz: dockZ, edge: p.dx !== 0 ? (p.dx > 0 ? "W" : "E") : (p.dz > 0 ? "N" : "S") };
            }
          }
        }
      }
      if (bestDock) {
        return {
          gx: bestDock.gx, gz: bestDock.gz, docked: true,
          guides: [{ axis: "x", val: bestDock.gx + 0.5, kind: "portal" }, { axis: "z", val: bestDock.gz + 0.5, kind: "portal" }]
        };
      }
    }

    // Priority 2: Independent X & Z Axial Snap (always measuring against fixed baseX / baseZ)
    let bestScoreX = 2.25, bestScoreZ = 2.25;
    let snapX = null, snapZ = null;
    for (const r of state.rooms) {
      const comp = compileRoomInstance(r, { faction: state.faction, substrate: state.substrate });
      const connBonus = partners.has(r.id) ? -0.65 : 0;
      for (const p of comp.portals) {
        if (!p.connectable) continue;
        const px = r.gx + p.lx, pz = r.gz + p.lz;
        const dx = Math.abs(px - baseX), dz = Math.abs(pz - baseZ);
        const faceBonusX = (p.dz !== 0 && Math.sign(baseZ - pz) === p.dz) ? -0.35 : 0;
        const faceBonusZ = (p.dx !== 0 && Math.sign(baseX - px) === p.dx) ? -0.35 : 0;
        const sx = dx + connBonus + faceBonusX + (p.dz === 0 ? 0.45 : 0);
        const sz = dz + connBonus + faceBonusZ + (p.dx === 0 ? 0.45 : 0);
        if (dx <= 2.25 && sx < bestScoreX) { bestScoreX = sx; snapX = px; }
        if (dz <= 2.25 && sz < bestScoreZ) { bestScoreZ = sz; snapZ = pz; }
      }
    }
    for (const n of state.nodes) {
      if (n.id === ignoreNodeId) continue;
      const connBonus = partners.has(n.id) ? -0.65 : 0;
      const dx = Math.abs(n.gx - baseX), dz = Math.abs(n.gz - baseZ);
      const sx = dx + connBonus, sz = dz + connBonus;
      if (dx <= 2.25 && sx < bestScoreX) { bestScoreX = sx; snapX = n.gx; }
      if (dz <= 2.25 && sz < bestScoreZ) { bestScoreZ = sz; snapZ = n.gz; }
    }

    const tryX = snapX !== null ? snapX : baseX;
    const tryZ = snapZ !== null ? snapZ : baseZ;
    const freeOk = checkNodePlacement(baseX, baseZ, nodeBaseY, ignoreNodeId).valid;
    if (!freeOk || checkNodePlacement(tryX, tryZ, nodeBaseY, ignoreNodeId).valid) {
      gx = tryX; gz = tryZ;
    } else {
      if (snapX !== null && checkNodePlacement(snapX, baseZ, nodeBaseY, ignoreNodeId).valid) gx = snapX;
      if (snapZ !== null && checkNodePlacement(gx, snapZ, nodeBaseY, ignoreNodeId).valid) gz = snapZ;
    }
    if (snapX !== null && gx === snapX) guides.push({ axis: "x", val: gx + 0.5, kind: "portal" });
    if (snapZ !== null && gz === snapZ) guides.push({ axis: "z", val: gz + 0.5, kind: "portal" });
  }
  return { gx, gz, docked: false, guides };
}

function buildUsedCorridorSet(excludeConnId = null) {
  const used = new Set();
  for (const c of state.connections) {
    if (c.id === excludeConnId || !c.path) continue;
    for (const pt of c.path) used.add(`${pt.x},${pt.z}`);
  }
  return used;
}

function astarCorridor2D(sx, sz, gx, gz, owner, existingCorridors, avoidCross) {
  const W = state.canvasW, H = state.canvasH, total = W * H;
  if (sx < 0 || sz < 0 || gx < 0 || gz < 0 || sx >= W || sz >= H || gx >= W || gz >= H) return null;
  const si = sz * W + sx, gi = gz * W + gx;
  if (owner[si] !== -1 || owner[gi] !== -1) return null;

  const gScore = new Float32Array(total).fill(1e9);
  const came = new Int32Array(total).fill(-1);
  const dirA = new Int8Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const hf = [], hi = [];
  const push = (f, idx) => {
    let k = hf.length; hf.push(f); hi.push(idx);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (hf[p] <= hf[k]) break;
      [hf[p], hf[k]] = [hf[k], hf[p]];
      [hi[p], hi[k]] = [hi[k], hi[p]];
      k = p;
    }
  };
  const pop = () => {
    const top = hi[0], lf = hf.pop(), li = hi.pop();
    if (hf.length) {
      hf[0] = lf; hi[0] = li;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < hf.length && hf[l] < hf[m]) m = l;
        if (r < hf.length && hf[r] < hf[m]) m = r;
        if (m === k) break;
        [hf[m], hf[k]] = [hf[k], hf[m]];
        [hi[m], hi[k]] = [hi[k], hi[m]];
        k = m;
      }
    }
    return top;
  };

  gScore[si] = 0;
  push(Math.abs(sx - gx) + Math.abs(sz - gz), si);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let iterations = 0;
  const maxIter = Math.min(30000, W * H * 2);

  while (hf.length && iterations++ < maxIter) {
    const cur = pop();
    if (closed[cur]) continue;
    if (cur === gi) {
      const path = [];
      for (let t = cur; t !== -1; t = came[t]) {
        path.push({ x: t % W, z: (t / W) | 0 });
      }
      return path.reverse();
    }
    closed[cur] = 1;
    const cx = cur % W, cz = (cur / W) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + dirs[d][0], nz = cz + dirs[d][1];
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const ni = nz * W + nx;
      if (closed[ni] || owner[ni] !== -1) continue;
      let cost = 1.0;
      if (dirA[cur] !== -1 && dirA[cur] !== d) cost += 0.85;
      if (ni !== gi && ni !== si) {
        let nearRoom = false;
        for (let k = 0; k < 4; k++) {
          const hx = nx + dirs[k][0], hz = nz + dirs[k][1];
          if (hx >= 0 && hz >= 0 && hx < W && hz < H && owner[hz * W + hx] !== -1) {
            cost += 2.4;
            nearRoom = true;
            break;
          }
        }
        if (!nearRoom) {
          for (let k = 0; k < 4; k++) {
            const hx = nx + dirs[k][0] * 2, hz = nz + dirs[k][1] * 2;
            if (hx >= 0 && hz >= 0 && hx < W && hz < H && owner[hz * W + hx] !== -1) {
              cost += 0.55;
              break;
            }
          }
        }
      }
      if (existingCorridors && existingCorridors.has(`${nx},${nz}`)) {
        cost += avoidCross ? 3.2 : -0.2;
      }
      const tg = gScore[cur] + cost;
      if (tg < gScore[ni]) {
        gScore[ni] = tg;
        came[ni] = cur;
        dirA[ni] = d;
        push(tg + Math.abs(nx - gx) + Math.abs(nz - gz), ni);
      }
    }
  }
  return null;
}

function resolveEndpointWorld(entityId, portalId, otherHintPos = null) {
  const r = state.rooms.find(rm => rm.id === entityId);
  if (r) {
    const comp = compileRoomInstance(r, { faction: state.faction, substrate: state.substrate });
    const p = comp.portals.find(pt => pt.id === portalId) || comp.portals.find(pt => pt.connectable);
    if (!p) return null;
    const w = getRoomPortalWorld(r, p, comp);
    return {
      kind: "room", entity: r, portal: p, portalId: p.id,
      wx: w.wx, wz: w.wz, wy: w.wy, dx: w.dx, dz: w.dz,
      apronX: w.wx + w.dx, apronZ: w.wz + w.dz
    };
  }
  const n = state.nodes.find(nd => nd.id === entityId);
  if (n) {
    let dx = 1, dz = 0;
    const hint = (portalId && ["N", "S", "E", "W"].includes(portalId)) ? portalId : null;
    if (hint === "N") { dx = 0; dz = -1; }
    else if (hint === "S") { dx = 0; dz = 1; }
    else if (hint === "W") { dx = -1; dz = 0; }
    else if (hint === "E") { dx = 1; dz = 0; }
    else if (otherHintPos) {
      const ddx = otherHintPos.x - n.gx;
      const ddz = otherHintPos.z - n.gz;
      if (Math.abs(ddx) >= Math.abs(ddz)) { dx = Math.sign(ddx) || 1; dz = 0; }
      else { dx = 0; dz = Math.sign(ddz) || 1; }
    }
    const wx = n.gx + dx, wz = n.gz + dz;
    const apronX = Math.max(0, Math.min(state.canvasW - 1, n.gx + dx * 2));
    const apronZ = Math.max(0, Math.min(state.canvasH - 1, n.gz + dz * 2));
    return {
      kind: "node", entity: n, portal: null, portalId: hint || "auto",
      wx, wz, wy: n.baseY, dx, dz, apronX, apronZ
    };
  }
  return null;
}

function buildLPath2D(x0, z0, x1, z1, zFirst = false) {
  const pts = [{ x: x0, z: z0 }];
  let cx = x0, cz = z0;
  if (zFirst) {
    while (cz !== z1) { cz += Math.sign(z1 - cz); pts.push({ x: cx, z: cz }); }
    while (cx !== x1) { cx += Math.sign(x1 - cx); pts.push({ x: cx, z: cz }); }
  } else {
    while (cx !== x1) { cx += Math.sign(x1 - cx); pts.push({ x: cx, z: cz }); }
    while (cz !== z1) { cz += Math.sign(z1 - cz); pts.push({ x: cx, z: cz }); }
  }
  return pts;
}

function routeSegment2D(x0, z0, x1, z1, routeMode, owner, existingCorridors) {
  if (x0 === x1 && z0 === z1) return [{ x: x0, z: z0 }];
  const W = state.canvasW, H = state.canvasH;
  const isPathClearOfRooms = pts => pts.every(pt => {
    if (pt.x < 0 || pt.z < 0 || pt.x >= W || pt.z >= H) return false;
    const ov = owner[pt.z * W + pt.x];
    return ov === -1;
  });
  if (routeMode === "l_xz" || routeMode === "skybridge") {
    const lxz = buildLPath2D(x0, z0, x1, z1, false);
    if (isPathClearOfRooms(lxz)) return lxz;
  }
  if (routeMode === "l_zx") {
    const lzx = buildLPath2D(x0, z0, x1, z1, true);
    if (isPathClearOfRooms(lzx)) return lzx;
  }
  const astar = astarCorridor2D(x0, z0, x1, z1, owner, existingCorridors, state.algo.avoidCrossing);
  return astar || buildLPath2D(x0, z0, x1, z1, false);
}

function resolveConnectionStyle(conn, epA, epB, worldY) {
  let mode = conn.styleOverride && conn.styleOverride !== "auto"
    ? conn.styleOverride
    : state.algo.style;
  if (mode === "auto") {
    const tA = epA.kind === "room" ? epA.entity.type : "crossroads";
    const tB = epB.kind === "room" ? epB.entity.type : "crossroads";
    const chosen = chooseConnectorStyle(
      { roleTag: tA === "ingress" ? "ingress" : tA === "antechamber" ? "antechamber" : "", type: tA },
      { roleTag: tB === "hangar_bay" ? "apex" : tB === "descent" ? "descent" : "", type: tB },
      worldY, !conn.isLoop, Boolean(conn.isLoop)
    );
    mode = chosen.style || "passage";
  }
  if (mode === "viaduct") return { style: "viaduct", widthM: 8.0, label: "Monumental Viaduct (8.0m)" };
  if (mode === "fortified") return { style: "fortified", widthM: 7.2, label: "Fortified Span (7.2m)" };
  if (mode === "catwalk") return { style: "catwalk", widthM: 6.0, label: "Wide Bridge (6.0m)" };
  return { style: "passage", widthM: 6.4, label: "Grand Causeway (6.4m)" };
}

function routeSingleConnection(conn, owner, existingCorridors) {
  const preA = state.rooms.find(r => r.id === conn.fromRoomId) || state.nodes.find(n => n.id === conn.fromRoomId);
  const preB = state.rooms.find(r => r.id === conn.toRoomId) || state.nodes.find(n => n.id === conn.toRoomId);
  if (!preA || !preB) { conn.kind = "broken"; conn.path = []; return; }

  const hintB = conn.waypoints && conn.waypoints.length ? conn.waypoints[0] : { x: preB.gx, z: preB.gz };
  const hintA = conn.waypoints && conn.waypoints.length ? conn.waypoints[conn.waypoints.length - 1] : { x: preA.gx, z: preA.gz };
  const wA = resolveEndpointWorld(conn.fromRoomId, conn.fromPortalId, hintB);
  const wB = resolveEndpointWorld(conn.toRoomId, conn.toPortalId, hintA);
  if (!wA || !wB) { conn.kind = "broken"; conn.path = []; return; }

  if (wA.kind === "room") conn.fromPortalId = wA.portalId;
  if (wB.kind === "room") conn.toPortalId = wB.portalId;

  // Lift towers natively accept corridors at the incoming room's elevation and bridge vertically inside the tower
  let yA = wA.wy, yB = wB.wy;
  if (wA.kind === "node" && wA.entity.nodeType === "lift_tower" && wB.kind !== "node") {
    yA = wB.wy;
  } else if (wB.kind === "node" && wB.entity.nodeType === "lift_tower" && wA.kind !== "node") {
    yB = wA.wy;
  }
  if (wA.kind === "node" && wA.entity.nodeType === "lift_tower") {
    wA.entity._activeMinY = Math.min(wA.entity._activeMinY ?? wA.entity.baseY, yA);
    wA.entity._activeMaxY = Math.max(wA.entity._activeMaxY ?? wA.entity.baseY, yA);
    (wA.entity._linkedElevs = wA.entity._linkedElevs || new Set([wA.entity.baseY])).add(yA);
  }
  if (wB.kind === "node" && wB.entity.nodeType === "lift_tower") {
    wB.entity._activeMinY = Math.min(wB.entity._activeMinY ?? wB.entity.baseY, yB);
    wB.entity._activeMaxY = Math.max(wB.entity._activeMaxY ?? wB.entity.baseY, yB);
    (wB.entity._linkedElevs = wB.entity._linkedElevs || new Set([wB.entity.baseY])).add(yB);
  }

  conn.resolvedStyle = resolveConnectionStyle(conn, wA, wB, Math.max(yA, yB));
  conn.fromWorld = { x: wA.wx, z: wA.wz, y: yA, dx: wA.dx, dz: wA.dz, apronX: wA.apronX, apronZ: wA.apronZ, kind: wA.kind };
  conn.toWorld = { x: wB.wx, z: wB.wz, y: yB, dx: wB.dx, dz: wB.dz, apronX: wB.apronX, apronZ: wB.apronZ, kind: wB.kind };
  conn.stairSegments = [];
  conn.lifts = [];
  conn.midpointHandles = [];
  conn.resolvedWaypoints = [];
  conn.anchorPathIndices = [];

  const wps = Array.isArray(conn.waypoints) ? conn.waypoints : [];
  const routeMode = conn.routeMode || "astar";
  const transMode = conn.transMode || "auto";
  const yOff = Number(conn.yOffset || 0);

  // Flush opposite portals (only when no intermediate waypoints)
  if (!wps.length && wA.wx + wA.dx === wB.wx && wA.wz + wA.dz === wB.wz && wA.dx === -wB.dx && wA.dz === -wB.dz) {
    conn.path = [];
    if (yA === yB) {
      conn.kind = "flush_threshold";
    } else {
      conn.kind = "vertical_lift";
      conn.lifts.push({ x: (wA.wx + wB.wx) * 0.5, z: (wA.wz + wB.wz) * 0.5, y0: yA, y1: yB });
    }
    return;
  }

  const anchors = [
    { x: wA.apronX, z: wA.apronZ, y: yA, isEndpoint: true },
    ...wps.map(wp => ({
      id: wp.id,
      x: Math.max(1, Math.min(state.canvasW - 2, Math.round(wp.x))),
      z: Math.max(1, Math.min(state.canvasH - 2, Math.round(wp.z))),
      y: (wp.y !== null && wp.y !== undefined) ? Number(wp.y) : null,
      feature: wp.feature || "bend"
    })),
    { x: wB.apronX, z: wB.apronZ, y: yB, isEndpoint: true }
  ];

  // Fill auto elevations for waypoints without explicit Y
  for (let i = 1; i < anchors.length - 1; i++) {
    if (anchors[i].y === null) {
      const t = i / (anchors.length - 1);
      anchors[i].y = Math.round(yA + (yB - yA) * t) + yOff;
    }
  }
  if (routeMode === "skybridge" && anchors.length === 2) {
    const bridgeY = Math.max(yA, yB) + Math.max(1, yOff || 1);
    anchors[0].y = bridgeY;
    anchors[1].y = bridgeY;
  }

  // Route segments between anchors
  const fullPts = [];
  const anchorIndices = [];
  for (let s = 0; s < anchors.length - 1; s++) {
    const a0 = anchors[s], a1 = anchors[s + 1];
    const seg = routeSegment2D(a0.x, a0.z, a1.x, a1.z, routeMode, owner, existingCorridors);
    if (s === 0) {
      anchorIndices.push(0);
      for (const p of seg) fullPts.push({ x: p.x, z: p.z, y: a0.y });
    } else {
      for (let k = 1; k < seg.length; k++) fullPts.push({ x: seg[k].x, z: seg[k].z, y: a0.y });
    }
    anchorIndices.push(Math.max(0, fullPts.length - 1));
  }
  conn.anchorPathIndices = anchorIndices;

  // Assign elevation & stair / lift transitions per anchor-to-anchor segment
  let usedStairs = false, usedLift = false;
  for (let s = 0; s < anchors.length - 1; s++) {
    const idx0 = anchorIndices[s], idx1 = anchorIndices[s + 1];
    const segY0 = anchors[s].y, segY1 = anchors[s + 1].y;
    const segLen = idx1 - idx0 + 1;
    const dy = segY1 - segY0;
    const absDy = Math.abs(dy);

    if (absDy === 0) {
      for (let i = idx0; i <= idx1; i++) fullPts[i].y = segY0;
    } else if ((transMode === "stairs" && segLen >= absDy + 1) || (transMode === "auto" && segLen >= absDy * 2 + 2)) {
      usedStairs = true;
      const stepDir = Math.sign(dy);
      const stepPositions = [];
      const stride = segLen / (absDy + 1);
      for (let k = 1; k <= absDy; k++) {
        let pos = idx0 + Math.max(1, Math.min(segLen - 2, Math.round(k * stride)));
        if (stepPositions.length && pos <= stepPositions[stepPositions.length - 1] + 1) {
          pos = Math.min(idx1 - 1, stepPositions[stepPositions.length - 1] + 2);
        }
        stepPositions.push(pos);
      }
      let curY = segY0;
      for (let i = idx0; i <= idx1; i++) {
        if (stepPositions.includes(i)) {
          const prevY = curY;
          curY += stepDir;
          conn.stairSegments.push({ fromIdx: Math.max(idx0, i - 1), toIdx: i, fromY: prevY, toY: curY });
        }
        fullPts[i].y = curY;
      }
      if (fullPts[idx1].y !== segY1) {
        conn.lifts.push({ x: fullPts[idx1].x, z: fullPts[idx1].z, y0: fullPts[idx1].y, y1: segY1 });
        usedLift = true;
      }
    } else {
      usedLift = true;
      const midIdx = idx0 + Math.floor((idx1 - idx0) / 2);
      for (let i = idx0; i <= idx1; i++) fullPts[i].y = i < midIdx ? segY0 : segY1;
      conn.lifts.push({ x: fullPts[midIdx].x, z: fullPts[midIdx].z, y0: segY0, y1: segY1 });
    }

    // Midpoint '+' handle for every segment of length >= 4
    if (idx1 - idx0 >= 3) {
      const mid = Math.floor((idx0 + idx1) / 2);
      conn.midpointHandles.push({ segIdx: s, x: fullPts[mid].x, z: fullPts[mid].z, pathIdx: mid });
    }
  }

  // Skybridge vertical connections at endpoints if elevated above portal Y
  if (routeMode === "skybridge" && fullPts.length) {
    if (yA !== anchors[0].y) {
      conn.lifts.push({ x: fullPts[0].x, z: fullPts[0].z, y0: yA, y1: anchors[0].y });
      usedLift = true;
    }
    if (yB !== anchors[anchors.length - 1].y) {
      const last = fullPts.length - 1;
      conn.lifts.push({ x: fullPts[last].x, z: fullPts[last].z, y0: yB, y1: anchors[anchors.length - 1].y });
      usedLift = true;
    }
  }

  // Track resolved waypoint world coordinates & lift features
  for (let i = 0; i < wps.length; i++) {
    const pIdx = anchorIndices[i + 1];
    const wp = wps[i];
    const resolvedY = fullPts[pIdx] ? fullPts[pIdx].y : anchors[i + 1].y;
    conn.resolvedWaypoints.push({
      ...wp,
      pathIdx: pIdx,
      worldY: resolvedY
    });
    if (wp.feature === "lift" && !conn.lifts.some(l => l.x === wp.x && l.z === wp.z)) {
      conn.lifts.push({ x: wp.x, z: wp.z, y0: resolvedY, y1: resolvedY + 1 });
    }
  }

  conn.path = fullPts;
  conn.kind = routeMode === "skybridge" ? "skybridge"
    : usedStairs ? "stair_corridor"
    : usedLift ? "lift_corridor"
    : "corridor";
}

function rerouteAllConnections() {
  for (const n of state.nodes) {
    n._activeMinY = n.baseY;
    n._activeMaxY = n.baseY;
    n._linkedElevs = new Set([n.baseY]);
  }
  const owner = buildRoomOccupancyGrid();
  const used = new Set();
  for (const conn of state.connections) {
    routeSingleConnection(conn, owner, used);
    if (conn.path) {
      for (const pt of conn.path) used.add(`${pt.x},${pt.z}`);
    }
  }
}

function splitConnectionWithNode(connId, node) {
  const idx = state.connections.findIndex(c => c.id === connId);
  if (idx < 0 || !node) return false;
  const orig = state.connections[idx];
  const wps = orig.waypoints || [];
  let splitWpIdx = wps.length;
  if (orig.path && orig.anchorPathIndices && wps.length) {
    let bestPathIdx = 0, bestD = 999999;
    orig.path.forEach((pt, pi) => {
      const d = Math.hypot(pt.x - node.gx, pt.z - node.gz);
      if (d < bestD) { bestD = d; bestPathIdx = pi; }
    });
    splitWpIdx = 0;
    for (let i = 0; i < wps.length; i++) {
      if ((orig.anchorPathIndices[i + 1] || 0) < bestPathIdx) splitWpIdx = i + 1;
    }
  }
  state.connections.splice(idx, 1);
  const c1 = createConnection(orig.fromRoomId, orig.fromPortalId, node.id, "auto", {
    isAuto: orig.isAuto, isLoop: orig.isLoop, styleOverride: orig.styleOverride,
    routeMode: orig.routeMode, transMode: orig.transMode, yOffset: orig.yOffset,
    waypoints: wps.slice(0, splitWpIdx)
  });
  const c2 = createConnection(node.id, "auto", orig.toRoomId, orig.toPortalId, {
    isAuto: orig.isAuto, isLoop: orig.isLoop, styleOverride: orig.styleOverride,
    routeMode: orig.routeMode, transMode: orig.transMode, yOffset: orig.yOffset,
    waypoints: wps.slice(splitWpIdx)
  });
  return [c1, c2];
}

function findBestPortalPairBetween(rA, rB) {
  const cA = compileRoomInstance(rA, { faction: state.faction, substrate: state.substrate });
  const cB = compileRoomInstance(rB, { faction: state.faction, substrate: state.substrate });
  const pListA = cA.portals.filter(p => p.connectable);
  const pListB = cB.portals.filter(p => p.connectable);
  let best = null;
  for (const pA of pListA) {
    const wA = getRoomPortalWorld(rA, pA, cA);
    const linkedA = isPortalLinked(rA.id, pA.id);
    for (const pB of pListB) {
      const wB = getRoomPortalWorld(rB, pB, cB);
      const linkedB = isPortalLinked(rB.id, pB.id);
      const isFlush = wA.wx + wA.dx === wB.wx && wA.wz + wA.dz === wB.wz && wA.dx === -wB.dx && wA.dz === -wB.dz;
      const dist = isFlush ? 0 : (Math.abs((wA.wx + wA.dx) - (wB.wx + wB.dx)) + Math.abs((wA.wz + wA.dz) - (wB.wz + wB.dz)));
      const cost = dist + Math.abs(wA.wy - wB.wy) * 3.0 + (linkedA ? 24 : 0) + (linkedB ? 24 : 0);
      if (!best || cost < best.cost) {
        best = { pA, pB, cost, isFlush };
      }
    }
  }
  return best;
}

function createConnection(fromRoomId, fromPortalId, toRoomId, toPortalId, opts = {}) {
  if (fromRoomId === toRoomId) return null;
  const dup = state.connections.find(c =>
    (c.fromRoomId === fromRoomId && c.fromPortalId === fromPortalId && c.toRoomId === toRoomId && c.toPortalId === toPortalId) ||
    (c.fromRoomId === toRoomId && c.fromPortalId === toPortalId && c.toRoomId === fromRoomId && c.toPortalId === fromPortalId)
  );
  if (dup) return dup;
  const conn = {
    id: `c_${state.nextConnSeq++}`,
    fromRoomId, fromPortalId: fromPortalId || "auto",
    toRoomId, toPortalId: toPortalId || "auto",
    isAuto: Boolean(opts.isAuto),
    isLoop: Boolean(opts.isLoop),
    styleOverride: opts.styleOverride || "auto",
    routeMode: opts.routeMode || "astar",
    transMode: opts.transMode || "auto",
    yOffset: Number(opts.yOffset || 0),
    waypoints: Array.isArray(opts.waypoints) ? opts.waypoints : [],
    kind: "corridor",
    path: [],
    stairSegments: [],
    lifts: [],
    midpointHandles: [],
    resolvedWaypoints: [],
    anchorPathIndices: []
  };
  state.connections.push(conn);
  return conn;
}

function autoLinkFlushNeighbors(targetRoomId = null) {
  if (!state.snap.autoLinkFlush) return 0;
  let added = 0;
  for (let i = 0; i < state.rooms.length; i++) {
    const rA = state.rooms[i];
    if (targetRoomId && rA.id !== targetRoomId) continue;
    const cA = compileRoomInstance(rA, { faction: state.faction, substrate: state.substrate });
    for (const pA of cA.portals) {
      if (!pA.connectable) continue;
      const wA = getRoomPortalWorld(rA, pA, cA);
      for (let j = 0; j < state.rooms.length; j++) {
        if (i === j) continue;
        const rB = state.rooms[j];
        const cB = compileRoomInstance(rB, { faction: state.faction, substrate: state.substrate });
        for (const pB of cB.portals) {
          if (!pB.connectable) continue;
          const wB = getRoomPortalWorld(rB, pB, cB);
          if (wA.wx + wA.dx === wB.wx && wA.wz + wA.dz === wB.wz && wA.dx === -wB.dx && wA.dz === -wB.dz) {
            const exists = state.connections.some(c =>
              (c.fromRoomId === rA.id && c.fromPortalId === pA.id && c.toRoomId === rB.id && c.toPortalId === pB.id) ||
              (c.fromRoomId === rB.id && c.fromPortalId === pB.id && c.toRoomId === rA.id && c.toPortalId === pA.id)
            );
            if (!exists) {
              createConnection(rA.id, pA.id, rB.id, pB.id, { isAuto: false, isLoop: false });
              added++;
            }
          }
        }
      }
      // Also auto-link room portals sitting flush against Connector Node cardinal sockets
      for (const n of state.nodes) {
        const edge = wA.dx === 1 ? "W" : wA.dx === -1 ? "E" : wA.dz === 1 ? "N" : "S";
        if (wA.wx + wA.dx === n.gx - wA.dx && wA.wz + wA.dz === n.gz - wA.dz) {
          const exists = state.connections.some(c =>
            (c.fromRoomId === rA.id && c.fromPortalId === pA.id && c.toRoomId === n.id) ||
            (c.toRoomId === rA.id && c.toPortalId === pA.id && c.fromRoomId === n.id)
          );
          if (!exists) {
            createConnection(rA.id, pA.id, n.id, edge, { isAuto: false, isLoop: false });
            added++;
          }
        }
      }
    }
  }
  return added;
}

function autoConnectRooms() {
  if (state.rooms.length < 2) {
    
    return;
  }
  if (!state.algo.keepManual) {
    state.connections = [];
  } else {
    state.connections = state.connections.filter(c => !c.isAuto);
  }
  autoLinkFlushNeighbors();

  // Union-find over existing connections (including standalone Connector Nodes!)
  const allEntities = [...state.rooms.map(r => r.id), ...state.nodes.map(n => n.id)];
  const parent = new Map(allEntities.map(id => [id, id]));
  const find = id => {
    while (parent.get(id) !== id) {
      parent.set(id, parent.get(parent.get(id)));
      id = parent.get(id);
    }
    return id;
  };
  const union = (a, b) => {
    if (!parent.has(a) || !parent.has(b)) return false;
    const ra = find(a), rb = find(b);
    if (ra === rb) return false;
    parent.set(ra, rb);
    return true;
  };
  const adj = new Map(allEntities.map(id => [id, new Set()]));
  for (const c of state.connections) {
    union(c.fromRoomId, c.toRoomId);
    if (adj.has(c.fromRoomId) && adj.has(c.toRoomId)) {
      adj.get(c.fromRoomId).add(c.toRoomId);
      adj.get(c.toRoomId).add(c.fromRoomId);
    }
  }

  let addedCount = 0;
  const mode = state.algo.mode;

  if (mode === "chain") {
    // Nearest-neighbor chain starting from ingress or first room
    const startIdx = Math.max(0, state.rooms.findIndex(r => r.type === "ingress"));
    const ordered = [state.rooms[startIdx]];
    const remaining = new Set(state.rooms.filter((_, i) => i !== startIdx));
    while (remaining.size) {
      const cur = ordered[ordered.length - 1];
      let nextRoom = null, nextPair = null;
      for (const cand of remaining) {
        const pair = findBestPortalPairBetween(cur, cand);
        if (pair && (!nextPair || pair.cost < nextPair.cost)) {
          nextRoom = cand; nextPair = pair;
        }
      }
      if (!nextRoom) break;
      remaining.delete(nextRoom);
      ordered.push(nextRoom);
      if (union(cur.id, nextRoom.id)) {
        createConnection(cur.id, nextPair.pA.id, nextRoom.id, nextPair.pB.id, { isAuto: true });
        adj.get(cur.id).add(nextRoom.id);
        adj.get(nextRoom.id).add(cur.id);
        addedCount++;
      }
    }
  } else {
    // Kruskal MST over remaining components
    const edges = [];
    for (let i = 0; i < state.rooms.length; i++) {
      for (let j = i + 1; j < state.rooms.length; j++) {
        const rA = state.rooms[i], rB = state.rooms[j];
        const pair = findBestPortalPairBetween(rA, rB);
        if (pair) edges.push({ rA, rB, pair });
      }
    }
    edges.sort((a, b) => a.pair.cost - b.pair.cost);
    for (const e of edges) {
      if (union(e.rA.id, e.rB.id)) {
        const freshPair = findBestPortalPairBetween(e.rA, e.rB);
        createConnection(e.rA.id, freshPair.pA.id, e.rB.id, freshPair.pB.id, { isAuto: true });
        adj.get(e.rA.id).add(e.rB.id);
        adj.get(e.rB.id).add(e.rA.id);
        addedCount++;
      }
    }
  }

  // Extra tactical loops (or nearest_open mode)
  const loopTarget = mode === "nearest_open" ? Math.max(2, state.algo.extraLoops + 2)
    : mode === "mst_loops" ? state.algo.extraLoops : 0;

  if (loopTarget > 0) {
    const hopDist = (startId, targetId) => {
      const dist = new Map([[startId, 0]]);
      const q = [startId];
      for (let i = 0; i < q.length; i++) {
        const u = q[i], d = dist.get(u);
        if (u === targetId) return d;
        for (const v of (adj.get(u) || [])) {
          if (!dist.has(v)) { dist.set(v, d + 1); q.push(v); }
        }
      }
      return 999;
    };

    for (let l = 0; l < loopTarget; l++) {
      let bestLoop = null;
      for (let i = 0; i < state.rooms.length; i++) {
        for (let j = i + 1; j < state.rooms.length; j++) {
          const rA = state.rooms[i], rB = state.rooms[j];
          if (adj.get(rA.id).has(rB.id)) continue;
          const hops = hopDist(rA.id, rB.id);
          if (mode === "mst_loops" && state.rooms.length >= 4 && hops < 3) continue;
          const pair = findBestPortalPairBetween(rA, rB);
          if (!pair) continue;
          if (!bestLoop || pair.cost < bestLoop.pair.cost) bestLoop = { rA, rB, pair };
        }
      }
      if (!bestLoop) break;
      createConnection(bestLoop.rA.id, bestLoop.pair.pA.id, bestLoop.rB.id, bestLoop.pair.pB.id, { isAuto: true, isLoop: true });
      adj.get(bestLoop.rA.id).add(bestLoop.rB.id);
      adj.get(bestLoop.rB.id).add(bestLoop.rA.id);
      addedCount++;
    }
  }

  rerouteAllConnections();
  
  
  showToast(`Auto-connected ${state.rooms.length} rooms (+${addedCount} links)`);
}

function computeDungeonAudit() {
  const n = state.rooms.length;
  const nodeCount = state.nodes.length;
  if (!n && !nodeCount) {
    return {
      rooms: 0, nodes: 0, components: 0, connected: true,
      connections: 0, openPortals: 0, corridorTiles: 0,
      stairs: 0, lifts: 0, loops: 0, waypoints: 0, minY: 0, maxY: 0
    };
  }
  const allIds = [...state.rooms.map(r => r.id), ...state.nodes.map(nd => nd.id)];
  const adj = new Map(allIds.map(id => [id, []]));
  for (const c of state.connections) {
    if (adj.has(c.fromRoomId) && adj.has(c.toRoomId)) {
      adj.get(c.fromRoomId).push(c.toRoomId);
      adj.get(c.toRoomId).push(c.fromRoomId);
    }
  }
  const seen = new Set();
  let components = 0;
  for (const r of state.rooms) {
    if (seen.has(r.id)) continue;
    components++;
    const q = [r.id]; seen.add(r.id);
    for (let i = 0; i < q.length; i++) {
      for (const nxt of (adj.get(q[i]) || [])) {
        if (!seen.has(nxt)) { seen.add(nxt); q.push(nxt); }
      }
    }
  }
  let openPortals = 0, minY = 99, maxY = -99;
  for (const r of state.rooms) {
    const comp = compileRoomInstance(r, { faction: state.faction, substrate: state.substrate });
    minY = Math.min(minY, r.baseY + comp.localMinY);
    maxY = Math.max(maxY, r.baseY + comp.localMaxY);
    for (const p of comp.portals) {
      if (p.connectable && !isPortalLinked(r.id, p.id)) openPortals++;
    }
  }
  for (const nd of state.nodes) {
    minY = Math.min(minY, nd._activeMinY ?? nd.baseY);
    maxY = Math.max(maxY, nd._activeMaxY ?? nd.baseY);
  }
  if (minY > maxY) { minY = 0; maxY = 0; }
  let corridorTiles = 0, stairs = 0, lifts = 0, loops = 0, waypoints = 0;
  for (const c of state.connections) {
    corridorTiles += (c.path ? c.path.length : 0);
    stairs += (c.stairSegments ? c.stairSegments.length : 0);
    lifts += (c.lifts ? c.lifts.length : 0);
    waypoints += (c.waypoints ? c.waypoints.length : 0);
    if (c.isLoop) loops++;
  }
  return {
    rooms: n, nodes: nodeCount, components, connected: components <= 1,
    connections: state.connections.length, openPortals,
    corridorTiles, stairs, lifts, loops, waypoints, minY, maxY
  };
}


function makeRoomObject(type, gx, gz, baseY = 0, rot = 0, opts = {}) {
  const cat = ROOM_CATALOG_MAP[type] || ROOM_CATALOG[0];
  const num = state.nextRoomSeq++;
  return {
    id: `r_${num}`,
    type: cat.id,
    label: opts.label || `#${num} ${cat.label.replace(/^\d+\.\s*|^Hub \d+\.\s*|^Sim \d+\.\s*|^Trap \d+\.\s*|^Puzzle \d+\.\s*|^L\d+\.\s*/, "")}`,
    gx, gz,
    baseY,
    rot: ((rot % 4) + 4) % 4,
    w: opts.w || cat.defW,
    h: opts.h || cat.defH,
    faction: opts.faction || "", // "" inherits global faction
    seed: opts.seed || `rm-${num}`,
    portalMode: opts.portalMode || "preset",
    exitPos: opts.exitPos || "N_center",
    exitElev: opts.exitElev ?? 1,
    mech: opts.mech || cat.mech,
    beh: opts.beh || cat.beh,
    rotPhase: opts.rotPhase || 0,
    customPortals: opts.customPortals || []
  };
}

function snapNewRoomToPortal(targetRoomId, targetPortalId, newType, gapOverride = null) {
  const targetRoom = state.rooms.find(r => r.id === targetRoomId);
  if (!targetRoom) return null;
  const targetComp = compileRoomInstance(targetRoom, { faction: state.faction, substrate: state.substrate });
  const pT = targetComp.portals.find(p => p.id === targetPortalId);
  if (!pT || !pT.connectable) return null;

  const gap = gapOverride !== null ? gapOverride : state.snap.gap;
  const cat = ROOM_CATALOG_MAP[newType] || ROOM_CATALOG[0];
  let best = null;
  for (let candRot = 0; candRot < 4; candRot++) {
    const draft = makeRoomObject(cat.id, 0, 0, 0, candRot);
    // Roll back sequence if not placed
    state.nextRoomSeq--;
    const candComp = compileRoomInstance(draft, { faction: state.faction, substrate: state.substrate });
    for (const pM of candComp.portals) {
      if (!pM.connectable || pM.dx !== -pT.dx || pM.dz !== -pT.dz) continue;
      const wantMx = targetRoom.gx + pT.lx + pT.dx * (gap + 1);
      const wantMz = targetRoom.gz + pT.lz + pT.dz * (gap + 1);
      const gx = wantMx - pM.lx;
      const gz = wantMz - pM.lz;
      const baseY = state.snap.autoMatchY
        ? Math.max(-5, Math.min(5, (targetRoom.baseY + pT.localY) - pM.localY))
        : state.draftBaseY;
      const chk = checkRoomPlacement(candComp, gx, gz, baseY);
      if (!chk.valid) continue;
      const prefScore = (pM.role === "ingress" ? 0 : 1) + (candRot === 0 ? 0 : 0.2);
      if (!best || prefScore < best.score) {
        best = { gx, gz, baseY, candRot, pM, score: prefScore };
      }
    }
  }
  if (!best) {
    
    return null;
  }
  const newRoom = makeRoomObject(cat.id, best.gx, best.gz, best.baseY, best.candRot);
  state.rooms.push(newRoom);
  createConnection(targetRoom.id, pT.id, newRoom.id, best.pM.id, { isAuto: false });
  autoLinkFlushNeighbors(newRoom.id);
  rerouteAllConnections();
  state.selectedRoomId = newRoom.id;
  state.selectedConnId = null;
  
  
  showToast(`Snapped ${newRoom.label} onto ${targetRoom.label} (${pT.edge})`);
  return newRoom;
}

function getMixPool(mix) {
  if (mix === 'single_plane') return SINGLE_PLANE_POOL;
  if (mix === "hubs") return ROOM_CATALOG.filter(c => c.group === "hub").map(c => c.id);
  if (mix === "sim") return ROOM_CATALOG.filter(c => c.group === "sim").map(c => c.id);
  if (mix === "traps") return ROOM_CATALOG.filter(c => c.group === "trap").map(c => c.id);
  if (mix === "puzzles") return ROOM_CATALOG.filter(c => c.group === "puzzle").map(c => c.id);
  if (mix === "strata") return ROOM_CATALOG.filter(c => c.group === "stratum").map(c => c.id);
  if (mix === "standard") return ROOM_CATALOG.filter(c => c.group === "standard" && !["ingress", "descent"].includes(c.id)).map(c => c.id);
  return ROOM_CATALOG.filter(c => !["ingress", "descent"].includes(c.id)).map(c => c.id);
}

function generateSnapDungeon(seedOverride = null) {
  const seed = seedOverride || state.gen.seed || "snap-aether-01";
  const rand = createRng(seed);
  const count = Math.max(3, Math.min(14, state.gen.count));
  const pool = getMixPool(state.gen.mix);

  state.rooms = [];
  state.nodes = [];
  state.connections = [];
  state.nextRoomSeq = 1;
  state.nextNodeSeq = 1;
  state.nextConnSeq = 1;
  state.selectedRoomId = null;
  state.selectedNodeId = null;
  state.selectedConnId = null;
  state.selectedWaypoint = null;

  // Pick initial anchor room near canvas center
  const startType = (state.gen.mix === "balanced" || state.gen.mix === "single_plane") ? "ingress" : pool[Math.floor(rand() * pool.length)];
  const startCat = ROOM_CATALOG_MAP[startType];
  const r0 = makeRoomObject(startType, (state.canvasW >> 1) - (startCat.defW >> 1), Math.min(state.canvasH - startCat.defH - 4, Math.floor(state.canvasH * 0.62)), 0, 0, {
    seed: `${seed}-0`
  });
  state.rooms.push(r0);

  // Curated balanced starter sequence on first call or balanced mix
  const balancedDefaults = ["foundry_volume_shaft", "sim_mezzanine", "sunken_cistern_plaza", "trap_arrow_gauntlet", "puz_hydro_dynamo", "ziggurat", "descent"];

  for (let idx = 1; idx < count; idx++) {
    let pickType;
    if (idx === count - 1 && (state.gen.mix === "balanced" || state.gen.mix === "single_plane")) {
      pickType = "descent";
    } else if (state.gen.mix === "balanced" && idx - 1 < balancedDefaults.length - 1 && rand() < 0.75) {
      pickType = balancedDefaults[(idx - 1) % (balancedDefaults.length - 1)];
    } else {
      pickType = pool[Math.floor(rand() * pool.length)];
    }

    // Gather open connectable portals across placed rooms
    const openTargets = [];
    for (const r of state.rooms) {
      const comp = compileRoomInstance(r, { faction: state.faction, substrate: state.substrate });
      for (const p of comp.portals) {
        if (p.connectable && !isPortalLinked(r.id, p.id)) {
          openTargets.push({ room: r, portal: p });
        }
      }
    }
    // Shuffle open targets
    for (let i = openTargets.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [openTargets[i], openTargets[j]] = [openTargets[j], openTargets[i]];
    }

    let placed = false;
    const tryGaps = state.gen.spacing === "flush" ? [0]
      : state.gen.spacing === "spaced" ? [3, 4, 5]
      : (idx % 2 === 1 ? [0, 3] : [3, 0, 4]);

    for (const gap of tryGaps) {
      for (const tgt of openTargets) {
        const candCat = ROOM_CATALOG_MAP[pickType];
        const rots = [0, 1, 2, 3].sort(() => rand() - 0.5);
        for (const candRot of rots) {
          const draft = makeRoomObject(candCat.id, 0, 0, 0, candRot, { seed: `${seed}-${idx}` });
          state.nextRoomSeq--;
          const candComp = compileRoomInstance(draft, { faction: state.faction, substrate: state.substrate });
          for (const pM of candComp.portals) {
            if (!pM.connectable || pM.dx !== -tgt.portal.dx || pM.dz !== -tgt.portal.dz) continue;
            const wantMx = tgt.room.gx + tgt.portal.lx + tgt.portal.dx * (gap + 1);
            const wantMz = tgt.room.gz + tgt.portal.lz + tgt.portal.dz * (gap + 1);
            const gx = wantMx - pM.lx;
            const gz = wantMz - pM.lz;
            const baseY = Math.max(-4, Math.min(4, (tgt.room.baseY + tgt.portal.localY) - pM.localY));
            const chk = checkRoomPlacement(candComp, gx, gz, baseY);
            if (!chk.valid) continue;
            const newRoom = makeRoomObject(candCat.id, gx, gz, baseY, candRot, { seed: `${seed}-${idx}` });
            state.rooms.push(newRoom);
            createConnection(tgt.room.id, tgt.portal.id, newRoom.id, pM.id, { isAuto: gap > 0 });
            autoLinkFlushNeighbors(newRoom.id);
            placed = true;
            break;
          }
          if (placed) break;
        }
        if (placed) break;
      }
      if (placed) break;
    }

    if (!placed) {
      // Fallback free placement inside canvas
      const candCat = ROOM_CATALOG_MAP[pickType];
      const draft = makeRoomObject(candCat.id, 0, 0, 0, 0, { seed: `${seed}-${idx}` });
      state.nextRoomSeq--;
      const candComp = compileRoomInstance(draft, { faction: state.faction, substrate: state.substrate });
      for (let t = 0; t < 40; t++) {
        const gx = 2 + Math.floor(rand() * Math.max(1, state.canvasW - candComp.w - 4));
        const gz = 2 + Math.floor(rand() * Math.max(1, state.canvasH - candComp.h - 4));
        if (checkRoomPlacement(candComp, gx, gz, 0).valid) {
          const newRoom = makeRoomObject(candCat.id, gx, gz, 0, 0, { seed: `${seed}-${idx}` });
          state.rooms.push(newRoom);
          placed = true;
          break;
        }
      }
    }
  }

  autoConnectRooms();
  
  
  showToast(`Generated ${state.rooms.length}-room Snap Dungeon (${seed})`);
}


function canPortalExtendAlong(comp, p, stepX, stepZ, mcMap = null) {
  const nx = p.lx + stepX, nz = p.lz + stepZ;
  if (nx < 0 || nz < 0 || nx >= comp.w || nz >= comp.h) return false;
  if (comp.portals.some(q => q !== p && q.lx === nx && q.lz === nz && q.dx === p.dx && q.dz === p.dz && (!comp.isMultiHub || q.localY === p.localY))) {
    return false;
  }
  const ox = nx + p.dx, oz = nz + p.dz;
  if (comp.isMultiHub) {
    const hasCell = mcMap ? mcMap.has(`${nx},${p.localY},${nz}`) : comp.bp.multiCells.some(m => m.lx === nx && m.lz === nz && m.ly === p.localY);
    const outVoid = ox < 0 || oz < 0 || ox >= comp.w || oz >= comp.h || !(mcMap ? mcMap.has(`${ox},${p.localY},${oz}`) : comp.bp.multiCells.some(m => m.lx === ox && m.lz === oz && m.ly === p.localY));
    return hasCell && outVoid;
  }
  const inside = comp.z[nz * comp.w + nx] !== 6;
  const outVoid = ox < 0 || oz < 0 || ox >= comp.w || oz >= comp.h || comp.z[oz * comp.w + ox] === 6;
  return inside && outVoid;
}

function getPortalConnectorWidth(roomId, portalId) {
  if (!roomId || !portalId) return 0;
  let width = 0;
  for (const conn of state.connections) {
    const linked =
      (conn.fromRoomId === roomId && conn.fromPortalId === portalId) ||
      (conn.toRoomId === roomId && conn.toPortalId === portalId);
    if (!linked) continue;
    width = Math.max(width, Math.max(5.8, Number(conn.resolvedStyle?.widthM) || 6.4));
  }
  return width;
}

function getPortalDoorSpan(comp, p, mcMap = null, roomId = null) {
  if (!p || p.role === "warp" || (!p.dx && !p.dz)) {
    return { negHalf: 1.32, posHalf: 1.32, negTrimTile: false, posTrimTile: false };
  }
  // Local +X after rotation.y = atan2(dx, dz) points along (dz, -dx); local -X points along (-dz, dx)
  const negTrimTile = canPortalExtendAlong(comp, p, -p.dz, p.dx, mcMap);
  const posTrimTile = canPortalExtendAlong(comp, p, p.dz, -p.dx, mcMap);
  const connectorWidth = getPortalConnectorWidth(roomId, p.id);
  const connectorHalf = connectorWidth > 0 ? (connectorWidth + 0.24) * 0.5 : 0;
  return {
    negHalf: Math.max(negTrimTile ? 1.92 : 1.32, connectorHalf),
    posHalf: Math.max(posTrimTile ? 1.92 : 1.32, connectorHalf),
    negTrimTile,
    posTrimTile
  };
}

function getWallEdgeTrimForCell(comp, lx, lz, ly, dx, dz, mcMap = null, roomId = null) {
  const matchingPortals = comp.portals.filter(p =>
    p.dx === dx && p.dz === dz &&
    (dx !== 0 ? p.lx === lx : p.lz === lz) &&
    (!comp.isMultiHub || p.localY === ly)
  );
  if (matchingPortals.some(p => p.lx === lx && p.lz === lz)) {
    return { skip: true, startFrac: 0, endFrac: 1 };
  }

  let startFrac = 0, endFrac = 1;
  for (const p of matchingPortals) {
    const connectorWidth = p.role === "warp" ? 0 : getPortalConnectorWidth(roomId, p.id);
    if (connectorWidth <= 0) {
      const stepX = dz !== 0 ? 1 : 0;
      const stepZ = dx !== 0 ? 1 : 0;
      if (p.lx === lx - stepX && p.lz === lz - stepZ &&
          canPortalExtendAlong(comp, p, stepX, stepZ, mcMap)) startFrac = 0.46;
      if (p.lx === lx + stepX && p.lz === lz + stepZ &&
          canPortalExtendAlong(comp, p, -stepX, -stepZ, mcMap)) endFrac = 0.54;
      continue;
    }

    const span = getPortalDoorSpan(comp, p, mcMap, roomId);
    const tangentSign = dx !== 0 ? -dx : dz;
    const centerOffset = dx !== 0
      ? (lz - p.lz) * tangentSign
      : (lx - p.lx) * tangentSign;
    const openingMin = -span.negHalf / CELL_SIZE;
    const openingMax = span.posHalf / CELL_SIZE;
    const openingStart = tangentSign > 0
      ? openingMin - centerOffset + 0.5
      : centerOffset + 0.5 - openingMax;
    const openingEnd = tangentSign > 0
      ? openingMax - centerOffset + 0.5
      : centerOffset + 0.5 - openingMin;
    const clippedStart = Math.max(0, openingStart);
    const clippedEnd = Math.min(1, openingEnd);
    if (clippedStart >= clippedEnd) continue;
    if (openingStart <= 0 && openingEnd >= 1) {
      return { skip: true, startFrac: 0, endFrac: 1 };
    }
    if (openingStart <= 0) startFrac = Math.max(startFrac, clippedEnd);
    else if (openingEnd >= 1) endFrac = Math.min(endFrac, clippedStart);
    else return { skip: true, startFrac: 0, endFrac: 1 };
  }
  return { skip: false, startFrac, endFrac };
}


  function compileAllRooms() {
    const map = new Map();
    for (const r of state.rooms) {
      map.set(r.id, compileRoomInstance(r, { faction: state.faction, substrate: state.substrate }));
    }
    return map;
  }

  return {
    state,
    makeRoomObject,
    makeConnectorNode,
    checkRoomPlacement,
    computeSnapCandidate,
    buildRoomOccupancyGrid,
    astarCorridor2D,
    routeSingleConnection,
    rerouteAllConnections,
    createConnection,
    autoLinkFlushNeighbors,
    autoConnectRooms,
    computeDungeonAudit,
    generateSnapDungeon,
    compileAllRooms,
    canPortalExtendAlong,
    getPortalConnectorWidth,
    getPortalDoorSpan,
    getWallEdgeTrimForCell
  };
}

/**
 * One-shot pure functional helper to generate a complete snapped & connected dungeon.
 */
export function generateSnapDungeon(opts = {}) {
  const builder = createSnapDungeonBuilder(opts);
  builder.generateSnapDungeon(opts.seed || builder.state.gen.seed);
  const compiledById = builder.compileAllRooms();
  const audit = builder.computeDungeonAudit();
  return {
    state: builder.state,
    rooms: builder.state.rooms,
    nodes: builder.state.nodes,
    connections: builder.state.connections,
    compiledById,
    audit,
    canvasW: builder.state.canvasW,
    canvasH: builder.state.canvasH,
    faction: builder.state.faction,
    seed: builder.state.gen.seed,
    helpers: {
      canPortalExtendAlong: builder.canPortalExtendAlong,
      getPortalConnectorWidth: builder.getPortalConnectorWidth,
      getPortalDoorSpan: builder.getPortalDoorSpan,
      getWallEdgeTrimForCell: builder.getWallEdgeTrimForCell
    }
  };
}
