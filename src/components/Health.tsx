import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { HpBar } from '@/components/HpBar';
import { AppText } from '@/components/ui/AppText';
import { fighterOf } from '@/domain/game/condition';
import type { OwnedPokemon } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import { useTheme } from '@/theme/ThemeProvider';

/** The health a Pokémon has now, and what ails it. */
export function Health({ mine }: { mine: OwnedPokemon }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { hp, stats, status } = fighterOf(mine);
  const state = hp === 0 ? t('pokemon.fainted') : status ? t(`status.${status}`) : null;
  const points = `${hp}/${stats.hp}`;
  return (
    <View style={{ alignSelf: 'stretch', gap: 4 }}>
      <HpBar share={hp / stats.hp} accessibilityLabel={`${speciesName(mine.species)}: ${t('pokemon.health')} ${points}`} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 }}>
        <AppText variant="numberSmall">{points}</AppText>
        {state ? (
          <AppText variant="caption" color={colors.textMuted}>
            {state}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}
