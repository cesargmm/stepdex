import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { HeaderIcon } from '@/components/HeaderIcon';
import { ItemAbout, Money, Pockets } from '@/components/Pockets';
import { PokemonSheet } from '@/components/PokemonSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { useItemTexts } from '@/components/useItemTexts';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { canLearn } from '@/domain/battle/fighter';
import { evolutionOptions } from '@/domain/game/evolution';
import { fighterOf } from '@/domain/game/condition';
import { canHold, Item, itemOf, Pocket, treat } from '@/domain/game/items';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { MAX_LEVEL, speciesName } from '@/domain/pokedex';
import { useTheme } from '@/theme/ThemeProvider';

type Way = 'use' | 'give' | 'teach';

/** Everything picked up or bought, by pocket. */
export function BagScreen() {
  const { spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const items = useItemTexts();
  const { bag, money, owned } = useData(() => ({ bag: gameRepository.bag(), money: gameRepository.profile().money, owned: gameRepository.owned() }), []);
  const [pocket, setPocket] = useState<Pocket>('medicine');
  const [chosenKey, setChosen] = useState<string | null>(null);
  const [way, setWay] = useState<Way | null>(null);
  const mine = Object.keys(bag).flatMap((key) => itemOf(key) ?? []);
  // Nothing is left of what was just used up.
  const chosen = mine.find(({ key }) => key === chosenKey) ?? null;
  const close = () => setWay(null);

  /** Who it would do something for, the way it is asked. */
  const takers = (item: Item): OwnedPokemon[] =>
    owned.filter((one) => {
      if (way === 'give') return one.item !== item.key;
      if (way === 'teach') return canLearn(one.species, item.machine ?? 0);
      const level = levelOf(one.species, one.exp);
      if (item.pocket === 'stone') return evolutionOptions(one.species, level, bag).some(({ stone }) => stone === item.key);
      return item.remedy?.level ? level < MAX_LEVEL : item.remedy !== undefined && treat(fighterOf(one), item.remedy) !== null;
    });

  const pick = (item: Item, one: OwnedPokemon) => {
    close();
    // Evolving and learning have their own place, where the rest can be seen.
    if (way === 'teach') navigation.navigate('Moves', { id: one.id });
    else if (item.pocket === 'stone') navigation.navigate('Pokemon', { id: one.id });
    else {
      const done = way === 'give' ? gameRepository.hold(one.id, item.key) : gameRepository.useItem(one.id, item.key);
      if (way === 'use') Alert.alert(t(done ? 'bag.done' : 'bag.useless', { name: speciesName(one.species), item: items.name(item.key) }));
    }
  };

  return (
    <Screen
      title={t('tabs.bag')}
      onBack={navigation.goBack}
      headerIcon={<HeaderIcon item="soot-sack" />}
      scroll={false}
      footer={
        chosen ? (
          <Card>
            <ItemAbout item={chosen.key} more={chosen.pocket === 'battle' ? t('bag.inBattle') : ''} />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {chosen.remedy || chosen.pocket === 'stone' ? <Button label={t('bag.use')} variant="primary" onPress={() => setWay('use')} style={{ flex: 1 }} /> : null}
              {chosen.pocket === 'machine' ? <Button label={t('bag.teach')} variant="primary" onPress={() => setWay('teach')} style={{ flex: 1 }} /> : null}
              {canHold(chosen) ? <Button label={t('bag.give')} onPress={() => setWay('give')} style={{ flex: 1 }} /> : null}
            </View>
          </Card>
        ) : undefined
      }
    >
      <Pockets
        pocket={pocket}
        onPocket={(next) => {
          setPocket(next);
          setChosen(null);
        }}
        list={mine}
        valueOf={(item) => `×${bag[item.key]}`}
        chosen={chosenKey}
        onChoose={(item) => setChosen(item.key)}
        empty={t(mine.length === 0 ? 'bag.empty' : 'bag.nothingHere')}
      >
        <Money amount={money} />
        <Button label={t('shop.title')} onPress={() => navigation.navigate('Shop')} />
      </Pockets>
      <PokemonSheet
        visible={chosen !== null && way !== null}
        title={t('bag.onWhom')}
        list={chosen && way ? takers(chosen) : []}
        empty={t('bag.nobody')}
        onPick={(one) => chosen && pick(chosen, one)}
        onClose={close}
      />
    </Screen>
  );
}
