import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, GestureResponderEvent, Image, PanResponder, Pressable, Vibration, View } from 'react-native';

import { EmText } from '@/components/emerald/EmText';
import { MonIcon, Piece } from '@/components/emerald/kit';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { useScrollLock } from '@/components/ui/scrollLock';
import type { Box } from '@/data/repositories/GameRepository';
import { BOX_COLUMNS, BOX_ROWS } from '@/domain/boxes';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import { WALLPAPER_SPRITES } from '@/services/sprites/registry.generated';
import { emerald } from '@/theme/emerald';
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
  /** The one under the hand. */
  selectedId: string | null;
  width: number;
  onPick: (one: OwnedPokemon) => void;
  onMove: (id: string, slot: number) => void;
  onTurn: (by: 1 | -1) => void;
}

/** The background is 160×144 pixels and the Pokémon stand on this part of it. */
const PIXELS = { width: 160, height: 144, left: 8, top: 31, right: 152, bottom: 137, plate: 22, icon: 32 };
/** How far under the middle of its file a small Pokémon is. */
const ICON_LOW = 4;
const LONG_PRESS_MS = 280;
/** Holding a Pokémon this close to a side of the box turns the page. */
const EDGE_DP = 20;
const TURN_MS = 650;
/** Time for the finger's movement to take the gesture over before a release is believed. */
const RELEASE_MS = 60;

/** One box: tap to choose, hold and drag to move, hold at a side to go to the next box. */
export function BoxGrid({ box, name, owned, counts, all, partnerId, selectedId, width, onPick, onMove, onTurn }: Props) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const lockScroll = useScrollLock();
  const [carried, setCarried] = useState<string | null>(null);
  const frame = useRef<React.ComponentRef<typeof View>>(null);
  const position = useRef(new Animated.ValueXY()).current;

  const scale = width / PIXELS.width;
  const height = PIXELS.height * scale;
  const grid = { left: PIXELS.left * scale, top: PIXELS.top * scale };
  const slotWidth = ((PIXELS.right - PIXELS.left) * scale) / BOX_COLUMNS;
  const slotHeight = ((PIXELS.bottom - PIXELS.top) * scale) / BOX_ROWS;
  // As in the game, each is larger than its place. Its drawing is in the lower part, so it goes up to stand in the middle.
  const sprite = PIXELS.icon * scale;
  const iconLeft = (slotWidth - sprite) / 2;
  const iconTop = (slotHeight - sprite) / 2 - ICON_LOW * scale;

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
  const picked = owned.find(({ id }) => id === selectedId);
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
      {/* On the plate the games keep for it, with an arrow at each side. */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: PIXELS.plate * scale, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Turn by={-1} label={t('boxes.previous')} onTurn={onTurn} />
        <EmText size={26} color={emerald.light} numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
          {name}
        </EmText>
        <Turn by={1} label={t('boxes.next')} onTurn={onTurn} />
      </View>
      {shown.map((mine) => {
        const count = counts.get(mine.id) ?? 1;
        return (
        <Pressable
          key={mine.id}
          onPress={() => onPick(mine)}
          delayLongPress={LONG_PRESS_MS}
          onLongPress={(event) => lift(mine.id, event)}
          onPressOut={() =>
            setTimeout(() => {
              if (!drag.current.moving) tools.stop();
            }, RELEASE_MS)
          }
          accessibilityRole="button"
          accessibilityLabel={`${speciesName(mine.species)}, ${t('pokemon.atLevel', { level: levelOf(mine.species, mine.exp) })}${mine.shiny ? `, ${t('pokemon.shiny')}` : ''}${mine.id === partnerId ? `, ${t('pokemon.partner')}` : ''}${count > 1 ? `, ${t('boxes.many', { count })}` : ''}`}
          accessibilityState={{ selected: mine.id === selectedId }}
          accessibilityHint={t('boxes.hint')}
          style={{
            position: 'absolute',
            left: grid.left + (mine.slot % BOX_COLUMNS) * slotWidth,
            top: grid.top + Math.floor(mine.slot / BOX_COLUMNS) * slotHeight,
            width: slotWidth,
            height: slotHeight,
            opacity: mine.id !== carried ? 1 : mine.box === box.box ? 0.25 : 0,
          }}
        >
          {/* What sticks out must not take the touches of its neighbours. */}
          <View pointerEvents="none" style={{ position: 'absolute', left: iconLeft, top: iconTop }}>
            <MonIcon species={mine.species} size={sprite} />
          </View>
          {mine.id === partnerId ? (
            <View style={{ position: 'absolute', left: 0, top: 0, backgroundColor: colors.surface, borderRadius: radius.pill, padding: 2 }}>
              <Sprite kind="item" name="vs-seeker" size={16} />
            </View>
          ) : null}
          {mine.shiny ? (
            // The small ones have no colours of their own.
            <EmText size={20} color={emerald.gold} shadow={emerald.lightShadow} style={{ position: 'absolute', right: 2, top: 0 }}>
              ★
            </EmText>
          ) : null}
          {count > 1 ? (
            <View style={{ position: 'absolute', right: 0, bottom: 0, minWidth: 20, alignItems: 'center', backgroundColor: colors.text, borderRadius: radius.pill, paddingHorizontal: 5 }}>
              <AppText variant="numberSmall" color={colors.surface}>
                {count}
              </AppText>
            </View>
          ) : null}
        </Pressable>
        );
      })}
      {picked && !inHand ? <Hand left={grid.left + (picked.slot % BOX_COLUMNS) * slotWidth + iconLeft} top={grid.top + Math.floor(picked.slot / BOX_COLUMNS) * slotHeight - sprite * 0.6} size={sprite} /> : null}
      {inHand ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', transform: [...position.getTranslateTransform(), { scale: 1.25 }] }}>
          <MonIcon species={inHand.species} size={sprite} />
          <Piece name="hand-grab" width={sprite} style={{ position: 'absolute', top: -sprite * 0.45 }} />
        </Animated.View>
      ) : null}
    </View>
  );
}

function Turn({ by, label, onTurn }: { by: 1 | -1; label: string; onTurn: (by: 1 | -1) => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={() => onTurn(by)} accessibilityRole="button" accessibilityLabel={label} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
      <EmText size={28} color={colors.text} shadow={null} style={by === -1 ? { transform: [{ scaleX: -1 }] } : undefined}>
        ▶
      </EmText>
    </Pressable>
  );
}

/** The game's hand, going up and down over the one it points at. */
function Hand({ left, top, size }: { left: number; top: number; size: number }) {
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || gone) return;
      loop = Animated.loop(Animated.sequence([4, 0].map((toValue) => Animated.timing(bob, { toValue, duration: 320, useNativeDriver: true }))));
      loop.start();
    });
    return () => {
      gone = true;
      loop?.stop();
    };
  }, [bob]);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left, top, transform: [{ translateY: bob }] }}>
      <Piece name="hand" width={size} />
    </Animated.View>
  );
}
