import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/IconButton';
import { kitLabels } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  title: string;
  onBack?: () => void;
  /** Shown before the title: the section's bag item, or a routine's Pokémon. */
  icon?: React.ReactNode;
  right?: React.ReactNode;
  /** Under the title row, as wide as the header: the workout's HP bar. */
  below?: React.ReactNode;
}

/** A large, quiet title on the screen background, after an optional icon on a tinted halo. */
export function ScreenHeader({ title, onBack, icon, right, below }: Props) {
  const { spacing, colors, radius } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}>
        {onBack ? <IconButton icon="chevron-back" onPress={onBack} accessibilityLabel={kitLabels().back} /> : null}
        {icon ? (
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: radius.md,
              alignItems: 'center',
              justifyContent: 'center',
              // The theme's own soft accent, whatever the section, so every header matches the palette.
              backgroundColor: colors.primarySoft,
            }}
          >
            {icon}
          </View>
        ) : null}
        <AppText variant={onBack ? 'title' : 'display'} numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </AppText>
        {right}
      </View>
      {below ? <View style={{ marginTop: spacing.sm }}>{below}</View> : null}
    </View>
  );
}
