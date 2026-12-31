import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Image, useWindowDimensions, View } from 'react-native';

import { EmText } from '@/components/emerald/EmText';
import { Bar, Piece, StatusTag, Tag } from '@/components/emerald/kit';
import { Sprite } from '@/components/Sprite';
import { useAvatar } from '@/components/useAvatar';
import type { Frame, Glance, Side, View as BattleView } from '@/domain/battle/battle';
import type { Field } from '@/domain/battle/fields';
import { speciesName } from '@/domain/pokedex';
import { AVATAR_SPRITES, FIELD_SPRITES } from '@/services/sprites/registry.generated';
import { emerald } from '@/theme/emerald';
import { useTheme } from '@/theme/ThemeProvider';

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

interface Props {
  view: BattleView;
  field: Field;
  /** The way to the next level of the user's one, 0–1. */
  exp: number;
  /** What is being told: it may be a blow. */
  hit: Frame | undefined;
  /** The trainer in front, before it sends its first one. */
  rival: string | null;
  /** The user has not sent the first one yet. */
  waiting: boolean;
}

/** Emerald's battlefield, with the foe above, the user's below from behind, and their boxes. */
export function Scene({ view, field, exp, hit, rival, waiting }: Props) {
  const { t } = useTranslation();
  const avatar = useAvatar();
  const window = useWindowDimensions();
  const { colors, radius, spacing } = useTheme();
  const width = Math.min(window.width - 2 * spacing.lg, MAX_WIDTH, (window.height * MAX_SHARE * FIELD.width) / SCENE);
  const px = width / FIELD.width;
  const [mine, foe] = [view.mine[view.out.mine], view.foe[view.out.foe]];
  const slice = (from: number, height: number, key: string) => (
    <View key={key} style={{ height: height * px, overflow: 'hidden' }}>
      <Image source={FIELD_SPRITES[field]} fadeDuration={0} accessible={false} resizeMode="stretch" style={{ width, height: FIELD.height * px, marginTop: -from * px }} />
    </View>
  );
  const at = ({ x, y }: { x: number; y: number }) => ({ position: 'absolute', left: x * px, top: y * px }) as const;
  return (
    <View style={{ width, height: SCENE * px, alignSelf: 'center', overflow: 'hidden', borderRadius: radius.lg, backgroundColor: colors.surface }}>
      <View style={{ position: 'absolute' }}>
        {slice(0, FIELD.cut, 'top')}
        {Array.from({ length: MORE }, (_, i) => slice(FIELD.cut, FIELD.line, String(i)))}
        {slice(FIELD.cut, FIELD.height - FIELD.cut, 'bottom')}
      </View>

      <View style={at(FOE)}>
        {rival ? <Arriving from={PICTURE * px}><Sprite kind="trainer" name={rival} size={PICTURE * px} /></Arriving> : <Fighter key={`${view.out.foe}:${foe.species}`} one={foe} doll={view.doll.foe} hit={hit?.hit === 'foe' ? hit : undefined} size={PICTURE * px} />}
      </View>
      <View style={at(MINE)}>
        {waiting ? (
          <Arriving from={-PICTURE * px}><Image source={AVATAR_SPRITES[`${avatar}-back`]} fadeDuration={0} accessible={false} style={{ width: PICTURE * px, height: PICTURE * px }} /></Arriving>
        ) : (
          <Fighter key={`${view.out.mine}:${mine.species}`} one={mine} doll={view.doll.mine} hit={hit?.hit === 'mine' ? hit : undefined} size={PICTURE * px} back />
        )}
      </View>

      {rival ? null : <HealthBox side="foe" one={foe} team={view.foe} px={px} />}
      {waiting ? null : <HealthBox side="mine" one={mine} team={view.mine} px={px} exp={exp} />}
      {view.weather ? (
        <View style={{ position: 'absolute', right: 4, top: 4 }}>
          <Tag label={t(`battle.weather.${view.weather}`)} color={emerald.tag} />
        </View>
      ) : null}
    </View>
  );
}

/** A trainer coming in from the side. */
function Arriving({ from, children }: { from: number; children: React.ReactNode }) {
  const slide = useRef(new Animated.Value(from)).current;
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      Animated.timing(slide, { toValue: 0, duration: reduce ? 0 : 420, useNativeDriver: true }).start();
    });
  }, [slide]);
  return <Animated.View style={{ transform: [{ translateX: slide }] }}>{children}</Animated.View>;
}

/** Shakes and blinks with each blow, as in the game. */
function Fighter({ one, doll, hit, size, back = false }: { one: Glance; doll: boolean; hit: Frame | undefined; size: number; back?: boolean }) {
  const shake = useRef(new Animated.Value(0)).current;
  const blink = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!hit) return;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return;
      Animated.parallel([
        Animated.sequence([8, -8, 5, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 60, useNativeDriver: true }))),
        Animated.sequence([0.2, 1, 0.2, 1].map((toValue) => Animated.timing(blink, { toValue, duration: 60, useNativeDriver: true }))),
      ]).start();
    });
  }, [blink, hit, shake]);
  return (
    <Animated.View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end', opacity: blink, transform: [{ translateX: shake }] }}>
      {/* Behind its substitute there is nothing else to see. */}
      {doll ? <Sprite kind="item" name="poke-doll" size={size * 0.6} /> : one.hp === 0 ? null : <Sprite kind="pokemon" name={one.species} size={size} shiny={one.shiny} back={back} />}
    </Animated.View>
  );
}

function HealthBox({ side, one, team, px, exp }: { side: Side; one: Glance; team: readonly Glance[]; px: number; exp?: number }) {
  const { t } = useTranslation();
  const box = BOXES[side];
  const unit = px * BOX;
  const health = `${one.hp}/${one.full}`;
  const ready = team.filter(({ hp }) => hp > 0).length;
  const letters = 11.5 * unit;
  return (
    <View style={{ position: 'absolute', left: box.left * px, top: box.top * px }}>
      <Piece name={`health-${side}`} width={box.width * unit} height={box.height * unit} />
      <View style={{ position: 'absolute', left: box.inside.left * unit, top: box.inside.top * unit, width: box.inside.width * unit }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <EmText size={letters} maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>
            {`${one.shiny ? '★' : ''}${speciesName(one.species)}`}
          </EmText>
          <EmText size={letters} maxFontSizeMultiplier={1}>{t('pokemon.atLevel', { level: one.level })}</EmText>
        </View>
        <Bar share={one.hp / one.full} height={2 * unit} label={`${speciesName(one.species)}: ${health}`} />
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
    </View>
  );
}
