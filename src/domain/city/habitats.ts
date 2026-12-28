import { allSpecies, rarityOf, Rarity, Species } from '@/domain/pokedex';
import { Random, shuffled } from '@/domain/random';

import { HOMES, Terrain } from './terrain';

/** A species that can appear on one kind of terrain of one zone. */
export interface Habitat {
  zone: number;
  terrain: Terrain;
  species: number;
}

/** Zones of the right terrain a species lives in. Common ones live in all of them. */
const SPREAD: Record<Rarity, (zones: number) => number> = {
  common: (zones) => zones,
  uncommon: (zones) => Math.max(1, Math.round(zones / 4)),
  rare: () => 1,
};

/** The first terrains of its types that the city has, one per type. */
function homesOf({ types }: Species, present: ReadonlySet<Terrain>): Terrain[] {
  const homes = types.map((type) => HOMES[type].find((terrain) => present.has(terrain)) ?? 'residential');
  return [...new Set(homes)].filter((terrain) => present.has(terrain));
}

/**
 * Gives every species that starts a line, except legendaries, somewhere to live, so any city can
 * complete the Pokédex. Rare ones live in a single zone: they are what makes each one different.
 */
export function spreadSpecies(
  cells: readonly { zone: number; terrain: Terrain }[],
  zoneCount: number,
  starters: readonly number[],
  random: Random,
): Habitat[] {
  const zonesWith = new Map<Terrain, Set<number>>();
  for (const { zone, terrain } of cells) zonesWith.set(terrain, (zonesWith.get(terrain) ?? new Set()).add(zone));
  const present = new Set(zonesWith.keys());
  const fallback = [...present][0];
  /** Species only found in each zone so far: the next one goes where there are fewest. */
  const exclusives = new Array<number>(zoneCount).fill(0);
  const habitats: Habitat[] = [];

  const settle = (species: Species, count: (zones: number) => number) => {
    const homes = homesOf(species, present);
    const places = (homes.length > 0 ? homes : [fallback]).flatMap((terrain) =>
      [...(zonesWith.get(terrain) as Set<number>)].map((zone) => ({ zone, terrain })),
    );
    const zones = new Set(places.map(({ zone }) => zone));
    const chosen = new Set(
      shuffled([...zones], random)
        .sort((a, b) => exclusives[a] - exclusives[b])
        .slice(0, count(zones.size)),
    );
    if (chosen.size < zones.size || zones.size === 1) for (const zone of chosen) exclusives[zone] += 1;
    for (const { zone, terrain } of places) if (chosen.has(zone)) habitats.push({ zone, terrain, species: species.id });
  };

  const wild = allSpecies().filter(({ from, legendary }) => from === null && !legendary);
  for (const species of shuffled(wild, random)) settle(species, starters.includes(species.id) ? () => 1 : SPREAD[rarityOf(species)]);
  return habitats;
}
