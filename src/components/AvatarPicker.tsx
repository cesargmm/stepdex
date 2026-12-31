import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Avatar, AVATARS } from '@/domain/avatars';
import { AVATAR_SPRITES } from '@/services/sprites/registry.generated';
import { useTheme } from '@/theme/ThemeProvider';

/** The user's character, each with its portrait and as it walks on the map. */
export function AvatarPicker({ value, onChange }: { value: Avatar | null; onChange: (avatar: Avatar) => void }) {
  const { colors, radius, spacing } = useTheme();
  const { t } = useTranslation();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('avatar.title')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {AVATARS.map((avatar) => {
        const selected = avatar === value;
        return (
          <Pressable
            key={avatar} onPress={() => onChange(avatar)} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={t(`avatar.${avatar}`)}
            style={{
              flexBasis: '46%', flexGrow: 1, alignItems: 'center', borderRadius: radius.md, borderWidth: 2, paddingBottom: spacing.sm,
              borderColor: selected ? colors.primary : 'transparent', backgroundColor: selected ? colors.primarySoft : colors.surfaceSunken,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
              <Image source={AVATAR_SPRITES[`${avatar}-front`]} fadeDuration={0} accessible={false} style={{ width: 104, height: 104 }} />
              <Image source={AVATAR_SPRITES[`${avatar}-down0`]} fadeDuration={0} accessible={false} style={{ width: 26, height: 52, marginLeft: -8 }} />
            </View>
            <AppText variant="label" numberOfLines={1} adjustsFontSizeToFit>{t(`avatar.${avatar}`)}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
