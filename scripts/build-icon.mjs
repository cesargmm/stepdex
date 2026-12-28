// Builds the app icon in the same style as the sister apps: an item sprite (here the
// Vs. Seeker) on a flat graphite circle with transparent corners. The 24 px original is enlarged
// only by whole multiples, nearest-neighbour, so every pixel stays a sharp square.
//
//   assets/icon.png                       1024 px, circle edge to edge (legacy Android, Expo Go)
//   assets/adaptive-icon.png              1024 px, circle inside the 66 % safe zone, so every
//                                         launcher mask (circle, squircle, rounded square) keeps it whole
//   assets/adaptive-icon-background.png   1024 px, fully transparent: the corners stay see-through
//
// usage: node scripts/build-icon.mjs      (after `npm run sprites`)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PNG } from 'pngjs';

import { paint, readIndices, readPalette } from './lib/indexed-png.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets', 'sprites-src');
const ITEM = 'vs-seeker';
const SIZE = 1024;
/** Same graphite as the sister apps. */
const BACKGROUND = [0x2e, 0x30, 0x36];

const { icon, palette } = JSON.parse(readFileSync(join(ROOT, 'src', 'services', 'sprites', 'items.json'), 'utf8')).find(
  (item) => item.key === ITEM,
);
const sprite = paint(
  readIndices(readFileSync(join(SRC, 'item-icons', `${icon}.png`))),
  readPalette(readFileSync(join(SRC, 'item-palettes', `${palette}.pal`), 'utf8')),
);

/** Bounding box of the opaque pixels, to centre the drawing rather than its padding. */
function contentBox(png) {
  const box = { minX: png.width, minY: png.height, maxX: -1, maxY: -1 };
  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      if (png.data[(y * png.width + x) * 4 + 3] === 0) continue;
      box.minX = Math.min(box.minX, x);
      box.minY = Math.min(box.minY, y);
      box.maxX = Math.max(box.maxX, x);
      box.maxY = Math.max(box.maxY, y);
    }
  }
  return box;
}

/** Share of a pixel inside the circle, 4×4 supersampled so the edge is smooth. */
function circleCoverage(x, y, radius) {
  let inside = 0;
  for (let i = 0; i < 16; i += 1) {
    const dx = x + ((i % 4) + 0.5) / 4 - SIZE / 2;
    const dy = y + (Math.floor(i / 4) + 0.5) / 4 - SIZE / 2;
    if (dx * dx + dy * dy <= radius * radius) inside += 1;
  }
  return inside / 16;
}

function build(file, diameter, scale) {
  const out = new PNG({ width: SIZE, height: SIZE });
  const box = contentBox(sprite);
  const left = Math.round(SIZE / 2 - ((box.minX + box.maxX + 1) / 2) * scale);
  const top = Math.round(SIZE / 2 - ((box.minY + box.maxY + 1) / 2) * scale);

  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const sx = Math.floor((x - left) / scale);
      const sy = Math.floor((y - top) / scale);
      const from = sx >= 0 && sy >= 0 && sx < sprite.width && sy < sprite.height ? (sy * sprite.width + sx) * 4 : -1;
      const opaque = from >= 0 && sprite.data[from + 3] > 0;
      const color = opaque ? sprite.data.subarray(from, from + 3) : BACKGROUND;
      const alpha = opaque ? 255 : Math.round(255 * circleCoverage(x, y, diameter / 2));
      out.data.set([...color, alpha], (y * SIZE + x) * 4);
    }
  }
  writeFileSync(join(ROOT, 'assets', file), PNG.sync.write(out));
  console.log(`assets/${file}: circle ${diameter}px, ${ITEM} ×${scale} (${(box.maxX - box.minX + 1) * scale}px wide)`);
}

build('icon.png', SIZE, 29);
build('adaptive-icon.png', Math.round((SIZE * 2) / 3), 20);

writeFileSync(join(ROOT, 'assets', 'adaptive-icon-background.png'), PNG.sync.write(new PNG({ width: SIZE, height: SIZE })));
console.log('assets/adaptive-icon-background.png: transparent');
