/** Automatic backup to the chosen folder: when the app opens or comes back, if one is due (daily / weekly). */
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useStore } from '../state/store';
import { isDue, keepOf } from '../logic/folderBackupCore';
import { backupToFolder, folderBackupSupported, loadBackupLock, migrateBackupLock } from './backup';

/** Runs one backup and puts the outcome into db.settings (last time and file list, or the error). */
export async function runFolderBackup(db, update) {
  const s = db.settings || {};
  try {
    const lock = await loadBackupLock(s);                 // throws when a password was set but its key is gone: never saves an unlocked file by accident
    const r = await backupToFolder(db, s.backupFolder, s.backupFiles, keepOf(s), new Date(), lock);
    update((d) => ({ ...d, settings: { ...d.settings, backupLast: r.at, backupFiles: r.files, backupError: '' } }));
    return { ok: true, name: r.name };
  } catch (e) {
    const message = e?.message || 'The backup did not work.';
    update((d) => ({ ...d, settings: { ...d.settings, backupError: message } }));
    return { ok: false, message };
  }
}

export default function AutoFolderBackup() {
  const { db, update } = useStore();
  const latest = useRef(db);
  const busy = useRef(false);
  useEffect(() => { latest.current = db; }, [db]);
  useEffect(() => {
    if (Platform.OS !== 'android' || !folderBackupSupported()) return undefined;
    const check = async () => {
      const cur = latest.current;
      if (busy.current || !cur || !isDue(cur.settings)) return;
      busy.current = true;
      try { await runFolderBackup(cur, update); } finally { busy.current = false; }
    };
    migrateBackupLock(latest.current?.settings).then((pub) => { if (pub) update((d) => ({ ...d, settings: { ...d.settings, backupLock: pub } })); });
    const first = setTimeout(check, 8000);                // not while the app is still starting
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') check(); });
    return () => { clearTimeout(first); sub.remove(); };
  }, [update]);
  return null;
}
