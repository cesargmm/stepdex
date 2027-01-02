import { and, asc, count, eq, isNotNull, or } from 'drizzle-orm';

import { forgetCells, knownCells, KnownCells } from '@/data/cellsCache';
import { notifyChanged } from '@/data/changes';
import { db, sqliteDb } from '@/data/db/client';
import { cells, cities, gyms, habitats, landmarks, zones } from '@/data/db/schema';
import { CityMap, MAP_VERSION } from '@/domain/city/buildCity';
import type { Habitat } from '@/domain/city/habitats';
import { Cell, cellKey, LatLon } from '@/domain/city/hexGrid';
import { centresOf, towerOf } from '@/domain/city/services';
import { relocate } from '@/domain/city/relocate';
import type { Terrain } from '@/domain/city/terrain';
import { uuid } from '@/utils/uuid';

import { gameRepository } from './GameRepository';

export interface City extends LatLon {
  id: string;
  osmId: number;
  name: string;
  region: string;
  mapVersion: number;
}
export interface Zone {
  zone: number;
  name: string;
  cells: number;
  visited: number;
  /** 0–1, without the closed cells. Exactly 1 when nothing is left. */
  explored: number;
}
export interface StoredCell {
  q: number;
  r: number;
  zone: number;
  terrain: Terrain;
  visitedAt: number | null;
  closed: boolean;
}
export interface Landmark {
  species: number;
  name: string;
  q: number;
  r: number;
  zone: number;
}
export interface Gym {
  leader: string;
  q: number;
  r: number;
  zone: number;
  beatenAt: number | null;
}

/** SQLite takes a limited number of values per statement. */
const ROWS_PER_INSERT = 100;
/** The cells that count: a closed one only if it was walked after all. */
const OPEN = or(eq(cells.closed, false), isNotNull(cells.visitedAt));

function inChunks<T>(rows: readonly T[], insert: (chunk: T[]) => void): void {
  for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) insert(rows.slice(i, i + ROWS_PER_INSERT));
}

/** Writes on a city. What was known of it is no longer true, also if it was left half-way. */
function write(cityId: string, run: () => void): void {
  try {
    sqliteDb.withTransactionSync(run);
  } finally {
    forgetCells(cityId);
  }
}

const known = (cityId: string): KnownCells =>
  knownCells(
    cityId,
    () =>
      db
        .select({ q: cells.q, r: cells.r, zone: cells.zone, terrain: cells.terrain, visitedAt: cells.visitedAt, closed: cells.closed })
        .from(cells)
        .where(eq(cells.cityId, cityId))
        .all() as StoredCell[],
  );

export const cityRepository = {
  list: (): City[] => db.select().from(cities).orderBy(asc(cities.createdAt)).all(),

  active(): City | null {
    const { cityId } = gameRepository.profile();
    return cityId ? (db.select().from(cities).where(eq(cities.id, cityId)).get() ?? null) : null;
  },

  /** Saves a city and makes it the active one. One already here gets the new map and keeps what was explored. */
  add(place: LatLon & { osmId: number; name: string; region: string }, map: CityMap, now: number): string {
    const old = db.select({ id: cities.id }).from(cities).where(eq(cities.osmId, place.osmId)).get();
    const id = old?.id ?? uuid();
    write(id, () => {
      const before = new Map(this.cells(id).map((cell) => [cellKey(cell.q, cell.r), cell]));
      const beaten = new Map(this.gyms(id).map(({ leader, beatenAt }) => [leader, beatenAt]));
      if (old) {
        for (const table of [cells, landmarks, gyms, habitats, zones]) db.delete(table).where(eq(table.cityId, id)).run();
        db.update(cities).set({ mapVersion: MAP_VERSION }).where(eq(cities.id, id)).run();
      }
      else {
        const { osmId, name, region, lat, lon } = place;
        db.insert(cities).values({ id, osmId, name, region, lat, lon, createdAt: now, mapVersion: MAP_VERSION }).run();
      }
      inChunks(map.zones, (chunk) => db.insert(zones).values(chunk.map((zone) => ({ cityId: id, zone: map.zones.indexOf(zone), name: zone.name }))).run());
      inChunks(map.cells, (chunk) =>
        db
          .insert(cells)
          .values(
            chunk.map((cell) => {
              const was = before.get(cellKey(cell.q, cell.r));
              return { cityId: id, ...cell, visitedAt: was?.visitedAt ?? null, closed: was?.closed ?? false };
            }),
          )
          .run(),
      );
      inChunks(map.landmarks, (chunk) => db.insert(landmarks).values(chunk.map((landmark) => ({ cityId: id, ...landmark }))).run());
      inChunks(map.gyms, (chunk) => db.insert(gyms).values(chunk.map((gym) => ({ cityId: id, ...gym, beatenAt: beaten.get(gym.leader) ?? null }))).run());
      inChunks(map.habitats, (chunk) => db.insert(habitats).values(chunk.map((habitat) => ({ cityId: id, ...habitat }))).run());
      forgetCells(id);
      // The new map does not know what was marked on the old one.
      this.clearClosed(id);
    });
    gameRepository.setCity(id);
    return id;
  },

  remove(id: string): void {
    write(id, () => void db.delete(cities).where(eq(cities.id, id)).run());
    if (gameRepository.profile().cityId === id) gameRepository.setCity(this.list()[0]?.id ?? null);
    notifyChanged();
  },

  zones(cityId: string): Zone[] {
    const total = db.select({ zone: cells.zone, n: count(), visited: count(cells.visitedAt) }).from(cells).where(and(eq(cells.cityId, cityId), OPEN)).groupBy(cells.zone).all();
    const byZone = new Map(total.map((row) => [row.zone, row]));
    return db
      .select({ zone: zones.zone, name: zones.name })
      .from(zones)
      .where(eq(zones.cityId, cityId))
      .orderBy(asc(zones.zone))
      .all()
      .map((zone) => {
        const { n, visited } = byZone.get(zone.zone) ?? { n: 0, visited: 0 };
        return { ...zone, cells: n, visited, explored: n === 0 ? 0 : visited / n };
      });
  },

  /** All of a city's hexagons: the same list until one of them changes. */
  cells: (cityId: string): readonly StoredCell[] => known(cityId).cells,

  landmarks: (cityId: string): Landmark[] => db.select().from(landmarks).where(eq(landmarks.cityId, cityId)).orderBy(asc(landmarks.name)).all(),

  gyms: (cityId: string): Gym[] =>
    db.select({ leader: gyms.leader, q: gyms.q, r: gyms.r, zone: gyms.zone, beatenAt: gyms.beatenAt }).from(gyms).where(eq(gyms.cityId, cityId)).all(),

  /** Says that a cell cannot be walked, or that it can after all. Gives where its gym or legendary went, if it had one. */
  setClosed(cityId: string, { q, r }: Cell, closed: boolean): Cell | null {
    let moved: Cell | null = null;
    write(cityId, () => {
      db.update(cells).set({ closed }).where(and(eq(cells.cityId, cityId), eq(cells.q, q), eq(cells.r, r))).run();
      forgetCells(cityId);
      moved = this.clearClosed(cityId).find(({ from }) => from.q === q && from.r === r)?.to ?? null;
    });
    notifyChanged();
    return moved;
  },

  /** Takes gyms and legendaries off the cells that cannot be walked: nobody could reach them. */
  clearClosed(cityId: string): { from: Cell; to: Cell }[] {
    const moves = relocate([...this.gyms(cityId), ...this.landmarks(cityId)], this.cells(cityId), Math.random);
    for (const [place, { q, r, zone }] of moves) {
      if ('leader' in place) db.update(gyms).set({ q, r, zone }).where(and(eq(gyms.cityId, cityId), eq(gyms.leader, place.leader))).run();
      else db.update(landmarks).set({ q, r, zone }).where(and(eq(landmarks.cityId, cityId), eq(landmarks.species, place.species))).run();
    }
    forgetCells(cityId);
    return moves.map(([{ q, r }, to]) => ({ from: { q, r }, to: { q: to.q, r: to.r } }));
  },

  /** For games, and copies of them, from when marking a cell left everything where it was. */
  repair(): void {
    forgetCells();
    for (const { id } of this.list()) this.clearClosed(id);
  },

  /** Where the Battle Tower is. Nothing else is on its cell. */
  tower(city: City): StoredCell | null {
    const all = known(city.id);
    if (all.tower === undefined) all.tower = towerOf(all.cells, [...this.centres(city), ...this.gyms(city.id), ...this.landmarks(city.id)]);
    return all.tower;
  },

  /** Where its Pokémon Centres are. */
  centres({ id, osmId }: City): readonly StoredCell[] {
    const all = known(id);
    return (all.centres ??= centresOf(osmId, all.cells));
  },

  /** The zone a cell is in. Empty if a newer map has left it out. */
  zoneName: (cityId: string, { q, r }: Cell): string =>
    db
      .select({ name: zones.name })
      .from(cells)
      .innerJoin(zones, and(eq(zones.cityId, cells.cityId), eq(zones.zone, cells.zone)))
      .where(and(eq(cells.cityId, cityId), eq(cells.q, q), eq(cells.r, r)))
      .get()?.name ?? '',

  habitats: (cityId: string): Habitat[] =>
    db.select({ zone: habitats.zone, terrain: habitats.terrain, species: habitats.species }).from(habitats).where(eq(habitats.cityId, cityId)).all() as Habitat[],

  /** Share of a city that has been walked, 0–1. */
  explored(cityId: string): number {
    const total = db.select({ n: count() }).from(cells).where(and(eq(cells.cityId, cityId), OPEN)).get()?.n ?? 0;
    const visited = db.select({ n: count() }).from(cells).where(and(eq(cells.cityId, cityId), isNotNull(cells.visitedAt))).get()?.n ?? 0;
    return total === 0 ? 0 : visited / total;
  },
};
