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
import { buildFont } from './lib/pixel-font.mjs';
import { AVATARS, DECORATIONS, EXTRA_DRAWINGS, FIELDS, GENERATIONS, ROOMS, TRAINERS, WALLPAPER_FRAME_TILES, WALLPAPERS } from './lib/sources.mjs';
import { BLOCK, drawBlock, readTileset } from './lib/tileset.mjs';
import { clinic, effect, EFFECTS, spot, SPOTS, tower } from './lib/drawings.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets', 'sprites-src');
const OUT = join(ROOT, 'assets', 'sprites');
const SERVICE = join(ROOT, 'src', 'services', 'sprites');

/** What a file measures at least, in pixels: above what each takes on a phone's screen, or it would look blurred. */
const POKEMON_PIXELS = 384;
const POKEMON_SCALE = 6;
const ITEM_SCALE = 8;
/** People on the map: 16 px wide there, and seen larger than anything else. */
const WALKER_SCALE = 8;
const BUILDING_SCALE = 5;
const EFFECT_SCALE = 8;
const WALLPAPER_SCALE = 6;
const FIELD_SCALE = 5;
const BASE_SCALE = 6;

function upscale(src, scale) {
  const out = new PNG({ width: src.width * scale, height: src.height * scale });
  const [from, to] = [src, out].map(({ data }) => new Uint32Array(data.buffer, data.byteOffset, data.length / 4));
  for (let y = 0; y < src.height; y += 1) {
    const row = y * scale * out.width;
    for (let x = 0; x < src.width; x += 1) to.fill(from[y * src.width + x], row + x * scale, row + (x + 1) * scale);
    for (let again = 1; again < scale; again += 1) to.copyWithin(row + again * out.width, row, row + out.width);
  }
  return out;
}

/** Rows are repeated, so telling each by the one above is what takes the least, and the least time. */
const write = (file, png) => writeFileSync(join(OUT, file), PNG.sync.write(png, { deflateLevel: 6, filterType: 2, deflateStrategy: 0 }));

// Start clean, so a sprite dropped from the catalogue does not stay in the bundle.
rmSync(OUT, { recursive: true, force: true });
const DRAWINGS = [...GENERATIONS, ...EXTRA_DRAWINGS];
for (const dir of [...DRAWINGS.map(({ dir }) => dir), 'trainers', 'avatars', 'base', 'icons', 'fields', 'effects', 'interface', 'items', 'wallpapers']) mkdirSync(join(OUT, dir), { recursive: true });

const range = (last) => Array.from({ length: last }, (_, i) => i + 1);
const solid = (png, x, y) => png.data[(y * png.width + x) * 4 + 3] > 0;
/** The part of a drawing that has something. */
function bounds(png) {
  const [columns, rows] = [Array.from({ length: png.width }, (_, x) => x), Array.from({ length: png.height }, (_, y) => y)];
  const [xs, ys] = [columns.filter((x) => rows.some((y) => solid(png, x, y))), rows.filter((y) => columns.some((x) => solid(png, x, y)))];
  return { left: xs[0], top: ys[0], width: xs.at(-1) - xs[0] + 1, height: ys.at(-1) - ys[0] + 1 };
}
/** How much is empty under each one, as a share of the drawing's height. */
const feet = {};
for (const { dir, last } of DRAWINGS) {
  for (const id of range(last)) {
    const sprite = PNG.sync.read(readFileSync(join(SRC, dir, `${id}.png`)));
    const { top, height } = bounds(sprite);
    (feet[dir] ??= {})[id] = Math.round(((sprite.height - top - height) / sprite.height) * 100) / 100;
    write(`${dir}/${id}.png`, upscale(sprite, Math.round(POKEMON_PIXELS / sprite.width)));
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
/** The same of one more drawing, which it gives back. */
function standing(group, name, png) {
  const { top, height } = bounds(png);
  (feet[group] ??= {})[name] = Math.round(((png.height - top - height) / png.height) * 100) / 100;
  return png;
}
for (const { key } of TRAINERS) write(`trainers/${key}.png`, upscale(standing('trainer', key, cutOut(readFileSync(join(SRC, 'trainers', `${key}.png`)))), POKEMON_SCALE));

/** Every colour of a PNG, also those that its own drawing does not use: tiles of the other drawing do. */
function ownPalette(buffer) {
  const at = buffer.indexOf('PLTE');
  const length = buffer.readUInt32BE(at - 4);
  return Array.from({ length: length / 3 }, (_, i) => [...buffer.subarray(at + 4 + i * 3, at + 7 + i * 3)]);
}

/** A box background as the GBA draws it: 20×18 tiles of 8 px, taken from the frame's drawing and then the pattern's. */
function wallpaper(name) {
  const [frame, bg] = ['frame', 'bg'].map((file) => {
    const buffer = readFileSync(join(SRC, 'wallpapers', `${name}-${file}.png`));
    return { ...readIndices(buffer), palette: ownPalette(buffer) };
  });
  const frameTiles = Math.min((frame.width / 8) * (frame.height / 8), WALLPAPER_FRAME_TILES[name]);
  // Each tile says which palette it is painted with: the frame's is number 1 and the pattern's 2.
  const palettes = [null, frame.palette, bg.palette];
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
      // Nothing is drawn left of the frame but a loose pixel of the beach's.
      if (to % 160 > 1) out.data.set([...palette[index], 255], to * 4);
    }
  }
  return out;
}
for (const name of WALLPAPERS) write(`wallpapers/${name}.png`, upscale(wallpaper(name), WALLPAPER_SCALE));

/** The part of a drawing at (x, y), or its mirror image. */
function crop(src, x, y, width, height, mirrored = false) {
  const out = new PNG({ width, height });
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const from = ((y + row) * src.width + x + (mirrored ? width - 1 - column : column)) * 4;
      src.data.copy(out.data, (row * width + column) * 4, from, from + 4);
    }
  }
  return out;
}

/** A drawing whose first palette colour is the transparent one, as the GBA treats it. */
function cutColour(file) {
  const buffer = readFileSync(join(SRC, file));
  const png = PNG.sync.read(buffer);
  readIndices(buffer).indices.forEach((index, i) => {
    if (index === 0) png.data[i * 4 + 3] = 0;
  });
  return png;
}

/** A battlefield as the GBA draws it: the part above the text, 30×14 tiles of 8 px. Its three palettes are numbers 2 to 4. */
function field(key) {
  const tiles = readIndices(readFileSync(join(SRC, 'fields', `${key}-tiles.png`)));
  const colours = readPalette(readFileSync(join(SRC, 'fields', `${key}-palette.pal`), 'utf8'));
  const map = readFileSync(join(SRC, 'fields', `${key}-map.bin`));
  const out = new PNG({ width: 240, height: 112 });
  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      const entry = map.readUInt16LE(((y >> 3) * 32 + (x >> 3)) * 2);
      const [tile, columns] = [entry & 0x3ff, tiles.width / 8];
      const [tx, ty] = [entry & 0x400 ? 7 - (x % 8) : x % 8, entry & 0x800 ? 7 - (y % 8) : y % 8];
      const index = tiles.indices[(Math.floor(tile / columns) * 8 + ty) * tiles.width + (tile % columns) * 8 + tx] ?? 0;
      out.data.set([...(colours[((entry >> 12) - 2) * 16 + index] ?? colours[0]), 255], (y * out.width + x) * 4);
    }
  }
  return out;
}
/** Rows of the field with only its lines, which can go on for as long as it takes. */
const LINES = { from: 84, count: 16 };
/**
 * A place to stand on, at the size of the file. The ground nearer to the user is the other one again, larger,
 * because the drawing ends before it does. field.json says where.
 */
function battlefield(src, { height, ground, near }) {
  const row = (y) => (y < ground.y + ground.height ? y : LINES.from + ((y - LINES.from) % LINES.count));
  const out = new PNG({ width: src.width * FIELD_SCALE, height: height * FIELD_SCALE });
  const at = (x, y) => (y * src.width + x) * 4;
  const isGround = (x, y) => src.data.readUInt32BE(at(x, y)) !== src.data.readUInt32BE(at(ground.x - 12, y));
  for (let y = 0; y < out.height; y += 1) {
    for (let x = 0; x < out.width; x += 1) {
      const [gx, gy] = [Math.floor((x / FIELD_SCALE - near.middle) / near.scale + ground.width / 2), Math.floor((y / FIELD_SCALE - near.top) / near.scale)];
      const inside = gx >= 0 && gy >= 0 && gx < ground.width && gy < ground.height && isGround(ground.x + gx, ground.y + gy);
      const from = inside ? at(ground.x + gx, ground.y + gy) : at(Math.floor(x / FIELD_SCALE), row(Math.floor(y / FIELD_SCALE)));
      src.data.copy(out.data, (y * out.width + x) * 4, from, from + 4);
    }
  }
  return out;
}
const SCENE = JSON.parse(readFileSync(join(ROOT, 'src', 'screens', 'Battle', 'field.json'), 'utf8'));
for (const key of Object.keys(FIELDS)) write(`fields/${key}.png`, battlefield(field(key), SCENE));

/** Two drawings for each way: standing is `down0`, and walking goes `down1`, `down0`, `down2`. Right is left in a mirror. */
const STEPS = { down: [0, 3, 4], up: [1, 5, 6], left: [2, 7, 8], right: [2, 7, 8] };
const WALKER = { width: 16, height: 32 };
/** One drawing of a person, with the feet where everyone has them: a child is half as tall. Bicycles are twice as wide. Some only ever stand. */
function walking(sheet, way, step) {
  const wide = sheet.width >= 9 * 2 * WALKER.width ? 2 * WALKER.width : WALKER.width;
  const frame = (STEPS[way][step] + 1) * wide > sheet.width ? STEPS[way][0] : STEPS[way][step];
  const out = new PNG({ width: wide, height: WALKER.height });
  PNG.bitblt(crop(sheet, frame * wide, 0, wide, sheet.height, way === 'right'), out, 0, 0, wide, sheet.height, 0, WALKER.height - sheet.height);
  return out;
}
/** Whoever has no drawing from behind for battles is seen as on the map, close up: from the head to the waist. */
function closeUp(person) {
  const SCALE = 3;
  const rows = Array.from({ length: person.height }, (_, y) => y).filter((y) => person.data.subarray(y * person.width * 4, (y + 1) * person.width * 4).some((value, i) => i % 4 === 3 && value > 0));
  const large = upscale(crop(person, 0, rows[0], person.width, person.height - rows[0]), SCALE);
  const out = new PNG({ width: 64, height: 64 });
  const [width, height] = [Math.min(64, large.width), Math.min(62, large.height)];
  PNG.bitblt(large, out, Math.floor((large.width - width) / 2), 0, width, height, Math.floor((64 - width) / 2), 64 - height);
  return out;
}
const walkers = [...new Set(AVATARS.map(({ walker }) => walker))];
for (const walker of walkers) {
  const sheet = cutColour(`avatars/walk-${walker}.png`);
  for (const way of Object.keys(STEPS)) [0, 1, 2].forEach((step) => write(`avatars/walk-${walker}-${way}${step}.png`, upscale(walking(sheet, way, step), WALKER_SCALE)));
}
for (const { key, back, walker } of AVATARS) {
  write(`avatars/${key}-front.png`, upscale(standing('trainer', key, crop(cutColour(`avatars/${key}-front.png`), 0, 0, 64, 64)), POKEMON_SCALE));
  const behind = back ? crop(cutColour(`avatars/${key}-back.png`), 0, 0, 64, 64) : closeUp(walking(cutColour(`avatars/walk-${walker}.png`), 'up', 0));
  write(`avatars/${key}-back.png`, upscale(behind, POKEMON_SCALE));
}

/** The rooms of the secret bases, tidied up, and everything that goes in them without the floor under it. */
const maps = (name) => join(SRC, 'maps', name);
const PEBBLE = 0x20e;
const FLOOR = 0x20a;
const furniture = readTileset(maps('base'));
const rooms = ROOMS.map(({ key, rows }) => {
  const sets = [furniture, readTileset(maps(`room-${key}`), maps('room'))];
  const map = readFileSync(maps(`room-${key}-map.bin`));
  const out = new PNG({ width: rows[0].length * BLOCK, height: rows.length * BLOCK });
  rows.forEach((row, y) => [...row].forEach((_, x) => {
    const id = map.readUInt16LE((y * row.length + x) * 2) & 0x3ff;
    drawBlock(out, sets, id === PEBBLE ? FLOOR : id, x * BLOCK, y * BLOCK);
  }));
  write(`base/room-${key}.png`, upscale(out, BASE_SCALE));
  return sets;
});
for (const { key, width, height, tiles } of DECORATIONS) {
  let out = tiles ? new PNG({ width: width * BLOCK, height: height * BLOCK }) : cutColour(`maps/${key}.png`);
  tiles?.forEach((id, i) => drawBlock(out, rooms[0], id, (i % width) * BLOCK, Math.floor(i / width) * BLOCK, true));
  if (!tiles) out = crop(out, 0, 0, height * BLOCK, height * BLOCK);
  write(`base/${key}.png`, upscale(out, BASE_SCALE));
}
write('base/tower.png', upscale(tower(), BUILDING_SCALE));
write('base/clinic.png', upscale(clinic(), BUILDING_SCALE));
for (const name of Object.keys(SPOTS)) write(`base/${name}.png`, upscale(spot(name), BUILDING_SCALE));
for (const type of Object.keys(EFFECTS)) write(`effects/${type}.png`, upscale(effect(type), EFFECT_SCALE));

/** The small Pokémon of the boxes and the team, with the two drawings they hop between, and only the shape of the legendaries. */
const pokedex = JSON.parse(readFileSync(join(ROOT, 'src', 'domain', 'pokedex', 'pokedex.json'), 'utf8'));
const SHAPE_GREY = 88;
const legendaries = pokedex.filter(({ legendary }) => legendary).map(({ id }) => id);
for (const { id } of pokedex) {
  const icon = cutColour(`icons/${id}.png`);
  standing('icon', id, crop(icon, 0, 0, 32, 32));
  // Most of them look to the left: the others are for going right on the map.
  [0, 1].forEach((frame) => ['', 'r'].forEach((way) => write(`icons/${id}-${way}${frame}.png`, upscale(crop(icon, 0, frame * 32, 32, 32, way === 'r'), POKEMON_SCALE))));
  if (!legendaries.includes(id)) continue;
  const shape = crop(icon, 0, 0, 32, 32);
  for (let i = 0; i < shape.data.length; i += 4) shape.data.fill(SHAPE_GREY, i, i + 3);
  write(`icons/${id}-shape.png`, upscale(shape, POKEMON_SCALE));
}

/** Pieces of Emerald's screens: name → drawing, and the part of it. */
const POCKETS = 6;
const PIECES = {
  'health-foe': ['healthbox_singles_opponent', 0, 0, 101, 31],
  'health-mine': ['healthbox_singles_player', 0, 0, 105, 39],
  'ball-ready': ['ball_display', 0, 0, 8, 8],
  'ball-none': ['ball_display', 8, 0, 8, 8],
  'ball-status': ['ball_display', 16, 0, 8, 8],
  'ball-fainted': ['ball_display', 24, 0, 8, 8],
  hand: ['hand_cursor', 0, 0, 32, 32],
  'hand-grab': ['hand_cursor', 0, 96, 32, 32],
  ...Object.fromEntries(['male', 'female'].flatMap((who) => range(POCKETS).map((n) => [`bag-${who}-${n - 1}`, [`bag_${who}`, 0, (n - 1) * 64, 64, 64]]))),
};
for (const [name, [file, ...part]] of Object.entries(PIECES)) write(`interface/${name}.png`, upscale(crop(cutColour(`interface/${file}.png`), ...part), POKEMON_SCALE));
buildFont(readFileSync(join(SRC, 'interface', 'latin_normal.png')), join(OUT, 'interface', 'emerald.otf'));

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
/** How much is empty under each drawing, as a share of its height. */
export const FEET: Record<1 | 2 | 3 | 'back' | 'icon', Record<number, number>> = {
${[...GENERATIONS.map(({ dir }, i) => [i + 1, dir]), ['back', 'back'], ['icon', 'icon']].map(([name, dir]) => `  ${name}: ${JSON.stringify(feet[dir]).replaceAll('"', '')},`).join('\n')}
};

export const TRAINER_FEET: Record<string, number> = ${JSON.stringify(feet.trainer)};

/** What is seen of an attack, by its type. */
export const EFFECT_SPRITES: Record<string, number> = {
${Object.keys(EFFECTS).map((type) => entry('effects', type, type)).join('\n')}
};

/** Gym leaders and trainers, by key (gyms.ts and trainers.ts). */
export const TRAINER_SPRITES: Record<string, number> = {
${TRAINERS.map(({ key }) => entry('trainers', key, `'${key}'`)).join('\n')}
};

/** The user's character (avatars.ts), by key and view: front, back, and down0 to right2 walking. */
export const AVATAR_SPRITES: Record<string, number> = {
${AVATARS.flatMap(({ key, walker }) => [
  ...['front', 'back'].map((view) => entry('avatars', `${key}-${view}`, `'${key}-${view}'`)),
  ...Object.keys(STEPS).flatMap((way) => [0, 1, 2].map((i) => entry('avatars', `walk-${walker}-${way}${i}`, `'${key}-${way}${i}'`))),
]).join('\n')}
};

/** The small ones of the boxes: their two drawings, and the same looking to the right. */
export const ICON_SPRITES: Record<number, readonly [number, number, number, number]> = {
${pokedex.map(({ id }) => `  ${id}: [${[0, 1, 'r0', 'r1'].map((frame) => `require('../../../assets/sprites/icons/${id}-${frame}.png')`).join(', ')}],`).join('\n')}
};
/** Only the shape of each legendary. */
export const SHAPE_SPRITES: Record<number, number> = {
${legendaries.map((id) => entry('icons', `${id}-shape`, id)).join('\n')}
};

/** Where battles are fought (fields.ts). */
export const FIELD_SPRITES: Record<string, number> = {
${Object.keys(FIELDS).map((key) => entry('fields', key, `'${key}'`)).join('\n')}
};

/** The rooms of the secret bases (rooms.json), by key. */
export const ROOM_SPRITES: Record<string, number> = {
${ROOMS.map(({ key }) => entry('base', `room-${key}`, key)).join('\n')}
};
/** What goes in them (decorations.json), by key. */
export const DECORATION_SPRITES: Record<string, number> = {
${DECORATIONS.map(({ key }) => entry('base', key, `'${key}'`)).join('\n')}
};
/** What stands on the map besides people and Pokémon. */
export const PLACE_SPRITES = {
${['tower', 'clinic', ...Object.keys(SPOTS)].map((name) => entry('base', name, name)).join('\n')}
};

/** Pieces of Emerald's screens. */
export const INTERFACE_SPRITES = {
${Object.keys(PIECES).map((name) => entry('interface', name, `'${name}'`)).join('\n')}
};
export const EMERALD_FONT: number = require('../../../assets/sprites/interface/emerald.otf');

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
