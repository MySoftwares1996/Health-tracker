import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useStore } from '../state/store';
import { SettingRow, Divider, PickRow } from './Rows';
import { exportBackup, pickBackup, prepareImport, chooseBackupFolder, folderBackupSupported, lockSupported, makeBackupLock, discardImport, saveBackupLock, forgetBackupLock, loadBackupLock, readNewestBackup, restoreFolderSupported } from '../services/backup';
import { usePasswordPrompt } from './PasswordPrompt';
import { runFolderBackup } from '../services/folderBackup';
import { AUTO_CHOICES, KEEP_CHOICES, keepOf } from '../logic/folderBackupCore';
import { applyBackup, describe } from '../logic/backupFile';

/** Backup rows: save everything to one JSON file, or bring a saved file back. `onMessage` gets a sentence to show. */
export default function BackupRows({ onMessage }) {
  const { db, update, blocked, unblock } = useStore();
  const [busy, setBusy] = useState('');
  const st = db.settings || {};
  const { ask, element } = usePasswordPrompt();
  const askOpen = () => ask({ title: 'This backup has a password', message: 'Type the password you chose when you made it.', okText: 'Open' });

  // The first backup without a password asks once whether to protect it: the file holds the records and photos in plain form.
  const offerPassword = () => new Promise((resolve) => {
    if (st.backupLock || st.backupAskedLock || !lockSupported()) { resolve('skip'); return; }
    set({ backupAskedLock: true });
    Alert.alert('Protect your backups?', 'A backup holds your health records and photos. Without a password, anyone who gets the file can read it. You can change this later in Settings.', [
      { text: 'Not now', style: 'cancel', onPress: () => resolve('skip') },
      { text: 'Set a password', onPress: () => resolve('set') },
    ], { cancelable: true, onDismiss: () => resolve('skip') });
  });

  const doExport = async () => {
    if ((await offerPassword()) === 'set') { await setPassword(); return; }
    setBusy('export'); onMessage('');
    try { const name = await exportBackup(db, await loadBackupLock(st)); update((d) => ({ ...d, settings: { ...d.settings, backupLast: new Date().toISOString() } })); onMessage(`Saved ${name}. Keep it somewhere safe, such as Drive or email.`); }
    catch (e) { onMessage(e?.message || 'Could not make the backup. Try again.'); }
    setBusy('');
  };

  const set = (patch) => update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  const folder = st.backupFolder;
  const pickFolder = async () => {
    onMessage('');
    try {
      const f = await chooseBackupFolder(folder);
      if (f) { set({ backupFolder: f, backupFiles: folder?.uri === f.uri ? st.backupFiles : [], backupError: '', backupAuto: st.backupAuto || 'daily' }); onMessage(`Backup folder: ${f.name}. A backup is made ${(st.backupAuto || 'daily') === 'weekly' ? 'every week' : 'every day'} when you open the app.`); }
      if (f && (await offerPassword()) === 'set') await setPassword();
    } catch (e) { onMessage(e?.message || 'Could not open the folder picker.'); }
  };
  const backupNow = async () => {
    setBusy('folder'); onMessage('');
    const r = await runFolderBackup(db, update);
    onMessage(r.ok ? `Saved ${r.name} in ${folder?.name || 'the folder'}.` : r.message);
    setBusy('');
  };
  const lastText = st.backupLast ? `Last: ${new Date(st.backupLast).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'No backup made yet';

  const setPassword = async () => {
    onMessage('');
    const pw = await ask({ title: st.backupLock ? 'Change the backup password' : 'Protect backups with a password', message: 'Backups you save from now on are locked with this password. Older backups stay as they are. If you forget it, a locked backup cannot be opened by anyone, so write it down.', confirm: true, okText: st.backupLock ? 'Change' : 'Lock backups' });
    if (!pw) return;
    setBusy('lock');
    try { set({ backupLock: await saveBackupLock(await makeBackupLock(pw)) }); onMessage('Done. New backups are locked with your password.'); }
    catch (e) { onMessage(e?.message || 'Could not set the password.'); }
    setBusy('');
  };
  const removePassword = () => Alert.alert('Turn the password off?', 'New backups will be saved without a password. Backups already made stay locked and still need the old password.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Turn off', style: 'destructive', onPress: () => { forgetBackupLock(); set({ backupLock: null }); onMessage('New backups are saved without a password.'); } },
  ]);
  const restoreFromFolder = async () => {
    onMessage(''); setBusy('newest');
    try {
      const got = await readNewestBackup(folder, askOpen);
      if (got) await review(got);
    } catch (e) { onMessage(e?.message || 'Could not read the backup.'); }
    setBusy('');
  };

  const doImport = async () => {
    onMessage('');
    try {
      const got = await pickBackup(askOpen);
      if (!got) return;
      await review(got);
    } catch (e) { onMessage(e?.message || 'Could not read the backup.'); }
  };
  const review = async (got) => {
    try {
      const rows = describe(got.data);
      const apply = async (mode) => {
        setBusy('import');
        try {
          const { data, missing } = await prepareImport(got);
          update((d) => applyBackup(d, data, mode));
          if (blocked) unblock();
          onMessage(`Done. ${mode === 'replace' ? 'Your data was replaced' : 'Your data was added'} from the backup.${missing ? ` ${missing} photo or PDF was not in the file${missing > 1 ? 's' : ''} you picked and was left out. Pick all the parts of the backup together to include them.` : ''}`);
        } catch (e) { onMessage(e?.message || 'Could not read the backup.'); }
        setBusy('');
      };
      Alert.alert('Bring back this backup?', `${rows.length ? `It has: ${rows.join(', ')}.\n\n` : ''}Add keeps what is on this phone and adds what is missing. Replace puts the backup in place of what is on this phone.`, [
        { text: 'Cancel', style: 'cancel', onPress: () => { discardImport(); } },
        { text: 'Add to my data', onPress: () => apply('merge') },
        { text: 'Replace', style: 'destructive', onPress: () => apply('replace') },
      ], { cancelable: true, onDismiss: () => { discardImport(); } });
    } catch (e) { onMessage(e?.message || 'Could not read the backup.'); }
  };

  return (
    <>
      {element}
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
              <SettingRow key="newest" icon="⏪" title="Restore the newest backup" sub={restoreFolderSupported() ? 'From this folder, in one tap' : 'Update the app to use this'} value={busy === 'newest' ? 'Opening…' : ''} disabled={!!busy || !restoreFolderSupported()} onPress={restoreFromFolder} />
              <Divider />
              <SettingRow key="now" icon="☁️" title="Back up now to the folder" sub={lastText} value={busy === 'folder' ? 'Saving…' : ''} disabled={!!busy} onPress={backupNow} />
            </>
          ) : null}
        </>
      ) : null}
      <Divider />
      {lockSupported() ? (
        <>
          <SettingRow key="lock" icon="🔐" title="Password for backups" sub={st.backupLock ? 'On · new backups are locked' : 'Off · files can be read'} value={st.backupLock ? 'Change' : 'Set'} disabled={!!busy} onPress={setPassword} />
          {st.backupLock ? <><Divider /><SettingRow key="unlock" icon="🔓" title="Turn the password off" sub="New backups will not be locked" disabled={!!busy} onPress={removePassword} /></> : null}
          <Divider />
        </>
      ) : null}
      <SettingRow key="import" icon="📥" title="Bring back a backup" sub="Add or replace from a saved file" value={busy === 'import' ? 'Importing…' : ''} disabled={!!busy} onPress={doImport} />
    </>
  );
}
