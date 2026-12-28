/**
 * Design tokens for Stepdex ("Soft Dex", see DESIGN.md). Components must never hardcode
 * colors — always read them from the theme, including charts and status bars.
 */

import { TextStyle } from 'react-native';

import { mixColors } from './contrast';

export type ThemeMode = 'light' | 'dark';

/**
 * Every palette the user can pick: blue, purple and orange-red, each in light and dark.
 * `light` and `dark` (blue) are what "system" follows.
 */
export const THEME_IDS = ['light', 'mew', 'ruby', 'dark', 'ghost', 'lava'] as const;
export type ThemeId = (typeof THEME_IDS)[number];
export type ThemePreference = 'system' | ThemeId;

/** Palettes of earlier versions, mapped to the closest one that still exists. */
const RETIRED_THEMES: Record<string, ThemeId> = { emerald: 'light', sapphire: 'dark', midnight: 'dark' };

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || (THEME_IDS as readonly unknown[]).includes(value);
}

/** A saved preference as this version understands it: retired palettes move to their successor. */
export function normalizeThemePreference(value: unknown): ThemePreference {
  if (isThemePreference(value)) return value;
  if (typeof value === 'string' && value in RETIRED_THEMES) return RETIRED_THEMES[value];
  return 'system';
}

/**
 * Geist for everything that is read, Geist Mono for numbers, all registered in App.tsx.
 * Each weight is its own family (Android does not synthesise weights for custom fonts).
 * Press Start 2P is kept for one retro accent: the partner's level badge.
 */
export const fonts = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  bold: 'Geist_700Bold',
  mono: 'GeistMono_500Medium',
  monoBold: 'GeistMono_600SemiBold',
  /** Press Start 2P: level badges only. One weight; never faux-bold it. */
  pixel: 'PressStart2P_400Regular',
} as const;

/** Digits of equal width, so weights and timers do not jump as they change. */
const tabular: TextStyle['fontVariant'] = ['tabular-nums'];

/** 4px grid. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/** Soft, generous corners: controls `md`, cards and sheets `lg`, buttons and chips `pill`. */
export const radius = {
  sm: 8,
  md: 14,
  lg: 24,
  pill: 999,
} as const;

/** Sizes that make the app usable with one thumb. */
export const sizes = {
  /** Minimum touch target */
  touch: 48,
  /** Main action of a screen and set-logging controls */
  touchLarge: 56,
  /** Width of the outline of inputs and unselected controls (cards have none) */
  frame: 1.5,
} as const;

export type TypographyVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'caption'
  | 'overline'
  | 'numberLarge'
  | 'number'
  | 'numberSmall'
  | 'level';

export const typography: Record<TypographyVariant, TextStyle> = {
  /** Screen titles */
  display: { fontFamily: fonts.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  /** Titles inside a screen (workout name, exercise name on its page) */
  title: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  /** Card and section headings */
  heading: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  /** Buttons, chips, tabs */
  label: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  /** Small uppercase legends above values */
  overline: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 16, letterSpacing: 0.9, textTransform: 'uppercase' },
  /** Headline numbers (weight, level, timer) */
  numberLarge: { fontFamily: fonts.monoBold, fontSize: 28, lineHeight: 34, fontVariant: tabular, letterSpacing: -0.5 },
  /** Numbers in set rows and stats */
  number: { fontFamily: fonts.monoBold, fontSize: 16, lineHeight: 22, fontVariant: tabular },
  /** Numbers in tables, axes and badges */
  numberSmall: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 16, fontVariant: tabular },
  /** "Lv56": the one pixel accent */
  level: { fontFamily: fonts.pixel, fontSize: 10, lineHeight: 14 },
};

/** Pokémon type colours: one per section, used as decoration only (never behind text). */
export interface TypeColors {
  fighting: string;
  normal: string;
  water: string;
  grass: string;
  psychic: string;
  steel: string;
  electric: string;
}

export interface ThemeColors {
  /** Screen background */
  background: string;
  /** Cards and sheets */
  surface: string;
  /** Wells inside a card: inputs, tiles, sprite backdrops */
  surfaceAlt: string;
  /** Pressed wells, table stripes, disabled controls */
  surfaceSunken: string;
  /** Hairlines and dividers */
  border: string;
  /** Outline of inputs and unselected controls; 3:1 against surface and background */
  frame: string;
  text: string;
  textMuted: string;
  textFaint: string;

  /** Main action of a screen (Start, Finish, Save) */
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  primarySoft: string;
  danger: string;
  onDanger: string;
  dangerSoft: string;

  /** Status: always shown with an icon or a label, never colour alone */
  good: string;
  warning: string;
  critical: string;
  missing: string;

  /** HP / EXP bars, straight from the battle UI */
  hpGreen: string;
  hpYellow: string;
  hpRed: string;
  hpTrack: string;
  exp: string;

  /** Chart series, assigned in this fixed order and never cycled. Checked for colour-blind
   * separation, lightness and contrast on `surface` with the dataviz palette validator. */
  chart: readonly [string, string, string, string, string, string];
  chartGrid: string;
  chartAxis: string;

  phaseCut: string;
  phaseRecomp: string;
  phaseLeanBulk: string;

  types: TypeColors;
  /**
   * The number badge of a set that is not a normal one (a normal set uses `primary`): `ink`
   * for its number and for the filled badge once done, `soft` behind it before. Each palette
   * picks hues away from its own primary.
   */
  setTypes: Record<SpecialSetType, { ink: string; soft: string }>;
  /** Soft halo behind the partner sprite */
  grass: string;

  /** Modal backdrop */
  overlay: string;
  onOverlay: string;
}

export type SpecialSetType = 'warmup' | 'failure' | 'drop';

/** Set-type colours from their inks: the soft badge is the ink faintly over the card. */
function setTypeColors(surface: string, mode: ThemeMode, warmup: string, failure: string, drop: string): ThemeColors['setTypes'] {
  const soft = (ink: string) => ({ ink, soft: mixColors(surface, ink, mode === 'light' ? 0.12 : 0.18) });
  return { warmup: soft(warmup), failure: soft(failure), drop: soft(drop) };
}

const types: TypeColors = {
  fighting: '#C03028',
  normal: '#A8A878',
  water: '#6890F0',
  grass: '#78C850',
  psychic: '#F85888',
  steel: '#B8B8D0',
  electric: '#F8D030',
};

const lightBase: ThemeColors = {
  background: '#F3F4F7',
  surface: '#FFFFFF',
  surfaceAlt: '#F5F6F9',
  surfaceSunken: '#ECEEF2',
  border: '#E6E8EE',
  frame: '#868B97',
  text: '#15161A',
  textMuted: '#585D69',
  textFaint: '#5F6470',

  primary: '#2563EB',
  primaryPressed: '#1D4FC4',
  onPrimary: '#FFFFFF',
  primarySoft: '#EAF1FE',
  danger: '#C8322C',
  onDanger: '#FFFFFF',
  dangerSoft: '#FDEEEC',

  good: '#1E7A45',
  warning: '#8A5F00',
  critical: '#C8322C',
  missing: '#5F6470',

  hpGreen: '#3CC26E',
  hpYellow: '#F2B92C',
  hpRed: '#EE5A3C',
  hpTrack: '#E7E9EE',
  exp: '#3B9BF5',

  chart: ['#2F67C9', '#D9541E', '#12946A', '#B87A00', '#D45A8C', '#6250D6'],
  chartGrid: '#E6E8EE',
  chartAxis: '#5F6470',

  phaseCut: '#6890F0',
  phaseRecomp: '#E0A838',
  phaseLeanBulk: '#58B058',

  types,
  setTypes: setTypeColors('#FFFFFF', 'light', '#8A5F00', '#B42A25', '#0F7A58'),
  grass: '#E9F4E2',

  overlay: '#15161A',
  onOverlay: '#FFFFFF',
};

const darkBase: ThemeColors = {
  background: '#0E0F12',
  surface: '#18191E',
  surfaceAlt: '#1F2127',
  surfaceSunken: '#272930',
  border: '#2C2F37',
  frame: '#71757F',
  text: '#F2F3F5',
  textMuted: '#A7ABB4',
  textFaint: '#999DA7',

  primary: '#6EA2FF',
  primaryPressed: '#5A8FEF',
  onPrimary: '#0E0F12',
  primarySoft: '#1B2740',
  danger: '#FF7B72',
  onDanger: '#0E0F12',
  dangerSoft: '#3A2022',

  good: '#4ADE80',
  warning: '#E6B84A',
  critical: '#FF7B72',
  missing: '#999DA7',

  hpGreen: '#4ADE80',
  hpYellow: '#F5C542',
  hpRed: '#F26A4B',
  hpTrack: '#2C2F37',
  exp: '#5AB0FF',

  chart: ['#5B97EE', '#E0662E', '#1FAA7A', '#CE8C0A', '#DC5E8C', '#968CEB'],
  chartGrid: '#2C2F37',
  chartAxis: '#999DA7',

  phaseCut: '#6890F0',
  phaseRecomp: '#E0A838',
  phaseLeanBulk: '#58B058',

  types,
  setTypes: setTypeColors('#18191E', 'dark', '#E6B84A', '#FF7B72', '#2DD4BF'),
  grass: '#1E2A1E',

  overlay: '#000000',
  onOverlay: '#FFFFFF',
};

/** Clásico: blue on cool grey. */
const lightColors: ThemeColors = lightBase;

/** Mew: lilac paper and a purple accent. */
const mewColors: ThemeColors = {
  ...lightBase,
  background: '#F5F3F9',
  surfaceAlt: '#F7F5FB',
  surfaceSunken: '#EEEBF4',
  border: '#E8E4F0',
  frame: '#8A8599',
  textMuted: '#5B5868',
  textFaint: '#625F70',
  missing: '#625F70',
  chartAxis: '#625F70',
  chartGrid: '#E8E4F0',
  hpTrack: '#EAE7F1',

  primary: '#7C3AED',
  primaryPressed: '#6828D4',
  primarySoft: '#F2ECFE',
  exp: '#8B5CF6',
  chart: ['#6D3FD9', '#D9541E', '#12946A', '#B87A00', '#D45A8C', '#2F67C9'],
};

/** Rubí: warm paper and an orange-red accent; danger turns raspberry so it stays distinct. */
const rubyColors: ThemeColors = {
  ...lightBase,
  background: '#F7F4F1',
  surfaceAlt: '#FAF7F4',
  surfaceSunken: '#F1ECE7',
  border: '#ECE5DE',
  frame: '#8C857F',
  textMuted: '#5E5853',
  textFaint: '#655F5A',
  missing: '#655F5A',
  chartAxis: '#655F5A',
  chartGrid: '#ECE5DE',
  hpTrack: '#EDE7E1',

  primary: '#C2410C',
  primaryPressed: '#A3360A',
  primarySoft: '#FDEEE6',
  danger: '#A8235A',
  dangerSoft: '#FBEAF1',
  exp: '#F07A3A',
  chart: ['#C2410C', '#2F67C9', '#12946A', '#B87A00', '#D45A8C', '#6250D6'],
  // Amber and red sit too close to the orange accent: blue warm-ups, raspberry failures.
  setTypes: setTypeColors('#FFFFFF', 'light', '#2F5FB8', '#A8235A', '#0F7A58'),
};

/** Noche: blue on near-black. */
const darkColors: ThemeColors = darkBase;

/** Gengar: purple night. */
const ghostColors: ThemeColors = {
  ...darkBase,
  background: '#100E15',
  surface: '#1A1721',
  surfaceAlt: '#221E2B',
  surfaceSunken: '#2A2534',
  border: '#302A3B',
  frame: '#7A7388',
  textMuted: '#ADA6BB',
  textFaint: '#9F98AD',
  missing: '#9F98AD',
  chartAxis: '#9F98AD',
  chartGrid: '#302A3B',
  hpTrack: '#302A3B',

  primary: '#B794FF',
  primaryPressed: '#A47EF5',
  onPrimary: '#100E15',
  primarySoft: '#2A2142',
  exp: '#B794FF',
  chart: ['#A88BF0', '#E0662E', '#1FAA7A', '#CE8C0A', '#DC5E8C', '#5B97EE'],
  setTypes: setTypeColors('#1A1721', 'dark', '#E6B84A', '#FF7B72', '#2DD4BF'),
};

/** Magma: orange on charcoal. */
const lavaColors: ThemeColors = {
  ...darkBase,
  background: '#120F0D',
  surface: '#1C1815',
  surfaceAlt: '#241F1B',
  surfaceSunken: '#2D2722',
  border: '#352E28',
  frame: '#857A70',
  textMuted: '#B6ABA2',
  textFaint: '#A89D94',
  missing: '#A89D94',
  chartAxis: '#A89D94',
  chartGrid: '#352E28',
  hpTrack: '#352E28',

  primary: '#FF8A4C',
  primaryPressed: '#F07A3A',
  onPrimary: '#120F0D',
  primarySoft: '#3B2518',
  danger: '#FF7088',
  dangerSoft: '#3F1F27',
  critical: '#FF7088',
  exp: '#FF9B5E',
  chart: ['#F07A3A', '#5B97EE', '#1FAA7A', '#CE8C0A', '#DC5E8C', '#968CEB'],
  // Amber sits too close to the orange accent: blue warm-ups.
  setTypes: setTypeColors('#1C1815', 'dark', '#6EA2FF', '#FF7088', '#2DD4BF'),
};

export interface Theme {
  id: ThemeId;
  mode: ThemeMode;
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
  sizes: typeof sizes;
  typography: typeof typography;
}

const theme = (id: ThemeId, mode: ThemeMode, colors: ThemeColors): Theme => ({ id, mode, colors, spacing, radius, sizes, typography });

export const themes: Record<ThemeId, Theme> = {
  light: theme('light', 'light', lightColors),
  mew: theme('mew', 'light', mewColors),
  ruby: theme('ruby', 'light', rubyColors),
  dark: theme('dark', 'dark', darkColors),
  ghost: theme('ghost', 'dark', ghostColors),
  lava: theme('lava', 'dark', lavaColors),
};

/** The palette a preference resolves to; "system" follows the phone with the blue pair. */
export function resolveTheme(preference: ThemePreference, systemScheme: string | null | undefined): Theme {
  if (preference === 'system') return themes[systemScheme === 'dark' ? 'dark' : 'light'];
  return themes[preference] ?? themes.light;
}
