import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmSheet } from '@/components/emerald/EmSheet';
import { EmHeader, Section } from '@/components/emerald/kit';
import { MoveRow } from '@/components/MoveRow';
import { useItemTexts } from '@/components/useItemTexts';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { move } from '@/domain/battle/battledex';
import { MOVE_SLOTS } from '@/domain/battle/fighter';
import { attacksOf, Lesson, lessonsFor } from '@/domain/game/condition';
import { itemOf } from '@/domain/game/items';
import { speciesName } from '@/domain/pokedex';
import type { RootStackParamList } from '@/navigation/types';
import { emerald } from '@/theme/emerald';

/** The four attacks of a Pokémon, and what it could use instead. */
export function MovesScreen() {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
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
    <View style={{ flex: 1, backgroundColor: emerald.moves }}>
      <EmHeader title={`${speciesName(mine.species)} · ${t('pokemon.moves')}`} onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={{ padding: 10, paddingBottom: insets.bottom + 16, gap: 14 }}>
        <Section title={t('pokemon.nowKnows')} color={emerald.movesTitle}>
          {attacks.map((slot) => (
            <MoveRow key={slot.move} id={slot.move} left={slot.pp} />
          ))}
        </Section>
        {learnt.length > 0 ? (
          <Section title={t('pokemon.canLearn')} color={emerald.movesTitle}>
            {learnt.map((one) => (
              <MoveRow key={one.move} id={one.move} onPress={() => choose(one)} />
            ))}
          </Section>
        ) : null}
        {taught.length > 0 ? (
          <Section title={t('pokemon.fromMachines')} color={emerald.movesTitle}>
            {taught.map((one) => (
              <MoveRow key={one.move} id={one.move} from={items.name(`machine-${one.machine}`)} onPress={() => choose(one)} />
            ))}
          </Section>
        ) : null}
      </ScrollView>
      <EmSheet visible={lesson !== null} title={lesson ? t('pokemon.replace', { move: move(lesson.move)[language] }) : ''} onClose={() => setLesson(null)}>
        {attacks.map((slot, place) => (
          <MoveRow key={slot.move} id={slot.move} left={slot.pp} onPress={() => lesson && learn(lesson, place)} />
        ))}
      </EmSheet>
    </View>
  );
}
