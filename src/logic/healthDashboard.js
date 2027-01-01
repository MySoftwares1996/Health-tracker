/**
 * The Health dashboard's figures: steps and water week by week (this week against last, the best week, streaks),
 * and your weight, blood pressure and sleep from Health Measures. Pure, so it is
 * tested; src/screens/HealthDashboard.js draws it.
 */
import { oldestFirst } from './order';
import { plausibleWeight, plausibleHeight } from './bodyLimits';
import { withDefaults as waterDefaults } from './water';
import { ME, bmiValue } from './healthMeasures';

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const back = (now, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
const round1 = (n) => Math.round(n * 10) / 10;
const avg = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

/** Monday of the week `d` is in. */
export function weekStart(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/**
 * `weeks` Monday-to-Sunday weeks ending with this one, oldest first: { start, label, total, avg, daysAtGoal, days }.
 * `avg` is over the days that have passed (this week so far) and had anything; `valueOn(key)` gives a day's figure.
 */
export function weekly(valueOn, goal, weeks = 12, now = new Date()) {
  const thisMon = weekStart(now);
  const todayK = keyOf(now);
  const out = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const start = new Date(thisMon.getFullYear(), thisMon.getMonth(), thisMon.getDate() - 7 * w);
    const vals = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      if (keyOf(d) > todayK) break;
      vals.push(Number(valueOn(keyOf(d))) || 0);
    }
    const logged = vals.filter((v) => v > 0);
    const total = vals.reduce((s, v) => s + v, 0);
    out.push({
      start: keyOf(start), label: `${start.getDate()} ${start.toLocaleDateString('en-IN', { month: 'short' })}`,
      total, avg: Math.round(avg(logged)), daysAtGoal: goal ? vals.filter((v) => v >= goal).length : 0, days: vals.length,
    });
  }
  return out;
}

/** Days in a row at goal ending today (today not yet at goal does not break it), and the longest run in `lookback` days. */
export function streaks(valueOn, goal, now = new Date(), lookback = 400) {
  let current = 0; let counting = true; let run = 0; let longest = 0;
  for (let i = 0; i < lookback; i++) {
    const hit = goal > 0 && (Number(valueOn(keyOf(back(now, i)))) || 0) >= goal;
    if (counting) { if (hit) current++; else if (i > 0) counting = false; }
    if (hit) { run++; longest = Math.max(longest, run); } else run = 0;
  }
  return { current, longest };
}

/** One habit (steps or water) summed up: this week vs last, the best week, streaks and the 12 weeks for the chart. */
export function habitSummary(valueOn, goal, now = new Date()) {
  const weeks = weekly(valueOn, goal, 12, now);
  const thisW = weeks[weeks.length - 1]; const lastW = weeks[weeks.length - 2];
  const done = weeks.slice(0, -1).filter((w) => w.total > 0);
  const best = done.reduce((b, w) => (w.total > (b?.total || 0) ? w : b), null);
  const change = lastW?.avg ? Math.round(((thisW.avg - lastW.avg) / lastW.avg) * 100) : null;
  const last30 = Array.from({ length: 30 }, (_, i) => Number(valueOn(keyOf(back(now, i)))) || 0).filter((v) => v > 0);
  return { weeks, thisWeek: thisW, lastWeek: lastW, best, change, avg30: Math.round(avg(last30)), ...streaks(valueOn, goal, now) };
}

/** Your readings of one kind (from Health Measures, "me"), oldest first, within `days`. */
function myReadings(hm, kind, days, now) {
  const from = back(now, days).getTime();
  return (hm?.readings || []).filter((r) => r.personId === ME && r.kind === kind && new Date(r.at).getTime() >= from)
    .sort((a, b) => oldestFirst(a.at, b.at));
}

/** Weight: latest, the change over 30 days, BMI, and the points for a trend line. */
function weightSummary(db = {}, now = new Date()) {
  const rs = myReadings(db.healthMeasures, 'weight', 365, now).map((r) => ({ at: r.at, value: Number(r.v?.value) })).filter((p) => p.value > 0);
  const latest = rs[rs.length - 1]?.value ?? plausibleWeight(db.steps?.weightKg);
  const monthAgo = back(now, 30).toISOString();
  const before = [...rs].reverse().find((p) => p.at <= monthAgo) || rs[0];
  const change = before && rs.length > 1 && latest != null ? round1(latest - before.value) : null;
  const bmi = latest ? bmiValue(latest, plausibleHeight(db.steps?.heightCm) || 0) : null;
  return { latest, change, bmi: bmi ? round1(bmi) : null, points: rs.slice(-30), fromSettings: !rs.length && latest != null };
}

/** Blood pressure: latest, 30-day average and the points for top and bottom lines. */
function bpSummary(db = {}, now = new Date()) {
  const rs = myReadings(db.healthMeasures, 'bp', 365, now).map((r) => ({ at: r.at, sys: Number(r.v?.sys), dia: Number(r.v?.dia) })).filter((p) => p.sys > 0 && p.dia > 0);
  const recent = rs.filter((p) => new Date(p.at).getTime() >= back(now, 30).getTime());
  return {
    latest: rs[rs.length - 1] || null,
    avg30: recent.length ? { sys: Math.round(avg(recent.map((p) => p.sys))), dia: Math.round(avg(recent.map((p) => p.dia))), n: recent.length } : null,
    high: recent.filter((p) => p.sys >= 140 || p.dia >= 90).length,
    points: rs.slice(-30),
  };
}

/** Sleep in hours over the last 30 days, from Health Measures. */
export function sleepSummary(db = {}, now = new Date()) {
  const byDay = {};
  for (const r of myReadings(db.healthMeasures, 'sleep', 30, now)) byDay[keyOf(new Date(r.at))] = Number(r.v?.value) || 0;
  const vals = Object.values(byDay).filter((v) => v > 0);
  return { avg: vals.length ? round1(avg(vals)) : null, nights: vals.length, short: vals.filter((v) => v < 6).length };
}

/** Everything the dashboard shows. */
export function healthDashboard(db = {}, now = new Date(), liveSteps = 0) {
  const todayK = keyOf(now);
  const daily = db.steps?.daily || {};
  const stepsOn = (k) => (Number(daily[k]) || 0) + (k === todayK ? liveSteps : 0);
  const w = waterDefaults(db.water);
  const waterOn = (k) => (w.log[k] || []).reduce((s, x) => s + (Number(x.ml) || 0), 0);
  return {
    steps: { goal: Number(db.steps?.goal) || 0, ...habitSummary(stepsOn, Number(db.steps?.goal) || 0, now) },
    water: { goal: w.goalMl, ...habitSummary(waterOn, w.goalMl, now) },
    weight: weightSummary(db, now),
    bp: bpSummary(db, now),
    sleep: sleepSummary(db, now),
  };
}
