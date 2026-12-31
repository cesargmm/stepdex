import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';

import { EmText } from '@/components/emerald/EmText';
import { Avatar, AVATARS } from '@/domain/avatars';
import { AVATAR_SPRITES } from '@/services/sprites/registry.generated';
import { emerald } from '@/theme/emerald';

/** The user's character, each with its portrait and as it walks on the map. */
export function AvatarPicker({ value, onChange }: { value: Avatar | null; onChange: (avatar: Avatar) => void }) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('avatar.title')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {AVATARS.map((avatar) => {
        const selected = avatar === value;
        return (
          <Pressable
            key={avatar} onPress={() => onChange(avatar)} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={t(`avatar.${avatar}`)}
            style={{
              flexBasis: '46%', flexGrow: 1, alignItems: 'center', borderRadius: 8, borderWidth: 4, paddingBottom: 4,
              borderColor: selected ? emerald.red : emerald.windowEdge, backgroundColor: selected ? emerald.bagRim : emerald.paper,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
              <Image source={AVATAR_SPRITES[`${avatar}-front`]} fadeDuration={0} accessible={false} style={{ width: 104, height: 104 }} />
              <Image source={AVATAR_SPRITES[`${avatar}-down0`]} fadeDuration={0} accessible={false} style={{ width: 26, height: 52, marginLeft: -8 }} />
            </View>
            <EmText size={22} numberOfLines={1} adjustsFontSizeToFit>{t(`avatar.${avatar}`)}</EmText>
          </Pressable>
        );
      })}
    </View>
  );
}
