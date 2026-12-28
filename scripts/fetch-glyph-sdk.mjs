// Downloads Nothing's Glyph SDK, which modules/walk-tracker compiles against. Its licence allows
// using it in non-commercial apps but not redistributing it, so it is not committed.
// usage: npm run glyph-sdk
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMMIT = '8ee807a9312a640b0d43051450924e3446bc1d78';
const URL = `https://raw.githubusercontent.com/Nothing-Developer-Programme/Glyph-Developer-Kit/${COMMIT}/sdk/glyph-matrix-sdk-2.0.aar`;
const SHA256 = '329393019db5f0f987c6245855d13fa273d06756c68829ca0f6ae686ba336da1';
const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'modules/walk-tracker/android/libs/glyph-matrix-sdk-2.0.aar');

const isRight = (bytes) => createHash('sha256').update(bytes).digest('hex') === SHA256;

if (existsSync(FILE) && isRight(readFileSync(FILE))) {
  console.log('glyph SDK: already there');
} else {
  const response = await fetch(URL);
  if (!response.ok) throw new Error(`glyph SDK: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!isRight(bytes)) throw new Error('glyph SDK: the file is not the expected one');
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, bytes);
  console.log('glyph SDK: downloaded');
}
