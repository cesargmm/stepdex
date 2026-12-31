import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { TypeTag } from '@/components/emerald/kit';
import { AppText } from '@/components/ui/AppText';
import { move } from '@/domain/battle/battledex';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  id: number;
  /** Points it has left; all of them without it. */
  left?: number;
  /** The machine that teaches it. */
  from?: string;
  selected?: boolean;
  onPress?: () => void;
}

/** One attack: its type, its name and its points, with its power and accuracy under them. */
export function MoveRow({ id, left, from, selected = false, onPress }: Props) {
  const { colors, radius, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const one = move(id);
  const name = one[i18n.language === 'es' ? 'es' : 'en'];
  const points = left ?? one.pp;
  const detail = [one.power > 1 ? t('move.power', { value: one.power }) : t('move.status'), one.accuracy ? t('move.accuracy', { value: one.accuracy }) : '', from ?? ''].filter(Boolean).join(' · ');
  const content = (
    <>
      <View style={{ alignSelf: 'center' }}>
        <TypeTag type={one.type} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{name}</AppText>
        <AppText variant="caption" color={colors.textMuted}>{detail}</AppText>
      </View>
      <AppText variant="numberSmall" color={points === 0 ? colors.danger : colors.textMuted}>
        {t('move.points', { left: points, full: one.pp })}
      </AppText>
    </>
  );
  const layout = { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, padding: spacing.sm, borderRadius: radius.md } as const;
  if (!onPress) return <View style={layout}>{content}</View>;
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${name}, ${t(`types.${one.type}`)}`} accessibilityHint={detail}
      style={({ pressed }) => [layout, { backgroundColor: selected ? colors.primarySoft : pressed ? colors.border : colors.surfaceSunken }]}
    >
      {content}
    </Pressable>
  );
}
