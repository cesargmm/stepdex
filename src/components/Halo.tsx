import React from 'react';
import { View } from 'react-native';

import { Sprite } from '@/components/Sprite';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  species: number;
  size: number;
  silhouette?: boolean;
  shiny?: boolean;
}

/** A Pokémon on a soft round patch of grass. */
export function Halo({ species, size, silhouette, shiny }: Props) {
  const { colors } = useTheme();
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', backgroundColor: colors.grass }}
    >
      <Sprite kind="pokemon" name={species} size={size * 0.8} silhouette={silhouette} shiny={shiny} />
    </View>
  );
}
