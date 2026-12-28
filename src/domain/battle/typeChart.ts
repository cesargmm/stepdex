import type { PokemonType } from '@/domain/pokedex';

/** Generation III's chart: what each type is strong, weak and useless against. The rest is neutral. */
const CHART: Record<PokemonType, { double?: PokemonType[]; half?: PokemonType[]; none?: PokemonType[] }> = {
  normal: { half: ['rock', 'steel'], none: ['ghost'] },
  fire: { double: ['bug', 'steel', 'grass', 'ice'], half: ['rock', 'fire', 'water', 'dragon'] },
  water: { double: ['ground', 'rock', 'fire'], half: ['water', 'grass', 'dragon'] },
  grass: { double: ['ground', 'rock', 'water'], half: ['flying', 'poison', 'bug', 'steel', 'fire', 'grass', 'dragon'] },
  electric: { double: ['flying', 'water'], half: ['grass', 'electric', 'dragon'], none: ['ground'] },
  ice: { double: ['flying', 'ground', 'grass', 'dragon'], half: ['steel', 'fire', 'water', 'ice'] },
  fighting: { double: ['normal', 'rock', 'steel', 'ice', 'dark'], half: ['flying', 'poison', 'bug', 'psychic'], none: ['ghost'] },
  poison: { double: ['grass'], half: ['poison', 'ground', 'rock', 'ghost'], none: ['steel'] },
  ground: { double: ['poison', 'rock', 'steel', 'fire', 'electric'], half: ['bug', 'grass'], none: ['flying'] },
  flying: { double: ['fighting', 'bug', 'grass'], half: ['rock', 'steel', 'electric'] },
  psychic: { double: ['fighting', 'poison'], half: ['steel', 'psychic'], none: ['dark'] },
  bug: { double: ['grass', 'psychic', 'dark'], half: ['fighting', 'flying', 'poison', 'ghost', 'steel', 'fire'] },
  rock: { double: ['flying', 'bug', 'fire', 'ice'], half: ['fighting', 'ground', 'steel'] },
  ghost: { double: ['ghost', 'psychic'], half: ['steel', 'dark'], none: ['normal'] },
  dragon: { double: ['dragon'], half: ['steel'] },
  dark: { double: ['ghost', 'psychic'], half: ['fighting', 'steel', 'dark'] },
  steel: { double: ['rock', 'ice'], half: ['steel', 'fire', 'water', 'electric'] },
};

/** How much an attack of that type does to those types: 0, ¼, ½, 1, 2 or 4. */
export function effectiveness(attack: PokemonType | 'unknown', defender: readonly PokemonType[]): number {
  if (attack === 'unknown') return 1;
  const { double = [], half = [], none = [] } = CHART[attack];
  return defender.reduce((total, type) => total * (none.includes(type) ? 0 : double.includes(type) ? 2 : half.includes(type) ? 0.5 : 1), 1);
}

