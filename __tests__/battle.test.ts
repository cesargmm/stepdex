import { runMigrations, sqliteDb } from '@/data/db/client';
import { MIGRATIONS } from '@/data/db/migrations';
import { forgetCells } from '@/data/cellsCache';
import { cityRepository } from '@/data/repositories/CityRepository';
import { gameRepository, Prize } from '@/data/repositories/GameRepository';
import { active, Battle, blocked, bound, canSwitchTo, canUse, expFor, payFor, playTurn, startBattle } from '@/domain/battle/battle';
import { allMoves, move } from '@/domain/battle/battledex';
import { Condition, Fighter, fighter, movesOf } from '@/domain/battle/fighter';
import { LEADERS } from '@/domain/battle/gyms';
import { gymOpponent, legendaryOpponent, trainerOpponent } from '@/domain/battle/opponent';
import { chooseAttack } from '@/domain/battle/rival';
import { BANDS, trainerFrom, TRAINER_CLASSES, zoneBands } from '@/domain/battle/trainers';
import { effectiveness } from '@/domain/battle/typeChart';
import { relocate } from '@/domain/city/relocate';
import { TERRAINS } from '@/domain/city/terrain';
import { fighterOf } from '@/domain/game/condition';
import { LEGENDARY_SHINY } from '@/domain/game/encounters';
import { allSpecies, species } from '@/domain/pokedex';
import { Random, seededRandom } from '@/domain/random';
import { getSpriteSource } from '@/services/sprites';

import { saveTown } from '../test/city';

/** Fights to the end, mine choosing as well as the foe. */
function fight({ battle: start }: { battle: Battle }, skill: number, random: Random): Battle {
  let at = start;
  for (let turn = 0; at.winner === null && turn < 800; turn += 1) {
    const action = at.mustSwitch
      ? { kind: 'switch' as const, to: at.mine.findIndex(({ hp }) => hp > 0) }
      : { kind: 'attack' as const, move: bound(at, 'mine') ?? chooseAttack({ battle: at, random, frames: [] }, 'mine', skill) };
    at = playTurn(at, action, skill, random).battle;
  }
  return at;
}
const team = (level: number, ...ids: number[]) => ids.map((id) => fighter(id, level));

describe('fighters', () => {
  it('knows the type chart of the third generation', () => {
    expect(effectiveness('water', ['fire', 'rock'])).toBe(4);
    expect(effectiveness('ground', ['flying'])).toBe(0);
    expect(effectiveness('ghost', ['steel'])).toBe(0.5);
  });

  it('gives everyone an attack at any level', () => {
    for (const { id } of allSpecies()) for (const level of [3, 25, 70]) expect(movesOf(id, level).length).toBeGreaterThan(0);
  });
});

describe('a battle', () => {
  it('always ends, with one side out, whoever fights', () => {
    const random = seededRandom(3);
    for (let i = 0; i < 300; i += 1) {
      const pick = () => 1 + Math.floor(random() * 386);
      const battle = fight(startBattle(team(30, pick(), pick(), pick()), team(30, pick(), pick(), pick()), random), 0.7, random);
      expect(battle.winner).not.toBeNull();
      expect(battle[battle.winner === 'mine' ? 'foe' : 'mine'].every(({ hp }) => hp === 0)).toBe(true);
    }
  });

  it('is won by the stronger team, and even ones share', () => {
    const wins = (mine: number, foe: number) => {
      const random = seededRandom(9);
      return Array.from({ length: 200 }, () => fight(startBattle(team(mine, 258, 16, 25), team(foe, 258, 16, 25), random), 0.7, random)).filter((battle) => battle.winner === 'mine').length;
    };
    expect(wins(30, 15)).toBeGreaterThan(195);
    expect(wins(15, 30)).toBeLessThan(5);
    expect(wins(20, 20)).toBeGreaterThan(70);
    expect(wins(20, 20)).toBeLessThan(130);
  });

  it('refuses what cannot be done', () => {
    const start = startBattle(team(10, 1, 4), team(10, 7), Math.random).battle;
    expect(playTurn(start, { kind: 'switch', to: 0 }, 1, Math.random).battle).toBe(start);
    expect(playTurn(start, { kind: 'switch', to: 5 }, 1, Math.random).frames).toEqual([]);
    expect(playTurn(start, { kind: 'attack', move: 57 }, 1, Math.random).battle).toBe(start);
    expect(canUse(start, 'potion', 0)).toBe(false);
  });
});

describe('what attacks do', () => {
  const id = (key: string) => allMoves().find((one) => one.key === key)!.id;
  const one = (species: number, moves: string[], more: Condition = {}, level = 50) => fighter(species, level, { ...more, moves: moves.map((key) => ({ move: id(key), pp: move(id(key)).pp })) });
  /** Neither good nor bad luck: nothing by chance happens, and every attack that can hit does. */
  const middle: Random = () => 0.5;
  const start = (mine: Fighter[], foe: Fighter[], random = middle) => startBattle(mine, foe, random).battle;
  const use = (battle: Battle, key: string | null, random = middle) => playTurn(battle, { kind: 'attack', move: key === null ? null : id(key) }, 1, random).battle;

  it('spends points and struggles without them', () => {
    let at = start([one(143, ['tackle'])], [one(143, ['splash'])]);
    at = use(at, 'tackle');
    expect(active(at, 'mine').moves[0].pp).toBe(34);
    active(at, 'mine').moves[0].pp = 0;
    expect(use(at, 'tackle')).toBe(at);
    const { hp } = active(at, 'foe');
    expect(active(use(at, null), 'foe').hp).toBeLessThan(hp);
  });

  it('puts to sleep, poisons, burns and paralyses, but not who cannot be', () => {
    const status = (key: string, species: number, more: Condition = {}) => active(use(start([one(150, [key])], [one(species, ['splash'], more)]), key, () => 0.3), 'foe').status;
    expect(status('spore', 16)).toBe('sleep');
    expect(status('toxic', 16)).toBe('toxic');
    expect(status('toxic', 109)).toBeNull();
    expect(status('will-o-wisp', 16)).toBe('burn');
    expect(status('will-o-wisp', 4)).toBeNull();
    expect(status('thunder-wave', 16)).toBe('paralysis');
    expect(status('thunder-wave', 27)).toBeNull();
    // Its ability, and what it carries.
    expect(status('spore', 97)).toBeNull();
    expect(status('will-o-wisp', 16, { item: 'rawst-berry' })).toBeNull();
  });

  it('goes first with priority, however slow', () => {
    const at = start([{ ...one(213, ['quick-attack']), stats: { ...one(213, []).stats, attack: 9_999 } }], [one(101, ['tackle'])]);
    const after = use(at, 'quick-attack');
    expect([after.winner, active(after, 'mine').hp]).toEqual(['mine', active(at, 'mine').hp]);
  });

  it('changes stats, guards, and heals', () => {
    let at = use(start([one(143, ['swords-dance', 'rest', 'protect'])], [one(16, ['tackle'])]), 'swords-dance');
    expect(at.stand.mine.stages.attack).toBe(2);
    const { hp } = active(at, 'mine');
    at = use(at, 'protect', () => 0);
    expect(active(at, 'mine').hp).toBe(hp);
    at = use(at, 'rest');
    expect(active(at, 'mine').status).toBe('sleep');
  });

  it('lets abilities and items do their work', () => {
    const quake = start([one(150, ['earthquake'])], [one(94, ['splash'])]);
    expect(active(use(quake, 'earthquake'), 'foe').hp).toBe(active(quake, 'foe').hp);
    const lines = startBattle([one(130, ['splash'])], [one(16, ['splash'])], middle);
    expect(lines.battle.stand.foe.stages.attack).toBe(-1);
    const hurt = start([{ ...one(143, ['splash'], { item: 'leftovers' }), hp: 10 }], [one(16, ['splash'])]);
    expect(active(use(hurt, 'splash'), 'mine').hp).toBeGreaterThan(10);
    // Only what hurts it for good gets to Shedinja.
    const shell = start([one(143, ['tackle', 'fire-blast'])], [one(292, ['splash'])]);
    expect(active(use(shell, 'tackle'), 'foe').hp).toBe(1);
    expect(use(shell, 'fire-blast').winner).toBe('mine');
  });

  it('keeps on with what takes two turns, and holds who is trapped', () => {
    let at = use(start([one(18, ['fly']), one(16, ['tackle'])], [one(202, ['mean-look'], {}, 20)]), 'fly');
    expect([at.stand.mine.away, bound(at, 'mine')]).toEqual(['air', id('fly')]);
    expect(canSwitchTo(at, 1)).toBe(false);
    const { hp } = active(at, 'foe');
    at = playTurn(at, { kind: 'attack', move: null }, 1, middle).battle;
    expect(active(at, 'foe').hp).toBeLessThan(hp);
  });

  it('uses items, which take the turn', () => {
    const at = start([{ ...one(143, ['tackle']), hp: 50 }], [one(16, ['splash'])]);
    expect(canUse(at, 'super-potion', 0)).toBe(true);
    expect(canUse(at, 'revive', 0)).toBe(false);
    const after = playTurn(at, { kind: 'item', item: 'super-potion', to: 0 }, 1, middle).battle;
    expect(active(after, 'mine').hp).toBe(100);
    expect(playTurn(at, { kind: 'item', item: 'x-attack', to: 0 }, 1, middle).battle.stand.mine.stages.attack).toBe(1);
  });

  it('gives back what a transformation changed', () => {
    let at = use(start([one(132, ['transform'])], [one(143, ['splash'])]), 'transform');
    expect(active(at, 'mine').types).toEqual(['normal']);
    expect(active(at, 'mine').moves.map((slot) => slot.move)).toEqual([id('splash')]);
    active(at, 'foe').hp = 1;
    active(at, 'foe').status = 'poison';
    at = use(at, 'splash');
    expect(at.winner).toBe('mine');
    expect(at.mine[0].moves).toEqual([{ move: id('transform'), pp: 9 }]);
    expect(blocked(at, 'mine', at.mine[0].moves[0])).toBeNull();
  });
});

describe('rivals', () => {
  it('gives each zone its levels, different ones across the city', () => {
    const bands = zoneBands(1, 29);
    expect(bands).toHaveLength(29);
    expect(new Set(bands.map(String)).size).toBe(BANDS.length);
    expect(zoneBands(1, 29)).toEqual(bands);
  });

  it('makes the same trainer from the same seed, within the levels, never with a legendary', () => {
    for (const terrain of TERRAINS) {
      for (let seed = 0; seed < 40; seed += 1) {
        const rival = trainerFrom(seed, terrain, [15, 23]);
        expect(trainerFrom(seed, terrain, [15, 23])).toEqual(rival);
        expect(rival.team.every(({ level, species: id }) => level >= 15 && level <= 23 && !species(id).legendary)).toBe(true);
      }
    }
  });

  it('has a picture of every trainer and leader', () => {
    for (const key of [...Object.keys(TRAINER_CLASSES), ...LEADERS.map((leader) => leader.key)]) expect(getSpriteSource('trainer', key)).not.toBeNull();
    for (const { id } of allSpecies()) {
      expect(getSpriteSource('pokemon', id, 1, { shiny: true })).not.toBeNull();
      expect(getSpriteSource('pokemon', id, 1, { back: true, shiny: true })).not.toBeNull();
    }
  });

  it('meets legendaries at level 70, now and then shiny', () => {
    const random = seededRandom(5);
    const tries = Array.from({ length: 20_000 }, () => legendaryOpponent(150, random).team[0]);
    expect(tries.every(({ level }) => level === 70)).toBe(true);
    expect(tries.filter(({ shiny }) => shiny).length / tries.length).toBeCloseTo(LEGENDARY_SHINY, 2);
    expect(tries.some(({ shiny }) => shiny)).toBe(true);
  });
});

describe('what winning leaves', () => {
  let city: string;
  beforeAll(() => {
    runMigrations();
    city = saveTown();
    gameRepository.chooseStarter(258, 'Prueba', 1);
  });
  const walk = (visited: { q: number; r: number }[], trainers = [{ id: 't', at: 1, place: 'Centro', terrain: 3, seed: 7, low: 3, high: 10 }]) =>
    gameRepository.applyBatch(
      { id: String(Math.random()), partnerId: null, cityId: city, steps: 0, days: {}, visited: visited.map((cell) => ({ ...cell, at: 1 })), encounters: [], trainers, loot: [] },
      1,
    );

  const end = (ids: string[], prize: Prize, now: number, foes: Fighter[] = team(5, 16), mine: Fighter[] = []) =>
    gameRepository.endBattle(ids, mine, {}, { foes, money: payFor(foes, false), prize }, now);

  it('keeps a trainer until it is beaten, and pays once', () => {
    walk([]);
    walk([]);
    const [challenge] = gameRepository.challenges();
    expect(gameRepository.challenges()).toHaveLength(1);
    expect(challenge.terrain).toBe(TERRAINS[3]);
    const [mine] = gameRepository.team();
    const { team: foes } = trainerOpponent(challenge);
    const { money } = gameRepository.profile();
    const left = { ...fighterOf(mine), hp: 3 };
    expect(end([mine.id], { kind: 'trainer', id: 't' }, 2, foes, [left])).toBe(true);
    expect(end([mine.id], { kind: 'trainer', id: 't' }, 3, foes, [left])).toBe(false);
    expect(gameRepository.pokemon(mine.id)).toMatchObject({ exp: mine.exp + expFor(foes), hp: 3 });
    expect(gameRepository.profile().money).toBe(money + payFor(foes, false));
    expect(gameRepository.challenges()).toEqual([]);
  });

  it('gives a badge once and keeps it when the map is updated', () => {
    const { leader } = cityRepository.gyms(city)[0];
    expect(gymOpponent(leader)).not.toBeNull();
    expect(end([], { kind: 'gym', cityId: city, leader }, 5)).toBe(true);
    expect(end([], { kind: 'gym', cityId: city, leader }, 6)).toBe(false);
    saveTown();
    expect(cityRepository.gyms(city).find((gym) => gym.leader === leader)?.beatenAt).toBe(5);
  });

  it('completes a zone once what is left cannot be walked', () => {
    const cells = cityRepository.cells(city).filter(({ zone }) => zone === 1);
    walk(cells.slice(1));
    expect(cityRepository.zones(city)[1].explored).toBeLessThan(1);
    cityRepository.setClosed(city, cells[0], true);
    expect(cityRepository.zones(city)[1].explored).toBe(1);
    cityRepository.setClosed(city, cells[0], false);
    expect(cityRepository.zones(city)[1].explored).toBeLessThan(1);
  });

  it('moves the gym or legendary of a cell that cannot be walked, within its zone', () => {
    // A walked cell can be reached, whatever is marked on it.
    const walked = new Set(cityRepository.cells(city).filter((cell) => cell.visitedAt !== null).map(({ q, r }) => `${q},${r}`));
    const fresh = ({ q, r }: { q: number; r: number }) => !walked.has(`${q},${r}`);
    const { leader } = cityRepository.gyms(city).filter(fresh)[0];
    const { species: legendary } = cityRepository.landmarks(city).filter(fresh)[0];
    const readers = [() => cityRepository.gyms(city).filter((gym) => gym.leader === leader)[0], () => cityRepository.landmarks(city).filter((one) => one.species === legendary)[0]];
    for (const read of readers) {
      const before = read();
      const to = cityRepository.setClosed(city, before, true);
      const after = read();
      expect(to).toEqual({ q: after.q, r: after.r });
      expect(to).not.toEqual({ q: before.q, r: before.r });
      expect(after.zone).toBe(before.zone);
      expect(cityRepository.cells(city).find(({ q, r }) => q === after.q && r === after.r)).toMatchObject({ closed: false, zone: after.zone });
    }
    // Neither a new map nor an old game leaves anything on a marked cell.
    const stuck = () => {
      const closed = new Set(cityRepository.cells(city).filter((cell) => cell.closed).map(({ q, r }) => `${q},${r}`));
      return [...cityRepository.gyms(city), ...cityRepository.landmarks(city)].filter(({ q, r }) => closed.has(`${q},${r}`)).length;
    };
    saveTown();
    expect(stuck()).toBe(0);
    const { q, r } = cityRepository.gyms(city).filter(fresh)[1];
    sqliteDb.runSync('UPDATE cells SET closed = 1 WHERE city_id = ? AND q = ? AND r = ?', [city, q, r]);
    // As when the app opens: nothing has been read yet.
    forgetCells();
    expect(stuck()).toBe(1);
    cityRepository.repair();
    expect(stuck()).toBe(0);
  });

  it('catches a legendary once, in the colour it had', () => {
    const prize = { kind: 'legendary' as const, species: 150, level: 70, shiny: true, personality: 77, place: 'Torre' };
    expect(end([], prize, 9)).toBe(true);
    expect(end([], prize, 9)).toBe(false);
    expect(gameRepository.owned().filter((one) => one.species === 150)).toMatchObject([{ shiny: true, caughtLevel: 70, personality: 77 }]);
  });
});

it('moves to another zone only when its own has nowhere left, and nowhere when nothing is open', () => {
  const cell = (q: number, zone: number, closed: boolean) => ({ q, r: 0, zone, closed, visitedAt: null });
  const place = { q: 0, r: 0, zone: 0 };
  const random = seededRandom(4);
  expect(relocate([place], [cell(0, 0, true), cell(1, 1, false), cell(5, 0, false)], random)[0][1].q).toBe(5);
  expect(relocate([place], [cell(0, 0, true), cell(1, 1, false), cell(5, 0, true)], random)[0][1]).toMatchObject({ q: 1, zone: 1 });
  expect(relocate([place, { ...place, q: 1 }], [cell(0, 0, true), cell(1, 0, false), cell(2, 0, false)], random)[0][1].q).toBe(2);
  expect(relocate([place], [cell(0, 0, true)], random)).toEqual([]);
  // Anywhere in the zone, not next door; and better where nobody has been.
  const many = [cell(0, 0, true), ...Array.from({ length: 30 }, (_, i) => cell(i + 1, 0, false))];
  expect(new Set(Array.from({ length: 200 }, () => relocate([place], many, random)[0][1].q)).size).toBeGreaterThan(20);
  const walked = many.map((one) => ({ ...one, visitedAt: one.q > 0 && one.q !== 9 ? 1 : null }));
  expect(relocate([place], walked, random)[0][1].q).toBe(9);
});

it('updates a game from before battles without losing anything', () => {
  // Another database would need another client: the second step is replayed on a copy of the first tables.
  const [first, second] = MIGRATIONS;
  sqliteDb.withTransactionSync(() => {
    for (const { name } of sqliteDb.getAllSync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")) sqliteDb.execSync(`DROP TABLE ${name}`);
  });
  sqliteDb.execSync(first);
  sqliteDb.execSync(`
    INSERT INTO cities (id, osm_id, name, region, lat, lon, created_at) VALUES ('c', 1, 'Burgos', '', 42, -3, 1);
    INSERT INTO cells (city_id, q, r, zone, terrain, visited_at) VALUES ('c', 0, 0, 0, 'park', 5);
  `);
  sqliteDb.execSync(second);
  expect(cityRepository.list()).toMatchObject([{ name: 'Burgos', mapVersion: 1 }]);
  expect(cityRepository.cells('c')).toMatchObject([{ visitedAt: 5, closed: false }]);
});
