import { evolutionsOf, species, Stone } from '@/domain/pokedex';

export interface EvolutionOption {
  species: number;
  /** The stone it takes, or null when the level is enough. */
  stone: Stone | null;
  ready: boolean;
}

const NINCADA = 290;
export const SHEDINJA = 292;

/** What a Pokémon can become, and whether it can right now. */
export function evolutionOptions(id: number, level: number, stones: Readonly<Partial<Record<Stone, number>>>): EvolutionOption[] {
  return evolutionsOf(id).flatMap((next): EvolutionOption[] => {
    const requirement = species(next).requirement;
    if (!requirement || requirement.by === 'shed') return [];
    if (requirement.by === 'stone') return [{ species: next, stone: requirement.item, ready: (stones[requirement.item] ?? 0) > 0 }];
    return [{ species: next, stone: null, ready: level >= requirement.level }];
  });
}

/** What else appears when a Pokémon evolves: Nincada leaves its shell behind. */
export const leftBehindBy = (id: number): number | null => (id === NINCADA ? SHEDINJA : null);
