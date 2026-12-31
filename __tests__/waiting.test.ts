import { trainersOnMap } from '@/domain/city/waiting';
import { cellKey } from '@/domain/city/hexGrid';
import type { Challenge } from '@/domain/models';

import { buildTown } from '../test/city';

const town = buildTown();
const cells = town.cells.map((cell) => ({ ...cell, visitedAt: null, closed: false }));
const zones = town.zones.map((zone) => ({ name: typeof zone === 'string' ? zone : zone.name }));
const one = (seed: number, more: Partial<Challenge> = {}): Challenge => ({ id: String(seed), at: 1, place: `${zones[0].name}, Prueba`, terrain: 'residential', seed, low: 3, high: 10, ...more });
const place = (challenges: Challenge[], taken: string[] = []) => trainersOnMap(challenges, 'Prueba', zones, cells, new Set(taken));

it('puts each trainer on a hexagon of its zone and terrain, always the same', () => {
  const [first] = place([one(12345)]);
  expect(first.cell).toMatchObject({ zone: 0, terrain: 'residential' });
  expect(place([one(12345)])[0].cell).toEqual(first.cell);
});

it('gives each its own, away from gyms and landmarks', () => {
  const [{ cell }] = place([one(7)]);
  const key = cellKey(cell.q, cell.r);
  const placed = place([one(7), one(7, { id: 'other' })], [key]).map(({ cell: { q, r } }) => cellKey(q, r));
  expect(new Set([...placed, key]).size).toBe(3);
});

it('leaves out those met in another city', () => {
  expect(place([one(1, { place: `${zones[0].name}, Otra` })])).toEqual([]);
});
