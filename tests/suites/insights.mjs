/** Score, weekly review, usual medicine times, refill text, worsening readings, visit notes. */
import { dailyScore, weeklyLine, weeklyReview, usualTimes, refillText, trendAlerts, visitPrep } from '../../src/logic/insightsCore.js';

const iso = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).toISOString();
const NOW = new Date(2026, 11, 23, 18, 0);
const med = (extra = {}) => ({ id: 'm1', name: 'Metformin', dose: '500 mg', times: ['08:00'], startDate: '2026-01-01', active: true, food: 'after', stock: 12, perDose: 1, refillAt: 5, ...extra });

export async function run({ ck, section }) {
  section('Daily score');
  const base = { steps: { goal: 10000, daily: { '2026-12-23': 5000 } }, water: { goalMl: 2000, glassMl: 250, log: {} } };
  const a = dailyScore(base, NOW);
  ck('with only steps and water, half of the steps and none of the water is 25%... weighted equally', a.parts.length === 2 && a.score === 25);
  const full = dailyScore({ ...base, steps: { goal: 10000, daily: { '2026-12-23': 12000 } }, water: { goalMl: 2000, glassMl: 250, log: { '2026-12-23': [{ id: 'x', at: iso(2026, 12, 23, 9), ml: 2500, kind: 'water' }] } } }, NOW);
  ck('goals passed give 100 and the best label', full.score === 100 && full.label === 'Excellent');
  const withMed = dailyScore({ ...base, medicines: { items: [med()], log: {} } }, NOW);
  ck('a morning medicine not taken pulls the score down and is its own part', withMed.parts.some((p) => p.key === 'medicines' && p.pct === 0) && withMed.score < a.score + 1);
  const early = dailyScore({ ...base, medicines: { items: [med({ times: ['20:00'] })], log: {} } }, NOW);
  const late = dailyScore({ ...base, medicines: { items: [med({ times: ['20:00'] })], log: {} } }, new Date(2026, 11, 23, 21, 0));
  ck('a dose not due yet does not count; once due and not taken it does', !early.parts.some((p) => p.key === 'medicines') && late.parts.some((p) => p.key === 'medicines' && p.pct === 0));
  ck('nothing to do today (no medicines, no habits) is left out, not counted as zero', !a.parts.some((p) => p.key === 'medicines' || p.key === 'habits'));
  ck('live steps override the saved number', dailyScore(base, NOW, 10000).parts[0].pct === 100);

  section('Weekly review');
  const daily = {};
  for (let i = 0; i < 14; i++) { const d = new Date(2026, 11, 23 - i); daily[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] = i < 7 ? 9000 : 6000; }
  const wr = weeklyReview({ steps: { goal: 10000, daily } }, NOW);
  ck('steps up 50% on the week before is an improvement', wr.items[0].now === 9000 && wr.items[0].before === 6000 && wr.items[0].changePct === 50 && wr.improved.includes('steps'));
  const down = weeklyReview({ steps: { goal: 10000, daily: Object.fromEntries(Object.entries(daily).map(([k, v]) => [k, v === 9000 ? 4000 : 8000])) } }, NOW);
  ck('a fall is reported as slipped', down.slipped.includes('steps'));
  ck('no data at all: nothing to review', weeklyReview({}, NOW).hasData === false);
  ck('the review reads as one line for a notification', /^Steps 9,000 ▲ 50%$/.test(weeklyLine(wr)));
  ck('there is always one tip', typeof wr.tip === 'string' && wr.tip.length > 10);

  section('Usual medicine times');
  const log = {};
  for (let i = 1; i <= 8; i++) { const d = new Date(2026, 11, 23 - i); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; log[k] = { m1: { '08:00': { status: 'taken', at: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 8, 40 + (i % 3)).toISOString() } } }; }
  const u = usualTimes({ items: [med()], log }, NOW);
  ck('a dose always taken about 40 minutes late suggests the later time', u.length === 1 && u[0].suggested === '08:40' && u[0].samples === 8);
  ck('too few samples: no suggestion', usualTimes({ items: [med()], log: Object.fromEntries(Object.entries(log).slice(0, 3)) }, NOW).length === 0);
  const onTime = Object.fromEntries(Object.entries(log).map(([k, v]) => { const [y, m, d] = k.split('-').map(Number); return [k, { m1: { '08:00': { status: 'taken', at: new Date(y, m - 1, d, 8, 5).toISOString() } } }]; }));
  ck('taken on time: nothing to suggest', usualTimes({ items: [med()], log: onTime }, NOW).length === 0);

  section('Refill message');
  const low = refillText({ profile: { displayName: 'Koteswara' }, medicines: { items: [med({ stock: 3 }), med({ id: 'm2', name: 'Aspirin', stock: 90 })], log: {} } }, NOW);
  ck('only the low medicine is in the message, with an amount and the name', /Metformin 500 mg/.test(low) && !/Aspirin/.test(low) && /30 tablets/.test(low) && /Koteswara/.test(low));
  ck('nothing low: no message', refillText({ medicines: { items: [med()], log: {} } }, NOW) === null);

  section('Readings getting worse');
  const bp = (d, sys, dia) => ({ id: `r${d}`, personId: 'me', kind: 'bp', at: iso(2026, 12, d), v: { sys, dia } });
  const worse = trendAlerts({ profile: { displayName: 'K', dob: '1980-01-01' }, healthMeasures: { readings: [bp(10, 118, 76), bp(16, 134, 86), bp(22, 152, 96)] } }, NOW);
  ck('three readings that each got worse raise one alert', worse.length === 1 && worse[0].kind === 'bp' && /worse/.test(worse[0].text));
  ck('steady normal readings raise none', trendAlerts({ profile: { dob: '1980-01-01' }, healthMeasures: { readings: [bp(10, 118, 76), bp(16, 117, 75), bp(22, 119, 77)] } }, NOW).length === 0);
  ck('better readings raise none', trendAlerts({ profile: { dob: '1980-01-01' }, healthMeasures: { readings: [bp(10, 152, 96), bp(16, 134, 86), bp(22, 118, 76)] } }, NOW).length === 0);
  ck('old readings are not alerted', trendAlerts({ profile: { dob: '1980-01-01' }, healthMeasures: { readings: [{ ...bp(1, 118, 76), at: iso(2026, 9, 1) }, { ...bp(2, 134, 86), at: iso(2026, 9, 8) }, { ...bp(3, 152, 96), at: iso(2026, 9, 15) }] } }, NOW).length === 0);

  section('Visit notes');
  const v = visitPrep({ profile: { displayName: 'Koteswara', dob: '1980-01-01' }, medicines: { items: [med()], log: {} }, healthMeasures: { readings: [bp(10, 118, 76), bp(16, 134, 86), bp(22, 152, 96)] } }, 'me', ['Is my dose right?', '  '], NOW);
  ck('the notes carry the readings, the worsening, the medicine and the question', /Blood pressure/.test(v.text) && /Getting worse/.test(v.text) && /Metformin/.test(v.text) && /1\. Is my dose right\?/.test(v.text) && v.hasQuestions);
  ck('no questions says so', !visitPrep({ medicines: { items: [], log: {} } }, 'me', [], NOW).hasQuestions);
}
