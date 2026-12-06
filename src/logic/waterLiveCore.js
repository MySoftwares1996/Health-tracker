/**
 * The numbers behind the live Water screen (iOS look): the glass, the hour strip, the History tab and its tip. Pure, so it is tested
 * (tests/suites/water-live.mjs). The screen is src/WaterLive.js; the data and goals are src/water.js.
 */
import { dayKey, lastDays, totalOn, goalOn, withDefaults, waterOf } from './water';

/**
 * The colour of the water in the glass for each kind of drink: [top (the wave), body]. rgb() on purpose: these are the drinks' own colours
 * (tea is amber, milk is cream), not the app's theme.
 */
export const WATER_PALETTE = {
  water: ['rgb(90,178,255)', 'rgb(10,132,255)'],
  tea: ['rgb(232,178,106)', 'rgb(184,116,30)'],
  coffee: ['rgb(160,112,80)', 'rgb(98,62,38)'],
  milk: ['rgb(250,246,238)', 'rgb(236,228,214)'],
  buttermilk: ['rgb(247,243,232)', 'rgb(228,222,204)'],
  juice: ['rgb(255,184,92)', 'rgb(240,128,20)'],
};
export const DRINK_ORDER = ['water', 'tea', 'coffee', 'milk', 'buttermilk', 'juice'];
export const drinkColours = (kind) => WATER_PALETTE[kind] || WATER_PALETTE.water;
export const kindIndex = (kind) => Math.max(0, DRINK_ORDER.indexOf(kind));

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const num = (n, d = 0) => (Number.isFinite(Number(n)) ? Number(n) : d);

/** How full the glass is, 0..1. */
export const fillShare = (value, goal) => (num(goal) > 0 ? clamp(num(value) / num(goal), 0, 1) : 0);

/**
 * Drag up on the glass to set an amount: `dy` is how far the finger moved (negative = up). The glass's whole height is `maxMl`;
 * the amount is rounded to `step` ml. Dragging down never goes below 0.
 */
export function amountFromDrag(dy, { height = 210, maxMl = 1000, step = 10 } = {}) {
  const share = clamp(-num(dy) / Math.max(1, num(height, 210)), 0, 1);
  return Math.round((share * maxMl) / step) * step;
}

/** The hours the "Your day" strip shows: 7 am to 9 pm. */
export const DAY_FROM = 7;
export const DAY_TO = 21;

/** Today's water by hour, 7 am to 9 pm: [{ hour, ml }] (earlier or later drinks count in the first or last bar), and the tallest bar. */
export function hourBuckets(w, now = new Date(), from = DAY_FROM, to = DAY_TO) {
  const cur = withDefaults(w);
  const bars = Array.from({ length: to - from + 1 }, (_, i) => ({ hour: from + i, ml: 0 }));
  for (const x of cur.log[dayKey(now)] || []) {
    const h = clamp(new Date(x.at).getHours(), from, to);
    bars[h - from].ml += waterOf(x);
  }
  return { bars, max: Math.max(0, ...bars.map((b) => b.ml)) };
}

/** A bar's height in points: the tallest fills `chartH`, a drink always shows a little. */
export const barHeight = (value, max, chartH) => (num(value) > 0 && num(max) > 0 ? Math.max(4, Math.round((num(value) / num(max)) * chartH)) : 0);

/** "10 am", "1 pm", "12 am". */
export const hourLabel = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`;

/** The water drunk in each hour of the day (0..23) over the last `days` days. */
export function hourPattern(w, days = 14, now = new Date()) {
  const cur = withDefaults(w);
  const out = Array.from({ length: 24 }, () => 0);
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    for (const x of cur.log[dayKey(d)] || []) out[new Date(x.at).getHours()] += waterOf(x);
  }
  return out;
}

const PARTS = [['morning', 6, 11, '10:00'], ['afternoon', 12, 17, '15:00'], ['evening', 18, 22, '18:00']];

/**
 * What the last two weeks say: { peakFrom, peakTo (the busiest three hours), part ('morning' | 'afternoon' | 'evening', the part of the
 * day with the least), time ('HH:MM' for a reminder there) } or null when there is too little to say (under 1 L in all).
 */
export function hydrationTip(pattern) {
  const p = Array.from({ length: 24 }, (_, h) => num(pattern?.[h]));
  const total = p.reduce((s, x) => s + x, 0);
  if (total < 1000) return null;
  let best = 0;
  let from = 0;
  for (let h = 0; h <= 21; h++) {
    const s = p[h] + p[h + 1] + p[h + 2];
    if (s >= best && s > 0) { best = s; from = h; }    // a tie goes to the later start, so the window begins at the busy hour
  }
  const parts = PARTS.map(([name, a, b, time]) => ({ name, time, ml: p.slice(a, b + 1).reduce((s, x) => s + x, 0) }));
  const low = parts.reduce((m, x) => (x.ml < m.ml ? x : m), parts[0]);
  return { peakFrom: from, peakTo: from + 3, part: low.name, time: low.time, lowShare: Math.round((low.ml / total) * 100) };
}

/** Percent change from `prev` to `cur`, rounded; null when there is nothing before to compare with. */
export const trendPct = (cur, prev) => (num(prev) > 0 ? Math.round(((num(cur) - num(prev)) / num(prev)) * 100) : null);

/** The average a day over the `n` days just before the last `n` (for "▲ 12%"). */
export function avgBefore(w, n = 7, now = new Date()) {
  const earlier = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
  const days = lastDays(w, n, earlier);
  return Math.round(days.reduce((s, d) => s + d.ml, 0) / n);
}

/** The longest run of days at goal in the last year (today in progress never breaks a run). */
export function bestStreak(w, now = new Date()) {
  const days = lastDays(w, 365, now);
  let run = 0;
  let best = 0;
  days.forEach((d, i) => {
    if (d.hit) { run++; if (run > best) best = run; } else if (i !== days.length - 1) run = 0;
  });
  return best;
}

/** The last 12 months, oldest first: { key 'YYYY-MM', month (0-11), avg (a day, over the days logged), logged, hit (days at goal) }. */
export function yearMonths(w, now = new Date()) {
  const cur = withDefaults(w);
  const out = [];
  for (let i = 11; i >= 0; i--) {
    const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
    let total = 0;
    let logged = 0;
    let hit = 0;
    for (const k of Object.keys(cur.log)) {
      if (!k.startsWith(key)) continue;
      const [y, mo, da] = k.split('-').map(Number);
      const d = new Date(y, mo - 1, da);
      const ml = totalOn(cur, d);
      if (ml > 0) { total += ml; logged++; if (ml >= goalOn(cur, d)) hit++; }
    }
    out.push({ key, month: m.getMonth(), avg: logged ? Math.round(total / logged) : 0, logged, hit });
  }
  return out;
}

/** A few emoji for the "goal reached" confetti, spread across the width: [{ x (0..1), delay (ms), spin (turns), emoji }]. Fixed, so it is tested. */
export function confettiSpecs(n = 14) {
  const set = ['🎉', '🎊', '✨', '💧', '⭐'];
  return Array.from({ length: n }, (_, i) => ({ x: ((i * 37) % 100) / 100, delay: (i * 53) % 420, spin: 1 + (i % 3), emoji: set[i % set.length] }));
}

/** The 7 week days' bars start from Monday's two letters etc. are drawn by the screen; this is the label every `step` days for the month. */
export const monthLabelEvery = (n, i, step = 5) => (n - 1 - i) % step === 0;
