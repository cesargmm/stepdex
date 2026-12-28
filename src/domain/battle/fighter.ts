import { PokemonType, species } from '@/domain/pokedex';
import { Random, seededRandom } from '@/domain/random';

import { battleData, isMove, MACHINES, Move, move, Nature, NATURES, Stat } from './battledex';

export type { Move } from './battledex';

export type Ailment = 'burn' | 'poison' | 'toxic' | 'paralysis' | 'sleep' | 'freeze';
export type Gender = 'male' | 'female' | null;
export const STATS: readonly Stat[] = ['attack', 'defense', 'spAttack', 'spDefense', 'speed'];
export const MOVE_SLOTS = 4;

export interface MoveSlot {
  move: number;
  pp: number;
}

/** What makes one Pokémon different from another of its species. All of it comes from one number, as in the games. */
export interface Character {
  nature: Nature;
  ability: string;
  gender: Gender;
  /** 0–31 each: health and then STATS. */
  gifts: number[];
}

/** A Pokémon as it goes into a battle, and as it comes out. */
export interface Fighter {
  species: number;
  level: number;
  shiny: boolean;
  types: PokemonType[];
  stats: Record<Stat | 'hp', number>;
  moves: MoveSlot[];
  hp: number;
  status: Ailment | null;
  /** Turns of sleep left, or turns badly poisoned. */
  count: number;
  item: string | null;
  /** What it carried of its own is used up. */
  ate: boolean;
  ability: string;
  nature: string;
  gender: Gender;
  /** In tenths of a kilo. */
  weight: number;
  /** What Hidden Power is for it. */
  hidden: { type: PokemonType; power: number };
}

const HIDDEN_TYPES: readonly PokemonType[] = [
  'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel', 'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark',
];
const MAX_GIFT = 31;
export const PERSONALITIES = 2 ** 31 - 1;
export const newPersonality = (random: Random): number => Math.floor(random() * PERSONALITIES);

export function characterOf(id: number, personality: number): Character {
  const { abilities, female } = battleData(id);
  const random = seededRandom(personality);
  const draw = random();
  return {
    nature: NATURES[personality % NATURES.length],
    ability: abilities[Math.floor(personality / NATURES.length) % abilities.length],
    gender: female < 0 ? null : draw * 8 < female ? 'female' : 'male',
    gifts: Array.from({ length: 6 }, () => Math.floor(random() * (MAX_GIFT + 1))),
  };
}

function hiddenPower([hp, attack, defense, spAttack, spDefense, speed]: number[]): Fighter['hidden'] {
  const bits = (bit: number) => [hp, attack, defense, speed, spAttack, spDefense].reduce((sum, gift, i) => sum + ((gift >> bit) & 1) * 2 ** i, 0);
  return { type: HIDDEN_TYPES[Math.floor((bits(0) * 15) / 63)], power: Math.floor((bits(1) * 40) / 63) + 30 };
}

/** The EXP a species is worth, before its level counts. */
export const expYield = (id: number): number => battleData(id).exp;

/** What it has learnt by itself up to a level, the latest last. What it knew before evolving is not forgotten. */
export function learntBy(id: number, level: number): number[] {
  const { from } = species(id);
  const own = battleData(id).learns.filter(([at]) => at <= level);
  const before = from === null ? [] : learntBy(from, level);
  return [...new Set([...before.filter((one) => !own.some(([, learnt]) => learnt === one)), ...own.map(([, learnt]) => learnt)])];
}

/** The machines that work on it, by number. */
export const machinesFor = (id: number): readonly number[] => battleData(id).machines;
export const canLearn = (id: number, machine: number): boolean => MACHINES.has(machine) && machinesFor(id).includes(machine);

const SAME_TYPE = 1.5;
/** Weather, charging, fainting...: only for who chooses to have them. */
const RISKY: ReadonlySet<number> = new Set([8, 9, 27, 40, 76, 81, 93, 99, 146, 152, 169, 171]);

/** What it knows without anyone choosing: its three best attacks, no two of a type if possible, and its latest trick. */
export function movesOf(id: number, level: number): Move[] {
  const { types } = species(id);
  const [, attack, , spAttack] = battleData(id).base;
  const known = learntBy(id, level).filter(isMove).map(move);
  const worth = ({ type, power, accuracy = 100, hits }: Move) =>
    power * (hits ? 3 : 1) * accuracy * (types.includes(type as PokemonType) ? SAME_TYPE : 1) * (isSpecial(type) ? spAttack : attack);
  const attacks = known.filter(({ power, fx }) => power > 1 && !RISKY.has(fx)).sort((a, b) => worth(b) - worth(a) || a.id - b.id);
  const best = attacks.filter((one, i) => attacks.findIndex(({ type }) => type === one.type) === i);
  const tricks = known.filter(({ power, fx }) => power <= 1 && !RISKY.has(fx));
  const chosen = [...best, ...attacks.filter((one) => !best.includes(one))].slice(0, MOVE_SLOTS - Math.min(1, tricks.length));
  chosen.push(...tricks.reverse().slice(0, MOVE_SLOTS - chosen.length));
  return chosen.length > 0 ? chosen : known.slice(0, MOVE_SLOTS);
}

/** In Generation III the type of an attack says which stats it uses. */
const SPECIAL: ReadonlySet<string> = new Set(['fire', 'water', 'grass', 'electric', 'ice', 'psychic', 'dragon', 'dark']);
export const isSpecial = (type: string): boolean => SPECIAL.has(type);

/** What can be known about one besides its species and level; the rest is as it comes. */
export interface Condition {
  shiny?: boolean;
  personality?: number;
  moves?: MoveSlot[] | null;
  /** Null: all of it. */
  hp?: number | null;
  status?: Ailment | null;
  item?: string | null;
}

export function fighter(id: number, level: number, { shiny = false, personality, moves, hp = null, status = null, item = null }: Condition = {}): Fighter {
  const { base, abilities, weight } = battleData(id);
  // Nobody in particular: the middle of everything.
  const { nature, ability, gender, gifts } =
    personality === undefined ? { nature: NATURES[0], ability: abilities[0], gender: null, gifts: base.map(() => 15) } : characterOf(id, personality);
  const grown = base.map((value, i) => Math.floor(((2 * value + gifts[i]) * level) / 100));
  const full = base[0] === 1 ? 1 : grown[0] + level + 10;
  const stat = (key: Stat, i: number) => Math.floor((grown[i + 1] + 5) * (nature.up === key ? 1.1 : nature.down === key ? 0.9 : 1));
  const stats = { hp: full, ...Object.fromEntries(STATS.map((key, i) => [key, stat(key, i)])) } as Fighter['stats'];
  return {
    species: id,
    level,
    shiny,
    types: [...species(id).types],
    stats,
    moves: moves?.length ? moves.map((one) => ({ ...one })) : movesOf(id, level).map((one) => ({ move: one.id, pp: one.pp })),
    hp: hp === null ? full : Math.max(0, Math.min(full, hp)),
    status,
    count: status === 'sleep' ? 2 : 0,
    item,
    ate: false,
    ability,
    nature: nature.key,
    gender,
    weight,
    hidden: hiddenPower(gifts),
  };
}
