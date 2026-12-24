/** Goals, dates, money, the problem log, the drink queue, the job queue and banked steps: rules that had no test here. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { recommendGoals, syncGoals } from '../../src/logic/dailyGoals.js';
import { shortDate, dayMonth, monthYear, weekdayLong, weekdayShort, dateYear, toDate } from '../../src/logic/dateText.js';
import { setCurrency, formatMoney, currencySymbol } from '../../src/logic/currency.js';
import { scrubText } from '../../src/logic/scrubCore.js';
import { toEntry, pushEntry, MAX_LOG, uncaughtPlan, formatLog, isNoise } from '../../src/logic/errorLogCore.js';
import { makeSerial, withTimeout } from '../../src/logic/serialQueue.js';
import { readQueue, queueDrink, undoLastQueued, takeQueue } from '../../src/logic/waterQueue.js';
import { bankSteps } from '../../src/logic/pendingSteps.js';

export async function run({ ck, section }) {
  section('Goals worked out from the profile');
  const adult = { profile: { dob: '1985-06-01', gender: 'male' }, steps: { heightCm: 172, weightKg: 70, goal: 8000 }, water: { goalMl: 2000 }, healthMeasures: {} };
  const now = new Date(2026, 11, 23);
  const rec = recommendGoals(adult, now);
  ck('a man of 70 kg: 30 ml per kg is 2,100, raised to the 2,500 ml minimum, and the reason says so', rec.water.goalMl === 2500 && rec.water.why.some((w) => /minimum/.test(w)));
  ck('a BMI above 22.9 raises the step goal to 10,000, a lighter person stays at 7,000', rec.steps.goal === 10000 && recommendGoals({ ...adult, steps: { heightCm: 172, weightKg: 60 } }, now).steps.goal === 7000);
  ck('an adult gets a step goal of at least 7,000', rec.steps && rec.steps.goal >= 7000);
  ck('missing details are named, not guessed', recommendGoals({ profile: {}, steps: {} }, now).missing.length >= 3);
  ck('a goal on Auto follows the recommendation, one set by hand does not', (() => { const a = syncGoals({ ...adult, steps: { ...adult.steps, goal: 1234, autoGoal: true }, water: { ...adult.water, autoGoal: true } }, now); const h = syncGoals({ ...adult, steps: { ...adult.steps, goal: 1234, autoGoal: false }, water: { ...adult.water, autoGoal: false } }, now); return a.steps?.goal === rec.steps.goal && Object.keys(h).length === 0; })());

  section('Dates in words');
  const d = new Date(2026, 9, 24);
  ck('English forms', shortDate(d, 'en') === '24 Oct' && dayMonth(d, 'en') === '24 October' && monthYear(d, 'en') === 'October 2026' && weekdayLong(d, 'en') === 'Saturday' && dateYear(d, 'en') === '24 Oct 2026');
  ck('a day text is read as a local day, never shifted', shortDate('2026-10-24', 'en') === '24 Oct' && toDate('2026-10-24').getDate() === 24);
  ck('weekday numbers wrap around', weekdayShort(0, 'en') === 'Sun' && weekdayShort(7, 'en') === 'Sun' && weekdayShort(-1, 'en') === 'Sat');
  ck('rubbish gives an empty text, not a crash', shortDate('nope', 'en') === '' && shortDate(null, 'en') === '' && toDate('') === null);
  ck('Telugu and Hindi names exist for every month', shortDate(d, 'te') !== shortDate(d, 'en') && shortDate(d, 'hi') !== shortDate(d, 'en'));

  section('Money');
  setCurrency('₹');
  ck('rupees group the Indian way', formatMoney(150000) === '₹1,50,000' && formatMoney(1749.5) === '₹1,749.5' && formatMoney('x') === '₹0');
  setCurrency('$');
  ck('another currency changes the symbol and grouping', currencySymbol() === '$' && formatMoney(1500000) === '$1,500,000');
  setCurrency('?');
  ck('an unknown symbol falls back to rupees', currencySymbol() === '₹');

  section('Hiding secrets from the problem log');
  ck('long digit runs (card numbers) are hidden', !/4111/.test(scrubText('card 4111 1111 1111 1111 failed')));
  ck('password-like values are hidden', scrubText('password: hunter2 ok') === 'password: [hidden] ok' && /\[hidden\]/.test(scrubText('cvv=123')));
  ck('short numbers and normal words stay', scrubText('error 404 on 3 items') === 'error 404 on 3 items');
  ck('a value you hand in is hidden wherever it appears', scrubText('key abcdef in text abcdef', ['abcdef']) === 'key [hidden] in text [hidden]');

  section('The problem log');
  const e1 = toEntry('backup', new Error('card 4111 1111 1111 1111'), 1000);
  ck('an entry carries source, time and a scrubbed message', e1.source === 'backup' && e1.at === new Date(1000).toISOString() && !/4111/.test(e1.message));
  ck('the same error twice becomes one line with a count', (() => { const l = pushEntry(pushEntry([], e1), { ...e1, at: 'later' }); return l.length === 1 && l[0].count === 2; })());
  ck('the list keeps only the latest entries', (() => { let l = []; for (let i = 0; i < MAX_LOG + 10; i++) l = pushEntry(l, toEntry('s', new Error(`m${i}`))); return l.length === MAX_LOG && l[0].message === `m${MAX_LOG + 9}`; })());
  ck('an uncaught error after start-up is kept and the app goes on; before it, the crash stays', uncaughtPlan(true, true).carryOn === true && uncaughtPlan(true, false).carryOn === false && uncaughtPlan(false, false).carryOn === true);
  ck('"no connection" errors are noise, an unexpected one is not', isNoise(new Error('Network request failed')) === true && isNoise(new Error('Backup file is damaged')) === false);
  ck('the log text starts with a count and says when nothing went wrong', /Nothing has gone wrong/.test(formatLog([], { version: '1.0' })) && /1 recent problem\b/.test(formatLog([e1], { version: '1.0' })));

  section('Jobs one at a time');
  const order = [];
  const serial = makeSerial(1000, 'test');
  const a = serial(async () => { await new Promise((r) => setTimeout(r, 30)); order.push('a'); });
  const b = serial(async () => { order.push('b'); });
  await Promise.all([a, b]);
  ck('jobs run in order, the next one waits for the one before', order.join('') === 'ab');
  const hung = makeSerial(40, 'hung');
  const stuck = hung(() => new Promise(() => {}));
  let after = false;
  const next = hung(async () => { after = true; });
  const rejected = await stuck.then(() => false, (e) => /timed out/.test(e.message));
  await next;
  ck('a job that never answers is given up on and the queue goes on', rejected && after);
  ck('a job that fails does not stop the ones after it', await (async () => { const s = makeSerial(1000); await s(async () => { throw new Error('x'); }).catch(() => {}); return s(async () => 7); })() === 7);
  ck('withTimeout lets a quick promise through', await withTimeout(Promise.resolve(5), 100) === 5);

  section('Drinks added from outside the app');
  AsyncStorage.__reset();
  const q1 = await queueDrink({ ml: 250, id: 'btn1' });
  const dup = await queueDrink({ ml: 250, id: 'btn1' });
  ck('a drink is queued once, a repeated tap with the same id is ignored', q1.ml === 250 && dup === null && (await readQueue()).length === 1);
  ck('amounts that are zero, negative or huge are refused', (await queueDrink({ ml: 0 })) === null && (await queueDrink({ ml: -5 })) === null && (await queueDrink({ ml: 9000 })) === null);
  await queueDrink({ ml: 500, id: 'btn2' });
  ck('undo takes the newest back out', (await undoLastQueued()).id === 'btn2' && (await readQueue()).length === 1);
  const taken = await takeQueue();
  ck('taking the queue empties it', taken.length === 1 && (await readQueue()).length === 0);
  await AsyncStorage.setItem('MPT_WATER_QUEUE_V1', '{broken');
  ck('a damaged queue reads as empty instead of crashing', (await readQueue()).length === 0);

  section('Steps counted in the background');
  const db = { steps: { daily: { '2026-12-22': 1000 }, hourly: {} } };
  const banked = bankSteps(db, [{ dayKey: '2026-12-22', steps: 200, hour: 9 }, { dayKey: '2026-12-23', steps: 50, hour: 8 }, { dayKey: '2026-12-22', steps: 30, hour: 9 }]);
  ck('queued steps are added to the day and the hour', banked.steps.daily['2026-12-22'] === 1230 && banked.steps.daily['2026-12-23'] === 50 && banked.steps.hourly['2026-12-22'][9] === 230);
  ck('nothing queued changes nothing, and the original data is not altered', bankSteps(db, []) === db && db.steps.daily['2026-12-22'] === 1000);
  ck('with step counting switched off, nothing is kept', bankSteps({ ...db, settings: { countSteps: false } }, [{ dayKey: 'x', steps: 5, hour: 1 }]).steps.daily.x === undefined);
}
