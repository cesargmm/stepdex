import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { kitLabels } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';
import { Theme, THEME_IDS, ThemePreference, themes } from '@/theme/tokens';

interface Props {
  value: ThemePreference;
  onChange: (value: ThemePreference) => void;
}

/** A miniature screen per palette: background, a card, two lines of text and the primary pill. */
function Preview({ palettes }: { palettes: Theme[] }) {
  return (
    <View style={{ height: 64, flexDirection: 'row', borderRadius: 10, overflow: 'hidden' }}>
      {palettes.map(({ id, colors: c }) => (
        <View key={id} style={{ flex: 1, backgroundColor: c.background, padding: 6, justifyContent: 'center' }}>
          <View style={{ backgroundColor: c.surface, borderRadius: 8, padding: 6, gap: 4 }}>
            <View style={{ height: 4, width: '70%', backgroundColor: c.text, borderRadius: 2 }} />
            <View style={{ height: 4, width: '45%', backgroundColor: c.textMuted, borderRadius: 2 }} />
            <View style={{ height: 9, backgroundColor: c.primary, borderRadius: 5 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Every palette as a tile showing what it looks like: "System" across the top (the classic
 * light and dark side by side), then a row of the three light palettes and one of the three dark.
 */
export function ThemePicker({ value, onChange }: Props) {
  const labels = kitLabels();
  const { colors, radius, spacing } = useTheme();
  const rows: ThemePreference[][] = [['system'], THEME_IDS.filter((id) => themes[id].mode === 'light'), THEME_IDS.filter((id) => themes[id].mode === 'dark')];

  const tile = (id: ThemePreference) => {
    const selected = id === value;
    const label = labels.themeNames[id] ?? id;
    const mode = id === 'system' ? null : themes[id].mode;
    return (
      <Pressable
        key={id}
        onPress={() => onChange(id)}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={mode ? `${label}, ${(mode === 'dark' ? labels.themeDark : labels.themeLight)}` : label}
        style={{
          flex: 1,
          padding: spacing.xs,
          gap: spacing.xs,
          borderRadius: radius.md,
          borderWidth: 2,
          borderColor: selected ? colors.primary : colors.surfaceSunken,
          backgroundColor: selected ? colors.primarySoft : colors.surfaceSunken,
        }}
      >
        <Preview palettes={id === 'system' ? [themes.light, themes.dark] : [themes[id]]} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 20 }}>
          {selected ? <Ionicons name="checkmark-circle" size={16} color={colors.primary} /> : null}
          <AppText variant="caption" numberOfLines={1} color={selected ? colors.text : colors.textMuted} style={{ flex: 1 }}>
            {label}
          </AppText>
        </View>
      </Pressable>
    );
  };

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={labels.theme} style={{ gap: spacing.sm }}>
      {rows.map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: spacing.sm }}>
          {row.map(tile)}
        </View>
      ))}
    </View>
  );
}
