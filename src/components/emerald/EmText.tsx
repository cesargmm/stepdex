import React from 'react';
import { Text, TextProps } from 'react-native';

import { emerald } from '@/theme/emerald';

interface Props extends TextProps {
  /** Height of the letters' cell in dp: the game's is 16 of its pixels. */
  size?: number;
  color?: string;
  /** Null for none. */
  shadow?: string | null;
}

/** The game's letters, with their hard shadow. */
export function EmText({ size = 24, color = emerald.ink, shadow = color === emerald.light ? emerald.lightShadow : emerald.inkShadow, style, ...rest }: Props) {
  const pixel = size / 16;
  return (
    <Text
      maxFontSizeMultiplier={1.4}
      {...rest}
      style={[
        { fontFamily: 'Emerald', fontSize: size, lineHeight: size * 1.12, color, includeFontPadding: false },
        // Android draws no shadow at all without some blur.
        shadow === null ? null : { textShadowColor: shadow, textShadowOffset: { width: pixel, height: pixel }, textShadowRadius: 0.1 },
        style,
      ]}
    />
  );
}
