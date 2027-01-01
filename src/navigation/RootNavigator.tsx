import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';

import { BagScreen } from '@/screens/Bag/BagScreen';
import { ShopScreen } from '@/screens/Bag/ShopScreen';
import { BaseScreen } from '@/screens/Base/BaseScreen';
import { BasesScreen } from '@/screens/Base/BasesScreen';
import { TowerScreen } from '@/screens/Base/TowerScreen';
import { BattleScreen } from '@/screens/Battle/BattleScreen';
import { BattlesScreen } from '@/screens/Battle/BattlesScreen';
import { BoxesScreen } from '@/screens/Boxes/BoxesScreen';
import { HomeScreen } from '@/screens/Home/HomeScreen';
import { MapScreen } from '@/screens/Map/MapScreen';
import { ZoneScreen } from '@/screens/Map/ZoneScreen';
import { ZonesScreen } from '@/screens/Map/ZonesScreen';
import { AddCityScreen } from '@/screens/Onboarding/CityScreen';
import { PokedexScreen } from '@/screens/Pokedex/PokedexScreen';
import { SpeciesScreen } from '@/screens/Pokedex/SpeciesScreen';
import { MovesScreen } from '@/screens/Pokemon/MovesScreen';
import { PokemonScreen } from '@/screens/Pokemon/PokemonScreen';
import { AvatarSettingScreen } from '@/screens/Settings/AvatarSettingScreen';
import { MeasurementScreen } from '@/screens/Settings/MeasurementScreen';
import { SettingsScreen } from '@/screens/Settings/SettingsScreen';
import { useTheme } from '@/theme/ThemeProvider';

import { TabBar } from './TabBar';
import type { RootStackParamList, TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

function Tabs() {
  return (
    <Tab.Navigator tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Map" component={MapScreen} />
      <Tab.Screen name="Battles" component={BattlesScreen} />
      <Tab.Screen name="Boxes" component={BoxesScreen} />
      <Tab.Screen name="Pokedex" component={PokedexScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { colors, mode } = useTheme();
  // What shows for an instant behind a screen that is coming in.
  const theme = useMemo(
    () => ({
      ...DefaultTheme,
      dark: mode === 'dark',
      colors: { ...DefaultTheme.colors, background: colors.background, card: colors.background, text: colors.text, border: colors.border, primary: colors.primary },
    }),
    [colors, mode],
  );
  return (
    <NavigationContainer theme={theme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="Zones" component={ZonesScreen} />
        <Stack.Screen name="Battle" component={BattleScreen} />
        <Stack.Screen name="Zone" component={ZoneScreen} />
        <Stack.Screen name="Pokemon" component={PokemonScreen} />
        <Stack.Screen name="Moves" component={MovesScreen} />
        <Stack.Screen name="Bag" component={BagScreen} />
        <Stack.Screen name="Shop" component={ShopScreen} />
        <Stack.Screen name="Species" component={SpeciesScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="Avatar" component={AvatarSettingScreen} />
        <Stack.Screen name="Bases" component={BasesScreen} />
        <Stack.Screen name="Base" component={BaseScreen} />
        <Stack.Screen name="Tower" component={TowerScreen} />
        <Stack.Screen name="Measurement" component={MeasurementScreen} />
        <Stack.Screen name="AddCity" component={AddCityScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
