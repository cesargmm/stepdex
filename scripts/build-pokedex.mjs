// Builds src/domain/pokedex/pokedex.json: the Generation I–III Pokédex with what the game needs
// (types as they were then, catch rate, how each species evolves), from PokeAPI's tables.
// The result is committed; run it again only to change what it takes: npm run pokedex
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MAX_DEX } from './lib/sources.mjs';

const CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'domain', 'pokedex', 'pokedex.json');
const LEGENDARY = new Set([144, 145, 146, 150, 151, 243, 244, 245, 249, 250, 251, 377, 378, 379, 380, 381, 382, 383, 384, 385, 386]);
const STONES = ['sun-stone', 'moon-stone', 'fire-stone', 'thunder-stone', 'water-stone', 'leaf-stone'];

async function table(name) {
  const response = await fetch(`${CSV}/${name}.csv`);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const [head, ...rows] = (await response.text()).trim().split('\n');
  const keys = head.split(',');
  // Only tables without quoted text are read here, except the names, whose fields hold no commas in English.
  return rows.map((row) => Object.fromEntries(row.split(',').map((value, i) => [keys[i], value])));
}

const [species, names, typeNames, types, pastTypes, evolutions, items] = await Promise.all(
  ['pokemon_species', 'pokemon_species_names', 'types', 'pokemon_types', 'pokemon_types_past', 'pokemon_evolution', 'items'].map(table),
);
const typeName = new Map(typeNames.map((t) => [t.id, t.identifier]));
const itemName = new Map(items.map((i) => [i.id, i.identifier]));
const english = new Map(names.filter((n) => n.local_language_id === '9').map((n) => [Number(n.pokemon_species_id), n.name]));

function typesOf(id) {
  // "past" rows say what it was up to and including that generation; the earliest one from III on applies.
  const past = pastTypes.filter((t) => Number(t.pokemon_id) === id && Number(t.generation_id) >= 3);
  const until = Math.min(...past.map((t) => Number(t.generation_id)));
  const rows = past.length ? past.filter((t) => Number(t.generation_id) === until) : types.filter((t) => Number(t.pokemon_id) === id);
  return rows.sort((a, b) => a.slot - b.slot).map((t) => typeName.get(t.type_id));
}

/** `level` when a level alone does it, `stone` for the six stones, `other` for trades, friendship and beauty. */
function evolutionOf(id) {
  if (id === 292) return { by: 'shed' };
  const ways = evolutions.filter((e) => Number(e.evolved_species_id) === id);
  const level = ways.filter((e) => e.evolution_trigger_id === '1' && e.minimum_level).map((e) => Number(e.minimum_level));
  // First, so that a regional form of a later game does not hide it (Electrode).
  if (level.length) return { by: 'level', level: Math.min(...level) };
  const stone = ways.map((e) => itemName.get(e.trigger_item_id)).find((item) => STONES.includes(item));
  return stone ? { by: 'stone', item: stone } : { by: 'other' };
}

const pokedex = species
  .filter((s) => Number(s.id) <= MAX_DEX)
  .sort((a, b) => a.id - b.id)
  .map((s) => {
    const id = Number(s.id);
    const from = Number(s.evolves_from_species_id) || null;
    const entry = { id, name: english.get(id), types: typesOf(id), rate: Number(s.capture_rate) };
    if (LEGENDARY.has(id)) entry.legendary = true;
    if (from !== null && from <= MAX_DEX) Object.assign(entry, { from, evolution: evolutionOf(id) });
    return entry;
  });

writeFileSync(OUT, `[\n${pokedex.map((p) => `  ${JSON.stringify(p)}`).join(',\n')}\n]\n`);
console.log(`pokédex: ${pokedex.length} species, ${pokedex.filter((p) => p.from).length} evolutions`);
