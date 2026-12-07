import React, { useState } from 'react';
import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { Screen, Card, T, Row, Btn, Pill, useTheme, t } from '../ui/kit';
import { shortDate } from '../logic/dateText';

/** App updates: new versions of the app's screens and logic arrive over the air, with no new APK. */
export default function AppUpdates() {
  const c = useTheme();
  const u = Updates.useUpdates();
  const [msg, setMsg] = useState('');
  const live = Updates.isEnabled && Platform.OS !== 'web';

  const check = async () => {
    setMsg('');
    try {
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) { setMsg(t('You have the latest version.')); return; }
      await Updates.fetchUpdateAsync();
      setMsg(t('Update downloaded. Restart to use it.'));
    } catch {
      setMsg(t('Could not check for updates. Check your internet and try again.'));
    }
  };
  const restart = () => Updates.reloadAsync().catch(() => setMsg(t('Could not restart. Close and open the app.')));

  const run = u.currentlyRunning;
  const busy = u.isChecking || u.isDownloading;
  return (
    <Screen edges={[]}>
      <Card title="App updates">
        {live ? (
          <>
            <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <T>{u.isUpdatePending ? t('An update is ready') : t('Up to date')}</T>
              <Pill text={u.isUpdatePending ? 'Ready' : 'OK'} tone={u.isUpdatePending ? 'warn' : 'ok'} />
            </Row>
            <T small dim>{run.isEmbeddedLaunch ? t('Running the version installed from the APK.') : `${t('Update from')} ${run.createdAt ? shortDate(run.createdAt.toISOString().slice(0, 10)) : ''}`}</T>
            <T small dim>{`${t('Channel')}: ${Updates.channel || '-'} · ${t('Runtime')}: ${Updates.runtimeVersion || '-'}`}</T>
            {u.isDownloading && u.downloadProgress != null ? <T small>{`${t('Downloading')} ${Math.round(u.downloadProgress * 100)}%`}</T> : null}
            {msg ? <T style={{ marginTop: 8 }}>{msg}</T> : null}
            <Row style={{ marginTop: 10 }}>
              {u.isUpdatePending ? <Btn title="Restart now" onPress={restart} /> : <Btn title={busy ? 'Checking…' : 'Check for updates'} disabled={busy} onPress={check} />}
            </Row>
            <T small dim style={{ marginTop: 10 }}>The app also checks by itself each time it opens. A downloaded update starts the next time you open the app.</T>
          </>
        ) : (
          <T color={c.dim}>{t('Updates work in the installed app only, not in the development preview.')}</T>
        )}
      </Card>
    </Screen>
  );
}
