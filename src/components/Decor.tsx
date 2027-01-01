import React from 'react';
import { Image } from 'react-native';

import { DECORATION_SPRITES } from '@/services/sprites/registry.generated';

/** A decoration in a list, whole inside a square. */
export function Decor({ name, size }: { name: string; size: number }) {
  return <Image source={DECORATION_SPRITES[name]} fadeDuration={0} accessible={false} resizeMode="contain" style={{ width: size, height: size }} />;
}
