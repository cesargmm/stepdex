import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, View } from 'react-native';

import { GlyphZone, WalkTracker } from '../../../modules/walk-tracker';
import { version } from '../../../package.json';
import { HeaderIcon } from '@/components/HeaderIcon';
import { Sprite } from '@/components/Sprite';
import { ThemePicker } from '@/components/ThemePicker';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { useAvatar } from '@/components/useAvatar';
import { useData } from '@/data/changes';
import { City, cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { avatarName } from '@/domain/avatars';
import type { Generation } from '@/domain/pokedex';
import { applyLanguage } from '@/i18n';
import { deleteEverything, pickAndRestore, shareBackup } from '@/services/backup/backup';
import { cityProblem, updateCity } from '@/services/city/prepare';
import { requestPhoneSteps, WalkPermission } from '@/services/walk/permissions';
import { startWalking } from '@/services/walk/startWalking';
import { pushWorld, syncWalk } from '@/services/walk/sync';
import { useWalk } from '@/services/walk/useWalk';
import { useSettingsStore } from '@/state/useSettingsStore';
import { useTheme } from '@/theme/ThemeProvider';

const GENERATIONS = ['1', '2', '3'] as const;
/** One from each generation, to see what a choice changes. */
const SAMPLES = [6, 249, 335];
const GLYPHS: GlyphZone[] = ['A', 'B', 'C'];
const PERMISSIONS: WalkPermission[] = ['activity', 'location', 'notifications', 'background', 'phoneSteps'];
/** Time to lock the phone and turn it over. */
const LOCK_DELAY_MS = 10_000;

export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const { spacing } = useTheme();
  const { settings, update } = useSettingsStore();
  const avatar = useAvatar();

  return (
    <Screen title={t('settings.title')} onBack={navigation.goBack} headerIcon={<HeaderIcon item="storage-key" />}>
      <WalkCards />

      <Card title={t('avatar.title')}>
        <ListRow leading={<Sprite kind="trainer" name={avatar} size={64} />} label={avatarName(avatar, i18n.language === 'es' ? 'es' : 'en')} hint={t('avatar.change')} onPress={() => navigation.navigate('Avatar')} />
      </Card>

      <Card title={t('settings.sprites')}>
        <SegmentedControl
          value={String(settings.spriteMode) as (typeof GENERATIONS)[number]}
          onChange={(value) => {
            update({ spriteMode: Number(value) as Generation });
            pushWorld();
          }}
          accessibilityLabel={t('settings.sprites')}
          options={GENERATIONS.map((value) => ({ value, label: t('settings.generation', { value }) }))}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          {SAMPLES.map((id) => (
            <Sprite key={id} kind="pokemon" name={id} size={80} />
          ))}
        </View>
      </Card>

      <CitiesCard />

      <Card title={t('settings.theme')}>
        <ThemePicker
          value={settings.theme}
          onChange={(theme) => {
            update({ theme });
            pushWorld();
          }}
        />
      </Card>

      <Card title={t('settings.language')}>
        <SegmentedControl
          value={settings.language ?? 'system'}
          onChange={(value) => {
            const preference = value === 'system' ? null : value;
            update({ language: preference });
            void applyLanguage(preference).then(pushWorld);
          }}
          accessibilityLabel={t('settings.language')}
          options={[
            { value: 'system', label: t('settings.themeNames.system') },
            { value: 'es', label: 'Español' },
            { value: 'en', label: 'English' },
          ]}
        />
      </Card>

      <DataCard />

      <Card title={t('settings.about')}>
        <ListRow label={t('settings.version')} value={version} />
        <AppText variant="caption">{t('settings.credits')}</AppText>
        <View style={{ gap: spacing.xs }}>
          <ListRow label={t('map.credit')} onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')} />
        </View>
      </Card>
    </Screen>
  );
}

/** Counting, glyph and permissions: everything about the step service. Nothing without it. */
function WalkCards() {
  const { spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { walk, refresh } = useWalk();
  if (!WalkTracker || !walk) return null;
  const tracker = WalkTracker;
  const { state, permissions } = walk;
  /** Runs something on the service and shows the result at once. */
  const act = (action: () => void) => () => {
    action();
    refresh();
  };

  return (
    <>
      <Card title={t('settings.walk')}>
        <ListRow label={t('home.status')} value={t(state.running ? 'walk.counting' : 'walk.paused')} />
        {state.running ? (
          <Button
            label={t('walk.pause')}
            onPress={act(() => {
              syncWalk();
              tracker.stop();
            })}
          />
        ) : (
          <Button label={t('walk.start')} onPress={() => void startWalking().then(refresh)} />
        )}
        <ListRow label={t('measure.title')} onPress={() => navigation.navigate('Measurement')} />
      </Card>

      {state.noticeHidden ? null : (
        <Card title={t('settings.notice')}>
          <AppText>{t('settings.noticeBody')}</AppText>
          <Button label={t('settings.noticeHide')} onPress={() => tracker.openNoticeSettings()} />
        </Card>
      )}

      <Card title={t('settings.glyph')}>
        <SegmentedControl<GlyphZone>
          value={state.glyph}
          onChange={(zone) =>
            act(() => {
              tracker.glyphOff();
              tracker.setGlyph(zone);
            })()
          }
          accessibilityLabel={t('settings.glyph')}
          options={GLYPHS.map((value) => ({ value, label: value }))}
        />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={t('settings.glyphOn')} style={{ flex: 1 }} onPress={() => tracker.lightGlyph()} />
          <Button label={t('settings.glyphOff')} style={{ flex: 1 }} onPress={() => tracker.glyphOff()} />
        </View>
        <Button label={t('settings.testNotice')} disabled={!state.running} onPress={() => tracker.testEncounter(LOCK_DELAY_MS)} />
      </Card>

      <Card title={t('settings.permissions')}>
        {PERMISSIONS.map((name) => (
          <ListRow key={name} label={t(`settings.permission.${name}`)} value={t(permissions[name] ? 'settings.allowed' : 'settings.denied')} />
        ))}
        {permissions.phoneSteps ? null : <Button label={t('settings.allowPhoneSteps')} onPress={() => void requestPhoneSteps().then(refresh)} />}
        <Button label={t('walk.openSettings')} onPress={() => void Linking.openSettings()} />
      </Card>
    </>
  );
}

function CitiesCard() {
  const { spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { cities, active } = useData(() => ({ cities: cityRepository.list(), active: cityRepository.active() }), []);
  const [updating, setUpdating] = useState<string | null>(null);

  const use = (id: string) => {
    // What was walked so far belongs to the city it was walked in.
    syncWalk();
    gameRepository.setCity(id);
  };
  const renew = (city: City) =>
    void updateCity(city, setUpdating)
      .then(() => Alert.alert(t('settings.cityUpdated', { name: city.name })))
      .catch((error: unknown) => Alert.alert(cityProblem(error)))
      .finally(() => setUpdating(null));
  const remove = (city: City) =>
    Alert.alert(t('settings.removeCity', { name: city.name }), t('settings.removeCityBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => cityRepository.remove(city.id) },
    ]);

  return (
    <Card title={t('settings.cities')}>
      {cities.map((city) => (
        <View key={city.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <ListRow label={city.name} hint={city.region} />
          </View>
          <Chip label={t(city.id === active?.id ? 'settings.cityActive' : 'settings.cityUse')} selected={city.id === active?.id} onPress={city.id === active?.id || updating !== null ? undefined : () => use(city.id)} />
          {cities.length > 1 && updating === null ? (
            <IconButton icon="trash-outline" accessibilityLabel={t('settings.removeCity', { name: city.name })} onPress={() => remove(city)} />
          ) : null}
        </View>
      ))}
      {updating === null ? null : <AppText accessibilityLiveRegion="polite">{updating}</AppText>}
      {active ? <Button label={t('settings.updateCity', { name: active.name })} disabled={updating !== null} onPress={() => renew(active)} /> : null}
      <Button label={t('settings.addCity')} disabled={updating !== null} onPress={() => navigation.navigate('AddCity')} />
    </Card>
  );
}

function DataCard() {
  const { t } = useTranslation();
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState('');
  const word = t('settings.deleteWord');

  const attempt = (task: () => Promise<void>) => void task().catch((error: Error) => Alert.alert(t('settings.failed'), error.message));

  const share = () =>
    attempt(async () => {
      if (!(await shareBackup(Date.now()))) Alert.alert(t('settings.noSharing'));
    });

  const askDelete = () =>
    Alert.alert(t('settings.deleteQuestion'), t('settings.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.continue'), style: 'destructive', onPress: () => setDeleting(true) },
    ]);
  const close = () => {
    setDeleting(false);
    setTyped('');
  };

  return (
    <Card title={t('settings.data')}>
      <Button label={t('settings.export')} onPress={share} />
      <Button label={t('settings.restore')} onPress={() => attempt(pickAndRestore)} />
      <Button label={t('settings.deleteAll')} variant="danger" onPress={askDelete} />
      <Sheet visible={deleting} title={t('settings.deleteAll')} onClose={close}>
        <TextField label={t('settings.typeToDelete', { word })} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} />
        <Button
          label={t('settings.deleteAll')}
          variant="danger"
          size="large"
          disabled={typed.trim().toLowerCase() !== word}
          onPress={() => {
            close();
            attempt(deleteEverything);
          }}
        />
      </Sheet>
    </Card>
  );
}
