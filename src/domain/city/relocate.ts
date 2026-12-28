import type { Random } from '@/domain/random';

import { Cell, cellKey } from './hexGrid';

interface Spot extends Cell {
  zone: number;
}
interface Ground extends Spot {
  closed: boolean;
  visitedAt: number | null;
}

/**
 * Moves whatever is on a cell that cannot be walked to any other of its zone, drawn by lot: next to a place nobody
 * can enter there are often more. Better one still to discover. Another zone is only for when its own has nowhere
 * left; sharing a cell, for when the whole city has. Gives [place, new cell] pairs.
 */
export function relocate<T extends Spot>(places: readonly T[], cells: readonly Ground[], random: Random): [T, Ground][] {
  // A cell that was walked after all counts as open, as it does for the percentages.
  const open = cells.filter(({ closed, visitedAt }) => !closed || visitedAt !== null);
  const reachable = new Set(open.map(({ q, r }) => cellKey(q, r)));
  const isStuck = ({ q, r }: Cell) => !reachable.has(cellKey(q, r));
  const taken = new Set(places.filter((place) => !isStuck(place)).map(({ q, r }) => cellKey(q, r)));
  if (open.length === 0) return [];
  return places.filter(isStuck).map((place) => {
    const free = open.filter(({ q, r }) => !taken.has(cellKey(q, r)));
    const near = free.filter(({ zone }) => zone === place.zone);
    const [pool] = [near.filter(({ visitedAt }) => visitedAt === null), near, free, open].filter(({ length }) => length > 0);
    const to = pool[Math.floor(random() * pool.length)];
    taken.add(cellKey(to.q, to.r));
    return [place, to];
  });
}
