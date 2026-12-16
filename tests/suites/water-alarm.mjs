/** Alarm that keeps ringing: repeats follow each reminder until a drink is logged after it. */
import { repeatTimes, reminderTimes, withDefaults, addDrink } from '../../src/logic/water.js';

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
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
