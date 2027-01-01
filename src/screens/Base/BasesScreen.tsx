import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { Decor } from '@/components/Decor';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { useHere } from '@/components/useHere';
import { useTrainer } from '@/components/useTrainer';
import { useData } from '@/data/changes';
import { baseRepository } from '@/data/repositories/BaseRepository';
import { cityRepository } from '@/data/repositories/CityRepository';
import { basesAt, nextBaseAt } from '@/domain/game/trainer';
import { useWalk } from '@/services/walk/useWalk';

/** The user's secret bases, and setting up another where they are. */
export function BasesScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { walk } = useWalk();
  const here = useHere(walk?.state);
  const { level } = useTrainer(walk?.state);
  const { bases, cityId } = useData(
    () => ({ bases: baseRepository.list().map((base) => ({ ...base, zone: cityRepository.zoneName(base.cityId, base) })), cityId: cityRepository.active()?.id ?? null }),
    [],
  );
  const most = basesAt(level);
  const next = nextBaseAt(level);
  const can = cityId !== null && here.cell !== null && here.base === null && bases.length < most;
  const why = here.base ? 'base.hereAlready' : bases.length >= most ? (next === null ? 'base.noMore' : 'base.full') : here.cell ? null : 'base.goThere';

  const create = () => {
    if (cityId === null || here.cell === null) return;
    const id = baseRepository.create(cityId, here.cell, level, Date.now());
    if (id) navigation.navigate('Base', { id });
    else Alert.alert(t('base.hereAlready'));
  };

  return (
    <Screen title={t('base.many')} onBack={navigation.goBack} headerIcon={<Decor name="red-tent" size={36} />} footer={<Button label={t('base.here')} variant="primary" size="large" disabled={!can} onPress={create} />}>
      <Card title={t('base.count', { count: bases.length, most })}>
        {bases.length === 0 ? <AppText>{t('base.none')}</AppText> : null}
        {bases.map(({ id, zone, city }) => (
          <ListRow
            key={id} leading={<Decor name="red-tent" size={44} />} label={zone || city} hint={zone ? city : undefined} value={here.base === id ? t('base.youAreHere') : undefined}
            onPress={() => navigation.navigate('Base', { id })}
          />
        ))}
      </Card>
      <Card>
        <AppText>{t('base.about')}</AppText>
        {next === null ? null : <AppText>{t('base.nextAt', { level: next })}</AppText>}
        {why ? <AppText variant="bodyStrong">{t(why)}</AppText> : null}
      </Card>
    </Screen>
  );
}
