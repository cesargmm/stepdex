import type { StoredCell } from '@/data/repositories/CityRepository';

/**
 * A city has thousands of hexagons and several screens want them all, so they are read once and the
 * same list is given until one changes. Whoever writes on them has to call `forgetCells`.
 */
export interface KnownCells {
  cells: readonly StoredCell[];
  /** What is worked out from them, also once. */
  centres?: readonly StoredCell[];
  tower?: StoredCell | null;
}
const known = new Map<string, KnownCells>();

export function knownCells(cityId: string, read: () => StoredCell[]): KnownCells {
  const before = known.get(cityId);
  if (before) return before;
  const now: KnownCells = { cells: read() };
  known.set(cityId, now);
  return now;
}

export function forgetCells(cityId?: string): void {
  if (cityId === undefined) known.clear();
  else known.delete(cityId);
}
