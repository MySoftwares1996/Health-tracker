import fs from 'node:fs';
import { familyPeople, personView, nameKey, personKeyOf, initialsOf, healthPackSpec, countsLine } from '../../src/logic/familyCore.js';
import { calendarMonth, shiftMonth, MAX_DOTS } from '../../src/logic/calendarCore.js';
import { shortDate, dayMonth, monthYear, weekdayLong, weekdayShort, dateYear, toDate } from '../../src/logic/dateText.js';
import { dateKicker, shortDate as todayShort } from '../../src/logic/todayCore.js';
import { setLanguage, translate } from '../../src/logic/i18n.js';
import { SECTIONS } from '../../src/logic/dashboardLayout.js';
import { EXTRA_SCREENS } from '../../src/logic/extraScreens.js';

const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const NOW = new Date(2026, 9, 24, 11, 0);

function sample() {
  return {
    profile: { displayName: 'Ravi Kumar' },
    medicines: { items: [
      { id: 'm1', name: 'Metformin', person: '', dose: '500 mg', times: ['08:00'], active: true, stock: 6, perDose: 1 },
      { id: 'm2', name: 'Calpol', person: 'Anu', dose: '5 ml', times: ['09:00', '21:00'], active: true, stock: 30, perDose: 1 },
      { id: 'm3', name: 'Old', person: ' ANU ', times: ['09:00'], active: false },
      { id: 'm4', name: 'BP tablet', person: 'Amma', times: ['07:00'], active: true },
    ], log: {} },
    healthMeasures: { people: [{ id: 'p1', name: 'Amma', relation: 'Mother', dob: '1960-01-01' }], readings: [
      { id: 'r1', personId: 'p1', kind: 'bp', at: new Date(2026, 9, 20, 8).toISOString(), v: { sys: 160, dia: 100 } },
    ] },
    healthRecords: { patients: [
      { id: 'pt1', name: 'Anu', relation: 'Daughter', doctors: [{ id: 'dr1', name: 'Dr Rao', prescriptions: [{ id: 'rx1', title: 'Fever', date: '2026-10-01' }], reports: [{ id: 'rp1', title: 'Blood test', date: '2026-10-10' }], vaccinations: [] }] },
      { id: 'pt0', name: 'Ravi', relation: 'Self', doctors: [{ id: 'dr2', name: 'Dr Sen', prescriptions: [{ id: 'rx2', title: 'Cold', date: '2026-09-01' }], reports: [], vaccinations: [] }] },
    ] },
    documents: { items: [
      { id: 'd1', type: 'Passport', title: '', holder: '', expiresOn: '2026-11-10' },
      { id: 'd2', type: 'Aadhaar', title: 'Anu Aadhaar', holder: 'anu', expiresOn: '' },
      { id: 'd3', type: 'PUC', title: 'Car PUC', holder: 'Me', expiresOn: '2027-12-01' },
    ] },
    insurance: { policies: [
      { id: 'i1', type: 'health', insurer: 'Star', name: 'Family floater', holder: 'Ravi Kumar', insured: 'Ravi, Anu & Amma', endDate: '2026-11-05' },
      { id: 'i2', type: 'term', insurer: 'LIC', name: 'Term', holder: '', insured: '', endDate: '2030-01-01' },
    ] },
    occasions: { items: [
      { id: 'o1', name: 'Anu', kind: 'birthday', date: '2018-10-24' },
      { id: 'o2', name: 'Leap', kind: 'birthday', date: '2000-02-29' },
    ] },
    todos: { items: [{ id: 't1', title: 'Call bank', remindAt: new Date(2026, 9, 24, 15, 0).toISOString() }, { id: 't2', title: 'Later', remindAt: new Date(2026, 10, 3, 9, 0).toISOString() }] },
    deliveries: { items: [{ id: 'dl1', name: 'Milk', qty: 1, unit: 'L', price: 60, days: [0, 1, 2, 3, 4, 5, 6], every: 1, start: '2026-10-01', time: '07:00' }], marks: {} },
  };
}

export async function run({ ck, section }) {
  setLanguage('en');
  section('Date text in Telugu and Hindi');
  const d = new Date(2026, 9, 24);                          // Saturday
  ck('English short / long forms', shortDate(d, 'en') === '24 Oct' && dayMonth(d, 'en') === '24 October' && monthYear(d, 'en') === 'October 2026' && weekdayLong(d, 'en') === 'Saturday' && dateYear(d, 'en') === '24 Oct 2026');
  ck('Telugu names', dayMonth(d, 'te') === '24 అక్టోబర్' && weekdayLong(d, 'te') === 'శనివారం' && monthYear(d, 'te') === 'అక్టోబర్ 2026' && shortDate(d, 'te') === '24 అక్టో');
  ck('Hindi names', dayMonth(d, 'hi') === '24 अक्टूबर' && weekdayLong(d, 'hi') === 'शनिवार' && monthYear(d, 'hi') === 'अक्टूबर 2026');
  ck('every month and weekday has a name in all three languages', [0, 1, 2, 3, 4, 5, 6].every((i) => ['en', 'te', 'hi'].every((l) => weekdayShort(i, l) && weekdayLong(new Date(2026, 9, 18 + i), l))) && Array.from({ length: 12 }, (_, i) => i).every((i) => ['en', 'te', 'hi'].every((l) => shortDate(new Date(2026, i, 5), l).length > 2 && dayMonth(new Date(2026, i, 5), l).length > 2)));
  ck('a day text reads as that local day; a bad one is empty', shortDate('2026-03-05', 'en') === '5 Mar' && shortDate('nope', 'en') === '' && toDate(null) === null);
  setLanguage('te');
  ck('the app language is the default', shortDate(d) === '24 అక్టో' && dateKicker(d) === 'శనివారం, 24 అక్టోబర్' && todayShort(d) === '24 అక్టో');
  setLanguage('hi');
  ck('Hindi kicker', dateKicker(d) === 'शनिवार, 24 अक्टूबर');
  setLanguage('en');
  ck('English kicker and short date unchanged', dateKicker(d) === 'Saturday, 24 October' && todayShort(d) === '24 Oct');

  section('Family: people across the tools');
  const db = sample();
  ck('names are matched when normalised', nameKey('  Ravi  K. ') === 'ravi k' && personKeyOf(db, '') === 'me' && personKeyOf(db, 'Self') === 'me' && personKeyOf(db, 'ravi kumar') === 'me' && personKeyOf(db, ' ANU ') === 'anu');
  const people = familyPeople(db, NOW);
  ck('Self first, then everyone once', people[0].key === 'me' && people[0].self && people.map((p) => p.key).join() === 'me,amma,anu', people.map((p) => p.key).join());
  const me = people[0], anu = people.find((p) => p.key === 'anu'), amma = people.find((p) => p.key === 'amma');
  ck('counts: medicines active only', me.meds === 1 && anu.meds === 1 && amma.meds === 1);
  ck('counts: records, documents', anu.records === 2 && me.records === 1 && me.documents === 2 && anu.documents === 1);
  ck('counts: upcoming dates within 60 days (passport, health policy, low stock)', me.upcoming === 3 && amma.upcoming === 1, `${me.upcoming} ${amma.upcoming}`);
  ck('relation kept from the first tool that has it', anu.relation === 'Daughter' && amma.relation === 'Mother' && me.relation === 'Self');
  ck('the name "Me" and "Ravi" are one person (profile name)', people.filter((p) => p.self).length === 1 && me.name === 'Ravi');
  const pv = personView(db, 'anu', NOW);
  ck('person view lists medicines (active first), records newest first', pv.medicines.map((m) => m.title).join() === 'Calpol,Old' && pv.records.map((r) => r.title).join() === 'Blood test,Fever');
  ck('rows carry the tool and the openId', pv.medicines[0].tool === 'Medicines' && pv.medicines[0].openId === 'm2' && pv.records[0].tool === 'HealthRecords' && pv.records[0].openId === 'rp1' && pv.documents[0].tool === 'Documents' && pv.documents[0].openId === 'd2');
  ck('insurance matches a name inside a list, and a blank holder is yours', personView(db, 'anu', NOW).insurance.map((p) => p.openId).join() === 'i1' && personView(db, 'me', NOW).insurance.map((p) => p.openId).join() === 'i1,i2');
  ck('a record has the doctor and the date in its line', /Dr Rao/.test(pv.records[0].sub) && /10 Oct 2026/.test(pv.records[0].sub));
  ck('an unknown person gives an empty view, not an error', personView(db, 'nobody', NOW).counts.records === 0 && personView({}, 'me', NOW).medicines.length === 0 && familyPeople({}, NOW).length === 1);
  const before = JSON.stringify(db); familyPeople(db, NOW); personView(db, 'me', NOW); healthPackSpec(db, 'amma', NOW);
  ck('nothing in the data is changed', JSON.stringify(db) === before);
  ck('counts line and initials', countsLine(anu) === '1 medicines · 2 records · 1 documents' && countsLine({}) === 'Nothing saved yet' && initialsOf('Ravi Kumar') === 'RK' && initialsOf('amma') === 'A' && initialsOf('') === '?');

  section('Family: the health pack');
  const pack = healthPackSpec(db, 'amma', NOW);
  const heads = pack.sections.map((s) => s.heading);
  ck('pack has readings, flagged values, medicines, insurance, documents and the note last', ['Readings', 'Flagged readings', 'Medicines', 'Insurance', 'Documents'].every((h) => heads.includes(h)) && heads[heads.length - 1] === 'Please note', heads.join());
  ck('pack title and person', pack.title === 'Health pack' && /Amma/.test(pack.subtitle));
  const packNoHealth = healthPackSpec({ medicines: { items: [{ id: 'x', name: 'Zinc', person: 'Guest', times: ['08:00'], active: true }] } }, 'guest', NOW);
  ck('a person known only from a medicine still gets a pack (not yours)', /Guest/.test(packNoHealth.subtitle) && JSON.stringify(packNoHealth).includes('Zinc') && !packNoHealth.sections.some((x) => x.heading === 'Readings'));

  section('Calendar');
  const cal = calendarMonth(db, 2026, 10, NOW);
  const day = (n) => cal.days[n - 1];
  ck('month shape', cal.count === 31 && cal.first === 4 && cal.days.length === 31 && cal.key === '2026-10');
  ck('24 Oct holds the birthday', ['Occasions'].every((t) => day(24).items.some((x) => x.tool === t)), day(24).items.map((x) => x.tool).join());
  ck('rows have the Today row shape', day(24).items.every((x) => x.key && x.tool && x.kind && x.title && 'sub' in x && 'at' in x && x.group));
  ck('birthday says how old', /turning|8 years/.test(day(24).items.find((x) => x.kind === 'occasion').sub) || /8/.test(day(24).items.find((x) => x.kind === 'occasion').sub));
  ck('expiry, policy end and refill dates are placed, and old bills are not', !day(5).items.some((x) => x.title === 'Rent') && calendarMonth(db, 2026, 11, NOW).days[9].items.some((x) => x.title === 'Passport') && calendarMonth(db, 2026, 11, NOW).days[4].items.some((x) => x.kind === 'insurance') && cal.days.some((x) => x.items.some((i) => i.kind === 'refill' && i.title === 'Metformin')));
  ck('Milk & Water bill on the last day', day(31).items.some((x) => x.kind === 'delivery'));
  ck('dots: distinct sources, at most 3, with a count of the rest', day(24).dots.length === 1 && day(24).more === 0 && new Set(day(24).dots).size === day(24).dots.length && day(1).dots.length <= MAX_DOTS);
  ck('a day with nothing has no dots', day(2).items.length === 0 && day(2).dots.length === 0);
  ck('29 Feb falls on 28 Feb in a common year, on 29 in a leap year', calendarMonth(db, 2027, 2, NOW).days[27].items.some((x) => x.title === 'Leap') && calendarMonth(db, 2028, 2, NOW).days[28].items.some((x) => x.title === 'Leap'));
  ck('a tool switched off is left out', !calendarMonth(db, 2026, 10, NOW, { blocked: ['Todo'] }).days[23].items.some((x) => x.tool === 'Todo'));
  ck('odd or empty data does not break it', calendarMonth({}, 2026, 10, NOW).days.every((x) => x.items.length === 0) && calendarMonth({ todos: { items: [{ id: 'z' }] } }, 2026, 10, NOW).count === 31);
  ck('month navigation wraps the year', shiftMonth(2026, 12, 1).year === 2027 && shiftMonth(2026, 12, 1).month === 1 && shiftMonth(2026, 1, -1).month === 12 && shiftMonth(2026, 1, -1).year === 2025);

  section('Family and Calendar: pages, entry points, words');
  const keys = SECTIONS.flatMap((s) => s.items).map((i) => i.key);
  ck('tools registered once each', keys.filter((k) => k === 'Family').length === 1 && keys.filter((k) => k === 'CalendarView').length === 1 && /\bFamily: '/.test(src('src/toolIcons.js')) && /\bCalendarView: '/.test(src('src/toolIcons.js')) && (src('src/toolIcons.js').match(/\bFamily: '/g) || []).length === 2 && (src('src/toolIcons.js').match(/\bCalendarView: '/g) || []).length === 2);
  ck('routes registered', EXTRA_SCREENS.some((e) => e.name === 'Family') && EXTRA_SCREENS.some((e) => e.name === 'CalendarView'));
  const fam = src('src/screens/Family.js'), calv = src('src/screens/CalendarView.js');
  ck('screens use theme colours only, no literals', !/#[0-9a-fA-F]{3,8}\b/.test(fam) && !/#[0-9a-fA-F]{3,8}\b/.test(calv) && !/rgba?\(/.test(fam + calv));
  ck('screens label their pressables', (fam.match(/<Pressable/g) || []).length <= (fam.match(/accessibilityRole/g) || []).length && (calv.match(/<Pressable/g) || []).length <= (calv.match(/accessibilityRole/g) || []).length);
  const words = ['Family', 'Calendar', 'Today', 'Share health pack (PDF)', 'Medicines', 'Records', 'Documents', 'Insurance', 'Nothing saved yet', 'Nothing on this day', 'Previous month', 'Next month', 'Bill due', 'Policy ends', 'Service due', 'Refill needed', 'Milk & Water bill', 'Half day', 'Expires', 'Health pack', 'Coming up', '{n} medicines', '{n} records', '{n} documents', '{n} people', '{n} dates coming up', '{n} years', '{n} items', 'Each person: medicines, records, documents, insurance', 'Every date in one month: bills, birthdays, expiries'];
  ck('Telugu and Hindi rows exist for every word on the pages', words.every((w) => translate(w, 'te') !== w && translate(w, 'hi') !== w), words.filter((w) => translate(w, 'te') === w).join());
}
