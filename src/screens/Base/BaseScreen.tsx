import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, useWindowDimensions, View } from 'react-native';

import { Decor } from '@/components/Decor';
import { HereActions } from '@/components/HereActions';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip, ChipRow } from '@/components/ui/Chip';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
import { useHere } from '@/components/useHere';
import { useData } from '@/data/changes';
import { baseRepository } from '@/data/repositories/BaseRepository';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { Decoration, DECORATION_KINDS, DECORATIONS, decorationOf, fits, inOrder, MOST_PLACED, Placed, Room, roomOf } from '@/domain/base/decorations';
import type { RootStackParamList } from '@/navigation/types';
import { useWalk } from '@/services/walk/useWalk';
import { useTheme } from '@/theme/ThemeProvider';

import { RoomView } from './RoomView';

const MAX_WIDTH = 560;
/** What is being placed; `id` when it was there already. */
type Holding = Placed & { id?: string };

/** The first place where something fits, from the top; the middle of the room if there is none. */
function placeFor(room: Room, placed: readonly Placed[], { key, width, height }: Decoration): Placed {
  for (let y = 0; y <= room.rows.length - height; y += 1) {
    for (let x = 0; x <= room.rows[0].length - width; x += 1) if (fits(room, placed, { key, x, y })) return { key, x, y };
  }
  return { key, x: 4, y: 3 };
}

/** One secret base: what it has, and changing it. Healing and shopping are for when the user is there. */
export function BaseScreen() {
  const { spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const { id } = useRoute<RouteProp<RootStackParamList, 'Base'>>().params;
  const window = useWindowDimensions();
  const { walk, refresh } = useWalk();
  const here = useHere(walk?.state);
  const [holding, setHolding] = useState<Holding | null>(null);
  const [choosing, setChoosing] = useState(false);
  const data = useData(() => {
    const base = baseRepository.base(id);
    return base && { base, zone: cityRepository.zoneName(base.cityId, base), placed: baseRepository.placed(id), free: baseRepository.free(), partner: gameRepository.partner()?.species ?? null };
  }, [id]);
  if (!data) return <Screen title={t('base.title')} onBack={navigation.goBack}><AppText>{t('base.gone')}</AppText></Screen>;

  const { base, zone, placed, free, partner } = data;
  const language = i18n.language === 'es' ? 'es' : 'en';
  const nameOf = (key: string) => decorationOf(key)?.[language] ?? '';
  const room = roomOf(base.room);
  const others = placed.filter((one) => one.id !== holding?.id);
  const fitting = holding !== null && fits(room, others, holding);
  const isHere = here.base === id;

  const press = (x: number, y: number) => {
    if (holding) {
      const what = decorationOf(holding.key);
      if (!what) return;
      const [right, bottom] = [room.rows[0].length - what.width, room.rows.length - what.height];
      // What is touched is where its feet go.
      setHolding({ ...holding, x: Math.max(0, Math.min(right, x - Math.floor((what.width - 1) / 2))), y: Math.max(0, Math.min(bottom, y - what.height + 1)) });
      return;
    }
    const touched = inOrder(placed).reverse().find((one) => {
      const what = decorationOf(one.key);
      return what && x >= one.x && x < one.x + what.width && y >= one.y && y < one.y + what.height;
    });
    if (touched) setHolding(touched);
  };
  const putDown = () => {
    if (holding && baseRepository.place(id, holding, holding.id)) setHolding(null);
  };
  const putAway = () => {
    if (holding?.id) baseRepository.take(holding.id);
    setHolding(null);
  };
  const leave = () =>
    Alert.alert(t('base.remove'), t('base.removeBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('base.removeYes'), style: 'destructive',
        onPress: () => {
          baseRepository.remove(id);
          navigation.goBack();
        },
      },
    ]);

  return (
    <Screen title={t('base.title')} onBack={navigation.goBack} headerIcon={<Decor name="red-tent" size={36} />}>
      <RoomView
        room={room} placed={others} partner={partner} width={Math.min(MAX_WIDTH, window.width - 2 * spacing.lg)}
        ghost={holding && { ...holding, fits: fitting }} accessibilityLabel={t('base.room', { count: placed.length })} onPress={press}
      />

      {holding ? (
        <Card title={nameOf(holding.key)}>
          <AppText accessibilityLiveRegion="polite">{t(fitting ? 'base.touch' : 'base.noFit')}</AppText>
          <Button label={t('base.put')} variant="primary" disabled={!fitting} onPress={putDown} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {holding.id ? <Button label={t('base.putAway')} onPress={putAway} style={{ flex: 1 }} /> : null}
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setHolding(null)} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : (
        <Card title={zone || base.city} action={<AppText variant="number">{`${placed.length}/${MOST_PLACED}`}</AppText>}>
          <Button label={t('base.decorate')} variant="primary" disabled={placed.length >= MOST_PLACED} onPress={() => setChoosing(true)} />
          <AppText variant="caption">{t(placed.length > 0 ? 'base.touchOne' : 'base.empty')}</AppText>
          {isHere ? <HereActions here={{ ...here, base: null, tower: false }} onDone={refresh} /> : <AppText>{t('base.away')}</AppText>}
        </Card>
      )}

      {placed.length > 0 && !holding ? (
        <Card title={t('base.inside')}>
          {placed.map((one) => (
            <ListRow key={one.id} leading={<Decor name={one.key} size={36} />} label={nameOf(one.key)} hint={t('base.move')} onPress={() => setHolding(one)} />
          ))}
        </Card>
      ) : null}
      {holding ? null : <Button label={t('base.remove')} variant="ghost" onPress={leave} />}

      {choosing ? (
        <AtticSheet
          free={free}
          onClose={() => setChoosing(false)}
          onChoose={(what) => {
            setChoosing(false);
            setHolding(placeFor(room, placed, what));
          }}
        />
      ) : null}
    </Screen>
  );
}

/** What the user has to put in a base. */
function AtticSheet({ free, onClose, onChoose }: { free: Readonly<Record<string, number>>; onClose: () => void; onChoose: (what: Decoration) => void }) {
  const { colors, radius, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';
  const mine = DECORATIONS.filter(({ key }) => free[key]);
  const kinds = DECORATION_KINDS.filter((kind) => mine.some((one) => one.kind === kind));
  const [kind, setKind] = useState(kinds.at(0));
  return (
    <Sheet visible title={t('base.decorate')} onClose={onClose}>
      {mine.length === 0 ? <AppText>{t('base.nothing')}</AppText> : null}
      <ChipRow>
        {kinds.map((one) => <Chip key={one} label={t(`decoration.${one}`)} selected={one === kind} onPress={() => setKind(one)} />)}
      </ChipRow>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {mine.filter((one) => one.kind === kind).map((one) => (
          <Pressable
            key={one.key} onPress={() => onChoose(one)} accessibilityRole="button" accessibilityLabel={`${one[language]}, ×${free[one.key]}`}
            style={({ pressed }) => ({ width: '31%', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, backgroundColor: pressed ? colors.border : colors.surfaceSunken })}
          >
            <Decor name={one.key} size={64} />
            <AppText variant="caption" numberOfLines={2} style={{ textAlign: 'center' }}>{one[language]}</AppText>
            <AppText variant="numberSmall" color={colors.textMuted}>{`×${free[one.key]}`}</AppText>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}
