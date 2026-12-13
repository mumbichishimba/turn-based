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

  renderTownHub(playerGridPos, grid) {
    if (!this.ctx || !this.townHub || this.canvas.hidden || !grid?.cells) return;
    const { ctx, canvas, scale, townHub } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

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

    if (playerGridPos) {
      const px = (playerGridPos.x + 0.5) * scale;
      const py = (playerGridPos.y + 0.5) * scale;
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
    this.scale = this.canvas.width / floor.width;
    for (const room of floor.rooms) {
      const isStart = room.role === 'START' || room.role === 'ENTRY';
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

  render(playerGridPos, activePods = [], grid = null) {
    if (!this.ctx || !this.floor || this.canvas.hidden) return;
    const { ctx, canvas, floor, scale } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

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
