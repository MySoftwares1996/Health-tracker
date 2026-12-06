/**
 * Lab reports, read on the phone: the test values come out of the report's own text (a PDF's text layer, or the
 * phone's text recognition for photos; see labOffline.js), are saved, and later questions (what changed between two
 * reports, a diet plan) work from the saved numbers. Nothing is sent anywhere and no key or account is needed.
 */
import { rcvOf, compareValues } from './healthStandards';
import { contextOf, assess, measureOf } from './healthMeasures';

const STANDARD_KEYS = ['sugarFasting', 'sugarPP', 'sugarRandom', 'hba1c', 'cholTotal', 'ldl', 'hdl', 'tg', 'hb', 'creatinine', 'other'];

/** The data read from a report (labOffline.js) as a saved report. */
export function toReport(data, { person, fileName = '', now = new Date(), id = `${now.getTime()}` } = {}) {
  const tests = (data?.tests || []).filter((t) => t && t.name).map((t) => ({
    name: String(t.name).trim(),
    category: t.category || '',
    value: typeof t.value === 'number' ? t.value : null,
    unit: t.unit || '',
    refLow: typeof t.refLow === 'number' ? t.refLow : null,
    refHigh: typeof t.refHigh === 'number' ? t.refHigh : null,
    refText: t.refText || '',
    flag: t.flag || 'unknown',
    standardKey: STANDARD_KEYS.includes(t.standardKey) && t.standardKey !== 'other' ? t.standardKey : null,
  }));
  // No date printed: today's date here, not UTC's (which is still yesterday until 5:30 am in India).
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(data?.report?.collectedOn || '') ? data.report.collectedOn : today;
  return {
    id, personId: person?.id, fileName, createdAt: now.toISOString(), date,
    lab: data?.report?.lab || '', patientAge: data?.report?.patientAge || '', patientSex: data?.report?.patientSex || 'unknown',
    tests, analysis: data?.analysis || null,
  };
}

/**
 * A lab value in the unit the app's ranges use (mg/dL, %, g/dL), or null when the unit is not one it knows how to
 * convert. Most Indian labs print these units already; SI units (mmol/L, µmol/L, g/L, mmol/mol) are converted.
 */
export function toStandardUnit(key, value, unit) {
  const v = Number(value);
  if (!Number.isFinite(v)) return null;
  const u = String(unit || '').toLowerCase().replace(/\s+/g, '').replace('μ', 'µ').replace('gm/', 'g/').replace('mg%', 'mg/dl');
  const has = (x) => u.includes(x);
  if (!u || has('mg/dl') || (key === 'hba1c' && has('%')) || (key === 'hb' && has('g/dl'))) return v;
  if (key === 'creatinine' && (has('µmol') || has('umol'))) return Math.round((v / 88.4) * 100) / 100;
  if (['sugarFasting', 'sugarPP', 'sugarRandom'].includes(key) && has('mmol')) return Math.round(v * 18.016);
  if (['cholTotal', 'ldl', 'hdl'].includes(key) && has('mmol')) return Math.round(v * 38.67);
  if (key === 'tg' && has('mmol')) return Math.round(v * 88.57);
  if (key === 'hb' && has('g/l')) return Math.round(v) / 10;
  if (key === 'hba1c' && has('mmol/mol')) return Math.round((v * 0.09148 + 2.152) * 10) / 10;
  return null;
}

// Reports read before a test had its own key: its name decides.
const LEGACY_KEYS = { creatinine: 'creatinine' };
const standardKeyOf = (t) => t.standardKey || LEGACY_KEYS[norm(t.name)] || null;

/**
 * The saved explanation of the change from `previous` to `present`, or null. With no reports (or only one)
 * both are undefined - comparing their ids found them "equal" and read `changes` of a missing report, which
 * crashed the Lab reports tab and with it the upload.
 */
export function savedChanges(present, previous) {
  if (!present || !previous || !present.changes) return null;
  return present.changes.prevId === previous.id ? present.changes.analysis || null : null;
}

/** Readings for the standard tests in a report (so they show in Readings and the Compare view), in the app's units. */
export function readingsFromReport(report) {
  const seen = new Set();
  const out = [];
  for (const t of report.tests || []) {
    const k = standardKeyOf(t);
    if (!k || t.value == null || seen.has(k)) continue;
    const value = toStandardUnit(k, t.value, t.unit);
    if (value == null) continue;      // a unit it cannot convert is left out rather than judged wrongly
    seen.add(k);
    out.push({
      id: `${report.id}-${k}`, personId: report.personId, kind: k, at: `${report.date}T08:00:00.000Z`,
      v: { value }, note: report.lab ? `From ${report.lab} report` : 'From lab report', reportId: report.id,
    });
  }
  return out;
}

/**
 * Report readings that were never added (a test the app learned to read later, such as creatinine): the readings
 * with them added, once - `h.reportReadingsV` records it, so a reading deleted afterwards is not brought back.
 */
const REPORT_READINGS_VERSION = 2;
export function backfillReportReadings(h) {
  if ((h.reportReadingsV || 1) >= REPORT_READINGS_VERSION) return null;
  const have = new Set((h.readings || []).map((r) => r.id));
  const add = (h.reports || []).flatMap(readingsFromReport).filter((r) => !have.has(r.id) && r.kind === 'creatinine');
  return { ...h, readings: [...(h.readings || []), ...add], reportReadingsV: REPORT_READINGS_VERSION };
}

/* ---------- comparing two reports ---------- */

const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\b(serum|total|direct|test)\b/g, ' ').replace(/\s+/g, ' ').trim();
const keyOf = (t) => t.standardKey || norm(t.name);
// As healthStandards ranks levels: borderline is a step out, very low / very high further than low / high.
const SEVERITY = { normal: 0, info: 0, borderline: 1, low: 2, high: 2, veryLow: 3, veryHigh: 3 };
const unitKey = (u) => String(u || '').toLowerCase().replace(/\s+/g, '').replace('μ', 'µ');

/** The lab's verdict on a value from its printed range. */
export function labLevel(t) {
  if (t.value == null) return 'info';
  if (t.refLow != null || t.refHigh != null) {        // the printed range decides; the flag only when there is none
    if (t.refLow != null && t.value < t.refLow) return 'low';
    if (t.refHigh != null && t.value > t.refHigh) return 'high';
    return 'normal';
  }
  return t.flag === 'low' || t.flag === 'high' ? t.flag : 'normal';
}

/**
 * Previous vs present report: rows for every test in both, worst first, and warnings that make the comparison weak.
 * Row: { key, name, unit, prev, now, pct, verdict, tone, text, real, rcv, refLow, refHigh, history: [values oldest first] }.
 */
export function compareReports(prev, now, person, allReports = []) {
  const warnings = [];
  if (!prev || !now) return { rows: [], warnings };
  if (prev.lab && now.lab && norm(prev.lab) !== norm(now.lab)) warnings.push(`Different labs (${prev.lab} vs ${now.lab}) - methods and ranges differ, so small changes mean less.`);
  if (prev.date > now.date) warnings.push('The "previous" report is newer than the "present" one - check the order.');
  if (prev.patientSex !== 'unknown' && now.patientSex !== 'unknown' && prev.patientSex !== now.patientSex) warnings.push(`The reports print a different sex (${prev.patientSex} vs ${now.patientSex}).`);
  const ctx = contextOf(person, new Date(`${now.date}T12:00:00`));   // the age they had on the present report's date
  if (ctx.gender && now.patientSex !== 'unknown' && now.patientSex !== ctx.gender) warnings.push(`The report says ${now.patientSex} but the profile says ${ctx.gender} - ranges such as haemoglobin, HDL and creatinine depend on it.`);
  const before = new Map(prev.tests.map((t) => [keyOf(t), t]));
  const ordered = allReports.filter((r) => r.personId === now.personId).sort((a, b) => a.date.localeCompare(b.date));
  const rows = [];
  for (const t of now.tests) {
    const p = before.get(keyOf(t));
    if (!p || p.value == null || t.value == null) continue;
    const k = t.standardKey;
    // Judged and compared in the app's units (as readingsFromReport saves them), so 5.5 mmol/L is not "very low" sugar and
    // a report in µmol/L next to one in mg/dL is not a -94% change. A unit it cannot convert falls back to the lab's range.
    const std = (x) => (k && measureOf(k) ? toStandardUnit(k, x.value, x.unit) : null);
    const ps = std(p); const ns = std(t);
    const lvl = (x, v) => (v != null ? assess(k, { value: v }, ctx).level : labLevel(x));
    const pl = lvl(p, ps); const nl = lvl(t, ns);
    const both = ps != null && ns != null;
    const sameUnit = unitKey(p.unit) === unitKey(t.unit);
    let cmp = k && both ? compareValues(k, ps, ns, pl, nl) : null;
    if (!cmp) {
      // Different units that cannot both be converted: no percentage, it would be made up.
      const pct = both || sameUnit ? Math.round((((both ? ns : t.value) - (both ? ps : p.value)) / ((both ? ps : p.value) || 1)) * 1000) / 10 : null;
      const worse = (SEVERITY[nl] ?? 0) > (SEVERITY[pl] ?? 0); const better = (SEVERITY[nl] ?? 0) < (SEVERITY[pl] ?? 0);
      cmp = worse ? { pct, verdict: 'Got worse', tone: 'danger', rank: 0, text: pl === 'normal' || pl === 'info' ? 'Moved outside the lab range.' : 'Further outside the range.' }
        : better ? { pct, verdict: 'Got better', tone: 'ok', rank: 3, text: nl === 'normal' ? 'Back inside the lab range.' : 'Better, still outside the range.' }
          : nl !== 'normal' ? { pct, verdict: 'Still outside range', tone: 'warn', rank: 1, text: 'No day-to-day variation data for this test - judged on the lab range only.' }
            : { pct, verdict: 'In range', tone: 'textDim', rank: 4, text: 'No day-to-day variation data for this test - judged on the lab range only.' };
    }
    // Reports in different units (these two, or any in the history) are shown in the app's unit, so the numbers, the
    // range and the history bars can be read side by side.
    const past = ordered.map((r) => r.tests.find((x) => keyOf(x) === keyOf(t))).filter(Boolean);
    const shown = both && (!sameUnit || past.some((x) => unitKey(x.unit) !== unitKey(t.unit)));
    const history = past.map((x) => (shown ? std(x) : x.value)).filter((v) => typeof v === 'number');
    const ref = (v) => (shown && v != null ? toStandardUnit(k, v, t.unit) : v);
    rows.push({ key: keyOf(t), name: t.name, unit: shown ? measureOf(k).unit : t.unit, prev: shown ? ps : p.value, now: shown ? ns : t.value, refLow: ref(t.refLow), refHigh: ref(t.refHigh), rcv: k ? rcvOf(k) : null, history, prevLevel: pl, nowLevel: nl, ...cmp });
  }
  rows.sort((a, b) => a.rank - b.rank || Math.abs(b.pct ?? 0) - Math.abs(a.pct ?? 0));
  return { rows, warnings };
}

/** A plain word for a level: Low, High, Borderline or Normal. */
export function levelWord(level) {
  if (/low/i.test(level || '')) return 'Low';
  if (/high/i.test(level || '')) return 'High';
  if (level === 'borderline') return 'Borderline';
  if (level === 'normal') return 'Normal';
  return '-';
}

/**
 * The compared rows in four plain groups for the simple view: worse, better, still a problem, fine. Also how many
 * results were outside the normal range before and now.
 */
export function simpleGroups(rows = []) {
  const out = (l) => !!l && l !== 'normal' && l !== 'info';
  const groups = { worse: [], better: [], problem: [], fine: [] };
  for (const r of rows) {
    if (r.verdict === 'Got worse') groups.worse.push(r);
    else if (r.verdict === 'Got better') groups.better.push(r);
    else if (/still outside/i.test(r.verdict) || out(r.nowLevel)) groups.problem.push(r);
    else groups.fine.push(r);
  }
  return { ...groups, outBefore: rows.filter((r) => out(r.prevLevel)).length, outNow: rows.filter((r) => out(r.nowLevel)).length };
}

/**
 * One answer to "did my health improve between the two reports?", from the compared rows: { key, title, tone, text,
 * better, worse, stillOut, steady } - each a list of test names. Only changes beyond normal variation count.
 */
export function overallVerdict(rows = []) {
  const names = (pred) => rows.filter(pred).map((r) => r.name);
  const better = names((r) => r.verdict === 'Got better');
  const worse = names((r) => r.verdict === 'Got worse');
  const stillOut = names((r) => /still outside/i.test(r.verdict));
  const steady = names((r) => r.verdict === 'No real change' || r.verdict === 'In range' || r.verdict === 'Real change but still normal');
  const n = (a, w) => `${a.length} ${w}${a.length === 1 ? '' : 's'}`;
  let out;
  if (!rows.length) out = { key: 'none', title: 'Nothing to compare', tone: 'textDim', text: 'No test appears in both reports.' };
  else if (better.length && !worse.length) out = { key: 'improved', title: '✅ Health improved', tone: 'ok', text: `${n(better, 'result')} got better and none got worse${stillOut.length ? `; ${n(stillOut, 'result')} still outside the range` : ''}.` };
  else if (worse.length && !better.length) out = { key: 'worse', title: '⚠️ Health got worse', tone: 'danger', text: `${n(worse, 'result')} got worse and none got better.` };
  else if (worse.length && better.length) out = { key: 'mixed', title: '↔️ Mixed', tone: 'warn', text: `${n(better, 'result')} better, ${n(worse, 'result')} worse.` };
  else if (stillOut.length) out = { key: 'stuck', title: '⏸ No real change', tone: 'warn', text: `Nothing moved beyond normal variation; ${n(stillOut, 'result')} still outside the range.` };
  else out = { key: 'stable', title: '✅ Stable and in range', tone: 'ok', text: 'Nothing changed beyond normal variation, and everything compared is in range.' };
  return { ...out, better, worse, stillOut, steady };
}

export const FOOD_HABITS = [{ key: 'veg', label: 'Vegetarian' }, { key: 'egg', label: 'Egg + veg' }, { key: 'nonveg', label: 'Non-veg' }];
export const CUISINES = [{ key: 'south', label: 'South Indian' }, { key: 'north', label: 'North Indian' }, { key: 'any', label: 'Mixed' }];
