import * as Localization from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { configureKit } from '@/theme/kitConfig';

import en from './locales/en.json';
import es from './locales/es.json';

export const LANGUAGES = ['en', 'es'] as const;
export type Language = (typeof LANGUAGES)[number];

const FALLBACK: Language = 'en';

const isLanguage = (value: unknown): value is Language => (LANGUAGES as readonly unknown[]).includes(value);

/** The user's pick, or the phone's language when it is one we ship, or English. */
export function resolveLanguage(preference: string | null): Language {
  if (isLanguage(preference)) return preference;
  const system = Localization.getLocales()[0]?.languageCode;
  return isLanguage(system) ? system : FALLBACK;
}

/** Hands the Soft Dex kit its few words in the current language. */
function syncKit(): void {
  const t = i18n.t.bind(i18n);
  configureKit({
    locale: i18n.language,
    labels: {
      back: t('common.back'),
      spriteMissing: t('common.spriteMissing'),
      theme: t('settings.theme'),
      themeLight: t('settings.light'),
      themeDark: t('settings.dark'),
      themeNames: t('settings.themeNames', { returnObjects: true }) as Record<string, string>,
      grew: (name, level) => t('moment.grew', { name, level }),
      evolving: (name) => t('moment.evolving', { name }),
      evolved: (from, to) => t('moment.evolved', { from, to }),
      continue: t('common.continue'),
    },
  });
}

/** Sets the app's language; the first call also starts i18next. */
export async function applyLanguage(preference: string | null): Promise<void> {
  const language = resolveLanguage(preference);
  if (i18n.isInitialized) {
    if (i18n.language === language) return;
    await i18n.changeLanguage(language);
  } else {
    // Listening from before any screen exists, so on a change the kit has its words by the time
    // the screens draw themselves again.
    i18n.on('languageChanged', syncKit);
    await i18n.use(initReactI18next).init({
      resources: { en: { translation: en }, es: { translation: es } },
      lng: language,
      fallbackLng: FALLBACK,
      interpolation: { escapeValue: false },
    });
    syncKit();
  }
}
