import { stepSeries, withSensorDay } from '../../src/logic/stepAlgo.js';
import { compactNumber } from '../../src/logic/storeCore.js';
import { snapshot, drainPendingSteps, collectSteps, bankSteps } from '../../src/logic/stepCounter.js';
import NativeTools, { __set, __setDays } from '../stubs/native-tools.mjs';

export async function run({ ck, section }) {
  section('Step chart value labels');
  ck('small counts stay whole', compactNumber(94) === '94' && compactNumber(0) === '0');
  ck('thousands shortened', compactNumber(8537) === '8.5k' && compactNumber(3000) === '3k' && compactNumber(32809) === '33k');
  ck('millions shortened', compactNumber(1250000) === '1.3M');

  section('Steps: banking deltas while the app was closed');
  __set(5000, 1000000); __setDays({});
  ck('first reading only sets a baseline', await snapshot() === 0);
  __set(5850, 1000000);
  ck('850 steps banked', await snapshot() === 850);
  __set(5850, 1000000);
  ck('no movement banks nothing', await snapshot() === 0);
  await drainPendingSteps();

  section('Steps: reboot handling');
  __set(120, 9999999);
  ck('a reboot banks the 120 steps walked since it, not 0', await snapshot() === 120);
  __set(400, 9999999);
  ck('counting resumes after reboot', await snapshot() === 280);
  await drainPendingSteps();

  section('Steps: glitch rejection');
  __set(400 + 500000, 9999999);
  ck('implausible jump discarded', await snapshot() === 0);
  await drainPendingSteps();

  section('Steps: a clock change is not a reboot');
  __setDays({}); __set(10000, Date.now() - 3600000); await snapshot(); await drainPendingSteps();
  __set(10050, Date.now() - 3600000 - 7200000);      // the clock went back 2 hours: bootAt moved, the counter did not restart
  ck('only the 50 new steps are banked, not the whole counter', await snapshot() === 50);
  __set(10100, Date.now() - 3600000 - 7200000);
  ck('...and the new boot time is kept, so counting carries on', await snapshot() === 50);
  await drainPendingSteps();

  section('Steps: per-day crediting from the service');
  __set(9000, 5000);
  __setDays({ '2026-09-19': 4200, '2026-09-20': 1300 });
  ck('both days banked', await snapshot() === 5500);
  const q = await drainPendingSteps();
  const map = Object.fromEntries(q.map((x) => [x.dayKey, x.steps]));
  ck('19th credited correctly', map['2026-09-19'] === 4200);
  ck('20th credited correctly', map['2026-09-20'] === 1300);
  __setDays({}); __set(9000, 5000);
  ck('no double counting', await snapshot() === 0);

  section('Steps: banked from anywhere, not only the Steps screen');
  __setDays({}); __set(9000, 5000); await snapshot(); await drainPendingSteps();
  __set(9300, 5000);
  const [a, b] = await Promise.all([collectSteps(), collectSteps()]);
  const got = [...a, ...b].reduce((s, x) => s + x.steps, 0);
  ck('two overlapping collections bank 300 steps once, not twice', got === 300, `banked ${got}`);
  const db = { steps: { goal: 8000, daily: { '2026-10-03': 100 }, hourly: {} } };
  const next = bankSteps(db, [{ dayKey: '2026-10-03', steps: 300, hour: 9 }]);
  ck('collected steps land on the day and hour', next.steps.daily['2026-10-03'] === 400 && next.steps.hourly['2026-10-03'][9] === 300 && next.steps.goal === 8000);
  ck('nothing collected leaves the store untouched', bankSteps(db, []) === db);
}

import { StepDetector } from '../../src/logic/stepAlgo.js';

/** A synthetic phone in a pocket at 50 Hz: still at 1 g, with a short jolt for each heel strike. */
function feed() {
  let n = 0; let ts = 0;
  const det = new StepDetector({ onStep: (k) => { n += k; } });
  const sample = (z) => { det.push({ x: 0, y: 0, z }, ts); ts += 20; };
  const quiet = (ms) => { for (let t = 0; t < ms; t += 20) sample(1); };
  const strike = () => { sample(1.9); sample(2.2); sample(1.6); };
  return { quiet, strike, steps: () => n };
}

export async function runExtra({ ck, section }) {
  section('Steps: motion fallback counts a walk, and only a walk');
  let f = feed();
  f.quiet(3000);
  for (let i = 0; i < 20; i++) { f.strike(); f.quiet(490); }      // ~1.8 steps a second
  // It needed 10 steps inside 2.5 s (a sprint), so an ordinary walk counted nothing at all.
  ck('an ordinary walk is counted, the first ten retroactively', f.steps() === 20, f.steps());
  f.quiet(10000);
  const before = f.steps();
  for (let i = 0; i < 6; i++) { f.strike(); f.quiet(2940); }       // a jolt every 3 s: the phone on a desk
  // Once a walk had been seen nothing ever ended it, so every later jolt counted.
  ck('after a pause, scattered jolts are not steps', f.steps() === before, f.steps() - before);
  for (let i = 0; i < 12; i++) { f.strike(); f.quiet(990); }       // a slow walk, about one step a second
  ck('a new walk after the pause is counted again', f.steps() === before + 12, f.steps() - before);

  f = feed();
  f.quiet(3000);
  for (let i = 0; i < 9; i++) { f.strike(); f.quiet(490); }
  ck('fewer steps than the rhythm check needs are not credited', f.steps() === 0, f.steps());

  section('Steps chart');
  const now = new Date(2026, 9, 5, 18, 0);            // Monday 5 Oct 2026
  const daily = { '2026-10-05': 3000, '2026-10-04': 8000, '2026-09-30': 5000, '2026-09-01': 1000 };
  const wk = stepSeries(daily, 'week', now, 450);
  ck("today's bar includes the steps not saved yet, like the ring", wk.pts[6] === 3450, wk.pts.join());
  ck('7 bars ending today, labelled by weekday', wk.pts.length === 7 && wk.labels[6] === 'M' && wk.labels[5] === 'S');
  ck('average is over days with steps', wk.total === 16450 && wk.avg === Math.round(16450 / 3) && wk.best === 8000);
  ck('30 days reach back to 6 Sep, not 1 Sep', stepSeries(daily, 'month', now).total === 16000);
  const yr = stepSeries(daily, 'year', now, 450);
  ck('the year view sums by month and adds the unsaved steps to this month', yr.pts[11] === 11450 && yr.pts[10] === 6000 && yr.pts.length === 12, yr.pts.slice(-2).join());

  const sd = withSensorDay({ daily: { '2026-10-05': 100 }, hourly: { '2026-10-05': { 7: 100 } }, goal: 9000 }, '2026-10-05', 2600, { 7: 600, 9: 2000 });
  ck("the sensor's day total and its hours both land, other settings kept", sd.daily['2026-10-05'] === 2600 && sd.hourly['2026-10-05'][7] === 600 && sd.hourly['2026-10-05'][9] === 2000 && sd.goal === 9000);
  const nh = withSensorDay({ daily: {}, hourly: { '2026-10-05': { 8: 300 } } }, '2026-10-05', 900, {});
  ck('when the hours could not be read, the saved hours stay', nh.daily['2026-10-05'] === 900 && nh.hourly['2026-10-05'][8] === 300);
}

