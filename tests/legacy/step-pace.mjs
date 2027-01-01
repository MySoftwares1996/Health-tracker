/** The Home pace card and the Steps six-month grid (src/stepPaceCore.js, HomeExtrasCards.StepPaceCard, StepYearCard). */
import fs from 'node:fs';
import { usualBy, paceCard, paceNotice, levelOf, goalGrid, GRID_WEEKS } from '../../src/logic/stepPaceCore.js';
import { RELEASES } from '../../src/logic/releaseNotes.js';
import { NEW_ROWS } from '../../src/logic/i18nNew.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const key = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export async function run({ ck, section }) {
  section('Step pace');
  const day = '2026-11-22';
  const hourly = {}; const daily = {};
  for (let i = 1; i <= 10; i++) { const k = key(2026, 11, 22 - i); hourly[k] = { 7: 500, 9: 800, 11: 1200, 14: 2000, 18: 3000 }; daily[k] = 7500; }
  ck('usual by 3 pm is what the last days had before 3 pm (500+800+1200+2000)', usualBy(hourly, daily, day, 15) === 4500);
  ck('usual by 8 am counts only the early hours', usualBy(hourly, daily, day, 8) === 500);
  ck('with no hourly records the average day is spread over 6 am to 11 pm', usualBy({}, { [key(2026, 11, 21)]: 8500, [key(2026, 11, 20)]: 8500 }, day, 14.5 | 0) === Math.round(8500 * (14 - 6) / 17));
  ck('with nothing recorded there is no usual figure', usualBy({}, {}, day, 15) === 0);
  const base = { goal: 8000, hourly, daily, day, hour: 15, now: 0, settings: {} };
  ck('well behind the usual pace shows the card', paceCard({ ...base, steps: 2100 })?.usual === 4500);
  ck('on pace shows nothing', paceCard({ ...base, steps: 4000 }) === null);
  ck('the goal reached shows nothing', paceCard({ ...base, steps: 9000 }) === null);
  ck('not before 10 am or from 9 pm', paceCard({ ...base, steps: 0, hour: 9 }) === null && paceCard({ ...base, steps: 0, hour: 21 }) === null);
  ck('"Not today" hides it for that day only', paceCard({ ...base, steps: 2100, settings: { stepPaceOff: day } }) === null && !!paceCard({ ...base, steps: 2100, settings: { stepPaceOff: '2026-11-21' } }));
  ck('"Remind me in 20 min" hides it until that time', paceCard({ ...base, steps: 2100, now: 1000, settings: { stepPaceUntil: 5000 } }) === null && !!paceCard({ ...base, steps: 2100, now: 6000, settings: { stepPaceUntil: 5000 } }));
  ck('a quiet usual figure (under 1,000) is not worth a card', paceCard({ ...base, steps: 0, hourly: { [key(2026, 11, 21)]: { 7: 100 } }, daily: { [key(2026, 11, 21)]: 900 } }) === null);

  section('Step goal grid');
  ck('levels: future, under a quarter, under half, under the goal, reached', levelOf(0, 8000, true) === -1 && levelOf(1000, 8000) === 0 && levelOf(3000, 8000) === 1 && levelOf(6000, 8000) === 2 && levelOf(8000, 8000) === 3);
  const dl = {}; for (let i = 0; i < 6; i++) dl[key(2026, 11, 22 - i)] = 9000;   // 17-22 Nov reached the goal
  dl[key(2026, 11, 10)] = 9000; dl[key(2026, 11, 11)] = 9000;
  const g = goalGrid(dl, 8000, day);
  ck('26 columns of 7', g.cols.length === GRID_WEEKS && g.cols.every((c) => c.length === 7));
  ck('goal days counted: 6 in a row + 2 earlier', g.goalDays === 8);
  ck('the streak runs up to today; the best is the longest run', g.streak === 6 && g.best === 6);
  ck('the best month is the one with most goal days', g.bestMonth?.key === '2026-11' && g.bestMonth.days === 8);
  ck('22 Nov 2026 is a Sunday: today is the top cell of the last column and the rest of that week is future', g.cols[GRID_WEEKS - 1][0] === 3 && g.cols[GRID_WEEKS - 1].slice(1).every((x) => x === -1));
  ck('no goal means a plain empty grid', goalGrid({}, 0, day).goalDays === 0);

  section('Step pace: wiring');
  ck('the walk nudge is a notification now: no card on Home', !/StepPaceCard/.test(src('src/iosHome.js')) && !/StepPaceCard/.test(src('src/HomeExtrasCards.js')));
  ck('the background step check and the app both send it, as a steps notification', /runStepPace/.test(src('src/stepCounter.js')) && /runStepPace\(\{ live/.test(src('App.js')) && /group: 'steps'/.test(src('src/stepPaceNotify.js')));
  ck('at most twice a day, two hours apart, only in the daytime', paceNotice({ rec: null, day: 'd', now: 1e12, hour: 11 }) && !paceNotice({ rec: null, day: 'd', now: 1e12, hour: 8 }) && !paceNotice({ rec: { day: 'd', count: 1, at: 1e12 - 3600000 }, day: 'd', now: 1e12, hour: 14 }) && paceNotice({ rec: { day: 'd', count: 1, at: 1e12 - 7300000 }, day: 'd', now: 1e12, hour: 14 }) && !paceNotice({ rec: { day: 'd', count: 2, at: 0 }, day: 'd', now: 1e12, hour: 14 }) && paceNotice({ rec: { day: 'old', count: 2, at: 0 }, day: 'd', now: 1e12, hour: 14 }));
  ck('Steps shows the grid in the iOS styles', /\{ios\.on && <StepYearCard daily=\{data\.steps\.daily\} goal=\{data\.steps\.goal\} \/>\}/.test(src('src/screens/Steps.js')));
  const rel = RELEASES.find((r) => r.id === '2027-07-29-step-pace'); const rows = new Map(NEW_ROWS.map((r) => [r[0], r]));
  ck('a release note, translated (step pace)', !!rel && [rel.title, ...rel.items].every((k) => rows.get(k)?.[1] && rows.get(k)?.[2]));
  ck('every new word is translated', ['A short walk now?', '{n} steps so far. Usually {usual} by now.', 'Remind me in 20 min', 'Not today', 'Last 6 months', 'Days you reached your step goal', 'Current streak', 'Best: {n} days', 'Best month', '{month} · {n} days'].every((k) => rows.get(k)?.[1] && rows.get(k)?.[2]));
}
