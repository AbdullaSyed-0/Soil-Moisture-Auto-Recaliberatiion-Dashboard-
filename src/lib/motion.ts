/** Shared motion settings, so every page moves at the same speed and with the same easing. */
export const EASE = {
  out: 'power3.out',
  inOut: 'power2.inOut',
  settle: 'expo.out',
} as const;

export const DURATION = {
  fast: 0.25,
  base: 0.6,
  slow: 1.2,
  camera: 1.8,
} as const;

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}
