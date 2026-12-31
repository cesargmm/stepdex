import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { HeaderIcon } from '@/components/HeaderIcon';
import { ItemAbout, Money, Pockets } from '@/components/Pockets';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useHere } from '@/components/useHere';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { Item, itemOf, onSale, Pocket, sellPrice } from '@/domain/game/items';
import { useWalk } from '@/services/walk/useWalk';
import { useTheme } from '@/theme/ThemeProvider';
import { formatMoney } from '@/utils/format';

const MOST = 99;

/** Buying and selling, only from a hexagon with shops. */
export function ShopScreen() {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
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
    <Screen
      title={t('shop.title')}
      onBack={navigation.goBack}
      headerIcon={<HeaderIcon item="coin-case" />}
      scroll={false}
      footer={
        shop && chosen ? (
          <Card>
            <ItemAbout item={chosen.key} more={t('shop.have', { count: bag[chosen.key] ?? 0 })} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
              <IconButton icon="remove" accessibilityLabel={t('shop.less')} onPress={() => setAmount(Math.max(1, amount - 1))} style={{ backgroundColor: colors.surfaceSunken }} />
              <AppText variant="numberLarge" accessibilityLiveRegion="polite" style={{ minWidth: 64, textAlign: 'center' }}>{amount}</AppText>
              <IconButton icon="add" accessibilityLabel={t('shop.more')} onPress={() => setAmount(Math.max(1, Math.min(most, amount + 1)))} style={{ backgroundColor: colors.surfaceSunken }} />
            </View>
            <Button label={t(buying ? 'shop.buyFor' : 'shop.sellFor', { price: formatMoney(priceOf(chosen) * amount) })} variant="primary" disabled={amount > most} onPress={deal} />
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
        list={shop ? list : []}
        valueOf={(item) => formatMoney(priceOf(item))}
        chosen={chosen?.key ?? null}
        onChoose={(item) => {
          setChosen(item);
          setAmount(1);
        }}
        empty={t(!shop ? 'shop.closed' : buying ? 'shop.badges' : 'shop.nothing')}
      >
        <Money amount={money} />
        {shop ? <SegmentedControl options={(['buy', 'sell'] as const).map((value) => ({ value, label: t(`shop.${value}`) }))} value={side} onChange={swap} /> : null}
      </Pockets>
    </Screen>
  );
}
