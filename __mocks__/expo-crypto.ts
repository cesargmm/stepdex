/** Jest stand-in for expo-crypto: Node's CSPRNG. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const crypto = require('node:crypto');

export function getRandomBytes(count: number): Uint8Array {
  return new Uint8Array(crypto.randomBytes(count));
}
