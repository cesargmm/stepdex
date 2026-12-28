import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { HeaderIcon } from '@/components/HeaderIcon';
import { PokemonSheet } from '@/components/PokemonSheet';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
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
import { formatMoney } from '@/utils/format';

const POCKETS: readonly Pocket[] = ['medicine', 'battle', 'held', 'stone', 'machine', 'treasure'];
type Way = 'use' | 'give' | 'teach';

/** Everything picked up or bought, by pocket. */
export function BagScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const items = useItemTexts();
  const { bag, money, owned } = useData(() => ({ bag: gameRepository.bag(), money: gameRepository.profile().money, owned: gameRepository.owned() }), []);
  const [chosen, setChosen] = useState<Item | null>(null);
  const [way, setWay] = useState<Way | null>(null);
  const mine = Object.keys(bag).flatMap((key) => itemOf(key) ?? []);
  const close = () => {
    setChosen(null);
    setWay(null);
  };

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
    <Screen title={t('tabs.bag')} onBack={navigation.goBack} headerIcon={<HeaderIcon item="soot-sack" />}>
      <Card>
        <ListRow label={t('home.money')} value={formatMoney(money)} />
        <ListRow leading={<Sprite kind="item" name="coin-case" size={36} />} label={t('shop.title')} onPress={() => navigation.navigate('Shop')} />
      </Card>
      {mine.length === 0 ? (
        <Card>
          <AppText>{t('bag.empty')}</AppText>
        </Card>
      ) : null}
      {POCKETS.map((pocket) => {
        const list = mine.filter((item) => item.pocket === pocket);
        return list.length === 0 ? null : (
          <Card key={pocket} title={t(`bag.pocket.${pocket}`)}>
            {list.map((item) => (
              <ListRow
                key={item.key}
                leading={<Sprite kind="item" name={items.picture(item.key)} size={36} />}
                label={items.name(item.key)}
                hint={items.about(item.key)}
                value={String(bag[item.key])}
                onPress={() => setChosen(item)}
              />
            ))}
          </Card>
        );
      })}

      <Sheet visible={chosen !== null && way === null} title={chosen ? items.name(chosen.key) : ''} onClose={close}>
        {chosen ? (
          <>
            <Sprite kind="item" name={items.picture(chosen.key)} size={72} />
            <AppText color={colors.textMuted}>{items.about(chosen.key)}</AppText>
            {chosen.pocket === 'battle' ? <AppText>{t('bag.inBattle')}</AppText> : null}
            {chosen.remedy || chosen.pocket === 'stone' ? <Button label={t('bag.use')} variant="primary" size="large" onPress={() => setWay('use')} /> : null}
            {chosen.pocket === 'machine' ? <Button label={t('bag.teach')} variant="primary" size="large" onPress={() => setWay('teach')} /> : null}
            {canHold(chosen) ? <Button label={t('bag.give')} onPress={() => setWay('give')} /> : null}
          </>
        ) : null}
      </Sheet>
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
