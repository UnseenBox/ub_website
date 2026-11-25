import type { ViewRect } from './Camera';

/** Longest side of the cached static layer, in device pixels. */
export const CACHE_MAX_SIDE = 4096;
/** Most pixels the cached static layer may hold. */
export const CACHE_MAX_PIXELS = 12_000_000;

/** Device pixels per world unit for a cache of `worldW` x `worldH`: the wanted one, or less if the caps bite. */
export function cacheScale(worldW: number, worldH: number, wanted: number): number {
  const w = Math.max(1, worldW);
  const h = Math.max(1, worldH);
  return Math.min(wanted, CACHE_MAX_SIDE / Math.max(w, h), Math.sqrt(CACHE_MAX_PIXELS / (w * h)));
}

/** Changes whenever the cached pixels would be wrong: a different rectangle or resolution. */
export function cacheKey(rect: ViewRect, scale: number): string {
  return `${rect.x},${rect.y},${rect.w},${rect.h}@${scale}`;
}
