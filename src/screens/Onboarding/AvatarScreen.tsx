import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AvatarPicker } from '@/components/AvatarPicker';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { Avatar, avatarName } from '@/domain/avatars';
import { useSettingsStore } from '@/state/useSettingsStore';

/** Who the user is, asked once. Settings changes it later. */
export function AvatarScreen() {
  const { t, i18n } = useTranslation();
  const update = useSettingsStore((state) => state.update);
  const [chosen, setChosen] = useState<Avatar | null>(null);
  return (
    <Screen
      title={t('avatar.title')}
      footer={
        <Button
          label={chosen === null ? t('starter.choose') : t('starter.chooseName', { name: avatarName(chosen, i18n.language === 'es' ? 'es' : 'en') })}
          variant="primary" size="large" disabled={chosen === null} onPress={() => update({ avatar: chosen })}
        />
      }
    >
      <AppText>{t('avatar.question')}</AppText>
      <Card>
        <AvatarPicker value={chosen} onChange={setChosen} />
      </Card>
    </Screen>
  );
}
