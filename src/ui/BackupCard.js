import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useStore } from '../state/store';
import { SettingRow, Divider, PickRow } from './Rows';
import { exportBackup, pickBackup, prepareImport, chooseBackupFolder, folderBackupSupported } from '../services/backup';
import { runFolderBackup } from '../services/folderBackup';
import { AUTO_CHOICES, KEEP_CHOICES, keepOf } from '../logic/folderBackupCore';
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

  const set = (patch) => update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  const st = db.settings || {};
  const folder = st.backupFolder;
  const pickFolder = async () => {
    onMessage('');
    try {
      const f = await chooseBackupFolder(folder);
      if (f) { set({ backupFolder: f, backupFiles: folder?.uri === f.uri ? st.backupFiles : [], backupError: '', backupAuto: st.backupAuto || 'daily' }); onMessage(`Backup folder: ${f.name}. A backup is made ${(st.backupAuto || 'daily') === 'weekly' ? 'every week' : 'every day'} when you open the app.`); }
    } catch (e) { onMessage(e?.message || 'Could not open the folder picker.'); }
  };
  const backupNow = async () => {
    setBusy('folder'); onMessage('');
    const r = await runFolderBackup(db, update);
    onMessage(r.ok ? `Saved ${r.name} in ${folder?.name || 'the folder'}.` : r.message);
    setBusy('');
  };
  const lastText = st.backupLast ? `Last: ${new Date(st.backupLast).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'No backup made yet';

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
      {folderBackupSupported() ? (
        <>
          <Divider />
          <SettingRow key="folder" icon="📁" title="Backup folder" sub={st.backupError || (folder ? `${folder.name} · keeps ${keepOf(st) ? `the newest ${keepOf(st)}` : 'every backup'}` : 'Pick a folder: Google Drive, memory card or any folder')} value={folder ? 'Change' : 'Pick'} disabled={!!busy} onPress={pickFolder} />
          {folder ? (
            <>
              <Divider />
              <PickRow icon="🔁" title="Automatic backup" value={st.backupAuto || 'daily'} display={(AUTO_CHOICES.find(([k]) => k === (st.backupAuto || 'daily')) || [])[1]} options={AUTO_CHOICES.map(([key, label]) => ({ key, label }))} onSelect={(k) => set({ backupAuto: k })} />
              <Divider />
              <PickRow icon="🗂️" title="Backups to keep" sheetTitle="How many backup files to keep" value={keepOf(st)} display={keepOf(st) ? `Newest ${keepOf(st)}` : 'All'} options={KEEP_CHOICES.map((k) => ({ key: k, label: k ? `Newest ${k}` : 'All (never delete)', sub: k ? 'Older files are deleted from the folder' : undefined }))} onSelect={(k) => set({ backupKeep: k })} />
              <Divider />
              <SettingRow key="now" icon="☁️" title="Back up now to the folder" sub={lastText} value={busy === 'folder' ? 'Saving…' : ''} disabled={!!busy} onPress={backupNow} />
            </>
          ) : null}
        </>
      ) : null}
      <Divider />
      <SettingRow key="import" icon="📥" title="Bring back a backup" sub="Add or replace from a saved file" value={busy === 'import' ? 'Importing…' : ''} disabled={!!busy} onPress={doImport} />
    </>
  );
}
