import type { Terrain } from '@/domain/city/terrain';
import { allSpecies, evolutionsOf, minLevelOf, PokemonType, species } from '@/domain/pokedex';
import { Random, seededRandom, shuffled } from '@/domain/random';

/** Trainers that can come up each day while walking. The step service brings them (WalkEngine.kt). */
export const TRAINERS_PER_DAY = 5;
/** Lowest and highest level of a zone's trainers. */
export type Band = readonly [low: number, high: number];
export const BANDS: readonly Band[] = [[3, 10], [8, 15], [15, 23], [22, 30], [30, 38], [38, 46], [46, 55], [55, 65]];

/** Which levels each zone of a city has. Mixed, so that there are easy and hard ones near any home. */
export function zoneBands(osmId: number, zones: number): Band[] {
  const bands = Array.from({ length: zones }, (_, i) => BANDS[zones < BANDS.length ? Math.floor((i * BANDS.length) / zones) : i % BANDS.length]);
  return shuffled(bands, seededRandom(osmId));
}

export const TRAINER_CLASSES = {
  youngster: ['normal', 'poison', 'bug'],
  lass: ['normal', 'grass', 'electric'],
  'pokefan-m': ['normal', 'electric', 'psychic'],
  collector: ['fire', 'dragon', 'steel'],
  beauty: ['grass', 'water', 'normal'],
  gentleman: ['fire', 'electric', 'normal'],
  guitarist: ['electric', 'poison'],
  'black-belt': ['fighting'],
  'bug-catcher': ['bug'],
  camper: ['ground', 'flying', 'grass'],
  picnicker: ['grass', 'normal', 'water'],
  'pokemon-ranger-f': ['grass', 'bug', 'flying'],
  'bird-keeper': ['flying'],
  fisherman: ['water'],
  sailor: ['water', 'fighting'],
  hiker: ['rock', 'ground'],
  'ruin-maniac': ['rock', 'ground', 'steel'],
  'battle-girl': ['fighting'],
  'cooltrainer-m': ['dragon', 'fire', 'water'],
  'psychic-m': ['psychic'],
  'school-kid-f': ['normal', 'psychic', 'electric'],
  'hex-maniac': ['ghost', 'dark', 'psychic'],
} satisfies Record<string, PokemonType[]>;
export type TrainerClass = keyof typeof TRAINER_CLASSES;

const WHERE: Record<Terrain, readonly TrainerClass[]> = {
  residential: ['youngster', 'lass', 'pokefan-m'],
  commercial: ['beauty', 'collector', 'gentleman'],
  industrial: ['guitarist', 'black-belt'],
  park: ['bug-catcher', 'camper', 'picnicker'],
  forest: ['pokemon-ranger-f', 'bird-keeper', 'bug-catcher'],
  water: ['fisherman', 'sailor'],
  mountain: ['hiker', 'ruin-maniac'],
  sports: ['battle-girl', 'cooltrainer-m', 'black-belt'],
  culture: ['psychic-m', 'school-kid-f', 'gentleman'],
  cemetery: ['hex-maniac'],
};

/** Trainers use a stone from this level. */
const STONE_LEVEL = 30;
export const pick = <T>(items: readonly T[], random: Random): T => items[Math.floor(random() * items.length)];

export function grownUp(root: number, level: number, random: Random): number {
  const next = evolutionsOf(root).filter((id) => level >= (species(id).requirement?.by === 'stone' ? Math.max(STONE_LEVEL, minLevelOf(id)) : minLevelOf(id)));
  return next.length === 0 ? root : grownUp(pick(next, random), level, random);
}

export interface Rival {
  look: TrainerClass;
  team: { species: number; level: number }[];
}

/** A trainer is only a number until someone looks: the same one always gives the same rival. */
export function trainerFrom(seed: number, terrain: Terrain, [low, high]: Band): Rival {
  const random = seededRandom(seed);
  const look = pick(WHERE[terrain], random);
  const types: readonly PokemonType[] = TRAINER_CLASSES[look];
  const roots = allSpecies().filter((s) => s.from === null && !s.legendary && s.types.some((type) => types.includes(type)));
  const easiest = low === BANDS[0][0];
  const size = (easiest ? 1 : 2) + Math.floor(random() * 2);
  const team = Array.from({ length: size }, () => {
    const level = low + Math.floor(random() * (high - low + 1));
    return { species: grownUp(pick(roots, random).id, level, random), level };
  });
  // The strongest waits for the end.
  return { look, team: team.sort((a, b) => a.level - b.level) };
}
