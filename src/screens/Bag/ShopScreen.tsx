import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { HeaderIcon } from '@/components/HeaderIcon';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Sheet } from '@/components/ui/Sheet';
import { useHere } from '@/components/useHere';
import { useItemTexts } from '@/components/useItemTexts';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { Item, itemOf, onSale, Pocket, sellPrice } from '@/domain/game/items';
import { useWalk } from '@/services/walk/useWalk';
import { useTheme } from '@/theme/ThemeProvider';
import { formatMoney } from '@/utils/format';

const POCKETS: readonly Pocket[] = ['medicine', 'battle', 'held', 'stone', 'machine', 'treasure'];
const MOST = 99;

/** Buying and selling, only from a hexagon with shops. */
export function ShopScreen() {
  const { spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const items = useItemTexts();
  const { walk } = useWalk();
  const { shop } = useHere(walk?.state);
  const { bag, money, badges } = useData(() => ({ bag: gameRepository.bag(), money: gameRepository.profile().money, badges: gameRepository.badges() }), []);
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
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

  return (
    <Screen title={t('shop.title')} onBack={navigation.goBack} headerIcon={<HeaderIcon item="coin-case" />}>
      <Card>
        <ListRow label={t('home.money')} value={formatMoney(money)} />
        {shop ? (
          <SegmentedControl
            value={side}
            onChange={setSide}
            accessibilityLabel={t('shop.title')}
            options={[
              { value: 'buy', label: t('shop.buy') },
              { value: 'sell', label: t('shop.sell') },
            ]}
          />
        ) : (
          <AppText>{t('shop.closed')}</AppText>
        )}
      </Card>
      {shop && list.length === 0 ? (
        <Card>
          <AppText>{t('shop.nothing')}</AppText>
        </Card>
      ) : null}
      {(shop ? POCKETS : []).map((pocket) => {
        const some = list.filter((item) => item.pocket === pocket);
        return some.length === 0 ? null : (
          <Card key={pocket} title={t(`bag.pocket.${pocket}`)}>
            {some.map((item) => (
              <ListRow
                key={item.key}
                leading={<Sprite kind="item" name={items.picture(item.key)} size={36} />}
                label={items.name(item.key)}
                hint={items.about(item.key)}
                value={formatMoney(priceOf(item))}
                onPress={() => {
                  setChosen(item);
                  setAmount(1);
                }}
              />
            ))}
          </Card>
        );
      })}
      {shop && buying ? <AppText variant="caption">{t('shop.badges')}</AppText> : null}

      <Sheet visible={chosen !== null && shop} title={chosen ? items.name(chosen.key) : ''} onClose={() => setChosen(null)}>
        {chosen ? (
          <>
            <AppText>{items.about(chosen.key)}</AppText>
            <AppText variant="caption">{t('shop.have', { count: bag[chosen.key] ?? 0 })}</AppText>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.lg }}>
              <IconButton icon="remove" accessibilityLabel={t('shop.less')} onPress={() => setAmount(Math.max(1, amount - 1))} />
              <AppText variant="numberLarge" accessibilityLiveRegion="polite">
                {amount}
              </AppText>
              <IconButton icon="add" accessibilityLabel={t('shop.more')} onPress={() => setAmount(Math.max(1, Math.min(most, amount + 1)))} />
            </View>
            <Button
              label={t(buying ? 'shop.buyFor' : 'shop.sellFor', { price: formatMoney(priceOf(chosen) * amount) })}
              variant="primary"
              size="large"
              disabled={amount > most}
              onPress={deal}
            />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
