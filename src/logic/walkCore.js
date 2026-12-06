/**
 * Walking reminders: reminders to get up and walk, and an alert when you sit too long. Pure, so it is tested; the booking is in
 * src/walkNotify.js and the screen in src/screens/WalkReminders.js.
 *
 * Saved at db.walk (a section of the app's data, so it is in the backup and the restore):
 *   reminders: [{ id, time 'HH:MM', days [0 Sun..6 Sat], mode 'alarm'|'notification', skipIfWalked, stopAtGoal, message, snoozeMin, enabled, setup? }]
 *   sitting:   { enabled, afterMin (30|45|60|90), from 'HH:MM', to 'HH:MM', days, repeatEveryMin, maxRepeats (0 = ring once), mode }
 * Everything read from the store goes through normalizeWalk(), so an old or half-written value never breaks a screen.
 */

export const WALK_KIND = 'walk';
export const MAX_REMINDERS = 24;
export const SNOOZE_CHOICES = [5, 10, 15, 30];
export const SITTING_AFTER = [30, 45, 60, 90];
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const WEEKDAYS = [1, 2, 3, 4, 5];
/** 500 steps in the last hour or more counts as "already walked". */
export const WALKED_STEPS = 500;
/** How far ahead reminders are booked. */
export const BOOK_HOURS = 48;
/**
 * A native alarm cannot look at the steps when it rings. So when "Skip if I already walked" or "Stop when goal is reached" is on, an alarm
 * is booked only when it is due within this many hours (the app re-books on opening and about every 90 minutes in the background),
 * and "already walked" is looked at for alarms due within CHECK_MIN minutes. The screen says so ("checked when the app last ran").
 */
export const CHECKED_AHEAD_MS = 3 * 3600000;
export const CHECK_MIN = 30;

export const DEFAULT_SITTING = { enabled: false, afterMin: 60, from: '09:00', to: '18:00', days: WEEKDAYS, repeatEveryMin: 30, maxRepeats: 3, mode: 'alarm' };
export const DEFAULT_WALK = { reminders: [], sitting: DEFAULT_SITTING };

const pad = (n) => String(n).padStart(2, '0');
const validTime = (s) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
const normTime = (s, fallback) => (validTime(s) ? `${pad(Number(String(s).split(':')[0]))}:${String(s).split(':')[1]}` : fallback);
/** Minutes after midnight for 'HH:MM' (the fallback when it is not a time). */
export const minutesOf = (hm, fallback = 0) => (validTime(hm) ? Number(String(hm).split(':')[0]) * 60 + Number(String(hm).split(':')[1]) : fallback);
const daysOf = (d, fallback) => {
  const list = Array.isArray(d) ? [...new Set(d.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b) : null;
  return list && list.length ? list : fallback;
};
const modeOf = (m) => (m === 'notification' ? 'notification' : 'alarm');
const idOf = (s) => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);

/** A fresh id: letters and digits only (it sits inside a native alarm id, which uses ':' and '~' as separators). */
export const newId = (rand = Math.random, now = Date.now()) => `w${now.toString(36)}${Math.floor(rand() * 36 ** 3).toString(36)}`;

/** A reminder as stored, each part checked. Returns null for something that is not a reminder. */
export function normalizeReminder(r) {
  if (!r || typeof r !== 'object') return null;
  const id = idOf(r.id);
  if (!id) return null;
  const snooze = Number(r.snoozeMin);
  return {
    id,
    time: normTime(r.time, '10:00'),
    days: daysOf(r.days, ALL_DAYS),
    mode: modeOf(r.mode),
    skipIfWalked: r.skipIfWalked !== false,
    stopAtGoal: r.stopAtGoal === true,
    message: String(r.message || '').slice(0, 120),
    snoozeMin: SNOOZE_CHOICES.includes(snooze) ? snooze : 10,
    enabled: r.enabled !== false,
    ...(r.setup ? { setup: String(r.setup).slice(0, 20) } : null),
  };
}

export function normalizeSitting(s) {
  const x = s && typeof s === 'object' ? s : {};
  const after = Number(x.afterMin);
  const every = Number(x.repeatEveryMin);
  const max = Number(x.maxRepeats);
  return {
    enabled: x.enabled === true,
    afterMin: SITTING_AFTER.includes(after) ? after : DEFAULT_SITTING.afterMin,
    from: normTime(x.from, DEFAULT_SITTING.from),
    to: normTime(x.to, DEFAULT_SITTING.to),
    days: daysOf(x.days, WEEKDAYS),
    repeatEveryMin: Number.isFinite(every) && every >= 10 && every <= 180 ? Math.round(every) : DEFAULT_SITTING.repeatEveryMin,
    maxRepeats: Number.isFinite(max) && max >= 0 && max <= 5 ? Math.round(max) : DEFAULT_SITTING.maxRepeats,
    mode: modeOf(x.mode),
  };
}

/** The whole section as stored (or nothing, or an old shape), each part checked, reminders sorted by time. */
export function normalizeWalk(raw) {
  const w = raw && typeof raw === 'object' ? raw : {};
  const seen = new Set();
  const reminders = (Array.isArray(w.reminders) ? w.reminders : []).map(normalizeReminder).filter((r) => {
    if (!r || seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  }).slice(0, MAX_REMINDERS).sort((a, b) => a.time.localeCompare(b.time));
  return { reminders, sitting: normalizeSitting(w.sitting) };
}

/** A new reminder with the defaults (Skip if I already walked is on). */
export const blankReminder = (id = newId()) => normalizeReminder({ id, time: '10:00', days: ALL_DAYS, mode: 'alarm', skipIfWalked: true, stopAtGoal: false, message: '', snoozeMin: 10, enabled: true });

/** Adds or replaces a reminder; null when there are already too many. */
export function saveReminder(walk, reminder) {
  const w = normalizeWalk(walk);
  const r = normalizeReminder(reminder);
  if (!r) return w;
  if (!w.reminders.some((x) => x.id === r.id) && w.reminders.length >= MAX_REMINDERS) return null;
  const old = w.reminders.find((x) => x.id === r.id);
  const own = { ...r };
  delete own.setup;      // an edited reminder is no longer "the quick set-up's", unless only its other options changed
  if (old && old.setup && old.time === r.time) own.setup = old.setup;
  const next = old ? w.reminders.map((x) => (x.id === r.id ? own : x)) : [...w.reminders, own];
  return normalizeWalk({ ...w, reminders: next });
}
export const deleteReminder = (walk, id) => { const w = normalizeWalk(walk); return { ...w, reminders: w.reminders.filter((r) => r.id !== id) }; };
export const setReminderEnabled = (walk, id, enabled) => { const w = normalizeWalk(walk); return { ...w, reminders: w.reminders.map((r) => (r.id === id ? { ...r, enabled: !!enabled } : r)) }; };
export const setSitting = (walk, patch) => { const w = normalizeWalk(walk); return { ...w, sitting: normalizeSitting({ ...w.sitting, ...patch }) }; };

/* ---------- quick set-ups ---------- */

export const QUICK_SETUPS = [
  { key: 'hourly', label: 'Every hour 9–6', times: ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'], days: ALL_DAYS },
  { key: 'two-hourly', label: 'Every 2 hours', times: ['09:00', '11:00', '13:00', '15:00', '17:00', '19:00'], days: ALL_DAYS },
  { key: 'meals', label: 'After meals', times: ['09:00', '14:00', '21:00'], days: ALL_DAYS },
  { key: 'sitting', label: 'Sitting too long', times: [], days: WEEKDAYS },
];

/**
 * Applies a quick set-up: the timed ones replace the reminders an earlier quick set-up made (so tapping twice adds nothing) and keep the
 * ones the person made by hand; "Sitting too long" turns the sitting alert on. They ring as notifications (an alarm every hour would be too
 * much), the person can change a reminder to an alarm. Returns null when the reminders would pass the limit.
 */
export function applyQuickSetup(walk, key, newIdFn = newId) {
  const w = normalizeWalk(walk);
  const q = QUICK_SETUPS.find((x) => x.key === key);
  if (!q) return w;
  if (key === 'sitting') return { ...w, sitting: { ...w.sitting, enabled: true } };
  const kept = w.reminders.filter((r) => r.setup !== key);
  if (kept.length + q.times.length > MAX_REMINDERS) return null;
  const fresh = q.times.map((time, i) => normalizeReminder({ id: `${newIdFn()}${i}`, time, days: q.days, mode: 'notification', skipIfWalked: true, stopAtGoal: false, snoozeMin: 10, enabled: true, setup: key }));
  return normalizeWalk({ ...w, reminders: [...kept, ...fresh] });
}

/* ---------- when they ring ---------- */

const atOn = (base, dayOffset, hm) => {
  const m = minutesOf(hm, 600);
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset, Math.floor(m / 60), m % 60, 0, 0);
};

/**
 * Every ring of the enabled reminders in the next `hours` hours (default 48), earliest first: [{ at (epoch ms), reminder }].
 * A reminder rings only on its days. `limit` caps the list.
 */
export function occurrences(walk, now = new Date(), { hours = BOOK_HOURS, limit = 200 } = {}) {
  const w = normalizeWalk(walk);
  const t0 = now.getTime();
  const end = t0 + hours * 3600000;
  const out = [];
  for (let d = 0; d <= Math.ceil(hours / 24) + 1; d++) {
    for (const r of w.reminders) {
      if (!r.enabled) continue;
      const at = atOn(now, d, r.time);
      if (!r.days.includes(at.getDay())) continue;
      const ms = at.getTime();
      if (ms > t0 + 1000 && ms <= end) out.push({ at: ms, reminder: r });
    }
  }
  return out.sort((a, b) => a.at - b.at || a.reminder.id.localeCompare(b.reminder.id)).slice(0, limit);
}

/** The next `n` ring times (epoch ms) from now. */
export const nextOccurrences = (walk, now = new Date(), n = 5) => occurrences(walk, now, { hours: 24 * 15, limit: n }).map((o) => o.at);

/** "7:30 AM" from 'HH:MM'. */
export function timeLabel(hm) {
  const m = minutesOf(hm, 0);
  const h = Math.floor(m / 60);
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(m % 60)} ${h < 12 ? 'AM' : 'PM'}`;
}
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * The next reminder in words: { when: 'today'|'tomorrow'|'day', day: 'Mon', time: '3:00 PM', at } or null when nothing is booked.
 * `text(next, tr, trf)` makes the sentence.
 */
export function nextReminder(walk, now = new Date()) {
  const first = occurrences(walk, now, { hours: 24 * 8, limit: 1 })[0];
  if (!first) return null;
  const d = new Date(first.at);
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  return { when: diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : 'day', day: DAY_SHORT[d.getDay()], time: timeLabel(`${pad(d.getHours())}:${pad(d.getMinutes())}`), at: first.at, reminder: first.reminder };
}
export function nextReminderText(walk, now = new Date(), tr = (s) => s, trf = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k])) {
  const n = nextReminder(walk, now);
  if (!n) return tr('No walking reminder is on');
  if (n.when === 'today') return trf('Next: {time} today', { time: n.time });
  if (n.when === 'tomorrow') return trf('Next: {time} tomorrow', { time: n.time });
  return trf('Next: {day} {time}', { day: tr(n.day), time: n.time });
}

/** Today's reminders: { left, total } (enabled ones on today's day; "left" are still to come). */
export function leftToday(walk, now = new Date()) {
  const w = normalizeWalk(walk);
  const mine = w.reminders.filter((r) => r.enabled && r.days.includes(now.getDay()));
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return { total: mine.length, left: mine.filter((r) => minutesOf(r.time) > nowMin).length };
}
export const leftTodayText = (walk, now = new Date(), trf = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k])) => {
  const { left, total } = leftToday(walk, now);
  return total ? trf('{n} of {m} left today', { n: left, m: total }) : '';
};

/** "Every day", "Weekdays", "Mon, Wed" ... for a list of days (`tr` puts the words in the app's language). */
export function daysText(days, tr = (s) => s) {
  const d = daysOf(days, ALL_DAYS);
  if (d.length === 7) return tr('Every day');
  if (d.join() === WEEKDAYS.join()) return tr('Weekdays');
  if (d.join() === '0,6') return tr('Weekends');
  return [1, 2, 3, 4, 5, 6, 0].filter((x) => d.includes(x)).map((x) => tr(DAY_SHORT[x])).join(', ');
}
export const toggleDay = (days, day) => {
  const d = daysOf(days, ALL_DAYS);
  const next = d.includes(day) ? d.filter((x) => x !== day) : [...d, day];
  return next.length ? next.sort((a, b) => a - b) : d;      // at least one day stays on
};

/* ---------- skip decisions ---------- */

/** Why a reminder is not needed now: 'walked' (500 steps or more in the last hour), 'goal' (today's step goal reached), or null. */
export function skipReason({ skipIfWalked, stepsLastHour = 0, stopAtGoal, stepsToday = 0, goal = 0 } = {}) {
  if (stopAtGoal && Number(goal) > 0 && Number(stepsToday) >= Number(goal)) return 'goal';
  if (skipIfWalked && Number(stepsLastHour) >= WALKED_STEPS) return 'walked';
  return null;
}
export const shouldSkip = (x) => skipReason(x) !== null;

/** Steps in about the last hour from the hourly buckets ({ 'YYYY-MM-DD': { hour: steps } }): this hour's, plus the rest of the hour before. */
export function stepsLastHourOf(hourly, now = new Date()) {
  const key = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const day = (hourly && hourly[key]) || {};
  const h = now.getHours();
  const prev = h > 0 ? Number(day[h - 1]) || 0 : 0;
  return Math.round((Number(day[h]) || 0) + prev * (1 - now.getMinutes() / 60));
}

/* ---------- what to book ---------- */

/**
 * The rings to book now: [{ at, reminder, kind: 'alarm' | 'notification' }] for the next 48 hours.
 * `ctx` = { stepsToday, stepsLastHour, goal }. Rules (see CHECKED_AHEAD_MS):
 *   - Stop when goal is reached: nothing more today once today's steps reach the goal.
 *   - Skip if I already walked: an occurrence due within CHECK_MIN minutes is left out when 500 steps or more were walked in the last hour.
 *   - An alarm with either option on is booked only when it is due within 3 hours.
 */
export function plan(walk, now = new Date(), ctx = {}) {
  const t0 = now.getTime();
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const out = [];
  for (const o of occurrences(walk, now)) {
    const r = o.reminder;
    const checked = r.skipIfWalked || r.stopAtGoal;
    if (r.mode === 'alarm' && checked && o.at - t0 > CHECKED_AHEAD_MS) continue;
    if (r.stopAtGoal && o.at < todayEnd && skipReason({ stopAtGoal: true, stepsToday: ctx.stepsToday, goal: ctx.goal }) === 'goal') continue;
    if (r.skipIfWalked && o.at - t0 <= CHECK_MIN * 60000 && skipReason({ skipIfWalked: true, stepsLastHour: ctx.stepsLastHour }) === 'walked') continue;
    out.push({ at: o.at, reminder: r, kind: r.mode });
  }
  return out;
}

/** A native full-screen alarm's id: 'walk:<reminderId>:<epochMs>~p1~s<snoozeMin>' (the ringing screen reads 'walk:'). */
export const WALK_ALARM_PREFIX = 'walk:';
export const walkAlarmId = (reminderId, at, snoozeMin = 10) => `${WALK_ALARM_PREFIX}${idOf(reminderId)}:${new Date(at).getTime()}~p1~s${SNOOZE_CHOICES.includes(Number(snoozeMin)) ? Number(snoozeMin) : 10}`;
export const isWalkAlarm = (id) => String(id || '').startsWith(WALK_ALARM_PREFIX);
export function parseWalkAlarm(id) {
  const m = /^walk:([A-Za-z0-9_-]+):(\d+)/.exec(String(id || ''));
  return m ? { reminderId: m[1], at: Number(m[2]) } : null;
}

/** What a ring says. The reminder's own message wins. */
export function ringText(reminder, tr = (s) => s) {
  return { title: tr('Time to walk'), body: (reminder && reminder.message) || tr('Stand up and walk for a few minutes.') };
}

/* ---------- the sitting alert, for the phone ---------- */

/**
 * The sitting settings as the native config { enabled, afterMin, fromMin, toMin, days, repeatEveryMin, maxRepeats, mode, title, body, snoozeMin, quiet }.
 * `quiet` is the app's quiet hours { enabled, from, to } (rings are kept out of them); `normalize` is tracker.js's normalizeSittingConfig when it exists.
 */
export function toSittingConfig(sitting, { quiet = null, texts = {}, normalize = null } = {}) {
  const s = normalizeSitting(sitting);
  const cfg = {
    enabled: s.enabled,
    afterMin: s.afterMin,
    fromMin: minutesOf(s.from, 540),
    toMin: minutesOf(s.to, 1080),
    days: s.days,
    repeatEveryMin: s.repeatEveryMin,
    maxRepeats: s.maxRepeats,
    mode: s.mode,
    title: texts.title || 'Time to walk',
    body: texts.body || 'You have been sitting for a while. Stand up and walk for a few minutes.',
    snoozeMin: 10,
    quiet: quiet && quiet.enabled && validTime(quiet.from) && validTime(quiet.to) && quiet.from !== quiet.to ? { fromMin: minutesOf(quiet.from), toMin: minutesOf(quiet.to) } : null,
  };
  return typeof normalize === 'function' ? normalize(cfg) : cfg;
}

/** A reminder card's second line. */
export const reminderLine = (r, tr = (s) => s) => `${daysText(r.days, tr)} · ${r.mode === 'alarm' ? tr('Alarm screen') : tr('Notification only')}`;
