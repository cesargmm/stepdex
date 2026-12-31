// Emerald's own letters as a font file. Its drawing has 16 characters in each row, 16×16 pixels
// each; the blue around a character says how wide it is, and the grey is its shadow, which the app draws.
import { writeFileSync } from 'node:fs';

import opentype from 'opentype.js';

import { readIndices } from './indexed-png.mjs';

const CELL = 16;
const UNIT = 100;
/** Pixels of a cell above the line the letters stand on. */
const BASELINE = 13;
/** The drawing of the space does not say how wide it is. */
const SPACE = 4;

/** Character → its place in the drawing (charmap.txt). */
const PLACES = new Map([[' ', 0x00]]);
const run = (text, from) => [...text].forEach((char, i) => char !== '\0' && PLACES.set(char, from + i));
run('ÀÁÂÇÈÉÊËÌ\0ÎÏÒÓÔŒÙÚÛÑßàá\0çèéêëì\0îïòóôœùúûñºª', 0x01);
run('&+', 0x2d);
run('=;', 0x35);
run('¿¡', 0x51);
run('Í%()', 0x5a);
run('â', 0x68);
run('í', 0x6f);
run('<>', 0x85);
run('0123456789!?.-·…“”‘’♂♀\0,×/ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz▶:ÄÖÜäöü', 0xa1);
/** Drawn the same. */
const ALSO = { "'": '’', '−': '-', '–': '-', '—': '-', '\u00a0': ' ' };

export function buildFont(drawing, file) {
  const { width, indices } = readIndices(drawing);
  const at = (place, x, y) => indices[(Math.floor(place / 16) * CELL + y) * width + (place % 16) * CELL + x];
  const outside = at(PLACES.get('A'), CELL - 1, 0);
  const paper = at(PLACES.get('A'), 0, 0);
  // The left stroke of an L, on the line, is ink.
  const L = PLACES.get('L');
  const ink = [0, 1, 2].map((x) => at(L, x, BASELINE - 4)).find((index) => index !== paper);

  const glyph = (char, place) => {
    let advance = 0;
    while (advance < CELL && at(place, advance, 0) !== outside) advance += 1;
    if (place === 0) advance = SPACE;
    const path = new opentype.Path();
    const box = (x0, y0, x1, y1) => {
      const [left, right, top, bottom] = [x0 * UNIT, x1 * UNIT, (BASELINE - y0) * UNIT, (BASELINE - y1) * UNIT];
      path.moveTo(left, bottom);
      path.lineTo(left, top);
      path.lineTo(right, top);
      path.lineTo(right, bottom);
      path.close();
    };
    const on = (x, y) => x < CELL && y < CELL && at(place, x, y) === ink;
    // Rows and then columns: each covers the hairlines smoothing would leave between the others.
    for (let y = 0; y < CELL; y += 1) for (let x = 0, from; x < CELL; x += 1) if (on(x, y)) { from = x; while (on(x, y)) x += 1; box(from, y, x, y + 1); }
    for (let x = 0; x < CELL; x += 1) for (let y = 0, from; y < CELL; y += 1) if (on(x, y)) { from = y; while (on(x, y)) y += 1; if (y - from > 1) box(x, from, x + 1, y); }
    return new opentype.Glyph({ name: `u${char.codePointAt(0).toString(16)}`, unicode: char.codePointAt(0), advanceWidth: advance * UNIT, path });
  };
  const chars = [...PLACES, ...Object.entries(ALSO).map(([char, same]) => [char, PLACES.get(same)])];
  const font = new opentype.Font({
    familyName: 'Emerald', styleName: 'Regular', unitsPerEm: CELL * UNIT, ascender: BASELINE * UNIT, descender: (BASELINE - CELL) * UNIT,
    glyphs: [new opentype.Glyph({ name: '.notdef', advanceWidth: 6 * UNIT, path: new opentype.Path() }), ...chars.map(([char, place]) => glyph(char, place))],
  });
  writeFileSync(file, Buffer.from(font.toArrayBuffer()));
}
