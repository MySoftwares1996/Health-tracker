import fs from 'node:fs';
import { splitGap, DEAD_GAP_MS, noteReading } from '../../src/logic/stepCounter.js';
import { setDaySteps } from '../../src/logic/stepAlgo.js';

export async function run({ ck, section }) {
  section('Steps: a long silent stretch is shared out by waking hours');
  const at = (d, h, m = 0) => new Date(2026, 9, d, h, m);
  const day = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const sum = (ps) => ps.reduce((n, p) => n + p.steps, 0);
  const one = (ps, when) => ps.length === 1 && ps[0].at.getTime() === when.getTime();
  ck('a short gap keeps the time', one(splitGap(300, at(9, 0, 10), at(8, 23, 55)), at(9, 0, 10)));
  ck('a long gap inside one day keeps the time', one(splitGap(300, at(8, 18), at(8, 9)), at(8, 18)));
  const morning = splitGap(558, at(28, 10, 26), at(27, 23, 30));
  ck('stopped late at night: the morning walk is all today (it used to go on yesterday)', one(morning, at(28, 10, 26)) && morning[0].steps === 558);
  const evening = splitGap(1000, at(28, 10, 30), at(27, 22, 0));
  ck('stopped at 10 pm, opened 10:30 am: shared 1 h to 4.5 h', evening.length === 2 && day(evening[0].at) === day(at(27, 12)) && evening[0].steps === 181 && day(evening[1].at) === day(at(28, 12)) && evening[1].steps === 819 && sum(evening) === 1000);
  const days = splitGap(5000, at(10, 9), at(8, 20));
  ck('a stretch over several days gives each its waking share and adds up', days.length === 3 && sum(days) === 5000 && days[2].at.getTime() === at(10, 9).getTime());
  ck('a stretch all at night goes on the later day', one(splitGap(40, at(9, 5), at(8, 23, 30)), at(9, 5)));
  ck('the gap limit is 20 minutes', DEAD_GAP_MS === 20 * 60 * 1000 && one(splitGap(10, at(9, 0, 10), at(8, 23, 50)), at(9, 0, 10)));
  ck('a bad base time changes nothing', one(splitGap(10, at(9, 7), 'x'), at(9, 7)) && sum(splitGap(0, at(9, 7), at(8, 7))) === 0);

  const kt = fs.readFileSync(new URL('../../modules/native-tools/android/src/main/java/expo/modules/nativetools/TrackerService.kt', import.meta.url), 'utf8');
  ck('the service shares a long gap across midnight the same way', /fun stepGapSplit\(delta: Int, stepAt: Long, aliveAt: Long\)/.test(kt) && /if \(gapFrom > 0L\) stepGapSplit\(delta, stepAt, gapFrom\) else listOf\(Pair\(stepAt, delta\)\)/.test(kt) && /AWAKE_FROM = 6/.test(kt) && /AWAKE_TO = 23/.test(kt) && !/stepCreditTime/.test(kt));
  ck('a whole day after a long stop is not thrown away', /val most = if \(gapFrom > 0L\)/.test(kt) && /delta in 1\.\.most/.test(kt));
  ck('the service keeps a heartbeat and remembers a restart gap', /KEY_ALIVE_AT, System\.currentTimeMillis\(\)\)\.apply\(\)/.test(kt) && /putLong\(KEY_GAP_FROM, lastAlive\)/.test(kt) && /editor\.remove\(KEY_GAP_FROM\)/.test(kt));

  section('Steps: fix a day, diagnostics');
  const steps = { daily: { '2026-10-08': 9000 }, hourly: { '2026-10-08': { 7: 5000, 8: 4000 } } };
  const fixed = setDaySteps(steps, '2026-10-08', '3200');
  ck('a day can be corrected', fixed.daily['2026-10-08'] === 3200 && !fixed.hourly['2026-10-08']);
  ck('hours that still fit are kept', setDaySteps(steps, '2026-10-08', 20000).hourly['2026-10-08'][7] === 5000);
  ck('nothing below zero or absurd', setDaySteps(steps, 'd', -5).daily.d === 0 && setDaySteps(steps, 'd', 'x').daily.d === 0 && setDaySteps(steps, 'd', 9e9).daily.d === 200000);
  ck('the original is not changed', steps.daily['2026-10-08'] === 9000);
  const t0 = new Date(2026, 9, 8, 9, 0);
  const d1 = noteReading(null, t0, 10);
  ck('the first reading has no gap', d1.lastGapMin === 0 && d1.gaps === 0 && d1.lastBanked === 10);
  const d2 = noteReading(d1, new Date(2026, 9, 8, 9, 10), 4);
  ck('a short gap is not counted as long', d2.lastGapMin === 10 && d2.gaps === 0 && d2.longestGapMin === 10);
  const d3 = noteReading(d2, new Date(2026, 9, 8, 15, 10), 300);
  ck('a long gap is counted and remembered', d3.lastGapMin === 360 && d3.gaps === 1 && d3.longestGapMin === 360);
  ck('the longest stretch never shrinks', noteReading(d3, new Date(2026, 9, 8, 15, 20), 0).longestGapMin === 360);
  const kt2 = fs.readFileSync(new URL('../../modules/native-tools/android/src/main/java/expo/modules/nativetools/TrackerService.kt', import.meta.url), 'utf8');
  ck('the service listens again when the sensor goes quiet by day', /private fun watchStepSensor\(\)/.test(kt2) && /SENSOR_SILENT_MS/.test(kt2) && /private fun registerStepListener\(\)/.test(kt2) && /watchStepSensor\(\)\n(\s+SittingAlert\.tick\(this@TrackerService\)[^\n]*\n)?\s+handler\?\.postDelayed\(this, MAINTENANCE_MS\)/.test(kt2) && !/pollSeconds\.toLong\(\) \* 1000L/.test(kt2) && !/pollRunnable = object[\s\S]{0,400}collectSms/.test(kt2));

  section('Steps: ask the sensor for the steps it holds back, before every reading');
  const ktf = fs.readFileSync(new URL('../../modules/native-tools/android/src/main/java/expo/modules/nativetools/TrackerService.kt', import.meta.url), 'utf8');
  const ktm = fs.readFileSync(new URL('../../modules/native-tools/android/src/main/java/expo/modules/nativetools/NativeToolsModule.kt', import.meta.url), 'utf8');
  const sc = fs.readFileSync(new URL('../../src/logic/stepCounter.js', import.meta.url), 'utf8');
  ck('the service flushes the sensor on request (ACTION_FLUSH) and the module offers flushSteps', /ACTION_FLUSH = "mpt\.FLUSH"/.test(ktf) && /ACTION_FLUSH && worker != null[\s\S]{0,300}flush\(stepListener\)/.test(ktf) && /AsyncFunction\("flushSteps"\)/.test(ktm));
  ck('every reading asks for the held-back steps first (a build without the request carries on)', /await freshSteps\(\);/.test(sc) && /if \(!NativeTools\?\.flushSteps\) return;/.test(sc));
  ck('the Steps screen refreshes every 15 seconds', /reconcile\(\); \}, 15000\)/.test(fs.readFileSync(new URL('../../src/logic/screens/Steps.js', import.meta.url), 'utf8')));
}
