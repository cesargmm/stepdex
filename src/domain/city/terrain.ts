import type { PokemonType } from '@/domain/pokedex';

/** What a cell is. The order is the one stored and sent to the step service: add only at the end. */
export const TERRAINS = [
  'residential', 'commercial', 'industrial', 'park', 'forest', 'water', 'mountain', 'sports', 'culture', 'cemetery',
] as const;
export type Terrain = (typeof TERRAINS)[number];

/** Where each type lives, best first. Every city has houses, so nothing is ever left without a place. */
export const HOMES: Record<PokemonType, readonly Terrain[]> = {
  normal: ['residential', 'commercial', 'park'],
  fire: ['industrial', 'mountain', 'commercial'],
  water: ['water', 'park'],
  grass: ['park', 'forest'],
  electric: ['commercial', 'industrial'],
  ice: ['water', 'mountain', 'sports', 'park'],
  fighting: ['sports', 'mountain', 'industrial'],
  poison: ['industrial', 'cemetery'],
  ground: ['mountain', 'industrial', 'park'],
  flying: ['residential', 'forest', 'park'],
  psychic: ['culture', 'commercial'],
  bug: ['forest', 'park'],
  rock: ['mountain', 'culture', 'industrial'],
  ghost: ['cemetery', 'culture'],
  dragon: ['culture', 'mountain', 'water'],
  dark: ['cemetery', 'commercial'],
  steel: ['industrial', 'commercial'],
};
