import React from 'react';
import { Image, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { getSpriteSource, SpriteKind } from '@/services/sprites';
import { useSettingsStore } from '@/state/useSettingsStore';
import { kitLabels } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  kind: SpriteKind;
  /** Dex number, item key or trainer key. */
  name: string | number;
  /** Width and height in dp. */
  size: number;
  /** Read out by screen readers; leave empty when a label sits next to the sprite. */
  accessibilityLabel?: string;
  /** Dimmed, for something inactive. */
  dimmed?: boolean;
  /** Only its shape, for a Pokémon not met yet. */
  silhouette?: boolean;
  shiny?: boolean;
  /** Seen from behind, as one's own in a battle. */
  back?: boolean;
}

/**
 * A bundled sprite: a Pokémon in the generation the user chose, or a Gen III item. The files are already upscaled with nearest-neighbour
 * (scripts/build-sprites.mjs), so they are only ever scaled down here and stay crisp.
 * A sprite that was not bundled shows a framed "?" instead of breaking the screen.
 */
export function Sprite({ kind, name, size, accessibilityLabel, dimmed = false, silhouette = false, shiny = false, back = false }: Props) {
  const { colors, radius } = useTheme();
  const mode = useSettingsStore((state) => state.settings.spriteMode);
  const source = getSpriteSource(kind, name, mode, { shiny, back });
  const hidden = !accessibilityLabel;

  if (source === null) {
    return (
      <View
        accessible={!hidden}
        accessibilityLabel={accessibilityLabel ?? kitLabels().spriteMissing}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'yes'}
        style={{
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: radius.sm,
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: colors.textFaint,
          opacity: dimmed ? 0.5 : 1,
        }}
      >
        <AppText variant="numberSmall" color={colors.textFaint}>
          ?
        </AppText>
      </View>
    );
  }

  return (
    <Image
      source={source}
      accessible={!hidden}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={hidden ? 'no' : 'yes'}
      resizeMode="contain"
      fadeDuration={0}
      style={{ width: size, height: size, opacity: dimmed ? 0.5 : 1, tintColor: silhouette ? colors.textFaint : undefined }}
    />
  );
}
