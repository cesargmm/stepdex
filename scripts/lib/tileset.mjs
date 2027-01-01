// The GBA builds its maps from blocks of 16×16 px ("metatiles"), each made of two layers of four 8 px tiles.
// A map has two sets of them: the first, with blocks and tiles below 512 and palettes below 6, and its own.
import { readFileSync } from 'node:fs';

import { readIndices, readPalette } from './indexed-png.mjs';

export const BLOCK = 16;
const OWN = 512;
const OWN_PALETTES = 6;
const PALETTES = 16;

/** A set of blocks, from files that start with `path`. Blocks may be those of another set (the secret bases share them). */
export function readTileset(path, blocks = path) {
  return {
    tiles: readIndices(readFileSync(`${path}-tiles.png`)),
    palettes: Array.from({ length: PALETTES }, (_, i) => readPalette(readFileSync(`${path}-${String(i).padStart(2, '0')}.pal`, 'utf8'))),
    blocks: readFileSync(`${blocks}-metatiles.bin`),
  };
}

/** Draws a block at (left, top). With `loose`, only what belongs to the first set: a piece of furniture without the floor under it. */
export function drawBlock(out, [first, own], id, left, top, loose = false) {
  const [{ blocks }, at] = id < OWN ? [first, id] : [own, id - OWN];
  for (let n = 0; n < 8; n += 1) {
    const entry = blocks.readUInt16LE(at * 16 + n * 2);
    const tile = entry & 0x3ff;
    if (loose && tile >= OWN) continue;
    const [{ tiles }, number] = tile < OWN ? [first, tile] : [own, tile - OWN];
    const palette = (entry >> 12 < OWN_PALETTES ? first : own).palettes[entry >> 12];
    const columns = tiles.width / 8;
    for (let i = 0; i < 64; i += 1) {
      const [x, y] = [i % 8, i >> 3];
      const [tx, ty] = [entry & 0x400 ? 7 - x : x, entry & 0x800 ? 7 - y : y];
      const index = tiles.indices[(Math.floor(number / columns) * 8 + ty) * tiles.width + (number % columns) * 8 + tx];
      if (!index) continue;
      out.data.set([...palette[index], 255], ((top + ((n >> 1) & 1) * 8 + y) * out.width + left + (n & 1) * 8 + x) * 4);
    }
  }
}
