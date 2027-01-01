/** The app's JavaScript calls native functions by name. This checks that every name it calls exists in the Kotlin code (the Kotlin itself compiles only in the APK build). */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const root = new URL('../../', import.meta.url).pathname;
const read = (f) => readFileSync(path.join(root, f), 'utf8');
const kt = (dir) => readdirSync(path.join(root, dir, 'android/src/main/java'), { recursive: true }).filter((f) => f.endsWith('.kt')).map((f) => readFileSync(path.join(root, dir, 'android/src/main/java', f), 'utf8')).join('\n');
const defined = (src) => new Set([...src.matchAll(/(?:Async)?Function\("(\w+)"\)/g)].map((m) => m[1]));
const called = (src, obj) => new Set([...src.matchAll(new RegExp(`\\b${obj}\\.(\\w+)\\(`, 'g'))].map((m) => m[1]));

export async function run({ ck, section }) {
  section('Native names the app calls');
  const alarm = defined(kt('modules/alarm-tone'));
  const toneJs = read('src/services/alarmTone.js');
  const used = new Set([...called(toneJs, 'm'), ...called(toneJs, 'Tone')]);
  const missingAlarm = [...used].filter((n) => !alarm.has(n));
  ck('every alarm function the app calls exists in the alarm module', missingAlarm.length === 0 && used.size > 15, missingAlarm.join(', '));

  const folder = defined(kt('modules/folder-backup'));
  const missingFolder = [...called(read('src/services/backup.js'), 'Native')].filter((n) => !folder.has(n));
  ck('every folder-backup function the app calls exists in the folder module', missingFolder.length === 0, missingFolder.join(', '));

  const svc = kt('modules/alarm-tone');
  ck('the alarm service handles every button the alarm screen can send', ['ACTION_DONE', 'ACTION_SNOOZE', 'ACTION_DRANK', 'ACTION_QUIET', 'ACTION_TAKEN', 'ACTION_SKIP'].every((a) => new RegExp(`${a}\\s*(,|->)`).test(svc) || new RegExp(`${a} ->`).test(svc)));
  ck('the manifest declares the alarm service, activity and receivers', (() => { const m = read('modules/alarm-tone/android/src/main/AndroidManifest.xml'); return ['AlarmService', 'AlarmActivity', 'AlarmReceiver', 'BootReceiver'].every((n) => m.includes(n)); })());
  ck('a booked medicine dose carries what the answer needs (medicine, day, time)', /med: n\.med, day: n\.day, time: n\.time/.test(read('src/services/reminders.js')) && /optString\("med"\)/.test(svc));
}
