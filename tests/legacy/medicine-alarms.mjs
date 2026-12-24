import { makeMedicine, timesList, nextFreeTime, replaceTime, withoutTime, timeWords, dayToDate, doseAlarmId, isMedAlarm, medIdOfAlarm, doseOfAlarm, ALERTS, upcomingReminders, markDose } from '../../src/logic/medicineCore.js';
import { readFileSync } from 'fs';

export async function run({ ck, section }) {
  section('Medicines: times and dates are chosen, doses ring as alarms');
  ck('the alert choice is an alarm or a notification, stored on the medicine; the default is a notification', makeMedicine({ name: 'A', times: '08:00', alert: 'alarm' }).medicine.alert === 'alarm' && makeMedicine({ name: 'A', times: '08:00' }).medicine.alert === 'notification' && makeMedicine({ name: 'A', times: '08:00', alert: 'x' }).medicine.alert === 'notification' && ALERTS.length === 2);
  ck('times as a sorted list, however they are held', JSON.stringify(timesList('21:00, 08:00')) === '["08:00","21:00"]' && timesList('').length === 0 && timesList('nonsense').length === 0 && timesList(['9:05']).join() === '09:05');
  ck('"Add a time" offers a usual time that is not taken yet, then one an hour after the last', nextFreeTime('08:00') === '13:00' && nextFreeTime('08:00, 13:00') === '20:00' && nextFreeTime(['08:00', '13:00', '20:00', '21:00', '07:00', '12:00', '18:00', '22:00']) === '23:00' && nextFreeTime('') === '08:00');
  ck('changing a time keeps the list sorted and without repeats', replaceTime('08:00, 21:00', 0, '22:30').join() === '21:00,22:30' && replaceTime('08:00, 21:00', 1, '08:00').join() === '08:00' && replaceTime('08:00', 0, 'bad').join() === '08:00');
  ck('removing a time', withoutTime('08:00, 14:00, 21:00', 1).join() === '08:00,21:00');
  ck('times in words', timeWords('08:00') === '8:00 AM' && timeWords('00:30') === '12:30 AM' && timeWords('12:00') === '12:00 PM' && timeWords('21:05') === '9:05 PM');
  ck('a day for the date picker is noon of that day, so it never lands on the day before', (() => { const d = dayToDate('2026-10-08'); return d.getFullYear() === 2026 && d.getMonth() === 9 && d.getDate() === 8 && d.getHours() === 12 && dayToDate('x') === null; })());

  const med = { id: 'mabc12', name: 'Metformin', times: ['08:00', '20:00'], startDate: '2026-01-01', active: true, alert: 'alarm', dose: '1 tablet' };
  const state = { items: [med], log: {} };
  ck('a dose\'s alarm id names the medicine, day and time where the phone copies it into a snooze, with the alarm clock\'s 10 minute snooze', doseAlarmId(med, '2026-10-10', '20:00') === 'alarm:med-mabc12@2026-10-10-2000:dose~p2~s10' && isMedAlarm('alarm:med-mabc12:x') && !isMedAlarm('alarm:3:2026') && medIdOfAlarm('alarm:med-mabc12:snooze-5~p2~s10') === 'mabc12' && medIdOfAlarm('alarm:med-mabc12@2026-10-10-2000:snooze-5~p2~s10') === 'mabc12' && medIdOfAlarm('alarm:xyz:1') === null);
  ck('Done on a dose\'s own alarm marks that dose', JSON.stringify(doseOfAlarm(state, doseAlarmId(med, '2026-10-10', '20:00'), new Date(2026, 9, 10, 20, 1))) === '{"id":"mabc12","day":"2026-10-10","time":"20:00"}' && doseOfAlarm(state, 'alarm:med-mabc12:2026-10-10-2000~p2~s10').time === '20:00');
  const now = new Date(2026, 9, 10, 20, 10);
  const snz = 'alarm:med-mabc12@2026-10-10-0800:snooze-123~p2~s10';
  ck('Done on a snoozed alarm marks the dose it was snoozed from, even when a later one is due', JSON.stringify(doseOfAlarm(state, snz, now)) === '{"id":"mabc12","day":"2026-10-10","time":"08:00"}');
  ck('an older snooze that names only the medicine marks the latest dose due and not yet marked, yesterday\'s after midnight', JSON.stringify(doseOfAlarm(state, 'alarm:med-mabc12:snooze-123~p2~s10', now)) === '{"id":"mabc12","day":"2026-10-10","time":"20:00"}' && doseOfAlarm(markDose(state, '2026-10-10', 'mabc12', '20:00', 'taken', now), 'alarm:med-mabc12:snooze-123~p2~s10', now).time === '08:00' && JSON.stringify(doseOfAlarm(state, 'alarm:med-mabc12:snooze-1~p2~s10', new Date(2026, 9, 11, 0, 20))) === '{"id":"mabc12","day":"2026-10-10","time":"20:00"}' && doseOfAlarm(state, 'alarm:med-nope:snooze-1', now) === null);
  ck('an alarm medicine\'s upcoming doses are the ones that get an alarm booked, a taken dose is not', upcomingReminders(state, new Date(2026, 9, 10, 7, 0)).length === 4 && upcomingReminders(markDose(state, '2026-10-10', 'mabc12', '08:00', 'taken', now), new Date(2026, 9, 10, 7, 0)).length === 3);

  section('Medicines: the wiring');
  const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  const notify = read('src/medicineNotify.js'), screen = read('src/screens/Medicines.js'), app = read('App.js'), clock = read('src/alarmNotify.js');
  ck('alarm medicines are booked as full-screen alarms, with a notification if the phone cannot', /scheduleFullScreenAlarm\(doseAlarmId\(/.test(notify) && /item\.alert === 'alarm'/.test(notify) && /scheduleAt\(r\.at/.test(notify) && /cancelFullScreenAlarm/.test(notify));
  ck('the alarm clock leaves medicine alarms alone', /!id\.startsWith\('alarm:med-'\)/.test(clock));
  ck('the app marks a dose taken when Done is pressed on its alarm (open or closed), and opens Medicines on a tap', /isMedAlarm\(x\.taskId\)/.test(app) && /isMedAlarm\(a\.taskId\)/.test(app) && /markDose\(meds, d\.day, d\.id, d\.time, 'taken'/.test(app) && /navigate\('Medicines'\)/.test(app));
  ck('the form has no typed times or dates: a clock, a date picker, and an alarm / notification choice', !/Times \(24-hour/.test(screen) && !/placeholder="YYYY-MM-DD"/.test(screen) && /DateTimeField label="Start date" mode="date"/.test(screen) && /TimeSheetLazy/.test(screen) && /Segmented options=\{ALERTS\}/.test(screen));
  ck('marking a dose in the app silences its ringing alarm', /stopAlarmRinging\(doseAlarmPrefix\(id, today, time\)\)/.test(screen));
}
