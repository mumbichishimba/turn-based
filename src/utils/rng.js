export const TimeScale = { speed: 1.0 };

/**
 * Tab-safe tween helper with 100ms frame delta clamping and global TimeScale support.
 */
export function tweenPromise(durationMs, onUpdate) {
  return new Promise((resolve) => {
    let elapsed = 0;
    let last = performance.now();

    function frame(now) {
      const rawDt = Math.min(100, Math.max(0, now - last));
      last = now;
      elapsed += rawDt * TimeScale.speed;

      const t = Math.min(1, elapsed / durationMs);
      onUpdate(t);

      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

/**
 * FNV-1a hash + Mulberry32 deterministic PRNG.
 */
export function createSeededRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function mulberry32() {
    h |= 0;
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getSessionConfig() {
  const params = new URLSearchParams(window.location.search);
  const hashMatch = window.location.hash?.match(/seed=([^&]+)/i);
  const hashSeed = hashMatch ? decodeURIComponent(hashMatch[1]) : null;
  const seed = hashSeed || params.get('seed') || String(Math.floor(Math.random() * 1_000_000));
  const debug = params.get('debug') === '1';
  return { seed, debug, rng: createSeededRng(seed) };
}
