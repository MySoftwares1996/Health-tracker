/**
 * A one- or two-page summary of the last 7 or 30 days to show a doctor: each reading kind from Health Measures with
 * count, lowest / average / highest and the values that were flagged, the medicines with how many doses were taken,
 * steps, water and sleep averages, and the notes the records already hold. `healthSummary` is pure (tested) and gives
 * both the figures and the `sections` for simplePdf.js; `shareHealthSummary` writes the PDF and opens the share sheet.
 */
import { oldestFirst, newestFirst } from './order';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { ME, peopleOf, withDefaults, measureOf, MEASURES, assessReading, formatReading, LEVELS } from './healthMeasures';
import { ageFrom } from './healthRecordsCore';
import { adherence, missedCount } from './medicineCore';
import { medicinesFor } from './doctorReport';
import { withDefaults as waterDefaults } from './water';
import { simplePdfBase64 } from './simplePdf';
import { tr } from './i18n';
import { alertTr } from './alertTr';
import { quiet } from './errorLog';

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const r1 = (n) => Math.round(n * 10) / 10;
const avgOf = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const key = (s) => String(s || '').trim().toLowerCase();
const dayText = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const SELF = ['self', 'me', 'myself'];
const FLAG_CAP = 12;
const NOTE_CAP = 10;

/** Who can be picked: everyone in Health Measures, plus Health Records patients not already among them. [{ id, name, relation }] */
export function summaryPeople(db = {}) {
  const base = peopleOf(db).map((p) => ({ id: p.id, name: p.name, relation: p.relation || '' }));
  const names = new Set(base.map((p) => key(p.name)));
  for (const pt of db.healthRecords?.patients || []) {
    if (!pt?.name || names.has(key(pt.name)) || SELF.includes(key(pt.relation))) continue;   // "Self" is already you
    names.add(key(pt.name));
    base.push({ id: `patient:${pt.id}`, name: pt.name, relation: pt.relation || '' });
  }
  return base;
}

/** Health Records patients that are this person (by name; "you" also matches a patient called Self / Me). */
function patientsFor(db, person, self) {
  return (db.healthRecords?.patients || []).filter((pt) => key(pt.name) === key(person.name) || (self && SELF.includes(key(pt.relation))));
}

const valuesOf = (kind, r) => (kind === 'bp' ? { sys: Number(r.v?.sys), dia: Number(r.v?.dia) } : { value: Number(r.v?.value) });

/** One reading kind over the window: { kind, label, n, min, avg, max, flagged: [{ at, text, label }] } (bp min / avg / max as "sys/dia"). */
function vitalOf(kind, rows, person, h) {
  const m = measureOf(kind);
  const vals = rows.map((r) => valuesOf(kind, r));
  const flagged = [];
  for (const r of rows) {
    const a = assessReading(r, person, h);
    if (a.level !== 'normal' && a.level !== 'info') flagged.push({ at: r.at, text: formatReading(kind, r.v), judged: LEVELS[a.level]?.label || a.label || '' });
  }
  const f = (k) => vals.map((x) => x[k]).filter(Number.isFinite);
  const span = (k) => { const xs = f(k); return xs.length ? { min: Math.min(...xs), avg: r1(avgOf(xs)), max: Math.max(...xs) } : null; };
  let min; let avg; let max;
  if (kind === 'bp') {
    const s = span('sys'); const d = span('dia');
    if (!s || !d) return null;
    min = `${s.min}/${d.min}`; avg = `${Math.round(s.avg)}/${Math.round(d.avg)}`; max = `${s.max}/${d.max}`;
  } else {
    const s = span('value');
    if (!s) return null;
    min = String(s.min); avg = String(s.avg); max = String(s.max);
  }
  return { kind, label: m?.label || kind, unit: m?.unit || '', n: rows.length, min, avg, max, flagged };
}

/**
 * @param db        the whole app data
 * @param personId  a Health Measures person id ('me' for you) or `patient:<id>` from summaryPeople
 * @param days      7 or 30 (the last N calendar days, today included)
 * @param now       a Date
 * @param say       translator for the words in `sections` (identity by default)
 */
export function healthSummary(db = {}, personId = ME, days = 7, now = new Date(), say = (s) => s) {
  const people = peopleOf(db);
  const extra = summaryPeople(db).find((p) => p.id === personId && String(p.id).startsWith('patient:'));
  const person = extra ? { id: extra.id, name: extra.name, relation: extra.relation, self: false } : (people.find((p) => p.id === personId) || people[0]);
  const self = !!person.self;
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  const fromMs = from.getTime();
  const inWindow = (iso) => { const t = new Date(iso).getTime(); return Number.isFinite(t) && t >= fromMs && t <= now.getTime() + 1000; };
  const h = withDefaults(db.healthMeasures);
  const mine = h.readings.filter((r) => r.personId === person.id && inWindow(r.at)).sort((a, b) => oldestFirst(a.at, b.at));

  // Readings by kind, in the order the measures are listed. Sleep is shown as its own average below, not as a vital.
  const vitals = MEASURES.filter((m) => m.key !== 'sleep').map((m) => {
    const rows = mine.filter((r) => r.kind === m.key);
    return rows.length ? vitalOf(m.key, rows, person, h) : null;
  }).filter(Boolean);

  const sleepBy = {};
  for (const r of mine.filter((x) => x.kind === 'sleep')) sleepBy[keyOf(new Date(r.at))] = Number(r.v?.value) || 0;
  const sleepVals = Object.values(sleepBy).filter((v) => v > 0);
  const sleep = { nights: sleepVals.length, avg: sleepVals.length ? r1(avgOf(sleepVals)) : null };

  // Steps and water are kept for "you" only.
  const dayKeys = Array.from({ length: days }, (_, i) => keyOf(new Date(from.getFullYear(), from.getMonth(), from.getDate() + i)));
  let steps = null; let water = null;
  if (self) {
    const daily = db.steps?.daily || {};
    const sv = dayKeys.map((k) => Number(daily[k]) || 0).filter((v) => v > 0);
    steps = { days: sv.length, avg: sv.length ? Math.round(avgOf(sv)) : null, goal: Number(db.steps?.goal) || 0 };
    const w = waterDefaults(db.water);
    const wv = dayKeys.map((k) => (w.log[k] || []).reduce((s, x) => s + (Number(x.ml) || 0), 0)).filter((v) => v > 0);
    water = { days: wv.length, avgMl: wv.length ? Math.round(avgOf(wv)) : null, goalMl: w.goalMl };
  }

  const meds = (extra ? (db.medicines?.items || []).filter((x) => x.active !== false && key(x.person) === key(person.name)) : medicinesFor(db, person, now)).map((m) => ({
    id: m.id, name: m.name, dose: m.dose || '', times: (m.times || []).join(', '), adherence: adherence(db.medicines, m.id, days, now), missed: missedCount(db.medicines, m.id, days, now),
    stock: m.stock == null ? null : m.stock,
  }));

  // Notes already in the records: a note on a reading, and the notes on Health Records entries dated in the window.
  const notes = [];
  for (const r of mine) if (String(r.note || '').trim()) notes.push({ at: r.at, text: `${measureOf(r.kind)?.label || r.kind}: ${String(r.note).trim()}` });
  for (const pt of patientsFor(db, person, self)) {
    for (const d of pt.doctors || []) {
      for (const type of ['prescriptions', 'reports', 'vaccinations']) {
        for (const doc of d[type] || []) if (String(doc.note || '').trim() && inWindow(doc.date)) notes.push({ at: doc.date, text: `${doc.title || type}${d.name ? ` (${d.name})` : ''}: ${String(doc.note).trim()}` });
      }
    }
  }
  notes.sort((a, b) => newestFirst(a.at, b.at));

  const flaggedAll = vitals.flatMap((v) => v.flagged.map((f) => ({ ...f, label: v.label }))).sort((a, b) => newestFirst(a.at, b.at));
  const result = {
    person, age: ageFrom(person.dob, now), days, from: keyOf(from), to: keyOf(now), vitals, flagged: flaggedAll, medicines: meds, steps, water, sleep, notes,
    empty: !vitals.length && !meds.length && !(steps?.avg) && !(water?.avgMl) && !sleep.nights && !notes.length,
  };
  result.sections = summarySections(result, say);
  return result;
}

function summarySections(r, say) {
  const sections = [];
  if (r.vitals.length) {
    sections.push({
      heading: say('Readings'),
      table: { head: [say('Reading'), say('Times'), say('Lowest'), say('Average'), say('Highest'), say('Flagged')], rows: r.vitals.map((v) => [`${say(v.label)}${v.unit ? ` (${v.unit})` : ''}`, String(v.n), v.min, v.avg, v.max, String(v.flagged.length)]), widths: [0.34, 0.1, 0.14, 0.14, 0.14, 0.14] },
    });
  } else sections.push({ heading: say('Readings'), lines: [say('No readings in this period.')] });
  if (r.flagged.length) {
    sections.push({
      heading: say('Flagged readings'),
      table: { head: [say('Date'), say('Reading'), say('Value'), say('Judged')], rows: r.flagged.slice(0, FLAG_CAP).map((f) => [dayText(f.at), say(f.label), f.text, say(f.judged)]), widths: [0.16, 0.3, 0.36, 0.18] },
    });
    if (r.flagged.length > FLAG_CAP) sections[sections.length - 1].lines = [`${r.flagged.length - FLAG_CAP} ${say('more not shown')}`];
  }
  sections.push(r.medicines.length
    ? { heading: say('Medicines'), table: { head: [say('Medicine'), say('Dose and times'), say('Taken'), say('Missed')], rows: r.medicines.map((m) => [m.name, [m.dose, m.times].filter(Boolean).join(' · ') || '-', m.adherence == null ? '-' : `${m.adherence}%`, String(m.missed)]), widths: [0.3, 0.38, 0.16, 0.16] } }
    : { heading: say('Medicines'), lines: [say('None recorded in the app.')] });
  const life = [];
  if (r.steps) life.push([say('Steps, a day (average)'), r.steps.avg == null ? say('not recorded') : `${r.steps.avg.toLocaleString('en-IN')}${r.steps.goal ? ` (${say('goal')} ${r.steps.goal.toLocaleString('en-IN')})` : ''}`]);
  if (r.water) life.push([say('Water, a day (average)'), r.water.avgMl == null ? say('not recorded') : `${(Math.round(r.water.avgMl / 100) / 10).toFixed(1)} L (${say('goal')} ${(Math.round(r.water.goalMl / 100) / 10).toFixed(1)} L)`]);
  life.push([say('Sleep, a night (average)'), r.sleep.avg == null ? say('not recorded') : `${r.sleep.avg} h (${r.sleep.nights} ${say('nights')})`]);
  sections.push({ heading: say('Steps, water and sleep'), rows: life });
  if (r.notes.length) sections.push({ heading: say('Notes in the records'), lines: r.notes.slice(0, NOTE_CAP).map((n) => `${dayText(n.at)} - ${n.text}`) });
  sections.push({ heading: say('Please note'), lines: [say('For your information, not medical advice. Readings were typed in by the person and the ranges are general guides, not a diagnosis. Please talk to your doctor about anything that worries you.')] });
  return sections;
}

/** The PDF spec for simplePdfBase64. */
export function healthSummarySpec(r, say = (s) => s, now = new Date()) {
  const who = [r.person.name, r.age != null ? `${r.age} ${say('years')}` : '', r.person.relation && !r.person.self ? r.person.relation : ''].filter(Boolean).join(' · ');
  const range = `${dayText(r.from)} - ${dayText(r.to)} (${r.days === 7 ? say('last 7 days') : r.days === 30 ? say('last 30 days') : `${say('last')} ${r.days} ${say('days')}`})`;
  return {
    title: say('Health summary'), subtitle: `${who} · ${range}`, sections: summarySections(r, say),
    footer: `${say('Made with Personal Tracker')} ${now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.`,
  };
}

/** Builds the PDF for one person and opens the share sheet. */
export async function shareHealthSummary(db, personId, days = 7) {
  try {
    const now = new Date();
    const r = healthSummary(db, personId, days, now, tr);
    const base64 = await simplePdfBase64(healthSummarySpec(r, tr, now));
    const uri = `${FileSystem.cacheDirectory}Health-summary-${days}d-${String(r.person.name).replace(/[^A-Za-z0-9]+/g, '-')}.pdf`;
    await FileSystem.writeAsStringAsync(uri, base64, { encoding: 'base64' });
    if (!(await Sharing.isAvailableAsync())) return alertTr(tr('Summary saved'), uri);
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `${tr('Health summary')}: ${r.person.name}`, UTI: 'com.adobe.pdf' });
  } catch (e) {
    quiet('healthSummary')(e);
    alertTr(tr('Could not make the summary'), e?.message || tr('Try again.'));
  }
  return undefined;
}
