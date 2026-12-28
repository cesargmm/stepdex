import { allSpecies, descendants, evolutionsOf, rootOf } from '@/domain/pokedex';

const SHEDINJA = 292;
const NINJASK = 291;

/** The missing species of a line that nothing else missing comes after: reaching them covers the rest. */
function targetsOf(root: number, caught: ReadonlySet<number>): number[] {
  const line = descendants(root);
  const missing = line.filter((id) => !caught.has(id));
  return missing.filter((id) => {
    // One Nincada gives both.
    if (id === NINJASK && missing.includes(SHEDINJA)) return false;
    return !descendants(id).some((later) => later !== id && missing.includes(later));
  });
}

/**
 * How many more of each species are worth catching: one if it is not in the Pokédex, and more
 * while its line has more branches missing than Pokémon left to fill them (Eevee has five). A
 * species that is not here is a repeat: it still comes, less often.
 */
export function speciesNeeds(caught: ReadonlySet<number>, owned: readonly number[]): Map<number, number> {
  const needs = new Map<number, number>();
  for (const { id: root, from } of allSpecies()) {
    if (from !== null) continue;
    const line = descendants(root);
    const uncovered = new Set(targetsOf(root, caught));
    // The most evolved go first: they have the fewest places to go.
    const mine = owned.filter((id) => rootOf(id) === root).sort((a, b) => descendants(a).length - descendants(b).length);
    for (const id of mine) {
      const target = descendants(id).find((later) => later !== id && uncovered.has(later));
      if (target !== undefined) uncovered.delete(target);
    }
    for (const id of line) {
      const branches = descendants(id).filter((later) => later !== id && uncovered.has(later)).length;
      const need = Math.max(caught.has(id) ? 0 : 1, evolutionsOf(id).length > 0 ? branches : 0);
      if (need > 0) needs.set(id, need);
    }
  }
  return needs;
}
