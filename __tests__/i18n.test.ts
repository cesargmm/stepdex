import i18n from 'i18next';

import { applyLanguage, resolveLanguage } from '@/i18n';
import en from '@/i18n/locales/en.json';
import es from '@/i18n/locales/es.json';
import { kitLabels, kitLocale } from '@/theme/kitConfig';

const mockLocale = jest.fn();
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: mockLocale() }] }));

/** { a: { b: 'x' } } → { 'a.b': 'x' } */
function flatten(bundle: object, prefix = ''): Record<string, string> {
  return Object.fromEntries(
    Object.entries(bundle).flatMap(([key, value]) =>
      typeof value === 'object' ? Object.entries(flatten(value, `${prefix}${key}.`)) : [[`${prefix}${key}`, value]],
    ),
  );
}

const slots = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

describe('locale files', () => {
  const [english, spanish] = [flatten(en), flatten(es)];

  it('have the same keys, none empty, with the same slots', () => {
    expect(Object.keys(spanish).sort()).toEqual(Object.keys(english).sort());
    expect([...Object.values(english), ...Object.values(spanish)].filter((text) => !text.trim())).toEqual([]);
    expect(Object.keys(english).filter((key) => slots(english[key]).join() !== slots(spanish[key]).join())).toEqual([]);
  });
});

describe('language', () => {
  it('follows the phone unless the user picked one', () => {
    mockLocale.mockReturnValue('es');
    expect(resolveLanguage(null)).toBe('es');
    expect(resolveLanguage('en')).toBe('en');
    mockLocale.mockReturnValue('fr');
    expect(resolveLanguage(null)).toBe('en');
  });

  it('reaches the kit too, now and when it changes', async () => {
    await applyLanguage('es');
    expect([i18n.t('settings.title'), kitLabels().back, kitLabels().themeNames.dark, kitLocale()]).toEqual(['Ajustes', 'Atrás', 'Noche', 'es']);
    await applyLanguage('en');
    expect([i18n.t('settings.title'), kitLabels().back, kitLabels().themeNames.dark, kitLocale()]).toEqual(['Settings', 'Back', 'Night', 'en']);
  });

  it('has reached the kit by the time the screens hear of the change', async () => {
    await applyLanguage('en');
    const seen: string[] = [];
    const screen = () => seen.push(kitLabels().back);
    i18n.on('languageChanged', screen);
    await applyLanguage('es');
    i18n.off('languageChanged', screen);
    expect(seen).toEqual(['Atrás']);
  });
});
