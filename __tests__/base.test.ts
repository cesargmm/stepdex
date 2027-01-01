/** The trainer's level, the secret bases, the Battle Tower and what is found while walking. */
import { runMigrations, sqliteDb } from '@/data/db/client';
import { baseRepository } from '@/data/repositories/BaseRepository';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository } from '@/data/repositories/GameRepository';
import { DECORATIONS, decorationOf, ENTRANCE, fits, inOrder, roomOf, WELCOME } from '@/domain/base/decorations';
import { isBoss, pointsPrice, towerOpponent, TROPHIES } from '@/domain/battle/tower';
import { cellKey } from '@/domain/city/hexGrid';
import { centresOf, towerOf } from '@/domain/city/services';
import { findTable } from '@/domain/game/finds';
import { onSale } from '@/domain/game/items';
import { basesAt, costOf, nextBaseAt, trainerLevel } from '@/domain/game/trainer';

import { saveTown } from '../test/city';

describe("the trainer's level", () => {
  it('goes as asked: 45 after three months of 10 000 steps, 150 after two years of 12 000', () => {
    expect(trainerLevel(90 * 10_000).level).toBe(45);
    expect(trainerLevel(730 * 12_000).level).toBe(150);
  });
  it('starts at 1, costs more each ten levels, and has no end', () => {
    expect(trainerLevel(0)).toEqual({ level: 1, done: 0, cost: costOf(1) });
    expect(trainerLevel(costOf(1))).toMatchObject({ level: 2, done: 0 });
    expect(costOf(9)).toBe(costOf(1));
    expect(costOf(10)).toBeGreaterThan(costOf(9));
    expect(trainerLevel(1e10).level).toBeGreaterThan(1_000);
    // Step by step, one level after another.
    let steps = 0;
    for (let level = 1; level < 60; level += 1) {
      expect(trainerLevel(steps)).toMatchObject({ level, done: 0 });
      expect(trainerLevel(steps + costOf(level) - 1).level).toBe(level);
      steps += costOf(level);
    }
  });
  it('gives one base, another at 20 and another at 50', () => {
    expect([1, 19, 20, 49, 50, 500].map(basesAt)).toEqual([1, 1, 2, 2, 3, 3]);
    expect([1, 20, 50].map(nextBaseAt)).toEqual([20, 50, null]);
  });
});

describe('decorating', () => {
  const room = roomOf('brown');
  const first = (key: string, placed: { key: string; x: number; y: number }[] = []) => {
    for (let y = -1; y < 9; y += 1) for (let x = 0; x < 11; x += 1) if (fits(room, placed, { key, x, y })) return { key, x, y };
    return null;
  };
  it('has a place for everything in every room', () => {
    expect(DECORATIONS.filter(({ key }) => first(key) === null).map(({ key }) => key)).toEqual([]);
  });
  it('keeps the door clear and one thing from going on another', () => {
    expect(fits(room, [], { key: 'small-chair', ...ENTRANCE })).toBe(false);
    const desk = first('small-desk')!;
    const on = { x: desk.x, y: desk.y + decorationOf('small-desk')!.height - 1 };
    expect(fits(room, [desk], desk)).toBe(false);
    expect(fits(room, [desk], { key: 'small-chair', ...on })).toBe(false);
    expect(fits(room, [desk], { key: 'round-cushion', ...on })).toBe(true);
    const placed = [{ key: 'round-cushion', ...on }, desk];
    expect(inOrder(placed).map(({ key }) => key)).toEqual(['small-desk', 'round-cushion']);
  });
});

describe('the bases', () => {
  let city = '';
  const level = 20;
  beforeAll(() => {
    runMigrations();
    city = saveTown();
    gameRepository.chooseStarter(258, 'Prueba', 1);
  });
  const open = () => cityRepository.cells(city).filter((cell) => !cell.closed);

  it('are as many as the level gives, one in each cell, and the first brings something', () => {
    const [a, b, c] = open();
    const one = baseRepository.create(city, a, 1, 1);
    expect(one).not.toBeNull();
    expect(baseRepository.free()).toEqual(Object.fromEntries(WELCOME.map((key) => [key, 1])));
    expect(baseRepository.create(city, b, 1, 2)).toBeNull();
    expect(baseRepository.create(city, a, level, 2)).toBeNull();
    expect(baseRepository.create(city, b, level, 2)).not.toBeNull();
    expect(baseRepository.create(city, c, level, 3)).toBeNull();
    // Only once.
    expect(baseRepository.owned()).toEqual(baseRepository.free());
  });

  it('take what the user has, and give it back when they go', () => {
    const [{ id }] = baseRepository.list();
    expect(baseRepository.place(id, { key: 'small-chair', x: 5, y: 5 })).toBe(true);
    expect(baseRepository.place(id, { key: 'small-chair', x: 3, y: 5 })).toBe(false);
    expect(baseRepository.place(id, { key: 'gold-shield', x: 3, y: 5 })).toBe(false);
    const [chair] = baseRepository.placed(id);
    expect(baseRepository.place(id, { ...chair, x: 4 }, chair.id)).toBe(true);
    expect(baseRepository.placed(id)).toEqual([{ ...chair, x: 4 }]);
    expect(baseRepository.free()['small-chair']).toBeUndefined();
    baseRepository.remove(id);
    expect(baseRepository.free()['small-chair']).toBe(1);
    expect(sqliteDb.getAllSync('SELECT * FROM placed')).toEqual([]);
  });

  it('gets points, trophies once, and decorations from the tower', () => {
    expect(baseRepository.buy('small-desk')).toBe(false);
    const wins = Array.from({ length: 7 }, () => baseRepository.winTower());
    expect(wins.at(-1)).toMatchObject({ streak: 7, trophy: TROPHIES[0][1] });
    expect(baseRepository.tower().points).toBe(wins.reduce((sum, { points }) => sum + points, 0));
    baseRepository.loseTower();
    expect(baseRepository.tower()).toMatchObject({ streak: 0, best: 7 });
    expect(Array.from({ length: 7 }, () => baseRepository.winTower()).some(({ trophy }) => trophy)).toBe(false);
    const before = baseRepository.tower().points;
    expect(baseRepository.buy('small-desk')).toBe(true);
    expect(baseRepository.tower().points).toBe(before - pointsPrice(decorationOf('small-desk')!));
    expect(baseRepository.owned()['small-desk']).toBe(2);
    expect(baseRepository.buy('gold-shield')).toBe(false);
  });

  it('puts one tower in the city, where there is nothing else', () => {
    const active = cityRepository.active()!;
    const tower = cityRepository.tower(active)!;
    const all = cityRepository.cells(city);
    const taken = [...centresOf(active.osmId, all), ...cityRepository.gyms(city), ...cityRepository.landmarks(city)].map(({ q, r }) => cellKey(q, r));
    expect(tower.closed).toBe(false);
    expect(taken).not.toContain(cellKey(tower.q, tower.r));
    expect(towerOf(all, all)).toBeNull();
  });
});

it('sends to the tower rivals like the team, and a strong one each seven', () => {
  expect([5, 6, 7, 13].map(isBoss)).toEqual([false, true, false, true]);
  const usual = towerOpponent(0, [20, 30], Math.random);
  expect(usual.team.map(({ level }) => level)).toEqual([25, 25]);
  expect(towerOpponent(6, [20], Math.random)).toMatchObject({ look: 'greta', team: [{ level: 22 }] });
  expect(towerOpponent(6, [100], Math.random).team[0].level).toBe(100);
});

it('sells Super and Hyper Potions from the first day', () => {
  const keys = onSale(0).map(({ key }) => key);
  expect(keys).toEqual(expect.arrayContaining(['potion', 'super-potion', 'hyper-potion']));
});

it('hides a bit of everything on the map, rare candies too', () => {
  const table = findTable({});
  const total = table.reduce((sum, [, weight]) => sum + weight, 0);
  const share = (key: string) => (table.find(([one]) => one === key)?.[1] ?? 0) / total;
  expect(share('rare-candy')).toBeGreaterThan(0.02);
  expect(share('rare-candy')).toBeLessThan(0.08);
  // None takes over.
  expect(Math.max(...table.map(([, weight]) => weight)) / total).toBeLessThan(0.1);
  expect(table.every(([, weight]) => weight > 0)).toBe(true);
});
