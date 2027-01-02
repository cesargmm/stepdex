import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Image, useWindowDimensions, View } from 'react-native';

import { EmText } from '@/components/emerald/EmText';
import { Bar, Piece, StatusTag, Tag } from '@/components/emerald/kit';
import { Sprite } from '@/components/Sprite';
import { useAvatar } from '@/components/useAvatar';
import type { Frame, Glance, Side, View as BattleView } from '@/domain/battle/battle';
import { move, MoveType } from '@/domain/battle/battledex';
import type { Field } from '@/domain/battle/fields';
import { speciesName } from '@/domain/pokedex';
import { feetOf } from '@/services/sprites';
import { AVATAR_SPRITES, EFFECT_SPRITES, FIELD_SPRITES, PLACE_SPRITES } from '@/services/sprites/registry.generated';
import { useSettingsStore } from '@/state/useSettingsStore';
import { emerald } from '@/theme/emerald';
import { useTheme } from '@/theme/ThemeProvider';
import { useReduceMotion } from '@/utils/useReduceMotion';

import FIELD from './field.json';

/** Everything here is in the game's own pixels, and only multiplied on drawing it. field.json says where each stands; the field is drawn from it too. */
const PICTURE = 64;
/** The user's side is nearer, so it looks larger. Both the trainer and the Pokémon are drawn down to the waist: the text right under them is the edge. */
const NEAR = 1.35;
/** The game's health boxes, larger so that they can be read on a phone. */
const BOX = 1.28;
const BOXES = {
  foe: { width: 101, height: 31, left: 4, top: 14, inside: { left: 6, top: 2, width: 83 } },
  mine: { width: 105, height: 39, left: 240 - 105 * BOX - 2, top: FIELD.height - 39 * BOX - 5, inside: { left: 13, top: 2, width: 84 } },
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
const BURST_MS = 480;
const BREATH_MS = 700;
/** What is thrown goes one after the other, once it has been said what it is. */
const SHOT = { many: 3, wait: 260, apart: 90, ms: 380 };
/** What flies out of a blow, and how far. */
const BURST = { many: 6, reach: 30 };
/** What one says when it attacks: it goes for the other. */
const ATTACKS = ['uses', 'struggles', 'unleashes'];
/** The light of each weather. */
const LIGHT: Record<string, string> = { rain: 'rgba(40,72,152,0.24)', sun: 'rgba(255,184,48,0.2)', sand: 'rgba(184,144,64,0.28)', hail: 'rgba(168,208,248,0.3)' };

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
  /** Nothing is going on: the user is choosing what to do. */
  idle: boolean;
}

/** How wide the scene is, for what goes under it. */
export function useSceneWidth(): number {
  const window = useWindowDimensions();
  const { spacing } = useTheme();
  return Math.min(window.width - 2 * spacing.lg, MAX_WIDTH, (window.height * MAX_SHARE * FIELD.width) / FIELD.height);
}

/** Emerald's battlefield, with the foe above, the user's below from behind, and their boxes. */
export function Scene({ view, field, exp, cue, rival, waiting, won, idle }: Props) {
  const { t } = useTranslation();
  const avatar = useAvatar();
  const reduce = useReduceMotion();
  const width = useSceneWidth();
  const px = width / FIELD.width;
  const size = PICTURE * px;
  /** The type of the attack that is landing. */
  const type = useRef<MoveType>('normal');
  if (cue?.move !== undefined) type.current = move(cue.move).type;
  /** Each thing that is told has its own effect, also if it is the same as the one before. */
  const told = useRef({ cue, count: 0 });
  if (told.current.cue !== cue) told.current = { cue, count: told.current.count + 1 };
  const one = (side: Side) => {
    const index = view.out[side];
    return waiting.includes(side) ? null : (
      <Mon side={side} one={view[side][index]} index={index} doll={view.doll[side]} cue={cue} px={px} wild={side === 'foe' && rival === null} idle={idle} reduce={reduce} />
    );
  };
  const attack = cue?.move !== undefined && cue.side !== undefined && ATTACKS.includes(cue.key) ? move(cue.move) : null;
  return (
    <View style={{ width, height: FIELD.height * px, overflow: 'hidden' }}>
      <Image source={FIELD_SPRITES[field]} fadeDuration={0} accessible={false} resizeMode="stretch" style={{ position: 'absolute', width, height: FIELD.height * px }} />

      {one('foe')}
      {rival ? (
        <Person left={(FIELD.foe.x - PICTURE / 2) * px} top={(FIELD.foe.y + 2 - PICTURE) * px} inside={waiting.includes('foe') || won} away={(FIELD.width - FIELD.foe.x + PICTURE / 2) * px} reduce={reduce}>
          <Sprite kind="trainer" name={rival} size={size} />
        </Person>
      ) : null}
      {one('mine')}
      <Person left={FIELD.mine.x * px - (size * NEAR) / 2} top={FIELD.height * px - size * NEAR} inside={waiting.includes('mine')} away={-(FIELD.mine.x + PICTURE) * px} reduce={reduce}>
        <Image source={AVATAR_SPRITES[`${avatar}-back`]} fadeDuration={0} accessible={false} style={{ width: size * NEAR, height: size * NEAR }} />
      </Person>

      {view.weather && LIGHT[view.weather] ? <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: LIGHT[view.weather] }} /> : null}
      {reduce === false && attack && cue?.side && attack.power > 0 && !attack.contact ? <Shots key={`shot${told.current.count}`} type={attack.type} from={cue.side} px={px} /> : null}
      {reduce === false && cue?.hit ? <Burst key={`burst${told.current.count}`} type={type.current} on={cue.hit} px={px} /> : null}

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
function Person({ left, top, inside, away, reduce, children }: { left: number; top: number; inside: boolean; away: number; reduce: boolean | null; children: React.ReactNode }) {
  const slide = useRef(new Animated.Value(away)).current;
  useEffect(() => {
    if (reduce === null) return undefined;
    const moving = go(slide, inside ? 0 : away, reduce ? 0 : SLIDE_MS);
    moving.start();
    return () => moving.stop();
  }, [away, inside, reduce, slide]);
  return <Animated.View style={{ position: 'absolute', left, top, transform: [{ translateX: slide }] }}>{children}</Animated.View>;
}

/** The middle of each side, where attacks leave from and land. */
const MIDDLE = { foe: { x: FIELD.foe.x, y: FIELD.foe.y - 26 }, mine: { x: FIELD.mine.x, y: FIELD.mine.y - 40 } };

/** How large each piece of an attack is. */
const PIECE = 20;
const Spark = ({ type, px }: { type: MoveType; px: number }) => <Image source={EFFECT_SPRITES[type]} fadeDuration={0} accessible={false} style={{ width: PIECE * px, height: PIECE * px }} />;

/** What an attack throws, from one side to the other. */
function Shots({ type, from, px }: { type: MoveType; from: Side; px: number }) {
  const flights = useRef(Array.from({ length: SHOT.many }, () => new Animated.Value(0))).current;
  useEffect(() => {
    const all = Animated.sequence([Animated.delay(SHOT.wait), Animated.stagger(SHOT.apart, flights.map((flight) => go(flight, 1, SHOT.ms, Easing.in(Easing.quad))))]);
    all.start();
    return () => all.stop();
  }, [flights]);
  const [start, end] = [MIDDLE[from], MIDDLE[from === 'mine' ? 'foe' : 'mine']];
  return flights.map((flight, i) => {
    const aside = (i - (SHOT.many - 1) / 2) * 12;
    const along = (a: number, b: number) => flight.interpolate({ inputRange: [0, 1], outputRange: [a * px, b * px] });
    return (
      <Animated.View
        key={i} pointerEvents="none"
        style={{
          position: 'absolute', left: (-PIECE * px) / 2, top: (-PIECE * px) / 2,
          opacity: flight.interpolate({ inputRange: [0, 0.02, 0.96, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateX: along(start.x, end.x) }, { translateY: along(start.y + aside / 2, end.y + aside) }],
        }}
      >
        <Spark type={type} px={px} />
      </Animated.View>
    );
  });
}

/** Where an attack lands: its pieces fly out from there. */
function Burst({ type, on, px }: { type: MoveType; on: Side; px: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const showing = go(progress, 1, BURST_MS);
    showing.start();
    return () => showing.stop();
  }, [progress]);
  return Array.from({ length: BURST.many }, (_, i) => {
    const turn = ((i + 0.5) * 2 * Math.PI) / BURST.many;
    const out = (share: number) => progress.interpolate({ inputRange: [0, 1], outputRange: [0, share * BURST.reach * px] });
    return (
      <Animated.View
        key={i} pointerEvents="none"
        style={{
          position: 'absolute', left: (MIDDLE[on].x - PIECE / 2) * px, top: (MIDDLE[on].y - PIECE / 2) * px,
          opacity: progress.interpolate({ inputRange: [0, 0.01, 0.7, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateX: out(Math.cos(turn)) }, { translateY: out(Math.sin(turn)) }, { scale: progress.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.4, 1.2, 0.7] }) }],
        }}
      >
        <Spark type={type} px={px} />
      </Animated.View>
    );
  });
}

interface MonProps {
  side: Side;
  one: Glance;
  /** Its place in the team: another one means that it has been changed. */
  index: number;
  doll: boolean;
  cue: Frame | undefined;
  px: number;
  /** Comes in by itself, without a ball. */
  wild: boolean;
  idle: boolean;
  reduce: boolean | null;
}

/** Who is out: comes out of its ball, goes for the other, shakes with each blow, and drops when it faints. */
function Mon({ side, one, index, doll, cue, px, wild, idle, reduce }: MonProps) {
  const mode = useSettingsStore((state) => state.settings.spriteMode);
  const [x, y, scale, blink, ball, hop, breath] = useRef([0, 0, 0, 1, 0, 0, 0].map((value) => new Animated.Value(value))).current;
  /** Who is drawn: the one before, until it is back in its ball. */
  const [shown, setShown] = useState<number | null>(null);
  const last = useRef(one);
  if (shown === index) last.current = one;
  const fallen = useRef(false);
  const ahead = side === 'mine' ? 1 : -1;
  const feet = FIELD[side];

  /** A little jump, to show itself. Not the user's: it is drawn down to the edge. */
  const hopping = (times: number) => Animated.sequence(Array.from({ length: side === 'foe' ? times : 0 }, () => [go(hop, -5 * px, 110), go(hop, 0, 110, Easing.in(Easing.quad))]).flat());

  useEffect(() => {
    if (reduce === null) return undefined;
    let moving: Animated.CompositeAnimation | null = null;
    const comeOut = () => {
      fallen.current = false;
      setShown(index);
      y.setValue(0);
      hop.setValue(0);
      blink.setValue(1);
      x.setValue(wild && !reduce ? -FIELD.width * px : 0);
      scale.setValue(wild || reduce ? 1 : 0);
      if (reduce) return;
      if (!wild) ball.setValue(1);
      moving = Animated.sequence([
        wild ? go(x, 0, SLIDE_MS) : Animated.sequence([Animated.delay(BALL_MS), Animated.parallel([go(ball, 0, GROW_MS), go(scale, 1, GROW_MS, Easing.out(Easing.back(1.4)))])]),
        hopping(2),
      ]);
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
      go(y, 1.3 * FIELD.height * px, reduce ? 0 : DROP_MS, Easing.in(Easing.quad)).start();
      return;
    }
    if (!cue || reduce) return;
    if (cue.hit === side) {
      Animated.parallel([
        Animated.sequence([8, -8, 5, 0].map((to) => go(x, to, 60))),
        Animated.sequence([0.2, 1, 0.2, 1].map((to) => go(blink, to, 60))),
      ]).start();
    } else if (cue.side === side && ATTACKS.includes(cue.key)) {
      // Whoever throws something stays where it is, and only leans.
      const reach = cue.move !== undefined && move(cue.move).contact ? 30 : 10;
      Animated.sequence([go(x, -6 * ahead, 120), go(x, reach * ahead, 110, Easing.in(Easing.quad)), go(x, 0, 200)]).start();
    }
    // Once for each thing that is told.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cue, one.hp, reduce, shown]);

  // As in the game, the user's own one breathes while it waits to be told what to do.
  const breathing = side === 'mine' && idle && reduce === false && one.hp > 0;
  useEffect(() => {
    if (!breathing) return undefined;
    const loop = Animated.loop(Animated.sequence([go(breath, 1, BREATH_MS, Easing.inOut(Easing.quad)), go(breath, 0, BREATH_MS, Easing.inOut(Easing.quad))]));
    loop.start();
    return () => {
      loop.stop();
      breath.setValue(0);
    };
  }, [breath, breathing]);

  const drawn = shown === index ? one : last.current;
  const back = side === 'mine';
  const size = PICTURE * (back ? NEAR : 1);
  const under = feetOf(drawn.species, mode, back) * size;
  return (
    // Whoever faints goes down behind the edge of its ground, and nothing else is cut.
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: FIELD.width * px, height: Math.min(feet.y + 3, FIELD.height) * px, overflow: 'hidden' }}>
      {shown === null ? null : (
        <>
          {back ? null : (
            <Animated.Image
              source={PLACE_SPRITES.shadow} fadeDuration={0} accessible={false} resizeMode="stretch"
              style={{ position: 'absolute', left: (feet.x - size * 0.3) * px, top: (feet.y - 5) * px, width: size * 0.6 * px, height: 8 * px, opacity: 0.55, transform: [{ translateX: x }, { scale }] }}
            />
          )}
          <Animated.View
            style={{
              position: 'absolute', left: (feet.x - size / 2) * px, top: (feet.y + under - size) * px, width: size * px, height: size * px, opacity: blink, transformOrigin: 'bottom',
              transform: [{ translateX: x }, { translateY: y }, { translateY: hop }, { scale }, { scaleY: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) }],
            }}
          >
            {doll ? (
              // Behind its substitute there is nothing else to see.
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                <Sprite kind="item" name="poke-doll" size={40 * px} />
              </View>
            ) : (
              <Sprite kind="pokemon" name={drawn.species} size={size * px} shiny={drawn.shiny} back={back} />
            )}
          </Animated.View>
        </>
      )}
      <Animated.View style={{ position: 'absolute', left: (feet.x - 11) * px, top: (feet.y - 19) * px, opacity: ball }}>
        <Sprite kind="item" name="poke-ball" size={22 * px} />
      </Animated.View>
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
