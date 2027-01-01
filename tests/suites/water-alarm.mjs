/** Alarm that keeps ringing: repeats follow each reminder until a drink is logged after it. */
import { repeatTimes, reminderTimes, reminderMessage, paceNow, withDefaults, addDrink } from '../../src/logic/water.js';

let pass = 0; let fail = 0;
const ck = (n, ok) => { if (ok) pass++; else { fail++; console.log(`FAIL ${n}`); } };
const base = { remind: { enabled: true, everyMin: 60, from: '08:00', to: '21:00', stopAtGoal: false }, alarm: { enabled: true, repeat: true, repeatMin: 1, repeatCount: 5 } };
const now = new Date(2026, 11, 15, 10, 0, 30);

ck('off when alarm is off', repeatTimes({ ...base, alarm: { ...base.alarm, enabled: false } }, now).length === 0);
ck('off when repeat is off', repeatTimes({ ...base, alarm: { ...base.alarm, repeat: false } }, now).length === 0);
const r = repeatTimes(base, now);
ck('repeats of the 10:00 reminder that just rang', r.some((d) => d.getHours() === 10 && d.getMinutes() === 3));
const next = reminderTimes(base, now, 1)[0];
ck('five repeats after the next reminder', r.filter((d) => d > next && d <= new Date(next.getTime() + 5 * 60000)).length === 5);
const drank = addDrink(base, 250, new Date(2026, 11, 15, 10, 0, 20));
ck('a drink after the reminder stops its repeats', !repeatTimes(drank, now).some((d) => d < new Date(2026, 11, 15, 10, 10)));
ck('withDefaults has repeat on', withDefaults({}).alarm.repeat === true);
const night = { remind: { enabled: true, everyMin: 90, from: '11:00', to: '07:30', stopAtGoal: false } };
const nt = reminderTimes(night, new Date(2026, 11, 15, 10, 0), 1, 40);
ck('overnight window rings through the evening and night', nt.length > 6 && nt.some((d) => d.getDate() === 16 && d.getHours() === 6));
ck('overnight window stops at the end time', nt.every((d) => d <= new Date(2026, 11, 16, 7, 30)));
ck('overnight evening reminder is not "small sips"', reminderMessage(night, new Date(2026, 11, 15, 20, 0), new Date(2026, 11, 15, 19, 30)).title !== '💧 Small sips now');
ck('overnight: just before the end is small sips', reminderMessage(night, new Date(2026, 11, 16, 7, 0), new Date(2026, 11, 15, 19, 30)).title === '💧 Small sips now');
ck('overnight pace: nothing expected before the start', paceNow(night, new Date(2026, 11, 15, 8, 0)).share === 0);
ck('overnight pace: part way at 23:00', (() => { const x = paceNow(night, new Date(2026, 11, 15, 23, 0)).share; return x > 0.3 && x < 0.7; })());
const small = reminderTimes(night, new Date(2026, 11, 16, 1, 0), 1, 40);
ck('at 01:00 tonight\'s remaining reminders (until 07:30) are still planned', small.length >= 3 && small[0].getDate() === 16 && small[0].getHours() < 8);
ck('at 01:00 the next day-time reminders also follow', small.some((d) => d.getDate() === 16 && d.getHours() >= 11));
ck('daytime windows plan nothing for the small hours', reminderTimes(base, new Date(2026, 11, 16, 1, 0), 1, 40).every((d) => d.getHours() >= 8));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
