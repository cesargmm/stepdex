import type { Avatar } from '@/domain/avatars';
import type { Terrain } from '@/domain/city/terrain';
import type { Generation } from '@/domain/pokedex';
import type { ThemePreference } from '@/theme/tokens';

export interface AppSettings {
  theme: ThemePreference;
  /** Null follows the phone. */
  language: string | null;
  /** Sprites of this generation, or of the species' own when it is newer. */
  spriteMode: Generation;
  /** Who the user is. Null until it is chosen. */
  avatar: Avatar | null;
}

export interface OwnedPokemon {
  id: string;
  species: number;
  exp: number;
  caughtAt: number;
  caughtSpecies: number;
  caughtLevel: number;
  /** "Delicias, Zaragoza". */
  place: string;
  box: number;
  slot: number;
  shiny: boolean;
  /** Its nature, ability, gender and gifts, in one number (fighter.ts). */
  personality: number;
  /** Its attacks and the points each has left. Null until it has fought or someone chose them. */
  moves: [move: number, pp: number][] | null;
  /** Someone chose them: they no longer change by themselves as it grows. */
  choseMoves: boolean;
  /** Null: all of it. */
  hp: number | null;
  status: string | null;
  /** What it carries. */
  item: string | null;
}

export interface Encounter {
  id: string;
  at: number;
  species: number;
  level: number;
  caught: boolean;
  isNew: boolean;
  place: string;
  item: string | null;
  shiny: boolean;
}

/** A trainer met while walking, as the step service hands it over. */
export interface MetTrainer {
  id: string;
  at: number;
  place: string;
  /** Position in TERRAINS. */
  terrain: number;
  seed: number;
  low: number;
  high: number;
}

export interface Challenge extends Omit<MetTrainer, 'terrain'> {
  terrain: Terrain;
}

/** Something picked up on the map. */
export interface Loot {
  id: string;
  at: number;
  item: string;
  place: string;
}

/** What the step service gathered between two visits to the app (modules/walk-tracker, WalkState.kt). */
export interface WalkBatch {
  id: string;
  /** The Pokémon that walked, which earns the EXP. */
  partnerId: string | null;
  cityId: string | null;
  steps: number;
  days: Record<string, number>;
  visited: { q: number; r: number; at: number }[];
  encounters: Encounter[];
  trainers: MetTrainer[];
  loot: Loot[];
}
