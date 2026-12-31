import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MoveRow } from '@/components/MoveRow';
import { AppText } from '@/components/ui/AppText';
import { gameRepository } from '@/data/repositories/GameRepository';
import { attacksOf } from '@/domain/game/condition';
import type { OwnedPokemon } from '@/domain/models';
import { useTheme } from '@/theme/ThemeProvider';

/** The attacks of a Pokémon in the order they have in a battle. As in the games, choosing two swaps them. */
export function KnownMoves({ mine }: { mine: OwnedPokemon }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [first, setFirst] = useState<number | null>(null);
  const attacks = attacksOf(mine);
  const press = (place: number) => {
    if (first === null) setFirst(place);
    else {
      gameRepository.swapAttacks(mine.id, first, place);
      setFirst(null);
    }
  };
  return (
    <>
      {attacks.length > 1 ? (
        <AppText variant="caption" color={colors.textMuted} accessibilityLiveRegion="polite">
          {t(first === null ? 'move.swap' : 'move.swapWith')}
        </AppText>
      ) : null}
      {attacks.map((slot, place) => (
        <MoveRow key={slot.move} id={slot.move} left={slot.pp} selected={place === first} onPress={attacks.length > 1 ? () => press(place) : undefined} />
      ))}
    </>
  );
}
