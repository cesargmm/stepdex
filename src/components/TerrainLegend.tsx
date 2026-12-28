import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Terrain, TERRAINS } from '@/domain/city/terrain';
import { terrainColor } from '@/theme/terrainColors';
import { useTheme } from '@/theme/ThemeProvider';

/** The name of each colour on the map. */
export function TerrainLegend({ terrains }: { terrains: readonly Terrain[] }) {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs }}>
      {TERRAINS.filter((terrain) => terrains.includes(terrain)).map((terrain) => (
        <View key={terrain} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: terrainColor(colors, terrain) }} />
          <AppText variant="caption">{t(`terrain.${terrain}`)}</AppText>
        </View>
      ))}
    </View>
  );
}
