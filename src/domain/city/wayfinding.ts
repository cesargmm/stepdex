import { Cell, cellCentre, Point } from './hexGrid';
import { MapCell, stateOf } from './mapFeatures';

export interface Way {
  metres: number;
  /** Clockwise from the north, 0–360. */
  bearing: number;
}

/** The straight line from a point to the middle of a cell. */
export function wayTo(from: Point, to: Cell): Way {
  const { x, y } = cellCentre(to);
  const [dx, dy] = [x - from.x, y - from.y];
  return { metres: Math.hypot(dx, dy), bearing: ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360 };
}

/** The nearest cell still to be explored, within one zone if it is given. */
export function nearestToDo(from: Point, cells: readonly MapCell[], zone?: number): MapCell | null {
  let best: MapCell | null = null;
  let distance = Infinity;
  for (const cell of cells) {
    if (stateOf(cell) !== 'todo' || (zone !== undefined && cell.zone !== zone)) continue;
    const { metres } = wayTo(from, cell);
    if (metres < distance) [best, distance] = [cell, metres];
  }
  return best;
}
