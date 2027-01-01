import React from 'react';
import { Image, Pressable, View } from 'react-native';

import { MonIcon } from '@/components/emerald/kit';
import { useAvatar } from '@/components/useAvatar';
import { decorationOf, ENTRANCE, inOrder, Placed, Room } from '@/domain/base/decorations';
import { AVATAR_SPRITES, DECORATION_SPRITES, ROOM_SPRITES } from '@/services/sprites/registry.generated';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  room: Room;
  placed: readonly Placed[];
  partner: number | null;
  width: number;
  /** What is being placed, over the rest, and whether it fits there. */
  ghost: (Placed & { fits: boolean }) | null;
  accessibilityLabel: string;
  onPress: (x: number, y: number) => void;
}

/** A secret base from above, as in the game, with the user at the door. */
export function RoomView({ room, placed, partner, width, ghost, accessibilityLabel, onPress }: Props) {
  const { colors, radius } = useTheme();
  const avatar = useAvatar();
  const [columns, rows] = [room.rows[0].length, room.rows.length];
  const block = width / columns;
  const draw = ({ key, x, y }: Placed, i: number, opacity = 1) => {
    const what = decorationOf(key);
    if (!what) return null;
    // The big dolls are wider than the block they sit on.
    const wide = what.kind === 'doll' ? what.height : what.width;
    return (
      <Image
        key={i} source={DECORATION_SPRITES[key]} fadeDuration={0} accessible={false} resizeMode="stretch"
        style={{ position: 'absolute', left: (x - (wide - what.width) / 2) * block, top: y * block, width: wide * block, height: what.height * block, opacity }}
      />
    );
  };
  const shape = ghost && decorationOf(ghost.key);
  return (
    <Pressable
      onPress={({ nativeEvent }) => onPress(Math.floor(nativeEvent.locationX / block), Math.floor(nativeEvent.locationY / block))}
      accessibilityLabel={accessibilityLabel}
      style={{ width, height: rows * block, borderRadius: radius.lg, overflow: 'hidden', alignSelf: 'center' }}
    >
      {/* Touches are of the whole room: that is where they are measured from. */}
      <View pointerEvents="none" style={{ width, height: rows * block }}>
        <Image source={ROOM_SPRITES[room.key]} fadeDuration={0} accessible={false} resizeMode="stretch" style={{ width, height: rows * block }} />
        {inOrder(placed).map((one, i) => draw(one, i))}
        {partner === null ? null : (
          <View style={{ position: 'absolute', left: (ENTRANCE.x + 0.75) * block, top: (ENTRANCE.y - 0.75) * block }}>
            <MonIcon species={partner} size={block * 1.6} />
          </View>
        )}
        <Image
          source={AVATAR_SPRITES[`${avatar}-up0`]} fadeDuration={0} accessible={false} resizeMode="contain"
          style={{ position: 'absolute', left: (ENTRANCE.x - 0.5) * block, top: (ENTRANCE.y - 1) * block, width: 2 * block, height: 2 * block }}
        />
        {ghost && shape ? (
          <>
            {draw(ghost, -1, 0.85)}
            <View
              style={{
                position: 'absolute', left: ghost.x * block, top: ghost.y * block, width: shape.width * block, height: shape.height * block,
                borderWidth: 3, borderRadius: 4, borderColor: ghost.fits ? colors.primary : colors.danger,
              }}
            />
          </>
        ) : null}
      </View>
    </Pressable>
  );
}
