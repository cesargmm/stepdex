import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Share } from 'react-native';

import { WalkTracker } from '../../../modules/walk-tracker';
import { HeaderIcon } from '@/components/HeaderIcon';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { parseWalkLog, summarizeWalkLog } from '@/domain/walkLog';
import { formatNumber, formatPercent } from '@/theme/kitConfig';

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/** What counting steps costs: battery, location and how often Android stopped it. */
export function MeasurementScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const [log, setLog] = useState(() => WalkTracker?.readLog() ?? '');
  const summary = summarizeWalkLog(parseWalkLog(log));

  const clear = () =>
    Alert.alert(t('measure.clearQuestion'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          WalkTracker?.clearLog();
          setLog('');
        },
      },
    ]);

  return (
    <Screen
      title={t('measure.title')}
      onBack={navigation.goBack}
      headerIcon={<HeaderIcon item="scanner" />}
      footer={<Button label={t('measure.share')} variant="primary" size="large" disabled={!log} onPress={() => void Share.share({ message: log })} />}
    >
      <Card>
        <ListRow label={t('measure.time')} value={t('measure.hours', { value: formatNumber(summary.activeMs / HOUR_MS) })} />
        <ListRow label={t('measure.battery')} value={formatPercent(summary.batteryUsed / 100)} />
        <ListRow label={t('measure.gps')} value={t('measure.minutes', { value: formatNumber(summary.gpsMs / MINUTE_MS, 0) })} />
        <ListRow label={t('measure.encounters')} value={formatNumber(summary.encounters, 0)} />
        <ListRow label={t('measure.restarts')} value={formatNumber(summary.restarts, 0)} />
        {summary.lastGlyph ? <ListRow label={t('measure.lastGlyph')} value={summary.lastGlyph} /> : null}
        {summary.lastError ? <ListRow label={t('measure.lastError')} value={summary.lastError} /> : null}
      </Card>
      <Button label={t('measure.clear')} variant="danger" onPress={clear} />
    </Screen>
  );
}
