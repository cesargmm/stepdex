// Emerald stores an item icon as a 16-colour drawing plus a separate palette, so one drawing
// serves several items (every TM, every scarf). pngjs only gives final colours; these helpers
// read the raw palette indices and paint them with another palette.
import { inflateSync } from 'node:zlib';

import { PNG } from 'pngjs';

/** Palette index of every pixel of a non-interlaced indexed PNG, row by row. */
export function readIndices(buffer) {
  let header = null;
  const data = [];
  for (let at = 8; at < buffer.length; ) {
    const length = buffer.readUInt32BE(at);
    const type = buffer.toString('latin1', at + 4, at + 8);
    const body = buffer.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], color: body[9], interlace: body[12] };
    } else if (type === 'IDAT') data.push(body);
    at += length + 12;
  }
  if (!header || header.color !== 3 || header.interlace !== 0) throw new Error('not a plain indexed PNG');

  const { width, height, depth } = header;
  const raw = inflateSync(Buffer.concat(data));
  const stride = Math.ceil((width * depth) / 8);
  const indices = new Uint8Array(width * height);
  let previous = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const start = y * (stride + 1);
    const line = unfilter(raw[start], raw.subarray(start + 1, start + 1 + stride), previous);
    for (let x = 0; x < width; x += 1) {
      const bit = x * depth;
      indices[y * width + x] = (line[bit >> 3] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
    }
    previous = line;
  }
  return { width, height, indices };
}

/** Undoes a PNG row filter (one byte per pixel or less, so the left neighbour is one byte back). */
function unfilter(filter, row, above) {
  const out = new Uint8Array(row.length);
  for (let i = 0; i < row.length; i += 1) {
    const left = i > 0 ? out[i - 1] : 0;
    const up = above[i];
    const corner = i > 0 ? above[i - 1] : 0;
    const add = [0, left, up, (left + up) >> 1, paeth(left, up, corner)][filter];
    if (add === undefined) throw new Error(`unknown PNG filter ${filter}`);
    out[i] = (row[i] + add) & 255;
  }
  return out;
}

function paeth(left, up, corner) {
  const estimate = left + up - corner;
  const [dl, du, dc] = [left, up, corner].map((v) => Math.abs(estimate - v));
  if (dl <= du && dl <= dc) return left;
  return du <= dc ? up : corner;
}

/** Colours of a JASC .pal file: `JASC-PAL`, version, count, then one `r g b` per line. */
export function readPalette(text) {
  const [magic, , count, ...colors] = text.split(/\r?\n/);
  if (magic !== 'JASC-PAL') throw new Error('not a JASC palette');
  return colors.slice(0, Number(count)).map((line) => line.trim().split(/\s+/).map(Number));
}

/** Paints a drawing with a palette. Index 0 is the GBA's transparent colour. */
export function paint({ width, height, indices }, palette) {
  const png = new PNG({ width, height });
  indices.forEach((index, i) => {
    if (index === 0) return; // pngjs starts all zeros: transparent
    const [r, g, b] = palette[index];
    png.data.set([r, g, b, 255], i * 4);
  });
  return png;
}
