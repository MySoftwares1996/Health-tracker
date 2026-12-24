import { ME, MEASURES, contextOf, assess, rangeLines, rangeBasis, readValues, formatReading, peopleOf, addReading, updateReading, removeReading, savePerson, removePerson, readingsOf, latestByKind, flagged, changeFromPrevious } from '../../src/logic/healthMeasures.js';
import { applyBackup, BACKUP_SECTIONS } from '../../src/logic/backup.js';
import { hasAnyData, DEFAULT_DB } from '../../src/logic/storeCore.js';

export async function run({ ck, section }) {
  section('Health Measures: vitals against age-based ranges');
  const now = new Date(2026, 9, 4);
  const adult = contextOf({ dob: '1990-05-01', gender: 'Male', heightCm: 170 }, now);
  const woman = contextOf({ dob: '1985-01-01', gender: 'Female' }, now);
  const child = contextOf({ dob: '2020-01-01' }, now);
  const baby = contextOf({ dob: '2026-08-20' }, now);
  const unknown = contextOf({}, now);
  const lv = (k, v, c) => assess(k, v, c).level;

  ck('age and sex are read from the person', adult.age === 36 && adult.gender === 'male' && adult.adult && child.age === 6 && !child.adult);
  ck('without a date of birth, adult ranges are used and it says so', unknown.adult && /date of birth/.test(rangeBasis(unknown)));
  ck('a baby\'s age is told in months', baby.months === 1 && /1 month old/.test(rangeBasis(baby)));

  ck('BP 118/76 is normal for an adult', lv('bp', { sys: 118, dia: 76 }, adult) === 'normal');
  ck('BP 125/78 is elevated', lv('bp', { sys: 125, dia: 78 }, adult) === 'borderline');
  ck('BP 135/85 is stage 1, 150/95 stage 2', assess('bp', { sys: 135, dia: 85 }, adult).label === 'High - stage 1' && assess('bp', { sys: 150, dia: 95 }, adult).label === 'High - stage 2');
  ck('BP 185/110 is a crisis', lv('bp', { sys: 185, dia: 110 }, adult) === 'veryHigh');
  ck('BP 85/55 is low', lv('bp', { sys: 85, dia: 55 }, adult) === 'low');
  ck('a 6-year-old\'s 100/60 is normal for their age', lv('bp', { sys: 100, dia: 60 }, child) === 'normal');
  ck('...but 125/80 is high for a 6-year-old (normal for an adult)', lv('bp', { sys: 125, dia: 80 }, child) !== 'normal');

  ck('pulse 110 is high for an adult but normal for a 6-year-old', lv('pulse', { value: 110 }, adult) === 'high' && lv('pulse', { value: 110 }, child) === 'normal');
  ck('pulse 140 is normal for a baby', lv('pulse', { value: 140 }, baby) === 'normal');
  ck('breathing 28/min is high for an adult, normal for a child', lv('resp', { value: 28 }, adult) === 'veryHigh' && lv('resp', { value: 28 }, child) === 'normal');
  ck('SpO2: 97 normal, 93 low, 89 very low', lv('spo2', { value: 97 }, adult) === 'normal' && lv('spo2', { value: 93 }, adult) === 'low' && lv('spo2', { value: 89 }, adult) === 'veryLow');

  ck('38.5 °C is a fever', lv('temp', { value: 38.5 }, adult) === 'high');
  ck('...and urgent for a baby under 3 months', lv('temp', { value: 38.5 }, baby) === 'veryHigh');

  ck('fasting sugar: 90 normal, 110 prediabetes, 130 diabetes range, 60 low', lv('sugarFasting', { value: 90 }, adult) === 'normal' && lv('sugarFasting', { value: 110 }, adult) === 'borderline' && lv('sugarFasting', { value: 130 }, adult) === 'high' && lv('sugarFasting', { value: 60 }, adult) === 'low');
  ck('after-meal sugar 130 is normal (the fasting mark would not be)', lv('sugarPP', { value: 130 }, adult) === 'normal');
  ck('HbA1c: 5.5 normal, 6.0 prediabetes, 7 diabetes range', lv('hba1c', { value: 5.5 }, adult) === 'normal' && lv('hba1c', { value: 6 }, adult) === 'borderline' && lv('hba1c', { value: 7 }, adult) === 'high');

  ck('HDL 45 is fine for a man, low for a woman', lv('hdl', { value: 45 }, adult) === 'normal' && lv('hdl', { value: 45 }, woman) === 'low');
  ck('total cholesterol 185 is fine for an adult, borderline for a child', lv('cholTotal', { value: 185 }, adult) === 'normal' && lv('cholTotal', { value: 185 }, child) === 'borderline');
  ck('triglycerides 120 are fine for an adult, high for a 6-year-old', lv('tg', { value: 120 }, adult) === 'normal' && lv('tg', { value: 120 }, child) === 'high');

  const w = assess('weight', { value: 80 }, adult);
  ck('weight gives a BMI band from the height, on Indian cut-offs', w.level === 'high' && /Grade III · BMI 27.7/.test(w.label) && /WHO: Overweight/.test(w.detail), w.label);
  ck('weight without a height is just recorded', lv('weight', { value: 80 }, contextOf({ dob: '1990-01-01' }, now)) === 'info');
  ck('BMI bands are not applied to children', lv('weight', { value: 25 }, { ...child, heightCm: 120 }) === 'info');

  ck('every measure has a range to show', MEASURES.every((m) => rangeLines(m.key, adult).length > 0));
  ck('ranges read as people write them', rangeLines('pulse', adult).some((l) => l.label === 'Normal' && l.text === '60-100 bpm') && rangeLines('weight', adult).some((l) => l.label === 'Normal' && l.text === '18.5-22.9 BMI'));
  ck('a child\'s pulse range differs from an adult\'s', rangeLines('pulse', child).find((l) => l.level === 'normal').text === '70-120 bpm');

  ck('a blank or silly reading is refused', !!readValues('pulse', { value: '' }).error && !!readValues('pulse', { value: '900' }).error && !!readValues('bp', { sys: '80', dia: '120' }).error);
  ck('BP is read and shown as top/bottom', formatReading('bp', readValues('bp', { sys: '120', dia: '80' }).v) === '120/80 mmHg');

  let h = { people: [], readings: [] };
  h = savePerson(h, { id: 'amma', name: 'Amma', dob: '1960-03-01', gender: 'Female' });
  h = addReading(h, { id: 'r1', personId: ME, kind: 'bp', at: '2026-10-01T08:00:00.000Z', v: { sys: 128, dia: 82 } });
  h = addReading(h, { id: 'r2', personId: ME, kind: 'bp', at: '2026-10-03T08:00:00.000Z', v: { sys: 118, dia: 76 } });
  h = addReading(h, { id: 'r3', personId: 'amma', kind: 'sugarFasting', at: '2026-10-02T08:00:00.000Z', v: { value: 140 } });
  ck('readings come newest first, per person', readingsOf(h, ME, 'bp').map((r) => r.id).join() === 'r2,r1' && readingsOf(h, 'amma').length === 1);
  ck('the latest of each kind', latestByKind(h, ME).bp.id === 'r2');
  ck('the change since last time', changeFromPrevious(h, ME, 'bp').text === '▼ 10 since last');
  const db = { profile: { displayName: 'Koti M', dob: '1996-01-01', gender: 'Male' }, steps: { heightCm: 172 }, healthMeasures: h };
  ck('"you" come first, from the profile', peopleOf(db)[0].id === ME && peopleOf(db)[0].name === 'Koti' && peopleOf(db)[0].heightCm === 172 && peopleOf(db)[1].name === 'Amma');
  const f = flagged(db, now);
  ck('only latest readings outside the range are flagged', f.length === 1 && f[0].person.name === 'Amma' && f[0].result.level === 'high');
  ck('a reading can be edited and deleted', readingsOf(updateReading(h, 'r2', { v: { sys: 150, dia: 95 } }), ME, 'bp')[0].v.sys === 150 && readingsOf(removeReading(h, 'r2'), ME, 'bp').length === 1);
  const gone = removePerson(h, 'amma');
  ck('removing a person removes their readings', !gone.people.length && gone.readings.every((r) => r.personId !== 'amma'));

  ck('Health Measures are in the backup', BACKUP_SECTIONS.includes('healthMeasures'));
  ck('...and an empty store for them on a fresh install', Array.isArray(DEFAULT_DB.healthMeasures.readings));
  const merged = applyBackup({ healthMeasures: { people: [], readings: [h.readings[0]] } }, { data: { healthMeasures: h } });
  ck('a restore merges readings by id without doubling', merged.healthMeasures.readings.length === 3 && merged.healthMeasures.people.length === 1);
  ck('readings count as data worth backing up', hasAnyData({ healthMeasures: h }) && !hasAnyData({ healthMeasures: { people: [], readings: [] } }));
}

export async function runExtra({ ck, section }) {
  const S = await import('../../src/logic/healthStandards.js');
  const H = await import('../../src/logic/healthMeasures.js');
  const L = await import('../../src/logic/labReports.js');
  section('Health standards: age groups, fever by method, water, steps, body, sleep, haemoglobin');
  const now = new Date(2026, 9, 4);
  const ctxOf = (p) => H.contextOf(p, now);
  const man = ctxOf({ dob: '1990-01-01', gender: 'Male', heightCm: 170 });
  const woman = ctxOf({ dob: '1996-01-01', gender: 'Female', heightCm: 160 });
  const old = ctxOf({ dob: '1950-01-01', gender: 'Female' });
  const baby = ctxOf({ dob: '2026-08-20' });
  const infant = ctxOf({ dob: '2026-05-01' });
  const kid = ctxOf({ dob: '2018-01-01', gender: 'Male' });
  ck('age groups from newborn to 65+', S.ageGroup(baby).key === 'infant' && S.ageGroup(ctxOf({ dob: '2026-09-20' })).key === 'newborn' && S.ageGroup(kid).key === 'child' && S.ageGroup(man).key === 'adult' && S.ageGroup(old).key === 'older');
  ck('age typed in years or months gives a date of birth', H.contextOf({ dob: S.dobFromAge(29, 'years', now) }, now).age === 29 && H.contextOf({ dob: S.dobFromAge(5, 'months', now) }, now).months === 5);

  const fc = (c, m, ctx, b) => S.feverCheck(c, m, ctx, b).level;
  ck('37.6 C by mouth: sources differ (borderline); 37.8 is a fever', fc(37.6, 'oral', man) === 'borderline' && fc(37.8, 'oral', man) === 'high');
  ck('the same 37.6 C under the arm is a fever', fc(37.6, 'armpit', man) === 'high');
  ck('rectal 38.0 C is a fever; 39.4 C means see a doctor for an adult', fc(38, 'rectal', man) === 'high' && fc(39.4, 'rectal', man) === 'veryHigh');
  ck('any fever under 3 months is urgent', fc(38, 'rectal', baby) === 'veryHigh' && /urgent/.test(S.feverCheck(38, 'rectal', baby).label));
  ck('a 5-month-old sees a doctor at 38.9 C', fc(38.5, 'rectal', infant) === 'high' && fc(38.9, 'rectal', infant) === 'veryHigh');
  ck('older adults: repeated mouth readings over 37.2 C are flagged (IDSA)', fc(37.4, 'oral', old) === 'borderline' && fc(37.4, 'oral', man) === 'normal');
  ck('older adults: a rise over 1.1 C from their usual is a fever', fc(37.6, 'armpit', old, 36.2) === 'high');
  ck('ear readings warn under 6 months', /not reliable under 6 months/.test(S.feverCheck(37, 'ear', baby).detail));
  ck('women are told about the post-ovulation rise', /ovulation/.test(S.feverCheck(37, 'oral', woman).detail) && !/ovulation/.test(S.feverCheck(37, 'oral', man).detail));
  ck('97.6 F by mouth is normal', H.assess('temp', H.readValues('temp', { value: '97.6', method: 'oral' }).v, man).level === 'normal');
  ck('the method table converts the doctor limit for mouth and armpit', S.feverTable(man).find((r) => r.key === 'oral').converted && /38.9 C/.test(S.feverTable(man).find((r) => r.key === 'oral').doctor));

  const wm = S.waterNeeds(man, 70); const ww = S.waterNeeds(woman, 55);
  ck('water: EFSA minimum 2.5 L men / 2.0 L women, IOM upper', wm.minimum === 2500 && ww.minimum === 2000 && wm.upper === 3700 && ww.upper === 2700);
  ck('water target is 30-35 ml per kg for adults', wm.target[0] === 2100 && wm.target[1] === 2450);
  ck('water has the ~1 L an hour limit', wm.perHourMax === '0.8-1 L');
  ck('pregnancy +300 ml, breastfeeding +700 ml', S.waterNeeds({ ...woman, pregnancy: 'p2' }).minimum === 2300 && S.waterNeeds({ ...woman, pregnancy: 'bf' }).minimum === 2700);
  ck('babies under 6 months: milk only', S.waterNeeds(baby).minimum === null);
  ck('heat adds a note, not a made-up amount', S.waterNeeds({ ...man, climate: 'hot' }, 70).minimum === 2500 && S.waterNeeds({ ...man, climate: 'hot' }, 70).notes.some((n) => /no guideline/.test(n)));

  const am = S.activityNeeds(man); const ao = S.activityNeeds(old);
  ck('steps: target 7,000; benefit levels off sooner from 60', am.steps.target === 7000 && am.steps.upper === 10000 && ao.steps.upper === 8000);
  ck('WHO minutes by age', /150-300 minutes/.test(am.minutes[0]) && ao.minutes.some((m) => /Balance/.test(m)) && /60 minutes/.test(S.activityNeeds(kid).minutes[0]) && S.activityNeeds(baby).steps === null);

  const b = S.bodyStandards(man, 72, 92);
  ck('BMI with both Indian and WHO bands', b.bmi === 24.9 && b.indian.label === 'Overweight (Grade I)' && b.who.label === 'Normal');
  ck('ideal weight ranges from the height', b.idealIndian.join() === '53,66' && b.idealWho.join() === '53,72');
  ck('waist over 90 cm is above the Indian limit for men', b.waist.level === 'borderline' && S.waistCheck(75, woman).level === 'normal');
  ck('children get growth-chart advice instead of BMI', S.bodyStandards(kid, 30).child);

  ck('sleep by age', S.sleepNeeds(man).min === 7 && S.sleepNeeds(old).max === 8 && S.sleepNeeds(kid).min === 9 && S.sleepNeeds(baby).max === 17);
  ck('haemoglobin: men 13, women 12, 2nd trimester 10.5 (WHO 2024)', S.hbStandard(man).cutoff === 13 && S.hbStandard(woman).cutoff === 12 && S.hbStandard({ ...woman, pregnancy: 'p2' }).cutoff === 10.5);
  ck('haemoglobin: 6-23 months 10.5; none under 6 months', S.hbStandard(ctxOf({ dob: '2025-10-01' })).cutoff === 10.5 && S.hbStandard(baby) === null);
  ck('Hb 11.5 is mild anaemia for a woman, moderate for a man... no: mild for both', H.assess('hb', { value: 11.5 }, woman).level === 'borderline' && H.assess('hb', { value: 11.5 }, man).level === 'borderline' && H.assess('hb', { value: 10 }, man).level === 'low');
  ck('Hb 15.5 is fine for a man, above the usual range for a woman', H.assess('hb', { value: 15.5 }, man).level === 'normal' && H.assess('hb', { value: 16.5 }, woman).level === 'high');

  section('Indian fever limits (IMNCI), °F by default, authoritative sources');
  ck('armpit: 37.4 C borderline, 37.5 C (99.5 F) fever, as IMNCI', fc(37.4, 'armpit', man) === 'borderline' && fc(37.5, 'armpit', man) === 'high');
  const newborn = ctxOf({ dob: '2026-09-10' });
  ck('a baby under 2 months at 36.2 C armpit: warm skin-to-skin and recheck', fc(36.2, 'armpit', newborn) === 'low' && /skin-to-skin/.test(S.feverCheck(36.2, 'armpit', newborn).detail));
  ck('...below 35.5 C is urgent', fc(35.3, 'armpit', newborn) === 'veryLow');
  ck('...37.0 C is normal, 37.5 C is an urgent fever', fc(37.0, 'armpit', newborn) === 'normal' && fc(37.5, 'armpit', newborn) === 'veryHigh');
  const r976 = S.readTemperature('97.6', 'F');
  ck('97.6 °F = 36.4 °C', r976.c === 36.4 && r976.f === 97.6 && !r976.corrected);
  ck('97.6 typed as °C is read as °F, not a deadly fever', S.readTemperature('97.6', 'C').c === 36.4 && S.readTemperature('97.6', 'C').corrected);
  ck('37.2 typed as °F is read as °C', S.readTemperature('37.2', 'F').c === 37.2 && S.readTemperature('37.2', 'F').corrected);
  ck('readings default to °F', H.readValues('temp', { value: '100.4' }).v.value === 38 && H.readValues('temp', { value: '200' }).error);
  const sources = Object.values(S.SOURCES);
  ck('every source says what kind of authority it is', sources.every((x) => x.kind && x.name));
  ck('no blogs or news sites as sources', sources.every((x) => !/epocrates|medicaldialogues|stlouischildrens|unimi|wikipedia|indianpediatrics/.test(x.url)));
  ck('glucose, HbA1c and Hb use the EFLM within-person variation', S.VARIATION.sugarFasting.cvi === 4.5 && S.VARIATION.hba1c.cvi === 1.9 && S.VARIATION.hb.cvi === 2.85);

  section('Comparing reports: reference change value');
  ck('LDL needs about a 24% change to be real', Math.abs(S.rcvOf('ldl') - 24.3) < 0.2, String(S.rcvOf('ldl')));
  const ldl = S.compareValues('ldl', 132, 104, 'borderline', 'normal');
  ck('LDL 132 -> 104 (-21%) is not yet a real change', !ldl.real && ldl.pct === -21.2 && /No real change/.test(ldl.verdict), JSON.stringify(ldl));
  ck('LDL 160 -> 110 is a real improvement', S.compareValues('ldl', 160, 110, 'high', 'normal').verdict === 'Got better');
  ck('HbA1c 5.4 -> 6.0 is a real worsening', S.compareValues('hba1c', 5.4, 6.0, 'normal', 'borderline').verdict === 'Got worse');
  ck('HDL going up is better', S.compareValues('hdl', 38, 52, 'low', 'normal').verdict === 'Got better');

  section('Lab reports: comparing');
  const me = { id: 'me', dob: '1996-01-01', gender: 'Male', heightCm: 170 };
  const report = L.toReport({ report: { lab: 'Thyrocare', collectedOn: '2025-06-29', patientAge: '29Y', patientSex: 'female' }, analysis: null, tests: [
    { name: 'LDL CHOLESTEROL - DIRECT', category: 'Lipid', value: 132, unit: 'mg/dL', refLow: null, refHigh: 100, refText: '< 100', flag: 'high', standardKey: 'ldl' },
    { name: 'HbA1c', category: 'Diabetes', value: 5.4, unit: '%', refLow: null, refHigh: 5.7, refText: 'Below 5.7', flag: 'normal', standardKey: 'hba1c' },
    { name: 'URIC ACID', category: 'Kidney', value: 7.29, unit: 'mg/dL', refLow: 3.2, refHigh: 6.1, refText: '3.2 - 6.1', flag: 'high', standardKey: 'other' },
  ] }, { person: me, fileName: 'r.pdf', now: new Date(2026, 9, 4, 10), id: 'r1' });
  ck('a report is saved with its tests, date and lab', report.date === '2025-06-29' && report.lab === 'Thyrocare' && report.tests.length === 3 && report.tests[2].standardKey === null);
  const rs = H.readingsOf({ readings: L.readingsFromReport(report) }, 'me');
  ck('standard tests become readings (LDL, HbA1c), others stay in the report', rs.length === 2 && rs.every((r) => r.reportId === 'r1'));

  const older = { ...report, id: 'r0', date: '2025-01-10', lab: 'Lal PathLabs', tests: [
    { ...report.tests[0], value: 160 }, { ...report.tests[1], value: 5.3 }, { ...report.tests[2], value: 5.9 }] };
  const cmp = L.compareReports(older, report, me, [older, report]);
  ck('different labs and a sex mismatch are warned about', cmp.warnings.some((w) => /Different labs/.test(w)) && cmp.warnings.some((w) => /report says female/.test(w)));
  const byKey = Object.fromEntries(cmp.rows.map((r) => [r.key, r]));
  ck('uric acid moving out of the lab range is "got worse", first in the list', byKey['uric acid'].verdict === 'Got worse' && cmp.rows[0].verdict === 'Got worse', JSON.stringify(cmp.rows.map((r) => [r.key, r.verdict])));
  ck('LDL 160 -> 132 (-17.5%) is within normal variation', /No real change/.test(byKey.ldl.verdict) && byKey.ldl.rcv > 24);
  ck('trend values come oldest first', byKey.ldl.history.join() === '160,132');

  await runExtra2({ ck, section });
}

export async function runExtra2({ ck, section }) {
  const H = await import('../../src/logic/healthMeasures.js');
  section('Health Measures fixes');
  const now = new Date(2026, 9, 4);
  const adult = H.contextOf({ dob: '1990-05-01', gender: 'Male' }, now);
  ck('150/55 is high blood pressure, not low (high is checked first)', H.assess('bp', { sys: 150, dia: 55 }, adult).label === 'High - stage 2');
  ck('...and 135/55 is stage 1', H.assess('bp', { sys: 135, dia: 55 }, adult).label === 'High - stage 1');
  ck('...while 85/55 is still low', H.assess('bp', { sys: 85, dia: 55 }, adult).level === 'low');

  // A child's old reading is judged by the age on that day.
  const kid = { id: 'k', dob: '2018-06-01' };
  const old = { kind: 'pulse', at: '2020-06-01T10:00:00.000Z', v: { value: 135 } };   // age 2: normal 90-150
  ck('a pulse of 135 at age 2 is normal then, though high for the child today', H.assessReading(old, kid).level === 'normal' && H.assess('pulse', { value: 135 }, H.contextOf(kid, now)).level !== 'normal');

  // A week-old fever stops counting.
  const db = { profile: { dob: '1990-01-01', gender: 'Male' }, steps: {}, healthMeasures: { people: [], readings: [
    { id: 't1', personId: 'me', kind: 'temp', at: new Date(2026, 8, 1).toISOString(), v: { value: 39, method: 'oral' } },
    { id: 'l1', personId: 'me', kind: 'ldl', at: new Date(2026, 0, 1).toISOString(), v: { value: 170 } },
  ] } };
  const f = H.flagged(db, now);
  ck('a fever from last month is no longer flagged; an old high LDL still is', f.length === 1 && f[0].reading.kind === 'ldl');
  ck('stale applies to passing states only', H.isStale(db.healthMeasures.readings[0], now) && !H.isStale(db.healthMeasures.readings[1], now));

  // Usual temperature per method.
  const h = { readings: [
    ...[36.0, 36.1, 36.2].map((v, i) => ({ id: `a${i}`, personId: 'me', kind: 'temp', at: `2026-09-0${i + 1}T08:00:00.000Z`, v: { value: v, method: 'armpit' } })),
    ...[36.8, 36.9, 37.0].map((v, i) => ({ id: `o${i}`, personId: 'me', kind: 'temp', at: `2026-09-1${i + 1}T08:00:00.000Z`, v: { value: v, method: 'oral' } })),
  ] };
  ck('the usual temperature is kept per method (armpit 36.1, mouth 36.9)', H.baselineTemp(h, 'me', 'armpit') === 36.1 && H.baselineTemp(h, 'me', 'oral') === 36.9);
  ck('a temperature typed for a toddler is saved as rectal when rectal is chosen', H.readValues('temp', { value: '100.4', unit: 'F', method: 'rectal' }).v.method === 'rectal');
}
