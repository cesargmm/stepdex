import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { HpBar } from '@/components/HpBar';
import { LevelBadge } from '@/components/LevelBadge';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { useData } from '@/data/changes';
import { cityRepository } from '@/data/repositories/CityRepository';
import { zoneBands } from '@/domain/battle/trainers';
import { formatPercent } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';

/** Every neighbourhood, the ones under way first. */
export function ZonesScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const data = useData(() => {
    const city = cityRepository.active();
    return city && { city, zones: cityRepository.zones(city.id), explored: cityRepository.explored(city.id) };
  }, []);
  if (!data) return null;
  const { city, zones, explored } = data;
  const bands = zoneBands(city.osmId, zones.length);
  const discovered = t('map.discovered', { percent: formatPercent(explored) });
  return (
    <Screen title={city.name} onBack={navigation.goBack}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="heading">{t('map.trainer')}</AppText>
          <LevelBadge level={Math.max(1, Math.floor(explored * 100))} />
        </View>
        <HpBar kind="exp" share={explored} accessibilityLabel={discovered} />
        <AppText variant="caption" color={colors.textMuted}>
          {discovered}
        </AppText>
      </Card>
      <Card title={t('map.zones', { count: zones.length })}>
        {[...zones]
          .sort((a, b) => b.explored - a.explored || a.zone - b.zone)
          .map(({ zone, name, explored: share }) => (
            <ListRow
              key={zone}
              label={name}
              hint={t('trainer.levels', { low: bands[zone][0], high: bands[zone][1] })}
              value={formatPercent(share)}
              onPress={() => navigation.navigate('Zone', { zone })}
            />
          ))}
      </Card>
    </Screen>
  );
}
