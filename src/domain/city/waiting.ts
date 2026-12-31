import type { Challenge } from '@/domain/models';

import { cellKey } from './hexGrid';
import type { MapCell } from './mapFeatures';

export interface Waiting<C> {
  challenge: Challenge;
  cell: C;
}

/**
 * Where each trainer stands on the map. The step service only says the zone and the terrain, so the
 * trainer's own number chooses one of those hexagons, or the next if it is `taken` or has another
 * trainer. Those met in another city are left out.
 */
export function trainersOnMap<C extends MapCell>(
  challenges: readonly Challenge[], city: string, zones: readonly { name: string }[], cells: readonly C[], taken: ReadonlySet<string>,
): Waiting<C>[] {
  const used = new Set(taken);
  return challenges.flatMap((challenge) => {
    const zone = zones.findIndex(({ name }) => `${name}, ${city}` === challenge.place);
    const own = cells.filter((cell) => cell.zone === zone && !cell.closed);
    const alike = own.filter(({ terrain }) => terrain === challenge.terrain);
    const choices = alike.length > 0 ? alike : own;
    if (choices.length === 0) return [];
    // From the one its number says, the first with nobody.
    const from = Math.abs(challenge.seed) % choices.length;
    const inTurn = [...choices.slice(from), ...choices.slice(0, from)];
    const cell = inTurn.find(({ q, r }) => !used.has(cellKey(q, r))) ?? inTurn[0];
    used.add(cellKey(cell.q, cell.r));
    return [{ challenge, cell }];
  });
}
