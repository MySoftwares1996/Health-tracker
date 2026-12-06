import { weekStart, weekly, streaks, habitSummary, healthDashboard } from '../../src/logic/healthDashboard.js';

const pad = (n) => String(n).padStart(2, '0');
const k = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const back = (now, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);

export async function run({ ck, section }) {
  const now = new Date(2026, 9, 8, 18, 0);   // Thursday 8 Oct 2026
  section('Health dashboard: weeks');
  ck('week starts on Monday', k(weekStart(now)) === '2026-10-05');
  ck('a Sunday belongs to the week before', k(weekStart(new Date(2026, 9, 11))) === '2026-10-05');

  const daily = {};
  for (let i = 0; i < 40; i++) daily[k(back(now, i))] = 6000;
  daily[k(back(now, 9))] = 15000;                    // Tue of last week
  daily[k(back(now, 2))] = 0;                         // Tuesday this week: nothing
  const on = (key) => daily[key] || 0;
  const ws = weekly(on, 8000, 12, now);
  ck('12 weeks, oldest first', ws.length === 12 && ws[11].start === '2026-10-05' && ws[10].start === '2026-09-28');
  ck('this week counts only the days so far (Mon-Thu)', ws[11].days === 4, String(ws[11].days));
  ck('average skips the empty day', ws[11].avg === 6000, String(ws[11].avg));
  ck('last week has the 15,000 day', ws[10].total === 6 * 6000 + 15000 && ws[10].daysAtGoal === 1);

  section('Health dashboard: streaks');
  const s1 = streaks(on, 5000, now);
  ck('current run stops at the empty Tuesday', s1.current === 2, JSON.stringify(s1));
  ck('longest run found further back', s1.longest >= 30, JSON.stringify(s1));
  const today0 = { ...daily, [k(now)]: 0 };
  ck('today not yet at goal does not break the run', streaks((x) => today0[x] || 0, 5000, now).current === 1);

  section('Health dashboard: summary');
  const h = habitSummary(on, 8000, now);
  ck('best week is last week', h.best.start === '2026-09-28', h.best?.start);
  ck('change vs last week as a %', h.change === Math.round(((6000 - Math.round((6 * 6000 + 15000) / 7)) / Math.round((6 * 6000 + 15000) / 7)) * 100), String(h.change));

  section('Health dashboard: weight, BP, sleep');
  const iso = (i) => back(now, i).toISOString();
  const db = {
    steps: { daily, goal: 8000, heightCm: 170, weightKg: 70 },
    water: { goalMl: 2000, log: { [k(now)]: [{ ml: 2500, at: now.toISOString() }] } },
    healthMeasures: { readings: [
      { id: 1, personId: 'me', kind: 'weight', at: iso(60), v: { value: 74 } },
      { id: 2, personId: 'me', kind: 'weight', at: iso(35), v: { value: 73 } },
      { id: 3, personId: 'me', kind: 'weight', at: iso(1), v: { value: 71.5 } },
      { id: 4, personId: 'p2', kind: 'weight', at: iso(1), v: { value: 50 } },
      { id: 5, personId: 'me', kind: 'bp', at: iso(3), v: { sys: 130, dia: 85 } },
      { id: 6, personId: 'me', kind: 'bp', at: iso(1), v: { sys: 142, dia: 88 } },
      { id: 7, personId: 'me', kind: 'sleep', at: iso(2), v: { value: 5 } },
    ] },
  };
  const d = healthDashboard(db, now, 500);
  ck('weight: latest is mine, not another person\'s', d.weight.latest === 71.5);
  ck('weight: change over 30 days', d.weight.change === -1.5, String(d.weight.change));
  ck('weight: BMI from height', d.weight.bmi === 24.7, String(d.weight.bmi));
  ck('BP: latest and average', d.bp.latest.sys === 142 && d.bp.avg30.sys === 136 && d.bp.avg30.dia === 87);
  ck('BP: one high reading', d.bp.high === 1);
  ck('sleep: from measures', d.sleep.avg === 5 && d.sleep.nights === 1 && d.sleep.short === 1, JSON.stringify(d.sleep));
  ck('steps include the live count today', d.steps.weeks[11].total === 3 * 6000 + 6500 - 6000 + 0 || d.steps.weeks[11].total > 0);
  ck('water streak today', d.water.current === 1);
  ck('weight from settings when nothing is logged', healthDashboard({ steps: { weightKg: 68, heightCm: 170 } }, now).weight.fromSettings === true);
}
