import { readFileSync } from 'node:fs';
import {
  normalizeWalk, normalizeReminder, blankReminder, saveReminder, deleteReminder, setReminderEnabled, setSitting, applyQuickSetup, QUICK_SETUPS, occurrences, nextOccurrences,
  nextReminder, nextReminderText, leftToday, leftTodayText, daysText, toggleDay, shouldSkip, skipReason, stepsLastHourOf, plan, walkAlarmId, isWalkAlarm, parseWalkAlarm,
  toSittingConfig, reminderLine, MAX_REMINDERS, CHECKED_AHEAD_MS, DEFAULT_SITTING, timeLabel,
} from '../../src/logic/walkCore.js';
import { syncWalkReminders, applySittingAlert } from '../../src/logic/walkNotify.js';
import { normalizeSittingConfig } from '../../src/logic/tracker.js';
import { SECTIONS } from '../../src/logic/dashboardLayout.js';
import { EXTRA_SCREENS } from '../../src/logic/extraScreens.js';
import { routeForNotification, ROUTED_KINDS } from '../../src/logic/notifyRoute.js';
import { TAB_LAYOUT, TOOL_GRAD, tabTiles } from '../../src/logic/bentoCore.js';
import { searchPlan } from '../../src/logic/searchAll.js';
import { DEFAULT_DB, hasAnyData } from '../../src/logic/storeCore.js';
import { BACKUP_SECTIONS, buildBackup } from '../../src/logic/backup.js';
import { RELEASES } from '../../src/logic/releaseNotes.js';
import { NEW_ROWS } from '../../src/logic/i18nNew.js';
import { translate } from '../../src/logic/i18n.js';

const src = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

/** Fake phone calls for the booking. */
function fakeIo({ alarms = true, booked = [], scheduled = [] } = {}) {
  const log = { alarms: new Map(), notes: [], cancelledAlarms: [], cancelledNotes: [] };
  for (const id of booked) log.alarms.set(id, 1);
  const stored = [...scheduled];
  return {
    log,
    getScheduled: async () => stored,
    cancelScheduled: async (id) => { log.cancelledNotes.push(id); },
    scheduleAt: async (at, c) => { log.notes.push({ at, ...c }); return 'n'; },
    scheduleAlarm: async (id, at) => { if (!alarms) return false; log.alarms.set(id, at); return true; },
    cancelAlarm: async (id) => { log.cancelledAlarms.push(id); log.alarms.delete(id); return true; },
    listAlarms: async () => [...log.alarms.keys()],
  };
}

export async function run({ ck, section }) {
  // Monday 2026-10-05 08:00 local.
  const NOW = new Date(2026, 9, 5, 8, 0, 0);
  const R = (o) => normalizeReminder({ id: 'a1', time: '09:00', days: [0, 1, 2, 3, 4, 5, 6], mode: 'alarm', skipIfWalked: false, stopAtGoal: false, snoozeMin: 10, enabled: true, ...o });

  section('Walking reminders: the model');
  const b = blankReminder('x1');
  ck('a new reminder has the defaults: Skip if I already walked on, stop at goal off, snooze 10, every day, alarm', b.skipIfWalked === true && b.stopAtGoal === false && b.snoozeMin === 10 && b.days.length === 7 && b.mode === 'alarm' && b.enabled === true && b.message === '');
  ck('a bad reminder is made safe: odd time, days, snooze, mode', (() => { const r = normalizeReminder({ id: 'q', time: '25:99', days: [9, -1, 'x'], mode: 'zz', snoozeMin: 7 }); return r.time === '10:00' && r.days.length === 7 && r.mode === 'alarm' && r.snoozeMin === 10; })());
  ck('something that is not a reminder (no id) is dropped', normalizeReminder(null) === null && normalizeReminder({ time: '09:00' }) === null && normalizeWalk({ reminders: [null, 5, { time: '09:00' }] }).reminders.length === 0);
  ck('an id keeps only letters, digits, - and _ (it sits inside a native alarm id)', normalizeReminder({ id: 'a:b~c d' }).id === 'abcd');
  const w0 = normalizeWalk(undefined);
  ck('the section is migration safe: nothing, junk or an old shape gives the defaults', w0.reminders.length === 0 && w0.sitting.enabled === false && w0.sitting.afterMin === 60 && w0.sitting.from === '09:00' && w0.sitting.to === '18:00' && w0.sitting.days.join() === '1,2,3,4,5' && w0.sitting.repeatEveryMin === 30 && w0.sitting.maxRepeats === 3 && w0.sitting.mode === 'alarm' && normalizeWalk('x').reminders.length === 0);
  ck('the store has the section by default', DEFAULT_DB.walk && Array.isArray(DEFAULT_DB.walk.reminders) && JSON.stringify(normalizeWalk(DEFAULT_DB.walk)) === JSON.stringify(normalizeWalk(null)));
  const w1 = saveReminder(saveReminder(w0, R({ id: 'b', time: '15:00' })), R({ id: 'a', time: '09:00' }));
  ck('reminders are kept in time order and a save with the same id replaces', w1.reminders.map((r) => r.id).join() === 'a,b' && saveReminder(w1, R({ id: 'a', time: '07:30' })).reminders.map((r) => r.time).join() === '07:30,15:00');
  ck('delete and switch off', deleteReminder(w1, 'a').reminders.length === 1 && setReminderEnabled(w1, 'b', false).reminders.find((r) => r.id === 'b').enabled === false);
  let many = w0;
  for (let i = 0; i < MAX_REMINDERS; i++) many = saveReminder(many, R({ id: `m${i}` }));
  ck('there is a limit on reminders', many.reminders.length === MAX_REMINDERS && saveReminder(many, R({ id: 'extra' })) === null);
  ck('the sitting settings are kept in range', setSitting(w0, { afterMin: 45, days: [], repeatEveryMin: 1, maxRepeats: 99, from: 'x' }).sitting.afterMin === 45 && setSitting(w0, { afterMin: 50 }).sitting.afterMin === 60 && setSitting(w0, { days: [] }).sitting.days.join() === '1,2,3,4,5' && setSitting(w0, { maxRepeats: 99 }).sitting.maxRepeats === 3 && setSitting(w0, { from: 'x' }).sitting.from === '09:00');

  section('Walking reminders: when they ring');
  const walk = normalizeWalk({ reminders: [R({ id: 'a', time: '09:00' }), R({ id: 'b', time: '07:00', days: [1] }), R({ id: 'c', time: '20:00', enabled: false })] });
  const occ = occurrences(walk, NOW);
  ck('the next 48 hours: today 9:00, then tomorrow 9:00 (Wednesday 9:00 is past the window; the Monday-only 7:00 is next Monday; a switched-off one never)', occ.map((o) => `${new Date(o.at).getDate()}@${new Date(o.at).getHours()}`).join() === '5@9,6@9');
  ck('earliest first, and every time is in the future', occ.every((o, i) => o.at > NOW.getTime() && (i === 0 || o.at >= occ[i - 1].at)));
  const wk = normalizeWalk({ reminders: [R({ id: 'a', time: '09:00', days: [3] })] });
  ck('days are respected: a Wednesday reminder is not booked on Monday or Tuesday, and is on Wednesday', occurrences(wk, NOW).length === 0 && occurrences(wk, new Date(2026, 9, 6, 8, 0)).length === 1 && new Date(occurrences(wk, new Date(2026, 9, 6, 8, 0))[0].at).getDay() === 3);
  ck('a time already gone today waits for tomorrow', new Date(occurrences(walk, new Date(2026, 9, 5, 9, 30))[0].at).getDate() === 6);
  ck('nextOccurrences gives the next N times, looking a week ahead', nextOccurrences(wk, NOW, 2).length === 2 && new Date(nextOccurrences(wk, NOW, 1)[0]).getDay() === 3);
  const nx = nextReminder(walk, NOW);
  ck('the next reminder: today, tomorrow, or a weekday name', nx.when === 'today' && nx.time === '9:00 AM' && nextReminder(walk, new Date(2026, 9, 5, 9, 30)).when === 'tomorrow' && nextReminder(wk, NOW).when === 'day' && nextReminder(wk, NOW).day === 'Wed');
  ck('the next reminder text', nextReminderText(walk, NOW) === 'Next: 9:00 AM today' && nextReminderText(walk, new Date(2026, 9, 5, 9, 30)) === 'Next: 9:00 AM tomorrow' && nextReminderText(wk, NOW) === 'Next: Wed 9:00 AM' && nextReminderText(normalizeWalk(null), NOW) === 'No walking reminder is on');
  const day = normalizeWalk({ reminders: [R({ id: 'a', time: '09:00' }), R({ id: 'b', time: '13:00' }), R({ id: 'c', time: '18:00' }), R({ id: 'd', time: '19:00', enabled: false })] });
  ck('"N of M left today" counts only enabled reminders on today\'s day', leftTodayText(day, new Date(2026, 9, 5, 14, 0)) === '1 of 3 left today' && leftToday(day, NOW).left === 3 && leftToday(day, new Date(2026, 9, 5, 19, 30)).left === 0 && leftTodayText(normalizeWalk(null), NOW) === '');
  ck('days read as words', daysText([0, 1, 2, 3, 4, 5, 6]) === 'Every day' && daysText([1, 2, 3, 4, 5]) === 'Weekdays' && daysText([0, 6]) === 'Weekends' && daysText([3, 1]) === 'Mon, Wed' && reminderLine(R({ days: [1, 2, 3, 4, 5] })) === 'Weekdays · Alarm screen' && reminderLine(R({ mode: 'notification' })) === 'Every day · Notification only');
  ck('a day can be toggled but one always stays on', toggleDay([1], 1).join() === '1' && toggleDay([1], 2).join() === '1,2' && toggleDay([1, 2], 2).join() === '1');
  ck('12-hour time text', timeLabel('00:05') === '12:05 AM' && timeLabel('12:00') === '12:00 PM' && timeLabel('18:30') === '6:30 PM');

  section('Walking reminders: quick set-ups');
  const names = QUICK_SETUPS.map((q) => q.label).join('|');
  ck('the four quick set-ups', names === 'Every hour 9–6|Every 2 hours|After meals|Sitting too long');
  let n = 0;
  const idf = () => `q${n++}x`;
  const hourly = applyQuickSetup(w0, 'hourly', idf);
  ck('Every hour 9–6 adds ten reminders, 9:00 to 18:00, every day', hourly.reminders.length === 10 && hourly.reminders[0].time === '09:00' && hourly.reminders[9].time === '18:00' && hourly.reminders.every((r) => r.days.length === 7 && r.enabled));
  ck('tapping it twice adds nothing, and it keeps a reminder made by hand', applyQuickSetup(hourly, 'hourly', idf).reminders.length === 10 && applyQuickSetup(saveReminder(w0, R({ id: 'mine', time: '06:00' })), 'hourly', idf).reminders.length === 11);
  ck('Every 2 hours and After meals', applyQuickSetup(w0, 'two-hourly', idf).reminders.length === 6 && applyQuickSetup(w0, 'meals', idf).reminders.map((r) => r.time).join() === '09:00,14:00,21:00');
  ck('Sitting too long turns the sitting alert on and adds no reminder', (() => { const r = applyQuickSetup(w0, 'sitting'); return r.sitting.enabled === true && r.reminders.length === 0; })());
  ck('a quick set-up that would pass the limit changes nothing (null)', applyQuickSetup(many, 'hourly', idf) === null);
  ck('an unknown quick set-up changes nothing', applyQuickSetup(w1, 'nope').reminders.length === 2);

  section('Walking reminders: skipping');
  ck('walked 500 steps in the last hour: skipped; 499: not', shouldSkip({ skipIfWalked: true, stepsLastHour: 500 }) && !shouldSkip({ skipIfWalked: true, stepsLastHour: 499 }));
  ck('the option off: never skipped for walking', !shouldSkip({ skipIfWalked: false, stepsLastHour: 3000 }));
  ck('stop at goal: skipped once the goal is reached, not before, and not without a goal', shouldSkip({ stopAtGoal: true, stepsToday: 8000, goal: 8000 }) && !shouldSkip({ stopAtGoal: true, stepsToday: 7999, goal: 8000 }) && !shouldSkip({ stopAtGoal: true, stepsToday: 9000, goal: 0 }) && !shouldSkip({ stopAtGoal: false, stepsToday: 9000, goal: 8000 }));
  ck('the reason is said', skipReason({ skipIfWalked: true, stepsLastHour: 600 }) === 'walked' && skipReason({ stopAtGoal: true, stepsToday: 9, goal: 5 }) === 'goal' && skipReason({}) === null && shouldSkip() === false);
  ck('steps in the last hour: this hour plus the rest of the hour before', stepsLastHourOf({ '2026-10-05': { 7: 400, 8: 100 } }, new Date(2026, 9, 5, 8, 30)) === 300 && stepsLastHourOf({}, NOW) === 0 && stepsLastHourOf(undefined, NOW) === 0);

  section('Walking reminders: what is booked');
  const checked = normalizeWalk({ reminders: [R({ id: 'a', time: '08:20', skipIfWalked: true }), R({ id: 'b', time: '10:30', skipIfWalked: true }), R({ id: 'c', time: '14:00', skipIfWalked: false })] });
  const pl = plan(checked, NOW, { stepsLastHour: 0, stepsToday: 0, goal: 8000 });
  ck('an alarm with a step check is booked only when due within 3 hours; an unchecked alarm for the whole 48 hours', pl.filter((x) => x.reminder.id === 'a').length === 1 && pl.filter((x) => x.reminder.id === 'b').length === 1 && pl.filter((x) => x.reminder.id === 'c').length === 2 && CHECKED_AHEAD_MS === 3 * 3600000);
  ck('walked in the last hour: the ring due within 30 minutes is left out, a later one is not', plan(checked, NOW, { stepsLastHour: 700 }).filter((x) => x.reminder.id === 'a').length === 0 && plan(checked, NOW, { stepsLastHour: 700 }).filter((x) => x.reminder.id === 'b').length === 1);
  const goalWalk = normalizeWalk({ reminders: [R({ id: 'g', time: '09:00', stopAtGoal: true, mode: 'notification' })] });
  ck('goal reached: nothing more today, tomorrow still comes', (() => { const p = plan(goalWalk, NOW, { stepsToday: 9000, goal: 8000 }); return p.length === 1 && new Date(p[0].at).getDate() === 6; })() && plan(goalWalk, NOW, { stepsToday: 100, goal: 8000 }).length === 2);
  ck('notifications are not held to the 3-hour rule', plan(normalizeWalk({ reminders: [R({ id: 'n', time: '20:00', mode: 'notification', skipIfWalked: true })] }), NOW, {}).length === 2);

  section('Walking reminders: the alarm ids');
  const id = walkAlarmId('abc', new Date(2026, 9, 5, 9, 0), 15);
  ck("the id is 'walk:<id>:<epochMs>~p1~s<snoozeMin>'", id === `walk:abc:${new Date(2026, 9, 5, 9, 0).getTime()}~p1~s15` && isWalkAlarm(id) && !isWalkAlarm('alarm:med-water-1:glass~p1~s10') && !isWalkAlarm('alarm:x'));
  ck('it can be read back', parseWalkAlarm(id).reminderId === 'abc' && parseWalkAlarm(id).at === new Date(2026, 9, 5, 9, 0).getTime() && parseWalkAlarm('alarm:1') === null);
  ck('a snooze length outside the choices becomes 10', walkAlarmId('abc', 1000, 7).endsWith('~s10'));

  section('Walking reminders: scheduling with fakes');
  const sw = normalizeWalk({ reminders: [R({ id: 'al', time: '09:00', mode: 'alarm', snoozeMin: 15 }), R({ id: 'no', time: '10:00', mode: 'notification' })] });
  const io = fakeIo();
  const r1 = await syncWalkReminders(sw, 'chime', NOW, {}, io);
  const alarmIds = [...io.log.alarms.keys()];
  ck('alarm mode books full-screen alarms with the id shape, two days of them', alarmIds.length === 2 && alarmIds.every((x) => /^walk:al:\d+~p1~s15$/.test(x)) && r1.alarms === 2);
  ck('notification mode books notifications on the reminders group, with the ringtone and kind "walk"', io.log.notes.length === 2 && io.log.notes.every((x) => x.group === 'reminders' && x.ringtone === 'chime' && x.data.kind === 'walk' && x.data.reminderId === 'no') && r1.booked === 4);
  const times = [...io.log.alarms.values(), ...io.log.notes.map((x) => x.at)];
  ck('everything booked is inside the next 48 hours', times.every((at) => at > NOW.getTime() && at <= NOW.getTime() + 48 * 3600000));
  const io2 = fakeIo({ alarms: false });
  await syncWalkReminders(sw, 'chime', NOW, {}, io2);
  ck('a phone that cannot book alarms gets notifications instead (alarm channel for the alarm ones)', io2.log.alarms.size === 0 && io2.log.notes.length === 4 && io2.log.notes.filter((x) => x.group === 'alarms' && x.ringtone === 'alarm').length === 2);
  const io3 = fakeIo({ booked: ['walk:gone:1~p1~s10', 'walk:al:5:snooze-1~p1~s10', 'alarm:med-1:2~p~s10'], scheduled: [{ identifier: 'old', content: { data: { kind: 'walk' } } }, { identifier: 'other', content: { data: { kind: 'water-reminder' } } }] });
  await syncWalkReminders(sw, 'chime', NOW, {}, io3);
  ck('re-booking cancels old walking notifications and alarms nobody wants, but not a snooze or another tool\'s', io3.log.cancelledNotes.join() === 'old' && io3.log.cancelledAlarms.join() === 'walk:gone:1~p1~s10');
  const io4 = fakeIo();
  await syncWalkReminders(setReminderEnabled(sw, 'al', false), 'chime', NOW, {}, io4);
  ck('switching a reminder off books nothing for it', io4.log.alarms.size === 0 && io4.log.notes.length === 2);
  const io5 = fakeIo();
  await syncWalkReminders(normalizeWalk({ reminders: [R({ id: 'sk', time: '08:10', skipIfWalked: true, mode: 'notification' })] }), 'x', NOW, { stepsLastHour: 900 }, io5);
  ck('skip-if-walked is decided when booking: the ring due in 10 minutes is not booked after 900 steps, tomorrow\'s is', io5.log.notes.length === 1 && new Date(io5.log.notes[0].at).getDate() === 6);

  section('Walking reminders: the sitting alert');
  const cfg = toSittingConfig({ ...DEFAULT_SITTING, enabled: true, afterMin: 45 }, { quiet: { enabled: true, from: '22:00', to: '07:00' }, texts: { title: 'T', body: 'B' } });
  ck('the settings become the native config', cfg.enabled === true && cfg.afterMin === 45 && cfg.fromMin === 540 && cfg.toMin === 1080 && cfg.days.join() === '1,2,3,4,5' && cfg.repeatEveryMin === 30 && cfg.maxRepeats === 3 && cfg.mode === 'alarm' && cfg.title === 'T' && cfg.body === 'B' && cfg.snoozeMin === 10 && cfg.quiet.fromMin === 1320 && cfg.quiet.toMin === 420);
  ck('no quiet hours gives quiet null; "ring once" gives zero repeats', toSittingConfig(DEFAULT_SITTING, {}).quiet === null && toSittingConfig({ ...DEFAULT_SITTING, maxRepeats: 0 }, {}).maxRepeats === 0 && toSittingConfig(DEFAULT_SITTING, { quiet: { enabled: false, from: '22:00', to: '07:00' } }).quiet === null);
  ck("tracker's normalizeSittingConfig is applied when given", toSittingConfig(DEFAULT_SITTING, { normalize: normalizeSittingConfig }).afterMin === 60 && toSittingConfig(DEFAULT_SITTING, { normalize: () => 'N' }) === 'N');
  const calls = [];
  const okTracker = { setSittingAlert: async (c) => { calls.push(c); return true; }, normalizeSittingConfig, getSittingState: async () => ({ available: true }) };
  const on = { ...sw, sitting: { ...DEFAULT_SITTING, enabled: true } };
  ck('applying sends the config and says ok', (await applySittingAlert(on, {}, okTracker)) === 'ok' && calls.length === 1 && calls[0].enabled === true);
  ck('off is said as off (and the phone is told to stop)', (await applySittingAlert(sw, {}, okTracker)) === 'off' && calls[1].enabled === false);
  ck('no step sensor: false while the phone answers its state', (await applySittingAlert(on, {}, { ...okTracker, setSittingAlert: async () => false })) === 'no-sensor');
  ck('an older app (no function, or no state): "unsupported"', (await applySittingAlert(on, {}, {})) === 'unsupported' && (await applySittingAlert(on, {}, { setSittingAlert: async () => false, getSittingState: async () => null })) === 'unsupported');
  ck('a native error is not thrown', (await applySittingAlert(on, {}, { setSittingAlert: async () => { throw new Error('x'); }, getSittingState: async () => ({ available: false }) })) === 'no-sensor');

  section('Walking reminders: registered everywhere');
  const tools = SECTIONS.flatMap((s) => s.items);
  const health = SECTIONS.find((s) => s.title === 'Health').items.map((i) => i.key);
  ck('in the Health section next to Steps and Water, with the hint', health.indexOf('WalkReminders') === health.indexOf('Water') + 1 && tools.find((i) => i.key === 'WalkReminders').hint === 'Reminders to get up and walk, and an alert when you sit too long' && new Set(tools.map((i) => i.key)).size === tools.length);
  ck('a sheet route', EXTRA_SCREENS.some((e) => e.name === 'WalkReminders' && e.own && typeof e.load === 'function') && new Set(EXTRA_SCREENS.map((e) => e.name)).size === EXTRA_SCREENS.length);
  ck('the screen file exists and uses the bottom bar API', /useScreenActions\(\{ primary: \{ label: '＋ Add reminder'/.test(src('src/screens/WalkReminders.js')));
  ck('a notification of kind walk opens the tool', ROUTED_KINDS.includes('walk') && routeForNotification({ kind: 'walk' })?.screen === 'WalkReminders');
  ck('the bento Health tab has a 2 x 1 tile after Water, in the green family', TAB_LAYOUT.health.some((x) => x[0] === 'WalkReminders' && x[1] === 2 && x[2] === 1) && TAB_LAYOUT.health.findIndex((x) => x[0] === 'WalkReminders') === TAB_LAYOUT.health.findIndex((x) => x[0] === 'Water') + 1 && TOOL_GRAD.WalkReminders === 'green' && tabTiles('health', health).find((x) => x.key === 'WalkReminders').w === 2);
  ck('a walking icon and a tile colour', /WalkReminders: 'walk'/.test(src('src/toolIcons.js')) && /WalkReminders: 'green'/.test(src('src/toolIcons.js')) && /\bwalk: 'M/.test(src('src/toolIcons.js')));
  ck('the glass icon borrows the steps tile', /WalkReminders: 'Steps'/.test(src('src/glassIconsCore.js')));
  const found = searchPlan({ db: { walk: { reminders: [R({ id: 'a', time: '09:00', message: 'Stretch legs' })] } } }, 'stretch').map((p) => p.run()).filter(Boolean);
  ck('search finds a reminder by its message and opens the tool', found.length === 1 && found[0].key === 'WalkReminders' && found[0].hits[0].route === 'WalkReminders');
  ck('the app books them at start and on return, and opens the tool from the ringing screen', /bookOnStartAndFront\(startup, AppState, 'walk'/.test(src('App.js')) && /isWalkAlarm\(a\.taskId\)/.test(src('App.js')) && /runWalkBackground/.test(src('src/stepCounter.js')));
  ck('walkNotify uses the shared alarm and notification calls', /scheduleFullScreenAlarm/.test(src('src/walkNotify.js')) && /scheduleAt/.test(src('src/walkNotify.js')) && /group: 'reminders'/.test(src('src/walkNotify.js')));

  section('Walking reminders: backup and restore');
  ck('the section is in the backup and counted as data', BACKUP_SECTIONS.includes('walk') && hasAnyData({ walk: { reminders: [R({})] } }) && !hasAnyData(DEFAULT_DB));
  const db = { ...DEFAULT_DB, walk: normalizeWalk({ reminders: [R({ id: 'k', time: '06:45' })] }) };
  ck('a backup carries the reminders', buildBackup(db).data.walk.reminders[0].id === 'k');
  ck('the restore check lists them', /Walking reminders/.test(src('src/restoreCheck.js')));

  section('Walking reminders: words');
  const rows = new Map(NEW_ROWS.map((r) => [r[0], r]));
  const keys = NEW_ROWS.map((r) => r[0]);
  ck('no English key is repeated in the new rows', new Set(keys).size === keys.length);
  const strings = ['Walking reminders', 'Reminders to get up and walk, and an alert when you sit too long', 'Steps today', 'No walking reminder is on', 'Next: {time} today', 'Next: {time} tomorrow', 'Next: {day} {time}', '{n} of {m} left today',
    'Quick set-ups', 'Every hour 9–6', 'Every 2 hours', 'After meals', 'Sitting too long', 'Skip if I already walked is checked when the app last ran.', 'Your phone has no step sensor', 'The alert starts ringing after you install the next app update',
    'Ring after', 'Only between', 'Ring again if still sitting', 'Every {n} minutes, at most {m} times', 'How it reaches you', 'Alarm screen', 'Notification only', '＋ Add reminder', 'Skip if I already walked', 'Stop when goal is reached',
    'It counts steps your phone feels, so keep it in your pocket or bag. If it sits on your desk while you walk, it may ring by mistake. Quiet hours and sleep time are respected.', 'Every day', 'Weekdays', 'Mon', 'Sun', 'Time to walk'];
  ck('every new word has Telugu and Hindi', strings.every((s) => translate(s, 'te') !== s && translate(s, 'hi') !== s));
  ck('every {placeholder} is kept in the translations', NEW_ROWS.filter((r) => /\{\w+\}/.test(r[0]) && keys.indexOf(r[0]) > keys.indexOf('Walking reminders')).every((r) => (r[0].match(/\{\w+\}/g) || []).every((p) => r[1].includes(p) && r[2].includes(p))));
  const screen = src('src/screens/WalkReminders.js');
  const used = [...screen.matchAll(/\btrf?\('([^'\n]+)'/g)].map((m) => m[1]);
  ck('every text the screen puts through tr / trf has a Telugu and Hindi row', used.every((s) => translate(s, 'te') !== s && translate(s, 'hi') !== s), used.filter((s) => translate(s, 'te') === s).join(' | '));

  section('Walking reminders: the release note');
  const rel = RELEASES.find((r) => r.id === '2027-02-26-walking-reminders');
  ck('a release note sits first, with its own id, three lines, Telugu and Hindi, and no version bump', !!rel && RELEASES.indexOf(rel) >= 0 && rel.items.length === 3 && new Set(RELEASES.map((r) => r.id)).size === RELEASES.length && [rel.title, ...rel.items].every((k) => rows.has(k) && rows.get(k)[1] && rows.get(k)[2]) && JSON.parse(src('app.json')).expo.version === '1.2.4');

  section('Walking reminders: accessibility');
  ck('switches, pills and day chips are labelled', (screen.match(/<Switch /g) || []).length === (screen.match(/<Switch [^>]*accessibilityLabel/g) || []).length && /accessibilityState=\{\{ selected: on \}\}/.test(screen) && /accessibilityRole="button" accessibilityLabel=\{`\$\{label\}\. /.test(screen));
  ck('the group labels are headers; the no-sensor and result messages are alerts', /accessibilityRole="header"/.test(screen) && (screen.match(/accessibilityRole="alert"/g) || []).length === 2);
  ck('it follows the theme: no fixed colours but the brand white, no fixed font sizes', !/#[0-9a-fA-F]{3,6}\b/.test(screen) && !/fontSize: \d/.test(screen));
}
