import { mixColors } from './contrast';
import { useTheme } from './ThemeProvider';

/** How much of a type colour goes into its tint: a little more on dark surfaces, where it fades. */
const TINT = { light: 0.14, dark: 0.16 } as const;

/** A soft tint of `color` over the card surface: halos behind sprites, accented cards. */
export function useTint(): (color: string, strength?: number) => string {
  const { colors, mode } = useTheme();
  return (color, strength = 1) => mixColors(colors.surface, color, TINT[mode] * strength);
}
