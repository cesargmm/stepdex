import React from 'react';
import { Text, TextProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { typography, TypographyVariant } from '@/theme/tokens';

interface Props extends TextProps {
  variant?: TypographyVariant;
  color?: string;
}

export function AppText({ variant = 'body', color, style, ...rest }: Props) {
  const { colors } = useTheme();
  return <Text {...rest} style={[typography[variant], { color: color ?? colors.text }, style]} />;
}
