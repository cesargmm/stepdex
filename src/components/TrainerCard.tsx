import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';

import type { WalkState } from '../../modules/walk-tracker';
import { Evolutions } from '@/components/Evolutions';
import { ExpBar } from '@/components/ExpBar';
import { Health } from '@/components/Health';
import { HpBar } from '@/components/HpBar';
import { LevelBadge } from '@/components/LevelBadge';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { useAvatar } from '@/components/useAvatar';
import { useTrainer } from '@/components/useTrainer';
import { avatarName } from '@/domain/avatars';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import { feetOf, trainerFeet } from '@/services/sprites';
import { PLACE_SPRITES } from '@/services/sprites/registry.generated';
import { useSettingsStore } from '@/state/useSettingsStore';
import { formatNumber } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';

interface Props {
  state: WalkState | undefined;
  partner: OwnedPokemon | null;
  /** It can evolve right now. */
  ready: boolean;
  badges: number;
  caught: number;
}

const FIGURE = 148;

/** Standing on its shadow: `feet` is how much of the drawing is empty under them. */
function Figure({ feet, children }: { feet: number; children: React.ReactNode }) {
  return (
    <View style={{ width: FIGURE, height: FIGURE }}>
      <Image source={PLACE_SPRITES.shadow} fadeDuration={0} accessible={false} resizeMode="stretch" style={{ position: 'absolute', left: FIGURE * 0.2, bottom: -7, width: FIGURE * 0.6, height: 16, opacity: 0.6 }} />
      <View style={{ transform: [{ translateY: feet * FIGURE }] }}>{children}</View>
    </View>
  );
}

/** The trainer card: who the user is, with the partner at their side, and how far both have come. */
export function TrainerCard({ state, partner, ready, badges, caught }: Props) {
  const { colors, radius, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const avatar = useAvatar();
  const mode = useSettingsStore((state) => state.settings.spriteMode);
  const { level, done, cost, steps } = useTrainer(state);
  const name = avatarName(avatar, i18n.language === 'es' ? 'es' : 'en');
  const left = t('trainerCard.toLevel', { count: cost - done, steps: formatNumber(cost - done, 0), level: level + 1 });
  const facts = [[t('trainerCard.steps'), steps], [t('trainerCard.badges'), badges], [t('trainerCard.caught'), caught]] as const;
  const title = (text: string, of: number) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
      <AppText variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>{text}</AppText>
      <LevelBadge level={of} />
    </View>
  );
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.grass, paddingVertical: spacing.md }}>
        <Pressable onPress={() => navigation.navigate('Avatar')} accessibilityRole="button" accessibilityLabel={name} accessibilityHint={t('avatar.change')}>
          <Figure feet={trainerFeet(avatar)}>
            <Sprite kind="trainer" name={avatar} size={FIGURE} />
          </Figure>
        </Pressable>
        {partner ? (
          <Pressable
            onPress={() => navigation.navigate('Pokemon', { id: partner.id })} accessibilityRole="button" accessibilityLabel={speciesName(partner.species)}
            style={{ marginLeft: -spacing.md }}
          >
            <Figure feet={feetOf(partner.species, mode)}>
              <Sprite kind="pokemon" name={partner.species} size={FIGURE} shiny={partner.shiny} />
            </Figure>
          </Pressable>
        ) : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        {title(name, level)}
        <HpBar kind="exp" share={done / cost} accessibilityLabel={left} />
        <AppText variant="caption" color={colors.textMuted}>{left}</AppText>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {facts.map(([label, value]) => (
          <View key={label} style={{ flex: 1, alignItems: 'center', borderRadius: radius.md, backgroundColor: colors.surfaceSunken, paddingVertical: spacing.sm }}>
            <AppText variant="number" numberOfLines={1} adjustsFontSizeToFit>{formatNumber(value, 0)}</AppText>
            <AppText variant="caption" color={colors.textMuted}>{label}</AppText>
          </View>
        ))}
      </View>

      {partner ? (
        <>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <Pressable onPress={() => navigation.navigate('Pokemon', { id: partner.id })} accessibilityRole="button" accessibilityLabel={speciesName(partner.species)} style={{ gap: spacing.sm }}>
            {title(speciesName(partner.species), levelOf(partner.species, partner.exp))}
            <Health mine={partner} />
            <ExpBar species={partner.species} exp={partner.exp} />
          </Pressable>
          {ready ? <Evolutions mine={partner} onlyReady /> : null}
        </>
      ) : null}
    </Card>
  );
}
