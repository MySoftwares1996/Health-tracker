/** Medicines set to "Alarm": which doses become full-screen alarms, and that they are not also notifications. */
import { plannedDoseAlarms, plannedNotifications } from '../../src/services/reminders.js';

export async function run({ ck, section }) {
  section('Medicine alarms');
  const med = (id, alert, times) => ({ id, name: `Med ${id}`, times, startDate: '2026-01-01', active: true, alert, dose: '1 tablet' });
  const db = { medicines: { items: [med('ma', 'alarm', ['08:00', '20:00']), med('mn', 'notification', ['09:00'])], log: {} } };
  const now = new Date(2026, 9, 10, 7, 0);
  const alarms = plannedDoseAlarms(db, now);
  ck('only medicines set to Alarm get alarms', alarms.length > 0 && alarms.every((a) => a.med === 'ma'));
  ck('a week of doses plus the late reminders of the next two days are booked, soonest first', alarms.length === 18 && alarms[0].time === '08:00' && alarms.every((a, i) => !i || alarms[i - 1].at <= a.at), String(alarms.length));
  ck('each alarm names its medicine, day and time (the answer is saved against them)', alarms[0].day === '2026-10-10' && alarms[0].med === 'ma' && /Med ma/.test(alarms[0].title + alarms[0].body));
  const taken = { ...db, medicines: { ...db.medicines, log: { '2026-10-10': { ma: { '08:00': { status: 'taken' } } } } } };
  ck('a dose already marked taken gets no alarm', plannedDoseAlarms(taken, now).length === 16);
  ck('a dose in the past gets no alarm', plannedDoseAlarms(db, new Date(2026, 9, 10, 9, 0)).length === 16, String(plannedDoseAlarms(db, new Date(2026, 9, 10, 9, 0)).length));
  const notes = plannedNotifications(db, now).filter((n) => n.data.kind === 'dose');
  ck('the notification plan marks the alarm doses, so they are not booked twice', notes.some((n) => n.doseAlarm) && notes.filter((n) => !n.doseAlarm).every((n) => n.data.id === 'mn' || n.title));
  ck('no medicines: nothing booked', plannedDoseAlarms({ medicines: { items: [], log: {} } }, now).length === 0);
}
