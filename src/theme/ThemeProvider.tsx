import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { resolveTheme, Theme, ThemePreference, themes } from './tokens';

interface ThemeContextValue {
  theme: Theme;
  /** What the user picked: 'system' or one of THEME_IDS */
  preference: ThemePreference;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: themes.light,
  preference: 'system',
});

interface Props {
  preference: ThemePreference;
  children: React.ReactNode;
}

export function ThemeProvider({ preference, children }: Props) {
  const systemScheme = useColorScheme();

  const value = useMemo<ThemeContextValue>(() => {
    return { theme: resolveTheme(preference, systemScheme), preference };
  }, [preference, systemScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext).theme;
}

export function useThemePreference(): ThemePreference {
  return useContext(ThemeContext).preference;
}
