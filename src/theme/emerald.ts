import type { PokemonType } from '@/domain/pokedex';

/**
 * The colours of Pokémon Emerald's own screens, read from its palettes. Boxes, a Pokémon, attacks,
 * battles and the bag look like the game in every theme, so these do not change with it.
 */
export const emerald = {
  /** Letters and their shadow, on light and on dark. */
  ink: '#5A5252', inkShadow: '#D5CDD5', light: '#FFFFFF', lightShadow: '#5A5A6A',
  red: '#D53929', blue: '#2952B4',
  /** The white window with a violet edge. */
  window: '#FFFFFF', windowEdge: '#52629C', windowRim: '#A4B4DE', windowDark: '#4A4152', pressed: '#D5DEF6',
  /** What is said in a battle. */
  message: '#6AA4A4', messageDark: '#2F6266', messageRim: '#D54A39',
  health: '#FFFFDE', healthTrack: '#506858', hpGreen: '#5ACD73', hpYellow: '#E6B400', hpRed: '#E65A39', exp: '#41A4F6', gold: '#F6BD20', tag: '#4A5A52',
  /** A Pokémon's three pages. */
  header: '#BD6AD5', headerLight: '#D594F6', headerPale: '#FFE6FF',
  picture: '#9CDEA4', pictureEdge: '#5AAC83',
  info: '#318B73', infoTitle: '#629CDE', infoLabel: '#9CDEA4',
  skills: '#735AD5', skillsTitle: '#D5A400', skillsLabel: '#CDDE7B',
  moves: '#5229C5', movesTitle: '#D520D5', movesLabel: '#ACDEDE',
  paper: '#F6FFF6',
  bagEdge: '#295273', bagDark: '#293941', bagList: '#FFFFCD', bagRim: '#FFE68B',
  slot: '#6AACE6', slotEdge: '#294A83', slotLight: '#9CD5F6', slotFainted: '#D57B6A',
  storage: '#5A7BA4', storageDark: '#394A62', storageLight: '#A4C5E6',
  button: '#735AB4', buttonEdge: '#4A4152', buttonOff: '#9C949C',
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
