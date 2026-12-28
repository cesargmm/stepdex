import React from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/ThemeProvider';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface Props {
  label: string;
  onPress: () => void;
  variant?: Variant;
  /** `large` (56dp) is for the main action of a screen and for logging sets. */
  size?: 'regular' | 'large';
  /** Rendered before the label (usually a <Sprite>). */
  leading?: React.ReactNode;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * A pill. `primary` (filled with the theme colour) marks the one commit of a screen;
 * `secondary` is a quiet filled well, `ghost` plain text; `danger` is for destructive options.
 */
export function Button({
  label,
  onPress,
  variant = 'secondary',
  size = 'regular',
  leading,
  disabled = false,
  accessibilityLabel,
  style,
}: Props) {
  const { colors, radius, spacing, sizes } = useTheme();

  const palette: Record<Variant, { bg: string; pressed: string; fg: string }> = {
    primary: { bg: colors.primary, pressed: colors.primaryPressed, fg: colors.onPrimary },
    secondary: { bg: colors.surfaceSunken, pressed: colors.border, fg: colors.text },
    ghost: { bg: 'transparent', pressed: colors.surfaceSunken, fg: colors.text },
    danger: { bg: colors.dangerSoft, pressed: colors.dangerSoft, fg: colors.danger },
  };
  const { bg, pressed: pressedBg, fg } = palette[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={[{ opacity: disabled ? 0.45 : 1 }, style]}
    >
      {({ pressed }) => (
        <View
          style={{
            minHeight: size === 'large' ? sizes.touchLarge : sizes.touch,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg + 4,
            borderRadius: radius.pill,
            backgroundColor: pressed ? pressedBg : bg,
            transform: [{ scale: pressed ? 0.98 : 1 }],
          }}
        >
          {leading}
          <AppText variant="label" color={fg} numberOfLines={1} style={{ flexShrink: 1 }}>
            {label}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}
