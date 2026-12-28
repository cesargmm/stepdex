import type { Stone } from '@/domain/pokedex';

import { allItems, Item, Pocket } from './items';

/** Items lie hidden on the map and change every so often. The step service draws them (WalkEngine.kt). */
export const FINDS = { every: 8 * 60 * 60 * 1000, cellsPerItem: 15 };

/** How often each kind comes up, shared among those of its kind. */
const WEIGHT: Record<Pocket, number> = { medicine: 34, stone: 18, held: 16, machine: 14, treasure: 10, battle: 8 };
/** A stone someone at home can use, against one nobody needs. */
const USEFUL = 8;
/** Prices up to which a thing is common; the dearer, the rarer. */
const CHEAP = 800;

const share = ({ price }: Item): number => 1 / Math.max(1, (price || CHEAP * 4) / CHEAP);

/** Everything that can be found, with its weight. */
export function findTable(needed: Readonly<Partial<Record<Stone, number>>>): [item: string, weight: number][] {
  const items = allItems();
  const worth = (item: Item) => (item.pocket === 'stone' ? (needed[item.key as Stone] ? USEFUL : 1) : share(item));
  const total = new Map<Pocket, number>();
  for (const item of items) total.set(item.pocket, (total.get(item.pocket) ?? 0) + worth(item));
  // Four decimals are plenty, and keep the file small.
  return items.map((item) => [item.key, Math.round((WEIGHT[item.pocket] * worth(item) * 1e4) / (total.get(item.pocket) ?? 1)) / 1e4]);
}
