import { useTranslation } from 'react-i18next';

import type { Language } from './index';

/** The language on screen right now, for names that do not come from the locale files. */
export function useLanguage(): Language {
  return useTranslation().i18n.language as Language;
}
