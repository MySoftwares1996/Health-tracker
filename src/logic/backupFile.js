/**
 * The backup file: reading one (or the several files of one backup set), building one, and merging it into the app's data.
 * Pure: file reading and writing is passed in, so this runs under plain node.
 *
 * Formats understood:
 *   - the whole backup { app, kind: 'health-backup', schema, exportedAt, data: { ... } }
 *   - a backup set file { core: <the whole backup>, pieces: [{ id, n, of, data }] }, where photos and PDFs are
 *     { $blob: 'b0' } placeholders and the pieces carry their base64 (a set can be split over several files)
 *   - the old Health Records only file { patients: [...] }
 */
import { cleanLists } from './cleanLists';
import { mergeHealthRecords, packHealthRecords, unpackHealthRecords, allAttachments } from './healthRecordsCore';

export const APP_NAME = 'My_Personal_Tracker';
/** The sections of the app's data that a backup carries. */
export const SECTIONS = ['profile', 'steps', 'water', 'walk', 'medicines', 'habits', 'healthMeasures', 'healthRecords', 'emergency', 'screenTime', 'documents', 'insurance'];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const empty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);

/** Reads backup files (already parsed JSON) into { data, blobs, name info }. Throws a plain sentence when it is not a backup. */
export function readBackupFiles(files) {
  let data = null; let exportedAt = null; const blobs = {}; const parts = {};
  for (const f of files) {
    if (!isObj(f)) throw new Error('This file is not a backup.');
    for (const p of f.pieces || []) {
      if (!p || p.id == null) continue;
      (parts[p.id] = parts[p.id] || []).push(p);
    }
    const whole = f.core && isObj(f.core.data) ? f.core : isObj(f.data) ? f : null;
    if (whole) { if (!data) { data = whole.data; exportedAt = whole.exportedAt || null; } }
    else if (Array.isArray(f.patients) && !data) data = { healthRecords: { patients: f.patients } };
  }
  if (!data) throw new Error('This file is not a backup from this app. Pick the file you saved with Export.');
  for (const [id, list] of Object.entries(parts)) blobs[id] = list.sort((a, b) => (a.n || 0) - (b.n || 0)).map((p) => p.data).join('');
  return { data, blobs, exportedAt };
}

const mapAtt = (hr, fn) => ({ ...hr, patients: (hr.patients || []).map((p) => ({ ...p, doctors: (p.doctors || []).map((d) => {
  const nd = { ...d };
  for (const k of ['prescriptions', 'reports', 'vaccinations']) nd[k] = (d[k] || []).map((doc) => ({ ...doc, attachments: (doc.attachments || []).map(fn) }));
  return nd;
}) })) });

/** Fills each { $blob } placeholder with its base64. A file whose piece is not in the files given is counted as missing. */
export function resolveBlobs(hr, blobs) {
  let missing = 0;
  const out = mapAtt(hr, (a) => {
    const ref = a?.base64 && typeof a.base64 === 'object' ? a.base64.$blob : null;
    if (ref == null) return a;
    if (blobs[ref]) return { ...a, base64: blobs[ref] };
    missing += 1;
    const { base64, ...rest } = a;   // eslint-disable-line no-unused-vars
    return rest;
  });
  return { healthRecords: out, missing };
}

/** A short sentence per section, for "this backup holds ...". */
export function describe(data) {
  const n = (v) => (Array.isArray(v) ? v.length : 0);
  const rows = [];
  const days = Object.keys(data.steps?.daily || {}).length; if (days) rows.push(`${days} days of steps`);
  const drinks = n(data.water?.log); if (drinks) rows.push(`${drinks} drinks logged`);
  const meds = n(data.medicines?.items); if (meds) rows.push(`${meds} medicines`);
  const habits = n(data.habits?.items); if (habits) rows.push(`${habits} habits`);
  const readings = n(data.healthMeasures?.readings); if (readings) rows.push(`${readings} body readings`);
  const people = n(data.healthRecords?.patients); if (people) rows.push(`${people} people in medical records`);
  const files = allAttachments(data.healthRecords?.patients || []).length; if (files) rows.push(`${files} photos and PDFs`);
  const contacts = n(data.emergency?.contacts); if (contacts) rows.push(`${contacts} emergency contacts`);
  return rows;
}

const sameKey = (x) => (isObj(x) && x.id != null ? `id:${x.id}` : JSON.stringify(x));

/** Adds what is missing. Both sides' own values stay: where the phone already has a value, the phone's wins. */
export function mergeDeep(cur, add) {
  if (empty(cur)) return add;
  if (empty(add)) return cur;
  if (Array.isArray(cur) && Array.isArray(add)) {
    const seen = new Set(cur.map(sameKey));
    return [...cur, ...add.filter((x) => !seen.has(sameKey(x)))];
  }
  if (isObj(cur) && isObj(add)) {
    const out = { ...cur };
    for (const k of Object.keys(add)) out[k] = k in cur ? mergeDeep(cur[k], add[k]) : add[k];
    return out;
  }
  return cur;
}

/** Puts a backup's data into the app's data. mode 'merge' keeps everything on the phone; 'replace' overwrites each section the backup has. */
export function applyBackup(db, rawData, mode = 'merge') {
  const data = cleanLists(rawData);   // a damaged file must not bring empty slots into the lists
  const next = { ...db };
  for (const key of SECTIONS) {
    const add = data[key];
    if (add == null) continue;
    const cur = db[key];
    if (key === 'healthRecords') next[key] = mode === 'replace' ? { ...(cur || {}), ...add } : mergeHealthRecords(cur || {}, add);
    else if (mode === 'replace') next[key] = isObj(add) && isObj(cur) ? { ...cur, ...add } : add;
    else next[key] = mergeDeep(cur, add);
  }
  return next;
}

/** The backup file's content for the app's data. Photos and PDFs go in as base64 through readBase64(uri). */
export async function buildBackup(db, readBase64, now = new Date()) {
  const data = {};
  for (const key of SECTIONS) if (db[key] != null) data[key] = db[key];
  if (data.steps?.sensorBase) { const { sensorBase, ...steps } = data.steps; data.steps = steps; }   // this phone's counter reading means nothing on another
  if (data.healthRecords) data.healthRecords = await packHealthRecords(data.healthRecords, readBase64);
  return { app: APP_NAME, kind: 'health-backup', schema: 2, exportedAt: now.toISOString(), data };
}

export { unpackHealthRecords };
