/** Backup file: reading a backup set, filling photos back in, adding to or replacing the app's data. Made-up data only. */
import { readBackupFiles, resolveBlobs, applyBackup, mergeDeep, buildBackup, describe } from '../../src/logic/backupFile.js';

export async function run({ ck, section }) {
  section('Backup: reading a backup set');
  const att = (id, blob) => ({ id, name: `${id}.jpg`, kind: 'image', ext: 'jpg', base64: { $blob: blob } });
  const patients = [{ id: 'p1', name: 'Sam', doctors: [{ id: 'd1', name: 'Dr A', prescriptions: [{ id: 'r1', attachments: [att('a1', 'b0'), att('a2', 'b1')] }], reports: [], vaccinations: [] }] }];
  const core = { app: 'My_Personal_Tracker', kind: 'health-backup', exportedAt: '2026-12-08T09:00:00Z', data: { water: { log: [{ id: 'w1', ml: 250 }], goalMl: 2000 }, steps: { daily: { '2026-12-01': 5000 } }, healthRecords: { patients } } };
  const file = { core, pieces: [{ id: 'b0', n: 0, of: 2, data: 'AAA' }, { id: 'b0', n: 1, of: 2, data: 'BBB' }] };
  const got = readBackupFiles([file]);
  ck('data is found inside a backup set', got.data.water.goalMl === 2000);
  ck('pieces of one file are joined in order', got.blobs.b0 === 'AAABBB');
  const res = resolveBlobs(got.data.healthRecords, got.blobs);
  ck('a photo is filled in from its piece', res.healthRecords.patients[0].doctors[0].prescriptions[0].attachments[0].base64 === 'AAABBB');
  ck('a photo whose piece is in another file is counted missing', res.missing === 1);
  const second = readBackupFiles([file, { part: 2, pieces: [{ id: 'b1', n: 0, of: 1, data: 'CCC' }] }]);
  ck('picking the parts together finds every photo', resolveBlobs(second.data.healthRecords, second.blobs).missing === 0);
  ck('a plain whole backup is read too', readBackupFiles([core]).data.steps.daily['2026-12-01'] === 5000);
  ck('the old records-only file is read', readBackupFiles([{ patients }]).data.healthRecords.patients.length === 1);
  let threw = false; try { readBackupFiles([{ hello: 1 }]); } catch { threw = true; }
  ck('something that is not a backup is refused', threw);
  ck('a description lists what is inside', describe(got.data).some((r) => /photos and PDFs/.test(r)) && describe(got.data).some((r) => /days of steps/.test(r)));

  section('Backup: adding and replacing');
  const db = { water: { log: [{ id: 'w0', ml: 100 }], goalMl: 3000 }, steps: { daily: { '2026-12-02': 100 }, goal: 8000 }, profile: { displayName: 'Ravi' }, healthRecords: { patients: [] } };
  const merged = applyBackup(db, { ...got.data, healthRecords: res.healthRecords }, 'merge');
  ck('add: both drinks are kept', merged.water.log.length === 2);
  ck('add: the phone keeps its own goal', merged.water.goalMl === 3000);
  ck('add: step days from both', merged.steps.daily['2026-12-01'] === 5000 && merged.steps.daily['2026-12-02'] === 100);
  ck('add: name is untouched', merged.profile.displayName === 'Ravi');
  ck('add: the person arrives', merged.healthRecords.patients.length === 1);
  const again = applyBackup(merged, { ...got.data, healthRecords: res.healthRecords }, 'merge');
  ck('adding the same backup twice changes nothing', again.water.log.length === 2 && again.healthRecords.patients.length === 1);
  const replaced = applyBackup(db, got.data, 'replace');
  ck('replace: the backup goal wins', replaced.water.goalMl === 2000);
  ck('replace: name still kept', replaced.profile.displayName === 'Ravi');
  ck('mergeDeep keeps the phone value', mergeDeep({ a: 1 }, { a: 2, b: 3 }).a === 1);

  section('Backup: making a file');
  const out = await buildBackup({ ...db, healthRecords: { patients: [{ id: 'p', doctors: [{ id: 'd', prescriptions: [{ id: 'r', attachments: [{ id: 'a', uri: 'file:///x.jpg', name: 'x.jpg', kind: 'image' }] }], reports: [], vaccinations: [] }] }] } }, async () => 'ZZZ', new Date('2026-12-08T10:00:00Z'));
  ck('the file says what it is', out.kind === 'health-backup' && out.exportedAt.startsWith('2026-12-08'));
  ck('photos travel inside as base64', out.data.healthRecords.patients[0].doctors[0].prescriptions[0].attachments[0].base64 === 'ZZZ');
  ck('the app settings are not exported', out.data.settings === undefined);
}
