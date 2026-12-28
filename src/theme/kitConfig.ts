/**
 * The few words and the number format the kit's components need, so the kit depends on no
 * i18n library. English by default; an app with translations calls `configureKit` once at
 * startup (and again when the language changes), e.g. with its own `t()`:
 *
 *   configureKit({ locale: i18n.language, labels: { back: t('common.back'), … } });
 *
 * Components read it at render time, so re-render after changing it (changing the language
 * usually re-renders the whole tree anyway).
 */
export interface KitLabels {
  /** ScreenHeader's back button. */
  back: string;
  /** A sprite that was not bundled (screen readers). */
  spriteMissing: string;
  /** ThemePicker. */
  theme: string;
  themeLight: string;
  themeDark: string;
  themeNames: Record<string, string>;
  /** LevelUpOverlay. */
  grew: (name: string, level: number) => string;
  evolving: (name: string) => string;
  evolved: (from: string, to: string) => string;
  continue: string;
}

export interface KitConfig {
  /** BCP 47 language for numbers, e.g. 'en' or 'es'. */
  locale: string;
  labels: KitLabels;
}

const config: KitConfig = {
  locale: 'en',
  labels: {
    back: 'Back',
    spriteMissing: 'Sprite not available',
    theme: 'Theme',
    themeLight: 'light',
    themeDark: 'dark',
    themeNames: { system: 'System', light: 'Classic', mew: 'Mew', ruby: 'Ruby', dark: 'Night', ghost: 'Gengar', lava: 'Magma' },
    grew: (name, level) => `${name} grew to Lv. ${level}!`,
    evolving: (name) => `What? ${name} is evolving!`,
    evolved: (from, to) => `Congratulations! Your ${from} evolved into ${to}!`,
    continue: 'Continue',
  },
};

export function configureKit(changes: { locale?: string; labels?: Partial<KitLabels> }): void {
  if (changes.locale) config.locale = changes.locale;
  if (changes.labels) config.labels = { ...config.labels, ...changes.labels };
}

export const kitLabels = (): KitLabels => config.labels;
export const kitLocale = (): string => config.locale;

/** A number in the kit's locale, grouping only from 10 000 up (Spanish does that anyway, so tables read alike). */
export function formatNumber(value: number, maxDecimals = 1, minDecimals = 0): string {
  return new Intl.NumberFormat(config.locale, {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
    useGrouping: Math.abs(value) >= 10000,
  }).format(value);
}

/** Shares under this one have a decimal: a whole city goes slowly at first. */
const SMALL_SHARE = 0.1;
/** A share (0–1) as a percentage, never rounded up: 100 % means that nothing is left. */
export function formatPercent(share: number): string {
  const decimals = share < SMALL_SHARE ? 1 : 0;
  const parts = 100 * 10 ** decimals;
  return new Intl.NumberFormat(config.locale, { style: 'percent', maximumFractionDigits: decimals }).format(Math.floor(share * parts + 1e-9) / parts);
}

/** Metres to the nearest ten, or kilometres. */
export const formatDistance = (metres: number): string =>
  metres < 1000 ? `${formatNumber(Math.round(metres / 10) * 10, 0)} m` : `${formatNumber(metres / 1000, 1, 1)} km`;

/** Accepts "12.5" or "12,5"; null when it is not a number. */
export function parseDecimal(input: string): number | null {
  const cleaned = input.trim().replace(',', '.');
  if (cleaned === '' || !/^-?\d*\.?\d*$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}
