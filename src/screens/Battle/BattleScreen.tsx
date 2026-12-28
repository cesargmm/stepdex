import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Alert, Animated, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HpBar } from '@/components/HpBar';
import { LevelBadge } from '@/components/LevelBadge';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Sheet } from '@/components/ui/Sheet';
import { useBattleTexts } from '@/components/useBattleTexts';
import { useItemTexts } from '@/components/useItemTexts';
import { cityRepository } from '@/data/repositories/CityRepository';
import { Bag, gameRepository, Prize, Reward } from '@/data/repositories/GameRepository';
import {
  Action, active, Battle, blocked, bound, canSwitchTo, canUse, expFor, Frame, Glance, heldBy, hint, payFor, playTurn, startBattle, View as BattleView, viewOf,
} from '@/domain/battle/battle';
import { move } from '@/domain/battle/battledex';
import { learntBy, MoveSlot } from '@/domain/battle/fighter';
import { leaderName, leaderOf } from '@/domain/battle/gyms';
import { gymOpponent, legendaryOpponent, Opponent, trainerOpponent } from '@/domain/battle/opponent';
import { cellKey } from '@/domain/city/hexGrid';
import { fighterOf, lessonsFor } from '@/domain/game/condition';
import { itemOf } from '@/domain/game/items';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import type { BattleTarget, RootStackParamList } from '@/navigation/types';
import { formatNumber } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';
import { formatMoney } from '@/utils/format';

/** How long each thing that happens stays on screen; a tap goes on at once. */
const TELL_MS = 1_100;
const HIT_MS = 450;

interface Setup {
  opponent: Opponent;
  /** The trainer's picture and name; none for a legendary. */
  rival: { sprite: string; name: string } | null;
  mine: OwnedPokemon[];
  bag: Bag;
  /** What winning gives, with the rival as it was that time. */
  prize: (opponent: Opponent) => Prize;
}

/** Everything about a battle, or null if it is not possible (any more). */
function prepare(target: BattleTarget, language: 'es' | 'en', className: (look: string) => string): Setup | null {
  const [mine, bag] = [gameRepository.team(), gameRepository.bag()];
  const city = cityRepository.active();
  if (target.kind === 'trainer') {
    const challenge = gameRepository.challenges().find(({ id }) => id === target.id);
    if (!challenge) return null;
    const opponent = trainerOpponent(challenge);
    return { opponent, mine, bag, rival: { sprite: opponent.look, name: className(opponent.look) }, prize: () => ({ kind: 'trainer', id: target.id }) };
  }
  if (!city) return null;
  if (target.kind === 'gym') {
    const gym = cityRepository.gyms(city.id).find(({ leader, beatenAt }) => leader === target.leader && beatenAt === null);
    const [leader, opponent] = [leaderOf(target.leader), gymOpponent(target.leader)];
    const found = gym && cityRepository.cells(city.id).some(({ q, r, visitedAt }) => visitedAt !== null && cellKey(q, r) === cellKey(gym.q, gym.r));
    if (!found || !leader || !opponent) return null;
    return { opponent, mine, bag, rival: { sprite: target.leader, name: leaderName(leader, language) }, prize: () => ({ kind: 'gym', cityId: city.id, leader: target.leader }) };
  }
  const landmark = cityRepository.landmarks(city.id).find(({ species }) => species === target.species);
  const zone = landmark && cityRepository.zones(city.id).find((one) => one.zone === landmark.zone);
  if (!landmark || zone?.explored !== 1 || gameRepository.caught().has(target.species)) return null;
  return {
    opponent: legendaryOpponent(target.species, Math.random),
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
  const [setup] = useState(() => prepare(target, i18n.language === 'es' ? 'es' : 'en', (look) => t(`trainer.class.${look}`)));
  const [round, setRound] = useState(0);

  const tired = setup !== null && setup.mine.every(({ hp }) => hp === 0);
  if (!setup || setup.mine.length === 0 || tired) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title={t('tabs.battles')} onBack={navigation.goBack} />
        <AppText style={{ padding: spacing.lg }}>{t(tired ? 'battle.tired' : 'battle.gone')}</AppText>
      </View>
    );
  }
  const opponent = target.kind === 'legendary' && round > 0 ? null : setup.opponent;
  return <Fight key={round} setup={setup} first={opponent} species={target.kind === 'legendary' ? target.species : null} onRestart={() => setRound(round + 1)} />;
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
}
type Asking = 'switch' | 'bag' | { item: string } | null;

function Fight({ setup, first, species, onRestart }: FightProps) {
  const { colors, radius, spacing } = useTheme();
  const { t } = useTranslation();
  const items = useItemTexts();
  const sentence = useBattleTexts();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [opponent] = useState(() => first ?? legendaryOpponent(species ?? 0, Math.random));
  const [start] = useState(() => startBattle(setup.mine.map(fighterOf), opponent.team, Math.random, opponent.potions));
  const [battle, setBattle] = useState(start.battle);
  /** What is still to be told of the last turn. */
  const [frames, setFrames] = useState<Frame[]>(start.frames);
  const [asking, setAsking] = useState<Asking>(null);
  const [used, setUsed] = useState<Bag>({});
  const [result, setResult] = useState<Result | null>(null);
  const ids = setup.mine.map(({ id }) => id);

  const telling = frames.at(0);
  const view: BattleView = telling?.view ?? viewOf(battle);
  const [mine, foe] = [view.mine[view.out.mine], view.foe[view.out.foe]];
  const legendary = setup.rival === null;
  const rivalName = setup.rival?.name ?? speciesName(opponent.team[0].species);

  // Walking away leaves the team as it is; starting over is as if it had never happened.
  const latest = useRef({ battle, used, settled: false });
  latest.current = { ...latest.current, battle, used };
  const settle = (at: Battle, spent: Bag, reward: Reward | null): boolean => {
    latest.current.settled = true;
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
        Alert.alert(t('battle.leave'), t('battle.leaveBody'), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('battle.leaveYes'), style: 'destructive', onPress: () => navigation.dispatch(event.data.action) },
        ]);
      }),
    [navigation, t],
  );

  const goOn = () => setFrames((left) => left.slice(1));
  useEffect(() => {
    if (!telling) return undefined;
    const timer = setTimeout(goOn, telling.key === 'isHit' ? HIT_MS : TELL_MS);
    return () => clearTimeout(timer);
  }, [telling]);

  const win = (at: Battle, spent: Bag) => {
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
    setResult({ exp: won ? expFor(opponent.team) : 0, money: gameRepository.profile().money - before, grown, caught: legendary && won });
  };

  const act = (action: Action) => {
    if (frames.length > 0) return;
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
  const message = telling
    ? said.current
    : over
      ? t(battle.winner === 'mine' ? 'battle.won' : 'battle.lost', { rival: rivalName })
      : switching
        ? t('battle.whoNext')
        : t('battle.what', { name: speciesName(mine.species) });
  const picture = Math.min(width * 0.4, 164);
  const busy = telling !== undefined;
  const forced = bound(battle, 'mine');
  const slots = active(battle, 'mine').moves;
  const stuck = slots.every((slot) => blocked(battle, 'mine', slot) !== null);
  const inBag = Object.entries(setup.bag)
    .map(([key, count]) => ({ key, left: count - (used[key] ?? 0) }))
    .filter(({ key, left }) => left > 0 && battle.mine.some((_, to) => canUse(battle, key, to)));

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title={rivalName}
        onBack={navigation.goBack}
        icon={setup.rival ? <Sprite kind="trainer" name={setup.rival.sprite} size={40} /> : undefined}
        right={legendary && !result ? <Button label={t('battle.restart')} onPress={restart} /> : undefined}
      />
      <View style={{ flex: 1, justifyContent: 'space-evenly', paddingHorizontal: spacing.lg }}>
        <Row one={foe} team={view.foe} hit={telling?.hit === 'foe' ? telling : null} doll={view.doll.foe} picture={picture} />
        {view.weather ? (
          <AppText variant="caption" color={colors.textMuted} style={{ textAlign: 'center' }}>
            {t(`battle.weather.${view.weather}`)}
          </AppText>
        ) : null}
        <Row one={mine} team={view.mine} hit={telling?.hit === 'mine' ? telling : null} doll={view.doll.mine} picture={picture} back />
      </View>

      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.lg, gap: spacing.md }}>
        <Pressable
          onPress={telling ? goOn : undefined}
          accessibilityLiveRegion="polite"
          accessibilityRole={telling ? 'button' : undefined}
          style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, minHeight: 84, justifyContent: 'center', gap: spacing.xs }}
        >
          <AppText variant="bodyStrong">{message}</AppText>
          {over && result ? <Prizes result={result} /> : null}
        </Pressable>

        {over ? (
          battle.winner === 'mine' && legendary && !result ? (
            <>
              <Button label={t('battle.catch', { name: speciesName(foe.species) })} variant="primary" size="large" onPress={() => win(battle, used)} />
              <Button label={t('battle.again')} onPress={restart} />
            </>
          ) : (
            <Button label={t('common.continue')} variant="primary" size="large" onPress={navigation.goBack} />
          )
        ) : switching ? (
          <>
            {battle.mine.map((one, index) => (
              <Button
                key={index}
                label={`${speciesName(one.species)} · ${one.hp}/${one.stats.hp}${one.status ? ` · ${t(`status.${one.status}`)}` : ''}`}
                leading={<Sprite kind="pokemon" name={one.species} size={36} shiny={one.shiny} />}
                disabled={busy || !canSwitchTo(battle, index)}
                onPress={() => act({ kind: 'switch', to: index })}
              />
            ))}
            {battle.mustSwitch ? null : <Button label={t('common.back')} variant="ghost" onPress={() => setAsking(null)} />}
          </>
        ) : (
          <>
            {forced !== null || stuck ? (
              <Button label={t(forced !== null ? 'battle.goOn' : 'battle.struggle')} variant="primary" size="large" disabled={busy} onPress={() => act({ kind: 'attack', move: null })} />
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {slots.map((slot) => (
                  <MoveButton
                    key={slot.move}
                    slot={slot}
                    effect={hint(battle, slot.move)}
                    disabled={busy || blocked(battle, 'mine', slot) !== null}
                    onPress={() => act({ kind: 'attack', move: slot.move })}
                  />
                ))}
              </View>
            )}
            {forced === null ? (
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                {battle.mine.length > 1 ? (
                  <Button
                    label={t('battle.switch')}
                    disabled={busy}
                    style={{ flex: 1 }}
                    onPress={() => (heldBy(battle) ? Alert.alert(t('battle.held', { name: speciesName(mine.species) })) : setAsking('switch'))}
                  />
                ) : null}
                <Button label={t('battle.bag')} disabled={busy} style={{ flex: 1 }} onPress={() => setAsking('bag')} />
              </View>
            ) : null}
          </>
        )}
      </View>

      <Sheet visible={asking === 'bag' && !busy} title={t('battle.bag')} onClose={() => setAsking(null)}>
        {inBag.length === 0 ? <AppText>{t('battle.noItems')}</AppText> : null}
        {inBag.map(({ key, left }) => (
          <ListRow
            key={key}
            leading={<Sprite kind="item" name={items.picture(key)} size={36} />}
            label={items.name(key)}
            hint={items.about(key)}
            value={String(left)}
            onPress={() => (itemOf(key)?.boost ? act({ kind: 'item', item: key, to: battle.out.mine }) : setAsking({ item: key }))}
          />
        ))}
      </Sheet>
      <Sheet visible={asking !== null && typeof asking === 'object' && !busy} title={t('bag.onWhom')} onClose={() => setAsking('bag')}>
        {battle.mine.map((one, to) => (
          <Button
            key={to}
            label={`${speciesName(one.species)} · ${one.hp}/${one.stats.hp}${one.status ? ` · ${t(`status.${one.status}`)}` : ''}`}
            leading={<Sprite kind="pokemon" name={one.species} size={36} shiny={one.shiny} />}
            disabled={asking === null || typeof asking !== 'object' || !canUse(battle, asking.item, to)}
            onPress={() => asking !== null && typeof asking === 'object' && act({ kind: 'item', item: asking.item, to })}
          />
        ))}
      </Sheet>
    </View>
  );
}

function Prizes({ result: { exp, money, grown, caught } }: { result: Result }) {
  const { t } = useTranslation();
  const navigation = useNavigation();
  return (
    <>
      {caught ? <AppText>{t('battle.caught')}</AppText> : null}
      <AppText>{t('battle.exp', { exp: formatNumber(exp, 0) })}</AppText>
      {money > 0 ? <AppText>{t('battle.money', { money: formatMoney(money) })}</AppText> : null}
      {grown.map(({ id, name, level, lessons }) => (
        <View key={id}>
          <AppText>{t('moment.grew', { name, level })}</AppText>
          {lessons > 0 ? <ListRow label={t('pokemon.newMoves', { count: lessons, name })} onPress={() => navigation.navigate('Moves', { id })} /> : null}
        </View>
      ))}
    </>
  );
}

/** One side of the field: the picture, and the name, level and health next to it. */
function Row({ one, team, hit, doll, picture, back = false }: { one: Glance; team: readonly Glance[]; hit: object | null; doll: boolean; picture: number; back?: boolean }) {
  const { colors, radius, spacing } = useTheme();
  const { t } = useTranslation();
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!hit) return;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      Animated.sequence([8, -8, 5, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 60, useNativeDriver: true }))).start();
    });
  }, [hit, shake]);
  const health = `${one.hp}/${one.full}`;
  return (
    <View style={{ flexDirection: back ? 'row' : 'row-reverse', alignItems: 'center', gap: spacing.md }}>
      <Animated.View style={{ width: picture, height: picture, borderRadius: picture / 2, backgroundColor: colors.grass, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: shake }] }}>
        {/* Behind its substitute there is nothing else to see. */}
        {doll ? <Sprite kind="item" name="poke-doll" size={picture * 0.6} /> : <Sprite kind="pokemon" name={one.species} size={picture * 0.85} shiny={one.shiny} back={back} dimmed={one.hp === 0} />}
      </Animated.View>
      <View style={{ flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm }}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {speciesName(one.species)}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <LevelBadge level={one.level} />
          {one.status || one.shiny ? <AppText variant="caption">{one.status ? t(`status.${one.status}`) : `★ ${t('pokemon.shiny')}`}</AppText> : null}
        </View>
        <HpBar share={one.hp / one.full} accessibilityLabel={`${speciesName(one.species)}: ${health}`} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="numberSmall">{health}</AppText>
          <AppText variant="numberSmall" color={colors.textMuted}>
            {t('battle.left', { count: team.filter(({ hp }) => hp > 0).length, total: team.length })}
          </AppText>
        </View>
      </View>
    </View>
  );
}

function MoveButton({ slot, effect, disabled, onPress }: { slot: MoveSlot; effect: number | null; disabled: boolean; onPress: () => void }) {
  const { colors, radius, sizes, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const one = move(slot.move);
  const name = one[i18n.language === 'es' ? 'es' : 'en'];
  const how = effect === null || effect === 1 ? '' : ` · ${t(`battle.effective.${effect === 0 ? 'none' : effect > 1 ? 'super' : 'weak'}`)}`;
  const detail = `${t(`types.${one.type}`)}${how}`;
  const points = `${slot.pp}/${one.pp}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${detail}, PP ${points}`}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        flexBasis: '47%', flexGrow: 1, minHeight: sizes.touchLarge, justifyContent: 'center', borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
        backgroundColor: pressed ? colors.border : colors.surfaceSunken, opacity: disabled ? 0.45 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <AppText variant="label" numberOfLines={1} style={{ flex: 1 }}>
          {name}
        </AppText>
        <AppText variant="numberSmall" color={colors.textMuted}>
          {points}
        </AppText>
      </View>
      <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
        {detail}
      </AppText>
    </Pressable>
  );
}
