const COLORS = {
  UNSEEN: '#1a2030',
  ENTRY: '#2ecc71',
  COMBAT: '#38bdf8',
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
      this.roomStates.set(room.id, room.role === 'ENTRY' ? 'DISCOVERED' : 'UNSEEN');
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

    // 1. Draw corridors between discovered rooms
    ctx.strokeStyle = COLORS.CORRIDOR;
    ctx.lineWidth = Math.max(3, 3 * scale);
    for (const [idA, idB] of floor.edges) {
      if (this.roomStates.get(idA) === 'UNSEEN' && this.roomStates.get(idB) === 'UNSEEN') continue;
      const a = floor.rooms[idA].center;
      const b = floor.rooms[idB].center;
      ctx.beginPath();
      ctx.moveTo(a.x * scale, a.y * scale);
      ctx.lineTo(b.x * scale, b.y * scale);
      ctx.stroke();
    }

    // 2. Draw discovered / cleared rooms
    for (const room of floor.rooms) {
      const state = this.roomStates.get(room.id);
      if (state === 'UNSEEN') continue;

      const { x, y, w, h } = room.rect;
      ctx.fillStyle = state === 'CLEARED' ? COLORS.CLEARED : COLORS[room.role];
      ctx.globalAlpha = state === 'CLEARED' ? 0.45 : 0.75;
      ctx.fillRect(x * scale, y * scale, w * scale, h * scale);
      ctx.globalAlpha = 1.0;

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.strokeRect(x * scale, y * scale, w * scale, h * scale);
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
