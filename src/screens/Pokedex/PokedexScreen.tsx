import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, View } from 'react-native';

import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { allSpecies, MAX_DEX } from '@/domain/pokedex';
import { TabIcon } from '@/navigation/TabBar';
import { useTheme } from '@/theme/ThemeProvider';

const COLUMNS = 4;
const FILTERS = ['all', 'caught', 'missing'] as const;
type Filter = (typeof FILTERS)[number];

export function PokedexScreen() {
  const { colors, radius, spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const [filter, setFilter] = useState<Filter>('all');
  const dex = useData(() => gameRepository.dex(), []);
  const caught = [...dex.values()].filter((entry) => entry.caught).length;
  const listed = allSpecies().filter(({ id }) => filter === 'all' || (dex.get(id)?.caught === true) === (filter === 'caught'));

  return (
    <Screen
      title={t('tabs.pokedex')}
      headerIcon={<TabIcon tab="Pokedex" />}
      headerRight={<AppText variant="number" accessibilityLabel={t('dex.count', { caught, total: MAX_DEX })}>{`${caught}/${MAX_DEX}`}</AppText>}
      headerBelow={
        <SegmentedControl<Filter>
          value={filter}
          onChange={setFilter}
          accessibilityLabel={t('tabs.pokedex')}
          options={FILTERS.map((value) => ({ value, label: t(`dex.${value}`) }))}
        />
      }
      scroll={false}
    >
      <FlatList
        data={listed}
        keyExtractor={({ id }) => String(id)}
        numColumns={COLUMNS}
        initialNumToRender={28}
        columnWrapperStyle={{ gap: spacing.sm }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm }}
        renderItem={({ item: { id, name } }) => {
          const entry = dex.get(id);
          const label = entry ? name : t('dex.unknown');
          return (
            <Pressable
              onPress={() => navigation.navigate('Species', { id })}
              accessibilityRole="button"
              accessibilityLabel={`${id}, ${label}, ${t(entry?.caught ? 'dex.isCaught' : entry ? 'dex.isSeen' : 'dex.isUnseen')}`}
              // The last row may not be full, and its cells keep the width of the others.
              style={{ flex: 1, maxWidth: `${100 / COLUMNS - 1.6}%`, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface }}
            >
              <View style={{ position: 'absolute', top: 5, right: 6 }}>{entry?.caught ? <Sprite kind="item" name="poke-ball" size={16} /> : null}</View>
              <Sprite kind="pokemon" name={id} size={62} silhouette={!entry} dimmed={entry?.caught === false} />
              <AppText variant="numberSmall" color={colors.textMuted}>
                {String(id).padStart(3, '0')}
              </AppText>
              <AppText variant="caption" numberOfLines={1} style={{ fontSize: 12, paddingHorizontal: 2 }}>
                {label}
              </AppText>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}
