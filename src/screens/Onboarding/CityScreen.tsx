import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Keyboard, View } from 'react-native';

import { HeaderIcon } from '@/components/HeaderIcon';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { pickAndRestore } from '@/services/backup/backup';
import { CityResult, searchCities } from '@/services/city/download';
import { cityProblem, prepareCity } from '@/services/city/prepare';
import { useTheme } from '@/theme/ThemeProvider';

type Status = { kind: 'idle' } | { kind: 'busy'; text: string } | { kind: 'failed'; text: string } | { kind: 'results'; cities: CityResult[] };

interface Props {
  onBack?: () => void;
  onDone?: () => void;
}

/** Finds a city, downloads its map and makes it the one being walked. */
export function CityScreen({ onBack, onDone }: Props) {
  const { colors, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const busy = status.kind === 'busy';

  const attempt = (task: () => Promise<void>) =>
    void task().catch((error: unknown) => setStatus({ kind: 'failed', text: cityProblem(error) }));

  const search = () => {
    if (!text.trim() || busy) return;
    Keyboard.dismiss();
    setStatus({ kind: 'busy', text: t('city.searching') });
    attempt(async () => {
      const cities = await searchCities(text, i18n.language);
      setStatus(cities.length > 0 ? { kind: 'results', cities } : { kind: 'failed', text: t('city.notFound') });
    });
  };

  const choose = (city: CityResult) =>
    attempt(async () => {
      await prepareCity(city, (text) => setStatus({ kind: 'busy', text }));
      onDone?.();
    });

  return (
    <Screen
      title={t('city.title')}
      onBack={busy ? undefined : onBack}
      headerIcon={<HeaderIcon item="town-map" />}
      footer={
        <>
          <Button label={t('city.search')} variant="primary" size="large" disabled={busy || !text.trim()} onPress={search} />
          {/* On the first screen of all: whoever changes phone has a game to bring, not one to start. */}
          {onBack ? null : (
            <Button
              label={t('settings.restore')}
              variant="ghost"
              disabled={busy}
              onPress={() => void pickAndRestore().catch(() => setStatus({ kind: 'failed', text: t('settings.backup.invalid') }))}
            />
          )}
        </>
      }
    >
      <TextField
        value={text}
        onChangeText={setText}
        placeholder={t('city.placeholder')}
        accessibilityLabel={t('city.title')}
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={search}
        editable={!busy}
      />
      {status.kind === 'busy' ? (
        <Card>
          <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <ActivityIndicator color={colors.primary} />
            <AppText style={{ flex: 1 }}>{status.text}</AppText>
          </View>
        </Card>
      ) : null}
      {status.kind === 'failed' ? (
        <Card>
          <AppText accessibilityLiveRegion="polite">{status.text}</AppText>
        </Card>
      ) : null}
      {status.kind === 'results' ? (
        <Card>
          {status.cities.map((city) => (
            <ListRow key={city.osmId} label={city.name} hint={city.region} onPress={() => choose(city)} />
          ))}
        </Card>
      ) : null}
      <AppText variant="caption" color={colors.textMuted}>
        {t('map.credit')}
      </AppText>
    </Screen>
  );
}

/** The same, from Settings. */
export function AddCityScreen() {
  const navigation = useNavigation();
  return <CityScreen onBack={navigation.goBack} onDone={navigation.goBack} />;
}
