import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Image, useWindowDimensions, View } from 'react-native';

import { EmText } from '@/components/emerald/EmText';
import { Bar, Piece, StatusTag, Tag } from '@/components/emerald/kit';
import { Sprite } from '@/components/Sprite';
import { useAvatar } from '@/components/useAvatar';
import type { Frame, Glance, Side, View as BattleView } from '@/domain/battle/battle';
import { move } from '@/domain/battle/battledex';
import type { Field } from '@/domain/battle/fields';
import { speciesName } from '@/domain/pokedex';
import { AVATAR_SPRITES, FIELD_SPRITES } from '@/services/sprites/registry.generated';
import { emerald, TYPE_COLORS } from '@/theme/emerald';
import { useTheme } from '@/theme/ThemeProvider';
import { useReduceMotion } from '@/utils/useReduceMotion';

/** The game's battlefield, in its own pixels. A phone is taller, so the lines between both sides are repeated. */
const FIELD = { width: 240, height: 112, cut: 80, line: 16 };
const MORE = 3;
const SCENE = FIELD.height + MORE * FIELD.line;
const PICTURE = 64;
const FOE = { x: 144, y: 12 };
const MINE = { x: 34, y: SCENE - PICTURE };
/** The game's health boxes, larger so that they can be read on a phone. */
const BOX = 1.28;
const BOXES = {
  foe: { width: 101, height: 31, left: 4, top: 14, inside: { left: 6, top: 2, width: 83 } },
  mine: { width: 105, height: 39, left: 240 - 105 * BOX - 2, top: SCENE - 39 * BOX - 6, inside: { left: 13, top: 2, width: 84 } },
};
/** Where the blue bar goes on the user's box. */
const EXP = { left: 32, top: 35, width: 64, height: 2 };
/** On a tablet or a phone lying down there has to be room for the rest. */
const MAX_WIDTH = 520;
const MAX_SHARE = 0.45;

/** How long each movement takes, in ms. Together they fit in the time a sentence stays (BattleScreen). */
const SLIDE_MS = 450;
const BALL_MS = 260;
const GROW_MS = 240;
const SHRINK_MS = 160;
const DROP_MS = 380;
const BAR_MS = 420;
/** What one says when it attacks: it goes for the other. */
const ATTACKS = ['uses', 'struggles', 'unleashes'];

interface Props {
  view: BattleView;
  field: Field;
  /** The way to the next level of the user's one, 0–1. */
  exp: number;
  /** What is being told: it may be an attack, a blow, or one that faints. */
  cue: Frame | undefined;
  /** The trainer across; none for a wild one. */
  rival: string | null;
  /** Who has not sent a Pokémon yet: at first the two of them, then only the user. */
  waiting: readonly Side[];
  /** The user has won: the rival comes back. */
  won: boolean;
}

/** Emerald's battlefield, with the foe above, the user's below from behind, and their boxes. */
export function Scene({ view, field, exp, cue, rival, waiting, won }: Props) {
  const { t } = useTranslation();
  const avatar = useAvatar();
  const reduce = useReduceMotion();
  const window = useWindowDimensions();
  const { colors, radius, spacing } = useTheme();
  const width = Math.min(window.width - 2 * spacing.lg, MAX_WIDTH, (window.height * MAX_SHARE * FIELD.width) / SCENE);
  const px = width / FIELD.width;
  const size = PICTURE * px;
  const slice = (from: number, height: number, key: string) => (
    <View key={key} style={{ height: height * px, overflow: 'hidden' }}>
      <Image source={FIELD_SPRITES[field]} fadeDuration={0} accessible={false} resizeMode="stretch" style={{ width, height: FIELD.height * px, marginTop: -from * px }} />
    </View>
  );
  const at = ({ x, y }: { x: number; y: number }) => ({ position: 'absolute', left: x * px, top: y * px }) as const;
  /** The type of the attack that is landing. */
  const blow = useRef<keyof typeof TYPE_COLORS>('normal');
  if (cue?.move !== undefined) blow.current = move(cue.move).type;
  const one = (side: Side) => {
    const index = view.out[side];
    return waiting.includes(side) ? null : (
      <Mon side={side} one={view[side][index]} index={index} doll={view.doll[side]} cue={cue} blow={TYPE_COLORS[blow.current]} size={size} wild={side === 'foe' && rival === null} reduce={reduce} />
    );
  };
  return (
    <View style={{ width, height: SCENE * px, alignSelf: 'center', overflow: 'hidden', borderRadius: radius.lg, backgroundColor: colors.surface }}>
      <View style={{ position: 'absolute' }}>
        {slice(0, FIELD.cut, 'top')}
        {Array.from({ length: MORE }, (_, i) => slice(FIELD.cut, FIELD.line, String(i)))}
        {slice(FIELD.cut, FIELD.height - FIELD.cut, 'bottom')}
      </View>

      <View style={at(FOE)}>
        {one('foe')}
        {rival ? (
          <Person inside={waiting.includes('foe') || won} away={(FIELD.width - FOE.x) * px} reduce={reduce}>
            <Sprite kind="trainer" name={rival} size={size} />
          </Person>
        ) : null}
      </View>
      <View style={at(MINE)}>
        {one('mine')}
        <Person inside={waiting.includes('mine')} away={-(MINE.x + PICTURE) * px} reduce={reduce}>
          <Image source={AVATAR_SPRITES[`${avatar}-back`]} fadeDuration={0} accessible={false} style={{ width: size, height: size }} />
        </Person>
      </View>

      {waiting.includes('foe') || won ? null : <HealthBox key={`foe${view.out.foe}`} side="foe" one={view.foe[view.out.foe]} team={view.foe} px={px} reduce={reduce} />}
      {waiting.includes('mine') ? null : <HealthBox key={`mine${view.out.mine}`} side="mine" one={view.mine[view.out.mine]} team={view.mine} px={px} exp={exp} reduce={reduce} />}
      {view.weather ? (
        <View style={{ position: 'absolute', right: 4, top: 4 }}>
          <Tag label={t(`battle.weather.${view.weather}`)} color={emerald.tag} />
        </View>
      ) : null}
    </View>
  );
}

const go = (value: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.quad)) => Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });

/** A trainer, who comes in from the side and leaves the same way. */
function Person({ inside, away, reduce, children }: { inside: boolean; away: number; reduce: boolean | null; children: React.ReactNode }) {
  const slide = useRef(new Animated.Value(away)).current;
  useEffect(() => {
    if (reduce === null) return undefined;
    const moving = go(slide, inside ? 0 : away, reduce ? 0 : SLIDE_MS);
    moving.start();
    return () => moving.stop();
  }, [away, inside, reduce, slide]);
  return <Animated.View style={{ position: 'absolute', transform: [{ translateX: slide }] }}>{children}</Animated.View>;
}

interface MonProps {
  side: Side;
  one: Glance;
  /** Its place in the team: another one means that it has been changed. */
  index: number;
  doll: boolean;
  cue: Frame | undefined;
  blow: string;
  size: number;
  /** Comes in by itself, without a ball. */
  wild: boolean;
  reduce: boolean | null;
}

/** Who is out: comes out of its ball, goes for the other, shakes with each blow, and drops when it faints. */
function Mon({ side, one, index, doll, cue, blow, size, wild, reduce }: MonProps) {
  const [x, y, scale, blink, ball, burst] = useRef([0, 0, 0, 1, 0, 0].map((value) => new Animated.Value(value))).current;
  /** Who is drawn: the one before, until it is back in its ball. */
  const [shown, setShown] = useState<number | null>(null);
  const last = useRef(one);
  if (shown === index) last.current = one;
  const fallen = useRef(false);
  const ahead = side === 'mine' ? 1 : -1;

  useEffect(() => {
    if (reduce === null) return undefined;
    let moving: Animated.CompositeAnimation | null = null;
    const comeOut = () => {
      fallen.current = false;
      setShown(index);
      y.setValue(0);
      blink.setValue(1);
      x.setValue(wild && !reduce ? -2 * size : 0);
      scale.setValue(wild || reduce ? 1 : 0);
      if (reduce) return;
      if (!wild) ball.setValue(1);
      moving = wild
        ? go(x, 0, SLIDE_MS)
        : Animated.sequence([Animated.delay(BALL_MS), Animated.parallel([go(ball, 0, GROW_MS), go(scale, 1, GROW_MS, Easing.out(Easing.back(1.4)))])]);
      moving.start();
    };
    if (shown !== null && !fallen.current && !reduce) {
      moving = go(scale, 0, SHRINK_MS);
      moving.start(({ finished }) => finished && comeOut());
    } else comeOut();
    return () => moving?.stop();
    // Once for each one that comes out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, reduce]);

  useEffect(() => {
    if (reduce === null) return;
    if (one.hp === 0 && !fallen.current && shown === index && (cue === undefined || (cue.key === 'faint' && cue.side === side))) {
      fallen.current = true;
      go(y, size, reduce ? 0 : DROP_MS, Easing.in(Easing.quad)).start();
      return;
    }
    if (!cue || reduce) return;
    if (cue.hit === side) {
      burst.setValue(0);
      Animated.parallel([
        Animated.sequence([8, -8, 5, 0].map((to) => go(x, to, 60))),
        Animated.sequence([0.2, 1, 0.2, 1].map((to) => go(blink, to, 60))),
        go(burst, 1, 300),
      ]).start();
    } else if (cue.side === side && ATTACKS.includes(cue.key)) {
      Animated.sequence([go(x, -6 * ahead, 120), go(x, 26 * ahead, 110, Easing.in(Easing.quad)), go(x, 0, 200)]).start();
    }
    // Once for each thing that is told.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cue, one.hp, reduce, shown]);

  const drawn = shown === index ? one : last.current;
  return (
    // Whoever faints goes down behind the edge of its ground, and nothing else is cut.
    <View style={{ position: 'absolute', left: -size, width: 3 * size, height: size, alignItems: 'center', overflow: 'hidden' }}>
      {shown === null ? null : (
        <Animated.View
          style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end', opacity: blink, transformOrigin: 'bottom', transform: [{ translateX: x }, { translateY: y }, { scale }] }}
        >
          {/* Behind its substitute there is nothing else to see. */}
          {doll ? <Sprite kind="item" name="poke-doll" size={size * 0.6} /> : <Sprite kind="pokemon" name={drawn.species} size={size} shiny={drawn.shiny} back={side === 'mine'} />}
        </Animated.View>
      )}
      <Animated.View style={{ position: 'absolute', bottom: 0, opacity: ball }}>
        <Sprite kind="item" name="poke-ball" size={size * 0.34} />
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute', top: size * 0.25, width: size * 0.6, height: size * 0.6, borderRadius: size, borderWidth: size * 0.08, borderColor: blow,
          opacity: burst.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 0.9, 0] }), transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.5] }) }],
        }}
      />
    </View>
  );
}

/** Slides in with its Pokémon. */
function HealthBox({ side, one, team, px, exp, reduce }: { side: Side; one: Glance; team: readonly Glance[]; px: number; exp?: number; reduce: boolean | null }) {
  const { t } = useTranslation();
  const box = BOXES[side];
  const unit = px * BOX;
  const health = `${one.hp}/${one.full}`;
  const ready = team.filter(({ hp }) => hp > 0).length;
  const letters = 11.5 * unit;
  const away = (side === 'foe' ? -1 : 1) * (box.width * unit + 12);
  const slide = useRef(new Animated.Value(away)).current;
  useEffect(() => {
    if (reduce !== null) go(slide, 0, reduce ? 0 : SLIDE_MS).start();
  }, [reduce, slide]);
  return (
    <Animated.View style={{ position: 'absolute', left: box.left * px, top: box.top * px, transform: [{ translateX: slide }] }}>
      <Piece name={`health-${side}`} width={box.width * unit} height={box.height * unit} />
      <View style={{ position: 'absolute', left: box.inside.left * unit, top: box.inside.top * unit, width: box.inside.width * unit }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <EmText size={letters} maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>
            {`${one.shiny ? '★' : ''}${speciesName(one.species)}`}
          </EmText>
          <EmText size={letters} maxFontSizeMultiplier={1}>{t('pokemon.atLevel', { level: one.level })}</EmText>
        </View>
        <Bar share={one.hp / one.full} height={2 * unit} slow={reduce ? 0 : BAR_MS} label={`${speciesName(one.species)}: ${health}`} />
        {side === 'mine' ? (
          <EmText size={letters} maxFontSizeMultiplier={1} style={{ textAlign: 'right', marginTop: -1 }}>
            {health}
          </EmText>
        ) : null}
      </View>
      {exp === undefined ? null : <View style={{ position: 'absolute', left: EXP.left * unit, top: EXP.top * unit, width: EXP.width * unit * exp, height: EXP.height * unit, backgroundColor: emerald.exp }} />}
      <View
        accessible accessibilityLabel={t('battle.left', { count: ready, total: team.length })}
        style={{ position: 'absolute', left: box.inside.left * unit, [side === 'foe' ? 'top' : 'bottom']: (box.height + 1) * unit, flexDirection: 'row', alignItems: 'center', gap: 3 }}
      >
        {team.map(({ hp, status }, i) => (
          <Piece key={i} name={hp === 0 ? 'ball-fainted' : status ? 'ball-status' : 'ball-ready'} width={9 * unit} />
        ))}
        {one.status && one.hp > 0 ? <StatusTag status={one.status} /> : null}
      </View>
    </Animated.View>
  );
}
