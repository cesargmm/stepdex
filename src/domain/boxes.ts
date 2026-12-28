export const BOX_COUNT = 20;
export const BOX_COLUMNS = 6;
export const BOX_ROWS = 5;
export const BOX_SIZE = BOX_COLUMNS * BOX_ROWS;

/** Emerald's sixteen backgrounds, in its own order. */
export const WALLPAPERS = [
  'forest', 'city', 'desert', 'savanna', 'crag', 'volcano', 'snow', 'cave',
  'beach', 'seafloor', 'river', 'sky', 'polkadot', 'pokecenter', 'machine', 'plain',
] as const;
export type Wallpaper = (typeof WALLPAPERS)[number];

export interface Slot {
  box: number;
  slot: number;
}

/** Each box starts with its own background, as in the games. */
export const defaultWallpaper = (box: number): Wallpaper => WALLPAPERS[box % WALLPAPERS.length];
export const isWallpaper = (value: string): value is Wallpaper => (WALLPAPERS as readonly string[]).includes(value);

/** The first free slot from the first box on. Equal ones share theirs, so the whole Pokédex fits. */
export function firstFreeSlot(taken: readonly Slot[]): Slot | null {
  const used = new Set(taken.map(({ box, slot }) => box * BOX_SIZE + slot));
  for (let i = 0; i < BOX_COUNT * BOX_SIZE; i += 1) if (!used.has(i)) return { box: Math.floor(i / BOX_SIZE), slot: i % BOX_SIZE };
  return null;
}
