import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, GestureResponderEvent, Image, PanResponder, Pressable, Vibration, View } from 'react-native';

import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { useScrollLock } from '@/components/ui/scrollLock';
import type { Box } from '@/data/repositories/GameRepository';
import { BOX_COLUMNS, BOX_ROWS } from '@/domain/boxes';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import { WALLPAPER_SPRITES } from '@/services/sprites/registry.generated';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  box: Box;
  name: string;
  /** The ones in this box, one for each slot. */
  owned: OwnedPokemon[];
  /** How many there are like each one, itself included. */
  counts: ReadonlyMap<string, number>;
  /** Every one, so that the one being carried is still drawn over another box. */
  all: OwnedPokemon[];
  partnerId: string | null;
  width: number;
  onOpen: (one: OwnedPokemon) => void;
  onMove: (id: string, slot: number) => void;
  onTurn: (by: 1 | -1) => void;
}

/** The background is 160×144 pixels and the Pokémon stand on this part of it. */
const PIXELS = { width: 160, height: 144, left: 8, top: 31, right: 152, bottom: 137, plate: 22 };
const LONG_PRESS_MS = 280;
/** Holding a Pokémon this close to a side of the box turns the page. */
const EDGE_DP = 20;
const TURN_MS = 650;
/** Time for the finger's movement to take the gesture over before a release is believed. */
const RELEASE_MS = 60;

/** One box: tap to open, hold and drag to move, hold at a side to go to the next box. */
export function BoxGrid({ box, name, owned, counts, all, partnerId, width, onOpen, onMove, onTurn }: Props) {
  const { colors, radius, spacing } = useTheme();
  const { t } = useTranslation();
  const lockScroll = useScrollLock();
  const [carried, setCarried] = useState<string | null>(null);
  const frame = useRef<React.ComponentRef<typeof View>>(null);
  const position = useRef(new Animated.ValueXY()).current;

  const scale = width / PIXELS.width;
  const height = PIXELS.height * scale;
  const grid = { left: PIXELS.left * scale, top: PIXELS.top * scale };
  const slotWidth = ((PIXELS.right - PIXELS.left) * scale) / BOX_COLUMNS;
  const slotHeight = ((PIXELS.bottom - PIXELS.top) * scale) / BOX_ROWS;
  const sprite = Math.min(slotWidth, slotHeight) * 1.08;

  // The responder is made once, so it reads what changes from here.
  const drag = useRef({ id: null as string | null, moving: false, origin: { x: 0, y: 0 }, turning: undefined as ReturnType<typeof setInterval> | undefined });
  const latest = useRef({ width, grid, slotWidth, slotHeight, sprite, onMove, onTurn, lockScroll });
  latest.current = { width, grid, slotWidth, slotHeight, sprite, onMove, onTurn, lockScroll };

  const tools = useRef({
    stop() {
      clearInterval(drag.current.turning);
      drag.current.turning = undefined;
      drag.current.id = null;
      drag.current.moving = false;
      latest.current.lockScroll(false);
      setCarried(null);
    },
    follow({ nativeEvent }: GestureResponderEvent) {
      const { origin } = drag.current;
      const { width: full, sprite: size } = latest.current;
      const x = nativeEvent.pageX - origin.x;
      position.setValue({ x: x - size / 2, y: nativeEvent.pageY - origin.y - size / 2 });
      const side = x < EDGE_DP ? -1 : x > full - EDGE_DP ? 1 : 0;
      if (side === 0) {
        clearInterval(drag.current.turning);
        drag.current.turning = undefined;
      } else if (drag.current.turning === undefined) {
        drag.current.turning = setInterval(() => latest.current.onTurn(side), TURN_MS);
      }
    },
    drop({ nativeEvent }: GestureResponderEvent) {
      const { id, origin } = drag.current;
      const { grid: at, slotWidth: w, slotHeight: h, onMove: move } = latest.current;
      const column = Math.floor((nativeEvent.pageX - origin.x - at.left) / w);
      const row = Math.floor((nativeEvent.pageY - origin.y - at.top) / h);
      if (id && column >= 0 && column < BOX_COLUMNS && row >= 0 && row < BOX_ROWS) move(id, row * BOX_COLUMNS + column);
      tools.stop();
    },
  }).current;

  useEffect(() => () => clearInterval(drag.current.turning), []);

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: () => drag.current.id !== null,
      onPanResponderGrant: () => {
        drag.current.moving = true;
      },
      onPanResponderMove: (event) => tools.follow(event),
      onPanResponderRelease: (event) => tools.drop(event),
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => tools.stop(),
    }),
  ).current;

  const lift = (id: string, event: GestureResponderEvent) => {
    const { pageX, pageY } = event.nativeEvent;
    frame.current?.measureInWindow((x, y) => {
      drag.current.id = id;
      drag.current.origin = { x, y };
      position.setValue({ x: pageX - x - sprite / 2, y: pageY - y - sprite / 2 });
      lockScroll(true);
      Vibration.vibrate(15);
      setCarried(id);
    });
  };

  const inHand = all.find(({ id }) => id === carried);
  // The one being carried stays mounted, invisible, on whatever box is shown: the touch is still its own.
  const shown = inHand && inHand.box !== box.box ? [...owned, inHand] : owned;

  return (
    <View ref={frame} collapsable={false} {...responder.panHandlers} style={{ width, height }}>
      <Image
        source={WALLPAPER_SPRITES[box.wallpaper]}
        fadeDuration={0}
        accessible={false}
        style={{ position: 'absolute', width, height }}
      />
      {/* On the plate the games keep for it. */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: PIXELS.plate * scale, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 2 }}>
          <AppText variant="label" numberOfLines={1}>
            {name}
          </AppText>
        </View>
      </View>
      {shown.map((mine) => {
        const count = counts.get(mine.id) ?? 1;
        return (
        <Pressable
          key={mine.id}
          onPress={() => onOpen(mine)}
          delayLongPress={LONG_PRESS_MS}
          onLongPress={(event) => lift(mine.id, event)}
          onPressOut={() =>
            setTimeout(() => {
              if (!drag.current.moving) tools.stop();
            }, RELEASE_MS)
          }
          accessibilityRole="button"
          accessibilityLabel={`${speciesName(mine.species)}, ${t('pokemon.atLevel', { level: levelOf(mine.species, mine.exp) })}${mine.shiny ? `, ${t('pokemon.shiny')}` : ''}${mine.id === partnerId ? `, ${t('pokemon.partner')}` : ''}${count > 1 ? `, ${t('boxes.many', { count })}` : ''}`}
          accessibilityHint={t('boxes.hint')}
          style={{
            position: 'absolute',
            left: grid.left + (mine.slot % BOX_COLUMNS) * slotWidth,
            top: grid.top + Math.floor(mine.slot / BOX_COLUMNS) * slotHeight,
            width: slotWidth,
            height: slotHeight,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: mine.id !== carried ? 1 : mine.box === box.box ? 0.25 : 0,
          }}
        >
          <Sprite kind="pokemon" name={mine.species} size={sprite} shiny={mine.shiny} />
          {mine.id === partnerId ? (
            <View style={{ position: 'absolute', left: 0, top: 0, backgroundColor: colors.surface, borderRadius: radius.pill, padding: 2 }}>
              <Sprite kind="item" name="vs-seeker" size={16} />
            </View>
          ) : null}
          {count > 1 ? (
            <View style={{ position: 'absolute', right: 0, bottom: 0, minWidth: 18, alignItems: 'center', backgroundColor: colors.text, borderRadius: radius.pill, paddingHorizontal: 5 }}>
              <AppText variant="numberSmall" color={colors.surface} style={{ fontSize: 11, lineHeight: 16 }}>
                {count}
              </AppText>
            </View>
          ) : null}
        </Pressable>
        );
      })}
      {inHand ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', transform: [...position.getTranslateTransform(), { scale: 1.25 }] }}>
          <Sprite kind="pokemon" name={inHand.species} size={sprite} shiny={inHand.shiny} />
        </Animated.View>
      ) : null}
    </View>
  );
}
