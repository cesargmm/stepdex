// Builds src/domain/battle/battledex.json: attacks, abilities, natures, machines and, for each species, its base
// stats, abilities, EXP and what it learns, as they were in Emerald, from PokeAPI's tables.
// The result is committed; run it again only to change what it takes: npm run battledex
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MAX_DEX } from './lib/sources.mjs';

const CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
/** A folder with the tables already downloaded, if there is one. */
const LOCAL = process.env.POKEAPI_CSV;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'domain', 'battle', 'battledex.json');
const EMERALD = '6';
const [BY_LEVEL, BY_MACHINE] = ['1', '4'];
const GENERATION = 3;
const [SPANISH, ENGLISH] = ['7', '9'];
const STAT = { 2: 'attack', 3: 'defense', 4: 'spAttack', 5: 'spDefense', 6: 'speed', 7: 'accuracy', 8: 'evasion' };
/** What the tables only have as it is today. `fx` is PokeAPI's effect number, which the engine goes by. */
const AS_IT_WAS = {
  growth: { fx: 10_001, stats: { spAttack: 1 } },
  'tail-glow': { fx: 10_001, stats: { spAttack: 2 } },
  'string-shot': { stats: { speed: -1 } },
  'sweet-scent': { stats: { evasion: -1 } },
  minimize: { stats: { evasion: 1 } },
  crunch: { fx: 73, stats: { spDefense: -1 }, chance: 20 },
  stockpile: { stats: undefined },
  // Of no type, so that it reaches anyone.
  struggle: { type: 'unknown', pp: 1 },
  'rapid-spin': { stats: undefined, chance: undefined },
  bite: { chance: 30 },
};

async function text(name) {
  if (LOCAL && existsSync(join(LOCAL, `${name}.csv`))) return readFileSync(join(LOCAL, `${name}.csv`), 'utf8');
  const response = await fetch(`${CSV}/${name}.csv`);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response.text();
}
async function table(name) {
  const [head, ...rows] = (await text(name)).trim().split(/\r?\n/);
  const keys = head.split(',');
  // None of these tables has quoted text.
  return rows.map((row) => Object.fromEntries(row.split(',').map((value, i) => [keys[i], value])));
}

const names = [
  'pokemon_stats', 'pokemon_stats_past', 'pokemon', 'pokemon_species', 'pokemon_moves', 'moves', 'move_names', 'move_changelog', 'version_groups', 'types',
  'move_meta', 'move_meta_stat_changes', 'move_flag_map', 'pokemon_abilities', 'pokemon_abilities_past', 'abilities', 'ability_names', 'natures', 'nature_names', 'machines',
];
const t = Object.fromEntries(await Promise.all(names.map(async (name) => [name, await table(name)])));
const typeName = new Map(t.types.map((one) => [one.id, one.identifier]));
const order = new Map(t.version_groups.map((v) => [v.id, Number(v.order)]));
const called = (rows, key) => {
  const map = new Map(rows.map((n) => [`${n[key]}:${n.local_language_id}`, n.name]));
  return (id) => ({ es: map.get(`${id}:${SPANISH}`) ?? map.get(`${id}:${ENGLISH}`), en: map.get(`${id}:${ENGLISH}`) });
};
const [moveNames, abilityNames, natureNames] = [called(t.move_names, 'move_id'), called(t.ability_names, 'ability_id'), called(t.nature_names, 'nature_id')];
const later = t.move_changelog
  .filter((c) => order.get(c.changed_in_version_group_id) > order.get(EMERALD))
  .sort((a, b) => order.get(a.changed_in_version_group_id) - order.get(b.changed_in_version_group_id));
const [CONTACT, SOUND] = ['1', '9'];
const flags = new Set(t.move_flag_map.map((f) => `${f.move_id}:${f.move_flag_id}`));

/** A move as it was in Emerald: the first later change of each value says what it had been. */
function moveOf(move) {
  const before = (key) => later.find((c) => c.move_id === move.id && c[key])?.[key] ?? move[key];
  const meta = t.move_meta.find((m) => m.move_id === move.id);
  const stats = Object.fromEntries(t.move_meta_stat_changes.filter((s) => s.move_id === move.id).map((s) => [STAT[s.stat_id], Number(s.change)]));
  const chance = Number(before('effect_chance')) || undefined;
  return {
    ...moveNames(move.id),
    key: move.identifier,
    // Curse was of an unknown type.
    type: typeName.get(before('type_id')) === 'fairy' ? 'normal' : typeName.get(before('type_id')),
    power: Number(before('power')) || 0,
    pp: Number(before('pp')) || 1,
    // Without it, it never misses.
    accuracy: Number(before('accuracy')) || undefined,
    priority: Number(before('priority')) || undefined,
    fx: Number(before('effect_id')),
    chance,
    stats: Object.keys(stats).length > 0 ? stats : undefined,
    hits: meta?.min_hits ? [Number(meta.min_hits), Number(meta.max_hits)] : undefined,
    contact: flags.has(`${move.id}:${CONTACT}`) || undefined,
    sound: flags.has(`${move.id}:${SOUND}`) || undefined,
    ...AS_IT_WAS[move.identifier],
  };
}

const known = t.moves.filter((m) => Number(m.generation_id) <= GENERATION && Number(m.id) < 10_000);
const moveIds = new Set(known.map((m) => m.id));
const machines = Object.fromEntries(
  t.machines.filter((m) => m.version_group_id === EMERALD).sort((a, b) => a.machine_number - b.machine_number).map((m) => [Number(m.machine_number), Number(m.move_id)]),
);
// Deoxys has another form in Emerald; the one drawn here is the one of Ruby and Sapphire.
const DEOXYS = '386';
const RUBY_SAPPHIRE = '5';
const byPokemon = new Map();
for (const row of t.pokemon_moves) {
  if (row.version_group_id !== (row.pokemon_id === DEOXYS ? RUBY_SAPPHIRE : EMERALD) || !moveIds.has(row.move_id)) continue;
  byPokemon.set(row.pokemon_id, [...(byPokemon.get(row.pokemon_id) ?? []), row]);
}
const abilityKey = new Map(t.abilities.filter((a) => Number(a.generation_id) <= GENERATION).map((a) => [a.id, a.identifier]));

const species = Array.from({ length: MAX_DEX }, (_, i) => {
  const id = String(i + 1);
  const base = Array.from({ length: 6 }, (_, s) => {
    const same = (row) => row.pokemon_id === id && row.stat_id === String(s + 1);
    const [past] = t.pokemon_stats_past.filter((row) => same(row) && Number(row.generation_id) >= GENERATION).sort((a, b) => a.generation_id - b.generation_id);
    return Number((past ?? t.pokemon_stats.find(same)).base_stat);
  });
  const rows = byPokemon.get(id) ?? [];
  const first = new Map();
  for (const row of rows) if (row.pokemon_move_method_id === BY_LEVEL) first.set(row.move_id, Math.min(first.get(row.move_id) ?? 100, Number(row.level)));
  const taught = new Set(rows.filter((row) => row.pokemon_move_method_id === BY_MACHINE).map((row) => Number(row.move_id)));
  const abilities = ['1', '2'].flatMap((slot) => {
    const same = (row) => row.pokemon_id === id && row.slot === slot && row.is_hidden === '0';
    const [past] = t.pokemon_abilities_past.filter((row) => same(row) && Number(row.generation_id) >= GENERATION).sort((a, b) => a.generation_id - b.generation_id);
    return abilityKey.get((past ?? t.pokemon_abilities.find(same))?.ability_id) ?? [];
  });
  const kind = t.pokemon_species.find((s) => s.id === id);
  const one = t.pokemon.find((p) => p.id === id);
  if (abilities.length === 0) throw new Error(`${id} has no ability`);
  return {
    base,
    exp: Number(one.base_experience),
    // In tenths of a kilo.
    weight: Number(one.weight),
    growth: Number(kind.growth_rate_id),
    // Eighths of them that are female; -1 without gender.
    female: Number(kind.gender_rate),
    abilities: [...new Set(abilities)],
    learns: [...first].map(([move, level]) => [level, Number(move)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    machines: Object.entries(machines).filter(([, move]) => taught.has(move)).map(([number]) => Number(number)),
  };
});

const natures = [...t.natures].sort((a, b) => a.game_index - b.game_index).map((n) => ({
  key: n.identifier, ...natureNames(n.id), ...(n.increased_stat_id === n.decreased_stat_id ? {} : { up: STAT[n.increased_stat_id], down: STAT[n.decreased_stat_id] }),
}));
const abilities = Object.fromEntries([...abilityKey].map(([id, key]) => [key, abilityNames(id)]));
const lines = (entries) => entries.map((entry) => `    ${entry}`).join(',\n');
writeFileSync(
  OUT,
  `{\n  "moves": {\n${lines(known.map((m) => `"${m.id}": ${JSON.stringify(moveOf(m))}`))}\n  },\n  "machines": ${JSON.stringify(machines)},\n  "natures": [\n${lines(natures.map((n) => JSON.stringify(n)))}\n  ],\n  "abilities": {\n${lines(Object.entries(abilities).map(([key, name]) => `"${key}": ${JSON.stringify(name)}`))}\n  },\n  "species": [\n${lines(species.map((s) => JSON.stringify(s)))}\n  ]\n}\n`,
);
console.log(`battledex: ${known.length} moves, ${Object.keys(abilities).length} abilities, ${species.length} species`);
