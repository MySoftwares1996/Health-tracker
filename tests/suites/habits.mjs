import { makeHabit, makePlace, mark, statusOn, streak, bestStreak, lastDays, pruneLog, todaySummary, regionsFor, placeAlert, cooledDown, alertsFor, dayKey, MIN_RADIUS, MAX_PLACES, LOG_DAYS } from '../../src/logic/habitCore.js';

const K = (y, m, d) => dayKey(new Date(y, m - 1, d));
const T = K(2026, 10, 10);

export async function run({ ck, section }) {
  section('Habits: creating');
  ck('a habit needs a name', !!makeHabit({ name: '  ' }).error && !!makeHabit({}).error);
  const h = makeHabit({ name: ' Smoking ', kind: 'quit' }).habit;
  ck('a quit habit is cleaned and has an id', h.name === 'Smoking' && h.kind === 'quit' && h.id.startsWith('h') && h.icon === '🚭');
  ck('build is kept, anything else is quit', makeHabit({ name: 'Walk', kind: 'build' }).habit.kind === 'build' && makeHabit({ name: 'x', kind: 'zzz' }).habit.kind === 'quit');
  ck('a very long name is refused', !!makeHabit({ name: 'x'.repeat(41) }).error);
  const good = { habitId: h.id, label: 'Tea shop', lat: 17.38, lng: 78.48, radius: 50, message: '' };
  const pl = makePlace(good).place;
  ck('a place keeps its label and location', pl.label === 'Tea shop' && pl.lat === 17.38 && pl.enabled === true);
  ck('a radius too small to measure is raised to the minimum', pl.radius === MIN_RADIUS && makePlace({ ...good, radius: 250 }).place.radius === 250);
  ck('a place needs a habit, a name and a real location', !!makePlace({ ...good, habitId: '' }).error && !!makePlace({ ...good, label: '' }).error && !!makePlace({ ...good, lat: 'x' }).error && !!makePlace({ ...good, lat: 0, lng: 0 }).error && !!makePlace({ ...good, lat: 95 }).error);

  section('Habits: the daily check-in and streaks');
  let log = {};
  log = mark(log, 'a', K(2026, 10, 9), 'ok');
  ck('marking a day sets it', statusOn(log, 'a', K(2026, 10, 9)) === 'ok');
  ck('marking the same again clears it', Object.keys(mark(log, 'a', K(2026, 10, 9), 'ok')).length === 0);
  ck('marking the other status replaces it', statusOn(mark(log, 'a', K(2026, 10, 9), 'slip'), 'a', K(2026, 10, 9)) === 'slip');
  ck('habits do not touch each other', statusOn(mark(log, 'b', K(2026, 10, 9), 'slip'), 'a', K(2026, 10, 9)) === 'ok');
  let run = {};
  for (const d of [6, 7, 8, 9]) run = mark(run, 'a', K(2026, 10, d), 'ok');
  ck('four days up to yesterday is a streak of 4 while today is still open', streak('a', run, T) === 4);
  ck('...and 5 once today is marked too', streak('a', mark(run, 'a', T, 'ok'), T) === 5);
  ck('a slip today ends it', streak('a', mark(run, 'a', T, 'slip'), T) === 0);
  ck('a missed day ends it', streak('a', mark(mark(run, 'a', K(2026, 10, 7), 'ok'), 'a', K(2026, 10, 8), 'ok'), K(2026, 10, 12)) === 0);
  ck('a streak crosses the month end', streak('a', mark(mark(mark({}, 'a', K(2026, 9, 29), 'ok'), 'a', K(2026, 9, 30), 'ok'), 'a', K(2026, 10, 1), 'ok'), K(2026, 10, 1)) === 3);
  let two = run; for (const d of [1, 2, 3]) two = mark(two, 'a', K(2026, 10, d), 'ok');
  ck('the best streak is the longest run, not the current one', bestStreak('a', two) === 4 && bestStreak('a', mark(two, 'a', K(2026, 10, 5), 'ok')) === 5 && bestStreak('a', mark(mark(two, 'a', K(2026, 10, 5), 'ok'), 'a', K(2026, 10, 4), 'ok')) === 9);
  ck('no marks, no streak', streak('a', {}, T) === 0 && bestStreak('a', {}) === 0);
  const week = lastDays('a', mark(run, 'a', T, 'slip'), T, 7);
  ck('the last 7 days, oldest first, today last', week.length === 7 && week[6].key === T && week[6].status === 'slip' && week[5].status === 'ok' && week[0].status === null);
  const habits = [{ id: 'a' }];
  const pr = pruneLog({ [K(2020, 1, 1)]: { a: 'ok' }, [K(2026, 10, 9)]: { a: 'ok', gone: 'ok' } }, habits, T);
  ck('old days and deleted habits are dropped from the log', Object.keys(pr).join() === K(2026, 10, 9) && pr[K(2026, 10, 9)].gone === undefined && LOG_DAYS === 400);
  ck('the home line counts today', JSON.stringify(todaySummary({ items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], log: { [T]: { a: 'ok', b: 'slip' } } }, T)) === '{"total":3,"done":1,"slipped":1}' && todaySummary({ items: [] }, T) === null);

  section('Habits: place alerts');
  const state = { items: [h, { id: 'w', name: 'Walk', icon: '🏃', kind: 'build' }], places: [
    pl, { ...pl, id: 'p2', habitId: 'w', label: 'Park' }, { ...pl, id: 'p3', enabled: false }, { ...pl, id: 'p4', habitId: 'deleted' }, { ...pl, id: 'p5', lat: NaN },
  ] };
  const regions = regionsFor(state);
  ck('only enabled places of habits that still exist are watched', regions.map((r) => r.identifier).join() === `${pl.id},p2`);
  ck('a region is an arrival alert with the place\'s centre and radius', regions[0].notifyOnEnter === true && regions[0].notifyOnExit === false && regions[0].latitude === 17.38 && regions[0].radius === MIN_RADIUS);
  const many = { items: [h], places: Array.from({ length: 120 }, (_, i) => ({ ...pl, id: `q${i}` })) };
  ck('no more than the limit is handed to the phone', regionsFor(many).length === MAX_PLACES && MAX_PLACES === 40);
  const a = placeAlert(state, pl.id);
  ck('quitting: the warning names the place and the habit', a.title === '🚭 Tea shop' && a.body.includes('Tea shop') && a.body.includes('no smoking'));
  ck('building: the warning encourages it', placeAlert(state, 'p2').body.includes('walk'));
  ck('your own message is used as written', placeAlert({ ...state, places: [{ ...pl, message: 'Do not smoke here!' }] }, pl.id).body === 'Do not smoke here!');
  ck('a switched-off, deleted or unknown place gives no warning', placeAlert(state, 'p3') === null && placeAlert(state, 'p4') === null && placeAlert(state, 'nope') === null);
  const now = Date.now();
  ck('a place does not warn again within 30 minutes', !cooledDown(now - 10 * 60000, now) && cooledDown(now - 31 * 60000, now) && cooledDown(undefined, now));
  const log2 = [{ placeId: 'p', at: new Date(now - 86400000).toISOString() }, { placeId: 'p', at: new Date(now - 10 * 86400000).toISOString() }, { placeId: 'z', at: new Date(now).toISOString() }];
  ck('alerts in the last week are counted per place', alertsFor(log2, 'p', now) === 1 && alertsFor(log2, 'z', now) === 1 && alertsFor([], 'p', now) === 0);
}
