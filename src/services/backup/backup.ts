import i18n from 'i18next';
import { Alert } from 'react-native';

import { Backup, backupRepository, parseBackup } from '@/data/repositories/BackupRepository';
import { cityRepository } from '@/data/repositories/CityRepository';
import { applyLanguage } from '@/i18n';
import { pickFile, shareFile } from '@/services/files/files';
import { resetWalk, syncWalk } from '@/services/walk/sync';
import { useSettingsStore } from '@/state/useSettingsStore';
import { dayOf, formatDay } from '@/utils/format';

import { WalkTracker } from '../../../modules/walk-tracker';

async function reload(): Promise<void> {
  useSettingsStore.getState().load();
  await applyLanguage(useSettingsStore.getState().settings.language);
  resetWalk();
}

/** False when the phone has no way to share a file. */
export async function shareBackup(now: number): Promise<boolean> {
  // The steps the service still holds belong in the copy too.
  syncWalk(now);
  return shareFile(`stepdex-${formatDay(dayOf(now))}.json`, JSON.stringify(backupRepository.export(now)), 'application/json');
}

async function restore(backup: Backup): Promise<void> {
  backupRepository.restore(backup);
  cityRepository.repair();
  await reload();
}

const failed = (error: Error) => Alert.alert(i18n.t('settings.failed'), error.message);

/** Lets the user pick a backup, asks, and puts it in place of everything. */
export async function pickAndRestore(): Promise<void> {
  const t = i18n.t.bind(i18n);
  const file = await pickFile();
  if (!file) return;
  const backup = parseBackup(file.text);
  if (typeof backup === 'string') {
    Alert.alert(t(`settings.backup.${backup}`));
    return;
  }
  Alert.alert(t('settings.restoreQuestion'), t('settings.restoreBody'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('settings.restore'), style: 'destructive', onPress: () => void restore(backup).catch(failed) },
  ]);
}

export async function deleteEverything(): Promise<void> {
  WalkTracker?.stop();
  WalkTracker?.clearAlerts();
  backupRepository.deleteEverything();
  await reload();
}
