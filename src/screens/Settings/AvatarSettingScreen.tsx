import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { AvatarPicker } from '@/components/AvatarPicker';
import { HeaderIcon } from '@/components/HeaderIcon';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { useAvatar } from '@/components/useAvatar';
import { useSettingsStore } from '@/state/useSettingsStore';

/** Changes who the user is. */
export function AvatarSettingScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const update = useSettingsStore((state) => state.update);
  return (
    <Screen title={t('avatar.title')} onBack={navigation.goBack} headerIcon={<HeaderIcon item="vs-seeker" />}>
      <Card>
        <AvatarPicker value={useAvatar()} onChange={(avatar) => update({ avatar })} />
      </Card>
    </Screen>
  );
}
