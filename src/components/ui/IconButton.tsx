import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  accessibilityLabel: string;
  color?: string;
  /** Filled with the primary colour: the button is on (sorting, selected). */
  active?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Round icon-only button with a 48dp touch target, on a quiet well. */
export function IconButton({ icon, onPress, accessibilityLabel, color, active = false, style }: Props) {
  const { colors, radius, sizes } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        {
          width: sizes.touch,
          height: sizes.touch,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: active ? colors.primary : pressed ? colors.border : colors.surface,
        },
        style,
      ]}
    >
      <Ionicons name={icon} size={20} color={active ? colors.onPrimary : (color ?? colors.text)} />
    </Pressable>
  );
}
