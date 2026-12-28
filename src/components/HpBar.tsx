import React from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

interface HpBarProps {
  /** 0–1 and beyond; the bar is full at 1. */
  share: number;
  /** `exp` draws the thinner blue bar used for progress to the next level. */
  kind?: 'hp' | 'exp';
  /** Where the last gain started (0–1): the stretch from here to `share` is drawn in the gain colour. */
  gainFrom?: number;
  accessibilityLabel: string;
}

/** The battle-UI bar: green above half, yellow from a fifth, red below. The number always sits next to it. */
export function HpBar({ share, kind = 'hp', gainFrom, accessibilityLabel }: HpBarProps) {
  const { colors, radius } = useTheme();
  const clamped = Math.max(0, Math.min(1, share));
  const gainStart = gainFrom === undefined ? clamped : Math.max(0, Math.min(clamped, gainFrom));
  const fill = kind === 'exp' ? colors.exp : clamped >= 0.5 ? colors.hpGreen : clamped >= 0.2 ? colors.hpYellow : colors.hpRed;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={{ height: kind === 'exp' ? 6 : 8, borderRadius: radius.pill, backgroundColor: colors.hpTrack, overflow: 'hidden' }}
    >
      <View style={{ width: `${clamped * 100}%`, height: '100%', borderRadius: radius.pill, backgroundColor: fill }} />
      {clamped > gainStart ? (
        // What the last workout added, on top of the bar in the "good" colour.
        <View
          style={{
            position: 'absolute',
            left: `${gainStart * 100}%`,
            width: `${(clamped - gainStart) * 100}%`,
            top: 0,
            bottom: 0,
            borderRadius: radius.pill,
            backgroundColor: colors.hpGreen,
          }}
        />
      ) : null}
    </View>
  );
}
