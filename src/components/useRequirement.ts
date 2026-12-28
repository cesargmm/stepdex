import { useTranslation } from 'react-i18next';

import type { Species } from '@/domain/pokedex';
import { spriteName } from '@/services/sprites';

/** "Lv. 16", "Fire Stone": what it takes to evolve into a species. */
export function useRequirement(): (species: Species) => string {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';
  return ({ requirement }) => {
    if (!requirement) return '';
    if (requirement.by === 'level') return t('pokemon.atLevel', { level: requirement.level });
    if (requirement.by === 'stone') return spriteName({ kind: 'item', key: requirement.item }, language);
    return t('pokemon.shed');
  };
}
