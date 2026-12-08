import React, { useState } from 'react';
import { Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { SettingRow } from './Rows';
import { t } from './kit';

/** One row for app updates: shows the state, and a tap checks (or restarts when an update is ready). `onMessage` gets a sentence to show. */
export default function UpdateRow({ onMessage }) {
  const u = Updates.useUpdates();
  const [working, setWorking] = useState(false);
  const live = Updates.isEnabled && Platform.OS !== 'web';
  const busy = working || u.isChecking || u.isDownloading;

  const check = async () => {
    onMessage('');
    setWorking(true);
    try {
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) onMessage(t('You have the latest version.'));
      else { await Updates.fetchUpdateAsync(); onMessage(t('Update downloaded. Restart to use it.')); }
    } catch { onMessage(t('Could not check for updates. Check your internet and try again.')); }
    setWorking(false);
  };
  const restart = () => Updates.reloadAsync().catch(() => onMessage(t('Could not restart. Close and open the app.')));

  if (!live) return <SettingRow icon="🔄" title="App updates" sub="Work in the installed app only" chevron={false} />;
  if (u.isUpdatePending) return <SettingRow icon="🔄" title="Update ready" sub="Tap to restart and use it" value="Restart" onPress={restart} />;
  return <SettingRow icon="🔄" title="App updates" sub={`Channel ${Updates.channel || '-'} · runtime ${Updates.runtimeVersion || '-'}`} value={busy ? (u.isDownloading && u.downloadProgress != null ? `${Math.round(u.downloadProgress * 100)}%` : 'Checking…') : 'Check now'} disabled={busy} onPress={check} />;
}
