/** The user's own level, from every step ever taken. It has no end. */

/** Levels that cost the same; each ten cost more than the ten before. */
const TIER = 10;
/**
 * Steps for a level: the first ones, and how much more in each ten. So 10 000 steps a day give level 45
 * after three months, and 12 000 give level 150 after two years.
 */
const FIRST = 7_000;
const MORE = 7_300;

export interface TrainerLevel {
  level: number;
  /** Steps since this level began, and how many it takes. */
  done: number;
  cost: number;
}

/** Steps from a level to the next. */
export const costOf = (level: number): number => FIRST + MORE * Math.floor(level / TIER);

export function trainerLevel(steps: number): TrainerLevel {
  let [level, left] = [1, Math.max(0, Math.floor(steps))];
  for (;;) {
    // All the levels that cost the same at once.
    const cost = costOf(level);
    const many = TIER - (level % TIER);
    if (left < cost * many) return { level: level + Math.floor(left / cost), done: left % cost, cost };
    left -= cost * many;
    level += many;
  }
}

/** Levels that give a secret base. */
export const BASE_LEVELS = [1, 20, 50];
/** How many secret bases someone of a level can have. */
export const basesAt = (level: number): number => BASE_LEVELS.filter((needed) => level >= needed).length;
/** The level that gives the next one, if there are more. */
export const nextBaseAt = (level: number): number | null => BASE_LEVELS.find((needed) => level < needed) ?? null;
