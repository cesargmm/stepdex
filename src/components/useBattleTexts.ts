import { useTranslation } from 'react-i18next';

import type { Frame } from '@/domain/battle/battle';
import { abilityName, move } from '@/domain/battle/battledex';
import { speciesName } from '@/domain/pokedex';

import { useItemTexts } from './useItemTexts';

/** What the screen says of each thing that happens in a battle. */
export function useBattleTexts(): (frame: Frame, rival: string) => string {
  const { t, i18n } = useTranslation();
  const items = useItemTexts();
  const language = i18n.language === 'es' ? 'es' : 'en';
  return ({ key, side, species, move: id, item, ability, stat, type, hits }, rival) => {
    const own = species === undefined ? '' : speciesName(species);
    if (key === 'go' && side === 'foe') return t('battle.sends', { name: own, rival });
    return t(`battle.log.${key}`, {
      rival,
      hits,
      name: side === 'foe' ? t('battle.foe', { name: own }) : own,
      move: id === undefined ? '' : move(id)[language],
      item: item === undefined ? '' : items.name(item),
      ability: ability === undefined ? '' : abilityName(ability, language),
      stat: stat === undefined ? '' : t(`stat.${stat}`),
      type: type === undefined ? '' : t(`types.${type}`),
    });
  };
}
