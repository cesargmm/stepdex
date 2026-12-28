import type { PokemonType } from '@/domain/pokedex';

import data from './battledex.json';

/** Generation III as scripts/build-battledex.mjs left it. */
export type Stat = 'attack' | 'defense' | 'spAttack' | 'spDefense' | 'speed';
export type StageKey = Stat | 'accuracy' | 'evasion';
/** Curse and Struggle have no type. */
export type MoveType = PokemonType | 'unknown';

export interface Named {
  es: string;
  en: string;
}
export interface Move extends Named {
  id: number;
  key: string;
  type: MoveType;
  /** 0 for what does no damage, or does it its own way. */
  power: number;
  pp: number;
  /** 0–100; without it, it never misses. */
  accuracy?: number;
  priority?: number;
  /** PokeAPI's number of its effect: attack.ts goes by it. */
  fx: number;
  /** Of its added effect, 0–100. */
  chance?: number;
  stats?: Partial<Record<StageKey, number>>;
  hits?: [number, number];
  contact?: boolean;
  sound?: boolean;
}
export interface Nature extends Named {
  key: string;
  up?: Stat;
  down?: Stat;
}
interface RawSpecies {
  base: number[];
  exp: number;
  weight: number;
  growth: number;
  female: number;
  abilities: string[];
  learns: [level: number, move: number][];
  machines: number[];
}

const DATA = data as unknown as {
  moves: Record<string, Omit<Move, 'id'>>;
  machines: Record<string, number>;
  natures: Nature[];
  abilities: Record<string, Named>;
  species: RawSpecies[];
};

const MOVES = new Map(Object.entries(DATA.moves).map(([id, raw]): [number, Move] => [Number(id), { ...raw, id: Number(id) }]));
export const allMoves = (): Move[] => [...MOVES.values()];
export const isMove = (id: number): boolean => MOVES.has(id);
export const move = (id: number): Move => MOVES.get(id) as Move;
export const NATURES: readonly Nature[] = DATA.natures;
export const abilityName = (key: string, language: 'es' | 'en'): string => DATA.abilities[key]?.[language] ?? '';
export const battleData = (species: number): RawSpecies => DATA.species[species - 1];

/** Technical machines by number; from 101 on, the hidden ones. */
export const MACHINES: ReadonlyMap<number, number> = new Map(Object.entries(DATA.machines).map(([number, id]) => [Number(number), id]));
