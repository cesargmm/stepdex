import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Chip, ChipRow } from '@/components/ui/Chip';
import { Avatar, AVATAR_GROUPS, avatarName, AVATARS } from '@/domain/avatars';
import { AVATAR_SPRITES } from '@/services/sprites/registry.generated';
import { useTheme } from '@/theme/ThemeProvider';

const COLUMNS = 3;

/** Every trainer of Emerald, by what they are, each with its portrait and as it walks on the map. */
export function AvatarPicker({ value, onChange }: { value: Avatar | null; onChange: (avatar: Avatar) => void }) {
  const { colors, radius, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'es' ? 'es' : 'en';
  const [group, setGroup] = useState(AVATARS.find(({ key }) => key === value)?.group ?? 'hero');
  const some = AVATARS.filter((one) => one.group === group);
  // The last row keeps its columns.
  const gaps = (COLUMNS - (some.length % COLUMNS)) % COLUMNS;
  return (
    <View style={{ gap: spacing.md }}>
      <ChipRow>
        {AVATAR_GROUPS.map((one) => (
          <Chip key={one} label={t(`avatar.group.${one}`)} selected={one === group} onPress={() => setGroup(one)} />
        ))}
      </ChipRow>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('avatar.title')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {some.map(({ key }) => {
          const selected = key === value;
          const name = avatarName(key, language);
          return (
            <Pressable
              key={key} onPress={() => onChange(key)} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={name}
              style={{
                flexBasis: '30%', flexGrow: 1, alignItems: 'center', borderRadius: radius.md, borderWidth: 2, padding: spacing.xs, paddingBottom: spacing.sm,
                borderColor: selected ? colors.primary : 'transparent', backgroundColor: selected ? colors.primarySoft : colors.surfaceSunken,
              }}
            >
              <Image source={AVATAR_SPRITES[`${key}-front`]} fadeDuration={0} accessible={false} style={{ width: 84, height: 84 }} />
              <Image source={AVATAR_SPRITES[`${key}-down0`]} fadeDuration={0} accessible={false} resizeMode="contain" style={{ position: 'absolute', right: 2, top: 2, width: 20, height: 40 }} />
              <AppText variant="caption" numberOfLines={2} style={{ textAlign: 'center' }}>{name}</AppText>
            </Pressable>
          );
        })}
        {Array.from({ length: gaps }, (_, i) => <View key={i} style={{ flexBasis: '30%', flexGrow: 1 }} />)}
      </View>
    </View>
  );
}
