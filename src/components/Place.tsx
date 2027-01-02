import React from 'react';
import { Image } from 'react-native';

import { PLACE_SPRITES } from '@/services/sprites/registry.generated';

/** One of the city's buildings, whole inside a square. */
export function Place({ name, size }: { name: 'tower' | 'clinic'; size: number }) {
  return <Image source={PLACE_SPRITES[name]} fadeDuration={0} accessible={false} resizeMode="contain" style={{ width: size, height: size }} />;
}
