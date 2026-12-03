export function buildActionLogExport({
  roomType,
  wave,
  maxWaves,
  winner,
  logs,
  exportedAt = new Date().toISOString()
}) {
  const chronological = [...(logs || [])].reverse();
  return {
    exportedAt,
    battle: {
      roomType: roomType || 'unknown',
      wave: wave || 1,
      maxWaves: maxWaves || 3,
      winner: winner ?? null
    },
    actions: chronological.map((entry, index) => ({
      sequence: index + 1,
      turn: entry.turn ?? null,
      tone: entry.tone || 'system',
      text: entry.text || ''
    }))
  };
}

export function downloadActionLog(payload) {
  if (!payload || typeof document === 'undefined') return false;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const stamp = payload.exportedAt?.replace(/[:.]/g, '-') || 'battle';
  anchor.href = url;
  anchor.download = `aether-fracture-wave-${payload.battle?.wave || 1}-${stamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
}
