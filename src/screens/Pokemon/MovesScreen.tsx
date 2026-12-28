import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { HeaderIcon } from '@/components/HeaderIcon';
import { MoveRow } from '@/components/MoveRow';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
import { useItemTexts } from '@/components/useItemTexts';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { move } from '@/domain/battle/battledex';
import { MOVE_SLOTS } from '@/domain/battle/fighter';
import { attacksOf, Lesson, lessonsFor } from '@/domain/game/condition';
import { itemOf } from '@/domain/game/items';
import type { RootStackParamList } from '@/navigation/types';

/** The four attacks of a Pokémon, and what it could use instead. */
export function MovesScreen() {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';
  const navigation = useNavigation();
  const items = useItemTexts();
  const { id } = useRoute<RouteProp<RootStackParamList, 'Moves'>>().params;
  const { mine, bag } = useData(() => ({ mine: gameRepository.pokemon(id), bag: gameRepository.bag() }), [id]);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  if (!mine) return null;
  const attacks = attacksOf(mine);
  const machines = Object.keys(bag).flatMap((key) => itemOf(key)?.machine ?? []).sort((a, b) => a - b);
  const { learnt, taught } = lessonsFor(mine, machines);

  const learn = ({ move: attack, machine }: Lesson, place: number) => {
    gameRepository.learn(id, attack, place, machine);
    setLesson(null);
  };
  const choose = (one: Lesson) => (attacks.length < MOVE_SLOTS ? learn(one, attacks.length) : setLesson(one));

  return (
    <Screen title={t('pokemon.moves')} onBack={navigation.goBack} headerIcon={<HeaderIcon item="tm-case" />}>
      <Card title={t('pokemon.nowKnows')}>
        {attacks.map((slot) => (
          <MoveRow key={slot.move} id={slot.move} left={slot.pp} />
        ))}
      </Card>
      {learnt.length > 0 ? (
        <Card title={t('pokemon.canLearn')}>
          {learnt.map((one) => (
            <MoveRow key={one.move} id={one.move} onPress={() => choose(one)} />
          ))}
        </Card>
      ) : null}
      {taught.length > 0 ? (
        <Card title={t('pokemon.fromMachines')}>
          {taught.map((one) => (
            <MoveRow key={one.move} id={one.move} from={items.name(`machine-${one.machine}`)} onPress={() => choose(one)} />
          ))}
        </Card>
      ) : null}
      <Sheet visible={lesson !== null} title={lesson ? t('pokemon.replace', { move: move(lesson.move)[language] }) : ''} onClose={() => setLesson(null)}>
        {attacks.map((slot, place) => (
          <MoveRow key={slot.move} id={slot.move} left={slot.pp} onPress={() => lesson && learn(lesson, place)} />
        ))}
      </Sheet>
    </Screen>
  );
}
