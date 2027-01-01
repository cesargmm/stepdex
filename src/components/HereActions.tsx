import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { WalkTracker } from '../../modules/walk-tracker';
import { Decor } from '@/components/Decor';
import { Sprite } from '@/components/Sprite';
import { Button } from '@/components/ui/Button';
import { Here } from '@/components/useHere';
import { useItemTexts } from '@/components/useItemTexts';
import { gameRepository } from '@/data/repositories/GameRepository';
import { syncWalk } from '@/services/walk/sync';

/** What can be done in the hexagon the user is on: pick up an item, go into the secret base or the tower, heal, shop. Nothing in most of them. */
export function HereActions({ here: { item, centre, shop, tower, base }, onDone }: { here: Here; onDone?: () => void }) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const items = useItemTexts();

  const collect = () => {
    const key = WalkTracker?.collect();
    syncWalk();
    onDone?.();
    if (key) Alert.alert(t('home.collected', { item: items.name(key) }));
  };
  const heal = () => {
    gameRepository.healAll();
    Alert.alert(t('home.allHealed'));
  };

  return (
    <>
      {item ? <Button label={t('home.collect')} leading={<Sprite kind="item" name="poke-ball" size={28} />} onPress={collect} /> : null}
      {base ? <Button label={t('base.enter')} leading={<Decor name="red-tent" size={30} />} onPress={() => navigation.navigate('Base', { id: base })} /> : null}
      {tower ? <Button label={t('tower.enter')} leading={<Sprite kind="item" name="macho-brace" size={28} />} onPress={() => navigation.navigate('Tower')} /> : null}
      {centre ? <Button label={t('home.heal')} leading={<Sprite kind="item" name="full-heal" size={28} />} onPress={heal} /> : null}
      {shop ? <Button label={t('home.shop')} leading={<Sprite kind="item" name="coin-case" size={28} />} onPress={() => navigation.navigate('Shop')} /> : null}
    </>
  );
}
