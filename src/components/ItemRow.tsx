import React from 'react';
import { Pressable, View } from 'react-native';

import { EmText } from '@/components/emerald/EmText';
import { Sprite } from '@/components/Sprite';
import { useItemTexts } from '@/components/useItemTexts';
import { emerald } from '@/theme/emerald';

interface Props {
  item: string;
  hint?: string;
  value?: string;
  selected?: boolean;
  onPress?: () => void;
}

/** An item in a list of the game, with the arrow on the chosen one. */
export function ItemRow({ item, hint, value, selected = false, onPress }: Props) {
  const items = useItemTexts();
  const content = (
    <>
      <EmText size={20} color={selected ? emerald.red : 'transparent'} shadow={null} importantForAccessibility="no">
        ▶
      </EmText>
      <Sprite kind="item" name={items.picture(item)} size={36} />
      <View style={{ flex: 1 }}>
        <EmText size={23}>{items.name(item)}</EmText>
        {hint ? <EmText size={17}>{hint}</EmText> : null}
      </View>
      {value ? <EmText size={22}>{value}</EmText> : null}
    </>
  );
  const layout = { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingHorizontal: 6, paddingVertical: 3 } as const;
  if (!onPress) return <View style={layout}>{content}</View>;
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={[items.name(item), value].filter(Boolean).join(', ')} accessibilityHint={hint}
      style={({ pressed }) => [layout, { backgroundColor: pressed || selected ? emerald.bagRim : 'transparent' }]}
    >
      {content}
    </Pressable>
  );
}
