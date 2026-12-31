import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleProp, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fighterOf } from '@/domain/game/condition';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { PokemonType, speciesName } from '@/domain/pokedex';
import { ICON_SPRITES, INTERFACE_SPRITES } from '@/services/sprites/registry.generated';
import { emerald, STATUS_COLORS, TYPE_COLORS } from '@/theme/emerald';
import { kitLabels } from '@/theme/kitConfig';

import { EmText } from './EmText';

/** A piece of the game's screens. */
export function Piece({ name, width, height = width, style }: { name: keyof typeof INTERFACE_SPRITES; width: number; height?: number; style?: object }) {
  return <Image source={INTERFACE_SPRITES[name]} fadeDuration={0} accessible={false} resizeMode="stretch" style={[{ width, height }, style]} />;
}

/** The small Pokémon of the boxes and the team. */
export function MonIcon({ species, size, frame = 0, dimmed = false }: { species: number; size: number; frame?: 0 | 1; dimmed?: boolean }) {
  return <Image source={ICON_SPRITES[species]?.[frame]} fadeDuration={0} accessible={false} style={{ width: size, height: size, opacity: dimmed ? 0.45 : 1 }} />;
}

/** Lines over the whole of its parent. */
export function Lines({ name }: { name: 'lines-male' | 'lines-female' | 'lines-team' | 'lines-frame' }) {
  return <Image source={INTERFACE_SPRITES[name]} resizeMode="repeat" fadeDuration={0} accessible={false} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />;
}

interface BoxProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** The game's white window. */
export function EmWindow({ children, style }: BoxProps) {
  return (
    <View style={{ backgroundColor: emerald.windowDark, borderRadius: 7, padding: 2 }}>
      <View style={{ backgroundColor: emerald.windowEdge, borderRadius: 5, padding: 3 }}>
        <View style={{ backgroundColor: emerald.windowRim, borderRadius: 3, padding: 2 }}>
          <View style={[{ backgroundColor: emerald.window, borderRadius: 2, padding: 8 }, style]}>{children}</View>
        </View>
      </View>
    </View>
  );
}

/** The window where a battle is told. */
export function MessageBox({ children, style }: BoxProps) {
  return (
    <View style={{ backgroundColor: emerald.windowDark, padding: 3 }}>
      <View style={{ backgroundColor: emerald.messageRim, borderRadius: 10, paddingVertical: 3, paddingHorizontal: 9 }}>
        <View style={[{ backgroundColor: emerald.messageDark, borderRadius: 7, borderWidth: 2, borderColor: emerald.message, paddingHorizontal: 12, paddingVertical: 8 }, style]}>{children}</View>
      </View>
    </View>
  );
}

/** A label of colour with white letters: a type, a state. */
export function Tag({ label, color, width }: { label: string; color: string; width?: number }) {
  return (
    <View style={{ backgroundColor: color, borderRadius: 4, borderBottomWidth: 2, borderBottomColor: 'rgba(0,0,0,0.25)', paddingHorizontal: 6, width, alignItems: 'center', alignSelf: 'flex-start' }}>
      <EmText size={18} color={emerald.light} numberOfLines={1} adjustsFontSizeToFit={width !== undefined}>
        {label.toUpperCase()}
      </EmText>
    </View>
  );
}

const TYPE_WIDTH = 86;
export function TypeTag({ type }: { type: PokemonType | 'unknown' }) {
  const { t } = useTranslation();
  return <Tag label={t(`types.${type}`)} color={TYPE_COLORS[type]} width={TYPE_WIDTH} />;
}

export function StatusTag({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Tag label={t(status === 'fainted' ? 'pokemon.fainted' : `status.${status}`)} color={STATUS_COLORS[status] ?? emerald.tag} />;
}

/** The game's health bar, or the blue one of the experience. */
export function Bar({ share, kind = 'hp', label, height = 6 }: { share: number; kind?: 'hp' | 'exp'; label: string; height?: number }) {
  const { t } = useTranslation();
  const full = Math.max(0, Math.min(1, share));
  const fill = kind === 'exp' ? emerald.exp : full > 0.5 ? emerald.hpGreen : full > 0.2 ? emerald.hpYellow : emerald.hpRed;
  return (
    <View
      accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(full * 100) }}
      style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: emerald.tag, borderRadius: 5, paddingLeft: 5, paddingRight: 2, paddingVertical: 1 }}
    >
      <EmText size={14} color={emerald.gold} shadow={null} style={{ marginRight: 4 }}>
        {t(kind === 'exp' ? 'pokemon.expShort' : 'pokemon.health')}
      </EmText>
      <View style={{ flex: 1, height: height + 4, borderWidth: 2, borderColor: emerald.light, borderRadius: 4, backgroundColor: emerald.healthTrack }}>
        <View style={{ width: `${full * 100}%`, height: '100%', backgroundColor: fill, borderBottomWidth: 2, borderBottomColor: 'rgba(0,0,0,0.18)' }} />
      </View>
    </View>
  );
}

export function GenderMark({ gender, size = 24 }: { gender: string | null; size?: number }) {
  const { t } = useTranslation();
  if (!gender) return null;
  return (
    <EmText size={size} color={gender === 'male' ? emerald.blue : emerald.red} accessibilityLabel={t(`pokemon.gender.${gender}`)}>
      {gender === 'male' ? '♂' : '♀'}
    </EmText>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  /** For one of several of which one is in force. */
  selected?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** The violet button of the game's menus. */
export function EmButton({ label, onPress, disabled = false, color = emerald.button, selected, accessibilityLabel = label, style }: ButtonProps) {
  return (
    <Pressable
      onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled, selected }}
      style={({ pressed }) => [
        {
          minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 3, borderColor: emerald.buttonEdge,
          backgroundColor: disabled ? emerald.buttonOff : color, opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <EmText color={emerald.light} size={22} style={{ textAlign: 'center' }}>
        {label}
      </EmText>
    </Pressable>
  );
}

interface HeaderProps {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
}

/** The violet band at the top of the game's screens. */
export function EmHeader({ title, onBack, right }: HeaderProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: emerald.header, borderBottomWidth: 3, borderBottomColor: emerald.windowDark }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 8, gap: 4 }}>
        {onBack ? (
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={kitLabels().back} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <EmText size={26} color={emerald.light} style={{ transform: [{ scaleX: -1 }] }}>
              ▶
            </EmText>
          </Pressable>
        ) : null}
        <EmText size={28} color={emerald.light} numberOfLines={1} accessibilityRole="header" style={{ flex: 1, marginLeft: onBack ? 0 : 8 }}>
          {title}
        </EmText>
        {right}
      </View>
    </View>
  );
}

/** A title on its colour and what goes under it, as in a Pokémon's pages. */
export function Section({ title, color, children }: { title: string; color: string; children: React.ReactNode }) {
  return (
    <View>
      <View style={{ backgroundColor: color, alignSelf: 'flex-start', minWidth: '45%', paddingHorizontal: 14, borderTopLeftRadius: 8, borderTopRightRadius: 8 }}>
        <EmText size={22} color={emerald.light} accessibilityRole="header">
          {title.toUpperCase()}
        </EmText>
      </View>
      <View style={{ backgroundColor: emerald.paper, borderRadius: 6, borderTopLeftRadius: 0, borderWidth: 2, borderColor: color, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

/** A name on its colour and what it is, on white. */
export function Fact({ label, value, color, children }: { label: string; value?: string; color: string; children?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', minHeight: 34 }}>
      <View style={{ width: '42%', backgroundColor: color, justifyContent: 'center', paddingHorizontal: 10 }}>
        <EmText size={20}>{label}</EmText>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4 }}>
        {value === undefined ? null : <EmText size={20} style={{ flexShrink: 1 }}>{value}</EmText>}
        {children}
      </View>
    </View>
  );
}

interface SlotProps {
  species: number;
  level: number;
  hp: number;
  full: number;
  status: string | null;
  shiny?: boolean;
  detail?: string;
  disabled?: boolean;
  onPress: () => void;
}

/** One Pokémon of the team's screen. */
export function MonSlot({ species, level, hp, full, status, shiny = false, detail, disabled = false, onPress }: SlotProps) {
  const { t } = useTranslation();
  const state = hp === 0 ? 'fainted' : status;
  return (
    <Pressable
      onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      accessibilityLabel={[speciesName(species), t('pokemon.atLevel', { level }), `${hp}/${full}`, detail].filter(Boolean).join(', ')}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6, borderRadius: 8, borderWidth: 3, borderColor: emerald.slotEdge, borderTopColor: emerald.slotLight,
        backgroundColor: hp === 0 ? emerald.slotFainted : pressed ? emerald.slotLight : emerald.slot, opacity: disabled ? 0.55 : 1,
      })}
    >
      <MonIcon species={species} size={56} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <EmText size={22} color={emerald.light} numberOfLines={1} style={{ flex: 1 }}>{`${speciesName(species)}${shiny ? ` · ${t('pokemon.shiny')}` : ''}`}</EmText>
          <EmText size={22} color={emerald.light}>{t('pokemon.atLevel', { level })}</EmText>
        </View>
        <Bar share={hp / full} label={`${speciesName(species)}: ${hp}/${full}`} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          {state ? <StatusTag status={state} /> : <View />}
          <EmText size={20} color={emerald.light}>{`${hp}/${full}`}</EmText>
        </View>
        {detail ? <EmText size={17} color={emerald.light}>{detail}</EmText> : null}
      </View>
    </Pressable>
  );
}

/** The same for one of the user's. */
export function OwnSlot({ mine, detail, onPress }: { mine: OwnedPokemon; detail?: string; onPress: () => void }) {
  const { hp, stats, status } = fighterOf(mine);
  return <MonSlot species={mine.species} level={levelOf(mine.species, mine.exp)} hp={hp} full={stats.hp} status={status} shiny={mine.shiny} detail={detail} onPress={onPress} />;
}
