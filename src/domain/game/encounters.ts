import type { Habitat } from '@/domain/city/habitats';
import { TERRAINS, Terrain } from '@/domain/city/terrain';
import { evolutionsOf, minLevelOf, rarityOf, Rarity, species, STARTERS } from '@/domain/pokedex';

/**
 * What can happen while walking. Every so many steps a lot is drawn for a Pokémon and another for a
 * trainer: 11.5 Pokémon in 10,000 steps on average, and usually between 8 and 15.
 */
export const LUCK = { every: 100, pokemon: 0.115, trainer: 0.0625, shiny: 1 / 512 };
/** A legendary can be fought again and again until it comes in the other colour. */
export const LEGENDARY_SHINY = 1 / 256;

/** Shares of a zone from which it gives more: rarer Pokémon, then evolved ones, then fully evolved ones. */
const TIERS = [0.25, 0.5, 0.8];
const WEIGHT: Record<Rarity, number> = { common: 10, uncommon: 8, rare: 12 };
const STARTER_WEIGHT = 3;
/** How much each tier adds to what is rare, over its base weight. */
const RARE_PER_TIER = 1;
/** Evolved forms against the first of their line, by stage. */
const EVOLVED_WEIGHT = [1, 0.4, 0.25];
const BASE_LEVEL = 5;
const LEVELS_PER_TIER = 5;
export const LEGENDARY_LEVEL = 70;

/** One thing that can appear: species, lowest level, weight. Compact, as the step service reads it. */
export type EncounterEntry = [species: number, level: number, weight: number];
/** By "zone:terrain", the terrain as its position in TERRAINS. */
export type EncounterTables = Record<string, EncounterEntry[]>;

export const tierOf = (explored: number): number => TIERS.filter((from) => explored >= from).length;
/** The next share of a zone that brings something, or null when there is nothing more to open. */
export const nextTier = (explored: number): number | null => TIERS.find((from) => explored < from) ?? null;
export const tableKey = (zone: number, terrain: Terrain): string => `${zone}:${TERRAINS.indexOf(terrain)}`;

function entriesOf(root: number, tier: number): EncounterEntry[] {
  const starter = STARTERS.includes(root);
  const rarity = rarityOf(species(root));
  const base = starter ? STARTER_WEIGHT : WEIGHT[rarity];
  const weight = rarity === 'rare' ? base * (1 + RARE_PER_TIER * tier) : base;
  const level = BASE_LEVEL + LEVELS_PER_TIER * tier;
  const entries: EncounterEntry[] = [[root, level, weight]];
  if (starter) return entries;
  let stage = evolutionsOf(root);
  // Tier 2 brings the second stage and tier 3 the third.
  for (let i = 1; i < tier && stage.length > 0; i += 1) {
    for (const id of stage) entries.push([id, Math.max(level, minLevelOf(id)), weight * EVOLVED_WEIGHT[i]]);
    stage = stage.flatMap(evolutionsOf);
  }
  return entries;
}

/** What can appear where, given how much of each zone has been explored (0–1, by zone). */
export function encounterTables(habitats: readonly Habitat[], explored: readonly number[]): EncounterTables {
  const tables: EncounterTables = {};
  for (const { zone, terrain, species: root } of habitats) (tables[tableKey(zone, terrain)] ??= []).push(...entriesOf(root, tierOf(explored[zone] ?? 0)));
  return tables;
}
