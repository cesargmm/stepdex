// Turns the downloaded sprites into the ones the app bundles: items get painted with their
// palette, and everything is enlarged with nearest-neighbour so it stays crisp (React Native
// smooths images it scales up, so on screen sprites are only ever scaled down). Also writes the
// require() map: src/services/sprites/registry.generated.ts.
//
// usage: node scripts/build-sprites.mjs     (after scripts/fetch-sprites.mjs)
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PNG } from 'pngjs';

import { paint, readIndices, readPalette } from './lib/indexed-png.mjs';
import { EXTRA_DRAWINGS, GENERATIONS, TRAINERS, WALLPAPER_FRAME_TILES, WALLPAPERS } from './lib/sources.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets', 'sprites-src');
const OUT = join(ROOT, 'assets', 'sprites');
const SERVICE = join(ROOT, 'src', 'services', 'sprites');

/** 64px Pokémon → 256, 24px items → 192: above the pixels either takes on screen. */
const POKEMON_SCALE = 4;
const ITEM_SCALE = 8;
const WALLPAPER_SCALE = 6;

function upscale(src, scale) {
  const out = new PNG({ width: src.width * scale, height: src.height * scale });
  for (let y = 0; y < out.height; y += 1) {
    const sy = Math.floor(y / scale);
    for (let x = 0; x < out.width; x += 1) {
      const from = (sy * src.width + Math.floor(x / scale)) * 4;
      src.data.copy(out.data, (y * out.width + x) * 4, from, from + 4);
    }
  }
  return out;
}

const write = (file, png) => writeFileSync(join(OUT, file), PNG.sync.write(png, { deflateLevel: 9 }));

// Start clean, so a sprite dropped from the catalogue does not stay in the bundle.
rmSync(OUT, { recursive: true, force: true });
const DRAWINGS = [...GENERATIONS, ...EXTRA_DRAWINGS];
for (const dir of [...DRAWINGS.map(({ dir }) => dir), 'trainers', 'items', 'wallpapers']) mkdirSync(join(OUT, dir), { recursive: true });

const range = (last) => Array.from({ length: last }, (_, i) => i + 1);
for (const { dir, last } of DRAWINGS) {
  for (const id of range(last)) {
    const sprite = PNG.sync.read(readFileSync(join(SRC, dir, `${id}.png`)));
    write(`${dir}/${id}.png`, upscale(sprite, POKEMON_SCALE));
  }
}

/**
 * A trainer without the background: only what touches the edge, because in Crystal's drawings white is
 * also the skin.
 */
function cutOut(buffer) {
  const png = PNG.sync.read(buffer);
  const { width, height, data } = png;
  const colour = (i) => data.readUInt32BE(i * 4) >>> 8;
  const background = colour(0);
  const edge = Array.from({ length: width * height }, (_, i) => i).filter((i) => i < width || i >= width * (height - 1) || i % width === 0 || i % width === width - 1);
  // The feet reach the last row: what is under them is not background.
  const queue = edge.filter((i) => i < width * (height - 1) && colour(i) === background);
  const seen = new Set(queue);
  for (const i of queue) {
    data[i * 4 + 3] = 0;
    const around = [i - width, i + width, i % width > 0 ? i - 1 : -1, i % width < width - 1 ? i + 1 : -1];
    for (const next of around) if (next >= 0 && next < width * height && !seen.has(next) && colour(next) === background) {
      seen.add(next);
      queue.push(next);
    }
  }
  return png;
}
for (const { key } of TRAINERS) write(`trainers/${key}.png`, upscale(cutOut(readFileSync(join(SRC, 'trainers', `${key}.png`))), POKEMON_SCALE));

/** A box background as the GBA draws it: 20×18 tiles of 8 px, taken from the frame's drawing and then the pattern's. */
function wallpaper(name) {
  const [frame, bg] = ['frame', 'bg'].map((file) => {
    const buffer = readFileSync(join(SRC, 'wallpapers', `${name}-${file}.png`));
    return { ...readIndices(buffer), colors: PNG.sync.read(buffer) };
  });
  const frameTiles = Math.min((frame.width / 8) * (frame.height / 8), WALLPAPER_FRAME_TILES[name]);
  // Each tile says which palette it is painted with: the frame's is number 1 and the pattern's 2.
  const palettes = [null, frame, bg].map((sheet) => {
    const palette = [];
    sheet?.indices.forEach((index, i) => (palette[index] ??= [...sheet.colors.data.subarray(i * 4, i * 4 + 3)]));
    return palette;
  });
  const map = readFileSync(join(SRC, 'wallpapers', `${name}-tilemap.bin`));
  const out = new PNG({ width: 160, height: 144 });
  for (let cell = 0; cell < map.length / 2; cell += 1) {
    const entry = map.readUInt16LE(cell * 2);
    const tile = entry & 0x3ff;
    const palette = palettes[entry >> 12];
    if (!palette) continue;
    const [sheet, at] = tile < frameTiles ? [frame, tile] : [bg, tile - frameTiles];
    for (let i = 0; i < 64; i += 1) {
      const x = entry & 0x400 ? 7 - (i % 8) : i % 8;
      const y = entry & 0x800 ? 7 - (i >> 3) : i >> 3;
      const columns = sheet.width / 8;
      const index = sheet.indices[(Math.floor(at / columns) * 8 + y) * sheet.width + (at % columns) * 8 + x];
      if (index === undefined || index === 0 || !palette[index]) continue;
      const to = (((cell / 20) | 0) * 8 + (i >> 3)) * 160 + (cell % 20) * 8 + (i % 8);
      out.data.set([...palette[index], 255], to * 4);
    }
  }
  return out;
}
for (const name of WALLPAPERS) write(`wallpapers/${name}.png`, upscale(wallpaper(name), WALLPAPER_SCALE));

const items = JSON.parse(readFileSync(join(SERVICE, 'items.json'), 'utf8'));
for (const { key, icon, palette } of items) {
  const drawing = readIndices(readFileSync(join(SRC, 'item-icons', `${icon}.png`)));
  const colors = readPalette(readFileSync(join(SRC, 'item-palettes', `${palette}.pal`), 'utf8'));
  write(`items/${key}.png`, upscale(paint(drawing, colors), ITEM_SCALE));
}

const entry = (dir, name, key) => `  ${key}: require('../../../assets/sprites/${dir}/${name}.png'),`;
const drawings = (dir) => range(DRAWINGS.find((one) => one.dir === dir).last).map((id) => `  ${entry(dir, id, id)}`).join('\n');
writeFileSync(
  join(SERVICE, 'registry.generated.ts'),
  `// Generated by scripts/build-sprites.mjs: do not edit. Not committed; run \`npm run sprites\`.

/** Generation of the drawing → national dex number → bundled front sprite. */
export const POKEMON_SPRITES: Record<1 | 2 | 3, Record<number, number>> = {
${GENERATIONS.map(({ dir, last }, i) => `  ${i + 1}: {\n${range(last).map((id) => `  ${entry(dir, id, id)}`).join('\n')}\n  },`).join('\n')}
};

/** The same for the shiny ones, from the second generation on. */
export const SHINY_SPRITES: Record<2 | 3, Record<number, number>> = {
${[2, 3].map((generation) => `  ${generation}: {\n${drawings(`gen${generation}shiny`)}\n  },`).join('\n')}
};

/** Seen from behind, for battles. */
export const BACK_SPRITES: Record<'plain' | 'shiny', Record<number, number>> = {
  plain: {\n${drawings('back')}\n  },
  shiny: {\n${drawings('backshiny')}\n  },
};

/** Gym leaders and trainers, by key (gyms.ts and trainers.ts). */
export const TRAINER_SPRITES: Record<string, number> = {
${TRAINERS.map(({ key }) => entry('trainers', key, `'${key}'`)).join('\n')}
};

/** Emerald's box backgrounds. */
export const WALLPAPER_SPRITES: Record<string, number> = {
${WALLPAPERS.map((name) => entry('wallpapers', name, name)).join('\n')}
};

/** Item key (see items.json) → bundled Emerald bag icon. */
export const ITEM_SPRITES: Record<string, number> = {
${items.map(({ key }) => entry('items', key, `'${key}'`)).join('\n')}
};
`,
);

console.log(`sprites built: ${GENERATIONS.map(({ last }) => last).join(' + ')} Pokémon, ${items.length} items, ${WALLPAPERS.length} wallpapers`);
