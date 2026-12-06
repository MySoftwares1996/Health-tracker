import { milestoneNow, streakBefore, goalDaysThisWeek } from '../../src/logic/stepMilestoneCore.js';
import { reminderTimes, reminderMessage, activeTier, DEFAULT_WATER } from '../../src/logic/water.js';

export async function run({ ck, section }) {
  section('Goal streaks on the step alert; water reminders that follow your steps');
  const daily = { '2026-10-09': 8200, '2026-10-08': 9000, '2026-10-07': 8000, '2026-10-06': 3000, '2026-10-05': 8500 };
  ck('days in a row before today', streakBefore(daily, 8000, '2026-10-10') === 3 && streakBefore(daily, 8000, '2026-10-07') === 0 && streakBefore(daily, 0, '2026-10-10') === 0);
  ck('goal days in the last 7 days, today included', goalDaysThisWeek(daily, 8000, '2026-10-10', 8100) === 5 && goalDaysThisWeek(daily, 8000, '2026-10-10', 100) === 4);
  const r = milestoneNow({ total: 8100, goal: 8000, rec: { day: '2026-10-10', n: 7000, goal: false }, day: '2026-10-10', daily });
  ck('reaching the goal after a streak says so', /4 days in a row/.test(r.message.body));
  ck('without a streak the first goal day is unchanged', !/in a row/.test(milestoneNow({ total: 8100, goal: 8000, rec: { day: '2026-10-10', n: 7000, goal: false }, day: '2026-10-10', daily: {} }).message.body));
  const w = { ...DEFAULT_WATER, remind: { ...DEFAULT_WATER.remind, everyMin: 60 } };
  const now = new Date(2026, 9, 10, 8, 30);
  const base = reminderTimes(w, now, 1).length, busy = reminderTimes(w, now, 1, 40, 11000).length;
  ck('activity tiers', activeTier(0) === 0 && activeTier(6000) === 1 && activeTier(10000) === 2 && activeTier(NaN) === 0);
  ck('an active day has more reminders today; tomorrow is unchanged', busy > base && reminderTimes(w, now, 2, 99, 11000).length - busy === reminderTimes(w, now, 2, 99, 0).length - base);
  ck('the reminder mentions the walking only on an active day', /walked 7,000 steps/.test(reminderMessage(w, new Date(2026, 9, 10, 15), new Date(2026, 9, 10, 14, 30), 7000).body) && !/walked/.test(reminderMessage(w, new Date(2026, 9, 10, 15), new Date(2026, 9, 10, 14, 30), 100).body));
}
