import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Halo } from '@/components/Halo';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Chip, ChipRow } from '@/components/ui/Chip';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { useRequirement } from '@/components/useRequirement';
import { useData } from '@/data/changes';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { levelOf } from '@/domain/game/levels';
import { descendants, rootOf, species, speciesName } from '@/domain/pokedex';
import type { RootStackParamList } from '@/navigation/types';
import { useTheme } from '@/theme/ThemeProvider';

/** Past this many neighbourhoods their names say little. */
const MAX_ZONES = 6;

/** A Pokédex entry. What has not been met yet only gives away its shape and its number. */
export function SpeciesScreen() {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { id } = useRoute<RouteProp<RootStackParamList, 'Species'>>().params;
  const requirement = useRequirement();
  const { dex, zones, mine, city } = useData(() => {
    const active = cityRepository.active();
    const root = rootOf(id);
    const lives = new Set(active ? cityRepository.habitats(active.id).filter((h) => h.species === root).map((h) => h.zone) : []);
    if (active) for (const landmark of cityRepository.landmarks(active.id)) if (landmark.species === id) lives.add(landmark.zone);
    return {
      city: active,
      dex: gameRepository.dex(),
      zones: active ? cityRepository.zones(active.id).filter(({ zone }) => lives.has(zone)) : [],
      mine: gameRepository.owned().filter((owned) => owned.species === id),
    };
  }, [id]);
  const entry = dex.get(id);
  const line = descendants(rootOf(id));
  const name = (other: number) => (dex.has(other) ? speciesName(other) : t('dex.unknown'));

  return (
    <Screen
      title={name(id)}
      onBack={navigation.goBack}
      headerRight={<AppText variant="number" color={colors.textMuted}>{String(id).padStart(3, '0')}</AppText>}
    >
      <Card>
        <Halo species={id} size={176} silhouette={!entry} />
        <ChipRow>
          <Chip label={t(entry?.caught ? 'dex.isCaught' : entry ? 'dex.isSeen' : 'dex.isUnseen')} selected={entry?.caught} />
          {entry ? species(id).types.map((type) => <Chip key={type} label={t(`types.${type}`)} />) : null}
        </ChipRow>
      </Card>

      {mine.length > 0 ? (
        <Card title={t('dex.yours')}>
          {mine.map((owned) => (
            <ListRow
              key={owned.id}
              leading={<Sprite kind="pokemon" name={id} size={44} shiny={owned.shiny} />}
              label={t('pokemon.atLevel', { level: levelOf(owned.species, owned.exp) })}
              value={owned.shiny ? t('pokemon.shiny') : undefined}
              hint={owned.place}
              onPress={() => navigation.navigate('Pokemon', { id: owned.id })}
            />
          ))}
        </Card>
      ) : null}

      {entry && city ? (
        <Card title={t('dex.lives', { city: city.name })}>
          <AppText>
            {zones.length > MAX_ZONES ? t('dex.manyZones', { count: zones.length }) : zones.map((zone) => zone.name).join(', ')}
          </AppText>
        </Card>
      ) : null}

      {line.length > 1 ? (
        <Card title={t('dex.line')}>
          {line.map((other) => (
            <Pressable
              key={other}
              disabled={other === id}
              onPress={() => navigation.navigate('Species', { id: other })}
              accessibilityRole="button"
              accessibilityLabel={name(other)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 }}
            >
              <Sprite kind="pokemon" name={other} size={56} silhouette={!dex.has(other)} />
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{name(other)}</AppText>
                {species(other).requirement ? (
                  <AppText variant="caption" color={colors.textMuted}>
                    {requirement(species(other))}
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
