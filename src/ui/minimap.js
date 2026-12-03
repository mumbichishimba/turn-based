const COLORS = {
  UNSEEN: '#1a2030',
  START: '#2ecc71',
  ENTRY: '#2ecc71',
  COMBAT: '#38bdf8',
  KEY_A: '#eab308',
  KEY_B: '#eab308',
  BONUS: '#a855f7',
  ANTECHAMBER: '#ef4444',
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
    this.scale = 1;
    this.roomStates = new Map();
    this.revealAll = false;
  }

  setFloor(floor) {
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

  render(playerGridPos, activePods = []) {
    if (!this.ctx || !this.floor || this.canvas.hidden) return;
    const { ctx, canvas, floor, scale } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Draw multi-portal corridors between discovered rooms (plus stair ticks on 0 <-> 1 transitions)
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

    // 2. Draw discovered / cleared rooms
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

      // Elevated rooms get a crisp bright border
      ctx.strokeStyle = room.elevation >= 1 ? '#f8fafc' : '#94a3b8';
      ctx.lineWidth = room.elevation >= 1 ? 1.8 : 1;
      ctx.strokeRect(x * scale, y * scale, w * scale, h * scale);

      if (room.terminal) {
        const tx = room.center.x * scale;
        const ty = room.center.y * scale;
        ctx.fillStyle = room.terminal.claimed ? '#22c55e' : '#ffffff';
        const icon = room.terminal.claimed ? '✓' : room.terminal.kind === 'KEY' ? 'K' : 'B';
        ctx.fillText(icon, tx, ty);
      }
    }

    // 3. Draw enemy pod dots in discovered rooms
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

    // 4. Draw player leader dot
    if (playerGridPos) {
      ctx.fillStyle = COLORS.PLAYER;
      ctx.beginPath();
      ctx.arc(playerGridPos.x * scale, playerGridPos.y * scale, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
