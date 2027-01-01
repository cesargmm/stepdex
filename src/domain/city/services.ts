import { Cell, cellCentre, cellKey } from './hexGrid';
import type { Terrain } from './terrain';

/** Where to heal, to shop and to climb. Nothing is stored: the same city always gives the same places. */

interface Ground extends Cell {
  zone: number;
  terrain: Terrain;
  closed: boolean;
}

/** FNV-1a, whole and positive. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return value;
}

/** One Pokémon Centre in each zone, among its shops if it has any. Closing another cell does not move it. */
export function centresOf<T extends Ground>(osmId: number, cells: readonly T[]): T[] {
  const best = new Map<number, { cell: T; score: number }>();
  for (const cell of cells) {
    if (cell.closed) continue;
    const score = hash(`${osmId}:${cellKey(cell.q, cell.r)}`) / 2 ** 32 + (cell.terrain === 'commercial' ? 1 : 0);
    const before = best.get(cell.zone);
    if (!before || score > before.score) best.set(cell.zone, { cell, score });
  }
  return [...best.values()].sort((a, b) => a.cell.zone - b.cell.zone).map(({ cell }) => cell);
}

/** There are shops in every commercial cell, and in every Pokémon Centre. */
export const hasShop = (cell: Ground, centres: readonly Cell[]): boolean => cell.terrain === 'commercial' || isCentre(cell, centres);
export const isCentre = (cell: Cell, centres: readonly Cell[]): boolean => centres.some(({ q, r }) => q === cell.q && r === cell.r);

/** Streets with life pass for this much nearer to the centre, in metres. */
const LIVELY = 400;
/** The Battle Tower, one in each city: as near to its centre as there is a free cell, better among shops or theatres. */
export function towerOf<T extends Ground>(cells: readonly T[], taken: readonly Cell[]): T | null {
  const busy = new Set(taken.map(({ q, r }) => cellKey(q, r)));
  const distance = (cell: T) => {
    const { x, y } = cellCentre(cell);
    return Math.hypot(x, y) - (cell.terrain === 'commercial' || cell.terrain === 'culture' ? LIVELY : 0);
  };
  return cells.filter((cell) => !cell.closed && !busy.has(cellKey(cell.q, cell.r))).reduce<T | null>((best, cell) => (best === null || distance(cell) < distance(best) ? cell : best), null);
}
