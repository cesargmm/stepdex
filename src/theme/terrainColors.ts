import type { Terrain } from '@/domain/city/terrain';

import { mixColors } from './contrast';
import type { ThemeColors } from './tokens';


/** The map's colour for each terrain, from the type that lives there. The legend names them. */
export function terrainColor({ types, text, hpYellow, surface }: ThemeColors, terrain: Terrain): string {
  const full: Record<Terrain, string> = {
    residential: types.normal,
    commercial: hpYellow,
    industrial: types.steel,
    park: types.grass,
    forest: mixColors(types.grass, '#000000', 0.4),
    water: types.water,
    mountain: mixColors(types.fighting, types.normal, 0.6),
    sports: types.fighting,
    culture: types.psychic,
    cemetery: mixColors(text, surface, 0.45),
  };
  return full[terrain];
}
