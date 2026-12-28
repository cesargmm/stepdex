import { useTranslation } from 'react-i18next';

import { MACHINES, move } from '@/domain/battle/battledex';
import { itemOf, ONLY_FOR, PINCH, pictureOf, TYPE_ITEMS } from '@/domain/game/items';
import { speciesName } from '@/domain/pokedex';
import { itemName } from '@/services/items';

/** How each item is called, drawn and explained. */
export function useItemTexts() {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';

  const name = (key: string): string => itemName(key, language);

  const about = (key: string): string => {
    const item = itemOf(key);
    if (!item) return '';
    const { pocket, remedy, boost, machine } = item;
    if (machine !== undefined) {
      const { type, power } = move(MACHINES.get(machine) as number);
      return `${t(`types.${type}`)} · ${power > 1 ? t('move.power', { value: power }) : t('move.status')}`;
    }
    if (boost) return boost === 'critical' || boost === 'mist' ? t(`bag.about.${boost}`) : t('bag.about.boost', { stat: t(`stat.${boost}`) });
    if (key in TYPE_ITEMS) return t('bag.about.type', { type: t(`types.${TYPE_ITEMS[key]}`) });
    if (key in PINCH) return PINCH[key] === 'critical' ? t('bag.about.pinchCritical') : t('bag.about.pinch', { stat: t(`stat.${PINCH[key]}`) });
    if (key in ONLY_FOR) return t('bag.about.only', { name: ONLY_FOR[key].map(speciesName).join(', ') });
    if (pocket === 'stone') return t('bag.about.evolves');
    if (pocket === 'treasure') return t('bag.about.treasure');
    if (!remedy) return t(`bag.about.${key}`);
    if (remedy.level) return t('bag.about.level');
    if (remedy.revives) return t('bag.about.revives');
    const { hp = 0, cures, pp = 0, everyMove } = remedy;
    const states = cures === 'all' ? t('bag.about.curesAll') : cures ? t('bag.about.cures', { states: [...new Set(cures.map((one) => t(`status.${one}`)))].join(', ') }) : '';
    const health = hp > 1 ? t('bag.about.heals', { amount: hp }) : hp > 0 ? t('bag.about.healsAll') : '';
    const points = pp === 0 ? '' : everyMove ? t('bag.about.allPoints') : pp > 40 ? t('bag.about.fullPoints') : t('bag.about.points', { amount: pp });
    return [health, states, points].filter(Boolean).join('. ');
  };

  return { name, about, picture: pictureOf };
}
