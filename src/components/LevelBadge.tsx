import React from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/ThemeProvider';

/** "Lv56" in the pixel font, on a dark chip: a Pokémon's level. */
export function LevelBadge({ level }: { level: number }) {
  const { colors, radius } = useTheme();
  return (
    <View style={{ backgroundColor: colors.text, borderRadius: radius.sm, paddingHorizontal: 7, paddingVertical: 5 }}>
      <AppText variant="level" color={colors.surface}>
        Lv{level}
      </AppText>
    </View>
  );
}
