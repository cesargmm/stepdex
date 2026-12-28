import type { Terrain } from '@/domain/city/terrain';
import { LEGENDARY_LEVEL, LEGENDARY_SHINY } from '@/domain/game/encounters';
import { Random, seededRandom } from '@/domain/random';

import { Fighter, fighter, newPersonality } from './fighter';
import { leaderOf } from './gyms';
import { SKILL } from './rival';
import { trainerFrom, TrainerClass } from './trainers';

export interface Opponent {
  team: Fighter[];
  /** How well it chooses its attacks (SKILL). */
  skill: number;
  /** Times it can heal who is out. */
  potions: number;
  /** What makes a legendary itself; whoever catches it keeps it. */
  personality?: number;
}

export function trainerOpponent({ seed, terrain, low, high }: { seed: number; terrain: Terrain; low: number; high: number }): Opponent & { look: TrainerClass } {
  const { look, team } = trainerFrom(seed, terrain, [low, high]);
  const random = seededRandom(seed);
  return { look, team: team.map(({ species, level }) => fighter(species, level, { personality: newPersonality(random) })), skill: SKILL.trainer, potions: 0 };
}

/** From this level a leader's best one carries a better berry, and there are two potions. */
const HARD = 30;

export function gymOpponent(key: string): Opponent | null {
  const leader = leaderOf(key);
  if (!leader) return null;
  const top = Math.max(...leader.team.map(({ level }) => level));
  const best = leader.team.findIndex(({ level }) => level === top);
  return {
    team: leader.team.map(({ species, level }, i) => fighter(species, level, { item: i === best ? (top < HARD ? 'oran-berry' : 'sitrus-berry') : null })),
    skill: SKILL.leader,
    potions: top < HARD ? 1 : 2,
  };
}

/** Its colour and its nature are drawn again every time the battle starts. */
export function legendaryOpponent(species: number, random: Random): Opponent {
  const personality = newPersonality(random);
  return { team: [fighter(species, LEGENDARY_LEVEL, { shiny: random() < LEGENDARY_SHINY, personality })], skill: SKILL.wild, potions: 0, personality };
}
