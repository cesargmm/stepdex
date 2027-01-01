/**
 * The database's history, as plain SQL: entry N takes it from version N to N + 1 (SQLite's
 * user_version). Once a version is on a phone its entry never changes; add a new one instead.
 */
export const MIGRATIONS: readonly string[] = [
  // 1: first version with a game.
  `
CREATE TABLE app_settings (
  id TEXT PRIMARY KEY NOT NULL,
  theme TEXT NOT NULL DEFAULT 'system',
  language TEXT,
  sprite_mode INTEGER NOT NULL DEFAULT 3
);

CREATE TABLE profile (
  id TEXT PRIMARY KEY NOT NULL,
  partner_id TEXT,
  city_id TEXT,
  started_at INTEGER
);

CREATE TABLE cities (
  id TEXT PRIMARY KEY NOT NULL,
  osm_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE zones (
  city_id TEXT NOT NULL REFERENCES cities (id) ON DELETE CASCADE,
  zone INTEGER NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (city_id, zone)
);

CREATE TABLE cells (
  city_id TEXT NOT NULL REFERENCES cities (id) ON DELETE CASCADE,
  q INTEGER NOT NULL,
  r INTEGER NOT NULL,
  zone INTEGER NOT NULL,
  terrain TEXT NOT NULL,
  visited_at INTEGER,
  PRIMARY KEY (city_id, q, r)
);

CREATE TABLE landmarks (
  city_id TEXT NOT NULL REFERENCES cities (id) ON DELETE CASCADE,
  species INTEGER NOT NULL,
  name TEXT NOT NULL,
  q INTEGER NOT NULL,
  r INTEGER NOT NULL,
  zone INTEGER NOT NULL,
  unlock_share REAL NOT NULL,
  PRIMARY KEY (city_id, species)
);

CREATE TABLE habitats (
  city_id TEXT NOT NULL REFERENCES cities (id) ON DELETE CASCADE,
  zone INTEGER NOT NULL,
  terrain TEXT NOT NULL,
  species INTEGER NOT NULL,
  PRIMARY KEY (city_id, zone, terrain, species)
);

CREATE TABLE pokemon (
  id TEXT PRIMARY KEY NOT NULL,
  species INTEGER NOT NULL,
  exp INTEGER NOT NULL,
  caught_at INTEGER NOT NULL,
  caught_species INTEGER NOT NULL,
  caught_level INTEGER NOT NULL,
  place TEXT NOT NULL DEFAULT '',
  box INTEGER NOT NULL,
  slot INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_pokemon_slot ON pokemon (box, slot);

CREATE TABLE boxes (
  box INTEGER PRIMARY KEY NOT NULL,
  name TEXT,
  wallpaper TEXT NOT NULL
);

CREATE TABLE dex_entries (
  species INTEGER PRIMARY KEY NOT NULL,
  seen_at INTEGER NOT NULL,
  caught_at INTEGER
);

CREATE TABLE encounters (
  id TEXT PRIMARY KEY NOT NULL,
  at INTEGER NOT NULL,
  species INTEGER NOT NULL,
  level INTEGER NOT NULL,
  caught INTEGER NOT NULL,
  is_new INTEGER NOT NULL,
  place TEXT NOT NULL DEFAULT '',
  item TEXT
);
CREATE INDEX idx_encounters_at ON encounters (at);

CREATE TABLE items (
  item TEXT PRIMARY KEY NOT NULL,
  count INTEGER NOT NULL
);

CREATE TABLE daily_steps (
  day TEXT PRIMARY KEY NOT NULL,
  steps INTEGER NOT NULL
);

CREATE TABLE walk_batches (
  id TEXT PRIMARY KEY NOT NULL,
  applied_at INTEGER NOT NULL
);
`,
  // 2: battles, gyms, shiny Pokémon, and maps whose zones can be completed.
  `
ALTER TABLE cities ADD COLUMN map_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE cells ADD COLUMN closed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE landmarks DROP COLUMN unlock_share;
ALTER TABLE pokemon ADD COLUMN shiny INTEGER NOT NULL DEFAULT 0;
ALTER TABLE encounters ADD COLUMN shiny INTEGER NOT NULL DEFAULT 0;

CREATE TABLE gyms (
  city_id TEXT NOT NULL REFERENCES cities (id) ON DELETE CASCADE,
  leader TEXT NOT NULL,
  q INTEGER NOT NULL,
  r INTEGER NOT NULL,
  zone INTEGER NOT NULL,
  beaten_at INTEGER,
  PRIMARY KEY (city_id, leader)
);

CREATE TABLE team (
  slot INTEGER PRIMARY KEY NOT NULL,
  pokemon_id TEXT NOT NULL
);

CREATE TABLE challenges (
  id TEXT PRIMARY KEY NOT NULL,
  at INTEGER NOT NULL,
  place TEXT NOT NULL,
  terrain TEXT NOT NULL,
  seed INTEGER NOT NULL,
  low INTEGER NOT NULL,
  high INTEGER NOT NULL,
  beaten_at INTEGER
);
CREATE INDEX idx_challenges_at ON challenges (at);
`,
  // 3: health and attacks that last between battles, money, items to carry, and equal Pokémon in one slot. upgrades.ts does the rest.
  `
ALTER TABLE profile ADD COLUMN money INTEGER NOT NULL DEFAULT 3000;
ALTER TABLE profile ADD COLUMN rest INTEGER NOT NULL DEFAULT 0;
ALTER TABLE pokemon ADD COLUMN personality INTEGER NOT NULL DEFAULT 0;
ALTER TABLE pokemon ADD COLUMN moves TEXT;
ALTER TABLE pokemon ADD COLUMN chose_moves INTEGER NOT NULL DEFAULT 0;
ALTER TABLE pokemon ADD COLUMN hp INTEGER;
ALTER TABLE pokemon ADD COLUMN status TEXT;
ALTER TABLE pokemon ADD COLUMN item TEXT;
DROP INDEX idx_pokemon_slot;
CREATE INDEX idx_pokemon_place ON pokemon (box, slot);
`,
  // 4: the user's character.
  `
ALTER TABLE app_settings ADD COLUMN avatar TEXT;
`,
  // 5: secret bases, what goes in them, and the Battle Tower.
  `
ALTER TABLE profile ADD COLUMN tower_points INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profile ADD COLUMN tower_streak INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profile ADD COLUMN tower_best INTEGER NOT NULL DEFAULT 0;

CREATE TABLE bases (
  id TEXT PRIMARY KEY NOT NULL,
  city_id TEXT NOT NULL REFERENCES cities (id) ON DELETE CASCADE,
  q INTEGER NOT NULL,
  r INTEGER NOT NULL,
  room TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_bases_cell ON bases (city_id, q, r);

CREATE TABLE placed (
  id TEXT PRIMARY KEY NOT NULL,
  base_id TEXT NOT NULL REFERENCES bases (id) ON DELETE CASCADE,
  decoration TEXT NOT NULL,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL
);
CREATE INDEX idx_placed_base ON placed (base_id);

CREATE TABLE decorations (
  decoration TEXT PRIMARY KEY NOT NULL,
  count INTEGER NOT NULL
);
`,
];
