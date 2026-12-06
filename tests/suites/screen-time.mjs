import {
  GOAL_CHOICES, KEEP_DAYS, KEEP_APPS, categoryOf, dayKeyOf, addDays, dayWindow, duration, shortDuration, summariseDay, putDay, withDefaults,
  daysToRead, goalStatus, series, weekCompare, byCategory, limitRows, setLimit, headline, appHistory, suggestions,
} from '../../src/logic/screenTimeCore.js';

const H = 3600000; const M = 60000;
const raw = (extra = {}) => ({
  screenMs: 3 * H, unlocks: 41, pickups: 55, hours: [0, 0, 0, 0, 0, 0, 0, 10 * M, 30 * M, 20 * M, ...Array(14).fill(0)],
  apps: [
    { pkg: 'com.whatsapp', label: 'WhatsApp', ms: 70 * M, cat: 4 }, { pkg: 'com.google.android.youtube', label: 'YouTube', ms: 50 * M, cat: 2 },
    { pkg: 'com.chrome', label: 'Chrome', ms: 30 * M, cat: -1 }, { pkg: 'com.tiny', label: 'Tiny', ms: 500, cat: 7 },
  ],
  ...extra,
});

export async function run({ ck, section }) {
  section('Screen time');
  ck('durations read plainly', duration(0) === '0 min' && duration(2 * H + 15 * M) === '2 h 15 min' && duration(3 * H) === '3 h' && duration(45 * M) === '45 min' && duration(20000) === 'less than a minute');
  ck('short durations for tight spaces', shortDuration(2 * H + 15 * M) === '2h 15m' && shortDuration(45 * M) === '45m' && shortDuration(2 * H) === '2h');
  const now = new Date(2026, 9, 10, 15, 30);
  ck('a day window runs midnight to midnight, today only until now', dayWindow('2026-10-09', now).to - dayWindow('2026-10-09', now).from === 24 * H && dayWindow('2026-10-10', now).to === now.getTime());
  ck('day arithmetic crosses months', addDays('2026-10-01', -1) === '2026-09-30' && addDays('2026-12-31', 1) === '2027-01-01' && dayKeyOf(new Date(2026, 0, 5)) === '2026-01-05');

  const d = summariseDay(raw());
  ck('a day is cleaned: apps sorted, apps under a second dropped, totals kept', d.apps.map((a) => a.pkg).join() === 'com.whatsapp,com.google.android.youtube,com.chrome' && d.screenMs === 3 * H && d.unlocks === 41 && d.pickups === 55);
  ck('the hours are 24 numbers', d.hours.length === 24 && d.hours[8] === 30 * M);
  ck('with no screen total the apps\' own time is used', summariseDay({ apps: [{ pkg: 'a.b', label: 'A', ms: 5 * M, cat: -1 }] }).screenMs === 5 * M);
  const many = summariseDay({ apps: Array.from({ length: 40 }, (_, i) => ({ pkg: 'p' + i, label: 'P' + i, ms: (100 - i) * M, cat: -1 })) });
  ck('only the best apps are kept; the rest become "Other apps" so the total still adds up', many.apps.length === KEEP_APPS + 1 && many.apps.at(-1).pkg === '*other' && many.apps.reduce((s, a) => s + a.ms, 0) === many.appMs);
  ck('nonsense in gives a harmless day out', summariseDay(null).screenMs === 0 && summariseDay({ apps: 'x', hours: 5 }).hours.length === 24);

  let st = putDay(null, '2026-10-10', raw(), now);
  ck('a day is stored with the defaults around it', st.days['2026-10-10'].screenMs === 3 * H && st.goalMin === 240 && Array.isArray(st.limits));
  st = putDay(st, '2026-01-01', raw(), now);
  ck('days older than ' + KEEP_DAYS + ' are dropped', !st.days['2026-01-01'] && !!st.days['2026-10-10']);
  ck('goal choices are validated', withDefaults({ goalMin: 77 }).goalMin === 240 && withDefaults({ goalMin: 180 }).goalMin === 180 && GOAL_CHOICES.includes(240));
  ck('today is always read, plus days still missing in the last week', daysToRead(null, now).length === 7 && daysToRead(putDay(null, '2026-10-09', raw(), now), now).length === 6 && daysToRead(null, now)[0] === '2026-10-10');

  ck('goal status: under, near (80%), over', goalStatus(2 * H, 240).state === 'under' && goalStatus(3.3 * H, 240).state === 'near' && goalStatus(4 * H, 240).state === 'over' && goalStatus(5 * H, 240).over === H);
  let wk = null;
  for (let i = 0; i < 14; i++) wk = putDay(wk, addDays('2026-10-10', -i), { screenMs: (i < 7 ? 2 : 3) * H, apps: [] }, now);
  const s7 = series(wk, '2026-10-10');
  ck('a week series is seven days, oldest first, with weekday names', s7.length === 7 && s7[6].key === '2026-10-10' && s7[0].key === '2026-10-04' && s7.every((x) => x.known && x.weekday));
  ck('a day with no data counts as nothing and says so', series(null, '2026-10-10', 3).every((x) => x.ms === 0 && !x.known));
  const cmp = weekCompare(wk, '2026-10-10');
  ck('this week against last: average, change (-33%), best and worst day', cmp.avgMs === 2 * H && cmp.prevAvgMs === 3 * H && cmp.changePct === -33 && cmp.best && cmp.worst);
  ck('no earlier week: no percentage', weekCompare(putDay(null, '2026-10-10', raw(), now), '2026-10-10').changePct === null);

  const cats = byCategory(d);
  ck('categories add up and are biggest first', cats[0].key === 'social' && cats.map((c) => c.key).join() === 'social,video,other' && Math.abs(cats.reduce((s, c) => s + c.pct, 0) - 1) < 1e-9);
  ck('category names for the phone\'s own numbers, other for unknown', categoryOf(2).label === 'Video' && categoryOf(-1).key === 'other' && categoryOf(99).key === 'other');

  let lim = setLimit(st, 'com.whatsapp', 'WhatsApp', 60);
  const rows = limitRows(lim, st.days['2026-10-10']);
  ck('an app limit shows how far the app is: 70 min against 60 is over', rows.length === 1 && rows[0].state === 'over' && rows[0].ms === 70 * M);
  ck('a limit can be changed and removed', setLimit(lim, 'com.whatsapp', 'WhatsApp', 90).limits[0].min === 90 && setLimit(lim, 'com.whatsapp', 'WhatsApp', 0).limits.length === 0 && setLimit(lim, 'x.y', 'XY', 30).limits.length === 2);
  ck('the headline says the time, and when the goal is passed', headline(null, now) === 'Time on your phone, by app' && /3 h today · over your 3 h goal/.test(headline({ ...st, goalMin: 180 }, now)) && headline(st, now) === '3 h today');

  // --- app-wise analysis and suggestions
  const h = appHistory(wk2(), 'com.whatsapp', '2026-10-10');
  ck('an app over a week: daily times, total, average, days used, share of the screen', h.daily.length === 7 && h.totalMs === 7 * 70 * M && h.avgMs === 70 * M && h.daysUsed === 7 && Math.abs(h.shareOfScreen - 70 / 180) < 1e-9 && h.label === 'WhatsApp');
  ck('the app\'s busiest hour comes from the days it was used; an app never used has nothing', h.peakHour === 8 && appHistory(wk2(), 'no.such', '2026-10-10').totalMs === 0 && appHistory(wk2(), 'no.such', '2026-10-10').peakHour === null && appHistory(null, 'x.y', '2026-10-10').label === 'y');
  ck('an app against the week before, and its limit', appHistory(wk2(), 'com.whatsapp', '2026-10-10').changePct === 0 && appHistory(setLimit(wk2(), 'com.whatsapp', 'WhatsApp', 60), 'com.whatsapp', '2026-10-10').limitMin === 60);
  const tipsOf = (s) => suggestions(s, now).map((x) => x.id);
  ck('no data still gives a gentle tip, never an empty list', tipsOf(null).join() === 'habit');
  const heavy = (() => { let s = null; for (let i = 0; i < 7; i++) s = putDay(s, addDays('2026-10-10', -i), { screenMs: 6 * H, unlocks: 90, pickups: 120, hours: [30 * M, ...Array(22).fill(0), 40 * M], apps: [{ pkg: 'com.insta', label: 'Instagram', ms: 3 * H, cat: 4 }, { pkg: 'com.x', label: 'X', ms: H, cat: 4 }] }, now); return s; })();
  const heavyTips = suggestions(heavy, now);
  ck('a heavy week gets goal, top-app, night, pickups and social tips, night first, at most five', heavyTips.length === 5 && heavyTips[0].id === 'night' && ['goal', 'topapp', 'pickups'].every((id) => heavyTips.some((x) => x.id === id)) && heavyTips.every((x) => x.title && x.body && x.icon));
  ck('a tip carries the person\'s own figure', /Instagram: 3 h a day/.test(heavyTips.find((x) => x.id === 'topapp').stat) && /7 of 7 days/.test(heavyTips.find((x) => x.id === 'goal').stat));
  ck('an app that already has a limit is not told to set one', !tipsOf(setLimit(heavy, 'com.insta', 'Instagram', 120)).includes('topapp'));
  ck('a limit broken on three days is called out', suggestions(setLimit(heavy, 'com.insta', 'Instagram', 60), now, 9).some((x) => x.id === 'limit'));
  const calm = (() => { let s = null; for (let i = 0; i < 7; i++) s = putDay(s, addDays('2026-10-10', -i), { screenMs: 90 * M, unlocks: 20, pickups: 25, hours: Array(24).fill(0), apps: [{ pkg: 'a.b', label: 'Ab', ms: 20 * M, cat: 7 }] }, now); return s; })();
  ck('a calm week only gets the habit tip', tipsOf(calm).join() === 'habit');
  function wk2() { let s = null; for (let i = 0; i < 14; i++) s = putDay(s, addDays('2026-10-10', -i), raw(), now); return s; }
}
