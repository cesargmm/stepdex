import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { EmText } from '@/components/emerald/EmText';
import { TypeTag } from '@/components/emerald/kit';
import { move } from '@/domain/battle/battledex';
import { emerald } from '@/theme/emerald';

interface Props {
  id: number;
  /** Points it has left; all of them without it. */
  left?: number;
  /** The machine that teaches it. */
  from?: string;
  onPress?: () => void;
}

/** One attack as the game lists them: its type, its name and its points, with its power and accuracy under them. */
export function MoveRow({ id, left, from, onPress }: Props) {
  const { t, i18n } = useTranslation();
  const one = move(id);
  const name = one[i18n.language === 'es' ? 'es' : 'en'];
  const points = left ?? one.pp;
  const detail = [one.power > 1 ? t('move.power', { value: one.power }) : t('move.status'), one.accuracy ? t('move.accuracy', { value: one.accuracy }) : '', from ?? ''].filter(Boolean).join(' · ');
  const tone = points === 0 ? emerald.red : emerald.ink;
  const content = (
    <>
      <View style={{ paddingLeft: 8 }}>
        <TypeTag type={one.type} />
      </View>
      <View style={{ flex: 1, paddingVertical: 5 }}>
        <EmText size={23}>{name}</EmText>
        <EmText size={17}>{detail}</EmText>
      </View>
      <View style={{ alignSelf: 'stretch', justifyContent: 'center', backgroundColor: emerald.movesLabel, paddingHorizontal: 8, minWidth: 92, alignItems: 'flex-end' }}>
        <EmText size={20} color={tone}>
          {t('move.points', { left: points, full: one.pp })}
        </EmText>
      </View>
    </>
  );
  const layout = { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54, borderBottomWidth: 2, borderBottomColor: emerald.movesLabel } as const;
  if (!onPress) return <View style={layout}>{content}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${name}, ${t(`types.${one.type}`)}`} accessibilityHint={detail} style={({ pressed }) => [layout, { backgroundColor: pressed ? emerald.pressed : emerald.paper }]}>
      {content}
    </Pressable>
  );
}
