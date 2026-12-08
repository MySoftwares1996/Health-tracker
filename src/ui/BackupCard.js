import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useStore } from '../state/store';
import { SettingRow, Divider } from './Rows';
import { exportBackup, pickBackup, prepareImport } from '../services/backup';
import { applyBackup, describe } from '../logic/backupFile';

/** Backup rows: save everything to one JSON file, or bring a saved file back. `onMessage` gets a sentence to show. */
export default function BackupRows({ onMessage }) {
  const { db, update } = useStore();
  const [busy, setBusy] = useState('');

  const doExport = async () => {
    setBusy('export'); onMessage('');
    try { const name = await exportBackup(db); onMessage(`Saved ${name}. Keep it somewhere safe, such as Drive or email.`); }
    catch (e) { onMessage(e?.message || 'Could not make the backup. Try again.'); }
    setBusy('');
  };

  const doImport = async () => {
    onMessage('');
    try {
      const got = await pickBackup();
      if (!got) return;
      const rows = describe(got.data);
      const apply = async (mode) => {
        setBusy('import');
        try {
          const { data, missing } = await prepareImport(got);
          update((d) => applyBackup(d, data, mode));
          onMessage(`Done. ${mode === 'replace' ? 'Your data was replaced' : 'Your data was added'} from the backup.${missing ? ` ${missing} photo or PDF was not in the file${missing > 1 ? 's' : ''} you picked and was left out. Pick all the parts of the backup together to include them.` : ''}`);
        } catch (e) { onMessage(e?.message || 'Could not read the backup.'); }
        setBusy('');
      };
      Alert.alert('Bring back this backup?', `${rows.length ? `It has: ${rows.join(', ')}.\n\n` : ''}Add keeps what is on this phone and adds what is missing. Replace puts the backup in place of what is on this phone.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Add to my data', onPress: () => apply('merge') },
        { text: 'Replace', style: 'destructive', onPress: () => apply('replace') },
      ]);
    } catch (e) { onMessage(e?.message || 'Could not read the backup.'); }
  };

  return (
    <>
      <SettingRow key="export" icon="📤" title="Save a backup" sub="Everything in one file, with photos" value={busy === 'export' ? 'Saving…' : ''} disabled={!!busy} onPress={doExport} />
      <Divider />
      <SettingRow key="import" icon="📥" title="Bring back a backup" sub="Add or replace from a saved file" value={busy === 'import' ? 'Importing…' : ''} disabled={!!busy} onPress={doImport} />
    </>
  );
}
