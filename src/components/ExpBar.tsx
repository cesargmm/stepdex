import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { HpBar } from '@/components/HpBar';
import { AppText } from '@/components/ui/AppText';
import { levelProgress } from '@/domain/game/levels';
import { formatNumber } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';

/** The way to the next level, with the steps left under it. */
export function ExpBar({ species, exp }: { species: number; exp: number }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { level, share, left } = levelProgress(species, exp);
  const caption = left === 0 ? t('pokemon.maxLevel') : t('pokemon.toLevel', { count: left, steps: formatNumber(left, 0), level: level + 1 });
  return (
    <View style={{ gap: 4, alignSelf: 'stretch' }}>
      <HpBar kind="exp" share={share} accessibilityLabel={caption} />
      <AppText variant="caption" color={colors.textMuted}>
        {caption}
      </AppText>
    </View>
  );
}
