import React from 'react';
import { TextInput, TextInputProps, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useInputFocus } from '@/components/ui/keyboardAvoid';
import { useTheme } from '@/theme/ThemeProvider';

interface Props extends Omit<TextInputProps, 'style'> {
  label?: string;
  /** Where a multiline field stops growing and scrolls instead. */
  maxHeight?: number;
}

/** Framed text input with an optional overline label. */
export function TextField({ label, multiline, maxHeight, onFocus, onBlur, ...rest }: Props) {
  const { colors, radius, sizes, spacing, typography } = useTheme();
  const { onInputFocus, onInputBlur } = useInputFocus();
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? (
        <AppText variant="overline" color={colors.textMuted}>
          {label}
        </AppText>
      ) : null}
      <TextInput
        {...rest}
        multiline={multiline}
        onFocus={(event) => {
          onInputFocus();
          onFocus?.(event);
        }}
        onBlur={(event) => {
          onInputBlur();
          onBlur?.(event);
        }}
        accessibilityLabel={rest.accessibilityLabel ?? label}
        placeholderTextColor={colors.textFaint}
        selectionColor={colors.primary}
        style={[
          typography.body,
          {
            minHeight: multiline ? 72 : sizes.touch,
            maxHeight,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            borderRadius: radius.md,
            borderWidth: sizes.frame,
            borderColor: colors.border,
            backgroundColor: colors.surfaceAlt,
            color: colors.text,
            textAlignVertical: multiline ? 'top' : 'center',
          },
        ]}
      />
    </View>
  );
}
