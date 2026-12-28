import { battleData } from '@/domain/battle/battledex';
import { MAX_LEVEL } from '@/domain/pokedex';

function erratic(n: number): number {
  if (n <= 50) return (n ** 3 * (100 - n)) / 50;
  if (n <= 68) return (n ** 3 * (150 - n)) / 100;
  if (n <= 98) return (n ** 3 * Math.floor((1911 - 10 * n) / 3)) / 500;
  return (n ** 3 * (160 - n)) / 100;
}

/**
 * The six ways of growing the games have, by PokeAPI's number: from 600,000 EXP to level 100 up to
 * 1,640,000. A step is worth one. Levels.kt and TrainDex have the same table.
 */
const CURVES: Record<number, (n: number) => number> = {
  1: (n) => (5 * n ** 3) / 4,
  2: (n) => n ** 3,
  3: (n) => (4 * n ** 3) / 5,
  4: (n) => (6 * n ** 3) / 5 - 15 * n ** 2 + 100 * n - 140,
  5: erratic,
  6: (n) => (n ** 3 * (n <= 15 ? Math.floor((n + 1) / 3) + 24 : n <= 36 ? n + 14 : Math.floor(n / 2) + 32)) / 50,
};
const TABLES = new Map(Object.entries(CURVES).map(([growth, curve]) => [Number(growth), Array.from({ length: MAX_LEVEL + 1 }, (_, n) => (n <= 1 ? 0 : Math.floor(curve(n))))]));

export const growthOf = (species: number): number => battleData(species).growth;
/** EXP at which each level starts, by level. */
export const growthTable = (growth: number): readonly number[] => TABLES.get(growth) as number[];
export const expForLevel = (species: number, level: number): number => growthTable(growthOf(species))[level];

export function levelOf(species: number, exp: number): number {
  const table = growthTable(growthOf(species));
  let level = MAX_LEVEL;
  while (level > 1 && table[level] > exp) level -= 1;
  return level;
}

export const addExp = (species: number, exp: number, more: number): number => Math.min(expForLevel(species, MAX_LEVEL), exp + Math.max(0, Math.round(more)));

export interface LevelProgress {
  level: number;
  /** Towards the next level, 0–1; full at the last one. */
  share: number;
  /** EXP left to the next level; 0 at the last one. */
  left: number;
}

export function levelProgress(species: number, exp: number): LevelProgress {
  const level = levelOf(species, exp);
  if (level >= MAX_LEVEL) return { level, share: 1, left: 0 };
  const [from, to] = [expForLevel(species, level), expForLevel(species, level + 1)];
  return { level, share: Math.max(0, exp - from) / (to - from), left: to - Math.max(exp, from) };
}

/** Until version 0.5 every species grew alike, with level n at n³. The same level, as far along, on its own curve. */
export function fromCubes(species: number, exp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && (level + 1) ** 3 <= exp) level += 1;
  if (level >= MAX_LEVEL) return expForLevel(species, MAX_LEVEL);
  const share = Math.max(0, (exp - level ** 3) / ((level + 1) ** 3 - level ** 3));
  const [from, to] = [expForLevel(species, level), expForLevel(species, level + 1)];
  return Math.min(to - 1, Math.floor(from + (to - from) * share));
}
