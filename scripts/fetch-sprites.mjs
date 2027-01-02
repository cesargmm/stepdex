// Downloads the sprites the app bundles into assets/sprites-src: the front sprites of Yellow,
// Crystal and Emerald, the shiny ones and the backs, the trainers, Emerald's icons, battlefields, secret bases, font, box wallpapers and the rest of its
// screens, and the drawings and palettes of the items listed in src/services/sprites/items.json. Run it on the computer (`npm run sprites`); the phone never
// downloads anything. Files already there are skipped.
// Sprites are © Nintendo / Game Freak / The Pokémon Company, fetched for personal use and not
// committed to the repository.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { AVATARS, EXTRA_DRAWINGS, FIELDS, GENERATIONS, iconUrl, INTERFACE, MAP_FILES, POKEAPI_SPRITES, POKEEMERALD, TRAINERS, WALLPAPERS } from './lib/sources.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEST = join(ROOT, 'assets', 'sprites-src');
const PARALLEL = 16;
const ATTEMPTS = 5;

const items = JSON.parse(readFileSync(join(ROOT, 'src', 'services', 'sprites', 'items.json'), 'utf8'));
const pokedex = JSON.parse(readFileSync(join(ROOT, 'src', 'domain', 'pokedex', 'pokedex.json'), 'utf8'));
const unique = (key) => [...new Set(items.map((item) => item[key]))];

const DRAWINGS = [...GENERATIONS, ...EXTRA_DRAWINGS];
const downloads = [
  ...TRAINERS.map(({ key, url }) => [url, `trainers/${key}.png`]),
  ...AVATARS.flatMap(({ key, front, back }) => Object.entries({ front, back }).flatMap(([view, url]) => (url ? [[url, `avatars/${key}-${view}.png`]] : []))),
  ...new Map(AVATARS.map(({ walker, walk }) => [walk, `avatars/walk-${walker}.png`])),
  ...MAP_FILES,
  ...pokedex.map(({ id, name }) => [iconUrl(id, name), `icons/${id}.png`]),
  ...Object.entries(FIELDS).flatMap(([key, [folder, palette]]) =>
    [['tiles.png', 'tiles.png'], ['map.bin', 'map.bin'], [`${palette}.pal`, 'palette.pal']].map(([from, to]) => [
      `${POKEEMERALD}/graphics/battle_environment/${folder}/${from}`,
      `fields/${key}-${to}`,
    ]),
  ),
  ...INTERFACE.map((path) => [`${POKEEMERALD}/graphics/${path}`, `interface/${path.split('/').at(-1)}`]),
  ...DRAWINGS.flatMap(({ dir, source, last }) =>
    Array.from({ length: last }, (_, i) => [`${POKEAPI_SPRITES}/pokemon/versions/${source}/${i + 1}.png`, `${dir}/${i + 1}.png`]),
  ),
  ...WALLPAPERS.flatMap((name) =>
    ['bg.png', 'frame.png', 'tilemap.bin'].map((file) => [
      `${POKEEMERALD}/graphics/pokemon_storage/wallpapers/${name}/${file}`,
      `wallpapers/${name}-${file}`,
    ]),
  ),
  ...unique('icon').map((name) => [`${POKEEMERALD}/graphics/items/icons/${name}.png`, `item-icons/${name}.png`]),
  ...unique('palette').map((name) => [`${POKEEMERALD}/graphics/items/icon_palettes/${name}.pal`, `item-palettes/${name}.pal`]),
];

for (const dir of [...DRAWINGS.map(({ dir }) => dir), 'trainers', 'avatars', 'maps', 'icons', 'fields', 'interface', 'wallpapers', 'item-icons', 'item-palettes']) mkdirSync(join(DEST, dir), { recursive: true });

const pending = downloads.filter(([, file]) => !existsSync(join(DEST, file)));
const failed = [];

async function download([url, file]) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      writeFileSync(join(DEST, file), Buffer.from(await response.arrayBuffer()));
      return;
    } catch (error) {
      // The server asks to go slower when there are so many.
      if (attempt === ATTEMPTS) return void failed.push(`${url}: ${error.message}`);
      await new Promise((done) => setTimeout(done, 1_000 * 2 ** attempt));
    }
  }
}

const queue = [...pending];
await Promise.all(
  Array.from({ length: PARALLEL }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await download(next);
  }),
);

console.log(`sprites: ${pending.length - failed.length} downloaded, ${downloads.length - pending.length} already there`);
if (failed.length > 0) {
  console.error(`could not download ${failed.length}; run it again:\n  ${failed.join('\n  ')}`);
  process.exit(1);
}
