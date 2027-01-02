import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PNG } from 'pngjs';

import { BUNDLED_SPRITES, getSpriteSource, ITEMS, spriteName } from '@/services/sprites';
import { AVATAR_SPRITES, DECORATION_SPRITES, EFFECT_SPRITES, FIELD_SPRITES, ICON_SPRITES, PLACE_SPRITES, ROOM_SPRITES, SHAPE_SPRITES } from '@/services/sprites/registry.generated';
import { AVATARS, wayOf, WAYS } from '@/domain/avatars';
import { DECORATIONS, roomFor } from '@/domain/base/decorations';
import { allMoves } from '@/domain/battle/battledex';
import { FIELD_OF } from '@/domain/battle/fields';
import { WALLPAPERS } from '@/domain/boxes';
import { TERRAINS } from '@/domain/city/terrain';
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

it('bundles the characters, the small Pokémon and the battlefields', () => {
  const views = ['front', 'back', ...WAYS.flatMap((way) => [0, 1, 2].map((step) => way + step))];
  for (const { key } of AVATARS) for (const view of views) expect(AVATAR_SPRITES[`${key}-${view}`] ? '' : `${key}-${view}`).toBe('');
  for (const { id, legendary } of allSpecies()) {
    expect(ICON_SPRITES[id]).toHaveLength(4);
    expect(id in SHAPE_SPRITES).toBe(legendary === true);
  }
  for (const { key } of DECORATIONS) expect(DECORATION_SPRITES[key] ? '' : key).toBe('');
  for (const terrain of TERRAINS) expect(ROOM_SPRITES[roomFor(terrain)]).toBeTruthy();
  for (const name of ['tower', 'clinic', 'shadow', 'done'] as const) expect(PLACE_SPRITES[name]).toBeTruthy();
  for (const { type } of allMoves()) expect(EFFECT_SPRITES[type] ? '' : type).toBe('');
  for (const field of ['gym', ...Object.values(FIELD_OF)]) expect(FIELD_SPRITES[field]).toBeTruthy();
});

it('turns a character the way it goes', () => {
  expect([0, 90, 180, 270, 359, -90, 400].map(wayOf)).toEqual(['up', 'right', 'down', 'left', 'up', 'left', 'up']);
});

it('draws the whole frame of every box, with nothing loose around it', () => {
  for (const name of WALLPAPERS) {
    const { data, width } = PNG.sync.read(readFileSync(join(__dirname, `../assets/sprites/wallpapers/${name}.png`)));
    const scale = width / 160;
    const drawn = (x: number, y: number) => data[(y * scale * width + x * scale) * 4 + 3] === 255;
    const holes = [];
    for (let y = 27; y < 141; y += 1) for (let x = 0; x < 160; x += 1) if (x > 1 && x < 158 ? !drawn(x, y) : drawn(x, y)) holes.push([x, y]);
    expect([name, holes]).toEqual([name, []]);
  }
});
