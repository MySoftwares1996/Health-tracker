/**
 * Stress test: 100,000+ records of realistic Indian data, plus deliberately bad data.
 * Runs on a separate in-memory database (never the phone's data):   npm run test:stress
 * Prints every check with PASS/FAIL and the time it took; exits 1 if anything fails.
 */
import { register } from 'node:module';
register('file:///' + new URL('../loader.mjs', import.meta.url).pathname.replace(/^\//, ''), import.meta.url);
const SRC = new URL('../../src/', import.meta.url).href;
const P = (p) => import(SRC + p);

const { createSaver, coreOf, assemble, SLICES, writeStored, loadAll, DEFAULT_DB, deepMerge, chunkPairs, CHUNK_CHARS } = await P('logic/storeCore.js');
const water = await P('logic/water.js');
const med = await P('logic/medicineCore.js');
const hm = await P('logic/healthMeasures.js');
const hr = await P('logic/healthRecordsCore.js');
const habit = await P('logic/habitCore.js');
const st = await P('logic/screenTimeCore.js');
const { healthDashboard } = await P('logic/healthDashboard.js');
const { weeklyReview, dailyScore, trendAlerts, usualTimes } = await P('logic/insightsCore.js');
const { doctorReport } = await P('logic/doctorReport.js');
const { splitBackup } = await P('logic/backupStream.js');
const { buildBackup, applyBackup, readBackupFiles } = await P('logic/backupFile.js');
const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;

// ---------- seeded random, so every run makes the same data ----------
let seed = 20261227;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[ri(0, arr.length - 1)];
const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const FIRST = ['Koteswara Rao', 'Lakshmi', 'Venkata Ramana', 'Sravani', 'Suresh', 'Anitha', 'Ramesh', 'Padmavathi', 'Mohammed Irfan', 'Fatima', 'Harpreet', 'Gurpreet Kaur', 'Arjun', 'Priya', 'Srinivas', 'Sunitha', 'Rajesh Kumar', 'Meena', 'Vikram', 'Deepa'];
const DOCS = ['Dr. Anil Reddy', 'Dr. Sunitha Rao', 'Dr. K. Prasad', 'Dr. Farhan Sheikh', 'Dr. Meera Iyer', 'Dr. R. Subramanian'];
const HOSP = ['Apollo Hospitals, Hyderabad', 'Yashoda Hospitals, Secunderabad', 'KIMS, Hyderabad', 'AIIMS, New Delhi', 'Narayana Health, Bengaluru', 'Sangareddy Area Hospital'];
const MEDS = ['Metformin 500 mg', 'Telmisartan 40 mg', 'Atorvastatin 10 mg', 'Thyronorm 50 mcg', 'Pantoprazole 40 mg', 'Vitamin D3 60000 IU'];
const NASTY = ['', '   ', '\u0000', '<script>alert(1)</script>', "Robert'); DROP TABLE users;--", '😀💊🇮🇳', 'తెలుగు ఔషధం', 'हिन्दी दवा', 'x'.repeat(10000), '𝔘𝔫𝔦𝔠𝔬𝔡𝔢', '\n\n\t', '₹1,00,000.50', 'null', 'undefined', 'NaN'];

// ---------- build 10 years of data ----------
const NOW = new Date(2026, 11, 27, 14, 30);
const DAYS = Number(process.env.STRESS_DAYS) || 3652;
const daily = {}, hourly = {}, wlog = {}, mlog = {}, hlog = {}, stDays = {};
const meds = MEDS.map((name, i) => ({ id: `m${i}`, name, dose: '1 tablet', times: i % 2 ? ['08:00', '20:00'] : ['09:00', '21:00'], startDate: '2017-01-01', active: true, stock: 1000, perDose: 1, person: '' }));
const habits = Array.from({ length: 6 }, (_, i) => ({ id: `h${i}`, name: ['No smoking', 'Less sugar', 'Walk 20 min', 'Read', 'Sleep by 11', 'No phone at night'][i], kind: i < 2 ? 'quit' : 'build', icon: '🏃', createdAt: '2017-01-01T00:00:00.000Z' }));
let records = 0;
for (let i = 0; i < DAYS; i++) {
  const d = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - i, 12); const k = key(d);
  daily[k] = ri(1500, 16000); records++;
  const hrs = {}; for (let h = 6; h < 22; h++) { hrs[h] = ri(0, 900); records++; } hourly[k] = hrs;
  const n = ri(5, 11);
  wlog[k] = Array.from({ length: n }, (_, j) => ({ id: `w${i}_${j}`, at: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 7 + j, ri(0, 59)).toISOString(), ml: pick([150, 200, 250, 250, 300, 500]), ...(rnd() < 0.15 ? { kind: pick(['tea', 'coffee']) } : {}) })); records += n;
  if (i < 3652) { mlog[k] = {}; for (const m of meds) { mlog[k][m.id] = {}; for (const t of m.times) { mlog[k][m.id][t] = rnd() < 0.9 ? { status: 'taken', at: new Date(d.getFullYear(), d.getMonth(), d.getDate(), +t.slice(0, 2), ri(0, 40)).toISOString(), used: 1 } : { status: 'skipped', at: d.toISOString() }; records++; } } }
  hlog[k] = {}; for (const h of habits) { hlog[k][h.id] = rnd() < 0.7 ? 'done' : 'missed'; records++; }
  stDays[k] = { screenMs: ri(60, 480) * 60000, apps: [], at: d.toISOString() }; records++;
}
const patients = Array.from({ length: 12 }, (_, p) => ({ id: `p${p}`, name: pick(FIRST) + ` ${p}`, relation: p ? pick(['Wife', 'Father', 'Mother', 'Son']) : 'Self', dob: `${ri(1950, 2015)}-${pad(ri(1, 12))}-${pad(ri(1, 28))}`, bloodGroup: pick(['A+', 'B+', 'O+', 'AB+', 'O-']),
  doctors: DOCS.map((name, di) => ({ id: `p${p}d${di}`, name, speciality: 'General', hospital: pick(HOSP), prescriptions: Array.from({ length: ri(20, 40) }, (_, j) => ({ id: `rx${p}_${di}_${j}`, title: `Visit ${j}`, date: `${ri(2017, 2026)}-${pad(ri(1, 12))}-${pad(ri(1, 28))}`, notes: 'BP 130/84, continue medicines', attachments: [] })), reports: Array.from({ length: ri(5, 12) }, (_, j) => ({ id: `rp${p}_${di}_${j}`, title: `Blood test ${j}`, date: `${ri(2017, 2026)}-${pad(ri(1, 12))}-${pad(ri(1, 28))}`, notes: '', attachments: [] })), vaccinations: [] })) }));
patients.forEach((p) => p.doctors.forEach((d) => { records += d.prescriptions.length + d.reports.length; }));
const readings = [];
for (let i = 0; i < Math.round(24000 * DAYS / 3652); i++) { const at = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - ri(0, DAYS - 1), ri(6, 22), ri(0, 59)); const kind = pick(['bp', 'sugar', 'weight', 'temp', 'spo2', 'pulse']);
  const v = { bp: { sys: ri(100, 170), dia: ri(60, 105) }, sugar: { value: ri(70, 260), type: pick(['fasting', 'post meal', 'random']) }, weight: { kg: ri(550, 950) / 10 }, temp: { c: ri(360, 395) / 10 }, spo2: { pct: ri(90, 100) }, pulse: { bpm: ri(50, 120) } }[kind];
  readings.push({ id: `r${i}`, personId: pick(['me', 'me', 'me', 'p1', 'p2']), kind, at: at.toISOString(), v }); }
records += readings.length;

const db = {
  ...DEFAULT_DB,
  profile: { ...DEFAULT_DB.profile, displayName: 'Koteswara Rao', dob: '1996-12-21', gender: 'male' },
  settings: { ...DEFAULT_DB.settings, welcomed: true },
  steps: { ...DEFAULT_DB.steps, daily, hourly, goal: 10000, heightCm: 172, weightKg: 74 },
  water: { ...DEFAULT_DB.water, goalMl: 2800, log: wlog },
  medicines: { items: meds, log: mlog },
  habits: { items: habits, places: [], log: hlog },
  healthMeasures: { people: [{ id: 'p1', name: 'Lakshmi', dob: '1970-03-04', gender: 'female' }, { id: 'p2', name: 'Venkata Ramana', dob: '1962-05-12', gender: 'male' }], readings },
  healthRecords: { patients },
  screenTime: { ...DEFAULT_DB.screenTime, days: stDays },
};

const plainMl = (arr = []) => arr.reduce((a, x) => a + Math.round(x.ml * (x.kind === 'tea' || x.kind === 'coffee' ? 0.8 : 1)), 0);   // independent of the app: tea and coffee count 80%
// ---------- test harness ----------
const rows = []; let failed = 0;
const fmt = (ms) => (ms < 1 ? '<1 ms' : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);
async function check(group, name, fn, { limitMs = 1000, repeat = 1 } = {}) {
  const t0 = performance.now(); let res, err;
  try { for (let i = 0; i < repeat; i++) res = await fn(); } catch (e) { err = e; }
  const ms = (performance.now() - t0) / repeat;
  const ok = !err && res !== false && ms <= limitMs;
  if (!ok) failed++;
  rows.push({ group, name, ok, ms, note: err ? `THREW ${err.message}` : res === false ? 'wrong result' : ms > limitMs ? `slower than ${limitMs} ms` : '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${group.padEnd(11)} ${name.padEnd(58)} ${fmt(ms).padStart(9)}${rows.at(-1).note ? '   <- ' + rows.at(-1).note : ''}`);
  return res;
}

if (process.env.STRESS_DUMP) { (await import('node:fs')).writeFileSync(process.env.STRESS_DUMP, JSON.stringify(db)); console.log('wrote', process.env.STRESS_DUMP, (JSON.stringify(db).length / 1e6).toFixed(1) + ' MB'); process.exit(0); }
console.log(`\nDataset: ${records.toLocaleString('en-IN')} records over ${DAYS} days (${(JSON.stringify(db).length / 1e6).toFixed(1)} MB as JSON)\n`);
if (DAYS === 3652 && records < 100000) { console.log('FAIL dataset smaller than 100,000 records'); process.exit(1); }

// ---------- 1. Saving and loading ----------
const writes = []; const memory = {};
const saver = createSaver({ write: async (w) => { for (const [k, v] of w) { memory[k] = v; writes.push(k); } } });
await check('Saving', 'first save of the whole database', () => saver.save(db), { limitMs: 3000 });
let cur = db;
await check('Saving', 'one new drink -> save (typical tap), avg of 20', async () => { cur = { ...cur, water: water.addDrink(cur.water, 250, new Date(), `s${Math.random()}`) }; await saver.save(cur); }, { limitMs: 250, repeat: 20 });
await check('Saving', 'unchanged state is not written again', async () => { writes.length = 0; await saver.save(cur); return writes.length === 0; });
await check('Saving', 'core JSON stays under the 2 MB cursor limit per piece', () => { const j = memory.MPT_DB_V1; return chunkPairs('MPT_DB_V1', j).every(([, v]) => v.length <= CHUNK_CHARS + 60); });
await check('Saving', 'write to phone storage and read it all back (roundtrip)', async () => {
  AsyncStorage.__reset();
  const parts = []; for (const s of SLICES) parts.push([s.key, JSON.stringify(s.read(db) ?? s.empty)]); parts.push(['MPT_DB_V1', JSON.stringify(coreOf(db))]);
  await writeStored(parts); const { core, slices } = await loadAll(); const back = assemble(core, slices);
  return JSON.stringify(back.steps.hourly) === JSON.stringify(db.steps.hourly) && back.water.log && Object.keys(back.water.log).length === Object.keys(db.water.log).length && back.healthMeasures.readings.length === readings.length && back.medicines.log && Object.keys(back.medicines.log).length === DAYS;
}, { limitMs: 8000 });
await check('Saving', 'refresh during save: 30 quick overlapping saves end with the last one', async () => {
  const disk = {}; const s2 = createSaver({ write: async (w) => { await new Promise((r) => setTimeout(r, ri(0, 5))); for (const [k, v] of w) disk[k] = v; } });
  let snap = db; const ps = [];
  for (let i = 0; i < 30; i++) { snap = { ...snap, water: { ...snap.water, goalMl: 2000 + i } }; ps.push(s2.save(snap)); }
  await Promise.all(ps); return JSON.parse(disk.MPT_DB_V1).water.goalMl === 2029;
}, { limitMs: 4000 });
await check('Saving', 'a failed write is retried by the next save', async () => {
  let fail = true; const disk = {}; const s3 = createSaver({ write: async (w) => { if (fail) throw new Error('disk full'); for (const [k, v] of w) disk[k] = v; } });
  const snap = { ...db, water: { ...db.water, goalMl: 3333 } }; await s3.save(snap); fail = false; await s3.save(snap); return JSON.parse(disk.MPT_DB_V1).water.goalMl === 3333;
});

// ---------- 2. Calculations checked against an independent count ----------
const dayStr = key(NOW);
await check('Water', 'total today equals a plain sum', () => water.totalOn(db.water, NOW) === plainMl(wlog[dayStr]));
await check('Water', 'last 7 days equals a plain sum for each day', () => water.lastDays(db.water, 7, NOW).every((d) => d.ml === plainMl(wlog[d.key])));
await check('Water', 'last 365 days fast and correct', () => { const r = water.lastDays(db.water, 365, NOW); return r.length === 365 && r.every((d) => d.ml === plainMl(wlog[d.key])); });
await check('Water', 'streak equals a plain count', () => { let n = 0; for (let i = 0; i < DAYS; i++) { const d = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - i); const ml = plainMl(wlog[key(d)]); if (ml >= db.water.goalMl) n++; else if (i > 0) break; else continue; } return water.streak(db.water, NOW) === n; });
await check('Water', 'add then remove a drink restores the exact total', () => { const w1 = water.addDrink(db.water, 333, NOW, 'zz1'); const w2 = water.removeDrink(w1, 'zz1', NOW); return water.totalOn(w2, NOW) === water.totalOn(db.water, NOW); });
await check('Water', 'double tap makes two separate drinks (no overwrite)', () => { const a = water.addDrink(water.addDrink(db.water, 250, NOW), 250, NOW); return water.totalOn(a, NOW) === water.totalOn(db.water, NOW) + 500; });
await check('Medicines', 'adherence 30 days equals a plain count', () => { const m = meds[0]; let due = 0, taken = 0; for (let i = 0; i < 30; i++) { const k = key(new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - i)); for (const t of m.times) { const when = new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8), +t.slice(0, 2), +t.slice(3)); if (when > NOW) continue; due++; if (mlog[k][m.id][t].status === 'taken') taken++; } } return med.adherence(db.medicines, m.id, 30, NOW) === Math.round((taken / due) * 100); });
await check('Medicines', 'adherence over 10 years', () => med.adherence(db.medicines, 'm0', DAYS, NOW) > 80);
await check('Medicines', 'today list with 6 medicines', () => med.todayStatus(db.medicines, dayStr).total === 12);
await check('Medicines', 'missed count 30 days', () => med.missedCount(db.medicines, 'm1', 30, NOW) >= 0);
await check('Medicines', 'pruneLog keeps only the last 120 days', () => Object.keys(med.pruneLog(db.medicines, 120, NOW).log).length <= 121);
await check('Medicines', 'tap Taken twice: first marks, second undoes, stock comes back', () => { const base = { ...db.medicines, items: meds.map((m) => ({ ...m, stock: 50 })), log: {} }; const a = med.markDose(base, dayStr, 'm0', '09:00', 'taken', NOW); const b = med.markDose(a, dayStr, 'm0', '09:00', 'taken', NOW); return a.log[dayStr].m0['09:00'].status === 'taken' && a.items[0].stock === 49 && !b.log[dayStr] && b.items[0].stock === 50; });
await check('Medicines', 'Skipped then Taken: the dose ends Taken and the stock drops once', () => { const base = { ...db.medicines, items: meds.map((m) => ({ ...m, stock: 50 })), log: {} }; const a = med.markDose(base, dayStr, 'm0', '09:00', 'skipped', NOW); const b = med.markDose(a, dayStr, 'm0', '09:00', 'taken', NOW); return b.log[dayStr].m0['09:00'].status === 'taken' && b.items[0].stock === 49; });
await check('Medicines', 'stock goes down by exactly one dose, never below zero', () => { const one = { ...db.medicines, items: [{ ...meds[0], stock: 1 }], log: {} }; const a = med.markDose(one, dayStr, 'm0', '09:00', 'taken', NOW); const b = med.markDose(a, dayStr, 'm0', '21:00', 'taken', NOW); return a.items[0].stock === 0 && b.items[0].stock >= 0; });
await check('Readings', 'filter one person + kind, newest first (24,000 readings)', () => { const r = hm.readingsOf(db.healthMeasures, 'me', 'bp'); return r.length === readings.filter((x) => x.personId === 'me' && x.kind === 'bp').length && r.every((x, i) => i === 0 || String(r[i - 1].at) >= String(x.at)); });
await check('Readings', 'latest reading per kind', () => Object.keys(hm.latestByKind(db.healthMeasures, 'me')).length > 0);
await check('Readings', 'add and remove a reading', () => { const a = hm.addReading(db.healthMeasures, { id: 'zz', personId: 'me', kind: 'bp', at: NOW.toISOString(), v: { sys: 120, dia: 80 } }); const b = hm.removeReading(a, 'zz'); return a.readings.length === readings.length + 1 && b.readings.length === readings.length; });
await check('Readings', 'flagged readings across everyone', () => Array.isArray(hm.flagged(db, NOW)));
await check('Records', 'group 12 patients\' visits by month (13,000+ visit records)', () => { const all = hr.allRecords(patients); const g = hr.groupByMonth(all); return g.reduce((a, x) => a + x.rows.length, 0) === all.length; });
await check('Habits', 'streak on 10 years of check-ins', () => habit.streak('h2', hlog.constructor === Object ? Object.fromEntries(Object.entries(hlog).map(([k, v]) => [k, v])) : hlog, dayStr) >= 0);
await check('Home', 'daily score', () => { const r = dailyScore(db, NOW); return Number.isFinite(r.score ?? r.total ?? 0); });
await check('Home', 'weekly review', () => !!weeklyReview(db, NOW));
await check('Home', 'trend alerts', () => Array.isArray(trendAlerts(db, NOW)));
await check('Home', 'usual medicine times', () => !!usualTimes(db.medicines, NOW));
await check('Charts', 'health dashboard (12-week charts)', () => !!healthDashboard(db, NOW, 0));
await check('Reports', 'doctor report, last 180 days', () => !!doctorReport(db, 'me', NOW, 180), { limitMs: 2000 });

// ---------- 3. Backup, export, import ----------
let backupJson = '';
await check('Backup', 'build the full backup for 100,000+ records', async () => { const b = await buildBackup(db, async () => ''); backupJson = JSON.stringify(b); return backupJson.length > 1e6; }, { limitMs: 5000 });
await check('Backup', 'split a backup for streaming', async () => !!(await splitBackup(db, NOW)), { limitMs: 3000 });
await check('Backup', 'restore: read the file and compare every section', async () => {
  const file = JSON.parse(backupJson); const data = file.data || file; const merged = applyBackup(DEFAULT_DB, data, 'replace');
  return Object.keys(merged.water.log).length === Object.keys(wlog).length && merged.healthMeasures.readings.length === readings.length && merged.medicines.items.length === meds.length;
}, { limitMs: 5000 });

// ---------- 4. Bad data: blanks, duplicates, negatives, zero, huge, special characters, wrong dates ----------
const bad = JSON.parse(JSON.stringify(db));
bad.water.log['2026-13-45'] = [{ id: 'b1', at: 'not a date', ml: -250 }, { id: 'b1', at: '', ml: 0 }, { id: 'b2', at: NOW.toISOString(), ml: 1e12 }, { id: 'b3', at: NOW.toISOString(), ml: NaN }, null, 'x'];
bad.water.log[dayStr] = [...bad.water.log[dayStr], { id: 'dup', at: NOW.toISOString(), ml: 250 }, { id: 'dup', at: NOW.toISOString(), ml: 250 }, { id: 'neg', at: NOW.toISOString(), ml: -500 }, { id: 'huge', at: NOW.toISOString(), ml: 99999999 }];
bad.medicines.items.push(...NASTY.map((n, i) => ({ id: `bad${i}`, name: n, dose: n, times: ['25:99', '', 'abc', '08:00'], startDate: i % 2 ? 'yesterday' : '', active: true, stock: -5, perDose: 0 })));
bad.medicines.log['garbage'] = { m0: { '09:00': { status: 'eaten' } } }; bad.medicines.log[dayStr] = { ...bad.medicines.log[dayStr], ghost: { '08:00': { status: 'taken' } } };
bad.healthMeasures.readings.push(...NASTY.map((n, i) => ({ id: `br${i}`, personId: n, kind: n || 'bp', at: i % 2 ? 'soon' : '', v: { sys: -1, dia: 'abc', value: 1e9, note: n } })), { id: 'dupr', personId: 'me', kind: 'bp', at: NOW.toISOString(), v: { sys: 0, dia: 0 } }, { id: 'dupr', personId: 'me', kind: 'bp', at: NOW.toISOString(), v: { sys: 0, dia: 0 } });
bad.healthRecords.patients.push({ id: 'badp', name: NASTY[8], doctors: [{ id: 'bd', name: '', prescriptions: [{ id: 'bx', title: NASTY[3], date: '2026-02-31', attachments: null }], reports: 'oops' }] });
bad.steps.daily['2026-99-99'] = -5; bad.steps.daily[dayStr] = 1e9; bad.steps.heightCm = 0; bad.steps.weightKg = -3; bad.profile.dob = '31-02-1990';
const badNumbers = (o, path = '', out = []) => { if (typeof o === 'number' && !Number.isFinite(o)) out.push(path); else if (o && typeof o === 'object') for (const k of Object.keys(o)) badNumbers(o[k], path + '.' + k, out); return out; };   // a number that is NaN or Infinity anywhere in a result
const noThrowOn = (name, data, fn) => check('Bad data', name, () => badNumbers(fn(data)).length === 0);
const noThrow = (name, fn) => check('Bad data', name, () => badNumbers(fn()).length === 0);
await noThrow('water totals and charts survive bad drinks', () => [water.totalOn(bad.water, NOW), water.lastDays(bad.water, 30, NOW), water.streak(bad.water, NOW)]);
// A damaged file: empty slots (null) inside the lists. The app should clean these out when it loads or restores.
const damaged = JSON.parse(JSON.stringify(db)); damaged.medicines.items.push(null, 5, 'x'); damaged.healthMeasures.readings.push(null, 'x'); damaged.healthMeasures.people.push(null); damaged.healthRecords.patients.push(null, { id: 'pz', name: 'Z', doctors: [null, { id: 'dz', name: 'D', prescriptions: [null, { id: 'q', title: 'T', date: '2026-01-01' }], reports: [null] }] }); damaged.habits.items.push(null); damaged.water.log[dayStr] = [...damaged.water.log[dayStr], null, 'x'];
await noThrow('medicine list and adherence survive bad medicines', () => [med.todayStatus(bad.medicines, dayStr), med.adherence(bad.medicines, 'm0', 30, NOW), med.missedCount(bad.medicines, 'm0', 30, NOW), med.lowStock(bad.medicines, dayStr)]);
await noThrow('readings survive bad values and bad dates', () => [hm.readingsOf(bad.healthMeasures, 'me', 'bp').length, hm.latestByKind(bad.healthMeasures, 'me')]);
await noThrow('records survive missing doctors and bad dates', () => hr.groupByMonth(hr.allRecords(bad.healthRecords.patients)).length);
await noThrow('home score, review and trends survive bad data', () => [dailyScore(bad, NOW), weeklyReview(bad, NOW), trendAlerts(bad, NOW)]);
await noThrow('dashboard survives bad data', () => healthDashboard(bad, NOW, 0));
await noThrow('doctor report survives bad data', () => doctorReport(bad, 'me', NOW, 180));
await check('Bad data', 'makeMedicine rejects blank, huge and negative input', () => { const m = med.makeMedicine({ name: '   ', times: ['08:00'] }, NOW); const neg = med.makeMedicine({ name: 'A', times: ['08:00'], stock: -5 }, NOW); const big = med.makeMedicine({ name: 'A', times: ['08:00'], stock: 1e9, perDose: 500 }, NOW); const longName = med.makeMedicine({ name: 'x'.repeat(10000), times: ['08:00'] }, NOW); const badTime = med.makeMedicine({ name: 'A', times: ['25:99'] }, NOW); return !!m.error && !!neg.error && !!big.error && !!longName.error && !!badTime.error; });
await check('Bad data', 'water goal/drink limits hold', () => { const a = water.addDrink(db.water, -100, NOW); const b = water.addDrink(db.water, 0, NOW); return water.totalOn(a, NOW) >= water.totalOn(db.water, NOW) && water.totalOn(b, NOW) >= water.totalOn(db.water, NOW); });
await check('Bad data', 'a saved null never wipes a whole section on load', () => { const m = deepMerge(DEFAULT_DB, { water: null, steps: null }); return typeof m.water === 'object' && typeof m.steps === 'object'; });

const { cleanLists } = await P('logic/storeCore.js').then((m) => ({ cleanLists: m.cleanLists || ((x) => x) }));
const fixed = cleanLists(damaged);
await noThrowOn('medicine list survives empty slots in a damaged file', fixed, (d) => [med.todayStatus(d.medicines, dayStr), med.adherence(d.medicines, 'm0', 30, NOW), med.lowStock(d.medicines, dayStr)]);
await noThrowOn('readings survive empty slots', fixed, (d) => [hm.readingsOf(d.healthMeasures, 'me', 'bp').length, hm.latestByKind(d.healthMeasures, 'me'), hm.flagged(d, NOW)]);
await noThrowOn('records survive empty slots', fixed, (d) => hr.groupByMonth(hr.allRecords(d.healthRecords.patients)).length);
await noThrowOn('home, charts and doctor report survive empty slots', fixed, (d) => [dailyScore(d, NOW), weeklyReview(d, NOW), trendAlerts(d, NOW), healthDashboard(d, NOW, 0), doctorReport(d, 'me', NOW, 180), water.totalOn(d.water, NOW)]);
await check('Bad data', 'cleaning a damaged file keeps every real entry', () => fixed.medicines.items.length === meds.length && fixed.healthMeasures.readings.length === readings.length && fixed.healthRecords.patients.length === patients.length + 1 && fixed.water.log[dayStr].length === wlog[dayStr].length);
await check('Screen time', 'old or damaged saved days are rebuilt, every screen number is readable', () => { const w = st.withDefaults(db.screenTime); const k = Object.keys(w.days)[0]; return Object.values(w.days).every((d) => Array.isArray(d.hours) && d.hours.length === 24 && Array.isArray(d.apps) && Number.isFinite(d.screenMs)) && st.series(w, k, 7).length === 7; }, { limitMs: 200 });
await check('Screen time', 'headline, week compare, tips and 10-year series on 3,652 days', () => { const w = st.withDefaults(db.screenTime); const end = key(NOW); return !!st.headline(w, NOW) && st.weekCompare(w, end) !== undefined && Array.isArray(st.suggestions(w, NOW)) && st.series(w, end, 3650).length === 3650; }, { limitMs: 500 });
await check('Screen time', 'garbage days (text, null, numbers) do not crash', () => { const w = st.withDefaults({ goalMin: 'x', days: { '2026-12-27': 'oops', '2026-12-26': null, '2026-12-25': 5, '2026-12-24': { apps: 'no', hours: 7, screenMs: 'many' } }, limits: [null, 5, { pkg: 'a', min: 'z' }] }); return Object.values(w.days).every((d) => d.hours.length === 24) && !!st.headline(w, NOW); });
// ---------- 5. Slow phone: the same calculations on a CPU 6x slower (budget check) ----------
await check('Slow phone', 'worst screen (dashboard + review + score) within 6x budget of 1 s', () => { const t0 = performance.now(); healthDashboard(db, NOW, 0); weeklyReview(db, NOW); dailyScore(db, NOW); return (performance.now() - t0) * 6 < 1000; });

// ---------- report ----------
const passed = rows.filter((r) => r.ok).length;
console.log(`\n${rows.length} checks: ${passed} passed, ${failed} failed. Records: ${records.toLocaleString('en-IN')}.`);
const slow = [...rows].sort((a, b) => b.ms - a.ms).slice(0, 5);
console.log('Slowest: ' + slow.map((r) => `${r.name} (${fmt(r.ms)})`).join(' | '));
process.exit(failed ? 1 : 0);
