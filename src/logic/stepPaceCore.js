/**
 * Step pace and the six-month goal grid (pure, no React).
 *  - `usualBy`: the steps you usually have by the start of an hour, from the hourly history of the last days.
 *  - `paceCard`: what the Home card says, or null (only when you are well behind your usual pace, in the daytime, not hidden).
 *  - `goalGrid`: the last 26 weeks as a grid of goal levels, with the streak and the best month.
 */
import { streakBefore } from './stepMilestoneCore';

const pad = (n) => String(n).padStart(2, '0');
export const dayKeyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKeyOf(new Date(y, m - 1, d + n)); };

export const PACE_FROM = 10;           // the card shows from 10 am ...
export const PACE_TO = 21;             // ... to 9 pm
export const PACE_BEHIND = 0.6;        // only when under 60% of the usual figure
export const PACE_MIN_USUAL = 1000;    // and the usual figure is worth mentioning
export const PACE_LATER_MIN = 20;

/** Steps taken before `hour` on one day from its hourly record (hour -> steps). */
const before = (rec, hour) => { let n = 0; for (let h = 0; h < hour; h++) n += Number(rec?.[h]) || 0; return n; };

/**
 * The steps you usually have by the start of `hour`: the average of the last `days` days that have hourly records.
 * With fewer than 3 such days, your average whole day is spread over the waking hours (6 am to 11 pm), as the gap sharing does.
 */
export function usualBy(hourly = {}, daily = {}, day, hour, days = 14) {
  const seen = [];
  for (let i = 1; i <= days; i++) {
    const k = addDays(day, -i);
    const rec = hourly?.[k];
    if (rec && (Number(daily?.[k]) || 0) > 0) seen.push(before(rec, hour));
  }
  if (seen.length >= 3) return Math.round(seen.reduce((a, b) => a + b, 0) / seen.length);
  const totals = [];
  for (let i = 1; i <= days; i++) { const v = Number(daily?.[addDays(day, -i)]) || 0; if (v > 0) totals.push(v); }
  if (!totals.length) return 0;
  const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
  const frac = Math.min(1, Math.max(0, (hour - 6) / 17));
  return Math.round(avg * frac);
}

/** The Home card, or null. `settings.stepPaceOff` is the day it was hidden for; `settings.stepPaceUntil` a time (ms) it waits for. */
export function paceCard({ steps, goal, hourly, daily, day, hour, now = Date.now(), settings = {} }) {
  const g = Math.round(Number(goal) || 0);
  const s = Math.round(Number(steps) || 0);
  if (!(g > 0) || s >= g) return null;
  if (hour < PACE_FROM || hour >= PACE_TO) return null;
  if (settings.stepPaceOff === day) return null;
  if (Number(settings.stepPaceUntil) > now) return null;
  const usual = usualBy(hourly, daily, day, hour);
  if (usual < PACE_MIN_USUAL || s >= usual * PACE_BEHIND) return null;
  return { steps: s, usual, pct: Math.min(1, s / usual) };
}

export const PACE_MAX_PER_DAY = 2;
export const PACE_GAP_MIN = 120;

/** Whether a walk notification may go out now: inside the daytime window, under two a day, at least two hours after the last one. `rec` = { day, count, at }. */
export function paceNotice({ rec, day, now = Date.now(), hour }) {
  if (hour < PACE_FROM || hour >= PACE_TO) return false;
  if (rec && rec.day === day) {
    if ((Number(rec.count) || 0) >= PACE_MAX_PER_DAY) return false;
    if (now - (Number(rec.at) || 0) < PACE_GAP_MIN * 60000) return false;
  }
  return true;
}

/** A goal level for one day: -1 future, 0 under a quarter of the goal, 1 under half, 2 under the goal, 3 reached. */
export function levelOf(steps, goal, future = false) {
  if (future) return -1;
  const g = Number(goal) || 0;
  const v = Number(steps) || 0;
  if (!(g > 0) || v < g * 0.25) return 0;
  return v >= g ? 3 : v >= g * 0.5 ? 2 : 1;
}

export const GRID_WEEKS = 26;

/**
 * The last 26 weeks, Sunday to Saturday per column. `today` is 'YYYY-MM-DD'. `cols` is [[level x 7] x 26], the last column ends on today's week.
 * `goalDays` counts the days that reached the goal, `streak` the days in a row up to today (today counts once it reaches the goal),
 * `best` the longest run in the grid, `bestMonth` the month with most goal days.
 */
export function goalGrid(daily = {}, goal = 0, today) {
  const [y, m, d] = today.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  const start = addDays(today, -(dow + (GRID_WEEKS - 1) * 7));
  const cols = [];
  let goalDays = 0; let run = 0; let best = 0; const byMonth = {};
  for (let w = 0; w < GRID_WEEKS; w++) {
    const col = [];
    for (let r = 0; r < 7; r++) {
      const key = addDays(start, w * 7 + r);
      const future = key > today;
      const lv = levelOf(daily[key], goal, future);
      col.push(lv);
      if (!future) {
        if (lv === 3) { goalDays++; run++; best = Math.max(best, run); const mk = key.slice(0, 7); byMonth[mk] = (byMonth[mk] || 0) + 1; } else if (key !== today) run = 0;
      }
    }
    cols.push(col);
  }
  const reachedToday = levelOf(daily[today], goal) === 3;
  const streak = streakBefore(daily, goal, today) + (reachedToday ? 1 : 0);
  const top = Object.entries(byMonth).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0];
  return { cols, goalDays, streak, best: Math.max(best, streak), bestMonth: top ? { key: top[0], days: top[1] } : null, start };
}
