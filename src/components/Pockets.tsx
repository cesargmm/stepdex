import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { Piece } from '@/components/emerald/kit';
import { ItemRow } from '@/components/ItemRow';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { IconButton } from '@/components/ui/IconButton';
import { useAvatar } from '@/components/useAvatar';
import { useItemTexts } from '@/components/useItemTexts';
import { bagOf } from '@/domain/avatars';
import type { Item, Pocket } from '@/domain/game/items';
import type { INTERFACE_SPRITES } from '@/services/sprites/registry.generated';
import { useTheme } from '@/theme/ThemeProvider';
import { formatMoney } from '@/utils/format';

const POCKETS: readonly Pocket[] = ['medicine', 'battle', 'held', 'stone', 'machine', 'treasure'];

interface Props {
  pocket: Pocket;
  onPocket: (pocket: Pocket) => void;
  /** Of every pocket. */
  list: readonly Item[];
  valueOf: (item: Item) => string;
  chosen: string | null;
  onChoose: (item: Item) => void;
  empty: string;
  /** Next to the bag. */
  children: React.ReactNode;
}

/** The game's bag, open by the pocket that is shown, and what there is in it. */
export function Pockets({ pocket, onPocket, list, valueOf, chosen, onChoose, empty, children }: Props) {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  const bag = bagOf(useAvatar());
  const at = POCKETS.indexOf(pocket);
  const some = list.filter((item) => item.pocket === pocket);
  const arrow = (by: 1 | -1) => (
    <IconButton
      icon={by === 1 ? 'chevron-forward' : 'chevron-back'}
      accessibilityLabel={t(by === 1 ? 'bag.nextPocket' : 'bag.previousPocket')}
      onPress={() => onPocket(POCKETS[(at + by + POCKETS.length) % POCKETS.length])}
    />
  );
  return (
    <View style={{ flex: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.md }}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.md }}>
        <Piece name={`bag-${bag}-${at}` as keyof typeof INTERFACE_SPRITES} width={128} />
        <View style={{ flex: 1, gap: spacing.sm }}>{children}</View>
      </Card>
      <Card style={{ flex: 1, padding: spacing.sm, gap: spacing.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {arrow(-1)}
          <View style={{ flex: 1, alignItems: 'center', gap: spacing.xs }}>
            <AppText variant="heading" accessibilityRole="header" accessibilityLiveRegion="polite" numberOfLines={1}>
              {t(`bag.pocket.${pocket}`)}
            </AppText>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {POCKETS.map((one) => (
                <View key={one} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: one === pocket ? colors.primary : colors.border }} />
              ))}
            </View>
          </View>
          {arrow(1)}
        </View>
        <ScrollView key={pocket} style={{ flex: 1 }}>
          {some.length === 0 ? <AppText color={colors.textMuted} style={{ padding: spacing.md }}>{empty}</AppText> : null}
          {some.map((item) => (
            <ItemRow key={item.key} item={item.key} value={valueOf(item)} selected={item.key === chosen} onPress={() => onChoose(item)} />
          ))}
        </ScrollView>
      </Card>
    </View>
  );
}

export function Money({ amount }: { amount: number }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={{ alignItems: 'center' }}>
      <AppText variant="caption" color={colors.textMuted}>{t('home.money')}</AppText>
      <AppText variant="numberLarge" numberOfLines={1} adjustsFontSizeToFit>{formatMoney(amount)}</AppText>
    </View>
  );
}

/** What the chosen item is. */
export function ItemAbout({ item, more }: { item: string; more: string }) {
  const { colors, spacing } = useTheme();
  const items = useItemTexts();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
      <Sprite kind="item" name={items.picture(item)} size={48} />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong">{items.name(item)}</AppText>
        <AppText variant="caption" color={colors.textMuted}>{[items.about(item), more].filter(Boolean).join('. ')}</AppText>
      </View>
    </View>
  );
}
