import type { Decoration } from '@/domain/base/decorations';
import { allSpecies, MAX_LEVEL } from '@/domain/pokedex';
import type { Random } from '@/domain/random';

import { fighter, newPersonality } from './fighter';
import type { Opponent } from './opponent';
import { grownUp, pick } from './trainers';

/** The Battle Tower: one rival after another, each as strong as the user's team, for points to spend on decorations. */
export const ROUND = 7;
const POINTS = 3;
const ROUND_POINTS = 10;
/** Who waits at the end of each round, one after the other. */
const BOSSES = ['greta', 'tucker', 'noland', 'spenser', 'lucy', 'brandon', 'anabel'];
const CLIMBERS = [
  'cooltrainer-m', 'cooltrainer-f', 'psychic-m', 'psychic-f', 'black-belt', 'battle-girl', 'expert-m', 'expert-f', 'dragon-tamer', 'hex-maniac', 'bird-keeper', 'pokemon-ranger-m',
  'pokemon-breeder-f', 'collector', 'gentleman', 'lady', 'rich-boy', 'beauty', 'ruin-maniac', 'pokemaniac', 'ninja-boy', 'guitarist', 'kindler', 'parasol-lady',
];
/** Skill of the first rivals and of everyone from the third round on (rival.ts). */
const SKILL = { first: 0.6, most: 0.95, rounds: 2 };
/** Won for getting this far, the first time. */
export const TROPHIES: readonly (readonly [streak: number, decoration: string])[] = [[7, 'glass-ornament'], [21, 'silver-shield'], [49, 'gold-shield']];

/** Whether the rival after so many wins is the one that closes a round. */
export const isBoss = (streak: number): boolean => (streak + 1) % ROUND === 0;
/** Points for a win, the one that makes the streak this long. */
export const pointsFor = (streak: number): number => POINTS + (streak % ROUND === 0 ? ROUND_POINTS : 0);
/** What a decoration asks for, in points. */
export const pointsPrice = ({ price }: Decoration): number => Math.max(1, Math.round(price / 250));

/** The rival that comes after so many wins, with as many Pokémon as the user's team and of its usual level. */
export function towerOpponent(streak: number, levels: readonly number[], random: Random): Opponent & { look: string } {
  const boss = isBoss(streak);
  const usual = Math.round(levels.reduce((sum, level) => sum + level, 0) / levels.length);
  const strong = Math.min(MAX_LEVEL, usual + (boss ? 2 : 0));
  const roots = allSpecies().filter((one) => one.from === null && !one.legendary);
  const chosen = new Set<number>();
  while (chosen.size < levels.length) chosen.add(grownUp(pick(roots, random).id, strong, random));
  const round = Math.floor(streak / ROUND);
  return {
    look: boss ? BOSSES[round % BOSSES.length] : pick(CLIMBERS, random),
    team: [...chosen].map((species) => fighter(species, strong, { personality: newPersonality(random), item: boss ? 'sitrus-berry' : null })),
    skill: boss ? SKILL.most : SKILL.first + (SKILL.most - SKILL.first) * Math.min(1, round / SKILL.rounds),
    potions: 0,
  };
}
