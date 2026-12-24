import { milestoneNow, withCommas, isQuiet, EVERY } from '../../src/logic/stepMilestoneCore.js';
import { readFileSync } from 'fs';

export async function run({ ck, section }) {
  section('Step milestones');
  const day = '2026-10-10';
  ck('numbers with commas', withCommas(1000) === '1,000' && withCommas(12345) === '12,345' && withCommas(999) === '999' && withCommas(0) === '0' && EVERY === 1000);
  const first = milestoneNow({ total: 1042, goal: 8000, rec: null, day });
  ck('at 1,000 steps: "You have completed 1,000 steps. Keep moving forward to achieve your step goal of 8,000."', first.message.body === 'You have completed 1,000 steps. Keep moving forward to achieve your step goal of 8,000.' && /1,000 steps done/.test(first.message.title) && first.rec.n === 1000);
  ck('below 1,000 nothing is said', milestoneNow({ total: 999, goal: 8000, rec: null, day }).message === null);
  ck('not repeated for the same milestone, said again at the next one', milestoneNow({ total: 1900, goal: 8000, rec: first.rec, day }).message === null && /2,000 steps/.test(milestoneNow({ total: 2005, goal: 8000, rec: first.rec, day }).message.body));
  const jump = milestoneNow({ total: 3400, goal: 8000, rec: first.rec, day });
  ck('several milestones passed between two checks give one message for the highest', /3,000 steps/.test(jump.message.body) && jump.rec.n === 3000);
  const goal = milestoneNow({ total: 8100, goal: 8000, rec: { day, n: 7000, goal: false }, day });
  ck('reaching the goal says so, once', /reached your goal of 8,000/.test(goal.message.body) && /goal reached/.test(goal.message.title) && goal.rec.goal === true && goal.rec.n === 8000 && milestoneNow({ total: 8300, goal: 8000, rec: goal.rec, day }).message === null);
  ck('the goal is announced even between two thousands (goal 8,200, now 8,250)', /reached your goal of 8,200/.test(milestoneNow({ total: 8250, goal: 8200, rec: { day, n: 8000, goal: false }, day }).message.body));
  ck('past the goal each further thousand is still celebrated', /beyond your goal of 8,000/.test(milestoneNow({ total: 9100, goal: 8000, rec: goal.rec, day }).message.body));
  ck('with no goal set it still encourages', milestoneNow({ total: 2000, goal: 0, rec: null, day }).message.body === 'You have completed 2,000 steps. Keep moving forward!');
  ck('a new day starts again from zero', /1,000 steps/.test(milestoneNow({ total: 1100, goal: 8000, rec: { day: '2026-10-09', n: 9000, goal: true }, day }).message.body));
  const night = milestoneNow({ total: 2100, goal: 8000, rec: null, day, hour: 23 });
  ck('from 11 pm to 6 am there is no notification, but the milestone is counted so it is not announced at 6 am', night.message === null && night.rec.n === 2000 && milestoneNow({ total: 2100, goal: 8000, rec: night.rec, day, hour: 6 }).message === null && isQuiet(5) && !isQuiet(6) && !isQuiet(22));

  section('Step milestones: the wiring');
  const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  const rt = read('src/stepAlerts.js'), app = read('App.js'), steps = read('src/stepCounter.js'), settings = read('src/screens/Settings.js'), rings = read('src/channelCore.js');
  ck('milestones are announced once, whichever of the app and the background check sees them first (one saved record, one at a time)', /MPT_STEP_ALERT_V1/.test(rt) && /makeSerial/.test(rt) && /milestoneNow\(/.test(rt));
  ck('the app announces as steps are banked, and the background step check does it with the app closed (saved steps plus the queue)', /announceSteps\(\{ total: stepsToday/.test(app) && /checkStepAlertsFromStorage\(PENDING_KEY\)/.test(steps) && /pending/.test(rt) && /stepAlerts === false/.test(rt));
  ck('there is a switch in Settings, on by default, and a channel of their own', /Step milestones/.test(settings) && /stepAlerts !== false/.test(settings) && /steps: \{/.test(rings) && /group: 'steps'/.test(rt));
}
