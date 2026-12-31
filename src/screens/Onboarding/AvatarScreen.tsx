import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvatarPicker } from '@/components/AvatarPicker';
import { EmText } from '@/components/emerald/EmText';
import { EmButton, EmHeader, MessageBox } from '@/components/emerald/kit';
import type { Avatar } from '@/domain/avatars';
import { useSettingsStore } from '@/state/useSettingsStore';
import { emerald } from '@/theme/emerald';

/** Who the user is, asked once. Settings changes it later. */
export function AvatarScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const update = useSettingsStore((state) => state.update);
  const [chosen, setChosen] = useState<Avatar | null>(null);
  return (
    <View style={{ flex: 1, backgroundColor: emerald.storage }}>
      <EmHeader title={t('avatar.title')} />
      <MessageBox>
        <EmText size={24} color={emerald.light}>{t('avatar.question')}</EmText>
      </MessageBox>
      <ScrollView contentContainerStyle={{ padding: 10 }}>
        <AvatarPicker value={chosen} onChange={setChosen} />
      </ScrollView>
      <View style={{ padding: 10, paddingBottom: insets.bottom + 10 }}>
        <EmButton
          label={chosen === null ? t('starter.choose') : t('starter.chooseName', { name: t(`avatar.${chosen}`) })}
          disabled={chosen === null} color={emerald.header} onPress={() => update({ avatar: chosen })}
        />
      </View>
    </View>
  );
}
