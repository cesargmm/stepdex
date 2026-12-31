import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { EmText } from '@/components/emerald/EmText';
import { EmButton } from '@/components/emerald/kit';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { evolutionOptions } from '@/domain/game/evolution';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { species, speciesName } from '@/domain/pokedex';
import { useRequirement } from '@/components/useRequirement';
import { useMomentStore } from '@/state/useMomentStore';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  mine: OwnedPokemon;
  /** Leaves out the ones that are not possible yet. */
  onlyReady?: boolean;
  /** On the game's white paper, whatever the theme. */
  game?: boolean;
}

/** What a Pokémon can become, each with its button once it is possible. Nothing at the end of its line. */
export function Evolutions({ mine, onlyReady = false, game = false }: Props) {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  const requirement = useRequirement();
  const { bag, dex } = useData(() => ({ bag: gameRepository.bag(), dex: gameRepository.dex() }), []);
  const level = levelOf(mine.species, mine.exp);

  const evolve = (into: number) => {
    if (!gameRepository.evolve(mine.id, into, Date.now())) return;
    const state = (id: number) => ({ level, species: id, name: speciesName(id), shiny: mine.shiny });
    useMomentStore.getState().show({ kind: 'evolve', from: state(mine.species), to: state(into) });
  };

  return evolutionOptions(mine.species, level, bag)
    .filter(({ ready }) => ready || !onlyReady)
    .map(({ species: into, ready }) => {
      const known = dex.has(into);
      const name = known ? speciesName(into) : t('dex.unknown');
      const needs = requirement(species(into));
      return (
        <View key={into} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Sprite kind="pokemon" name={into} size={56} silhouette={!known} shiny={mine.shiny} />
          <View style={{ flex: 1 }}>
            {game ? <EmText size={24}>{name}</EmText> : <AppText variant="bodyStrong">{name}</AppText>}
            {game ? <EmText size={18}>{needs}</EmText> : <AppText variant="caption" color={colors.textMuted}>{needs}</AppText>}
          </View>
          {!ready ? null : game ? <EmButton label={t('pokemon.evolve')} onPress={() => evolve(into)} /> : <Button label={t('pokemon.evolve')} onPress={() => evolve(into)} />}
        </View>
      );
    });
}
