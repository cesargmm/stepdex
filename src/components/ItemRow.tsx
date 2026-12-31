import React from 'react';
import { Pressable, View } from 'react-native';

import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { useItemTexts } from '@/components/useItemTexts';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  item: string;
  hint?: string;
  value?: string;
  selected?: boolean;
  onPress?: () => void;
}

/** An item in a list, with its drawing. */
export function ItemRow({ item, hint, value, selected = false, onPress }: Props) {
  const { colors, radius, spacing } = useTheme();
  const items = useItemTexts();
  const content = (
    <>
      <Sprite kind="item" name={items.picture(item)} size={40} />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{items.name(item)}</AppText>
        {hint ? <AppText variant="caption" color={colors.textMuted}>{hint}</AppText> : null}
      </View>
      {value ? <AppText variant="number" color={colors.textMuted}>{value}</AppText> : null}
    </>
  );
  const layout = { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md } as const;
  if (!onPress) return <View style={layout}>{content}</View>;
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={[items.name(item), value].filter(Boolean).join(', ')} accessibilityHint={hint}
      style={({ pressed }) => [layout, { backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceSunken : 'transparent' }]}
    >
      {content}
    </Pressable>
  );
}
