import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  label: string;
  hint?: string;
  /** Shown on the right; plain rows use it for their value. */
  value?: string;
  leading?: React.ReactNode;
  /** Makes the row a button with a chevron. */
  onPress?: () => void;
}

/** One line of a card: a label with an optional value, or a navigation row when pressable. */
export function ListRow({ label, hint, value, leading, onPress }: Props) {
  const { colors, spacing, sizes } = useTheme();
  const content = (
    <>
      {leading}
      {/* With a value, the label keeps at least 40% of the row: a long value wraps instead of squeezing it to a letter per line. */}
      <View style={value ? { flex: 1, minWidth: '40%' } : { flex: 1 }}>
        <AppText variant="bodyStrong">{label}</AppText>
        {hint ? (
          <AppText variant="caption" color={colors.textMuted}>
            {hint}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText variant="body" color={colors.textMuted} style={{ flexShrink: 1, maxWidth: '60%', textAlign: 'right' }}>
          {value}
        </AppText>
      ) : null}
      {onPress ? <Ionicons name="chevron-forward" size={20} color={colors.textMuted} /> : null}
    </>
  );
  const layout = { flexDirection: 'row', alignItems: 'center', gap: spacing.md } as const;

  if (!onPress) return <View style={[layout, { minHeight: 32 }]}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={({ pressed }) => [layout, { minHeight: sizes.touchLarge, opacity: pressed ? 0.6 : 1 }]}
    >
      {content}
    </Pressable>
  );
}
