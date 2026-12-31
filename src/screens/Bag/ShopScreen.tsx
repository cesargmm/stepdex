import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmText } from '@/components/emerald/EmText';
import { EmButton, EmHeader, EmWindow } from '@/components/emerald/kit';
import { Pockets } from '@/components/Pockets';
import { Sprite } from '@/components/Sprite';
import { useHere } from '@/components/useHere';
import { useItemTexts } from '@/components/useItemTexts';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { Item, itemOf, onSale, Pocket, sellPrice } from '@/domain/game/items';
import { useWalk } from '@/services/walk/useWalk';
import { emerald } from '@/theme/emerald';
import { formatMoney } from '@/utils/format';

const MOST = 99;

/** Buying and selling, only from a hexagon with shops. */
export function ShopScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const items = useItemTexts();
  const { walk } = useWalk();
  const { shop } = useHere(walk?.state);
  const { bag, money, badges } = useData(() => ({ bag: gameRepository.bag(), money: gameRepository.profile().money, badges: gameRepository.badges() }), []);
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [pocket, setPocket] = useState<Pocket>('medicine');
  const [chosen, setChosen] = useState<Item | null>(null);
  const [amount, setAmount] = useState(1);

  const buying = side === 'buy';
  const list = buying ? onSale(badges) : Object.keys(bag).flatMap((key) => itemOf(key) ?? []);
  const priceOf = (item: Item) => (buying ? item.price : sellPrice(item));
  const most = chosen ? Math.min(MOST, buying ? Math.floor(money / chosen.price) : (bag[chosen.key] ?? 0)) : 0;
  const deal = () => {
    if (!chosen) return;
    if (buying) gameRepository.buy(chosen.key, amount);
    else gameRepository.sell(chosen.key, amount);
    setChosen(null);
  };

  const swap = (next: 'buy' | 'sell') => {
    setSide(next);
    setChosen(null);
  };

  return (
    <View style={{ flex: 1 }}>
      <EmHeader title={t('shop.title')} onBack={navigation.goBack} />
      <Pockets
        pocket={pocket}
        onPocket={(next) => {
          setPocket(next);
          setChosen(null);
        }}
        list={shop ? list : []}
        valueOf={(item) => formatMoney(priceOf(item))}
        chosen={chosen?.key ?? null}
        onChoose={(item) => {
          setChosen(item);
          setAmount(1);
        }}
        empty={t(!shop ? 'shop.closed' : buying ? 'shop.badges' : 'shop.nothing')}
        footer={shop ? (
          <View style={{ padding: 8, paddingBottom: insets.bottom + 8 }}>
            <EmWindow style={{ minHeight: 116, gap: 8 }}>
              {chosen ? (
                <>
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <Sprite kind="item" name={items.picture(chosen.key)} size={48} />
                    <View style={{ flex: 1 }}>
                      <EmText size={20}>{items.about(chosen.key)}</EmText>
                      <EmText size={18}>{t('shop.have', { count: bag[chosen.key] ?? 0 })}</EmText>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <EmButton label="-" accessibilityLabel={t('shop.less')} onPress={() => setAmount(Math.max(1, amount - 1))} style={{ width: 48 }} />
                    <EmText size={26} accessibilityLiveRegion="polite" style={{ minWidth: 40, textAlign: 'center' }}>{`×${amount}`}</EmText>
                    <EmButton label="+" accessibilityLabel={t('shop.more')} onPress={() => setAmount(Math.max(1, Math.min(most, amount + 1)))} style={{ width: 48 }} />
                    <EmButton
                      label={t(buying ? 'shop.buyFor' : 'shop.sellFor', { price: formatMoney(priceOf(chosen) * amount) })}
                      disabled={amount > most}
                      onPress={deal}
                      style={{ flex: 1 }}
                    />
                  </View>
                </>
              ) : (
                <EmText size={22}>{t('bag.choose')}</EmText>
              )}
            </EmWindow>
          </View>
        ) : <View style={{ height: insets.bottom + 8 }} />}
      >
        <EmWindow>
          <EmText size={18}>{t('home.money')}</EmText>
          <EmText size={24} style={{ textAlign: 'right' }}>{formatMoney(money)}</EmText>
        </EmWindow>
        {shop ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(['buy', 'sell'] as const).map((one) => (
              <EmButton key={one} label={t(`shop.${one}`)} selected={side === one} color={side === one ? emerald.red : emerald.button} onPress={() => swap(one)} style={{ flex: 1, paddingHorizontal: 2 }} />
            ))}
          </View>
        ) : null}
      </Pockets>
    </View>
  );
}
