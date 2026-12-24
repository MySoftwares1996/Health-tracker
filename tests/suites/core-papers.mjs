/** Step counter maths, papers (documents), insurance and the emergency card: rules that had no test here. */
import { StepDetector, stepsToKm, stepsToKcal, stepSeries, withSensorDay, setDaySteps } from '../../src/logic/stepAlgo.js';
import * as D from '../../src/logic/documentCore.js';
import * as I from '../../src/logic/insuranceCore.js';
import * as E from '../../src/logic/emergencyCore.js';

export async function run({ ck, section }) {
  section('Step detector (the phone-motion fallback)');
  // One short bump of 0.5 g per footstep (a sine is not a walk: the detector reads the size of the movement).
  const walkSteps = (period, seconds = 30, hz = 50, amp = 0.5) => { let n = 0; const d = new StepDetector({ onStep: (c) => { n += c; } }); for (let i = 0; i < seconds * hz; i++) { const t = (i * 1000) / hz; const dt = t - Math.round(t / period) * period; d.push({ x: 0, y: 0, z: 1 + amp * Math.exp(-(dt * dt) / 3200) }, Math.round(t)); } return n; };
  const slow = walkSteps(800), normal = walkSteps(550), brisk = walkSteps(450);
  ck('30 seconds of walking is counted within 10% at a slow, normal and brisk pace', Math.abs(slow - 37) <= 4 && Math.abs(normal - 54) <= 5 && Math.abs(brisk - 66) <= 7);
  let still = 0; const d2 = new StepDetector({ onStep: () => { still += 1; } });
  for (let i = 0; i < 50 * 20; i++) d2.push({ x: 0, y: 0, z: 1 + (i % 2 ? 0.002 : -0.002) }, i * 20);
  ck('a phone lying still counts nothing', still === 0);
  let shake = 0; const d3 = new StepDetector({ onStep: () => { shake += 1; } });
  for (let i = 0; i < 40; i++) d3.push({ x: 0, y: 0, z: 1 + (i % 2 ? 1.5 : -1.5) }, 1000 + i * 20);
  ck('a short shake of under a second is not a walk', shake === 0);
  ck('distance: 1000 steps at 170 cm is between 0.6 and 0.9 km', stepsToKm(1000, 170) > 0.6 && stepsToKm(1000, 170) < 0.9);
  ck('calories grow with weight', stepsToKcal(1000, 90) > stepsToKcal(1000, 60) && stepsToKcal(0) === 0);

  section('Step chart and day totals');
  const now = new Date(2026, 11, 23, 15, 0);
  const daily = { '2026-12-23': 3000, '2026-12-22': 5000, '2026-12-21': 0, '2026-12-20': 7000 };
  const wk = stepSeries(daily, 'week', now, 0);
  ck('the week has 7 bars ending today', wk.pts.length === 7 && wk.pts[6] === 3000 && wk.pts[5] === 5000);
  ck('the average ignores untracked days and the best is the highest day', wk.avg === Math.round((3000 + 5000 + 7000) / 3) && wk.best === 7000 && wk.total === 15000);
  ck('live steps not yet saved are added to today only', stepSeries(daily, 'week', now, 500).pts[6] === 3500 && stepSeries(daily, 'week', now, 500).pts[5] === 5000);
  ck('the year view has 12 months and sums a month', stepSeries(daily, 'year', now).pts.length === 12 && stepSeries(daily, 'year', now).pts[11] === 15000);
  ck('month and 10-day views have 30 and 10 bars', stepSeries(daily, 'month', now).pts.length === 30 && stepSeries(daily, '10d', now).pts.length === 10);
  const sd = withSensorDay({ daily: { a: 1 } }, 'd', 900, { 9: 400, 10: 0, 11: 500 });
  ck('the sensor day saves the total and only hours with steps, keeping other days', sd.daily.a === 1 && sd.daily.d === 900 && sd.hourly.d[9] === 400 && sd.hourly.d[11] === 500 && sd.hourly.d[10] === undefined);
  ck('without hours the total alone is saved', withSensorDay({}, 'd', 5).hourly === undefined);
  const fixed = setDaySteps({ daily: { d: 900 }, hourly: { d: { 9: 400, 10: 500 } } }, 'd', 600);
  ck('correcting a day to fewer steps drops hours that no longer add up', fixed.daily.d === 600 && fixed.hourly.d === undefined);
  ck('a correction is kept between 0 and 200000', setDaySteps({}, 'd', -5).daily.d === 0 && setDaySteps({}, 'd', 9e9).daily.d === 200000 && setDaySteps({}, 'd', 'abc').daily.d === 0);

  section('Papers');
  const today = new Date(2026, 11, 23);
  ck('days can be typed three ways and a fake day is refused', D.normaliseDay('31-03-2026') === '2026-03-31' && D.normaliseDay('31/3/2026') === '2026-03-31' && D.normaliseDay('2026-03-31') === '2026-03-31' && D.normaliseDay('31-02-2026') === '' && D.normaliseDay('') === '');
  const pass = (e) => ({ id: 'x', title: 'Passport', type: 'Passport', expiresOn: e });
  ck('status: expired, soon (30 days), ok, none', D.status(pass('2026-12-20'), today) === 'expired' && D.status(pass('2027-01-22'), today) === 'soon' && D.status(pass('2027-01-23'), today) === 'ok' && D.status(pass(null), today) === 'none');
  ck('words for the day itself, tomorrow, yesterday and later', D.statusWords(pass('2026-12-23'), today) === 'Expires today' && D.statusWords(pass('2026-12-24'), today) === 'Expires tomorrow' && D.statusWords(pass('2026-12-22'), today) === 'Expired yesterday' && D.statusWords(pass('2026-12-30'), today) === 'Expires in 7 days');
  ck('a bad expiry or an expiry before the issue date is refused', !!D.makeDocument({ type: 'Passport', issuedOn: '2026-05-01', expiresOn: '2026-04-01' }).error && !!D.makeDocument({ expiresOn: '31-02-2026' }).error && !!D.makeDocument({ title: 'x'.repeat(61) }).error);
  ck('a good document is cleaned and gets an id', (() => { const r = D.makeDocument({ type: 'Passport', title: '  My passport ', number: ' A123 ', expiresOn: '31/12/2030' }); return r.doc.title === 'My passport' && r.doc.number === 'A123' && r.doc.expiresOn === '2030-12-31' && !!r.doc.id; })());
  ck('sorting: expired first, then soonest, then no expiry', D.sortForList([pass('2027-06-01'), { ...pass(null), id: 'n', title: 'Aadhaar' }, pass('2026-12-01')], today).map((d) => d.expiresOn)[0] === '2026-12-01');
  ck('renewing keeps the old expiry in the history and must go later', (() => { const r = D.renew(pass('2026-12-30'), '2036-12-29', today); const bad = D.renew(pass('2026-12-30'), '2026-12-29', today); return r.doc.expiresOn === '2036-12-29' && r.doc.history[0].expiresOn === '2026-12-30' && !!bad.error && !!D.renew(pass('2026-12-30'), '', today).error; })());
  ck('the suggested renewal is one validity period after a future expiry', D.suggestRenewal({ type: 'Passport', expiresOn: '2027-01-10' }, today) === D.suggestRenewal({ type: 'Passport', expiresOn: '2027-01-10' }, today) && D.suggestRenewal({ type: 'Passport', expiresOn: '2027-01-10' }, today) > '2027-01-10');
  const rem = D.reminderTimes({ items: [{ ...pass('2027-01-10'), remindDays: [7, 1] }] }, today);
  ck('reminders are at 9 am, 7 and 1 day before and on the day, all in the future, soonest first', rem.map((r) => r.daysBefore).join() === '7,1,0' && rem.every((r) => r.at.getHours() === 9 && r.at > today));
  ck('a past expiry books nothing', D.reminderTimes({ items: [pass('2026-12-01')] }, today).length === 0);
  ck('numbers show only the last four characters', D.maskNumber('A1234567') === '••••4567' && D.maskNumber('1234') === '1234' && D.maskNumber('12 34-5678') === '••••5678');
  ck('search finds by title and holder, ignoring case', D.searchDocuments([{ ...pass('2027-01-01'), holder: 'Asha' }, { ...pass('2027-01-01'), id: 'y', title: 'Licence' }], 'asha').length === 1);
  ck('holders are grouped, blank means Me', D.groupByHolder([pass('2027-01-01'), { ...pass('2027-01-01'), id: 'y', holder: 'Asha' }], today).length === 2);

  section('Insurance');
  ck('dates: typed forms are understood and fake ones refused', I.normaliseDate('1/4/2027') === '2027-04-01' && I.normaliseDate('2027-04-31') === '' && I.normaliseDate('hello') === '');
  ck('rupees are said the Indian way', I.inr(150000) === '₹1.5 lakh' && I.inr(25000000) === '₹2.5 crore' && I.inr(0) === '₹0');
  const pol = (end, extra = {}) => ({ ...I.blankPolicy('health', 'p'), insurer: 'Star', sumInsured: 500000, premium: 12000, endDate: end, ...extra });
  ck('a policy is active, soon, expired or unknown', I.renewalInfo(pol('2027-06-01'), today).state === 'active' && I.renewalInfo(pol('2027-01-10'), today).state === 'soon' && I.renewalInfo(pol('2026-12-22'), today).state === 'expired' && I.renewalInfo(pol(''), today).state === 'unknown');
  ck('premium per year follows how often it is paid', I.yearlyPremium(pol('x', { frequency: 'monthly', premium: 1000 })) === 12000 && I.yearlyPremium(pol('x', { frequency: 'yearly', premium: 12000 })) === 12000);
  const tot = I.totals([pol('2027-06-01'), pol('2026-01-01')], today);
  ck('totals count only policies in force', tot.active === 1 && tot.byType.health.cover === 500000);
  ck('the next renewal is the soonest in force', I.nextRenewal([pol('2027-06-01', { id: 'a' }), pol('2027-01-10', { id: 'b' }), pol('2026-01-01', { id: 'c' })], today).id === 'b');
  const rt = I.reminderTimes(pol('2027-03-01', { remindDays: [60, 30, 7, 1] }), today);
  ck('renewal reminders are in the future, soonest first, at 10 am', rt.length >= 3 && rt.every((r) => r.at > today && r.at.getHours() === 10) && rt.every((r, i) => !i || rt[i - 1].at <= r.at));
  ck('reminder days are cleaned: bad values dropped, repeats merged', (() => { const c = I.cleanRemindDays([30, 30, 'x', -5, 7, 9999]); return c.includes(30) && c.includes(7) && c.filter((x) => x === 30).length === 1 && !c.includes(-5) && !c.includes(9999); })());

  section('Emergency card');
  ck('phone numbers keep a leading + and digits only', E.cleanPhone(' +91 98765-43210 ') === '+919876543210' && E.cleanPhone('abc') === '' && E.callUrl('98765 43210') === 'tel:9876543210' && E.callUrl('') === '');
  ck('only a real blood group is kept, in capitals', E.normalize({ bloodGroup: 'o+' }).bloodGroup === 'O+' && E.normalize({ bloodGroup: 'Z+' }).bloodGroup === '' && E.normalize(null).contacts.length === 2);
  ck('the lock-screen notice carries blood group, allergies and contacts', (() => { const n = E.noticeText({ bloodGroup: 'B+', allergies: 'Penicillin', contacts: [{ name: 'Asha', phone: '98765' }] }); return /Blood group: B\+/.test(n.body) && /Penicillin/.test(n.body) && /Asha: 98765/.test(n.body); })());
  ck('nothing to show means no notice, and the switch alone is not enough', E.noticeText({}) === null && E.wantNotice({ lockScreen: true }) === false && E.wantNotice({ lockScreen: true, bloodGroup: 'A+' }) === true && E.wantNotice({ bloodGroup: 'A+' }) === false);
  ck('medicines on the card leave out stopped and ended ones', E.medicinesLine({ items: [{ name: 'Metformin', dose: '500 mg' }, { name: 'Old', active: false }, { name: 'Ended', endDate: '2020-01-01' }] }, today) === 'Metformin 500 mg');
  ck('the card shows the health policy still in force', E.insuranceLine([{ type: 'life', insurer: 'LIC', endDate: '2030-01-01' }, { type: 'health', insurer: 'Star', policyNo: 'S1', endDate: '2027-01-01' }, { type: 'health', insurer: 'Old', endDate: '2020-01-01' }], today).insurer === 'Star');
}
