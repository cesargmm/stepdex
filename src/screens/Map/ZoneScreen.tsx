import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { HpBar } from '@/components/HpBar';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { useData } from '@/data/changes';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { zoneBands } from '@/domain/battle/trainers';
import { TERRAINS } from '@/domain/city/terrain';
import { nextTier } from '@/domain/game/encounters';
import { speciesName } from '@/domain/pokedex';
import type { RootStackParamList } from '@/navigation/types';
import { formatPercent } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';

export function ZoneScreen() {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Zone'>>();
  const data = useData(() => {
    const city = cityRepository.active();
    const zone = city && cityRepository.zones(city.id).find((z) => z.zone === params.zone);
    if (!city || !zone) return null;
    const here = (item: { zone: number }) => item.zone === params.zone;
    return {
      zone,
      band: zoneBands(city.osmId, cityRepository.zones(city.id).length)[params.zone],
      landmarks: cityRepository.landmarks(city.id).filter(here),
      habitats: cityRepository.habitats(city.id).filter(here),
      dex: gameRepository.dex(),
    };
  }, [params.zone]);
  if (!data) return null;

  const { zone, landmarks, habitats, dex } = data;
  const [low, high] = data.band;
  const next = nextTier(zone.explored);

  return (
    <Screen title={zone.name} onBack={navigation.goBack}>
      <Card>
        <HpBar kind="exp" share={zone.explored} accessibilityLabel={t('map.discovered', { percent: formatPercent(zone.explored) })} />
        <AppText variant="caption" color={colors.textMuted}>
          {[t('map.discovered', { percent: formatPercent(zone.explored) }), next === null ? '' : t('zone.next', { percent: formatPercent(next) })].filter(Boolean).join(' · ')}
        </AppText>
        <ListRow label={t('trainer.title')} value={t('trainer.levels', { low, high })} />
        <Button label={t('zone.onMap')} onPress={() => navigation.navigate('Tabs', { screen: 'Map', params: { focus: { zone: params.zone } } })} />
      </Card>

      {landmarks.length > 0 ? (
        <Card title={t('zone.landmarks')}>
          {landmarks.map((landmark) => {
            const entry = dex.get(landmark.species);
            const open = zone.explored === 1;
            return (
              <View key={landmark.species} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Sprite kind="pokemon" name={landmark.species} size={56} silhouette={!entry} />
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">{landmark.name}</AppText>
                  <AppText variant="caption" color={colors.textMuted}>
                    {entry?.caught
                      ? speciesName(landmark.species)
                      : open
                        ? t('legendary.ready')
                        : t('legendary.locked', { zone: zone.name })}
                  </AppText>
                </View>
              </View>
            );
          })}
        </Card>
      ) : null}

      {TERRAINS.filter((terrain) => habitats.some((habitat) => habitat.terrain === terrain)).map((terrain) => {
        const living = habitats.filter((habitat) => habitat.terrain === terrain).map((habitat) => habitat.species).sort((a, b) => a - b);
        const seen = living.filter((id) => dex.has(id)).length;
        return (
          <Card
            key={terrain}
            title={t(`terrain.${terrain}`)}
            action={<AppText variant="number" color={colors.textMuted}>{`${seen}/${living.length}`}</AppText>}
          >
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {living.map((id) => {
                const known = dex.has(id);
                return (
                  <Pressable
                    key={id}
                    onPress={() => navigation.navigate('Species', { id })}
                    accessibilityRole="button"
                    accessibilityLabel={known ? speciesName(id) : t('dex.unknown')}
                  >
                    <Sprite kind="pokemon" name={id} size={52} silhouette={!known} />
                  </Pressable>
                );
              })}
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}
