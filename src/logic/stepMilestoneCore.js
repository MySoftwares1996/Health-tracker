/**
 * Step milestones: a notification each time the day's steps pass another 1,000 ("You have completed 3,000 steps. Keep moving forward to
 * achieve your step goal of 8,000."), and one when the goal is reached. Pure (tested); src/stepAlerts.js shows them.
 */
export const EVERY = 1000;
const QUIET_FROM = 23;           // no notification from 11 pm to 6 am (the milestone is still counted, so it is not announced at 6)
const QUIET_TO = 6;

/** 1000 -> "1,000". */
export const withCommas = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Days in a row, ending yesterday, on which the goal was reached: `daily` = { 'YYYY-MM-DD': steps }. */
export function streakBefore(daily, goal, day) {
  const g = Math.round(Number(goal) || 0);
  if (!(g > 0)) return 0;
  const [y, m, d] = day.split('-').map(Number);
  let n = 0;
  for (let i = 1; i < 400; i++) {
    const x = new Date(y, m - 1, d - i);
    const k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if ((Number(daily?.[k]) || 0) >= g) n++; else break;
  }
  return n;
}

/** How many of the last 7 days (today included) reached the goal. */
export function goalDaysThisWeek(daily, goal, day, todaySteps) {
  const g = Math.round(Number(goal) || 0);
  if (!(g > 0)) return 0;
  const [y, m, d] = day.split('-').map(Number);
  let n = (Number(todaySteps) || 0) >= g ? 1 : 0;
  for (let i = 1; i < 7; i++) {
    const x = new Date(y, m - 1, d - i);
    const k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if ((Number(daily?.[k]) || 0) >= g) n++;
  }
  return n;
}

export const isQuiet = (hour) => hour >= QUIET_FROM || hour < QUIET_TO;

/**
 * `total`: steps so far today; `goal`: the daily goal (0 = none); `rec`: what was already announced { day, n, goal } (n = the highest
 * milestone, goal = the goal message was given); `day`: today's key; `hour`: the hour now.
 * Returns { message: { title, body } | null, rec }. Several milestones passed since the last check give one message for the highest.
 */
export function milestoneNow({ total, goal = 0, rec = null, day, hour = 12, every = EVERY, daily = null }) {
  const steps = Math.max(0, Math.round(Number(total) || 0));
  const g = Math.max(0, Math.round(Number(goal) || 0));
  let r = rec && rec.day === day ? { day, n: Number(rec.n) || 0, goal: !!rec.goal } : { day, n: 0, goal: false };
  const m = Math.floor(steps / every) * every;
  const goalNow = g > 0 && steps >= g && !r.goal;
  if (!goalNow && (m < every || m <= r.n)) return { message: null, rec: r };
  const next = { day, n: Math.max(r.n, m), goal: r.goal || goalNow };
  if (isQuiet(hour)) return { message: null, rec: next };
  if (goalNow) {
    const run = streakBefore(daily, g, day) + 1;
    const week = goalDaysThisWeek(daily, g, day, steps);
    const extra = run >= 2 ? ` That is ${run} days in a row!` : week >= 2 ? ` ${week} of the last 7 days reached.` : '';
    return { message: { title: `🎉 ${withCommas(g)} steps - goal reached!`, body: `You have completed ${withCommas(steps)} steps and reached your goal of ${withCommas(g)}. Great job!${extra}` }, rec: next };
  }
  const body = g > 0 && steps >= g
    ? `You have completed ${withCommas(m)} steps, beyond your goal of ${withCommas(g)}. Keep it up!`
    : g > 0
      ? `You have completed ${withCommas(m)} steps. Keep moving forward to achieve your step goal of ${withCommas(g)}.`
      : `You have completed ${withCommas(m)} steps. Keep moving forward!`;
  return { message: { title: `👟 ${withCommas(m)} steps done`, body }, rec: next };
}
