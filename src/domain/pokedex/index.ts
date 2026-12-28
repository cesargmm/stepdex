import data from './pokedex.json';

export const MAX_DEX = 386;
export const MAX_LEVEL = 100;
/** The nine you can start with. */
export const STARTERS: readonly number[] = [1, 4, 7, 152, 155, 158, 252, 255, 258];
export const STONES = ['fire-stone', 'water-stone', 'thunder-stone', 'leaf-stone', 'moon-stone', 'sun-stone'] as const;
export type Stone = (typeof STONES)[number];

/** Trades, friendship and beauty do not exist here: those species evolve this many levels after the stage before. */
const OTHER_GAP = 20;

export type Generation = 1 | 2 | 3;
export type PokemonType =
  | 'normal' | 'fire' | 'water' | 'grass' | 'electric' | 'ice' | 'fighting' | 'poison' | 'ground'
  | 'flying' | 'psychic' | 'bug' | 'rock' | 'ghost' | 'dragon' | 'dark' | 'steel';

export type Rarity = 'common' | 'uncommon' | 'rare';

/** What it takes to evolve into a species. Shedinja comes along when Nincada becomes Ninjask. */
export type Requirement = { by: 'level'; level: number } | { by: 'stone'; item: Stone } | { by: 'shed' };

export interface Species {
  id: number;
  name: string;
  types: PokemonType[];
  /** The games' catch rate, 3–255: how easy it is to find here. */
  rate: number;
  legendary: boolean;
  from: number | null;
  requirement: Requirement | null;
}

interface RawSpecies {
  id: number;
  name: string;
  types: string[];
  rate: number;
  legendary?: boolean;
  from?: number;
  evolution?: { by: string; level?: number; item?: string };
}

const RAW = data as RawSpecies[];

/** The level a species is reached at; a stone can be used at any, so it adds nothing. */
function reachedAt(id: number): number {
  const { from, evolution } = RAW[id - 1];
  if (!from || !evolution) return 1;
  if (evolution.by === 'level') return evolution.level as number;
  return reachedAt(from) + (evolution.by === 'other' ? OTHER_GAP : 0);
}

function requirementOf({ id, evolution }: RawSpecies): Requirement | null {
  if (!evolution) return null;
  if (evolution.by === 'stone') return { by: 'stone', item: evolution.item as Stone };
  if (evolution.by === 'shed') return { by: 'shed' };
  return { by: 'level', level: reachedAt(id) };
}

const ALL: readonly Species[] = RAW.map((raw) => ({
  id: raw.id,
  name: raw.name,
  types: raw.types as PokemonType[],
  rate: raw.rate,
  legendary: raw.legendary === true,
  from: raw.from ?? null,
  requirement: requirementOf(raw),
}));

const CHILDREN = new Map<number, number[]>();
for (const { id, from } of ALL) if (from !== null) CHILDREN.set(from, [...(CHILDREN.get(from) ?? []), id]);

export const allSpecies = (): readonly Species[] => ALL;
export const isSpecies = (id: number): boolean => Number.isInteger(id) && id >= 1 && id <= MAX_DEX;
export const species = (id: number): Species => ALL[id - 1];
export const speciesName = (id: number): string => ALL[id - 1]?.name ?? '';
export const generationOf = (id: number): Generation => (id <= 151 ? 1 : id <= 251 ? 2 : 3);
export const evolutionsOf = (id: number): readonly number[] => CHILDREN.get(id) ?? [];
/** The lowest level a wild one can have. */
export const minLevelOf = (id: number): number => reachedAt(id);

export function rarityOf({ rate }: Species): Rarity {
  return rate >= 190 ? 'common' : rate >= 100 ? 'uncommon' : 'rare';
}

/** The first species of a line. */
export function rootOf(id: number): number {
  let root = id;
  for (let from = species(root).from; from !== null; from = species(root).from) root = from;
  return root;
}

/** A species and everything it can become, itself first. */
export function descendants(id: number): number[] {
  return [id, ...evolutionsOf(id).flatMap(descendants)];
}

/** How many evolutions a species is away from the start of its line. */
export function stageOf(id: number): number {
  const { from } = species(id);
  return from === null ? 0 : stageOf(from) + 1;
}
