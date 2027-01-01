/**
 * Books the app's local notifications from the logic bundle's own schedules:
 *  - water:     water.reminderTimes + water.reminderMessage (goal-aware, quiet hours, active-day spacing)
 *  - medicines: medicineCore.upcomingReminders + reminderMessage, followUps + followUpMessage, lowStockMessage at the refill time
 *  - walking:   walkCore.plan (skip if already walked / stop at goal) + ringText
 * Everything is cancelled and booked again when the data changes, so a dose marked Taken drops its follow-up.
 * iOS keeps at most 64 pending notifications per app, so the soonest MAX_BOOKED are booked.
 *
 * Buttons: "Taken" / "Skip" on a dose and "+ glass" on a water reminder change the data through `onAction`.
 */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { reminderTimes as waterTimes, reminderMessage as waterMessage, withDefaults as waterDefaults, addDrink, repeatTimes as waterRepeats, goalOn, totalOn, dayKey as waterDayKey } from '../logic/water';
import { upcomingReminders, reminderMessage as doseMessage, followUps, followUpMessage, lowStockMessage, refillTimeOf, markDose, dayKey } from '../logic/medicineCore';
import { plan as walkPlan, ringText, stepsLastHourOf } from '../logic/walkCore';
import { todayKey } from '../logic/storeCore';
import { reminderTimes as docTimes, reminderText as docText, withDefaults as docsOf } from '../logic/documentCore';
import { reminderTimes as policyTimes, reminderText as policyText } from '../logic/insuranceCore';
import { tr } from '../logic/i18n';
import { weeklyReview, weeklyLine } from '../logic/insightsCore';
import { makeSerial } from '../logic/serialQueue';
import { quiet } from '../logic/errorLog';
import { alarmChannel, alarmsSupported, scheduleAlarms, scheduleOneAlarm, cancelAlarms, uiStoredSupported, setAlarmUi, doseAlarmsSupported, scheduleDoseAlarms, cancelDoseAlarms, snoozedDoses, cancelOneAlarm } from './alarmTone';

const MAX_BOOKED = 60;
const LONG_SLOTS = 12;
const CHANNEL = 'reminders';
const ALARM_DAYS = 7;                 // water alarms are booked this many days ahead, so a week without opening the app still rings
const ALARM_CAP = 120;                // and at most this many (Android allows far more)
const REBOOK_MS = 6 * 3600000;        // an unchanged plan is booked again at least this often

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

let setupDone = false;
export async function setupNotifications() {
  if (setupDone || Platform.OS === 'web') return false;
  setupDone = true;
  try {
    if (Platform.OS === 'android') {
      // eslint-disable-next-line import/namespace -- AndroidImportance is exported; the lint parser misses the compiled enum
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Reminders', importance: Notifications.AndroidImportance.HIGH });
    }
    await Notifications.setNotificationCategoryAsync('dose', [
      { identifier: 'taken', buttonTitle: tr('Taken'), options: { opensAppToForeground: true } },
      { identifier: 'skipped', buttonTitle: tr('Skip'), options: { opensAppToForeground: true } },
    ]);
    await Notifications.setNotificationCategoryAsync('water', [
      { identifier: 'drink', buttonTitle: tr('I drank a glass'), options: { opensAppToForeground: true } },
    ]);
    const cur = await Notifications.getPermissionsAsync();
    if (cur.status !== 'granted' && cur.canAskAgain !== false) await Notifications.requestPermissionsAsync();
  } catch { /* reminders just stay off */ }
  return true;
}

/** The words on the native alarm screen, in the app's language. {n} {s} stand for the numbers the screen fills in. */
const alarmWords = () => ({
  question: tr('How much will you drink?'), drink: tr('Drink'), sip: tr('seconds · sip slowly'), finished: tr('I finished'), cancel: tr('Cancel'),
  taken: tr('Taken'), skip: tr('Skip'),
  hint: tr('You get {s} seconds to drink, then it is added to your water.'), snooze: tr('Snooze {n} min'), snoozeShort: tr('Snooze'), done: tr('Done'), iDrank: tr('I drank'),
});
const alarmItem = (wa, n, id, at, loopSec, extra = {}) => ({
  id, at, title: n.title, body: n.body, uri: wa.uri || '', ml: n.data.ml, loopSec, volume: wa.volume, amounts: wa.amounts, drinkSec: wa.drinkSec, snoozeMin: wa.snoozeMin, ...(uiStoredSupported() ? {} : { ui: alarmWords() }), ...extra,
});

/**
 * The water alarms for the next ALARM_DAYS days: [{ at, title, body, data, dayKey, goalMl, baseMl, stopAtGoal }].
 * goalMl / baseMl (drunk so far, today only) let the phone keep quiet once the goal is reached by drinks tapped on an alarm.
 */
export function plannedWaterAlarms(db, now = new Date()) {
  const w = waterDefaults(db.water);
  const steps = Number(db.steps?.daily?.[todayKey(now)]) || 0;
  return waterTimes(w, now, ALARM_DAYS, ALARM_CAP, steps).map((at) => {
    const m = waterMessage(w, at, now, steps);
    const day = waterDayKey(at);
    return { at, title: tr(m.title), body: m.body, data: { kind: 'water', ml: w.glassMl }, dayKey: day, goalMl: goalOn(w, at), baseMl: day === waterDayKey(now) ? totalOn(w, now) : 0, stopAtGoal: !!w.remind.stopAtGoal };
  });
}

const DOSE_DAYS = 7;                  // medicine alarms are booked this many days ahead, like the water ones, so a week away from the app still rings
const DOSE_CAP = 120;

/** The doses of medicines set to "Alarm", as native alarms: [{ at, title, body, med, day, time }]. */
export function plannedDoseAlarms(db, now = new Date()) {
  const mine = (r) => r.item.alert === 'alarm';
  const due = upcomingReminders(db.medicines, now, DOSE_DAYS).filter(mine).map((r) => ({ ...r, msg: doseMessage(r.item, r.time) }));
  // "You have not taken it" reminders of an alarm medicine ring as alarms too (a few days ahead only: they depend on what is marked).
  const late = followUps(db.medicines, now, 2).filter(mine).map((r) => ({ ...r, msg: followUpMessage(r.item, r.time) }));
  return [...due, ...late].sort((a, b) => a.at - b.at).slice(0, DOSE_CAP).map((r) => ({ at: r.at, title: r.msg.title, body: r.msg.body, med: r.item.id, day: r.day, time: r.time }));
}

/** Everything that should be booked now, soonest first: [{ at: Date, title, body, data, category }]. */
export function plannedNotifications(db, now = new Date()) {
  const out = [];
  const stepsToday = Number(db.steps?.daily?.[todayKey(now)]) || 0;

  const w = waterDefaults(db.water);
  for (const at of waterTimes(w, now, 2, 20, stepsToday)) {
    const m = waterMessage(w, at, now, stepsToday);
    out.push({ at, title: tr(m.title), body: m.body, data: { kind: 'water', ml: w.glassMl }, category: 'water', alarm: w.alarm.enabled });
  }
  for (const at of (alarmsSupported() ? [] : waterRepeats(w, now, stepsToday))) {
    const m = waterMessage(w, at, now, stepsToday);
    out.push({ at, title: tr(m.title), body: m.body, data: { kind: 'water', ml: w.glassMl, repeat: true }, category: 'water', alarm: true });
  }

  const meds = db.medicines;
  for (const r of upcomingReminders(meds, now, 2)) {
    const m = doseMessage(r.item, r.time);
    out.push({ at: r.at, title: m.title, body: m.body, data: { kind: 'dose', id: r.item.id, day: r.day, time: r.time }, category: 'dose', doseAlarm: r.item.alert === 'alarm' });
  }
  for (const f of followUps(meds, now, 2)) {
    const m = followUpMessage(f.item, f.time);
    out.push({ at: f.at, title: m.title, body: m.body, data: { kind: 'dose', id: f.item.id, day: f.day, time: f.time }, category: 'dose', doseAlarm: f.item.alert === 'alarm' });
  }
  const [rh, rm] = refillTimeOf(meds).split(':').map(Number);
  for (let d = 0; d < 2; d++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, rh, rm);
    const low = at > now ? lowStockMessage(meds, dayKey(at)) : null;
    if (low) out.push({ at, title: low.title, body: low.body, data: { kind: 'refill' } });
  }

  const ctx = { stepsToday, goal: Number(db.steps?.goal) || 0, stepsLastHour: stepsLastHourOf(db.steps?.hourly, now) };
  for (const p of walkPlan(db.walk, now, ctx)) {
    const m = ringText(p.reminder, tr);
    out.push({ at: new Date(p.at), title: `🚶 ${m.title}`, body: m.body, data: { kind: 'walk' } });
  }

  const docs = docsOf(db.documents);
  for (const r of docTimes(docs, now)) {
    const doc = docs.items.find((d) => d.id === r.docId);
    if (!doc) continue;
    const m = docText(doc, r.daysBefore);
    out.push({ at: r.at, title: m.title, body: m.body, data: { kind: 'document', id: doc.id } });
  }
  for (const p of db.insurance?.policies || []) {
    for (const r of policyTimes(p, now)) {
      const m = policyText(p, r.daysBefore);
      out.push({ at: r.at, title: m.title, body: m.body, data: { kind: 'policy', id: p.id } });
    }
  }

  // Sunday evening: this week against the one before. Booked only in the day before, so the numbers are fresh.
  const sunday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((7 - now.getDay()) % 7), 19, 0);
  if (sunday > now && sunday - now < 30 * 3600000) {
    const review = weeklyReview(db, sunday);
    if (review.hasData) out.push({ at: sunday, title: tr('📊 Your week'), body: `${weeklyLine(review, tr)}. ${tr(review.tip)}`, data: { kind: 'review' } });
  }

  // Renewals can be months away: they keep a share of the slots, so two days of water and doses never push them out.
  const LONG = new Set(['document', 'policy']);
  const soonest = (xs) => xs.filter((x) => x.at > now).sort((a, b) => a.at - b.at);
  const long = soonest(out.filter((x) => LONG.has(x.data.kind))).slice(0, LONG_SLOTS);
  const short = soonest(out.filter((x) => !LONG.has(x.data.kind))).slice(0, MAX_BOOKED - long.length);
  return soonest([...short, ...long]);
}

/** Snoozed medicine alarms that must not ring any more: the dose was marked in the app, or the medicine was paused or deleted. */
export const staleSnoozes = (snoozed, meds) => snoozed.filter((s) => {
  const item = (meds?.items || []).find((m) => m.id === s.med);
  return !item || item.active === false || !!meds?.log?.[s.day]?.[s.med]?.[s.time]?.status;
}).map((s) => s.id);

const serial = makeSerial(60000, 'reminders');   // one booking at a time; a phone call that never answers is given up on after a minute
let lastPlan = '';
/**
 * Cancels the booked notifications and alarms and books the current plan, one call after another. A plan that is the same as
 * the last booked one (and not older than REBOOK_MS) is left alone, so the many data changes do not rebook everything.
 */
export function rescheduleAll(db) {
  if (Platform.OS === 'web' || !db) return Promise.resolve();
  return serial(async () => {
    for (const id of staleSnoozes(snoozedDoses(), db.medicines)) cancelOneAlarm(id);
    const wa = waterDefaults(db.water).alarm;
    const real = Platform.OS === 'android' && wa.enabled && alarmsSupported();   // water reminders ring as real alarms
    const doseReal = Platform.OS === 'android' && doseAlarmsSupported();         // medicines set to Alarm ring full screen too
    const plan = plannedNotifications(db);
    const rest = plan.filter((x) => !(real && x.data.kind === 'water') && !(doseReal && x.doseAlarm));
    const alarms = real ? plannedWaterAlarms(db) : [];
    const doses = doseReal ? plannedDoseAlarms(db) : [];
    const sig = JSON.stringify([rest.map((n) => [n.at.getTime(), n.title, n.body, n.category, n.alarm]), alarms.map((a) => [a.at.getTime(), a.body, a.goalMl, a.baseMl]), doses.map((a) => [a.at.getTime(), a.med, a.time, a.body]), wa, Math.floor(Date.now() / REBOOK_MS), new Date().getTimezoneOffset(), alarmWords()]);
    if (sig === lastPlan) return;
    lastPlan = '';
    await Notifications.cancelAllScheduledNotificationsAsync();
    const alarmId = Platform.OS === 'android' && wa.enabled && !alarmsSupported() ? alarmChannel(wa.uri) : null;   // null: the default channel rings instead
    if (real) {
      if (uiStoredSupported()) setAlarmUi(alarmWords());   // the screen's words are stored once, not in each alarm
      scheduleAlarms(alarms.map((n) => alarmItem(wa, n, `w${n.at.getTime()}`, n.at.getTime(), wa.repeat ? wa.ringSec : wa.shortRingSec, { dayKey: n.dayKey, goalMl: n.goalMl, baseMl: n.baseMl, stopAtGoal: n.stopAtGoal })));
    } else if (Platform.OS === 'android') cancelAlarms();
    if (doseReal) {
      if (uiStoredSupported()) setAlarmUi(alarmWords());
      scheduleDoseAlarms(doses.map((n) => ({ id: `m${n.at.getTime()}${n.med}`, at: n.at.getTime(), kind: 'dose', med: n.med, day: n.day, time: n.time, title: n.title, body: n.body, uri: wa.uri || '', volume: wa.volume, loopSec: wa.ringSec, snoozeMin: wa.snoozeMin, ...(uiStoredSupported() ? {} : { ui: alarmWords() }) })));
      if (!doses.length) cancelDoseAlarms();
    }
    for (const n of rest) {
      await Notifications.scheduleNotificationAsync({
        content: { title: n.title, body: n.body, data: n.data, sound: true, ...(n.category ? { categoryIdentifier: n.category } : {}) },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, ...(Platform.OS === 'android' ? { channelId: n.alarm && alarmId ? alarmId : CHANNEL } : {}) },
      });
    }
    lastPlan = sig;                                     // only a fully booked plan is remembered; a failed one is tried again
  }).catch(quiet('reminders'));
}

/** The data change a notification button asks for, or null. */
export function applyAction(db, data, action, now = new Date()) {
  if (!data) return null;
  if (data.kind === 'dose' && (action === 'taken' || action === 'skipped')) {
    const cur = db.medicines?.log?.[data.day]?.[data.id]?.[data.time]?.status;
    if (cur === action) return null;                         // marking the same again would clear it
    return { ...db, medicines: markDose(db.medicines, data.day, data.id, data.time, action, now) };
  }
  if (data.kind === 'water' && action === 'drink') return { ...db, water: addDrink(db.water, Number(data.ml) || 250, now) };
  return null;
}

/** A check for "I get no reminders": are notifications allowed, how many are booked, when is the next. */
export async function diagnose() {
  if (Platform.OS === 'web') return 'Reminders work on the phone only.';
  try {
    const perm = await Notifications.getPermissionsAsync();
    const booked = await Notifications.getAllScheduledNotificationsAsync();
    const times = booked.map((b) => b.trigger?.value ?? b.trigger?.date ?? null).filter(Boolean).map((v) => new Date(v)).filter((d) => !Number.isNaN(d.getTime())).sort((a, b) => a - b);
    const next = times[0] ? times[0].toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'none';
    return `Notifications: ${perm.status === 'granted' ? 'allowed' : 'NOT allowed - switch them on in the phone settings'}. Booked: ${booked.length}. Next: ${next}.`;
  } catch (e) { return `Could not check: ${String(e?.message || e)}`; }
}

/** Rings a test water reminder in 5 seconds, on the same channel (alarm tone when that is switched on). */
export async function testWaterAlarm(db) {
  if (Platform.OS === 'web') return false;
  try {
    const wa = waterDefaults(db.water).alarm;
    if (Platform.OS === 'android' && wa.enabled && alarmsSupported()) {
      scheduleOneAlarm(alarmItem(wa, { title: '💧 Test: time for water', body: 'This is how your water alarm rings.', data: { ml: wa.amounts?.[0] || 250 } }, 'test', Date.now() + 5000, 30));
      return true;
    }
    const id = Platform.OS === 'android' && wa.enabled ? alarmChannel(wa.uri) : null;
    await Notifications.scheduleNotificationAsync({
      content: { title: '💧 Test: time for water', body: 'If you hear and see this, water alarms work.', sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, ...(Platform.OS === 'android' ? { channelId: id || CHANNEL } : {}) },
    });
    return true;
  } catch { return false; }
}
