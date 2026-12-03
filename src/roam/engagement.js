// Pure helpers deciding which enemy pods join an encounter (only pods that actually spotted the player).
export const MERGE_RADIUS_TILES = 9;

/** Pick at most `limit` other ALERT pods whose lead is within `radius` world units of the leader. */
export function selectMergePods(pods, encounterPod, leaderPos, radius, limit = 1) {
  const r2 = radius * radius;
  const cands = [];
  for (const p of pods) {
    if (p === encounterPod || p.defeated || p.inCombat || p.state !== 'ALERT') continue;
    const lead = p.units.find((u) => !u.isDead())?.mesh?.position;
    if (!lead || !leaderPos) continue;
    const d2 = lead.distanceToSquared(leaderPos);
    if (d2 <= r2) cands.push({ p, d2 });
  }
  cands.sort((a, b) => a.d2 - b.d2);
  return cands.slice(0, limit).map((c) => c.p);
}

/** True when any living enemy of the pod is within `radius` grid cells of any player and flagged visible. */
export function podSpotsPlayers(enemies, players, isVisible, radius = MERGE_RADIUS_TILES) {
  for (const e of enemies) {
    if (e.isDead() || !isVisible(e)) continue;
    for (const p of players) {
      if (Math.hypot(e.gridPos.x - p.gridPos.x, e.gridPos.y - p.gridPos.y) <= radius) return true;
    }
  }
  return false;
}
