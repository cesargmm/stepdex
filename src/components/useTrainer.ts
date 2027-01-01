import type { WalkState } from '../../modules/walk-tracker';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { TrainerLevel, trainerLevel } from '@/domain/game/trainer';

/** The user's own level, with the steps the service has not handed over yet. */
export function useTrainer(state: WalkState | undefined): TrainerLevel & { steps: number } {
  const stored = useData(() => gameRepository.totalSteps(), []);
  const steps = stored + (state?.pendingSteps ?? 0);
  return { steps, ...trainerLevel(steps) };
}
