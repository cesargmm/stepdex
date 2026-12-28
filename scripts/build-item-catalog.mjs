// Writes src/services/sprites/items.json: every Generation III item with an icon in Pokémon
// Emerald, the drawing and palette that make it, and its official English and Spanish names
// (the sprite picker searches both). It holds names only, no artwork, so it is committed;
// run `npm run catalog` again only to change what the catalogue contains.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { POKEAPI_GRAPHQL, POKEEMERALD } from './lib/sources.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'services', 'sprites', 'items.json');

/** Items whose PokeAPI name is not simply Emerald's constant in kebab-case. */
const POKEAPI_NAMES = {
  'x-defend': 'x-defense',
  'x-special': 'x-sp-atk',
  'mystic-ticket': 'mysticticket',
  'aurora-ticket': 'auroraticket',
  'room-1-key': 'rm-1-key',
  'room-2-key': 'rm-2-key',
  'room-4-key': 'rm-4-key',
  'room-6-key': 'rm-6-key',
};

/** PokeAPI only knows this one by its later name (Dowsing Machine). */
const GEN3_NAMES = { itemfinder: { en: 'Itemfinder', es: 'Buscaobjetos' } };

/** Emerald has one disc per type, not per move: each becomes a single entry of the picker. */
const TYPES = {
  normal: ['Normal', 'Normal'],
  fighting: ['Fighting', 'Lucha'],
  flying: ['Flying', 'Volador'],
  poison: ['Poison', 'Veneno'],
  ground: ['Ground', 'Tierra'],
  rock: ['Rock', 'Roca'],
  ghost: ['Ghost', 'Fantasma'],
  steel: ['Steel', 'Acero'],
  fire: ['Fire', 'Fuego'],
  water: ['Water', 'Agua'],
  grass: ['Grass', 'Planta'],
  electric: ['Electric', 'Eléctrico'],
  psychic: ['Psychic', 'Psíquico'],
  ice: ['Ice', 'Hielo'],
  dragon: ['Dragon', 'Dragón'],
  dark: ['Dark', 'Siniestro'],
};

async function text(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.text();
}

const [table, graphics] = await Promise.all([
  text(`${POKEEMERALD}/src/data/item_icon_table.h`),
  text(`${POKEEMERALD}/src/data/graphics/items.h`),
]);

/** C symbol → file name without extension, e.g. gItemIconPalette_StorageKey → old_key. */
const files = new Map(
  [...graphics.matchAll(/(gItemIcon\w+)\[\]\s*=\s*\w+\("graphics\/items\/\w+\/(\w+)\.(?:png|pal)"/g)].map((m) => [m[1], m[2]]),
);

const items = new Map();
for (const [, constant, iconSymbol, paletteSymbol] of table.matchAll(/\[ITEM_(\w+)\]\s*=\s*\{(\w+),\s*(\w+)\}/g)) {
  const icon = files.get(iconSymbol);
  const palette = files.get(paletteSymbol);
  if (!icon || !palette) throw new Error(`no graphics for ITEM_${constant}`);
  if (icon === 'question_mark') continue; // unused slots of the table

  const machine = /^(TM|HM)\d+$/.exec(constant);
  if (machine) {
    const kind = machine[1];
    const type = palette.replace('_tm_hm', '');
    const [en, es] = TYPES[type];
    items.set(`${kind.toLowerCase()}-${type}`, { icon, palette, en: `${kind} (${en})`, es: `${kind === 'TM' ? 'MT' : 'MO'} (${es})` });
  } else {
    items.set(constant.toLowerCase().replaceAll('_', '-'), { icon, palette });
  }
}

const unnamed = [...items].filter(([, item]) => !item.en).map(([key]) => key);
const response = await fetch(POKEAPI_GRAPHQL, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    query: `query ($names: [String!]) {
      item(where: { name: { _in: $names } }) {
        name
        itemnames(where: { language: { name: { _in: ["en", "es"] } } }) { name language { name } }
      }
    }`,
    variables: { names: unnamed.map((key) => POKEAPI_NAMES[key] ?? key) },
  }),
});
const { data, errors } = await response.json();
if (errors) throw new Error(JSON.stringify(errors));
const names = new Map(data.item.map((item) => [item.name, Object.fromEntries(item.itemnames.map((n) => [n.language.name, n.name]))]));

const missing = [];
for (const key of unnamed) {
  const name = GEN3_NAMES[key] ?? names.get(POKEAPI_NAMES[key] ?? key);
  if (!name?.en || !name?.es) missing.push(`${key} ${JSON.stringify(name ?? null)}`);
  Object.assign(items.get(key), { en: name?.en, es: name?.es });
}
if (missing.length > 0) throw new Error(`no official name for:\n  ${missing.join('\n  ')}`);

const rows = [...items].map(([key, item]) => JSON.stringify({ key, ...item }));
writeFileSync(OUT, `[\n  ${rows.join(',\n  ')}\n]\n`);
console.log(`item catalogue: ${items.size} items, ${new Set([...items.values()].map((i) => i.icon)).size} drawings`);
