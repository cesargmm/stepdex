import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { HeaderIcon } from '@/components/HeaderIcon';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { speciesName, STARTERS } from '@/domain/pokedex';
import { startWalking } from '@/services/walk/startWalking';
import { useTheme } from '@/theme/ThemeProvider';

/** One row per generation. */
const ROWS = [0, 3, 6].map((from) => STARTERS.slice(from, from + 3));

export function StarterScreen() {
  const { colors, radius, spacing } = useTheme();
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<number | null>(null);

  const start = () => {
    if (chosen === null) return;
    gameRepository.chooseStarter(chosen, cityRepository.active()?.name ?? '', Date.now());
    void startWalking();
  };

  return (
    <Screen
      title={t('starter.title')}
      headerIcon={<HeaderIcon item="poke-ball" />}
      footer={
        <Button
          label={chosen === null ? t('starter.choose') : t('starter.chooseName', { name: speciesName(chosen) })}
          variant="primary"
          size="large"
          disabled={chosen === null}
          onPress={start}
        />
      }
    >
      <View accessibilityRole="radiogroup" accessibilityLabel={t('starter.title')} style={{ gap: spacing.sm }}>
        {ROWS.map((row) => (
          <View key={row[0]} style={{ flexDirection: 'row', gap: spacing.sm }}>
            {row.map((id) => {
              const selected = id === chosen;
              return (
                <Pressable
                  key={id}
                  onPress={() => setChosen(id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={speciesName(id)}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    gap: spacing.xs,
                    paddingVertical: spacing.md,
                    borderRadius: radius.lg,
                    borderWidth: 2,
                    borderColor: selected ? colors.primary : colors.surface,
                    backgroundColor: selected ? colors.primarySoft : colors.surface,
                  }}
                >
                  <Sprite kind="pokemon" name={id} size={88} />
                  <AppText variant="label" numberOfLines={1} style={{ fontSize: 14 }}>
                    {speciesName(id)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </Screen>
  );
}
