import React from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, View } from 'react-native';

import { Health } from '@/components/Health';
import { LevelBadge } from '@/components/LevelBadge';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Sheet } from '@/components/ui/Sheet';
import { abilityName } from '@/domain/battle/battledex';
import { characterOf } from '@/domain/battle/fighter';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  visible: boolean;
  title: string;
  list: readonly OwnedPokemon[];
  partnerId?: string | null;
  /** Shown when the list is empty. */
  empty?: string;
  onPick: (one: OwnedPokemon) => void;
  onClose: () => void;
}

/** Choosing one of the user's Pokémon, with what tells apart those of the same species. */
export function PokemonSheet({ visible, title, list, partnerId = null, empty, onPick, onClose }: Props) {
  const { colors, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';
  return (
    <Sheet visible={visible} title={title} onClose={onClose} scroll={false}>
      <FlatList
        data={list}
        keyExtractor={({ id }) => id}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}
        ListEmptyComponent={empty ? <AppText>{empty}</AppText> : undefined}
        renderItem={({ item: one }) => {
          const level = levelOf(one.species, one.exp);
          const { nature, ability, gender } = characterOf(one.species, one.personality);
          const detail = [
            one.id === partnerId ? t('pokemon.partner') : '', one.shiny ? t('pokemon.shiny') : '', nature[language], abilityName(ability, language), gender ? t(`pokemon.gender.${gender}`) : '',
          ].filter(Boolean).join(' · ');
          return (
            <Pressable
              onPress={() => onPick(one)}
              accessibilityRole="button"
              accessibilityLabel={`${speciesName(one.species)}, ${t('pokemon.atLevel', { level })}, ${detail}`}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, opacity: pressed ? 0.6 : 1 })}
            >
              <Sprite kind="pokemon" name={one.species} size={56} shiny={one.shiny} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
                    {speciesName(one.species)}
                  </AppText>
                  <LevelBadge level={level} />
                </View>
                <AppText variant="caption" color={colors.textMuted}>
                  {detail}
                </AppText>
                <Health mine={one} />
              </View>
            </Pressable>
          );
        }}
      />
    </Sheet>
  );
}
