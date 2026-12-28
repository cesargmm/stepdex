import React from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** Read out after the label: what pressing it does, when the label alone does not say. */
  accessibilityHint?: string;
}

/** A selectable pill: filters and one-of-many choices. Without onPress it is a plain tag. */
export function Chip({ label, selected = false, onPress, accessibilityHint }: Props) {
  const { colors, radius, spacing } = useTheme();
  const body = (
    <View
      style={{
        minHeight: onPress ? 40 : 28,
        justifyContent: 'center',
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        backgroundColor: selected ? colors.primary : colors.surfaceSunken,
      }}
    >
      <AppText variant={onPress ? 'label' : 'caption'} color={selected ? colors.onPrimary : colors.text} numberOfLines={1} style={onPress ? { fontSize: 14 } : undefined}>
        {label}
      </AppText>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      hitSlop={4}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      {body}
    </Pressable>
  );
}

/** Chips that wrap onto several lines. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  const { spacing } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>;
}
