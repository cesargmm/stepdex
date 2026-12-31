import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { EmText } from '@/components/emerald/EmText';
import { Lines, Piece } from '@/components/emerald/kit';
import { ItemRow } from '@/components/ItemRow';
import { useAvatar } from '@/components/useAvatar';
import { bagOf } from '@/domain/avatars';
import type { Item, Pocket } from '@/domain/game/items';
import type { INTERFACE_SPRITES } from '@/services/sprites/registry.generated';
import { emerald } from '@/theme/emerald';

export const POCKETS: readonly Pocket[] = ['medicine', 'battle', 'held', 'stone', 'machine', 'treasure'];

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
  /** Under the list: what the chosen one is and what can be done with it. */
  footer?: React.ReactNode;
}

/** The game's bag, open by the pocket that is shown. */
export function Pockets({ pocket, onPocket, list, valueOf, chosen, onChoose, empty, children, footer }: Props) {
  const { t } = useTranslation();
  const bag = bagOf(useAvatar());
  const at = POCKETS.indexOf(pocket);
  const turn = (by: number) => onPocket(POCKETS[(at + by + POCKETS.length) % POCKETS.length]);
  const some = list.filter((item) => item.pocket === pocket);
  const arrow = (by: 1 | -1) => (
    <Pressable
      onPress={() => turn(by)} accessibilityRole="button" accessibilityLabel={t(by === 1 ? 'bag.nextPocket' : 'bag.previousPocket')}
      style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
    >
      <EmText size={26} color={emerald.red} shadow={emerald.bagList} style={by === -1 ? { transform: [{ scaleX: -1 }] } : undefined}>
        ▶
      </EmText>
    </Pressable>
  );
  return (
    <View style={{ flex: 1 }}>
      <Lines name={`lines-${bag}`} />
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 8, gap: 8 }}>
        <Piece name={`bag-${bag}-${at}` as keyof typeof INTERFACE_SPRITES} width={128} />
        <View style={{ flex: 1, gap: 8 }}>{children}</View>
      </View>
      <View style={{ flex: 1, marginHorizontal: 8, borderRadius: 8, borderWidth: 3, borderColor: emerald.bagDark, backgroundColor: emerald.bagEdge, padding: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: emerald.bagRim, borderTopLeftRadius: 4, borderTopRightRadius: 4 }}>
          {arrow(-1)}
          <View style={{ flex: 1, alignItems: 'center' }}>
            <EmText size={25} accessibilityRole="header" accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit>
              {t(`bag.pocket.${pocket}`)}
            </EmText>
            <View style={{ flexDirection: 'row', gap: 7, paddingBottom: 4 }}>
              {POCKETS.map((one) => (
                <View key={one} style={{ width: 8, height: 8, backgroundColor: one === pocket ? emerald.red : emerald.bagEdge }} />
              ))}
            </View>
          </View>
          {arrow(1)}
        </View>
        <ScrollView key={pocket} style={{ flex: 1, backgroundColor: emerald.bagList }}>
          {some.length === 0 ? <EmText size={22} style={{ padding: 14 }}>{empty}</EmText> : null}
          {some.map((item) => (
            <ItemRow key={item.key} item={item.key} value={valueOf(item)} selected={item.key === chosen} onPress={() => onChoose(item)} />
          ))}
        </ScrollView>
      </View>
      {footer}
    </View>
  );
}
