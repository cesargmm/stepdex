import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Image, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { fighterOf } from '@/domain/game/condition';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { PokemonType, speciesName } from '@/domain/pokedex';
import { ICON_SPRITES, INTERFACE_SPRITES } from '@/services/sprites/registry.generated';
import { emerald, STATUS_COLORS, TYPE_COLORS } from '@/theme/emerald';
import { useTheme } from '@/theme/ThemeProvider';

import { EmText } from './EmText';

/** A piece of the game's screens. */
export function Piece({ name, width, height = width, style }: { name: keyof typeof INTERFACE_SPRITES; width: number; height?: number; style?: object }) {
  return <Image source={INTERFACE_SPRITES[name]} fadeDuration={0} accessible={false} resizeMode="stretch" style={[{ width, height }, style]} />;
}

/** The small Pokémon of the boxes and the team. */
export function MonIcon({ species, size, frame = 0, dimmed = false }: { species: number; size: number; frame?: 0 | 1; dimmed?: boolean }) {
  return <Image source={ICON_SPRITES[species]?.[frame]} fadeDuration={0} accessible={false} style={{ width: size, height: size, opacity: dimmed ? 0.45 : 1 }} />;
}

/** Where a Pokémon's or an item's drawing stands, in the theme's own soft green. */
export function Portrait({ size, children }: { size: number; children?: React.ReactNode }) {
  const { colors, radius } = useTheme();
  return <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: colors.grass, alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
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

/** The game's health bar, or the blue one of the experience. In a battle it goes up and down little by little, in `slow` ms. */
export function Bar({ share, kind = 'hp', label, height = 6, slow = 0 }: { share: number; kind?: 'hp' | 'exp'; label: string; height?: number; slow?: number }) {
  const { t } = useTranslation();
  const full = Math.max(0, Math.min(1, share));
  const length = useRef(new Animated.Value(full)).current;
  useEffect(() => {
    if (slow === 0) length.setValue(full);
    else Animated.timing(length, { toValue: full, duration: slow, useNativeDriver: false }).start();
  }, [full, length, slow]);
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
        <Animated.View style={{ width: length.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), height: '100%', backgroundColor: fill, borderBottomWidth: 2, borderBottomColor: 'rgba(0,0,0,0.18)' }} />
      </View>
    </View>
  );
}

export function GenderMark({ gender }: { gender: string | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!gender) return null;
  return (
    <AppText variant="title" color={gender === 'male' ? colors.exp : colors.danger} accessibilityLabel={t(`pokemon.gender.${gender}`)}>
      {gender === 'male' ? '♂' : '♀'}
    </AppText>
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

/** One Pokémon of the team: the small one, its bar and its state. */
export function MonSlot({ species, level, hp, full, status, shiny = false, detail, disabled = false, onPress }: SlotProps) {
  const { t } = useTranslation();
  const { colors, radius, spacing } = useTheme();
  const state = hp === 0 ? 'fainted' : status;
  return (
    <Pressable
      onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      accessibilityLabel={[speciesName(species), t('pokemon.atLevel', { level }), `${hp}/${full}`, detail].filter(Boolean).join(', ')}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radius.md,
        backgroundColor: pressed ? colors.border : colors.surfaceSunken, opacity: disabled ? 0.5 : 1,
      })}
    >
      <MonIcon species={species} size={56} dimmed={hp === 0} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{`${speciesName(species)}${shiny ? ` · ${t('pokemon.shiny')}` : ''}`}</AppText>
          <AppText variant="number">{t('pokemon.atLevel', { level })}</AppText>
        </View>
        <Bar share={hp / full} label={`${speciesName(species)}: ${hp}/${full}`} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          {state ? <StatusTag status={state} /> : <View />}
          <AppText variant="numberSmall" color={colors.textMuted}>{`${hp}/${full}`}</AppText>
        </View>
        {detail ? <AppText variant="caption" color={colors.textMuted}>{detail}</AppText> : null}
      </View>
    </Pressable>
  );
}

/** The same for one of the user's. */
export function OwnSlot({ mine, detail, onPress }: { mine: OwnedPokemon; detail?: string; onPress: () => void }) {
  const { hp, stats, status } = fighterOf(mine);
  return <MonSlot species={mine.species} level={levelOf(mine.species, mine.exp)} hp={hp} full={stats.hp} status={status} shiny={mine.shiny} detail={detail} onPress={onPress} />;
}
