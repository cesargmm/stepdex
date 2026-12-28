import { MACHINES, move } from '@/domain/battle/battledex';
import { itemOf } from '@/domain/game/items';

import { spriteName } from './sprites';

const KIND = { es: ['MT', 'MO'], en: ['TM', 'HM'] };

/** "Potion", "TM24 Thunderbolt". */
export function itemName(key: string, language: 'es' | 'en'): string {
  const number = itemOf(key)?.machine;
  if (number === undefined) return spriteName({ kind: 'item', key }, language);
  const hidden = number > 100;
  return `${KIND[language][Number(hidden)]}${String(hidden ? number - 100 : number).padStart(2, '0')} ${move(MACHINES.get(number) as number)[language]}`;
}
