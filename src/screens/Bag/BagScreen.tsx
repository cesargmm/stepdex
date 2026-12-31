import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmText } from '@/components/emerald/EmText';
import { EmButton, EmHeader, EmWindow } from '@/components/emerald/kit';
import { Pockets } from '@/components/Pockets';
import { PokemonSheet } from '@/components/PokemonSheet';
import { Sprite } from '@/components/Sprite';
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
import { formatMoney } from '@/utils/format';

type Way = 'use' | 'give' | 'teach';

/** Everything picked up or bought, by pocket. */
export function BagScreen() {
  const insets = useSafeAreaInsets();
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
    <View style={{ flex: 1 }}>
      <EmHeader title={t('tabs.bag')} onBack={navigation.goBack} />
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
        footer={
          <View style={{ padding: 8, paddingBottom: insets.bottom + 8 }}>
            <EmWindow style={{ minHeight: 116, gap: 8 }}>
              {chosen ? (
                <>
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <Sprite kind="item" name={items.picture(chosen.key)} size={48} />
                    <EmText size={20} style={{ flex: 1 }}>{[items.about(chosen.key), chosen.pocket === 'battle' ? t('bag.inBattle') : ''].filter(Boolean).join('. ')}</EmText>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {chosen.remedy || chosen.pocket === 'stone' ? <EmButton label={t('bag.use')} onPress={() => setWay('use')} style={{ flex: 1 }} /> : null}
                    {chosen.pocket === 'machine' ? <EmButton label={t('bag.teach')} onPress={() => setWay('teach')} style={{ flex: 1 }} /> : null}
                    {canHold(chosen) ? <EmButton label={t('bag.give')} onPress={() => setWay('give')} style={{ flex: 1 }} /> : null}
                  </View>
                </>
              ) : (
                <EmText size={22}>{t('bag.choose')}</EmText>
              )}
            </EmWindow>
          </View>
        }
      >
        <EmWindow>
          <EmText size={18}>{t('home.money')}</EmText>
          <EmText size={24} style={{ textAlign: 'right' }}>{formatMoney(money)}</EmText>
        </EmWindow>
        <EmButton label={t('shop.title')} onPress={() => navigation.navigate('Shop')} />
      </Pockets>
      <PokemonSheet
        visible={chosen !== null && way !== null}
        title={t('bag.onWhom')}
        list={chosen && way ? takers(chosen) : []}
        empty={t('bag.nobody')}
        onPick={(one) => chosen && pick(chosen, one)}
        onClose={close}
      />
    </View>
  );
}
