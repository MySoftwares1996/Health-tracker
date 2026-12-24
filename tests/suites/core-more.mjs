/** Quiet hours for tools, health records helpers and the step pace card: rules that had no test here. */
import { toolQuietOf, withQuiet, quietActive, inToolQuiet, shiftOutOfQuiet, shiftAllOutOfQuiet, shiftTimeOfDay } from '../../src/logic/toolQuietCore.js';
import { mergeHealthRecords, recordsOf, allRecords, ageFrom, initialsOf, groupByMonth, packHealthRecords, unpackHealthRecords, allAttachments } from '../../src/logic/healthRecordsCore.js';
import { withDefaults as waterWith, reminderTimes as waterTimes } from '../../src/logic/water.js';
import { backupNudge } from '../../src/logic/folderBackupCore.js';
import { usualBy, paceCard, paceNotice, levelOf, goalGrid } from '../../src/logic/stepPaceCore.js';

const at = (h, m = 0, d = 23) => new Date(2026, 11, d, h, m);

export async function run({ ck, section }) {
  section('Quiet hours');
  const on = { enabled: true, from: '22:00', to: '07:00' };
  ck('bad times fall back to the defaults, good ones are tidied', toolQuietOf({ from: '25:99', to: '7:30' }).from === '22:00' && toolQuietOf({ to: '7:30' }).to === '07:30' && toolQuietOf(null).enabled === false);
  ck('off, or from equal to to, is never quiet', !quietActive({ enabled: false }) && !quietActive({ enabled: true, from: '10:00', to: '10:00' }) && !inToolQuiet({ enabled: false }, at(23)));
  ck('a window past midnight covers late night and early morning but not the day', inToolQuiet(on, at(23)) && inToolQuiet(on, at(2)) && !inToolQuiet(on, at(12)));
  ck('the start is inside and the end is outside', inToolQuiet(on, at(22, 0)) && !inToolQuiet(on, at(7, 0)) && inToolQuiet(on, at(6, 59)));
  ck('a daytime window works too', inToolQuiet({ enabled: true, from: '13:00', to: '15:00' }, at(14)) && !inToolQuiet({ enabled: true, from: '13:00', to: '15:00' }, at(16)));
  ck('a time inside moves to when the window ends, the next morning if it is late', shiftOutOfQuiet(on, at(23)).getTime() === at(7, 0, 24).getTime() && shiftOutOfQuiet(on, at(2)).getTime() === at(7, 0, 23).getTime());
  ck('a time outside stays, and the input date is not changed', (() => { const d = at(12); const r = shiftOutOfQuiet(on, d); return r.getTime() === d.getTime() && r !== d; })());
  ck('several times moved together keep each moment once, oldest first', (() => { const r = shiftAllOutOfQuiet(on, [at(23), at(1, 0, 24), at(12)]); return r.length === 2 && r[0] <= r[1]; })());
  ck('a daily time of day inside the window moves to its end', (() => { const r = shiftTimeOfDay(on, 23, 0); return r.hour === 7 && r.minute === 0; })());
  ck('withQuiet applies a change and keeps the rest', withQuiet(on, { to: '06:00' }).to === '06:00' && withQuiet(on, { to: '06:00' }).enabled === true);

  section('Health records');
  const rec = (id, date, extra = {}) => ({ id, date, title: id, attachments: [], ...extra });
  const hr = { patients: [{ id: 'p1', name: 'Asha Rao', dob: '2000-05-10', doctors: [{ id: 'd1', name: 'Dr A', prescriptions: [rec('r1', '2026-10-05')], reports: [rec('r2', '2026-11-20')] }] }] };
  ck('records of a person are newest first, each with doctor and type', recordsOf(hr.patients[0]).map((x) => x.doc.id).join() === 'r2,r1' && recordsOf(hr.patients[0])[0].doctor.id === 'd1');
  ck('records of everyone carry the person', allRecords(hr.patients)[0].patient.id === 'p1');
  ck('age counts whole years and waits for the birthday', ageFrom('2000-05-10', new Date(2026, 4, 9)) === 25 && ageFrom('2000-05-10', new Date(2026, 4, 10)) === 26 && ageFrom('2030-01-01', new Date(2026, 4, 10)) === null && ageFrom('', new Date()) === null);
  ck('initials come from the first two words', initialsOf('Amma Rao') === 'AR' && initialsOf('Self') === 'S' && initialsOf('') === '?');
  const merged = mergeHealthRecords(hr, { patients: [{ id: 'p1', doctors: [{ id: 'd1', prescriptions: [rec('r1', '2026-10-05'), rec('r3', '2026-12-01')] }] }, { id: 'p2', name: 'New', doctors: [] }] });
  ck('merging adds new records and people without duplicating or losing any', merged.patients.length === 2 && recordsOf(merged.patients[0]).length === 3 && recordsOf(merged.patients[0]).filter((x) => x.doc.id === 'r1').length === 1);
  ck('records group under month headings, newest first', (() => { const g = groupByMonth(recordsOf(hr.patients[0])); return g.length === 2 && /November 2026/.test(JSON.stringify(g[0])); })());
  const withFiles = { patients: [{ id: 'p', doctors: [{ id: 'd', prescriptions: [rec('a', '2026-01-01', { attachments: [{ uri: 'file:///x/one.jpg', name: 'one.jpg' }, { uri: 'file:///x/two.pdf', name: 'two.pdf' }] })] }] }] };
  ck('every attached file is found', allAttachments(withFiles.patients).length === 2);
  const packed = await packHealthRecords(withFiles, async (u) => `B64(${u})`);
  ck('packing puts the file contents into the backup and leaves the original alone', JSON.stringify(packed).includes('B64(file:///x/one.jpg)') && !JSON.stringify(withFiles).includes('B64('));
  const written = [];
  const restored = await unpackHealthRecords(packed, async (b64, ext) => { written.push(b64); return `file:///restored/${written.length}.${ext}`; });
  ck('unpacking writes each file back and points the record at the new place', written.length === 2 && JSON.stringify(restored).includes('file:///restored/1.jpg') && JSON.stringify(restored).includes('file:///restored/2.pdf') && !JSON.stringify(restored).includes('B64('));

  section('Step pace card');
  const day = '2026-12-23';
  const hourly = {}; const daily = {};
  for (let i = 1; i <= 5; i++) { const d = `2026-12-${String(23 - i).padStart(2, '0')}`; hourly[d] = { 7: 1000, 9: 1500 }; daily[d] = 7000; }
  ck('the usual steps by 10 am are the average of earlier days with hourly records', usualBy(hourly, daily, day, 10) === 2500);
  ck('with too few hourly days the average day is spread over waking hours (nothing before 6 am)', usualBy({}, { '2026-12-22': 6000, '2026-12-21': 8000 }, day, 6) === 0 && usualBy({}, { '2026-12-22': 6000, '2026-12-21': 8000 }, day, 23) === 7000 && usualBy({}, {}, day, 12) === 0);
  ck('the card shows when far behind the usual pace', paceCard({ steps: 300, goal: 8000, hourly, daily, day, hour: 10 })?.usual === 2500);
  ck('it stays hidden when close to usual, after the goal, outside daytime, hidden for the day or snoozed', paceCard({ steps: 2000, goal: 8000, hourly, daily, day, hour: 10 }) === null && paceCard({ steps: 9000, goal: 8000, hourly, daily, day, hour: 10 }) === null && paceCard({ steps: 0, goal: 8000, hourly, daily, day, hour: 8 }) === null && paceCard({ steps: 0, goal: 8000, hourly, daily, day, hour: 10, settings: { stepPaceOff: day } }) === null && paceCard({ steps: 0, goal: 8000, hourly, daily, day, hour: 10, now: 1000, settings: { stepPaceUntil: 5000 } }) === null);
  const base = Date.UTC(2026, 11, 23, 5, 0);
  ck('at most two notices a day, two hours apart, in daytime only', paceNotice({ rec: null, day, hour: 11, now: base }) === true && paceNotice({ rec: { day, count: 2, at: 0 }, day, hour: 15, now: base }) === false && paceNotice({ rec: { day, count: 1, at: base - 60 * 60000 }, day, hour: 15, now: base }) === false && paceNotice({ rec: { day, count: 1, at: base - 3 * 3600000 }, day, hour: 15, now: base }) === true && paceNotice({ rec: null, day, hour: 22, now: base }) === false);
  ck('day levels: future, under a quarter, under half, under goal, reached', levelOf(0, 8000, true) === -1 && levelOf(1000, 8000) === 0 && levelOf(3000, 8000) === 1 && levelOf(6000, 8000) === 2 && levelOf(8000, 8000) === 3);

  section('Backup reminder');
  const nd = new Date(2026, 11, 23);
  const mine = { profile: { displayName: 'K' } };
  ck('nothing to protect yet: no reminder', backupNudge({}, nd) === null);
  ck('data but never backed up: the reminder says it is only on this phone', /only on this phone/.test(backupNudge(mine, nd).title));
  ck('a backup in the last week: no reminder', backupNudge({ ...mine, settings: { backupLast: new Date(2026, 11, 20).toISOString() } }, nd) === null);
  ck('a backup 10 days ago: the reminder counts the days', /10 days ago/.test(backupNudge({ ...mine, settings: { backupLast: new Date(2026, 11, 13).toISOString() } }, nd).sub));
  ck('an automatic backup that is only a little late is given time, a long-stuck one is not', backupNudge({ ...mine, settings: { backupLast: new Date(2026, 11, 13).toISOString(), backupFolder: { uri: 'content://x' }, backupAuto: 'daily' } }, nd) === null && backupNudge({ ...mine, settings: { backupLast: new Date(2026, 11, 1).toISOString(), backupFolder: { uri: 'content://x' }, backupAuto: 'daily' } }, nd) !== null);

  section('Water reminders after a drink');
  const wn = new Date(2026, 11, 23, 10, 40);
  const wbase = { remind: { enabled: true, from: '08:00', to: '21:00', everyMin: 60 }, log: {} };
  const plain = waterTimes(wbase, wn, 1).map((d) => d.getHours() * 60 + d.getMinutes());
  const drank = waterTimes({ ...wbase, log: { '2026-12-23': [{ id: 'd1', at: new Date(2026, 11, 23, 10, 45).toISOString(), ml: 250, kind: 'water' }] } }, wn, 1).map((d) => d.getHours() * 60 + d.getMinutes());
  ck('a reminder due 15 minutes after a drink is skipped, later ones stay', plain.includes(660) && !drank.includes(660) && drank.length > 5 && drank[0] > 660);
  ck('a drink hours ago does not remove the coming reminder', waterTimes({ ...wbase, log: { '2026-12-23': [{ id: 'd1', at: new Date(2026, 11, 23, 8, 0).toISOString(), ml: 250, kind: 'water' }] } }, wn, 1)[0].getHours() === 11);
}
