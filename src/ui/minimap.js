const COLORS = {
  UNSEEN: '#1a2030',
  START: '#2ecc71',
  ENTRY: '#2ecc71',
  COMBAT: '#38bdf8',
  KEY_A: '#eab308',
  KEY_B: '#eab308',
  BONUS: '#a855f7',
  ANTECHAMBER: '#ef4444',
  LANDMARK: '#14b8a6',
  CLEARED: '#475569',
  EXIT: '#f59e0b',
  CORRIDOR: '#334155',
  PLAYER: '#ffffff',
  POD: '#c084fc'
};

export class Minimap {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl ? canvasEl.getContext('2d') : null;
    this.floor = null;
    this.townHub = null;
    this.scale = 1;
    this.roomStates = new Map();
    this.revealAll = false;
  }

  setTownHub(hubLayout) {
    this.townHub = hubLayout || null;
    this.floor = null;
    this.roomStates.clear();
    if (!this.canvas) return;
    if (!hubLayout) {
      this.canvas.hidden = true;
      return;
    }
    this.canvas.hidden = false;
    this.scale = this.canvas.width / hubLayout.width;
  }

  _toCanvasTransform(wb, pad = 10) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const minX = wb?.minX ?? -60;
    const maxX = wb?.maxX ?? 60;
    const minZ = wb?.minZ ?? -60;
    const maxZ = wb?.maxZ ?? 60;
    const spanX = Math.max(10, maxX - minX);
    const spanZ = Math.max(10, maxZ - minZ);
    const s = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const ox = (w - spanX * s) * 0.5 - minX * s;
    const oz = (h - spanZ * s) * 0.5 - minZ * s;
    return {
      s,
      toX: (wx) => wx * s + ox,
      toZ: (wz) => wz * s + oz
    };
  }

  renderTownHub(playerPosOrCell, grid) {
    if (!this.ctx || !this.townHub || this.canvas.hidden) return;
    const { ctx, canvas, scale, townHub } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (townHub.isVeridianHaven || grid?.isNavWorld3D) {
      const wb = townHub.bounds || townHub.worldBounds || { minX: -58, maxX: 58, minZ: -58, maxZ: 58 };
      const { s, toX, toZ } = this._toCanvasTransform(wb, 8);

      // Lush courtyard base + perimeter stonework
      const left = toX(wb.minX);
      const top = toZ(wb.minZ);
      const rectW = (wb.maxX - wb.minX) * s;
      const rectH = (wb.maxZ - wb.minZ) * s;
      ctx.fillStyle = '#1f4d2e';
      ctx.fillRect(left, top, rectW, rectH);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.strokeRect(left, top, rectW, rectH);

      // Grand cross avenues + central stone plaza
      ctx.fillStyle = '#64748b';
      ctx.fillRect(toX(-48), toZ(-5.5), 96 * s, 11 * s);
      ctx.fillRect(toX(-5.5), toZ(-48), 11 * s, 96 * s);

      // Elevated North Citadel terrace
      ctx.fillStyle = '#78716c';
      ctx.fillRect(toX(-24), toZ(-48), 48 * s, 16 * s);

      // Fountain Plaza disc
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(toX(0), toZ(0), 13 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(toX(0), toZ(0), 4.6 * s, 0, Math.PI * 2);
      ctx.fill();

      // District footprints / landmarks
      ctx.fillStyle = 'rgba(203, 213, 225, 0.25)';
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
      ctx.lineWidth = 1;
      for (const d of townHub.districts || []) {
        const b = d.bounds;
        if (!b || d.id === 'courtyard') continue;
        const dx = toX(b.minX);
        const dz = toZ(b.minZ);
        const dw = Math.max(4, (b.maxX - b.minX) * s);
        const dh = Math.max(4, (b.maxZ - b.minZ) * s);
        ctx.fillRect(dx, dz, dw, dh);
        ctx.strokeRect(dx, dz, dw, dh);
      }

      // 8 interactive hub stations
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const station of townHub.stations || []) {
        const sp = station.pos || { x: station.cell?.x ?? 0, z: station.cell?.y ?? 0 };
        const sx = toX(sp.x);
        const sz = toZ(sp.z !== undefined ? sp.z : sp.y);
        ctx.fillStyle = `#${(station.color ?? 0x38bdf8).toString(16).padStart(6, '0')}`;
        ctx.beginPath();
        ctx.arc(sx, sz, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090d14';
        ctx.fillText(station.code || station.title[0], sx, sz + 0.4);
      }

      // Player dot + outer halo
      if (playerPosOrCell) {
        const px = toX(playerPosOrCell.x ?? 0);
        const pz = toZ(playerPosOrCell.z !== undefined ? playerPosOrCell.z : (playerPosOrCell.y ?? 0));
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(px, pz, 5.0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, pz, 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (!grid?.cells) return;
    const cellPx = Math.max(1.6, scale + 0.35);
    const bounds = townHub.bounds || { minX: 0, maxX: grid.width - 1, minY: 0, maxY: grid.height - 1 };

    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      const colArr = grid.cells[x];
      if (!colArr) continue;
      for (let y = bounds.minY; y <= bounds.maxY; y++) {
        const cell = colArr[y];
        if (!cell) continue;
        if (cell.isVoid) {
          ctx.fillStyle = '#0369a1';
        } else if (cell.cover === 3) {
          ctx.fillStyle = '#475569';
        } else if (cell.cover > 0) {
          ctx.fillStyle = '#78716c';
        } else if (cell.isStair) {
          ctx.fillStyle = '#fde68a';
        } else if (cell.elevation > 0) {
          ctx.fillStyle = '#d6cbb5';
        } else {
          ctx.fillStyle = '#94a3b8';
        }
        ctx.fillRect(x * scale, y * scale, cellPx, cellPx);
      }
    }

    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const station of townHub.stations || []) {
      const sx = (station.cell.x + 0.5) * scale;
      const sy = (station.cell.y + 0.5) * scale;
      ctx.fillStyle = `#${station.color.toString(16).padStart(6, '0')}`;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090d14';
      ctx.fillText(station.code || station.title[0], sx, sy + 0.4);
    }

    if (playerPosOrCell) {
      const px = (playerPosOrCell.x + 0.5) * scale;
      const py = ((playerPosOrCell.y ?? 0) + 0.5) * scale;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  setFloor(floor) {
    this.townHub = null;
    this.floor = floor;
    this.roomStates.clear();
    if (!this.canvas) return;
    if (!floor) {
      this.canvas.hidden = true;
      return;
    }
    this.canvas.hidden = false;
    this.scale = this.canvas.width / (floor.width || 120);
    for (const room of floor.rooms || []) {
      const isStart = room.role === 'START' || room.role === 'ENTRY' || room.isStart;
      this.roomStates.set(room.id, isStart ? 'DISCOVERED' : 'UNSEEN');
    }
  }

  markDiscovered(roomId) {
    if (roomId >= 0 && this.roomStates.get(roomId) === 'UNSEEN') {
      this.roomStates.set(roomId, 'DISCOVERED');
    }
  }

  markCleared(roomId) {
    if (roomId >= 0) {
      this.roomStates.set(roomId, 'CLEARED');
    }
  }

  render(playerPos, activePods = [], grid = null) {
    if (!this.ctx || !this.floor || this.canvas.hidden) return;
    const { ctx, canvas, floor, scale } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Pure 3D NavWorld / Showcase floor vector minimap
    if (floor.isShowcaseFloor || grid?.isNavWorld3D) {
      ctx.fillStyle = '#0c1322';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      let wb = floor.worldBounds || grid?.worldBounds;
      if (!wb && floor.rooms?.length) {
        wb = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
        for (const r of floor.rooms) {
          const c = r.worldCenter || r.center || { x: 0, z: 0 };
          const rad = r.footprintRadius || 16;
          wb.minX = Math.min(wb.minX, c.x - rad);
          wb.maxX = Math.max(wb.maxX, c.x + rad);
          wb.minZ = Math.min(wb.minZ, (c.z ?? c.y ?? 0) - rad);
          wb.maxZ = Math.max(wb.maxZ, (c.z ?? c.y ?? 0) + rad);
        }
      }
      const { s, toX, toZ } = this._toCanvasTransform(wb || { minX: -60, maxX: 60, minZ: -60, maxZ: 60 }, 10);

      // Sync room discovery states from NavWorld3D if available
      if (grid?.discoveredRooms) {
        for (const r of floor.rooms || []) {
          if (grid.discoveredRooms.has(r.id) && this.roomStates.get(r.id) === 'UNSEEN') {
            this.roomStates.set(r.id, 'DISCOVERED');
          }
        }
      }

      // Draw chasm bridges / corridors
      const bridges = floor.bridges?.length ? floor.bridges : (floor.edges || []);
      for (const b of bridges) {
        const idA = typeof b.from === 'number' ? b.from : (b.roomA ?? b.a ?? b[0]);
        const idB = typeof b.to === 'number' ? b.to : (b.roomB ?? b.b ?? b[1]);
        const stA = this.roomStates.get(idA);
        const stB = this.roomStates.get(idB);
        if (!this.revealAll && stA === 'UNSEEN' && stB === 'UNSEEN') continue;

        const rA = floor.rooms[idA];
        const rB = floor.rooms[idB];
        const pA = b.fromPos || b.worldA || (rA ? { x: rA.ox ?? rA.worldCenter?.x ?? rA.center?.x ?? 0, z: rA.oz ?? rA.worldCenter?.z ?? rA.center?.z ?? 0 } : null);
        const pB = b.toPos || b.worldB || (rB ? { x: rB.ox ?? rB.worldCenter?.x ?? rB.center?.x ?? 0, z: rB.oz ?? rB.worldCenter?.z ?? rB.center?.z ?? 0 } : null);
        if (!pA || !pB) continue;

        const isSealed = Boolean(grid?.edgeById?.get(b.id)?.sealed || b.sealed || b.isSealed || b.locked);
        ctx.save();
        ctx.strokeStyle = isSealed ? '#ef4444' : ((stA !== 'UNSEEN' && stB !== 'UNSEEN') ? '#64748b' : '#334155');
        ctx.lineWidth = Math.max(2, (b.widthMeters || 3.4) * s * 0.72);
        if (isSealed) ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(toX(pA.x), toZ(pA.z ?? pA.y ?? 0));
        ctx.lineTo(toX(pB.x), toZ(pB.z ?? pB.y ?? 0));
        ctx.stroke();
        ctx.restore();
      }

      // Draw discovered rooms + vertical tier rim
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const room of floor.rooms || []) {
        const state = this.roomStates.get(room.id);
        if (!this.revealAll && state === 'UNSEEN') continue;

        const rx = room.ox ?? room.worldCenter?.x ?? room.center?.x ?? 0;
        const rz = room.oz ?? room.worldCenter?.z ?? room.center?.z ?? room.center?.y ?? 0;
        const rad = Math.max(4.5, (room.footprintRadius || 20) * s * 0.65);
        const cx = toX(rx);
        const cz = toZ(rz);
        const role = room.role || 'COMBAT';

        ctx.fillStyle = state === 'CLEARED' ? COLORS.CLEARED : (COLORS[role] || COLORS.COMBAT);
        ctx.globalAlpha = state === 'CLEARED' ? 0.52 : 0.82;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(cx - rad, cz - rad, rad * 2, rad * 2, 4) : ctx.rect(cx - rad, cz - rad, rad * 2, rad * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;

        const elevY = room.oy ?? room.elevationY ?? room.yOffset ?? 0;
        ctx.strokeStyle = elevY >= 3.5 ? '#f8fafc' : (elevY >= 1.5 ? '#cbd5e1' : '#64748b');
        ctx.lineWidth = elevY >= 3.5 ? 1.8 : 1.1;
        ctx.stroke();

        const badge = role === 'START' || role === 'ENTRY' ? 'S'
          : role === 'EXIT' ? 'E'
          : role === 'KEY_A' || role === 'KEY_B' ? 'K'
          : role === 'BONUS' ? 'B'
          : role === 'ANTECHAMBER' ? 'A'
          : role === 'LANDMARK' ? 'L'
          : '';
        if (badge) {
          ctx.fillStyle = '#ffffff';
          ctx.fillText(badge, cx, cz);
        }
      }

      // Draw Key / Bonus terminals
      for (const term of floor.terminals || []) {
        const rState = this.roomStates.get(term.roomId);
        if (!this.revealAll && rState === 'UNSEEN') continue;
        const tx = toX(term.pos?.x ?? term.x ?? 0);
        const tz = toZ(term.pos?.z ?? term.z ?? 0);
        ctx.fillStyle = term.claimed ? '#22c55e' : '#facc15';
        ctx.fillText(term.claimed ? '✓' : (term.kind === 'KEY' ? 'K' : 'B'), tx, tz - 5);
      }

      // Draw visible enemies
      ctx.fillStyle = COLORS.POD;
      for (const pod of activePods) {
        if (pod.defeated) continue;
        const rState = pod.roomId !== undefined ? this.roomStates.get(pod.roomId) : 'DISCOVERED';
        for (const u of pod.units || pod.enemies || []) {
          if (!u || u.isDead?.() || !u.mesh?.position) continue;
          const isVis = this.revealAll || grid?.isWorldPosVisible?.(u.mesh.position) || rState === 'DISCOVERED';
          if (!isVis) continue;
          ctx.beginPath();
          ctx.arc(toX(u.mesh.position.x), toZ(u.mesh.position.z), 2.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw player arrow/dot
      if (playerPos) {
        const px = toX(playerPos.x ?? 0);
        const pz = toZ(playerPos.z !== undefined ? playerPos.z : (playerPos.y ?? 0));
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(px, pz, 5.0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = COLORS.PLAYER;
        ctx.beginPath();
        ctx.arc(px, pz, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // Tile-level 3-Stage Fog of War rendering when grid is provided (vector fallback for huge 200x200..500x500 floors)
    if (grid && grid.cells && grid.width <= 128) {
      const roomColorMap = new Map();
      for (const room of floor.rooms) {
        const state = this.roomStates.get(room.id);
        const col = state === 'CLEARED' ? COLORS.CLEARED : (COLORS[room.role] || COLORS.COMBAT);
        roomColorMap.set(room.id, col);
      }

      const cellPx = Math.max(1.5, scale + 0.35);
      for (let x = 0; x < grid.width; x++) {
        const colArr = grid.cells[x];
        if (!colArr) continue;
        for (let y = 0; y < grid.height; y++) {
          const cell = colArr[y];
          if (!cell || cell.isVoid) continue;
          const vis = this.revealAll ? 2 : grid.getCellVisibility(x, y);
          if (vis === 0) continue; // Stage 0: UNSEEN -> hidden

          const isWall = cell.cover === 3; // CoverType.WALL
          const baseColor = isWall
            ? (vis === 2 ? '#64748b' : '#1e293b')
            : (cell.roomId >= 0 ? (roomColorMap.get(cell.roomId) || COLORS.COMBAT) : COLORS.CORRIDOR);

          ctx.fillStyle = baseColor;
          ctx.globalAlpha = vis === 2 ? 0.92 : 0.34;
          ctx.fillRect(x * scale, y * scale, cellPx, cellPx);
        }
      }
      ctx.globalAlpha = 1.0;

      // Draw terminal icons & LANDMARK 'L' markers on explored/visible rooms
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const room of floor.rooms) {
        if (room.role === 'LANDMARK' && room.center) {
          const lVis = this.revealAll
            ? 2
            : (grid.getCellVisibility(room.center.x, room.center.y) || (this.roomStates.get(room.id) !== 'UNSEEN' ? 1 : 0));
          if (lVis > 0) {
            ctx.globalAlpha = lVis === 2 ? 1.0 : 0.65;
            ctx.fillStyle = '#ffffff';
            ctx.fillText('L', room.center.x * scale, room.center.y * scale);
          }
        }
        if (!room.terminal) continue;
        const tVis = this.revealAll ? 2 : grid.getCellVisibility(room.terminal.x, room.terminal.y);
        if (tVis === 0) continue;
        const tx = room.terminal.x * scale;
        const ty = room.terminal.y * scale;
        ctx.globalAlpha = tVis === 2 ? 1.0 : 0.5;
        ctx.fillStyle = room.terminal.claimed ? '#22c55e' : '#ffffff';
        const icon = room.terminal.claimed ? '✓' : room.terminal.kind === 'KEY' ? 'K' : 'B';
        ctx.fillText(icon, tx, ty);
      }
      ctx.globalAlpha = 1.0;

      // Draw enemy dots ONLY on currently VISIBLE tiles (or when revealAll is true)
      ctx.fillStyle = COLORS.POD;
      for (const pod of activePods) {
        if (pod.defeated) continue;
        const members = pod.units || pod.enemies || [];
        for (const u of members) {
          if (!u || u.isDead()) continue;
          const gx = u.mesh ? Math.floor(u.mesh.position.x / (grid.tileSize || 2)) : u.gridPos?.x;
          const gy = u.mesh ? Math.floor(u.mesh.position.z / (grid.tileSize || 2)) : u.gridPos?.y;
          if (gx === undefined || gy === undefined) continue;
          if (!this.revealAll && !grid.isCellVisible(gx, gy)) continue;
          ctx.beginPath();
          ctx.arc(gx * scale, gy * scale, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw player leader dot
      if (playerGridPos) {
        ctx.fillStyle = COLORS.PLAYER;
        ctx.beginPath();
        ctx.arc(playerGridPos.x * scale, playerGridPos.y * scale, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // Fallback room-level rendering when grid is omitted
    for (const edge of floor.edges) {
      const idA = edge.a ?? edge[0];
      const idB = edge.b ?? edge[1];
      if (!this.revealAll && this.roomStates.get(idA) === 'UNSEEN' && this.roomStates.get(idB) === 'UNSEEN') continue;

      const lanes =
        edge.portals && edge.portals.length > 0
          ? edge.portals
          : [{ a: floor.rooms[idA].center, b: floor.rooms[idB].center }];

      for (const lane of lanes) {
        const a = lane.a;
        const b = lane.b;
        ctx.strokeStyle = COLORS.CORRIDOR;
        ctx.lineWidth = Math.max(2, (lanes.length > 1 ? 2 : 3) * scale);
        ctx.beginPath();
        ctx.moveTo(a.x * scale, a.y * scale);
        ctx.lineTo(b.x * scale, b.y * scale);
        ctx.stroke();

        if (edge.hasStair) {
          const mx = ((a.x + b.x) * 0.5) * scale;
          const my = ((a.y + b.y) * 0.5) * scale;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const px = (-dy / len) * 3.5;
          const py = (dx / len) * 3.5;
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(mx - px, my - py);
          ctx.lineTo(mx + px, my + py);
          ctx.stroke();
        }
      }
    }

    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const room of floor.rooms) {
      const state = this.roomStates.get(room.id);
      if (!this.revealAll && state === 'UNSEEN') continue;

      const { x, y, w, h } = room.rect;
      ctx.fillStyle = state === 'CLEARED' ? COLORS.CLEARED : (COLORS[room.role] || COLORS.COMBAT);
      ctx.globalAlpha = state === 'CLEARED' ? 0.45 : 0.78;
      ctx.fillRect(x * scale, y * scale, w * scale, h * scale);
      ctx.globalAlpha = 1.0;

      ctx.strokeStyle = room.elevation >= 1 ? '#f8fafc' : '#94a3b8';
      ctx.lineWidth = room.elevation >= 1 ? 1.8 : 1;
      ctx.strokeRect(x * scale, y * scale, w * scale, h * scale);

      if (room.role === 'LANDMARK' && room.center) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText('L', room.center.x * scale, room.center.y * scale);
      }

      if (room.terminal) {
        const tx = (room.terminal.x ?? room.center.x) * scale;
        const ty = (room.terminal.y ?? room.center.y) * scale;
        ctx.fillStyle = room.terminal.claimed ? '#22c55e' : '#ffffff';
        const icon = room.terminal.claimed ? '✓' : room.terminal.kind === 'KEY' ? 'K' : 'B';
        ctx.fillText(icon, tx, ty);
      }
    }

    ctx.fillStyle = COLORS.POD;
    for (const pod of activePods) {
      if (pod.defeated || pod.roomId === undefined) continue;
      if (this.roomStates.get(pod.roomId) !== 'DISCOVERED') continue;
      const lead = pod.units?.find((u) => !u.isDead());
      if (!lead) continue;
      const gx = Math.floor(lead.mesh.position.x / 2);
      const gy = Math.floor(lead.mesh.position.z / 2);
      ctx.beginPath();
      ctx.arc(gx * scale, gy * scale, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (playerGridPos) {
      ctx.fillStyle = COLORS.PLAYER;
      ctx.beginPath();
      ctx.arc(playerGridPos.x * scale, playerGridPos.y * scale, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
