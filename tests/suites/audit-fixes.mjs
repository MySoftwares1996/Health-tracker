/** The fixes from the audit: body limits, save failures, the error filter, medicine limits, and the privacy of the guard rails. */
import { plausibleHeight, plausibleWeight, canTypeHeight, canTypeWeight, MAX_WATER_GOAL_ML } from '../../src/logic/bodyLimits.js';
import { recommendGoals } from '../../src/logic/dailyGoals.js';
import { stepsToKm, stepsToKcal } from '../../src/logic/stepAlgo.js';
import { createSaver } from '../../src/logic/storeCore.js';
import { isNoise } from '../../src/logic/errorLogCore.js';
import { makeMedicine } from '../../src/logic/medicineCore.js';
import { suggestions, putDay, withDefaults } from '../../src/logic/screenTimeCore.js';

export async function run({ ck, section }) {
  section('Height and weight limits');
  ck('believable numbers pass, absurd ones are unknown', plausibleHeight(170) === 170 && plausibleHeight(17000) === null && plausibleHeight(10) === null && plausibleWeight(70) === 70 && plausibleWeight(7000) === null && plausibleWeight('x') === null && plausibleWeight(0) === null);
  ck('typing cannot go above the top limit but can pass through small numbers', canTypeHeight('1') && canTypeHeight('170') && !canTypeHeight('1700') && canTypeWeight('7') && !canTypeWeight('7000') && canTypeHeight(''));
  const base = (h, w) => ({ profile: { dob: '1990-01-01', gender: 'male' }, steps: { heightCm: h, weightKg: w }, water: {}, healthMeasures: {} });
  const now = new Date(2026, 11, 24);
  ck('a weight of 7000 kg no longer makes a 210,000 ml water goal', (recommendGoals(base(170, 7000), now).water?.goalMl || 0) <= MAX_WATER_GOAL_ML);
  ck('a weight of 7000 kg is treated as not entered, and a sane one still works', recommendGoals(base(170, 7000), now).missing.includes('weight') && recommendGoals(base(170, 70), now).water.goalMl === 2500);
  ck('a very heavy but possible weight never asks for more than the cap', recommendGoals({ ...base(170, 300), healthMeasures: { me: { activity: 'high', climate: 'hot' } } }, now).water.goalMl <= MAX_WATER_GOAL_ML);
  ck('distance and calories ignore an absurd height or weight', stepsToKm(10000, 17000) === stepsToKm(10000, 170) && stepsToKcal(1000, 7000) === stepsToKcal(1000, 70));

  section('A failed save is reported and a later one clears it');
  let fail = true; const events = [];
  const saver = createSaver({ write: async () => { if (fail) throw new Error('disk full'); }, onError: (e) => events.push('error:' + e.message), onSaved: () => events.push('saved') });
  const dbA = { profile: { displayName: 'A' }, steps: { daily: {} }, water: { log: {} } };
  await saver.save(dbA);
  ck('the failure is reported', events.join() === 'error:disk full');
  fail = false;
  await saver.save(dbA);
  ck('the same data is written again on the next save, and success is reported', events.join() === 'error:disk full,saved');
  let blocked = true; const quiet = createSaver({ isBlocked: () => blocked, write: async () => events.push('wrote') });
  const n = events.length; await quiet.save(dbA);
  ck('while data is blocked nothing is written', events.length === n);

  section('The error filter');
  ck('a missing connection is noise', isNoise(new Error('Network request failed')) && isNoise({ code: 'ERR_NETWORK' }));
  ck('a programming error is no longer hidden from the log', !isNoise(new Error("Cannot read properties of undefined (reading 'x')")) && !isNoise(new TypeError('undefined is not a function')) && !isNoise(new Error('null is not an object')));
  ck('a missing native feature is still noise', isNoise(new Error('Native module not available')));

  section('Medicine limits');
  const med = (x) => makeMedicine({ name: 'X', times: ['08:00'], startDate: '2026-12-24', ...x });
  ck('stock up to 10,000 is fine, more is refused', !med({ stock: 10000 }).error && !!med({ stock: 10001 }).error);
  ck('per dose up to 20 is fine, more is refused', !med({ perDose: 20 }).error && !!med({ perDose: 21 }).error && !!med({ perDose: 0 }).error);

  section('Screen time labels');
  let st = withDefaults({});
  const dayKeys = [];
  for (let i = 1; i <= 3; i++) { const d = new Date(2026, 11, 24 - i); const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; dayKeys.push(key); st = putDay(st, key, { screenMs: 6 * 3600000, pickups: 10, apps: [{ pkg: 'a.b', label: 'BigApp', ms: 3 * 3600000 }], hours: {} }, new Date(2026, 11, 24)); }
  const tip = suggestions(st, new Date(2026, 11, 24), 5).find((x) => x.id === 'topapp');
  ck('the "one app takes most of your time" tip says how many days it covers', !tip || /over the last 3 days/.test(tip.stat));
}
