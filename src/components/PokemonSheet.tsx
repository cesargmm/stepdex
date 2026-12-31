import React from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList } from 'react-native';

import { OwnSlot } from '@/components/emerald/kit';
import { AppText } from '@/components/ui/AppText';
import { Sheet } from '@/components/ui/Sheet';
import { abilityName } from '@/domain/battle/battledex';
import { characterOf } from '@/domain/battle/fighter';
import type { OwnedPokemon } from '@/domain/models';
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
  const { spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';
  return (
    <Sheet visible={visible} title={title} onClose={onClose} scroll={false}>
      <FlatList
        data={list}
        keyExtractor={({ id }) => id}
        contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}
        ListEmptyComponent={empty ? <AppText>{empty}</AppText> : undefined}
        renderItem={({ item: one }) => {
          const { nature, ability, gender } = characterOf(one.species, one.personality);
          const detail = [one.id === partnerId ? t('pokemon.partner') : '', nature[language], abilityName(ability, language), gender ? t(`pokemon.gender.${gender}`) : ''].filter(Boolean).join(' · ');
          return <OwnSlot mine={one} detail={detail} onPress={() => onPick(one)} />;
        }}
      />
    </Sheet>
  );
}
