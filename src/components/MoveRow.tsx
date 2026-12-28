import React from 'react';
import { useTranslation } from 'react-i18next';

import { ListRow } from '@/components/ui/ListRow';
import { move } from '@/domain/battle/battledex';

interface Props {
  id: number;
  /** Points it has left; all of them without it. */
  left?: number;
  /** The machine that teaches it. */
  from?: string;
  onPress?: () => void;
}

/** One attack: type, power, accuracy and points. */
export function MoveRow({ id, left, from, onPress }: Props) {
  const { t, i18n } = useTranslation();
  const one = move(id);
  const detail = [
    t(`types.${one.type}`), one.power > 1 ? t('move.power', { value: one.power }) : t('move.status'), one.accuracy ? t('move.accuracy', { value: one.accuracy }) : '',
  ].filter(Boolean).join(' · ');
  return <ListRow label={from ?? one[i18n.language === 'es' ? 'es' : 'en']} hint={detail} value={t('move.points', { left: left ?? one.pp, full: one.pp })} onPress={onPress} />;
}
