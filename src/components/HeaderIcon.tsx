import React from 'react';

import { Sprite } from '@/components/Sprite';

/** A section's bag item, for Screen's `headerIcon` (which draws the primarySoft square). */
export function HeaderIcon({ item }: { item: string }) {
  return <Sprite kind="item" name={item} size={36} />;
}
