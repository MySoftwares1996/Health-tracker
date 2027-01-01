/**
 * A one-or-two-page health summary to hand to a doctor: who the person is, the latest reading of each vital with how
 * it is judged, the recent trend of blood pressure, sugar, weight and pulse, and the medicines taken now. Pure
 * figures (tested); laid out with simplePdf.js.
 */
import { oldestFirst } from './order';
import { ME, peopleOf, contextOf, readingsOf, latestByKind, assess, formatReading, measureOf, LEVELS, withDefaults } from './healthMeasures';
import { ageFrom } from './healthRecordsCore';
import { simplePdfBase64 } from './simplePdf';
import { adherence, missedCount } from './medicineCore';

const DAY = 86400000;
const r1 = (n) => Math.round(n * 10) / 10;
const dayText = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const TREND_KINDS = ['bp', 'sugarFasting', 'sugarPP', 'hba1c', 'weight', 'pulse', 'spo2'];

/** One vital's readings over the last `days`: { kind, label, n, first, last, avg, min, max, change } or null with none. */
export function trendOf(readings, kind, days = 90, now = new Date()) {
  const rows = readings.filter((r) => r.kind === kind && now - new Date(r.at) <= days * DAY).sort((a, b) => oldestFirst(a.at, b.at));
  if (!rows.length) return null;
  const m = measureOf(kind);
  const val = (r) => (kind === 'bp' ? Number(r.v?.sys) : Number(r.v?.value));
  const vals = rows.map(val).filter(Number.isFinite);
  if (!vals.length) return null;
  const out = { kind, label: m?.label || kind, n: rows.length, first: rows[0], last: rows[rows.length - 1], avg: r1(vals.reduce((s, x) => s + x, 0) / vals.length), min: Math.min(...vals), max: Math.max(...vals), change: r1(vals[vals.length - 1] - vals[0]) };
  if (kind === 'bp') {
    const dias = rows.map((r) => Number(r.v?.dia)).filter(Number.isFinite);
    if (dias.length) out.avgDia = r1(dias.reduce((s, x) => s + x, 0) / dias.length);
  }
  return out;
}

/** Medicines being taken now by this person (the unnamed ones belong to "you"). */
export function medicinesFor(db, person, now = new Date()) {
  const key = (s) => String(s || '').trim().toLowerCase();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return (db.medicines?.items || []).filter((x) => x.active !== false && (!x.endDate || x.endDate >= day) && (person.self ? !key(x.person) || key(x.person) === key(person.name) : key(x.person) === key(person.name)));
}

export function doctorReport(db = {}, personId = ME, now = new Date(), days = 90) {
  const person = peopleOf(db).find((p) => p.id === personId) || peopleOf(db)[0];
  const ctx = contextOf(person, now);
  const hm = withDefaults(db.healthMeasures);
  const all = readingsOf(hm, person.id);
  const latest = Object.values(latestByKind(hm, person.id)).sort((a, b) => TREND_KINDS.indexOf(a.kind) - TREND_KINDS.indexOf(b.kind) || String(a.kind).localeCompare(b.kind)).map((r) => {
    const a = assess(r.kind, r.v, ctx);
    return { kind: r.kind, label: measureOf(r.kind)?.label || r.kind, text: formatReading(r.kind, r.v), at: r.at, level: a.level, levelLabel: LEVELS[a.level]?.label || '', tone: a.tone };
  });
  return {
    person, age: ageFrom(person.dob, now), latest, days,
    trends: TREND_KINDS.map((k) => trendOf(all, k, days, now)).filter(Boolean),
    medicines: medicinesFor(db, person, now),
    taking: medicinesFor(db, person, now).map((m) => ({ name: m.name, taken: adherence(db.medicines, m.id, 30, now), missed: missedCount(db.medicines, m.id, 30, now) })),
    profile: person.self ? { bloodGroup: db.profile?.bloodGroup || '', allergies: db.profile?.allergies || '', conditions: db.profile?.conditions || '', emergencyName: db.profile?.emergencyName || '', emergencyPhone: db.profile?.emergencyPhone || '' } : null,
  };
}

const dose = (m) => [m.dose, (m.times || []).join(', '), m.food === 'before' ? 'before food' : m.food === 'after' ? 'after food' : ''].filter(Boolean).join(' · ');

export async function doctorReportPdf(db, personId = ME, now = new Date(), days = 90) {
  const r = doctorReport(db, personId, now, days);
  const sections = [];
  const who = [r.person.name, r.age != null ? `${r.age} years` : '', r.person.gender, r.person.relation && !r.person.self ? r.person.relation : ''].filter(Boolean).join(' · ');
  if (r.profile && (r.profile.bloodGroup || r.profile.allergies || r.profile.conditions)) {
    sections.push({ heading: 'About', rows: [['Blood group', r.profile.bloodGroup || '-'], ['Allergies', r.profile.allergies || 'None noted'], ['Known conditions', r.profile.conditions || 'None noted']] });
  }
  if (r.latest.length) sections.push({ heading: 'Latest readings', table: { head: ['Reading', 'Value', 'Date', 'Judged'], rows: r.latest.map((x) => [x.label, x.text, dayText(x.at), x.levelLabel]) } });
  if (r.trends.length) {
    sections.push({
      heading: `Last ${r.days} days`,
      table: { head: ['Reading', 'Times', 'Average', 'Lowest - highest', 'Change'], rows: r.trends.map((t) => [t.label, String(t.n), t.kind === 'bp' && t.avgDia != null ? `${t.avg}/${t.avgDia}` : String(t.avg), `${t.min} - ${t.max}`, t.n > 1 ? `${t.change > 0 ? '+' : ''}${t.change}` : '-']) },
    });
  }
  sections.push(r.medicines.length
    ? { heading: 'Medicines now', table: { head: ['Medicine', 'Dose and times'], rows: r.medicines.map((m) => [m.name, dose(m)]) } }
    : { heading: 'Medicines now', lines: ['None recorded in the app.'] });
  // How the medicines were really taken: the doctor sees the pattern, not just the prescription.
  if (r.taking.some((x) => x.taken != null)) sections.push({ heading: 'How they were taken (last 30 days)', table: { head: ['Medicine', 'Doses taken', 'Doses missed'], rows: r.taking.map((x) => [x.name, x.taken == null ? '-' : `${x.taken}%`, String(x.missed)]) } });
  if (r.profile?.emergencyName) sections.push({ heading: 'Emergency contact', lines: [`${r.profile.emergencyName}${r.profile.emergencyPhone ? ` - ${r.profile.emergencyPhone}` : ''}`] });
  const base64 = await simplePdfBase64({
    title: 'Health summary', subtitle: who, sections,
    footer: `Made with Personal Tracker on ${now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. Readings were typed in by the person; ranges are general guides, not a diagnosis.`,
  });
  return { base64, report: r };
}
