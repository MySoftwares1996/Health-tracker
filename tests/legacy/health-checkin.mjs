import { SLOTS, GRACE_MIN, slotNow, message, checkinNow } from '../../src/logic/healthCheckinCore.js';
import { routeForNotification, ROUTED_KINDS } from '../../src/logic/notifyRoute.js';
import { NEW_ROWS } from '../../src/logic/i18nNew.js';
import { readFileSync } from 'fs';

export async function run({ ck, section }) {
  const at = (h, m = 0) => new Date(2026, 9, 10, h, m);
  const day = '2026-10-10';
  section('Health check-in: slots');
  ck('slots are every 2 hours from 08:00 to 20:00', SLOTS.join() === '8,10,12,14,16,18,20' && GRACE_MIN === 90);
  ck('before 08:00, after the grace of the last slot, and between slots late: nothing due', slotNow(at(7, 59)) === null && slotNow(at(21, 31)) === null && slotNow(at(9, 31)) === null && slotNow(at(23)) === null);
  ck('on a slot and up to 89 minutes after it, that slot is due', slotNow(at(8)) === 8 && slotNow(at(9, 29)) === 8 && slotNow(at(14, 5)) === 14 && slotNow(at(20, 59)) === 20);
  ck('a slot already done today is not due again; the next one is', slotNow(at(8, 10), { day, slot: 8 }) === null && slotNow(at(10, 1), { day, slot: 8 }) === 10);
  ck('a record of another day counts for nothing', slotNow(at(8, 10), { day: '2026-10-09', slot: 20 }) === 8);

  section('Health check-in: what is sent');
  const S = { total: 4200, goal: 10000 }; const W = { ml: 900, goal: 2500 };
  const a = checkinNow({ now: at(12, 5), rec: null, steps: S, water: W });
  ck('title and numbers: "👣 4,200 of 10,000 steps · 💧 900 of 2,500 ml"', a.message.title === '⏱️ Your day so far' && a.message.body.split('\n')[0] === '👣 4,200 of 10,000 steps · 💧 900 of 2,500 ml');
  ck('a nudge for the goal furthest from done (steps 58% to go, water 64% to go: water)', a.message.body.split('\n')[1] === '1,600 ml to go: a glass now?');
  ck('...steps nudge when steps are behind more than water', /2,000 steps to go: a short walk\?/.test(checkinNow({ now: at(12, 5), steps: { total: 8000, goal: 10000 }, water: { ml: 2450, goal: 2500 } }).message.body) && /6,000 steps to go/.test(checkinNow({ now: at(12, 5), steps: { total: 4000, goal: 10000 }, water: { ml: 2000, goal: 2500 } }).message.body));
  ck('the slot is recorded as done', a.rec.day === day && a.rec.slot === 12 && checkinNow({ now: at(12, 20), rec: a.rec, steps: S, water: W }).message === null);
  ck('a slot missed by more than 90 minutes is skipped, not sent late', checkinNow({ now: at(9, 45), rec: null, steps: S, water: W }).message === null && checkinNow({ now: at(9, 45), rec: null, steps: S, water: W }).slot === null);
  const both = checkinNow({ now: at(16, 1), rec: null, steps: { total: 10500, goal: 10000 }, water: { ml: 2600, goal: 2500 } });
  ck('both goals met: the praise line, and no nudge', /Goals met today\. Well done!/.test(both.message.body) && !/to go/.test(both.message.body) && both.rec.praised === true);
  ck('...only once a day: the next slots with both met say nothing', checkinNow({ now: at(18, 1), rec: both.rec, steps: { total: 11000, goal: 10000 }, water: { ml: 2600, goal: 2500 } }).message === null && checkinNow({ now: at(18, 1), rec: both.rec, steps: { total: 11000, goal: 10000 }, water: { ml: 2600, goal: 2500 } }).rec.slot === 18);
  ck('...and a later slot with a goal not met (a new drink removed) still sends', checkinNow({ now: at(18, 1), rec: both.rec, steps: { total: 11000, goal: 10000 }, water: { ml: 100, goal: 2500 } }).message !== null);

  section('Health check-in: parts left out');
  const so = checkinNow({ now: at(10, 2), steps: S, water: null });
  ck('no water: steps only', so.message.body.split('\n')[0] === '👣 4,200 of 10,000 steps' && !/ml/.test(so.message.body));
  const wo = checkinNow({ now: at(10, 2), steps: null, water: W });
  ck('no steps: water only', wo.message.body.split('\n')[0] === '💧 900 of 2,500 ml' && !/steps/.test(wo.message.body));
  ck('only the one available goal met: praise', /Goals met today/.test(checkinNow({ now: at(10, 2), steps: null, water: { ml: 2500, goal: 2500 } }).message.body));
  const none = checkinNow({ now: at(10, 2), steps: null, water: null });
  ck('both unavailable: nothing is sent (the slot is still marked)', none.message === null && none.rec.slot === 10 && message({}) === null);
  ck('steps without a goal: just the count, no nudge', checkinNow({ now: at(10, 2), steps: { total: 3000, goal: 0 }, water: null }).message.body === '👣 3,000 steps');
  ck('the Water tool\'s quiet window skips the check-in (slot marked, not sent late)', checkinNow({ now: at(8, 2), steps: S, water: W, waterQuiet: true }).message === null && checkinNow({ now: at(8, 2), steps: S, water: W, waterQuiet: true }).rec.slot === 8 && checkinNow({ now: at(8, 2), steps: S, water: null, waterQuiet: true }).message !== null);
  const te = message({ steps: S, water: W, trf: (t, v = {}) => `TE:${t.replace(/\{(\w+)\}/g, (x, k) => v[k] ?? x)}` });
  ck('every sentence goes through the translator given', /^TE:/.test(te.title) && /TE:👣 4,200 of 10,000 steps/.test(te.body) && /TE:1,600 ml to go/.test(te.body));

  section('Health check-in: wiring');
  const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  const io = read('src/healthCheckin.js'), app = read('App.js'), steps = read('src/stepCounter.js'), settings = read('src/screens/Settings.js');
  ck('the setting is on unless false: off sends nothing', /healthCheckin === false\) \{ offSeenAt = now\.getTime\(\); return false; \}/.test(io) && /healthCheckin !== false/.test(settings) && /healthCheckin !== false/.test(read('src/screens/Steps.js')) && /healthCheckin !== false/.test(read('src/screens/Water.js')));
  ck('one saved record (MPT_CHECKIN_V1), one at a time, in the steps group, low priority (no alarm)', /MPT_CHECKIN_V1/.test(io) && /makeSerial/.test(io) && /group: 'steps'/.test(io) && !/scheduleFullScreenAlarm/.test(io));
  ck('both paths call it: the app every minute, the background step check', /runHealthCheckin\(\{ live: checkinData\.current \}\)/.test(app) && /runHealthCheckin\(\{ pendingKey: PENDING_KEY \}\)/.test(steps));
  ck('numbers come from the Water helpers and the stepAlerts total, not copies', /totalOn\(w, now\)/.test(io) && /withDefaults\(stored\.water\)/.test(io) && /stepsTodayOf\(/.test(io) && /inToolQuiet\(/.test(io));
  ck('a tap opens Today', ROUTED_KINDS.includes('health-checkin') && routeForNotification({ kind: 'health-checkin' }, 3).screen === 'Today');
  const rows = NEW_ROWS.filter((r) => /Health check-in|day so far|to go: a|Goals met today|👣 \{|💧 \{/.test(r[0]));
  ck('Telugu and Hindi rows for every new sentence, with their {placeholders}', rows.length === 10 && rows.every((r) => r[1] !== r[0] && r[2] !== r[0] && [...r[0].matchAll(/\{\w+\}/g)].every((m) => r[1].includes(m[0]) && r[2].includes(m[0]))));
}
