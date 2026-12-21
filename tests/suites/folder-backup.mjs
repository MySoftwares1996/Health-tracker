/** Backup to a chosen folder: names, when one is due, the file list and trimming. */
import { folderLabel, stampName, isDue, addEntry, trim, dayOf, KEEP_BACKUPS, keepOf } from '../../src/logic/folderBackupCore.js';

export async function run({ ck, section }) {
  section('Folder backup');
  const now = new Date(2026, 11, 21, 9, 0);
  ck('file name carries the day and the time', stampName(now) === 'health-backup-2026-12-21-090000');
  ck('two backups in one day have different names', stampName(new Date(2026, 11, 21, 9, 0, 5)) !== stampName(now));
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
  const a = addEntry([{ uri: 'u1', name: 'n1', day: '2026-12-21', at: '2026-12-21T03:00:00Z' }], { uri: 'u2', name: 'n2', day: '2026-12-21', at: '2026-12-21T09:00:00Z' });
  ck('a second backup on the same day is added, not replacing', a.length === 2 && a[0].uri === 'u1' && a[1].uri === 'u2');
  const many = Array.from({ length: 10 }, (_, i) => ({ uri: `u${i}`, name: `n${i}`, day: dayOf(new Date(2026, 11, 1 + i)), at: new Date(2026, 11, 1 + i, 9).toISOString() }));
  const t = trim(many);
  ck('only the newest 7 stay', t.keep.length === KEEP_BACKUPS && t.drop.length === 3 && t.drop[0].uri === 'u0' && t.keep[6].uri === 'u9');
  ck('keep 3 keeps the newest 3', trim(many, 3).keep.map((f) => f.uri).join() === 'u7,u8,u9' && trim(many, 3).drop.length === 7);
  ck('keep 0 means all: nothing is dropped', trim(many, 0).drop.length === 0 && trim(many, 0).keep.length === 10);
  const same = trim([{ uri: 'a', day: '2026-12-21', at: '2026-12-21T09:00:00Z' }, { uri: 'b', day: '2026-12-21', at: '2026-12-21T05:00:00Z' }, { uri: 'c', day: '2026-12-21', at: '2026-12-21T07:00:00Z' }], 1);
  ck('within a day the latest time wins', same.keep[0].uri === 'a' && same.drop.length === 2);
  ck('an old file without a time still sorts by its day', trim([{ uri: 'old', day: '2026-12-01' }, { uri: 'new', day: '2026-12-20', at: '2026-12-20T09:00:00Z' }], 1).keep[0].uri === 'new');
  ck('keepOf: default 7, a chosen number, 0 for all', keepOf({}) === KEEP_BACKUPS && keepOf({ backupKeep: 3 }) === 3 && keepOf({ backupKeep: 0 }) === 0);
}
