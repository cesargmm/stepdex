import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { runMigrations } from '@/data/db/client';
import { backupRepository, parseBackup } from '@/data/repositories/BackupRepository';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { BOX_COUNT, BOX_SIZE, firstFreeSlot } from '@/domain/boxes';
import { expForLevel, levelOf } from '@/domain/game/levels';
import { movesOf } from '@/domain/battle/fighter';
import { attacksOf, fighterOf, isHurt, lessonsFor } from '@/domain/game/condition';
import { findTable } from '@/domain/game/finds';
import { allItems, pictureOf } from '@/domain/game/items';
import { centresOf } from '@/domain/city/services';
import { itemName } from '@/services/items';
import { getSpriteSource } from '@/services/sprites';
import { buildRoster } from '@/services/walk/roster';
import type { WalkBatch } from '@/domain/models';

import { saveTown } from '../test/city';

const NOW = 1_766_400_000_000;
/** What the step service writes; WalkState.kt is tested against the same file. */
const contract = () => JSON.parse(readFileSync(join(__dirname, '../modules/walk-tracker/contract/batches.json'), 'utf8')) as WalkBatch[];

let cityId = '';
let partnerId = '';

beforeAll(runMigrations);
beforeEach(() => {
  backupRepository.deleteEverything();
  cityId = saveTown();
  gameRepository.chooseStarter(258, 'Prueba', NOW);
  partnerId = gameRepository.profile().partnerId ?? '';
});

const batch = (changes: Partial<WalkBatch> = {}): WalkBatch => ({ ...contract()[0], partnerId, cityId, ...changes });

describe('a batch of steps', () => {
  it('goes to the day, the partner, the map, the boxes and the Pokédex', () => {
    expect(gameRepository.applyBatch(batch(), NOW)).toBe(true);
    expect([gameRepository.stepsOn('2026-12-20'), gameRepository.stepsOn('2026-12-21')]).toEqual([100, 3000]);
    expect(gameRepository.partner()?.exp).toBe(expForLevel(258, 5) + 3100);
    expect(cityRepository.cells(cityId).filter((cell) => cell.visitedAt !== null)).toHaveLength(1);
    expect(gameRepository.owned().map(({ species, box, slot }) => [species, box, slot])).toEqual([[258, 0, 0], [133, 0, 1]]);
    expect([133, 16, 25].map((id) => gameRepository.dex().get(id)?.caught)).toEqual([true, false, undefined]);
    expect(gameRepository.bag()).toEqual({ 'fire-stone': 1, potion: 1 });
    expect(gameRepository.encounters(10).map(({ species, isNew }) => [species, isNew])).toEqual([[16, false], [133, true]]);
  });

  it('counts once however often it arrives', () => {
    gameRepository.applyBatch(batch(), NOW);
    const before = backupRepository.export(NOW);
    expect(gameRepository.applyBatch(batch(), NOW)).toBe(false);
    expect(backupRepository.export(NOW)).toEqual(before);
  });

  it('is kept even without a partner or a city', () => {
    gameRepository.applyBatch(contract()[1], NOW);
    expect(gameRepository.stepsOn('2026-12-21')).toBe(40);
    expect(gameRepository.partner()?.exp).toBe(expForLevel(258, 5));
  });
});

describe('evolution', () => {
  it('waits for the level, then keeps the Pokémon and its EXP', () => {
    expect(gameRepository.evolve(partnerId, 259, NOW)).toBe(false);
    gameRepository.applyBatch(batch({ steps: 4_000 }), NOW);
    expect(gameRepository.evolve(partnerId, 259, NOW)).toBe(true);
    expect(gameRepository.partner()).toMatchObject({ id: partnerId, species: 259, caughtSpecies: 258, exp: expForLevel(258, 5) + 4_000 });
    expect(gameRepository.caught().has(259)).toBe(true);
  });

  it('spends the stone', () => {
    gameRepository.applyBatch(batch(), NOW);
    const eevee = gameRepository.owned()[1].id;
    expect(gameRepository.evolve(eevee, 134, NOW)).toBe(false);
    expect(gameRepository.evolve(eevee, 136, NOW)).toBe(true);
    expect(gameRepository.bag()).toEqual({ potion: 1 });
  });

  it('leaves Shedinja behind Nincada', () => {
    const [met] = batch().encounters;
    gameRepository.applyBatch(batch({ encounters: [{ ...met, species: 290, level: 25 }] }), NOW);
    gameRepository.evolve(gameRepository.owned()[1].id, 291, NOW);
    expect(gameRepository.owned().map(({ species }) => species)).toEqual([258, 291, 292]);
  });
});

describe('boxes', () => {
  it('moves to a free slot and swaps with a taken one', () => {
    gameRepository.applyBatch(batch(), NOW);
    const [mudkip, eevee] = gameRepository.owned().map(({ id }) => id);
    const at = (id: string) => [gameRepository.pokemon(id)?.box, gameRepository.pokemon(id)?.slot];
    gameRepository.move(mudkip, { box: 3, slot: 29 });
    expect([at(mudkip), at(eevee)]).toEqual([[3, 29], [0, 1]]);
    gameRepository.move(eevee, { box: 3, slot: 29 });
    expect([at(mudkip), at(eevee)]).toEqual([[0, 1], [3, 29]]);
  });

  it('keeps names and backgrounds', () => {
    gameRepository.updateBox(2, { name: 'Agua' });
    gameRepository.updateBox(2, { wallpaper: 'sky' });
    expect(gameRepository.boxes()[2]).toEqual({ box: 2, name: 'Agua', wallpaper: 'sky' });
    expect(gameRepository.boxes()).toHaveLength(BOX_COUNT);
  });

  it('fills the first gap', () => {
    expect(firstFreeSlot([{ box: 0, slot: 0 }, { box: 0, slot: 2 }])).toEqual({ box: 0, slot: 1 });
    expect(firstFreeSlot(Array.from({ length: BOX_COUNT * BOX_SIZE }, (_, i) => ({ box: Math.floor(i / BOX_SIZE), slot: i % BOX_SIZE })))).toBeNull();
  });
});

describe('equal Pokémon', () => {
  const [met] = contract()[0].encounters;
  const meet = (...species: number[]) => gameRepository.applyBatch(batch({ id: String(Math.random()), encounters: species.map((one, i) => ({ ...met, id: `${Math.random()}`, species: one, level: 7 + i })) }), NOW);
  const places = () => gameRepository.owned().map(({ species, box, slot }) => [species, box, slot]);

  it('share a slot, whatever the colour does not, and move together', () => {
    meet(16, 16, 19, 16);
    expect(places()).toEqual([[258, 0, 0], [16, 0, 1], [16, 0, 1], [16, 0, 1], [19, 0, 2]]);
    gameRepository.applyBatch(batch({ id: 's', encounters: [{ ...met, id: 's', species: 16, shiny: true }] }), NOW);
    expect(places().at(-1)).toEqual([16, 0, 3]);
    const { id } = gameRepository.owned()[2];
    gameRepository.move(id, { box: 0, slot: 2 });
    expect(places()).toEqual([[258, 0, 0], [19, 0, 1], [16, 0, 2], [16, 0, 2], [16, 0, 2], [16, 0, 3]]);
  });

  it('leave the others when one evolves, and join the ones it is like now', () => {
    gameRepository.applyBatch(batch({ encounters: [1, 2, 3].map((i) => ({ ...met, id: `n${i}`, species: 16, level: 20 })) }), NOW);
    const [, first, second] = gameRepository.owned();
    expect(gameRepository.evolve(first.id, 17, NOW)).toBe(true);
    expect(gameRepository.evolve(second.id, 17, NOW)).toBe(true);
    expect(places()).toEqual([[258, 0, 0], [16, 0, 1], [17, 0, 2], [17, 0, 2]]);
  });
});

describe('items and money', () => {
  const give = (...items: string[]) => gameRepository.applyBatch(batch({ id: String(Math.random()), steps: 0, days: {}, encounters: [], loot: items.map((item, i) => ({ id: String(i), at: 1, item, place: '' })) }), NOW);
  const hurt = (changes: Partial<ReturnType<typeof fighterOf>>) => {
    const one = fighterOf(gameRepository.pokemon(partnerId)!);
    gameRepository.endBattle([partnerId], [{ ...one, ...changes }], {}, null, NOW);
  };
  const now = () => fighterOf(gameRepository.pokemon(partnerId)!);

  it('pays for walking, buys and sells', () => {
    const { money } = gameRepository.profile();
    gameRepository.applyBatch(batch({ steps: 2_000, loot: [] }), NOW);
    expect(gameRepository.profile().money).toBe(money + 1_000);
    expect(gameRepository.buy('potion', 3)).toBe(true);
    expect(gameRepository.bag().potion).toBe(3);
    expect(gameRepository.profile().money).toBe(money + 100);
    expect(gameRepository.buy('leftovers', 1)).toBe(false);
    expect(gameRepository.buy('rare-candy', 1)).toBe(false);
    expect(gameRepository.sell('potion', 4)).toBe(false);
    expect(gameRepository.sell('potion', 2)).toBe(true);
    expect(gameRepository.profile().money).toBe(money + 400);
  });

  it('heals with items, only if there is something to heal', () => {
    give('potion', 'antidote', 'revive', 'rare-candy');
    expect(gameRepository.useItem(partnerId, 'potion')).toBe(false);
    hurt({ hp: 0 });
    expect(gameRepository.useItem(partnerId, 'potion')).toBe(false);
    expect(gameRepository.useItem(partnerId, 'revive')).toBe(true);
    hurt({ hp: 1, status: 'toxic' });
    expect(now()).toMatchObject({ hp: 1, status: 'poison' });
    expect(gameRepository.useItem(partnerId, 'antidote')).toBe(true);
    expect(now().status).toBeNull();
    const { level } = now();
    expect(gameRepository.useItem(partnerId, 'rare-candy')).toBe(true);
    expect(now().level).toBe(level + 1);
    expect(gameRepository.bag()).toEqual({ potion: 1 });
  });

  it('heals little by little by walking, and at once in a Pokémon Centre', () => {
    const spent = now().moves.map((slot) => ({ ...slot, pp: 0 }));
    hurt({ hp: 0, moves: spent });
    gameRepository.applyBatch(batch({ steps: 499 }), NOW);
    expect(now().hp).toBe(0);
    gameRepository.applyBatch(batch({ id: 'more', steps: 1 }), NOW);
    expect(now().hp).toBeGreaterThan(0);
    expect(now().hp).toBeLessThan(now().stats.hp / 2);
    expect(now().moves.every(({ pp }) => pp > 0)).toBe(true);
    hurt({ hp: 1 });
    gameRepository.healAll();
    expect(isHurt(now())).toBe(false);
  });

  it('gives and takes what a Pokémon carries', () => {
    give('leftovers', 'charcoal', 'potion');
    expect(gameRepository.hold(partnerId, 'potion')).toBe(false);
    expect(gameRepository.hold(partnerId, 'leftovers')).toBe(true);
    expect(gameRepository.hold(partnerId, 'charcoal')).toBe(true);
    expect(gameRepository.bag()).toEqual({ leftovers: 1, potion: 1 });
    // What it ate is gone; what was knocked off comes back.
    hurt({ item: null });
    expect(gameRepository.pokemon(partnerId)?.item).toBe('charcoal');
    hurt({ item: null, ate: true });
    expect(gameRepository.pokemon(partnerId)?.item).toBeNull();
  });

  it('teaches attacks, from a machine only to who can learn it', () => {
    const ice = 13;
    const fire = 35;
    give(`machine-${ice}`, `machine-${fire}`, 'machine-103');
    const mine = () => gameRepository.pokemon(partnerId)!;
    expect(lessonsFor(mine(), [ice, fire]).taught).toEqual([{ move: 58, machine: ice }]);
    expect(gameRepository.learn(partnerId, 53, 0, fire)).toBe(false);
    const before = attacksOf(mine());
    expect(gameRepository.learn(partnerId, 58, before.length, ice)).toBe(true);
    expect(attacksOf(mine())).toEqual([...before, { move: 58, pp: 10 }]);
    expect(gameRepository.learn(partnerId, 57, 0, 103)).toBe(true);
    // The hidden ones are never spent.
    expect(gameRepository.bag()).toEqual({ [`machine-${fire}`]: 1, 'machine-103': 1 });
    // Chosen attacks stay as it grows.
    gameRepository.applyBatch(batch({ id: 'grow', steps: 50_000, loot: [] }), NOW);
    expect(attacksOf(mine()).map(({ move }) => move)).toContain(57);
  });

  it('swaps two attacks, and goes on learning by itself in that order', () => {
    const mine = () => gameRepository.pokemon(partnerId)!;
    const names = () => attacksOf(mine()).map(({ move }) => move);
    gameRepository.applyBatch(batch({ id: 'some', steps: 5_000, loot: [] }), NOW);
    const before = names();
    gameRepository.swapAttacks(partnerId, 0, before.length - 1);
    const swapped = [before.at(-1), ...before.slice(1, -1), before[0]];
    expect(names()).toEqual(swapped);
    gameRepository.swapAttacks(partnerId, 0, 9);
    gameRepository.healAll();
    expect(names()).toEqual(swapped);
    expect(mine().choseMoves).toBe(false);
    // Those it keeps stay in that order, and the new ones take the places left.
    gameRepository.applyBatch(batch({ id: 'more', steps: 50_000, loot: [] }), NOW);
    const best = movesOf(mine().species, levelOf(mine().species, mine().exp)).map(({ id }) => id);
    expect([...names()].sort()).toEqual([...best].sort());
    expect(names().filter((id) => swapped.includes(id))).toEqual(swapped.filter((id) => best.includes(id!)));
  });

  it('adds the EXP of a workout once', () => {
    const { exp } = gameRepository.partner()!;
    const gift = { id: 'w1', pokemonId: partnerId, exp: 5_000 };
    expect(gameRepository.applyGift(gift, NOW)).toBe(true);
    expect(gameRepository.applyGift(gift, NOW)).toBe(false);
    expect(gameRepository.partner()?.exp).toBe(exp + 5_000);
    expect(buildRoster().pokemon).toEqual([{ id: partnerId, species: 258, exp: exp + 5_000, shiny: false, growth: 4 }]);
  });

  it('explains everything there is, with its drawing', () => {
    for (const { key } of allItems()) {
      expect(getSpriteSource('item', pictureOf(key))).not.toBeNull();
      expect([itemName(key, 'es'), itemName(key, 'en')].every(Boolean)).toBe(true);
    }
    const table = findTable({ 'fire-stone': 1 });
    expect(table.every(([, weight]) => weight > 0)).toBe(true);
    expect(table.find(([key]) => key === 'fire-stone')![1]).toBeGreaterThan(3 * table.find(([key]) => key === 'sun-stone')![1]);
  });
});

describe('Pokémon Centres', () => {
  it('are one in each zone, and only the closed one moves', () => {
    const cells = cityRepository.cells(cityId);
    const before = centresOf(1, cells);
    expect(before.map(({ zone }) => zone)).toEqual([0, 1, 2]);
    const after = centresOf(1, cells.map((cell) => (cell === before[1] ? { ...cell, closed: true } : cell)));
    expect([after[0], after[2]]).toEqual([before[0], before[2]]);
    expect(after[1]).not.toEqual(before[1]);
  });
});

describe('cities', () => {
  it('keeps the progress of a city that is added again', () => {
    gameRepository.applyBatch(batch(), NOW);
    const visited = () => cityRepository.cells(cityId).filter(({ visitedAt }) => visitedAt !== null);
    const before = visited();
    expect(before.length).toBeGreaterThan(0);
    expect(saveTown()).toBe(cityId);
    expect(visited()).toEqual(before);
    expect(cityRepository.landmarks(cityId)).toHaveLength(21);
  });

  it('moves on to another when the active one is removed, and leaves nothing of it', () => {
    const other = saveTown(2);
    expect(gameRepository.profile().cityId).toBe(other);
    cityRepository.remove(other);
    expect(gameRepository.profile().cityId).toBe(cityId);
    expect(cityRepository.cells(other)).toEqual([]);
    expect(gameRepository.owned()).toHaveLength(1);
  });
});

describe('backup', () => {
  it('comes back exactly as it was', () => {
    gameRepository.applyBatch(batch(), NOW);
    gameRepository.updateBox(1, { name: 'Dos' });
    const saved = backupRepository.export(NOW);
    const read = parseBackup(JSON.stringify(saved));
    backupRepository.deleteEverything();
    expect(gameRepository.profile().partnerId).toBeNull();
    if (typeof read === 'string') throw new Error(read);
    backupRepository.restore(read);
    expect(backupRepository.export(NOW)).toEqual(saved);
    backupRepository.restore(read);
    expect(backupRepository.export(NOW)).toEqual(saved);
  });

  it('brings a copy from before attacks and items up to date', () => {
    const saved = backupRepository.export(NOW);
    const old = ['personality', 'moves', 'chose_moves', 'hp', 'status', 'item'];
    const [mine] = saved.tables.pokemon;
    const plain = Object.fromEntries(Object.entries(mine).filter(([column]) => !old.includes(column)));
    const pokemon = [{ ...plain, exp: 27 ** 3 }, { ...plain, id: 'b', slot: 1, species: 285, exp: 27 ** 3 }, { ...plain, id: 'c', slot: 2, exp: 8 }];
    backupRepository.restore({ ...saved, version: 2, tables: { ...saved.tables, pokemon } });
    expect(gameRepository.owned().map(({ id, species, exp, slot }) => [id, levelOf(species, exp), slot])).toEqual([[mine.id, 27, 0], ['c', 2, 0], ['b', 27, 1]]);
    expect(new Set(gameRepository.owned().map(({ personality }) => personality)).size).toBe(3);
  });

  it('refuses other files, and a broken one changes nothing', () => {
    expect(['', '{}', 'null', '{"format":"other"}'].map(parseBackup)).toEqual(Array(4).fill('invalid'));
    const saved = backupRepository.export(NOW);
    expect(parseBackup(JSON.stringify({ ...saved, version: 99 }))).toBe('newer');
    const broken = { ...saved, tables: { ...saved.tables, pokemon: [...saved.tables.pokemon, { id: 'x' }] } };
    expect(() => backupRepository.restore(broken)).toThrow();
    expect(backupRepository.export(NOW)).toEqual(saved);
  });
});

describe('what is kept of a city', () => {
  it('gives the same hexagons until one of them changes', () => {
    const city = saveTown(77);
    const first = cityRepository.cells(city);
    expect(cityRepository.cells(city)).toBe(first);
    const batch = (id: string, { q, r }: { q: number; r: number }) => ({ id, partnerId: null, cityId: city, steps: 1, days: {}, visited: [{ q, r, at: 9 }], encounters: [], trainers: [], loot: [] });
    gameRepository.applyBatch(batch('kept-1', first[0]), 9);
    const second = cityRepository.cells(city);
    expect(second).not.toBe(first);
    expect(second[0].visitedAt).toBe(9);
    // Walking again where the user had been changes nothing.
    gameRepository.applyBatch(batch('kept-2', first[0]), 10);
    expect(cityRepository.cells(city)).toBe(second);
    cityRepository.setClosed(city, second[1], true);
    expect(cityRepository.cells(city)[1].closed).toBe(true);
    const copy = backupRepository.export(1);
    cityRepository.setClosed(city, second[1], false);
    backupRepository.restore(copy);
    expect(cityRepository.cells(city)[1].closed).toBe(true);
    cityRepository.remove(city);
    expect(cityRepository.cells(city)).toEqual([]);
  });
});
