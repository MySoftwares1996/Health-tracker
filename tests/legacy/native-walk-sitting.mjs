/**
 * Sitting alert + walking-reminder ringing: structure checks of the Kotlin (it cannot be compiled here) and unit tests of the JS
 * bridge helper. Not registered in tests/run.mjs on purpose; run with `node tests/one.mjs suites/native-walk-sitting.mjs`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { normalizeSittingConfig, setSittingAlert, getSittingState } from '../../src/logic/tracker.js';

const KT = path.resolve('modules/native-tools/android/src/main/java/expo/modules/nativetools');
const rd = (f) => fs.readFileSync(path.join(KT, f), 'utf8');

export async function run({ ck, section }) {
  const sit = rd('SittingAlert.kt'), actions = rd('AlarmActions.kt'), ringing = rd('AlarmRingingActivity.kt');
  const service = rd('AlarmRingService.kt'), tracker = rd('TrackerService.kt'), mod = rd('NativeToolsModule.kt');
  const actionAct = rd('AlarmActionActivity.kt');
  const bridge = fs.readFileSync(path.resolve('modules/native-tools/index.js'), 'utf8');

  section('Sitting alert: module and service wiring');
  ck('module exposes setSittingAlert and getSittingState', /AsyncFunction\("setSittingAlert"\)/.test(mod) && /AsyncFunction\("getSittingState"\)/.test(mod));
  ck('index.js bridges both', /setSittingAlert:/.test(bridge) && /getSittingState:/.test(bridge));
  ck('step event feeds onSteps', /SittingAlert\.onSteps\(this@TrackerService, delta, stepAt\)/.test(tracker));
  ck('2-minute heartbeat runs tick', /watchStepSensor\(\)\s*\n\s*SittingAlert\.tick\(this@TrackerService\)/.test(tracker));
  ck('observing starts with the service', /SittingAlert\.observeNow\(this\)/.test(tracker));
  ck('no wake lock added', !/WakeLock|newWakeLock/.test(sit));
  ck('no step sensor: configure returns false, state says unavailable', /if \(!hasStepSensor\(ctx\)\) return false/.test(sit) && /put\("available", false\)/.test(sit));

  section('Sitting alert: pref keys');
  for (const k of ['cfg', 'last_walk_at', 'burst_at', 'burst_steps', 'observe_since', 'skipped_until', 'snooze_until', 'last_fire_at', 'episode_fires', 'fired_day', 'fired_today']) {
    ck('pref key ' + k, new RegExp(`"${k}"`).test(sit));
  }
  ck('state JSON fields', ['lastStepAt', 'nextCheckAt', 'skippedUntil', 'firedToday'].every((f) => sit.includes(`put("${f}"`)));

  section('Sitting alert: firing guards (in shouldFire)');
  const fire = (sit.match(/fun shouldFire[\s\S]*?\n  }\n/) || [''])[0];
  ck('shouldFire found', fire.length > 100);
  ck('needs enabled', /if \(!cfg\.enabled\) return false/.test(fire));
  ck('inside the active window', /!inWindow\(minute, cfg\.fromMin, cfg\.toMin\)/.test(fire));
  ck('only on enabled days', /!cfg\.days\.contains\(windowDow\)/.test(fire));
  ck('not in quiet hours', /inQuiet\(minute, cfg\.quietFrom, cfg\.quietTo\)/.test(fire));
  ck('not before skippedUntil / snooze', /now < st\.skippedUntil \|\| now < st\.snoozeUntil/.test(fire));
  ck('idle for afterMin since last walk, observe start and window start', /now - idleSince\(st\.lastWalkAt, st\.observeSince, windowStart\) < cfg\.afterMin \* 60_000L/.test(fire));
  ck('repeat rules', /cfg\.repeatEveryMin <= 0 \|\| st\.episodeFires > cfg\.maxRepeats/.test(fire) && /now - st\.lastFireAt < cfg\.repeatEveryMin \* 60_000L/.test(fire));
  ck('daily safety cap', /firedToday >= MAX_PER_DAY/.test(fire));
  ck('walk = 20 steps in 60 s', /WALK_STEPS = 20/.test(sit) && /WALK_WINDOW_MS = 60_000L/.test(sit) && /stepsInWindow >= WALK_STEPS/.test(sit));
  ck('no firing without the activity permission', /!hasActivityPermission\(ctx\)/.test(sit));
  ck('pure functions avoid Android types', !/Context|SharedPreferences/.test((sit.match(/\/\* -+ pure decisions -+ \*\/[\s\S]*?\/\* -+ settings and state/) || [''])[0]));

  section('Sitting alert: firing');
  ck('alarm mode books a walk:sit- full-screen alarm with ~p1~s<snooze>', /AlarmStore\.schedule\(ctx, "walk:sit-\$now~p1~s\$\{cfg\.snoozeMin\}"/.test(sit));
  ck('notification mode id ends ~n and has two buttons', /"walk:sit-\$now~p1~s\$\{cfg\.snoozeMin\}~n"/.test(sit) && /"I am up"/.test(sit) && /"Skip until tomorrow"/.test(sit));
  ck('skip = next local midnight', /fun nextMidnight/.test(sit) && /KEY_SKIPPED_UNTIL, nextMidnight/.test(sit));
  ck('notification action does not stop other rings', /isNoticeId\(taskId\)\) AlarmRingService\.stopMatching/.test(actionAct));

  section('Ringing screen');
  const tints = { alarm: '#EAE3FF', todo: '#FFEBCB', med: '#DDF6EE', water: '#DCEBFF', note: '#FFF2C9', walk: '#E4F0FF', milk: '#FFF6E8' };
  ck('tintFor has every tool tint', Object.values(tints).every((c) => actions.includes(`"${c}"`)) && /fun tintFor/.test(actions));
  ck('ringing screen uses tintFor and keeps the priority badge', /AlarmActions\.tintFor\(taskId\)/.test(ringing) && /"LOW PRIORITY"/.test(ringing) && /"HIGH PRIORITY"/.test(ringing) && /"CRITICAL"/.test(ringing));
  ck('symbolFor still used', /AlarmActions\.symbolFor\(taskId, title\)/.test(ringing));
  ck('walk buttons', ['"I am up"', '"I walked"', '"Skip until tomorrow"', "\"Skip today's reminder\"", '"Open app"'].every((l) => ringing.includes(l)));
  ck('snooze label from ~s', /w\("Snooze \{n\} minutes", "n" to snoozeMinutesOf\(taskId\)\)/.test(ringing));
  ck('walk handled natively in AlarmActions.handle', /startsWith\("walk:"\)\) return handleWalk/.test(actions));
  ck('walk handling covers sit and timed ids', /startsWith\("walk:sit-"\)/.test(actions) && /walk:\$reminderId:snz\$at/.test(actions) && /SKIP/.test(actions));
  ck('Done on sitting resets the clock, Skip holds it', /"DONE" -> SittingAlert\.markWalked/.test(actions) && /"SKIP" -> SittingAlert\.skipToday/.test(actions));
  ck('ring service: walk is not a clock alarm', /clockAlarm = taskId\.startsWith\("alarm:"\) && !taskId\.startsWith\("alarm:med-"\)/.test(service) && /isWalk = taskId\.startsWith\("walk:"\)/.test(service));
  ck('ring service: walk ringtone token', /walkSound/.test(service));
  ck('notification buttons relabelled for walk', /walkDoneLabel/.test(service) && /"SKIP", 29/.test(service));
  ck('receiver does not special-case walk:', !/startsWith\("walk:"\)/.test(rd('AlarmReceiver.kt')));

  section('normalizeSittingConfig');
  const d = normalizeSittingConfig(undefined);
  ck('defaults', d.enabled === false && d.afterMin === 60 && d.fromMin === 540 && d.toMin === 1080 && d.mode === 'alarm' && d.snoozeMin === 10 && d.quiet === null);
  ck('default days Mon-Fri', JSON.stringify(d.days) === '[1,2,3,4,5]');
  ck('afterMin allowed values', [30, 45, 60, 90].every((n) => normalizeSittingConfig({ afterMin: n }).afterMin === n));
  ck('afterMin invalid -> 60', normalizeSittingConfig({ afterMin: 50 }).afterMin === 60 && normalizeSittingConfig({ afterMin: 'x' }).afterMin === 60);
  ck('times clamped', normalizeSittingConfig({ fromMin: -5, toMin: 5000 }).fromMin === 0 && normalizeSittingConfig({ fromMin: -5, toMin: 5000 }).toMin === 1439);
  ck('days filtered/deduped/sorted', JSON.stringify(normalizeSittingConfig({ days: [6, 0, 6, 9, -1, 'a', 3] }).days) === '[0,3,6]');
  ck('all-bad days -> Mon-Fri', JSON.stringify(normalizeSittingConfig({ days: [9, 10] }).days) === '[1,2,3,4,5]');
  ck('repeats clamped', normalizeSittingConfig({ maxRepeats: 99 }).maxRepeats === 5 && normalizeSittingConfig({ maxRepeats: -2 }).maxRepeats === 0 && normalizeSittingConfig({ repeatEveryMin: -1 }).repeatEveryMin === 0);
  ck('mode', normalizeSittingConfig({ mode: 'notification' }).mode === 'notification' && normalizeSittingConfig({ mode: 'zzz' }).mode === 'alarm');
  ck('snooze clamped', normalizeSittingConfig({ snoozeMin: 1 }).snoozeMin === 5 && normalizeSittingConfig({ snoozeMin: 500 }).snoozeMin === 60);
  const t = normalizeSittingConfig({ title: '  ' + 'a'.repeat(200) + '  ', body: 'b'.repeat(500) });
  ck('text trimmed and capped', t.title.length === 80 && t.body.length === 200 && normalizeSittingConfig({ title: 5 }).title === '');
  ck('quiet kept or null', JSON.stringify(normalizeSittingConfig({ quiet: { fromMin: 1320, toMin: 420 } }).quiet) === '{"fromMin":1320,"toMin":420}' && normalizeSittingConfig({ quiet: { fromMin: 'x' } }).quiet === null && normalizeSittingConfig({ quiet: 3 }).quiet === null);
  ck('enabled only when true', normalizeSittingConfig({ enabled: 'yes' }).enabled === false && normalizeSittingConfig({ enabled: true }).enabled === true);
  ck('idempotent', JSON.stringify(normalizeSittingConfig(normalizeSittingConfig({ afterMin: 45, days: [2], quiet: { fromMin: 1, toMin: 2 } }))) === JSON.stringify(normalizeSittingConfig({ afterMin: 45, days: [2], quiet: { fromMin: 1, toMin: 2 } })));

  section('Bridge without the native module');
  ck('setSittingAlert -> false', (await setSittingAlert({ enabled: true })) === false);
  ck('getSittingState -> null', (await getSittingState()) === null);
}
