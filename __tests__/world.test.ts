import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { runMigrations } from '@/data/db/client';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { applyLanguage } from '@/i18n';
import { buildWorld } from '@/services/walk/world';

import { saveTown } from '../test/city';

/** What World.kt is tested against. Delete it to write it again after changing the format on both sides. */
const CONTRACT = join(__dirname, '../modules/walk-tracker/contract/world.json');

/** The kind of every value: lists by their first item, maps with free keys ("0:3", "16") by one entry. */
function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.length > 0 ? [shape(value[0])] : [];
  if (value === null || typeof value !== 'object') return typeof value;
  const entries = Object.entries(value);
  if (entries.length > 0 && entries.every(([key]) => /^\d/.test(key))) return { any: shape(entries[0][1]) };
  return Object.fromEntries(entries.map(([key, item]) => [key, shape(item)]).sort());
}

beforeAll(async () => {
  runMigrations();
  await applyLanguage('es');
});

it('has nothing to say before there is a city', () => {
  expect(buildWorld()).toBeNull();
});

it('writes what the step service reads', () => {
  const city = saveTown();
  gameRepository.chooseStarter(258, 'Prueba', 1);
  const visited = cityRepository.cells(city).map(({ q, r }) => ({ q, r, at: 1 }));
  gameRepository.applyBatch({ id: 'b', partnerId: null, cityId: city, steps: 0, days: {}, visited, encounters: [{ id: 'e', at: 1, species: 133, level: 5, caught: true, isNew: true, place: '', item: null, shiny: false }], trainers: [], loot: [] }, 1);
  const world = JSON.parse(JSON.stringify(buildWorld())) as NonNullable<ReturnType<typeof buildWorld>>;
  if (!existsSync(CONTRACT)) writeFileSync(CONTRACT, `${JSON.stringify(world)}\n`);
  expect(shape(world)).toEqual(shape(JSON.parse(readFileSync(CONTRACT, 'utf8'))));
  expect(world.city.cells).toHaveLength(visited.length * 4);
  expect(world.bands).toHaveLength(world.city.zones.length);
  expect(world.finds.items.length).toBeGreaterThan(100);
  expect(world.finds.items.every(([key]) => world.itemNames[key])).toBe(true);
  expect(world.partner?.levels).toHaveLength(101);
  // Its own slots, not i18next's: the service fills them in.
  expect(world.texts.new.includes('{name}') && world.texts.collected.includes('{item}')).toBe(true);
});
