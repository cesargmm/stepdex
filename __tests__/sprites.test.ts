import { BUNDLED_SPRITES, getSpriteSource, ITEMS, spriteName } from '@/services/sprites';
import { allSpecies } from '@/domain/pokedex';

describe('item catalogue', () => {
  it('names every item in both languages, under a unique key', () => {
    expect(ITEMS.filter(({ en, es }) => !en.trim() || !es.trim())).toEqual([]);
    expect(new Set(ITEMS.map(({ key }) => key)).size).toBe(ITEMS.length);
  });

  it('has the app icon', () => {
    expect(ITEMS.some(({ key }) => key === 'vs-seeker')).toBe(true);
  });
});

it('names sprites in the language asked for', () => {
  expect(spriteName({ kind: 'item', key: 'lava-cookie' }, 'es')).toBe('Galleta Lava');
  expect(spriteName({ kind: 'item', key: 'lava-cookie' }, 'en')).toBe('Lava Cookie');
  expect(spriteName({ kind: 'pokemon', key: '25' }, 'es')).toBe('Pikachu');
  expect(spriteName({ kind: 'item', key: 'nothing' }, 'en')).toBe('');
});

it('covers Generations I to III and nothing later', () => {
  expect(allSpecies().map(({ id }) => id)).toEqual(Array.from({ length: 386 }, (_, i) => i + 1));
});

it('draws a species in the chosen generation, or in its own when it is newer', () => {
  const [pikachu, lugia, zangoose] = [25, 249, 335].map((id) => ([1, 2, 3] as const).map((mode) => getSpriteSource('pokemon', id, mode)));
  expect(new Set(pikachu).size).toBe(3);
  expect(lugia[0]).toBe(lugia[1]);
  expect(lugia[1]).not.toBe(lugia[2]);
  expect(new Set(zangoose).size).toBe(1);
});

// Holds after `npm run sprites`; without it the app runs on placeholders.
it('bundles every sprite the picker offers', () => {
  expect(BUNDLED_SPRITES).toEqual({ pokemon: 386, items: ITEMS.length });
  expect(getSpriteSource('pokemon', 9999)).toBeNull();
  expect(getSpriteSource('item', 'nothing')).toBeNull();
});
