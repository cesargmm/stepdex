import { WalkTracker } from '../../../modules/walk-tracker';
import { Gift, gameRepository } from '@/data/repositories/GameRepository';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon, WalkBatch } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import { useMomentStore } from '@/state/useMomentStore';

import { buildRoster } from './roster';
import { buildWorld } from './world';

/** What was last sent, so that the service only hears of what changed. */
let sent = '';
let sentRoster = '';

/** Tells the step service how the game stands. */
export function pushWorld(): void {
  if (!WalkTracker) return;
  const roster = JSON.stringify(buildRoster());
  if (roster !== sentRoster) WalkTracker.setRoster(roster);
  sentRoster = roster;
  const world = buildWorld();
  const json = world ? JSON.stringify(world) : '';
  if (!json || json === sent) return;
  WalkTracker.setWorld(json);
  sent = json;
}

function celebrate(before: OwnedPokemon | null): void {
  const after = gameRepository.partner();
  if (!before || !after || after.id !== before.id) return;
  const [from, to] = [before, after].map(({ species, exp, shiny }) => ({ species, shiny, name: speciesName(species), level: levelOf(species, exp) }));
  if (to.level > from.level) useMomentStore.getState().show({ kind: 'level', from, to });
}

/**
 * Brings what was walked into the database and sends back how the game stands now. The service
 * keeps each batch until it is confirmed and the database skips the ones it has, so stopping
 * half-way neither loses steps nor counts them twice.
 */
export function syncWalk(now: number = Date.now()): void {
  if (WalkTracker) {
    const before = gameRepository.partner();
    const batches = JSON.parse(WalkTracker.takeBatches()) as WalkBatch[];
    for (const batch of batches) gameRepository.applyBatch(batch, now);
    if (batches.length > 0) WalkTracker.confirmBatches(batches.map(({ id }) => id));
    const gifts = JSON.parse(WalkTracker.takeGifts()) as Gift[];
    for (const gift of gifts) gameRepository.applyGift(gift, now);
    celebrate(before);
    pushWorld();
    // Only once the list has the new EXP: TrainDex must never see less than it gave.
    if (gifts.length > 0) WalkTracker.confirmGifts(gifts.map(({ id }) => id));
    return;
  }
  pushWorld();
}

/** After the whole game changed (a restored backup, starting over): what the service holds is of the old one. */
export function resetWalk(): void {
  WalkTracker?.resetGame();
  sent = '';
  sentRoster = '';
  pushWorld();
}
