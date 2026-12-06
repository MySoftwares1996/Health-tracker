/** The native app's own glue (src/services/reminders.js): what gets booked, and what a notification button changes. */
import { plannedNotifications, applyAction, rescheduleAll } from '../../src/services/reminders.js';
import { DEFAULT_DB } from '../../src/logic/storeCore.js';
import { makeMedicine, dayKey } from '../../src/logic/medicineCore.js';
import { totalOn } from '../../src/logic/water.js';
import { saveReminder, blankReminder } from '../../src/logic/walkCore.js';
import * as N from 'expo-notifications';

export async function run({ ck, section }) {
  section('App: notifications booked from the logic');
  const now = new Date(2026, 9, 10, 9, 5);
  const med = makeMedicine({ name: 'Metformin', dose: '500 mg', times: '08:00, 21:00', food: 'after', startDate: '2026-10-01', stock: 4, perDose: 1, refillAt: 5 }, new Date(2026, 9, 1)).medicine;
  const walk = saveReminder({}, { ...blankReminder('w1'), time: '15:00', skipIfWalked: false, mode: 'notification' });
  const db = { ...DEFAULT_DB, medicines: { items: [med], log: {} }, walk };
  const plan = plannedNotifications(db, now);
  ck('everything booked is in the future, soonest first', plan.every((p, i) => p.at > now && (i === 0 || plan[i - 1].at <= p.at)));
  ck('at most 60 (iOS keeps 64 per app)', plan.length <= 60);
  ck('the 21:00 dose is booked with Taken / Skip', plan.some((p) => p.data.kind === 'dose' && p.data.time === '21:00' && p.category === 'dose' && /Metformin/.test(p.title)));
  ck('the 08:00 dose today is past: no reminder, but no follow-up either after 08:30', !plan.some((p) => p.data.kind === 'dose' && p.data.day === dayKey(now) && p.data.time === '08:00'));
  ck('water reminders come with the glass button', plan.some((p) => p.data.kind === 'water' && p.category === 'water'));
  ck('low stock warns at the refill time', plan.some((p) => p.data.kind === 'refill' && p.at.getHours() === 10));
  ck('the walking reminder at 15:00 is booked', plan.some((p) => p.data.kind === 'walk' && p.at.getHours() === 15));

  section('App: notification buttons');
  const taken = applyAction(db, { kind: 'dose', id: med.id, day: '2026-10-10', time: '08:00' }, 'taken', now);
  ck('Taken marks the dose and uses a tablet', taken.medicines.log['2026-10-10'][med.id]['08:00'].status === 'taken' && taken.medicines.items[0].stock === 3);
  ck('Taken again does not clear it', applyAction(taken, { kind: 'dose', id: med.id, day: '2026-10-10', time: '08:00' }, 'taken', now) === null);
  const drank = applyAction(db, { kind: 'water', ml: 300 }, 'drink', now);
  ck('the glass button adds that glass', totalOn(drank.water, now) === 300);
  ck('an unknown action changes nothing', applyAction(db, { kind: 'walk' }, 'drink', now) === null);

  section('App: booking replaces what was booked');
  await rescheduleAll(db);
  const first = N.__live().length;
  await rescheduleAll(db);
  ck('booking twice does not double up', first > 0 && N.__live().length === first);
}
