import type { Generation, PokemonType } from '@/domain/pokedex';
import { Random, shuffled } from '@/domain/random';

export interface Leader {
  key: string;
  name: string;
  generation: Generation;
  type: PokemonType;
  badge: { es: string; en: string };
  team: { species: number; level: number }[];
}

const leader = (
  key: string, name: string, generation: Generation, type: PokemonType, es: string, en: string, ...team: [species: number, level: number][]
): Leader => ({ key, name, generation, type, badge: { es, en }, team: team.map(([species, level]) => ({ species, level })) });

/**
 * The leaders of Kanto, Johto and Hoenn in the order of their games, with the last three of their
 * team in FireRed, Crystal and Emerald: battles here are three against three.
 */
export const LEADERS: readonly Leader[] = [
  leader('brock', 'Brock', 1, 'rock', 'Medalla Roca', 'Boulder Badge', [74, 12], [95, 14]),
  leader('misty', 'Misty', 1, 'water', 'Medalla Cascada', 'Cascade Badge', [120, 18], [121, 21]),
  leader('lt-surge', 'Lt. Surge', 1, 'electric', 'Medalla Trueno', 'Thunder Badge', [100, 21], [25, 18], [26, 24]),
  leader('erika', 'Erika', 1, 'grass', 'Medalla Arcoíris', 'Rainbow Badge', [71, 29], [114, 24], [45, 29]),
  leader('koga', 'Koga', 1, 'poison', 'Medalla Alma', 'Soul Badge', [89, 39], [109, 37], [110, 43]),
  leader('sabrina', 'Sabrina', 1, 'psychic', 'Medalla Pantano', 'Marsh Badge', [122, 37], [49, 38], [65, 43]),
  leader('blaine', 'Blaine', 1, 'fire', 'Medalla Volcán', 'Volcano Badge', [77, 40], [78, 42], [59, 47]),
  leader('giovanni', 'Giovanni', 1, 'ground', 'Medalla Tierra', 'Earth Badge', [31, 44], [34, 45], [111, 50]),

  leader('falkner', 'Pegaso', 2, 'flying', 'Medalla Céfiro', 'Zephyr Badge', [16, 7], [17, 9]),
  leader('bugsy', 'Antón', 2, 'bug', 'Medalla Colmena', 'Hive Badge', [11, 14], [14, 14], [123, 16]),
  leader('whitney', 'Blanca', 2, 'normal', 'Medalla Planicie', 'Plain Badge', [35, 18], [241, 20]),
  leader('morty', 'Morti', 2, 'ghost', 'Medalla Niebla', 'Fog Badge', [93, 21], [93, 23], [94, 25]),
  leader('chuck', 'Aníbal', 2, 'fighting', 'Medalla Tormenta', 'Storm Badge', [57, 27], [62, 30]),
  leader('jasmine', 'Yasmina', 2, 'steel', 'Medalla Mineral', 'Mineral Badge', [81, 30], [81, 30], [208, 35]),
  leader('pryce', 'Fredo', 2, 'ice', 'Medalla Glaciar', 'Glacier Badge', [86, 27], [87, 29], [221, 31]),
  leader('clair', 'Débora', 2, 'dragon', 'Medalla Dragón', 'Rising Badge', [148, 37], [148, 37], [230, 40]),

  leader('roxanne', 'Petra', 3, 'rock', 'Medalla Piedra', 'Stone Badge', [74, 12], [74, 12], [299, 15]),
  leader('brawly', 'Marcial', 3, 'fighting', 'Medalla Puño', 'Knuckle Badge', [66, 16], [307, 16], [296, 19]),
  leader('wattson', 'Erico', 3, 'electric', 'Medalla Dinamo', 'Dynamo Badge', [309, 20], [82, 22], [310, 24]),
  leader('flannery', 'Candela', 3, 'fire', 'Medalla Calor', 'Heat Badge', [218, 24], [323, 26], [324, 29]),
  leader('norman', 'Norman', 3, 'normal', 'Medalla Equilibrio', 'Balance Badge', [288, 27], [264, 29], [289, 31]),
  leader('winona', 'Alana', 3, 'flying', 'Medalla Pluma', 'Feather Badge', [279, 30], [227, 31], [334, 33]),
  leader('tate-and-liza', 'Vito y Leti', 3, 'psychic', 'Medalla Mente', 'Mind Badge', [178, 41], [337, 42], [338, 42]),
  leader('juan', 'Galano', 3, 'water', 'Medalla Lluvia', 'Rain Badge', [364, 43], [342, 43], [230, 46]),
];
/** The leaders whose name the Spanish games changed. */
const ENGLISH_NAMES: Record<string, string> = {
  falkner: 'Falkner', bugsy: 'Bugsy', whitney: 'Whitney', morty: 'Morty', chuck: 'Chuck', jasmine: 'Jasmine', pryce: 'Pryce', clair: 'Clair',
  roxanne: 'Roxanne', brawly: 'Brawly', wattson: 'Wattson', flannery: 'Flannery', winona: 'Winona', 'tate-and-liza': 'Tate & Liza', juan: 'Juan',
};

export const leaderOf = (key: string): Leader | undefined => LEADERS.find((one) => one.key === key);
export const leaderName = ({ key, name }: Leader, language: 'es' | 'en'): string => (language === 'en' ? (ENGLISH_NAMES[key] ?? name) : name);

export const GYMS_PER_CITY = 8;

/** The eight leaders of a city, all of one generation drawn by lot. */
export function leadersFor(random: Random): Leader[] {
  const [generation] = shuffled<Generation>([1, 2, 3], random);
  return LEADERS.filter((one) => one.generation === generation);
}
