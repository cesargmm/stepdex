import { allSpecies, descendants, rootOf, species, Stone, STONES } from '@/domain/pokedex';

/**
 * How many of each stone are still useful: one per missing species that takes it, less those in the
 * bag. Those are the ones that turn up most (finds.ts).
 */
export function stonesNeeded(
  caught: ReadonlySet<number>,
  bag: Readonly<Partial<Record<Stone, number>>>,
): Partial<Record<Stone, number>> {
  const needed: Partial<Record<Stone, number>> = {};
  for (const stone of STONES) {
    const missing = allSpecies().filter(({ id, requirement }) => {
      if (requirement?.by !== 'stone' || requirement.item !== stone || caught.has(id)) return false;
      // Nothing of that line yet: its stone can wait.
      return descendants(rootOf(id)).some((other) => caught.has(other));
    }).length;
    const left = missing - (bag[stone] ?? 0);
    if (left > 0) needed[stone] = left;
  }
  return needed;
}


/** The species a stone gives, for the bag. */
export const evolvedBy = (stone: Stone): number[] =>
  allSpecies().filter(({ requirement }) => requirement?.by === 'stone' && requirement.item === stone).map(({ id }) => species(id).id);
