import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/ThemeProvider';
import { useTint } from '@/theme/useTint';

interface Props {
  title?: string;
  /** Rendered on the right of the title row. */
  action?: React.ReactNode;
  /** A colour that tints the whole card softly (a superset, a phase, a warning); none by default. */
  accent?: string;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/** A flat, softly rounded surface. No frame and no shadow: space and type make the hierarchy. */
export function Card({ title, action, accent, style, children }: Props) {
  const { colors, radius, spacing } = useTheme();
  const tint = useTint();
  return (
    <View
      style={[
        {
          backgroundColor: accent ? tint(accent) : colors.surface,
          borderRadius: radius.lg,
          padding: spacing.lg + 2,
          gap: spacing.md,
        },
        style,
      ]}
    >
      {title ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24 }}>
          <AppText variant="heading" accessibilityRole="header" style={{ flexShrink: 1 }}>
            {title}
          </AppText>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}
