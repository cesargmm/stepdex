import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';

import { Decor } from '@/components/Decor';
import { HeaderIcon } from '@/components/HeaderIcon';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip, ChipRow } from '@/components/ui/Chip';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { useHere } from '@/components/useHere';
import { useData } from '@/data/changes';
import { baseRepository } from '@/data/repositories/BaseRepository';
import { cityRepository } from '@/data/repositories/CityRepository';
import { Decoration, DECORATION_KINDS, DecorationKind, DECORATIONS, decorationOf } from '@/domain/base/decorations';
import { isBoss, pointsPrice, ROUND, TROPHIES } from '@/domain/battle/tower';
import { TOWER_SPRITE } from '@/services/sprites/registry.generated';
import { useWalk } from '@/services/walk/useWalk';
import { useTheme } from '@/theme/ThemeProvider';

/** The Battle Tower: fighting one rival after another for points, and the shop where they are spent on decorations. Both only from its hexagon. */
export function TowerScreen() {
  const { colors, radius, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const { walk } = useWalk();
  const { tower: isHere } = useHere(walk?.state);
  const [kind, setKind] = useState<DecorationKind>('desk');
  const [chosen, setChosen] = useState<Decoration | null>(null);
  const { cell, zone, tower, owned } = useData(() => {
    const city = cityRepository.active();
    const at = city && cityRepository.tower(city);
    return { cell: at, zone: city && at ? cityRepository.zoneName(city.id, at) : '', tower: baseRepository.tower(), owned: baseRepository.owned() };
  }, []);
  const language = i18n.language === 'es' ? 'es' : 'en';
  const list = DECORATIONS.filter((one) => one.kind === kind && one.price > 0);
  const facts = [[t('tower.pointsLabel'), tower.points], [t('tower.streak'), tower.streak], [t('tower.best'), tower.best]] as const;

  return (
    <Screen
      title={t('tower.title')}
      onBack={navigation.goBack}
      headerIcon={<HeaderIcon item="macho-brace" />}
      footer={
        chosen ? (
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Decor name={chosen.key} size={72} />
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{chosen[language]}</AppText>
                <AppText variant="caption" color={colors.textMuted}>
                  {`${t('tower.size', { width: chosen.width, height: chosen.height })} · ${t('shop.have', { count: owned[chosen.key] ?? 0 })}`}
                </AppText>
              </View>
            </View>
            <Button
              label={t(isHere ? 'shop.buyFor' : 'tower.onlyHere', { price: t('tower.points', { count: pointsPrice(chosen) }) })}
              variant="primary" disabled={!isHere || pointsPrice(chosen) > tower.points} onPress={() => baseRepository.buy(chosen.key)}
            />
          </Card>
        ) : undefined
      }
    >
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <Image source={TOWER_SPRITE} fadeDuration={0} accessible={false} resizeMode="contain" style={{ width: 130, height: 104, borderRadius: radius.sm }} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            {facts.map(([label, value]) => <ListRow key={label} label={label} value={String(value)} />)}
          </View>
        </View>
        <AppText>{t('tower.about', { round: ROUND })}</AppText>
        {isBoss(tower.streak) ? <AppText variant="bodyStrong">{t('tower.boss')}</AppText> : null}
        {isHere ? (
          <Button label={t('tower.fight')} variant="primary" size="large" onPress={() => navigation.navigate('Battle', { kind: 'tower' })} />
        ) : (
          <>
            <AppText variant="bodyStrong">{t('tower.away', { zone })}</AppText>
            {cell ? <Button label={t('tower.show')} onPress={() => navigation.navigate('Tabs', { screen: 'Map', params: { focus: { cell: { q: cell.q, r: cell.r } } } })} /> : null}
          </>
        )}
      </Card>

      <Card title={t('tower.trophies')}>
        {TROPHIES.map(([streak, key]) => (
          <ListRow key={key} leading={<Decor name={key} size={40} />} label={decorationOf(key)?.[language] ?? ''} hint={t('tower.trophyAt', { streak })} value={owned[key] ? '✓' : undefined} />
        ))}
      </Card>

      <Card title={t('tower.shop')} action={<AppText variant="number" color={colors.textMuted}>{t('tower.points', { count: tower.points })}</AppText>}>
        <ChipRow>
          {DECORATION_KINDS.map((one) => <Chip key={one} label={t(`decoration.${one}`)} selected={one === kind} onPress={() => setKind(one)} />)}
        </ChipRow>
        {list.map((one) => (
          <Pressable
            key={one.key} onPress={() => setChosen(one)} accessibilityRole="button" accessibilityState={{ selected: one === chosen }}
            accessibilityLabel={`${one[language]}, ${t('tower.points', { count: pointsPrice(one) })}`}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingHorizontal: spacing.sm, borderRadius: radius.md,
              backgroundColor: one === chosen ? colors.primarySoft : pressed ? colors.surfaceSunken : 'transparent',
            })}
          >
            <Decor name={one.key} size={44} />
            <AppText variant="bodyStrong" style={{ flex: 1 }}>{one[language]}</AppText>
            <AppText variant="number" color={colors.textMuted}>{t('tower.points', { count: pointsPrice(one) })}</AppText>
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}
