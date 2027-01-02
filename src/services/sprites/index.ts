import { Generation, generationOf, speciesName } from '@/domain/pokedex';

import catalog from './items.json';
import { AVATAR_SPRITES, BACK_SPRITES, FEET, ITEM_SPRITES, POKEMON_SPRITES, SHINY_SPRITES, TRAINER_FEET, TRAINER_SPRITES } from './registry.generated';

/** What a sprite can show: a Generation I–III Pokémon, a bag item or a trainer. */
export type SpriteKind = 'pokemon' | 'item' | 'trainer';

export interface SpriteRef {
  kind: SpriteKind;
  /** National dex number for a Pokémon, item key (see items.json) for an item. */
  key: string;
}

export type SpriteLanguage = 'en' | 'es';

export interface ItemInfo {
  key: string;
  /** Emerald's drawing and the palette it is painted with (used by scripts/build-sprites.mjs). */
  icon: string;
  palette: string;
  /** Official names. */
  en: string;
  es: string;
}

/** Every Generation III item with an Emerald bag icon, in the game's own order. */
export const ITEMS: readonly ItemInfo[] = catalog;

const ITEMS_BY_KEY = new Map(ITEMS.map((item) => [item.key, item]));

/** Which drawing of a Pokémon. */
export interface Drawing {
  shiny?: boolean;
  back?: boolean;
}

/** A species that is newer than the generation the user wants keeps its own. */
const drawnIn = (species: number, mode: Generation): Generation => Math.max(mode, generationOf(species)) as Generation;
/** How much of a drawing is empty under the feet, as a share of its height: to stand several on the same ground. */
export const feetOf = (species: number, mode: Generation = 3, back = false): number => FEET[back ? 'back' : drawnIn(species, mode)][species] ?? 0;

/** The same for a trainer. */
export const trainerFeet = (key: string): number => TRAINER_FEET[key] ?? 0;

/**
 * The bundled image of a sprite. A key with no sprite (`npm run sprites` has not run, or a
 * backup names one that no longer exists) gives null and <Sprite> draws a placeholder.
 *
 * `mode` is the generation whose drawings the user wants; a species that is newer keeps its own.
 */
export function getSpriteSource(kind: SpriteKind, key: string | number, mode: Generation = 3, { shiny = false, back = false }: Drawing = {}): number | null {
  if (kind === 'item') return ITEM_SPRITES[String(key)] ?? null;
  if (kind === 'trainer') return TRAINER_SPRITES[String(key)] ?? AVATAR_SPRITES[`${key}-front`] ?? null;
  if (back) return BACK_SPRITES[shiny ? 'shiny' : 'plain'][Number(key)] ?? null;
  const generation = drawnIn(Number(key), mode);
  // The first generation had no shiny ones: those are drawn as in the second.
  if (shiny) return SHINY_SPRITES[Math.max(2, generation) as 2 | 3][Number(key)] ?? null;
  return POKEMON_SPRITES[generation][Number(key)] ?? null;
}

/** One text for a sprite: "pokemon-25", "item-potion". */
export const spriteKey = ({ kind, key }: SpriteRef): string => `${kind}-${key}`;

/** A sprite's official name; Pokémon are called the same in English and Spanish. Empty if unknown. */
export function spriteName({ kind, key }: SpriteRef, language: SpriteLanguage): string {
  return kind === 'pokemon' ? speciesName(Number(key)) : (ITEMS_BY_KEY.get(key)?.[language] ?? '');
}

/** How many sprites this build carries, for the About card. */
export const BUNDLED_SPRITES = {
  pokemon: Object.keys(POKEMON_SPRITES[3]).length,
  items: Object.keys(ITEM_SPRITES).length,
};
