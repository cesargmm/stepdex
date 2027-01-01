import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/** The tables as Drizzle reads them; migrations.ts creates them. Instants are epoch ms, days are YYYY-MM-DD. */
export const appSettings = sqliteTable('app_settings', {
  id: text('id').primaryKey(),
  theme: text('theme').notNull().default('system'),
  /** Null follows the phone. */
  language: text('language'),
  spriteMode: integer('sprite_mode').notNull().default(3),
  /** The user's character (avatars.ts). Null until it is chosen. */
  avatar: text('avatar'),
});

export const profile = sqliteTable('profile', {
  id: text('id').primaryKey(),
  partnerId: text('partner_id'),
  cityId: text('city_id'),
  startedAt: integer('started_at'),
  money: integer('money').notNull().default(3000),
  /** Steps since the last time walking made everyone better. */
  rest: integer('rest').notNull().default(0),
  /** Of the Battle Tower: points to spend, wins in a row, and the most there have been. */
  towerPoints: integer('tower_points').notNull().default(0),
  towerStreak: integer('tower_streak').notNull().default(0),
  towerBest: integer('tower_best').notNull().default(0),
});

export const cities = sqliteTable('cities', {
  id: text('id').primaryKey(),
  osmId: integer('osm_id').notNull(),
  name: text('name').notNull(),
  region: text('region').notNull().default(''),
  lat: real('lat').notNull(),
  lon: real('lon').notNull(),
  createdAt: integer('created_at').notNull(),
  /** Which way of making maps it comes from (MAP_VERSION in buildCity.ts). */
  mapVersion: integer('map_version').notNull().default(1),
});

const cityId = () => text('city_id').notNull().references(() => cities.id, { onDelete: 'cascade' });

export const zones = sqliteTable(
  'zones',
  { cityId: cityId(), zone: integer('zone').notNull(), name: text('name').notNull() },
  (t) => [primaryKey({ columns: [t.cityId, t.zone] })],
);

export const cells = sqliteTable(
  'cells',
  {
    cityId: cityId(),
    q: integer('q').notNull(),
    r: integer('r').notNull(),
    zone: integer('zone').notNull(),
    terrain: text('terrain').notNull(),
    visitedAt: integer('visited_at'),
    /** The user says nobody can walk there: the zone is complete without it. */
    closed: integer('closed', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.cityId, t.q, t.r] })],
);

/** Where each legendary waits. */
export const landmarks = sqliteTable(
  'landmarks',
  {
    cityId: cityId(),
    species: integer('species').notNull(),
    name: text('name').notNull(),
    q: integer('q').notNull(),
    r: integer('r').notNull(),
    zone: integer('zone').notNull(),
  },
  (t) => [primaryKey({ columns: [t.cityId, t.species] })],
);

export const gyms = sqliteTable(
  'gyms',
  {
    cityId: cityId(),
    /** Key of gyms.ts. */
    leader: text('leader').notNull(),
    q: integer('q').notNull(),
    r: integer('r').notNull(),
    zone: integer('zone').notNull(),
    beatenAt: integer('beaten_at'),
  },
  (t) => [primaryKey({ columns: [t.cityId, t.leader] })],
);

/** Which line can appear on which terrain of which zone. */
export const habitats = sqliteTable(
  'habitats',
  { cityId: cityId(), zone: integer('zone').notNull(), terrain: text('terrain').notNull(), species: integer('species').notNull() },
  (t) => [primaryKey({ columns: [t.cityId, t.zone, t.terrain, t.species] })],
);

export const pokemon = sqliteTable(
  'pokemon',
  {
    id: text('id').primaryKey(),
    species: integer('species').notNull(),
    exp: integer('exp').notNull(),
    caughtAt: integer('caught_at').notNull(),
    /** What it was when it was caught. */
    caughtSpecies: integer('caught_species').notNull(),
    caughtLevel: integer('caught_level').notNull(),
    place: text('place').notNull().default(''),
    box: integer('box').notNull(),
    /** The equal ones share it. */
    slot: integer('slot').notNull(),
    shiny: integer('shiny', { mode: 'boolean' }).notNull().default(false),
    personality: integer('personality').notNull().default(0),
    /** [[attack, points left], ...]. */
    moves: text('moves', { mode: 'json' }).$type<[number, number][]>(),
    choseMoves: integer('chose_moves', { mode: 'boolean' }).notNull().default(false),
    /** Null: all of it. */
    hp: integer('hp'),
    status: text('status'),
    item: text('item'),
  },
  (t) => [index('idx_pokemon_place').on(t.box, t.slot)],
);

export const boxes = sqliteTable('boxes', {
  box: integer('box').primaryKey(),
  /** Null shows "Box N" in the app's language. */
  name: text('name'),
  wallpaper: text('wallpaper').notNull(),
});

export const dexEntries = sqliteTable('dex_entries', {
  species: integer('species').primaryKey(),
  seenAt: integer('seen_at').notNull(),
  caughtAt: integer('caught_at'),
});

export const encounters = sqliteTable(
  'encounters',
  {
    id: text('id').primaryKey(),
    at: integer('at').notNull(),
    species: integer('species').notNull(),
    level: integer('level').notNull(),
    caught: integer('caught', { mode: 'boolean' }).notNull(),
    /** The first of its species. */
    isNew: integer('is_new', { mode: 'boolean' }).notNull(),
    place: text('place').notNull().default(''),
    /** A stone found along with it. */
    item: text('item'),
    shiny: integer('shiny', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [index('idx_encounters_at').on(t.at)],
);

/** Who fights, in order. */
export const team = sqliteTable('team', { slot: integer('slot').primaryKey(), pokemonId: text('pokemon_id').notNull() });

/** Trainers met while walking. They wait until they are beaten; `seed` is all there is of their team (trainers.ts). */
export const challenges = sqliteTable(
  'challenges',
  {
    id: text('id').primaryKey(),
    at: integer('at').notNull(),
    place: text('place').notNull(),
    terrain: text('terrain').notNull(),
    seed: integer('seed').notNull(),
    low: integer('low').notNull(),
    high: integer('high').notNull(),
    beatenAt: integer('beaten_at'),
  },
  (t) => [index('idx_challenges_at').on(t.at)],
);

export const items = sqliteTable('items', { item: text('item').primaryKey(), count: integer('count').notNull() });

/** The user's secret bases. */
export const bases = sqliteTable(
  'bases',
  {
    id: text('id').primaryKey(),
    cityId: cityId(),
    q: integer('q').notNull(),
    r: integer('r').notNull(),
    /** Key of rooms.json. */
    room: text('room').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [uniqueIndex('idx_bases_cell').on(t.cityId, t.q, t.r)],
);

/** What each base has, and where. */
export const placed = sqliteTable(
  'placed',
  {
    id: text('id').primaryKey(),
    baseId: text('base_id').notNull().references(() => bases.id, { onDelete: 'cascade' }),
    /** Key of decorations.json. */
    decoration: text('decoration').notNull(),
    x: integer('x').notNull(),
    y: integer('y').notNull(),
  },
  (t) => [index('idx_placed_base').on(t.baseId)],
);

/** All the decorations the user has, those placed too: a base that goes gives them back by itself. */
export const decorations = sqliteTable('decorations', { decoration: text('decoration').primaryKey(), count: integer('count').notNull() });

export const dailySteps = sqliteTable('daily_steps', { day: text('day').primaryKey(), steps: integer('steps').notNull() });

/** Batches of the step service, and EXP from TrainDex, already added, so none counts twice. */
export const walkBatches = sqliteTable('walk_batches', { id: text('id').primaryKey(), appliedAt: integer('applied_at').notNull() });
