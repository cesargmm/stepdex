import type { Terrain } from '@/domain/city/terrain';

/** Emerald's battlefields that the app has (FIELDS in scripts/lib/sources.mjs). */
export type Field = 'tall-grass' | 'long-grass' | 'sand' | 'rock' | 'cave' | 'pond' | 'building' | 'gym';

export const FIELD_OF: Record<Terrain, Field> = {
  residential: 'tall-grass', commercial: 'building', industrial: 'rock', park: 'tall-grass', forest: 'long-grass',
  water: 'pond', mountain: 'rock', sports: 'sand', culture: 'building', cemetery: 'cave',
};
