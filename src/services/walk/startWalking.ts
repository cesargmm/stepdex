import i18n from 'i18next';
import { Alert, Linking } from 'react-native';

import { WalkTracker } from '../../../modules/walk-tracker';

import { requestWalkPermissions } from './permissions';

/** Asks for what is missing and starts counting. */
export async function startWalking(): Promise<void> {
  if (!WalkTracker) return;
  await requestWalkPermissions();
  if (WalkTracker.start()) return;
  // Refused for good: Android no longer asks, so the phone's settings are the only way.
  Alert.alert(i18n.t('walk.activityNeeded'), undefined, [
    { text: i18n.t('common.cancel'), style: 'cancel' },
    { text: i18n.t('walk.openSettings'), onPress: () => void Linking.openSettings() },
  ]);
}
