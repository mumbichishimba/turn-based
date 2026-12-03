import gsap from 'gsap';
import { TimeScale } from './rng.js';

export function gsapDuration(durationMs) {
  return Math.max(0, durationMs) / 1000 / TimeScale.speed;
}

export function gsapPromise(target, vars, durationMs) {
  return new Promise((resolve) => {
    gsap.to(target, {
      ...vars,
      duration: gsapDuration(durationMs),
      onComplete: resolve,
      onInterrupt: resolve
    });
  });
}

export function gsapFadeIn(element, options = {}) {
  if (!element) return null;
  gsap.killTweensOf(element);
  gsap.set(element, { opacity: options.fromOpacity ?? 0, y: options.fromY ?? 8, scale: options.fromScale ?? 0.985 });
  return gsap.to(element, {
    opacity: 1,
    y: 0,
    scale: 1,
    duration: gsapDuration(options.durationMs ?? 240),
    ease: options.ease || 'power2.out'
  });
}

export function gsapFadeOut(element, options = {}) {
  if (!element) return Promise.resolve();
  gsap.killTweensOf(element);
  return gsapPromise(element, {
    opacity: 0,
    y: options.toY ?? 6,
    scale: options.toScale ?? 0.985
  }, options.durationMs ?? 160);
}
