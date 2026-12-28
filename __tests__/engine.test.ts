import { blocked, bound, playTurn, startBattle, active, canSwitchTo, Action, Battle } from '@/domain/battle/battle';
import { allMoves } from '@/domain/battle/battledex';
import { fighter, newPersonality } from '@/domain/battle/fighter';
import { allItems } from '@/domain/game/items';
import { seededRandom } from '@/domain/random';

const HELD = allItems().filter(({ pocket }) => pocket === 'held').map(({ key }) => key);
const MOVES = allMoves().map(({ id }) => id).filter((id) => id !== 165);

/** Whatever the attacks, abilities and items, a battle never breaks. */
test('any battle can be played to its end', () => {
  const seen = new Set<number>();
  for (let seed = 1; seed <= 500; seed += 1) {
    const random = seededRandom(seed);
    const any = <T,>(of: readonly T[]) => of[Math.floor(random() * of.length)];
    const one = () =>
      fighter(1 + Math.floor(random() * 386), 5 + Math.floor(random() * 95), {
        personality: newPersonality(random), item: random() < 0.6 ? any(HELD) : null,
        moves: Array.from({ length: 4 }, () => any(MOVES)).filter((id, i, all) => all.indexOf(id) === i).map((move) => ({ move, pp: 1 + Math.floor(random() * 8) })),
      });
    const turn = startBattle([one(), one(), one()], [one(), one(), one()], random, 1);
    let battle: Battle = turn.battle;
    let turns = 0;
    while (!battle.winner && turns < 1_500) {
      turns += 1;
      const mine = active(battle, 'mine');
      const usable = mine.moves.filter((slot) => blocked(battle, 'mine', slot) === null);
      const others = [0, 1, 2].filter((i) => canSwitchTo(battle, i));
      const action: Action = battle.mustSwitch || (others.length > 0 && random() < 0.05) ? { kind: 'switch', to: any(others) } : { kind: 'attack', move: bound(battle, 'mine') ?? (usable.length ? any(usable).move : null) };
      const next = playTurn(battle, action, 0.7, random);
      expect(next.battle).not.toBe(battle);
      for (const frame of next.frames) {
        if (frame.move) seen.add(frame.move);
        if (/undefined|NaN/.test(frame.key)) throw new Error(frame.key);
      }
      battle = next.battle;
      for (const side of ['mine', 'foe'] as const) {
        for (const f of battle[side]) {
          if (!Number.isInteger(f.hp) || f.hp < 0 || f.hp > f.stats.hp || f.moves.some(({ pp }) => !(pp >= 0))) throw new Error(`seed ${seed}: ${JSON.stringify(f)}`);
        }
      }
    }
    if (!battle.winner) throw new Error(`seed ${seed} never ends`);
  }
  expect(seen.size).toBeGreaterThan(300);
});
