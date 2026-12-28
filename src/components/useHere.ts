import { useMemo } from 'react';

import type { WalkState } from '../../modules/walk-tracker';
import { useData } from '@/data/changes';
import { cityRepository } from '@/data/repositories/CityRepository';
import { cellKey } from '@/domain/city/hexGrid';
import { centresOf, hasShop, isCentre } from '@/domain/city/services';

export interface Here {
  /** Whether the hexagon the user is on has shops, or a Pokémon Centre. */
  shop: boolean;
  centre: boolean;
  /** Whether an item waits to be picked up. */
  item: boolean;
}

/** What can be done where the last steps were taken. */
export function useHere(state: WalkState | undefined): Here {
  const { cells, centres } = useData(() => {
    const city = cityRepository.active();
    const all = city ? cityRepository.cells(city.id) : [];
    return { cells: new Map(all.map((cell) => [cellKey(cell.q, cell.r), cell])), centres: city ? centresOf(city.osmId, all) : [] };
  }, []);
  const at = state?.running && state.cell ? cellKey(state.cell[0], state.cell[1]) : null;
  const item = state?.items.some(({ here }) => here) ?? false;
  return useMemo(() => {
    const cell = at === null ? undefined : cells.get(at);
    return { shop: cell !== undefined && hasShop(cell, centres), centre: cell !== undefined && isCentre(cell, centres), item };
  }, [at, cells, centres, item]);
}
