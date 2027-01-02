import { and, asc, count, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';

import { forgetCells } from '@/data/cellsCache';
import { notifyChanged } from '@/data/changes';
import { db, sqliteDb } from '@/data/db/client';
import { boxes, cells, challenges, dailySteps, dexEntries, encounters, gyms, items, pokemon, profile, team, walkBatches } from '@/data/db/schema';
import { expFor, itemAfter, LUCKY_EGG, TEAM_SIZE } from '@/domain/battle/battle';
import { MACHINES } from '@/domain/battle/battledex';
import { canLearn, Fighter, newPersonality } from '@/domain/battle/fighter';
import { BOX_COUNT, defaultWallpaper, firstFreeSlot, isWallpaper, Slot, Wallpaper } from '@/domain/boxes';
import { evolutionOptions, leftBehindBy } from '@/domain/game/evolution';
import { attacksOf, conditionOf, fighterOf, healed, isHurt, PAY_PER_STEP, REST_STEPS, rested, withAttack } from '@/domain/game/condition';
import { canHold, itemOf, sellPrice, treat } from '@/domain/game/items';
import { addExp, expForLevel, levelOf } from '@/domain/game/levels';
import { TERRAINS } from '@/domain/city/terrain';
import type { Challenge, Encounter, OwnedPokemon, WalkBatch } from '@/domain/models';
import { MAX_LEVEL } from '@/domain/pokedex';
import { uuid } from '@/utils/uuid';

const SINGLETON_ID = 'singleton';
const STARTER_LEVEL = 5;

export interface Profile {
  partnerId: string | null;
  cityId: string | null;
  startedAt: number | null;
  money: number;
  rest: number;
}
export interface Box {
  box: number;
  name: string | null;
  wallpaper: Wallpaper;
}
export interface DexEntry {
  species: number;
  caught: boolean;
}
/** What a won battle changes besides the EXP of the team. */
export type Prize =
  | { kind: 'trainer'; id: string }
  | { kind: 'gym'; cityId: string; leader: string }
  | { kind: 'legendary'; species: number; level: number; shiny: boolean; personality: number; place: string };
/** What a won battle gives to each one that fought, and to the bag. */
export interface Reward {
  foes: readonly Pick<Fighter, 'species' | 'level'>[];
  money: number;
  prize: Prize;
}
/** How many of each item. */
export type Bag = Record<string, number>;
/** EXP that TrainDex gives a Pokémon for a workout. */
export interface Gift {
  id: string;
  pokemonId: string;
  exp: number;
}

function saveProfile(changes: Partial<Profile>): void {
  db.insert(profile).values({ id: SINGLETON_ID, ...changes }).onConflictDoUpdate({ target: profile.id, set: changes }).run();
}

/** Marks a species as seen, and as caught if it is; the first dates stay. */
function register(species: number, caught: boolean, at: number): void {
  db.insert(dexEntries)
    .values({ species, seenAt: at, caughtAt: caught ? at : null })
    .onConflictDoUpdate({
      target: dexEntries.species,
      set: { caughtAt: caught ? sql`COALESCE(${dexEntries.caughtAt}, ${at})` : sql`${dexEntries.caughtAt}` },
    })
    .run();
}

/** Where a Pokémon goes: with the ones like it, or to the first free slot. Null when the boxes are full. */
function placeFor(species: number, shiny: boolean): Slot | null {
  const alike = db.select({ box: pokemon.box, slot: pokemon.slot }).from(pokemon).where(and(eq(pokemon.species, species), eq(pokemon.shiny, shiny))).get();
  return alike ?? firstFreeSlot(db.select({ box: pokemon.box, slot: pokemon.slot }).from(pokemon).all());
}

interface Newcomer {
  species: number;
  level: number;
  at: number;
  place: string;
  shiny?: boolean;
  exp?: number;
  personality?: number;
}

/** Keeps a new Pokémon. Null when the boxes are full. */
function store({ species, level, at, place, shiny = false, exp = expForLevel(species, level), personality = newPersonality(Math.random) }: Newcomer): string | null {
  const slot = placeFor(species, shiny);
  if (!slot) return null;
  const id = uuid();
  db.insert(pokemon).values({ id, species, exp, caughtAt: at, caughtSpecies: species, caughtLevel: level, place, shiny, personality, ...slot }).run();
  register(species, true, at);
  return id;
}

const change = (id: string, changes: Partial<OwnedPokemon>): void => void db.update(pokemon).set(changes).where(eq(pokemon.id, id)).run();
const isKnownBatch = (id: string): boolean => db.select({ id: walkBatches.id }).from(walkBatches).where(eq(walkBatches.id, id)).get() !== undefined;

function addItem(item: string, amount: number): void {
  db.insert(items).values({ item, count: amount }).onConflictDoUpdate({ target: items.item, set: { count: sql`${items.count} + ${amount}` } }).run();
}

export const gameRepository = {
  profile(): Profile {
    const row = db.select().from(profile).where(eq(profile.id, SINGLETON_ID)).get();
    return { partnerId: row?.partnerId ?? null, cityId: row?.cityId ?? null, startedAt: row?.startedAt ?? null, money: row?.money ?? 0, rest: row?.rest ?? 0 };
  },

  setCity(cityId: string | null): void {
    saveProfile({ cityId });
    notifyChanged();
  },

  /** The first Pokémon: it goes to the first box and walks along from now on. */
  chooseStarter(species: number, place: string, now: number): void {
    sqliteDb.withTransactionSync(() => {
      const partnerId = store({ species, level: STARTER_LEVEL, at: now, place });
      saveProfile({ partnerId, startedAt: now });
    });
    notifyChanged();
  },

  setPartner(id: string): void {
    saveProfile({ partnerId: id });
    notifyChanged();
  },

  pokemon: (id: string): OwnedPokemon | null => db.select().from(pokemon).where(eq(pokemon.id, id)).get() ?? null,

  partner(): OwnedPokemon | null {
    const { partnerId } = this.profile();
    return partnerId ? this.pokemon(partnerId) : null;
  },

  owned: (): OwnedPokemon[] => db.select().from(pokemon).orderBy(asc(pokemon.box), asc(pokemon.slot), desc(pokemon.exp)).all(),

  // --- Boxes

  boxes(): Box[] {
    const saved = new Map(db.select().from(boxes).all().map((row) => [row.box, row]));
    return Array.from({ length: BOX_COUNT }, (_, box) => {
      const row = saved.get(box);
      return { box, name: row?.name ?? null, wallpaper: row && isWallpaper(row.wallpaper) ? row.wallpaper : defaultWallpaper(box) };
    });
  },

  updateBox(box: number, changes: Partial<Omit<Box, 'box'>>): void {
    const { name, wallpaper } = { ...this.boxes()[box], ...changes };
    db.insert(boxes).values({ box, name, wallpaper }).onConflictDoUpdate({ target: boxes.box, set: { name, wallpaper } }).run();
    notifyChanged();
  },

  /** Moves a Pokémon, with the ones like it, to a slot; whatever was there takes its place. */
  move(id: string, to: Slot): void {
    const from = this.pokemon(id);
    if (!from || (from.box === to.box && from.slot === to.slot)) return;
    const at = (slot: Slot) => and(eq(pokemon.box, slot.box), eq(pokemon.slot, slot.slot));
    sqliteDb.withTransactionSync(() => {
      db.update(pokemon).set({ box: -1, slot: -1 }).where(at(to)).run();
      db.update(pokemon).set({ box: to.box, slot: to.slot }).where(at(from)).run();
      db.update(pokemon).set({ box: from.box, slot: from.slot }).where(at({ box: -1, slot: -1 })).run();
    });
    notifyChanged();
  },

  // --- Battles

  /** Who fights. Until someone is chosen, the partner and the strongest of the rest. */
  team(): OwnedPokemon[] {
    const chosen = db.select().from(team).orderBy(asc(team.slot)).all().flatMap(({ pokemonId }) => this.pokemon(pokemonId) ?? []);
    if (chosen.length > 0) return chosen;
    const { partnerId } = this.profile();
    return this.owned().sort((a, b) => Number(b.id === partnerId) - Number(a.id === partnerId) || b.exp - a.exp).slice(0, TEAM_SIZE);
  },

  setTeam(ids: readonly string[]): void {
    sqliteDb.withTransactionSync(() => {
      db.delete(team).run();
      ids.slice(0, TEAM_SIZE).forEach((pokemonId, slot) => db.insert(team).values({ slot, pokemonId }).run());
    });
    notifyChanged();
  },

  /** The trainers still waiting, the latest first. */
  challenges: (): Challenge[] => db.select().from(challenges).where(isNull(challenges.beatenAt)).orderBy(desc(challenges.at)).all() as Challenge[],

  /**
   * How a battle leaves the team: each one's health, points and state, what it ate and what was used from the bag;
   * and, if it was won, the EXP and the prize. False if that had been won before: then nothing more is given.
   */
  endBattle(ids: readonly string[], team: readonly Fighter[], used: Readonly<Bag>, reward: Reward | null, now: number): boolean {
    let won = reward !== null;
    sqliteDb.withTransactionSync(() => {
      for (const [item, amount] of Object.entries(used)) addItem(item, -amount);
      ids.forEach((id, i) => {
        const mine = this.pokemon(id);
        if (mine && team[i]) change(id, { ...conditionOf(team[i]), item: itemAfter(mine.item, team[i]) });
      });
      if (!reward) return;
      const { prize, foes, money } = reward;
      if (prize.kind === 'trainer') {
        won = db.update(challenges).set({ beatenAt: now }).where(and(eq(challenges.id, prize.id), isNull(challenges.beatenAt))).run().changes > 0;
      } else if (prize.kind === 'gym') {
        won = db
          .update(gyms)
          .set({ beatenAt: now })
          .where(and(eq(gyms.cityId, prize.cityId), eq(gyms.leader, prize.leader), isNull(gyms.beatenAt)))
          .run().changes > 0;
      } else {
        const { species, level, shiny, place, personality } = prize;
        const isNew = !this.caught().has(species);
        won = isNew && store({ species, level, at: now, place, shiny, personality }) !== null;
        if (won) db.insert(encounters).values({ id: uuid(), at: now, species, level, caught: true, isNew, place, item: null, shiny }).run();
      }
      if (!won) return;
      const exp = expFor(foes);
      const holding = ids.map((id) => this.pokemon(id));
      for (const mine of holding) if (mine) change(mine.id, { exp: addExp(mine.species, mine.exp, exp * (mine.item === 'lucky-egg' ? LUCKY_EGG : 1)) });
      this.pay(money * (holding.some((mine) => mine?.item === 'amulet-coin') ? 2 : 1));
    });
    notifyChanged();
    return won;
  },

  // --- Items and money

  bag: (): Bag => Object.fromEntries(db.select().from(items).all().filter(({ count: n }) => n > 0).map(({ item, count: n }) => [item, n])),

  badges: (): number => db.select({ n: count() }).from(gyms).where(isNotNull(gyms.beatenAt)).get()?.n ?? 0,

  /** Adds money, or takes it. */
  pay(amount: number): void {
    saveProfile({ money: Math.max(0, this.profile().money + Math.round(amount)) });
  },

  /** False without enough money. */
  buy(item: string, amount: number): boolean {
    const price = (itemOf(item)?.price ?? 0) * amount;
    if (price <= 0 || price > this.profile().money) return false;
    sqliteDb.withTransactionSync(() => {
      this.pay(-price);
      addItem(item, amount);
    });
    notifyChanged();
    return true;
  },

  sell(item: string, amount: number): boolean {
    const known = itemOf(item);
    if (!known || amount <= 0 || (this.bag()[item] ?? 0) < amount) return false;
    sqliteDb.withTransactionSync(() => {
      addItem(item, -amount);
      this.pay(sellPrice(known) * amount);
    });
    notifyChanged();
    return true;
  },

  /** Uses something from the bag on a Pokémon. False if it would do nothing: then it is not spent. */
  useItem(id: string, item: string, slot?: number): boolean {
    const mine = this.pokemon(id);
    const remedy = itemOf(item)?.remedy;
    if (!mine || !remedy || !this.bag()[item]) return false;
    const level = levelOf(mine.species, mine.exp);
    let changes: Partial<OwnedPokemon>;
    if (remedy.level) {
      if (level >= MAX_LEVEL) return false;
      changes = { exp: expForLevel(mine.species, level + 1) };
    } else {
      const after = treat(fighterOf(mine), remedy, slot);
      if (!after) return false;
      changes = conditionOf(after);
    }
    sqliteDb.withTransactionSync(() => {
      addItem(item, -1);
      change(id, changes);
    });
    notifyChanged();
    return true;
  },

  /** Gives it something to carry, or nothing; what it had goes back to the bag. */
  hold(id: string, item: string | null): boolean {
    const mine = this.pokemon(id);
    const known = item === null ? undefined : itemOf(item);
    if (!mine || mine.item === item || (item !== null && (!known || !canHold(known) || !this.bag()[item]))) return false;
    sqliteDb.withTransactionSync(() => {
      if (mine.item) addItem(mine.item, 1);
      if (item) addItem(item, -1);
      change(id, { item });
    });
    notifyChanged();
    return true;
  },

  /** Puts an attack in one of its four places. A machine is spent, except the hidden ones. */
  learn(id: string, attack: number, place: number, machine: number | null): boolean {
    const mine = this.pokemon(id);
    if (!mine) return false;
    const slots = attacksOf(mine);
    if (slots.some((slot) => slot.move === attack)) return false;
    const key = `machine-${machine}`;
    if (machine !== null && (MACHINES.get(machine) !== attack || !canLearn(mine.species, machine) || !this.bag()[key])) return false;
    sqliteDb.withTransactionSync(() => {
      if (machine !== null && machine <= 100) addItem(key, -1);
      change(id, { moves: withAttack(slots, attack, place).map((slot) => [slot.move, slot.pp]), choseMoves: true });
    });
    notifyChanged();
    return true;
  },

  /** Two of its attacks change places. It goes on learning by itself if nobody chose them. */
  swapAttacks(id: string, one: number, other: number): void {
    const mine = this.pokemon(id);
    if (!mine) return;
    const slots = attacksOf(mine);
    if (!slots[one] || !slots[other] || one === other) return;
    [slots[one], slots[other]] = [slots[other], slots[one]];
    change(id, { moves: slots.map((slot) => [slot.move, slot.pp]) });
    notifyChanged();
  },

  /** A Pokémon Centre: everyone as new. */
  healAll(): void {
    sqliteDb.withTransactionSync(() => this.improve(healed));
    notifyChanged();
  },

  /** Changes the condition of everyone who is not well. */
  improve(how: (one: Fighter) => Fighter): void {
    // Whoever never fought has nothing to recover from.
    for (const mine of this.owned().filter(({ moves, hp, status }) => moves !== null || hp !== null || status !== null)) {
      const one = fighterOf(mine);
      if (isHurt(one)) change(mine.id, conditionOf(how(one)));
    }
  },

  // --- Evolution

  /** Evolves a Pokémon if it can right now, spending the stone. False when it cannot. */
  evolve(id: string, into: number, now: number): boolean {
    const mine = this.pokemon(id);
    const option = mine && evolutionOptions(mine.species, levelOf(mine.species, mine.exp), this.bag()).find((o) => o.species === into && o.ready);
    if (!mine || !option) return false;
    sqliteDb.withTransactionSync(() => {
      if (option.stone) addItem(option.stone, -1);
      const level = levelOf(mine.species, mine.exp);
      const alone = this.owned().filter(({ box, slot }) => box === mine.box && slot === mine.slot).length === 1;
      const alike = db.select({ id: pokemon.id }).from(pokemon).where(and(eq(pokemon.species, into), eq(pokemon.shiny, mine.shiny))).get();
      const place = alone && !alike ? {} : (placeFor(into, mine.shiny) ?? {});
      change(id, { species: into, ...place });
      register(into, true, now);
      const shell = leftBehindBy(mine.species);
      if (shell !== null) store({ species: shell, level, exp: expForLevel(shell, level), at: now, place: mine.place, shiny: mine.shiny });
    });
    notifyChanged();
    return true;
  },

  // --- Pokédex

  dex: (): Map<number, DexEntry> =>
    new Map(db.select().from(dexEntries).all().map(({ species, caughtAt }) => [species, { species, caught: caughtAt !== null }])),

  caught: (): Set<number> =>
    new Set(db.select({ species: dexEntries.species }).from(dexEntries).where(isNotNull(dexEntries.caughtAt)).all().map(({ species }) => species)),

  // --- Walking

  encounters: (limit: number): Encounter[] => db.select().from(encounters).orderBy(desc(encounters.at)).limit(limit).all(),

  stepsOn: (day: string): number => db.select().from(dailySteps).where(eq(dailySteps.day, day)).get()?.steps ?? 0,

  totalSteps: (): number => db.select({ total: sql<number>`COALESCE(SUM(${dailySteps.steps}), 0)` }).from(dailySteps).get()?.total ?? 0,

  /** Adds what the step service gathered. A batch that was already added is skipped, so asking twice is safe. */
  applyBatch(batch: WalkBatch, now: number): boolean {
    if (isKnownBatch(batch.id)) return false;
    sqliteDb.withTransactionSync(() => {
      db.insert(walkBatches).values({ id: batch.id, appliedAt: now }).run();
      for (const [day, steps] of Object.entries(batch.days)) {
        db.insert(dailySteps).values({ day, steps }).onConflictDoUpdate({ target: dailySteps.day, set: { steps: sql`${dailySteps.steps} + ${steps}` } }).run();
      }
      const partner = batch.partnerId ? this.pokemon(batch.partnerId) : null;
      if (partner) change(partner.id, { exp: addExp(partner.species, partner.exp, batch.steps) });
      const { money, rest } = this.profile();
      const times = Math.floor((rest + batch.steps) / REST_STEPS);
      if (times > 0) this.improve((one) => rested(one, times));
      saveProfile({ money: money + Math.round(batch.steps * PAY_PER_STEP), rest: (rest + batch.steps) % REST_STEPS });
      if (batch.cityId) {
        for (const { q, r, at } of batch.visited) {
          const { changes } = db.update(cells)
            .set({ visitedAt: at })
            .where(and(eq(cells.cityId, batch.cityId), eq(cells.q, q), eq(cells.r, r), isNull(cells.visitedAt)))
            .run();
          // Most steps are taken where the user had already been, and then the city is the same.
          if (changes > 0) forgetCells(batch.cityId);
        }
      }
      for (const met of batch.encounters) {
        // A batch from before there were shiny ones does not say.
        db.insert(encounters).values({ ...met, shiny: met.shiny ?? false }).onConflictDoNothing().run();
        if (met.caught) store({ species: met.species, level: met.level, at: met.at, place: met.place, shiny: met.shiny ?? false });
        else register(met.species, false, met.at);
        // Stones used to come with a Pokémon.
        if (met.item) addItem(met.item, 1);
      }
      for (const { item } of batch.loot ?? []) if (itemOf(item)) addItem(item, 1);
      for (const { terrain, ...trainer } of batch.trainers ?? []) {
        db.insert(challenges).values({ ...trainer, terrain: TERRAINS[terrain] }).onConflictDoNothing().run();
      }
    });
    notifyChanged();
    return true;
  },

  /** Adds the EXP of a workout. A gift that was already added is skipped. */
  applyGift({ id, pokemonId, exp }: Gift, now: number): boolean {
    const batch = `gift:${id}`;
    if (isKnownBatch(batch)) return false;
    sqliteDb.withTransactionSync(() => {
      db.insert(walkBatches).values({ id: batch, appliedAt: now }).run();
      const mine = this.pokemon(pokemonId);
      if (mine) change(mine.id, { exp: addExp(mine.species, mine.exp, exp) });
    });
    notifyChanged();
    return true;
  },
};
