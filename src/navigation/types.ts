import type { NavigatorScreenParams } from '@react-navigation/native';

export type TabParamList = {
  Home: undefined;
  /** `focus` shows a zone, or a cell with what there is on it. */
  Map: { focus?: { zone?: number; cell?: { q: number; r: number } } } | undefined;
  Battles: undefined;
  Boxes: undefined;
  Pokedex: undefined;
};

/** Who the battle is against. */
export type BattleTarget = { kind: 'trainer'; id: string } | { kind: 'gym'; leader: string } | { kind: 'legendary'; species: number } | { kind: 'tower' };

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  Zones: undefined;
  Zone: { zone: number };
  Battle: BattleTarget;
  Pokemon: { id: string };
  /** The attacks of one of the user's Pokémon. */
  Moves: { id: string };
  Bag: undefined;
  Shop: undefined;
  Species: { id: number };
  Settings: undefined;
  /** Who the user is. */
  Avatar: undefined;
  Bases: undefined;
  Base: { id: string };
  Tower: undefined;
  Measurement: undefined;
  AddCity: undefined;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
