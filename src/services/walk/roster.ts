import { gameRepository } from '@/data/repositories/GameRepository';
import { growthOf } from '@/domain/game/levels';

/** Changes only together with TrainDex (src/services/stepdex/stepdex.ts there). */
export const ROSTER_VERSION = 1;

/** The user's Pokémon as TrainDex reads them, through PokemonProvider.kt. */
export const buildRoster = () => ({
  version: ROSTER_VERSION,
  partnerId: gameRepository.profile().partnerId,
  pokemon: gameRepository.owned().map(({ id, species, exp, shiny }) => ({ id, species, exp, shiny, growth: growthOf(species) })),
});
