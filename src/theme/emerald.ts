import type { PokemonType } from '@/domain/pokedex';

/**
 * The colours inside the game's own pieces: a health box, a type's label, a bar. They are part of a
 * drawing, like a sprite's, so they are the same in every theme. Everything around them uses the theme.
 */
export const emerald = {
  /** Letters and their shadow, on light and on dark. */
  ink: '#5A5252', inkShadow: '#D5CDD5', light: '#FFFFFF', lightShadow: '#5A5A6A', gold: '#F6BD20',
  /** Bars and labels. */
  tag: '#4A5A52', healthTrack: '#506858', hpGreen: '#5ACD73', hpYellow: '#E6B400', hpRed: '#E65A39', exp: '#41A4F6',
} as const;

/** The label of each type (graphics/types), with white letters. */
export const TYPE_COLORS: Record<PokemonType | 'unknown', string> = {
  normal: '#8B8B5A', fire: '#D5621A', water: '#4A73D5', grass: '#4A9429', electric: '#B48300', ice: '#398B94', fighting: '#B42929', poison: '#9C399C',
  ground: '#A47B31', flying: '#7362CD', psychic: '#D5397B', bug: '#738B10', rock: '#8B7329', ghost: '#5A4A83', dragon: '#5A31E6', dark: '#5A4A41', steel: '#6A6A8B',
  unknown: '#4A7B73',
};
export const STATUS_COLORS: Record<string, string> = {
  poison: '#A44AA4', toxic: '#A44AA4', paralysis: '#8B7B00', sleep: '#73736A', freeze: '#4A7BBD', burn: '#C5522A', fainted: '#A42929',
};
