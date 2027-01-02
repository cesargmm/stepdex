import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmText } from '@/components/emerald/EmText';
import { MonSlot, Piece, TypeTag } from '@/components/emerald/kit';
import { ItemRow } from '@/components/ItemRow';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Sheet } from '@/components/ui/Sheet';
import { useAvatar } from '@/components/useAvatar';
import { useBattleTexts } from '@/components/useBattleTexts';
import { useItemTexts } from '@/components/useItemTexts';
import { baseRepository, TowerPrize } from '@/data/repositories/BaseRepository';
import { cityRepository } from '@/data/repositories/CityRepository';
import { Bag, gameRepository, Prize, Reward } from '@/data/repositories/GameRepository';
import {
  Action, active, Battle, blocked, bound, canSwitchTo, canUse, expFor, Frame, heldBy, hint, payFor, playTurn, startBattle, View as BattleView, viewOf,
} from '@/domain/battle/battle';
import { move } from '@/domain/battle/battledex';
import { decorationOf } from '@/domain/base/decorations';
import { avatarName, bagOf } from '@/domain/avatars';
import { FIELD_OF, Field } from '@/domain/battle/fields';
import { Fighter, learntBy, MoveSlot } from '@/domain/battle/fighter';
import { leaderName, leaderOf } from '@/domain/battle/gyms';
import { gymOpponent, legendaryOpponent, Opponent, trainerOpponent } from '@/domain/battle/opponent';
import { towerOpponent } from '@/domain/battle/tower';
import { cellKey } from '@/domain/city/hexGrid';
import { fighterOf, healed, lessonsFor } from '@/domain/game/condition';
import { itemOf } from '@/domain/game/items';
import { levelOf, levelProgress } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import type { BattleTarget, RootStackParamList } from '@/navigation/types';
import { formatNumber } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';
import { formatMoney } from '@/utils/format';

import { Scene, useSceneWidth } from './Scene';

/** How long each thing that happens stays on screen; a tap goes on at once. */
const TELL_MS = 1_100;
const HIT_MS = 650;

interface Setup {
  opponent: Opponent;
  /** The trainer's picture and name; none for a legendary. */
  rival: { sprite: string; name: string } | null;
  field: Field;
  mine: OwnedPokemon[];
  bag: Bag;
  /** What winning gives, with the rival as it was that time. Null in the Battle Tower: everyone fights as new, without the bag, and is left as it was. */
  prize: ((opponent: Opponent) => Prize) | null;
}

/** Everything about a battle, or null if it is not possible (any more). */
function prepare(target: BattleTarget, language: 'es' | 'en', className: (look: string) => string): Setup | null {
  const [mine, bag] = [gameRepository.team(), gameRepository.bag()];
  const city = cityRepository.active();
  if (target.kind === 'trainer') {
    const challenge = gameRepository.challenges().find(({ id }) => id === target.id);
    if (!challenge) return null;
    const opponent = trainerOpponent(challenge);
    return { opponent, field: FIELD_OF[challenge.terrain], mine, bag, rival: { sprite: opponent.look, name: className(opponent.look) }, prize: () => ({ kind: 'trainer', id: target.id }) };
  }
  if (!city) return null;
  if (target.kind === 'tower') {
    const opponent = towerOpponent(baseRepository.tower().streak, mine.map(({ species, exp }) => levelOf(species, exp)), Math.random);
    return { opponent, field: 'building', mine, bag: {}, rival: { sprite: opponent.look, name: avatarName(opponent.look, language) }, prize: null };
  }
  if (target.kind === 'gym') {
    const gym = cityRepository.gyms(city.id).find(({ leader, beatenAt }) => leader === target.leader && beatenAt === null);
    const [leader, opponent] = [leaderOf(target.leader), gymOpponent(target.leader)];
    const found = gym && cityRepository.cells(city.id).some(({ q, r, visitedAt }) => visitedAt !== null && cellKey(q, r) === cellKey(gym.q, gym.r));
    if (!found || !leader || !opponent) return null;
    return { opponent, field: 'gym', mine, bag, rival: { sprite: target.leader, name: leaderName(leader, language) }, prize: () => ({ kind: 'gym', cityId: city.id, leader: target.leader }) };
  }
  const landmark = cityRepository.landmarks(city.id).find(({ species }) => species === target.species);
  const zone = landmark && cityRepository.zones(city.id).find((one) => one.zone === landmark.zone);
  if (!landmark || zone?.explored !== 1 || gameRepository.caught().has(target.species)) return null;
  return {
    opponent: legendaryOpponent(target.species, Math.random),
    field: FIELD_OF[cityRepository.cells(city.id).find(({ q, r }) => q === landmark.q && r === landmark.r)?.terrain ?? 'cemetery'],
    mine,
    bag,
    rival: null,
    prize: ({ team: [{ species, level, shiny }], personality = 0 }) => ({ kind: 'legendary', species, level, shiny, personality, place: `${landmark.name}, ${city.name}` }),
  };
}

/** One battle, from the first attack to the prize. Leaving it loses the battle, with the damage done. */
export function BattleScreen() {
  const { colors, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const target = useRoute<RouteProp<RootStackParamList, 'Battle'>>().params;
  // Kept as it was at the start: winning takes the trainer off the list.
  const start = () => prepare(target, i18n.language === 'es' ? 'es' : 'en', (look) => t(`trainer.class.${look}`));
  const [setup, setSetup] = useState(start);
  const [round, setRound] = useState(0);

  const tired = setup !== null && setup.prize !== null && setup.mine.every(({ hp }) => hp === 0);
  if (!setup || setup.mine.length === 0 || tired) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title={t('tabs.battles')} onBack={navigation.goBack} />
        <AppText style={{ padding: spacing.lg }}>{t(tired ? 'battle.tired' : 'battle.gone')}</AppText>
      </View>
    );
  }
  const opponent = target.kind === 'legendary' && round > 0 ? null : setup.opponent;
  return (
    <Fight
      key={round} setup={setup} first={opponent} species={target.kind === 'legendary' ? target.species : null}
      onRestart={() => {
        // In the tower someone else comes each time.
        if (target.kind === 'tower') setSetup(start());
        setRound(round + 1);
      }}
    />
  );
}

interface FightProps {
  setup: Setup;
  /** Null to draw the legendary again. */
  first: Opponent | null;
  species: number | null;
  onRestart: () => void;
}
interface Result {
  exp: number;
  money: number;
  /** `lessons`: how many attacks it could learn with its new level. */
  grown: { id: string; name: string; level: number; lessons: number }[];
  caught: boolean;
  tower: TowerPrize | null;
}
const BOTH = ['mine', 'foe'] as const;
type Intro = 'rival' | 'foe' | 'mine';
type Asking = 'fight' | 'switch' | 'bag' | { item: string } | null;

function Fight({ setup, first, species, onRestart }: FightProps) {
  const { colors, radius, spacing } = useTheme();
  const { t } = useTranslation();
  const width = useSceneWidth();
  const avatar = useAvatar();
  const items = useItemTexts();
  const sentence = useBattleTexts();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [opponent] = useState(() => first ?? legendaryOpponent(species ?? 0, Math.random));
  const [start] = useState(() => startBattle(setup.mine.map((one) => (setup.prize ? fighterOf(one) : healed(fighterOf(one)))), opponent.team, Math.random, opponent.potions));
  const [battle, setBattle] = useState(start.battle);
  /** What is still to be told of the last turn. */
  const [frames, setFrames] = useState<Frame[]>(start.frames);
  /** What comes first, as in the game: the rival, its Pokémon and then the user's. Starting over goes straight to the battle. */
  const [intro, setIntro] = useState<readonly Intro[]>(first === null ? [] : setup.rival ? ['rival', 'foe', 'mine'] : ['foe', 'mine']);
  const [asking, setAsking] = useState<Asking>(null);
  const [used, setUsed] = useState<Bag>({});
  const [result, setResult] = useState<Result | null>(null);
  const ids = setup.mine.map(({ id }) => id);

  const opening = intro.at(0);
  const telling = opening ? undefined : frames.at(0);
  const busy = opening !== undefined || telling !== undefined;
  const view: BattleView = frames.at(0)?.view ?? viewOf(battle);
  const [mine, foe] = [view.mine[view.out.mine], view.foe[view.out.foe]];
  const legendary = setup.rival === null;
  const tower = setup.prize === null;
  const rivalName = setup.rival?.name ?? speciesName(opponent.team[0].species);

  // Walking away leaves the team as it is; starting over is as if it had never happened.
  const latest = useRef({ battle, used, settled: false });
  latest.current = { ...latest.current, battle, used };
  const settle = (at: Battle, spent: Bag, reward: Reward | null): boolean => {
    latest.current.settled = true;
    if (tower) {
      baseRepository.loseTower();
      return false;
    }
    return gameRepository.endBattle(ids, at.mine, spent, reward, Date.now());
  };
  const restart = () => {
    latest.current.settled = true;
    onRestart();
  };
  useEffect(
    () => () => {
      const { battle: at, used: spent, settled } = latest.current;
      if (!settled && at.turn > 0) settle(at, spent, null);
    },
    // Only when it closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (event) => {
        const { battle: at, settled } = latest.current;
        if (settled || at.turn === 0 || at.winner) return;
        event.preventDefault();
        Alert.alert(t('battle.leave'), t(tower ? 'tower.leaveBody' : 'battle.leaveBody'), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('battle.leaveYes'), style: 'destructive', onPress: () => navigation.dispatch(event.data.action) },
        ]);
      }),
    [navigation, t, tower],
  );

  const goOn = () => (opening ? setIntro((left) => left.slice(1)) : setFrames((left) => left.slice(1)));
  useEffect(() => {
    if (!telling && !opening) return undefined;
    const timer = setTimeout(goOn, telling?.key === 'isHit' ? HIT_MS : TELL_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [telling, opening]);

  const win = (at: Battle, spent: Bag) => {
    if (!setup.prize) {
      latest.current.settled = true;
      setResult({ exp: 0, money: 0, grown: [], caught: false, tower: baseRepository.winTower() });
      return;
    }
    const money = legendary ? 0 : payFor(opponent.team, opponent.potions > 0);
    const before = gameRepository.profile().money;
    const won = settle(at, spent, { foes: opponent.team, money, prize: setup.prize(opponent) });
    const grown = setup.mine.flatMap((old) => {
      const now = gameRepository.pokemon(old.id);
      const [from, to] = [levelOf(old.species, old.exp), now ? levelOf(now.species, now.exp) : 0];
      if (!now || to <= from) return [];
      const fresh = lessonsFor(now, []).learnt.filter(({ move }) => !learntBy(old.species, from).includes(move));
      return [{ id: old.id, name: speciesName(old.species), level: to, lessons: fresh.length }];
    });
    setResult({ exp: won ? expFor(opponent.team) : 0, money: gameRepository.profile().money - before, grown, caught: legendary && won, tower: null });
  };

  const act = (action: Action) => {
    if (busy) return;
    const turn = playTurn(battle, action, opponent.skill, Math.random);
    if (turn.battle === battle) return;
    const spent = action.kind === 'item' ? { ...used, [action.item]: (used[action.item] ?? 0) + 1 } : used;
    setUsed(spent);
    setFrames(turn.frames);
    setBattle(turn.battle);
    setAsking(null);
    // Against a legendary nothing is settled until the user leaves or keeps it: it can be started over.
    if (legendary) return;
    if (turn.battle.winner === 'foe') settle(turn.battle, spent, null);
    if (turn.battle.winner === 'mine') win(turn.battle, spent);
  };

  const over = battle.winner !== null && !telling;
  const said = useRef('');
  // A blow only shakes and hurts: what was said before it stays.
  if (telling && telling.key !== 'isHit') said.current = sentence(telling, rivalName);
  const switching = battle.mustSwitch || asking === 'switch';
  const openings: Record<Intro, string> = {
    rival: t('battle.challenge', { rival: rivalName }),
    foe: legendary ? t('battle.appears', { name: speciesName(foe.species) }) : t('battle.sends', { name: speciesName(foe.species), rival: rivalName }),
    mine: t('battle.log.go', { name: speciesName(mine.species) }),
  };
  const message = opening
    ? openings[opening]
    : telling
      ? said.current
      : over
        ? t(battle.winner === 'mine' ? 'battle.won' : 'battle.lost', { rival: rivalName })
        : switching
          ? t('battle.whoNext')
          : t('battle.what', { name: speciesName(mine.species) });
  const forced = bound(battle, 'mine');
  const slots = active(battle, 'mine').moves;
  const stuck = slots.every((slot) => blocked(battle, 'mine', slot) !== null);
  const inBag = Object.entries(setup.bag)
    .map(([key, count]) => ({ key, left: count - (used[key] ?? 0) }))
    .filter(({ key, left }) => left > 0 && battle.mine.some((_, to) => canUse(battle, key, to)));

  const own = setup.mine[view.out.mine];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title={rivalName}
        onBack={navigation.goBack}
        right={legendary && !result ? <Button label={t('battle.restart')} onPress={restart} /> : undefined}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: insets.bottom + spacing.lg, gap: spacing.md }}>
        {/* One piece, as in the game: the text is the edge of the field. */}
        <Pressable
          onPress={busy ? goOn : undefined} accessibilityLiveRegion="polite" accessibilityRole={busy ? 'button' : undefined}
          style={{ width, alignSelf: 'center', borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface }}
        >
          <Scene
            view={view}
            field={setup.field}
            exp={levelProgress(own.species, own.exp).share}
            cue={telling}
            rival={setup.rival?.sprite ?? null}
            waiting={opening === 'rival' ? BOTH : opening === 'foe' ? ['mine'] : []}
            won={over && battle.winner === 'mine' && !legendary}
            idle={!busy && !over}
          />
          <View style={{ minHeight: 84, justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderTopWidth: 4, borderTopColor: colors.primary }}>
            <AppText variant="heading" style={{ paddingRight: spacing.lg }}>{message}</AppText>
            {over && result ? <Prizes result={result} /> : null}
            {busy ? (
              <EmText size={20} color={colors.primary} shadow={null} importantForAccessibility="no" style={{ position: 'absolute', right: spacing.md, bottom: spacing.sm, transform: [{ rotate: '90deg' }] }}>
                ▶
              </EmText>
            ) : null}
          </View>
        </Pressable>

        <View style={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
          {over ? (
            battle.winner === 'mine' && legendary && !result ? (
              <>
                <Button label={t('battle.catch', { name: speciesName(foe.species) })} variant="primary" size="large" onPress={() => win(battle, used)} />
                <Button label={t('battle.again')} onPress={restart} />
              </>
            ) : (
              <>
                {tower ? <Button label={t(battle.winner === 'mine' ? 'tower.next' : 'battle.again')} variant="primary" size="large" onPress={restart} /> : null}
                <Button label={t('common.continue')} variant={tower ? 'secondary' : 'primary'} size="large" onPress={navigation.goBack} />
              </>
            )
          ) : switching ? (
            <>
              {battle.mine.map((one, index) => (
                <FighterSlot key={index} one={one} disabled={busy || !canSwitchTo(battle, index)} onPress={() => act({ kind: 'switch', to: index })} />
              ))}
              {battle.mustSwitch ? null : <Button label={t('common.back')} variant="ghost" onPress={() => setAsking(null)} />}
            </>
          ) : asking === 'fight' && !busy ? (
            <>
              {forced !== null || stuck ? (
                <Button label={t(forced !== null ? 'battle.goOn' : 'battle.struggle')} variant="primary" size="large" onPress={() => act({ kind: 'attack', move: null })} />
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                  {slots.map((slot) => (
                    <MoveButton
                      key={slot.move}
                      slot={slot}
                      effect={hint(battle, slot.move)}
                      disabled={blocked(battle, 'mine', slot) !== null}
                      onPress={() => act({ kind: 'attack', move: slot.move })}
                    />
                  ))}
                </View>
              )}
              <Button label={t('common.back')} variant="ghost" onPress={() => setAsking(null)} />
            </>
          ) : (
            <View style={{ gap: spacing.sm }}>
              <Button label={t('battle.fight')} variant="primary" size="large" leading={<Sprite kind="item" name="macho-brace" size={32} />} disabled={busy} onPress={() => setAsking('fight')} />
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button label={t('battle.bag')} size="large" leading={<Piece name={`bag-${bagOf(avatar)}-0`} width={36} />} disabled={busy || tower || forced !== null} onPress={() => setAsking('bag')} style={{ flex: 1 }} />
                <Button
                  label={t('battle.switch')}
                  size="large"
                  leading={<Sprite kind="item" name="poke-ball" size={30} />}
                  disabled={busy || forced !== null || battle.mine.length === 1}
                  onPress={() => (heldBy(battle) ? Alert.alert(t('battle.held', { name: speciesName(mine.species) })) : setAsking('switch'))}
                  style={{ flex: 1 }}
                />
              </View>
              <Button label={t('battle.run')} variant="ghost" disabled={busy} onPress={navigation.goBack} />
            </View>
          )}
        </View>
      </ScrollView>

      <Sheet visible={asking === 'bag' && !busy} title={t('battle.bag')} onClose={() => setAsking(null)}>
        {inBag.length === 0 ? <AppText>{t('battle.noItems')}</AppText> : null}
        {inBag.map(({ key, left }) => (
          <ItemRow
            key={key} item={key} hint={items.about(key)} value={`×${left}`}
            onPress={() => (itemOf(key)?.boost ? act({ kind: 'item', item: key, to: battle.out.mine }) : setAsking({ item: key }))}
          />
        ))}
      </Sheet>
      <Sheet visible={asking !== null && typeof asking === 'object' && !busy} title={t('bag.onWhom')} onClose={() => setAsking('bag')}>
        {battle.mine.map((one, to) => (
          <FighterSlot
            key={to}
            one={one}
            disabled={asking === null || typeof asking !== 'object' || !canUse(battle, asking.item, to)}
            onPress={() => asking !== null && typeof asking === 'object' && act({ kind: 'item', item: asking.item, to })}
          />
        ))}
      </Sheet>
    </View>
  );
}

const FighterSlot = ({ one, disabled, onPress }: { one: Fighter; disabled: boolean; onPress: () => void }) => (
  <MonSlot species={one.species} level={one.level} hp={one.hp} full={one.stats.hp} status={one.status} shiny={one.shiny} disabled={disabled} onPress={onPress} />
);

function Prizes({ result: { exp, money, grown, caught, tower } }: { result: Result }) {
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const line = (text: string) => <AppText>{text}</AppText>;
  if (tower) {
    const trophy = tower.trophy === null ? undefined : decorationOf(tower.trophy);
    return (
      <>
        {line(t('tower.won', { count: tower.points, streak: tower.streak }))}
        {trophy ? line(t('tower.trophy', { name: trophy[i18n.language === 'es' ? 'es' : 'en'] })) : null}
      </>
    );
  }
  return (
    <>
      {caught ? line(t('battle.caught')) : null}
      {line(t('battle.exp', { exp: formatNumber(exp, 0) }))}
      {money > 0 ? line(t('battle.money', { money: formatMoney(money) })) : null}
      {grown.map(({ id, name, level, lessons }) => (
        <View key={id} style={{ gap: 6 }}>
          {line(t('moment.grew', { name, level }))}
          {lessons > 0 ? <Button label={t('pokemon.newMoves', { count: lessons, name })} onPress={() => navigation.navigate('Moves', { id })} /> : null}
        </View>
      ))}
    </>
  );
}

function MoveButton({ slot, effect, disabled, onPress }: { slot: MoveSlot; effect: number | null; disabled: boolean; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const one = move(slot.move);
  const name = one[i18n.language === 'es' ? 'es' : 'en'];
  const how = effect === null || effect === 1 ? '' : t(`battle.effective.${effect === 0 ? 'none' : effect > 1 ? 'super' : 'weak'}`);
  const points = `${slot.pp}/${one.pp}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={[name, t(`types.${one.type}`), how, `PP ${points}`].filter(Boolean).join(', ')}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        flexBasis: '47%', flexGrow: 1, minHeight: 88, padding: spacing.md, gap: spacing.xs, borderRadius: radius.md,
        backgroundColor: pressed ? colors.border : colors.surface, opacity: disabled ? 0.45 : 1,
      })}
    >
      <AppText variant="bodyStrong" numberOfLines={1} adjustsFontSizeToFit>
        {name}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <TypeTag type={one.type} />
        <AppText variant="numberSmall" color={slot.pp === 0 ? colors.danger : colors.textMuted}>{points}</AppText>
      </View>
      {how ? <AppText variant="caption" color={colors.textMuted}>{how}</AppText> : null}
    </Pressable>
  );
}
