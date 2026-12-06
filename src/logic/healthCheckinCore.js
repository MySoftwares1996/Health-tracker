/**
 * Health check-in: one notification every 2 hours in the daytime that sums up the day so far for steps and water
 * ("⏱️ Your day so far" / "👣 4,200 of 10,000 steps · 💧 900 of 2,500 ml"), with a gentle nudge when behind and a
 * word of praise when the goals are met. Pure (tested); src/healthCheckin.js reads the real numbers and shows it.
 * Words go through the `trf` given (the app's translator) so Telugu and Hindi can order them their own way.
 */
export const SLOTS = [8, 10, 12, 14, 16, 18, 20];       // local hours
export const GRACE_MIN = 90;                             // a slot seen later than this is skipped, not sent late

const withCommas = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const plain = (template, values = {}) => String(template).replace(/\{(\w+)\}/g, (all, k) => (values[k] === undefined || values[k] === null ? all : String(values[k])));

/**
 * The slot (hour) that is due at `now`, or null: the latest slot already begun, less than GRACE_MIN minutes ago, and not yet done today.
 * `rec` is what was done { day, slot, praised }; a record of another day counts for nothing.
 */
export function slotNow(now, rec = null, day = null) {
  const d = day || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const mins = now.getHours() * 60 + now.getMinutes();
  let hit = null;
  for (const h of SLOTS) if (mins >= h * 60) hit = h;
  if (hit === null || mins - hit * 60 >= GRACE_MIN) return null;
  const done = rec && rec.day === d ? Number(rec.slot) : -1;
  return hit > done ? hit : null;
}

/** The words: `steps` { total, goal } and `water` { ml, goal } (null = left out). Returns { title, body, met } or null when nothing is said. */
export function message({ steps = null, water = null, trf = plain }) {
  const parts = [];
  const nudges = [];
  const met = [];
  if (steps) {
    const total = Math.max(0, Math.round(Number(steps.total) || 0));
    const goal = Math.max(0, Math.round(Number(steps.goal) || 0));
    parts.push(goal > 0 ? trf('👣 {steps} of {goal} steps', { steps: withCommas(total), goal: withCommas(goal) }) : trf('👣 {steps} steps', { steps: withCommas(total) }));
    if (goal > 0) {
      met.push(total >= goal);
      if (total < goal) nudges.push({ left: goal - total, share: (goal - total) / goal, text: trf('{n} steps to go: a short walk?', { n: withCommas(goal - total) }) });
    }
  }
  if (water) {
    const ml = Math.max(0, Math.round(Number(water.ml) || 0));
    const goal = Math.max(0, Math.round(Number(water.goal) || 0));
    parts.push(goal > 0 ? trf('💧 {ml} of {goal} ml', { ml: withCommas(ml), goal: withCommas(goal) }) : trf('💧 {ml} ml', { ml: withCommas(ml) }));
    if (goal > 0) {
      met.push(ml >= goal);
      if (ml < goal) nudges.push({ left: goal - ml, share: (goal - ml) / goal, text: trf('{n} ml to go: a glass now?', { n: withCommas(goal - ml) }) });
    }
  }
  if (!parts.length) return null;
  const allMet = met.length > 0 && met.every(Boolean);
  let line = '';
  if (allMet) line = trf('Goals met today. Well done!');
  else if (nudges.length) line = nudges.sort((a, b) => b.share - a.share)[0].text;      // the goal furthest from done
  const body = parts.join(' · ') + (line ? `\n${line}` : '');
  return { title: trf('⏱️ Your day so far'), body, allMet };
}

/**
 * What to do at `now`. `steps` / `water` as for message (null = not available); `waterQuiet` = the Water tool's quiet window is on now;
 * `rec` = { day, slot, praised } already done. Returns { message: { title, body } | null, rec } - rec is where the slot is marked done,
 * also when nothing is sent (no data, quiet window, praise already given) so a slot is looked at once.
 */
export function checkinNow({ now, rec = null, steps = null, water = null, waterQuiet = false, trf = plain, day = null }) {
  const d = day || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const slot = slotNow(now, rec, d);
  if (slot === null) return { message: null, rec, slot: null };
  const praised = !!(rec && rec.day === d && rec.praised);
  const next = { day: d, slot, praised };
  if (water && waterQuiet) return { message: null, rec: next, slot };
  const m = message({ steps, water, trf });
  if (!m) return { message: null, rec: next, slot };
  if (m.allMet) {
    if (praised) return { message: null, rec: next, slot };
    next.praised = true;
  }
  return { message: { title: m.title, body: m.body }, rec: next, slot };
}
