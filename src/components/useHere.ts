import { useMemo } from 'react';

import type { WalkState } from '../../modules/walk-tracker';
import { useData } from '@/data/changes';
import { baseRepository } from '@/data/repositories/BaseRepository';
import { cityRepository, StoredCell } from '@/data/repositories/CityRepository';
import { cellKey } from '@/domain/city/hexGrid';
import { gameRepository } from '@/data/repositories/GameRepository';
import { basesAt, trainerLevel } from '@/domain/game/trainer';
import { centresOf, hasShop, isCentre } from '@/domain/city/services';

export interface Here {
  /** Whether the hexagon the user is on has shops, or a Pokémon Centre. */
  shop: boolean;
  centre: boolean;
  tower: boolean;
  /** The user's own secret base, if that is where they are: everything a Centre has is there too. */
  base: string | null;
  /** One more base can be set up right here. */
  roomForBase: boolean;
  /** The cell itself, when it is one of the city's. */
  cell: StoredCell | null;
  /** Whether an item waits to be picked up. */
  item: boolean;
}

/** What can be done where the last steps were taken. */
export function useHere(state: WalkState | undefined): Here {
  const { cells, centres, tower, bases, more } = useData(() => {
    const city = cityRepository.active();
    const all = city ? cityRepository.cells(city.id) : [];
    const every = baseRepository.list();
    const some = city ? centresOf(city.osmId, all) : [];
    return {
      cells: new Map(all.map((cell) => [cellKey(cell.q, cell.r), cell])),
      centres: some,
      tower: city ? cityRepository.tower(city, all) : null,
      bases: new Map(every.filter(({ cityId }) => cityId === city?.id).map(({ id, q, r }) => [cellKey(q, r), id])),
      more: every.length < basesAt(trainerLevel(gameRepository.totalSteps()).level),
    };
  }, []);
  const at = state?.running && state.cell ? cellKey(state.cell[0], state.cell[1]) : null;
  const item = state?.items.some(({ here }) => here) ?? false;
  return useMemo(() => {
    const cell = at === null ? undefined : cells.get(at);
    const base = (at === null ? undefined : bases.get(at)) ?? null;
    return {
      shop: base !== null || (cell !== undefined && hasShop(cell, centres)),
      centre: base !== null || (cell !== undefined && isCentre(cell, centres)),
      tower: tower !== null && at === cellKey(tower.q, tower.r),
      base,
      roomForBase: more && base === null && cell !== undefined,
      cell: cell ?? null,
      item,
    };
  }, [at, bases, cells, centres, item, more, tower]);
}
