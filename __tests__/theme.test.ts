import { contrastRatio } from '@/theme/contrast';
import { isThemePreference, normalizeThemePreference, resolveTheme, THEME_IDS, ThemeColors, themes } from '@/theme/tokens';

const MODES = THEME_IDS;
const AA_TEXT = 4.5;
const AA_GRAPHIC = 3;

/** Every [foreground, background] pair the UI puts text on. */
function textPairs(c: ThemeColors): [string, string, string][] {
  const surfaces: [string, string][] = [
    ['background', c.background],
    ['surface', c.surface],
    ['surfaceAlt', c.surfaceAlt],
    ['surfaceSunken', c.surfaceSunken],
  ];
  const inks: [string, string][] = [
    ['text', c.text],
    ['textMuted', c.textMuted],
    ['textFaint', c.textFaint],
  ];
  const onSurfaces = inks.flatMap(([ink, fg]) =>
    surfaces.map(([name, bg]): [string, string, string] => [`${ink} on ${name}`, fg, bg]),
  );
  return [
    ...onSurfaces,
    ['onPrimary on primary', c.onPrimary, c.primary],
    ['onPrimary on primaryPressed', c.onPrimary, c.primaryPressed],
    ['primary on surface', c.primary, c.surface],
    ['primary on primarySoft', c.primary, c.primarySoft],
    ['onDanger on danger', c.onDanger, c.danger],
    ['danger on surface', c.danger, c.surface],
    ['danger on dangerSoft', c.danger, c.dangerSoft],
    ['good on surface', c.good, c.surface],
    ['warning on surface', c.warning, c.surface],
    ['critical on surface', c.critical, c.surface],
    ['missing on surface', c.missing, c.surface],
    ['chartAxis on surface', c.chartAxis, c.surface],
    ['onOverlay on overlay', c.onOverlay, c.overlay],
  ];
}

describe.each(MODES)('%s theme', (mode) => {
  const c = themes[mode].colors;

  it.each(textPairs(c))('%s reaches AA for text', (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(c.chart.map((color, i): [number, string] => [i + 1, color]))(
    'chart series %i stands out from the card',
    (_i, color) => {
      expect(contrastRatio(color, c.surface)).toBeGreaterThanOrEqual(AA_GRAPHIC);
    },
  );

  it.each(['warmup', 'failure', 'drop'] as const)('%s sets read on their badge, empty and done', (type) => {
    const { ink, soft } = c.setTypes[type];
    expect(contrastRatio(ink, soft)).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrastRatio(c.onPrimary, ink)).toBeGreaterThanOrEqual(AA_TEXT);
    // Told apart from a normal set, which is in the palette's primary.
    expect(ink).not.toBe(c.primary);
  });

  it('outlines of inputs stand out from the surfaces they sit on', () => {
    expect(contrastRatio(c.frame, c.surface)).toBeGreaterThanOrEqual(AA_GRAPHIC);
    expect(contrastRatio(c.frame, c.background)).toBeGreaterThanOrEqual(AA_GRAPHIC);
  });
});

describe('theme parity', () => {
  it.each(THEME_IDS)('%s defines the same tokens as light', (id) => {
    expect(Object.keys(themes[id].colors).sort()).toEqual(Object.keys(themes.light.colors).sort());
  });

  it('offers blue, purple and orange-red, each in light and dark', () => {
    expect(THEME_IDS.filter((id) => themes[id].mode === 'light')).toEqual(['light', 'mew', 'ruby']);
    expect(THEME_IDS.filter((id) => themes[id].mode === 'dark')).toEqual(['dark', 'ghost', 'lava']);
  });

  it('moves palettes of earlier versions to their successor', () => {
    expect(normalizeThemePreference('emerald')).toBe('light');
    expect(normalizeThemePreference('sapphire')).toBe('dark');
    expect(normalizeThemePreference('midnight')).toBe('dark');
    expect(normalizeThemePreference('ghost')).toBe('ghost');
    expect(normalizeThemePreference('neon')).toBe('system');
  });

  it('system follows the phone with the classic palettes', () => {
    expect(resolveTheme('system', 'dark').id).toBe('dark');
    expect(resolveTheme('system', 'light').id).toBe('light');
    expect(resolveTheme('system', null).id).toBe('light');
    expect(resolveTheme('ghost', 'light').id).toBe('ghost');
  });

  it('recognises saved preferences', () => {
    expect(isThemePreference('lava')).toBe(true);
    expect(isThemePreference('system')).toBe(true);
    expect(isThemePreference('neon')).toBe(false);
  });

  it('every colour is a #RRGGBB hex', () => {
    const flat = (c: ThemeColors) => [
      ...Object.values(c).filter((v): v is string => typeof v === 'string'),
      ...c.chart,
      ...Object.values(c.types),
      ...Object.values(c.setTypes).flatMap((v) => [v.ink, v.soft]),
    ];
    for (const mode of MODES) {
      for (const color of flat(themes[mode].colors)) expect(color).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});
