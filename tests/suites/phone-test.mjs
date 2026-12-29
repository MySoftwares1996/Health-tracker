/** Faults found by the first complete test on a virtual phone: double taps, snoozed medicines, idle step saves, the lock without a phone lock. */
import { readFileSync } from 'node:fs';
import { makeCalm, CALM_MS } from '../../src/logic/calmTap.js';
import { staleSnoozes } from '../../src/services/reminders.js';

const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  section('Two quick taps');
  let now = 10000;
  const calm = makeCalm(() => now);
  ck('the first tap counts, the second quick one does not', calm('Taken') && !calm('Taken'));
  now += CALM_MS - 1; ck('still inside the pause: ignored', !calm('Taken'));
  now += 2; ck('after the pause it counts again', calm('Taken'));
  ck('another button right away counts', calm('Skip'));
  now -= 3600000; ck('a clock set back does not block the button', calm('Skip'));
  ck('the drink buttons may be tapped in a row', (read('src/app/(tabs)/index.js') + read('src/app/(tabs)/water.js')).match(/<Btn[^>]* repeat /g).length === 3);

  section('Snoozed medicine alarms');
  const meds = { items: [{ id: 'a', active: true }, { id: 'b', active: true }, { id: 'c', active: false }], log: { '2026-12-29': { a: { '08:00': { status: 'taken' } } } } };
  const z = (id, med, time) => ({ id, med, day: '2026-12-29', time });
  ck('marked, paused and deleted medicines stop; an open dose still rings', JSON.stringify(staleSnoozes([z('1', 'a', '08:00'), z('2', 'a', '20:00'), z('3', 'b', '08:00'), z('4', 'c', '08:00'), z('5', 'gone', '08:00')], meds)) === '["1","4","5"]');
  ck('no medicines at all is fine', staleSnoozes([], undefined).length === 0);
  const svc = read('modules/alarm-tone/android/src/main/java/expo/modules/alarmtone/AlarmService.kt');
  ck('an alarm that comes while one rings waits its turn', /waiting\.removeAt\(0\)/.test(svc) && /queueUp\(next\)/.test(svc));
  ck('each snoozed dose has its own id', /AlarmStore\.snoozeId\(item\)/.test(svc));

  section('Sitting still and locked');
  ck('an unchanged step total is not saved again', /kept\.total === total\) return/.test(read('src/services/steps.js')));
  ck('a phone without a screen lock does not shut the owner out', /not_enrolled/.test(read('src/services/appLock.js')));
}
