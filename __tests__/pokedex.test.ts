import { evolutionOptions } from '@/domain/game/evolution';
import { addExp, expForLevel, levelOf, levelProgress, fromCubes, growthOf } from '@/domain/game/levels';
import { speciesNeeds } from '@/domain/game/needs';
import { stonesNeeded } from '@/domain/game/stones';
import { allSpecies, descendants, generationOf, rootOf, species, speciesName, STARTERS } from '@/domain/pokedex';

const id = (name: string) => allSpecies().find((s) => s.name === name)?.id ?? 0;

describe('species', () => {
  it('has the 21 legendaries and three starters of each generation', () => {
    expect(allSpecies().filter((s) => s.legendary)).toHaveLength(21);
    expect(STARTERS.map(generationOf)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3]);
  });

  it('can reach every species from the first of its line', () => {
    for (const { id: one } of allSpecies()) expect(descendants(rootOf(one))).toContain(one);
    for (const { from, requirement } of allSpecies()) expect(requirement !== null).toBe(from !== null);
  });

  it('evolves by level, by stone, and by level where the games ask for a trade or friendship', () => {
    expect(species(id('Marshtomp')).requirement).toEqual({ by: 'level', level: 16 });
    expect(species(id('Vaporeon')).requirement).toEqual({ by: 'stone', item: 'water-stone' });
    // Kadabra at 16, and twenty more for what was a trade.
    expect(species(id('Alakazam')).requirement).toEqual({ by: 'level', level: 36 });
  });
});

describe('levels', () => {
  /** One species of each of the games' six ways of growing, with what level 100 takes in them. */
  const GROWN = [[111, 1_250_000], [16, 1_059_860], [25, 1_000_000], [35, 800_000], [290, 600_000], [285, 1_640_000]];

  it('takes each species as many steps as in the games', () => {
    expect(new Set(GROWN.map(([one]) => growthOf(one))).size).toBe(6);
    for (const [one, most] of GROWN) {
      expect(expForLevel(one, 100)).toBe(most);
      for (let level = 1; level <= 100; level += 1) {
        expect(levelOf(one, expForLevel(one, level))).toBe(level);
        if (level > 1) expect(levelOf(one, expForLevel(one, level) - 1)).toBe(level - 1);
      }
    }
  });

  it('keeps the level, and how far along it was, of a game where all grew alike', () => {
    for (const [one] of GROWN) {
      for (const level of [1, 5, 37, 99]) expect(levelOf(one, fromCubes(one, level ** 3))).toBe(level);
      expect(levelOf(one, fromCubes(one, 38 ** 3 - 1))).toBe(37);
      expect(fromCubes(one, 1_000_000)).toBe(expForLevel(one, 100));
      expect(levelProgress(one, fromCubes(one, Math.round((37 ** 3 + 38 ** 3) / 2))).share).toBeCloseTo(0.5, 1);
    }
  });

  it('stops at the last level', () => {
    expect(addExp(25, 1_000_000 - 5, 100)).toBe(1_000_000);
    expect(levelProgress(25, 1_000_000)).toEqual({ level: 100, share: 1, left: 0 });
    expect(levelProgress(25, 125)).toEqual({ level: 5, share: 0, left: 91 });
  });
});

describe('evolution', () => {
  it('is ready with the level or the stone', () => {
    expect(evolutionOptions(258, 15, {})[0].ready).toBe(false);
    expect(evolutionOptions(258, 16, {})[0].ready).toBe(true);
    const eevee = evolutionOptions(133, 5, { 'fire-stone': 1 });
    expect(eevee.filter(({ ready }) => ready).map(({ species: into }) => speciesName(into))).toEqual(['Flareon']);
    expect(eevee).toHaveLength(5);
  });
});

describe('what is worth catching', () => {
  it('is one of each, and as many Eevee as it has evolutions', () => {
    const none = speciesNeeds(new Set(), []);
    expect(none.get(16)).toBe(1);
    expect(none.get(133)).toBe(5);
  });

  it('is no longer a species that is caught and has nothing left to become', () => {
    expect(speciesNeeds(new Set([128]), [128]).has(128)).toBe(false);
    // The Pidgey at hand will become the other two.
    expect(speciesNeeds(new Set([16]), [16]).has(16)).toBe(false);
  });

  it('is nothing once the Pokédex is complete', () => {
    expect(speciesNeeds(new Set(allSpecies().map((s) => s.id)), []).size).toBe(0);
  });

  it('asks for stones only for lines already started, less those in the bag', () => {
    expect(stonesNeeded(new Set(), {})).toEqual({});
    expect(stonesNeeded(new Set([133]), {})).toEqual({ 'fire-stone': 1, 'water-stone': 1, 'thunder-stone': 1 });
    expect(stonesNeeded(new Set([133]), { 'fire-stone': 1 })).toEqual({ 'water-stone': 1, 'thunder-stone': 1 });
  });
});
