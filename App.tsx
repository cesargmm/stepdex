import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { Geist_700Bold } from '@expo-google-fonts/geist/700Bold';
import { GeistMono_500Medium } from '@expo-google-fonts/geist-mono/500Medium';
import { GeistMono_600SemiBold } from '@expo-google-fonts/geist-mono/600SemiBold';
import { PressStart2P_400Regular } from '@expo-google-fonts/press-start-2p/400Regular';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LevelUpOverlay } from '@/components/LevelUpOverlay';
import { useData } from '@/data/changes';
import { runMigrations } from '@/data/db/client';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { applyLanguage } from '@/i18n';
import { RootNavigator } from '@/navigation/RootNavigator';
import { AvatarScreen } from '@/screens/Onboarding/AvatarScreen';
import { CityScreen } from '@/screens/Onboarding/CityScreen';
import { StarterScreen } from '@/screens/Onboarding/StarterScreen';
import { EMERALD_FONT } from '@/services/sprites/registry.generated';
import { useWalkSync } from '@/services/walk/useWalkSync';
import { useMomentStore } from '@/state/useMomentStore';
import { useSettingsStore } from '@/state/useSettingsStore';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { resolveTheme } from '@/theme/tokens';

export default function App() {
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<Error | null>(null);
  const theme = useSettingsStore((state) => state.settings.theme);
  const { colors, mode } = resolveTheme(theme, useColorScheme());
  const [fontsLoaded, fontError] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
    GeistMono_500Medium,
    GeistMono_600SemiBold,
    PressStart2P_400Regular,
    Emerald: EMERALD_FONT,
  });

  useEffect(() => {
    try {
      runMigrations();
      cityRepository.repair();
      useSettingsStore.getState().load();
    } catch (error) {
      setFailure(error as Error);
      return;
    }
    void applyLanguage(useSettingsStore.getState().settings.language).then(() => setReady(true));
  }, []);

  // Without its database there is no game to show: better the reason than a blank screen.
  if (failure) throw failure;
  // A font error falls back to the system font rather than blocking the app.
  if (!ready || (!fontsLoaded && !fontError)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider preference={theme}>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        <Game />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** First the city, then who the user is, then the first Pokémon, then the game. */
function Game() {
  useWalkSync();
  const { cityId, partnerId } = useData(() => gameRepository.profile(), []);
  const avatar = useSettingsStore((state) => state.settings.avatar);
  const { moment, close } = useMomentStore();
  if (cityId === null) return <CityScreen />;
  if (avatar === null) return <AvatarScreen />;
  if (partnerId === null) return <StarterScreen />;
  return (
    <>
      <RootNavigator />
      <LevelUpOverlay change={moment} onClose={close} />
    </>
  );
}
