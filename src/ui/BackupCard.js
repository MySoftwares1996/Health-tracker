import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useStore } from '../state/store';
import { Card, T, Btn, Note } from './kit';
import { exportBackup, pickBackup, prepareImport } from '../services/backup';
import { applyBackup, describe } from '../logic/backupFile';

/** Save everything to one JSON file, or bring a saved file back. */
export default function BackupCard() {
  const { db, update } = useStore();
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);

  const doExport = async () => {
    setBusy('export'); setMsg(null);
    try { const name = await exportBackup(db); setMsg({ tone: 'ok', text: `Saved ${name}. Keep it somewhere safe, such as Drive or email.` }); }
    catch (e) { setMsg({ tone: 'warn', text: e?.message || 'Could not make the backup. Try again.' }); }
    setBusy('');
  };

  const doImport = async () => {
    setMsg(null);
    try {
      const got = await pickBackup();
      if (!got) return;
      const rows = describe(got.data);
      const apply = async (mode) => {
        setBusy('import');
        try {
          const { data, missing } = await prepareImport(got);
          update((d) => applyBackup(d, data, mode));
          setMsg({ tone: 'ok', text: `Done. ${mode === 'replace' ? 'Your data was replaced' : 'Your data was added'} from the backup.${missing ? ` ${missing} photo or PDF was not in the file${missing > 1 ? 's' : ''} you picked and was left out. Pick all the parts of the backup together to include them.` : ''}` });
        } catch (e) { setMsg({ tone: 'warn', text: e?.message || 'Could not read the backup.' }); }
        setBusy('');
      };
      Alert.alert('Bring back this backup?', `${rows.length ? `It has: ${rows.join(', ')}.\n\n` : ''}Add keeps what is on this phone and adds what is missing. Replace puts the backup in place of what is on this phone.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Add to my data', onPress: () => apply('merge') },
        { text: 'Replace', style: 'destructive', onPress: () => apply('replace') },
      ]);
    } catch (e) { setMsg({ tone: 'warn', text: e?.message || 'Could not read the backup.' }); }
  };

  return (
    <Card title="Backup">
      <T dim small style={{ marginBottom: 12 }}>Save everything you entered, with photos and PDFs, in one file. Bring it back any time, even on a new phone.</T>
      <Btn title={busy === 'export' ? 'Saving…' : 'Export my data'} icon="📤" disabled={!!busy} onPress={doExport} style={{ marginBottom: 10 }} />
      <Btn kind="plain" title={busy === 'import' ? 'Importing…' : 'Import a backup'} icon="📥" disabled={!!busy} onPress={doImport} />
      {msg ? <Note tone={msg.tone} icon={msg.tone === 'ok' ? '✓' : '⚠️'}>{msg.text}</Note> : null}
    </Card>
  );
}
