/** Backup to a chosen folder: names, when one is due, the file list and trimming. */
import { folderLabel, stampName, isDue, addEntry, trim, dayOf, KEEP_BACKUPS } from '../../src/logic/folderBackupCore.js';

export async function run({ ck, section }) {
  section('Folder backup');
  const now = new Date(2026, 11, 21, 9, 0);
  ck('file name carries the day', stampName(now) === 'health-backup-2026-12-21');
  ck('a Drive folder is named Google Drive folder', folderLabel('content://com.google.android.apps.docs.storage/tree/abc123') === 'Google Drive folder');
  ck('a phone folder shows its path', folderLabel('content://com.android.externalstorage.documents/tree/primary%3ABackups%2FHealth') === 'Phone: Backups/Health');
  ck('an unknown address still gets a name', folderLabel('content://x.y/tree/zzz') === 'Selected folder');
  const folder = { uri: 'content://x/tree/1', name: 'F' };
  ck('no folder: nothing due', !isDue({ backupAuto: 'daily' }, now));
  ck('off: nothing due', !isDue({ backupFolder: folder, backupAuto: 'off' }, now));
  ck('daily, never made: due', isDue({ backupFolder: folder, backupAuto: 'daily' }, now));
  ck('daily, made today: not due', !isDue({ backupFolder: folder, backupAuto: 'daily', backupLast: new Date(2026, 11, 21, 1, 0).toISOString() }, now));
  ck('daily, made yesterday: due', isDue({ backupFolder: folder, backupAuto: 'daily', backupLast: new Date(2026, 11, 20, 23, 0).toISOString() }, now));
  ck('weekly, 3 days ago: not due', !isDue({ backupFolder: folder, backupAuto: 'weekly', backupLast: new Date(2026, 11, 18, 9, 0).toISOString() }, now));
  ck('weekly, 7 days ago: due', isDue({ backupFolder: folder, backupAuto: 'weekly', backupLast: new Date(2026, 11, 14, 9, 0).toISOString() }, now));
  ck('a broken date counts as due', isDue({ backupFolder: folder, backupAuto: 'daily', backupLast: 'nonsense' }, now));
  const a = addEntry([{ uri: 'u1', name: 'n1', day: '2026-12-20' }, { uri: 'u2', name: 'n2', day: '2026-12-21' }], { uri: 'u3', name: 'n3', day: '2026-12-21' });
  ck('same day replaces the earlier file', a.files.length === 2 && a.files[1].uri === 'u3' && a.replaced.length === 1 && a.replaced[0].uri === 'u2');
  const many = Array.from({ length: 10 }, (_, i) => ({ uri: `u${i}`, name: `n${i}`, day: dayOf(new Date(2026, 11, 1 + i)) }));
  const t = trim(many);
  ck('only the newest 7 stay', t.keep.length === KEEP_BACKUPS && t.drop.length === 3 && t.drop[0].uri === 'u0' && t.keep[6].uri === 'u9');
  ck('trim never drops everything', trim(many, 0).keep.length === 1);
}
