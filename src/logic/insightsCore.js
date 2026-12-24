/**
 * Smart summaries made only from what the app already holds (nothing leaves the phone):
 *  - dailyScore:    one 0-100 number for today from steps, water, medicines and habits
 *  - weeklyReview:  this week against the one before, what improved, what slipped, one thing to try
 *  - usualTimes:    when a medicine is really taken, and a suggestion to move its reminder
 *  - refillText:    the message to send a pharmacy for the medicines running low
 *  - trendAlerts:   a reading that has got worse three times in a row
 *  - visitPrep:     a plain-text page for a doctor visit, with the person's own questions
 * Pure: data in, result out.
 */
import { ME, peopleOf, withDefaults as hmDefaults, readingsOf, measureOf, contextOf, assess, formatReading, LEVELS } from './healthMeasures';
import { todayStatus, adherence, lowStock, suggestedRefill, daysLeft, dayKey, timeWords, normalize as medNormalize } from './medicineCore';
import { todaySummary } from './habitCore';
import { withDefaults as waterDefaults, totalOn, goalOn } from './water';
import { doctorReport } from './doctorReport';

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

/* ---------- today's score ---------- */

const WEIGHTS = { steps: 3, water: 3, medicines: 3, habits: 1 };
export const SCORE_LABELS = [[85, 'Excellent'], [65, 'Good'], [40, 'Fair'], [0, 'Getting started']];

/** { score 0-100, label, parts: [{ key, label, pct }] }. A part with nothing to do today (no medicines, no habits) is left out, not counted as zero. */
export function dailyScore(db = {}, now = new Date(), liveSteps = null) {
  const parts = [];
  const goal = Number(db.steps?.goal) || 8000;
  const steps = liveSteps != null ? liveSteps : Number(db.steps?.daily?.[keyOf(now)]) || 0;
  parts.push({ key: 'steps', label: 'Steps', pct: clamp01(steps / goal) });
  const w = waterDefaults(db.water);
  const wg = goalOn(w, now);
  if (wg > 0) parts.push({ key: 'water', label: 'Water', pct: clamp01(totalOn(w, now) / wg) });
  const meds = todayStatus(db.medicines, dayKey(now), now);
  // Only doses already due count (a dose at 8 pm does not lower the score at noon); a skipped one is the person's choice and is left out.
  const nowHm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const due = meds.doses.filter((d) => d.status !== 'skipped' && (d.status || d.time <= nowHm));
  if (due.length) parts.push({ key: 'medicines', label: 'Medicines', pct: due.filter((d) => d.status === 'taken').length / due.length });
  const hs = todaySummary(db.habits || {}, dayKey(now));
  if (hs) parts.push({ key: 'habits', label: 'Habits', pct: hs.done / hs.total });
  const wsum = parts.reduce((s, p) => s + WEIGHTS[p.key], 0);
  const score = Math.round(100 * parts.reduce((s, p) => s + WEIGHTS[p.key] * p.pct, 0) / wsum);
  const label = SCORE_LABELS.find(([min]) => score >= min)[1];
  return { score, label, parts: parts.map((p) => ({ ...p, pct: Math.round(p.pct * 100) })) };
}

/* ---------- the weekly review ---------- */

const avg = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const pctChange = (a, b) => (b > 0 && a != null ? Math.round(((a - b) / b) * 100) : null);

function windowAvg(db, end, days, valueOn) {
  const vals = [];
  for (let i = 0; i < days; i++) { const v = valueOn(new Date(end.getTime() - i * DAY)); if (v != null) vals.push(v); }
  return avg(vals);
}
function medAdherenceAvg(db, end) {
  const items = (db.medicines?.items || []).filter((m) => m.active !== false);
  const vals = items.map((m) => adherence(db.medicines, m.id, 7, end)).filter((v) => v != null);
  return avg(vals);
}

/** This week (the last 7 days) against the 7 before. { items, improved, slipped, tip } where an item is { key, label, now, before, unit, changePct }. */
export function weeklyReview(db = {}, now = new Date()) {
  const prevEnd = new Date(now.getTime() - 7 * DAY);
  const w = waterDefaults(db.water);
  const stepsOn = (d) => (db.steps?.daily?.[keyOf(d)] != null ? Number(db.steps.daily[keyOf(d)]) : null);
  const waterOn = (d) => { const t = totalOn(w, d); return t > 0 ? t : null; };
  const rows = [
    { key: 'steps', label: 'Steps a day', unit: '', now: windowAvg(db, now, 7, stepsOn), before: windowAvg(db, prevEnd, 7, stepsOn) },
    { key: 'water', label: 'Water a day', unit: 'ml', now: windowAvg(db, now, 7, waterOn), before: windowAvg(db, prevEnd, 7, waterOn) },
    { key: 'medicines', label: 'Medicines taken', unit: '%', now: medAdherenceAvg(db, now), before: medAdherenceAvg(db, prevEnd) },
  ].filter((r) => r.now != null).map((r) => ({ ...r, now: Math.round(r.now), before: r.before == null ? null : Math.round(r.before), changePct: r.before == null ? null : pctChange(r.now, r.before) }));
  const improved = rows.filter((r) => r.changePct != null && r.changePct >= 10).map((r) => r.key);
  const slipped = rows.filter((r) => r.changePct != null && r.changePct <= -10).map((r) => r.key);
  const goal = Number(db.steps?.goal) || 8000;
  let tip;
  const stepsRow = rows.find((r) => r.key === 'steps');
  const medRow = rows.find((r) => r.key === 'medicines');
  if (medRow && medRow.now < 80) tip = 'Medicines come first: set the ones you forget to Alarm, so they ring until you answer.';
  else if (stepsRow && stepsRow.now < goal * 0.7) tip = 'Add one short walk after a meal. Ten minutes a day lifts the weekly average more than it sounds.';
  else if (rows.find((r) => r.key === 'water' && r.now < goalOn(w, now) * 0.7)) tip = 'Drink a glass when you wake up and one with each meal. That is already four.';
  else tip = 'Keep what you are doing. Pick one habit to protect on your busiest day.';
  return { items: rows, improved, slipped, tip, hasData: rows.length > 0 };
}

/** The review as one line for a notification: "Steps 8,200 ▲ 12% · Water 1,900 ml ▼ 5%". */
export function weeklyLine(review, say = (x) => x) {
  const names = { steps: 'Steps', water: 'Water', medicines: 'Medicines' };
  const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return review.items.map((r) => `${say(names[r.key])} ${num(r.now)}${r.unit ? ` ${r.unit}` : ''}${r.changePct == null || r.changePct === 0 ? '' : ` ${r.changePct > 0 ? '▲' : '▼'} ${Math.abs(r.changePct)}%`}`).join(' · ');
}

/* ---------- when medicines are really taken ---------- */

const minutesOf = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
const hhmm = (min) => `${pad(Math.floor(((min % 1440) + 1440) % 1440 / 60))}:${pad(((min % 60) + 60) % 60)}`;

/** For each medicine time taken at least `minSamples` times in the last `days` days at a steady different time: [{ id, name, time, suggested, offsetMin, samples }]. */
export function usualTimes(meds, now = new Date(), days = 14, minSamples = 5, minShift = 20) {
  const s = medNormalize(meds);
  const out = [];
  const from = new Date(now.getTime() - days * DAY);
  for (const item of s.items) {
    if (item.active === false) continue;
    for (const time of item.times || []) {
      const diffs = [];
      for (const [day, perDay] of Object.entries(s.log)) {
        const e = perDay?.[item.id]?.[time];
        if (e?.status !== 'taken' || !e.at) continue;
        const at = new Date(e.at);
        if (at < from || Number.isNaN(at.getTime())) continue;
        const [y, mo, d] = day.split('-').map(Number);
        const diff = Math.round((at.getTime() - new Date(y, mo - 1, d, ...time.split(':').map(Number)).getTime()) / 60000);
        if (Math.abs(diff) <= 180) diffs.push(diff);             // a dose caught up much later is not the usual time
      }
      if (diffs.length < minSamples) continue;
      const sorted = [...diffs].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const spread = sorted[sorted.length - 1 - Math.floor(sorted.length * 0.2)] - sorted[Math.floor(sorted.length * 0.2)];
      if (Math.abs(median) >= minShift && spread <= 90) out.push({ id: item.id, name: item.name, time, suggested: hhmm(minutesOf(time) + Math.round(median / 5) * 5), offsetMin: median, samples: diffs.length });
    }
  }
  return out;
}

/* ---------- refills ---------- */

/** The message to send a pharmacy for the medicines running low, or null when nothing is low. */
export function refillText(db = {}, now = new Date(), say = (s) => s) {
  const low = lowStock(db.medicines, dayKey(now));
  if (!low.length) return null;
  const lines = low.map((m) => {
    const d = daysLeft(m);
    return `- ${m.name}${m.dose ? ` ${m.dose}` : ''}: ${suggestedRefill(m)} ${say('tablets')} (${m.stock} ${say('left')}${d != null ? `, ~${d} ${say(d === 1 ? 'day' : 'days')}` : ''})`;
  });
  const name = db.profile?.displayName ? `\n${db.profile.displayName}` : '';
  return `${say('Hello, I would like to refill these medicines:')}\n${lines.join('\n')}\n${say('Please tell me when they are ready.')}${name}`;
}

/* ---------- readings getting worse ---------- */

const RANK = { normal: 0, info: 0, borderline: 1, low: 1, high: 2, veryLow: 2, veryHigh: 3 };

/** A kind of reading whose last three assessments each got worse: [{ personId, person, kind, label, steps: [labels], text }]. */
export function trendAlerts(db = {}, now = new Date(), maxAgeDays = 60) {
  const hm = hmDefaults(db.healthMeasures);
  const out = [];
  for (const person of peopleOf(db)) {
    const kinds = [...new Set(readingsOf(hm, person.id).map((r) => r.kind))];
    for (const kind of kinds) {
      const last3 = readingsOf(hm, person.id, kind).slice(0, 3).reverse();      // oldest first
      if (last3.length < 3 || now - new Date(last3[2].at) > maxAgeDays * DAY) continue;
      const res = last3.map((r) => assess(kind, r.v, contextOf(person, new Date(r.at))));
      const ranks = res.map((a) => RANK[a.level] ?? 0);
      if (ranks[0] < ranks[1] && ranks[1] <= ranks[2] || ranks[0] <= ranks[1] && ranks[1] < ranks[2]) {
        if (ranks[2] < 1) continue;
        const label = measureOf(kind)?.label || kind;
        out.push({ personId: person.id, person: person.name, self: !!person.self, kind, label, steps: res.map((a) => LEVELS[a.level]?.label || a.label), text: `${label} has got worse over your last 3 readings (${res.map((a) => LEVELS[a.level]?.label || a.label).join(' → ')}). It is worth showing a doctor.` });
      }
    }
  }
  return out;
}

/* ---------- before a doctor visit ---------- */

/** A plain-text page to read out or send: who, latest readings, medicines and how well they were taken, what got worse, and the person's questions. */
export function visitPrep(db = {}, personId = ME, questions = [], now = new Date()) {
  const r = doctorReport(db, personId, now, 90);
  const lines = [`Visit notes for ${r.person.name}${r.age != null ? `, ${r.age} years` : ''} - ${now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`, ''];
  if (r.latest.length) { lines.push('Latest readings'); r.latest.forEach((x) => lines.push(`- ${x.label}: ${x.text} (${x.levelLabel})`)); lines.push(''); }
  const trends = trendAlerts(db, now).filter((a) => a.personId === r.person.id);
  if (trends.length) { lines.push('Getting worse'); trends.forEach((a) => lines.push(`- ${a.text}`)); lines.push(''); }
  if (r.medicines.length) {
    lines.push('Medicines');
    r.medicines.forEach((m) => { const t = r.taking.find((x) => x.name === m.name); lines.push(`- ${m.name}${m.dose ? ` ${m.dose}` : ''} at ${(m.times || []).map(timeWords).join(', ')}${t && t.taken != null ? ` - taken ${t.taken}% of doses this month${t.missed ? `, ${t.missed} missed` : ''}` : ''}`); });
    lines.push('');
  }
  const qs = questions.map((q) => String(q || '').trim()).filter(Boolean);
  lines.push('My questions');
  if (qs.length) qs.forEach((q, i) => lines.push(`${i + 1}. ${q}`)); else lines.push('(none written yet)');
  return { text: lines.join('\n'), person: r.person, hasQuestions: qs.length > 0 };
}
