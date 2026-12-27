/** Fixes from the third audit: empty slots in damaged files, screen-time days of another shape, report numbers, undo, local date. */
import { cleanLists } from '../../src/logic/cleanLists.js';
import { assemble, DEFAULT_DB } from '../../src/logic/storeCore.js';
import { applyBackup } from '../../src/logic/backupFile.js';
import { trendOf, doctorReport } from '../../src/logic/doctorReport.js';
import { withDefaults, headline, series } from '../../src/logic/screenTimeCore.js';
import { markDose, dayKey } from '../../src/logic/medicineCore.js';
import { todayStatus } from '../../src/logic/medicineCore.js';

export async function run({ ck, section }) {
  section('Empty slots in a damaged file');
  const dirty = {
    medicines: { items: [null, { id: 'a', name: 'A' }, 5, 'x'], log: {} },
    healthMeasures: { people: [null], readings: [{ id: 'r', kind: 'bp' }, null], reports: [undefined] },
    habits: { items: [null], places: [null], log: {} },
    water: { log: { '2026-12-27': [null, { id: 'w', ml: 250 }, 'x'], '2026-12-26': [{ id: 'v', ml: 100 }] } },
    healthRecords: { patients: [null, { id: 'p', doctors: [null, { id: 'd', prescriptions: [null, { id: 'q' }], reports: [null], vaccinations: [] }] }] },
  };
  const clean = cleanLists(dirty);
  ck('null, numbers and text are removed from every list', clean.medicines.items.length === 1 && clean.healthMeasures.readings.length === 1 && clean.healthMeasures.people.length === 0 && clean.habits.items.length === 0 && clean.water.log['2026-12-27'].length === 1);
  ck('real entries inside nested lists are kept', clean.healthRecords.patients.length === 1 && clean.healthRecords.patients[0].doctors.length === 1 && clean.healthRecords.patients[0].doctors[0].prescriptions.length === 1 && clean.healthRecords.patients[0].doctors[0].prescriptions[0].id === 'q');
  ck('the original object is not changed', dirty.medicines.items.length === 4);
  const good = { medicines: { items: [{ id: 'a' }], log: {} }, water: { log: { '2026-12-27': [{ id: 'w' }] } }, healthRecords: { patients: [{ id: 'p', doctors: [{ id: 'd', prescriptions: [{ id: 'q' }] }] }] } };
  ck('clean data comes back as the very same object (nothing is saved again)', cleanLists(good) === good);
  ck('odd shapes are left alone, not crashed on', cleanLists(null) === null && cleanLists({ medicines: null, water: { log: 'x' }, healthRecords: { patients: 'x' } }) !== undefined);
  ck('loading the app cleans the lists', assemble({ medicines: { items: [null, { id: 'a', name: 'A' }], log: {} } }, {}).medicines.items.length === 1);
  const restored = applyBackup(DEFAULT_DB, { medicines: { items: [null, { id: 'a', name: 'A', times: ['08:00'] }], log: {} }, healthMeasures: { people: [], readings: [null] } }, 'merge');
  ck('restoring a damaged backup brings no empty slots in', restored.medicines.items.length === 1 && restored.healthMeasures.readings.length === 0);
  ck('screens can read the cleaned data without a crash', todayStatus(restored.medicines, '2026-12-27').total >= 0);

  section('Report numbers');
  const now = new Date(2026, 11, 27, 12);
  const bad = [{ id: '1', kind: 'bp', at: now.toISOString(), v: { sys: 120, dia: 'abc' } }];
  const t = trendOf(bad, 'bp', 90, now);
  ck('a blood pressure with no readable lower number has no NaN average', t && !('avgDia' in t) || Number.isFinite(t?.avgDia));
  const rep = JSON.stringify(doctorReport({ profile: { dob: '1990-01-01' }, healthMeasures: { people: [], readings: bad }, medicines: { items: [], log: {} } }, 'me', now, 180));
  ck('the doctor report never prints "undefined" or "NaN" for it', !/undefined|NaN/.test(rep));

  section('Screen time days of another shape');
  const w = withDefaults({ days: { '2026-12-27': { screenMs: 3600000 }, '2026-12-26': 'oops', '2026-12-25': null, '2026-12-24': { apps: [{ pkg: 'a.b', ms: 120000 }], hours: [1], screenMs: 'many' } } });
  ck('every saved day gets 24 hours, a list of apps and a number', Object.values(w.days).every((d) => d.hours.length === 24 && Array.isArray(d.apps) && Number.isFinite(d.screenMs)));
  ck('a day that was fine is left exactly as it is', (() => { const ok = { apps: [], hours: new Array(24).fill(0), screenMs: 5, readAt: 7 }; return withDefaults({ days: { '2026-12-27': ok } }).days['2026-12-27'] === ok; })());
  ck('headline and series work on rebuilt days', !!headline(w, now) && series(w, '2026-12-27', 7).length === 7);

  section('Undo a dose and the local date');
  const state = { items: [{ id: 'm', name: 'M', times: ['08:00'], startDate: '2026-01-01', active: true, stock: 10, perDose: 1 }], log: {} };
  const day = '2026-12-27';
  const taken = markDose(state, day, 'm', '08:00', 'taken', now);
  const undone = markDose(taken, day, 'm', '08:00', null, now);
  ck('undo of a fresh Taken clears the dose and gives the tablet back', !undone.log[day] && undone.items[0].stock === 10);
  const skipped = markDose(state, day, 'm', '08:00', 'skipped', now);
  const takenAfterSkip = markDose(skipped, day, 'm', '08:00', 'taken', now);
  const back = markDose(takenAfterSkip, day, 'm', '08:00', 'skipped', now);
  ck('undo of Taken after Skipped puts it back to Skipped, stock restored', back.log[day].m['08:00'].status === 'skipped' && back.items[0].stock === 10);
  ck('the local date key is the phone\'s own day, also just after midnight', dayKey(new Date(2026, 0, 1, 0, 30)) === '2026-01-01' && dayKey(new Date(2026, 11, 31, 23, 59)) === '2026-12-31');
}
