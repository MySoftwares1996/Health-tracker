import { egfrCkdEpi2021, kdigoStage, bpWeek, idrsScore, laiRisk, retestPlan, addMonths } from '../../src/logic/healthRisk.js';
import { assess, contextOf, rangeLines, normalBand, riskInputs } from '../../src/logic/healthMeasures.js';
import { toStandardUnit, readingsFromReport, backfillReportReadings } from '../../src/logic/labReports.js';

export async function run({ ck, section }) {
  section('Kidney: eGFR (CKD-EPI 2021) and KDIGO stage');
  // Worked by hand from the published equation: creatinine 1.07, age 29.
  ck('woman, 29, creatinine 1.07: eGFR 72', egfrCkdEpi2021(1.07, 29, 'female') === 72, egfrCkdEpi2021(1.07, 29, 'female'));
  ck('man, 29, creatinine 1.07: eGFR 96', egfrCkdEpi2021(1.07, 29, 'male') === 96, egfrCkdEpi2021(1.07, 29, 'male'));
  ck('man, 60, creatinine 0.8 (below κ uses the α power): eGFR 101', egfrCkdEpi2021(0.8, 60, 'male') === 101, egfrCkdEpi2021(0.8, 60, 'male'));
  ck('no sex, or a child: no eGFR', egfrCkdEpi2021(1, 30, '') === null && egfrCkdEpi2021(0.5, 10, 'male') === null);
  ck('stages at their edges', kdigoStage(90).stage === 'G1' && kdigoStage(89).stage === 'G2' && kdigoStage(59).stage === 'G3a' && kdigoStage(44).stage === 'G3b' && kdigoStage(29).stage === 'G4' && kdigoStage(14).stage === 'G5');
  const woman = contextOf({ dob: '1996-06-01', gender: 'Female' }, new Date(2025, 5, 29));
  const a = assess('creatinine', { value: 1.07 }, woman);
  ck('a creatinine reading is judged by its eGFR: G2 is borderline', a.level === 'borderline' && a.label === 'eGFR 72 · G2', a.label);
  ck('...and says G2 alone is not kidney disease', /not kidney disease/.test(a.detail));
  ck('the range lists the six stages, G5 under 15', rangeLines('creatinine', woman).length === 6 && rangeLines('creatinine', woman)[5].text === 'eGFR under 15');

  section('Lab values in other units');
  ck('creatinine 94.6 µmol/L is 1.07 mg/dL', toStandardUnit('creatinine', 94.6, 'µmol/L') === 1.07);
  ck('glucose 5.5 mmol/L is 99 mg/dL', toStandardUnit('sugarFasting', 5.5, 'mmol/L') === 99);
  ck('LDL 2.6 mmol/L is 101 mg/dL', toStandardUnit('ldl', 2.6, 'mmol/L') === 101);
  ck('HbA1c 48 mmol/mol is 6.5%', toStandardUnit('hba1c', 48, 'mmol/mol') === 6.5);
  ck('haemoglobin 135 g/L is 13.5 g/dL, and gm/dL is read as g/dL', toStandardUnit('hb', 135, 'g/L') === 13.5 && toStandardUnit('hb', 13.5, 'gm/dl') === 13.5);
  ck('an unknown unit is left out, not judged wrongly', toStandardUnit('ldl', 3, 'IU/L') === null);
  const rep = { id: 'r1', personId: 'me', date: '2025-06-29', lab: 'Thyrocare', tests: [{ name: 'Serum Creatinine', value: 1.07, unit: 'mg/dL', standardKey: null }, { name: 'Glucose', value: 5.5, unit: 'mmol/L', standardKey: 'sugarFasting' }] };
  const got = readingsFromReport(rep);
  ck('a report read before creatinine had a key still gives its reading', got.some((r) => r.kind === 'creatinine' && r.v.value === 1.07));
  ck('...and the mmol/L sugar is stored in mg/dL', got.find((r) => r.kind === 'sugarFasting').v.value === 99);
  const h1 = backfillReportReadings({ reports: [rep], readings: [{ id: 'r1-sugarFasting', kind: 'sugarFasting' }] });
  ck('old reports get their creatinine reading added once', h1.readings.filter((r) => r.kind === 'creatinine').length === 1 && h1.readings.length === 2);
  ck('...and not again (a deleted one stays deleted)', backfillReportReadings({ ...h1, readings: [] }) === null);

  section('7-day home blood pressure');
  const start = new Date(2026, 8, 1, 7, 0).toISOString();
  const bp = (day, hour, sys, dia) => ({ kind: 'bp', at: new Date(2026, 8, day, hour, 0).toISOString(), v: { sys, dia } });
  const rs = [bp(1, 7, 170, 100), bp(1, 7, 168, 99)];   // day 1: high, and left out
  for (let d = 2; d <= 7; d++) rs.push(bp(d, 7, 130, 82), bp(d, 7, 128, 80), bp(d, 19, 132, 84), bp(d, 19, 130, 82));
  const w = bpWeek(rs, start, new Date(2026, 8, 8, 9, 0));
  ck('days 2-7 averaged, day 1 dropped', w.counted === 24 && w.avg.sys === 130 && w.avg.dia === 82, JSON.stringify(w.avg));
  ck('130/82 at home is normal (under 135/85)', w.level === 'normal' && w.finished);
  ck('morning and evening are counted per day', w.days[1].morning === 2 && w.days[1].evening === 2 && w.days[0].morning === 2);
  const hi = bpWeek(rs.map((r) => (new Date(r.at).getDate() >= 2 ? { ...r, v: { sys: 138, dia: 80 } } : r)), start, new Date(2026, 8, 8, 9, 0));
  ck('a 138 average is high at home', hi.level === 'high');
  const few = bpWeek(rs.slice(0, 8), start, new Date(2026, 8, 9, 9, 0));
  ck('fewer than 12 counted readings: not judged', few.level === 'info' && /12 are needed/.test(few.label));
  ck('on day 1 it says day 1 is practice', /practice/.test(bpWeek([], start, new Date(2026, 8, 1, 20, 0)).label));
  ck('mid-week verdict says "so far"', /so far/.test(bpWeek(rs, start, new Date(2026, 8, 6, 9, 0)).label));

  section('Indian Diabetes Risk Score');
  const s1 = idrsScore({ age: 29, gender: 'male', waistCm: 92, familyDiabetes: 'one', exercise: 'one' });
  ck('29, waist 92 (man), one parent, one of exercise/work: 0+10+10+20 = 40 moderate', s1.score === 40 && s1.label === 'Moderate risk');
  ck('55, woman waist 95, both parents, no exercise: 100 high', idrsScore({ age: 55, gender: 'female', waistCm: 95, familyDiabetes: 'both', exercise: 'none' }).score === 100);
  ck('young, slim, active, no family history: 0 low', idrsScore({ age: 25, gender: 'female', waistCm: 70, familyDiabetes: 'none', exercise: 'both' }).level === 'normal');
  ck('without a waist reading it asks for one', idrsScore({ age: 40, gender: 'male', familyDiabetes: 'none', exercise: 'both' }).missing.includes('waist'));

  section('Heart risk (Lipid Association of India)');
  const base = { age: 29, gender: 'male', smoker: false, familyHeart: false, bpHigh: false, hdl: 45, diabetes: false, ascvd: false, ldl: 104 };
  ck('young, no factors: low, LDL target under 100', (() => { const r = laiRisk(base); return r.key === 'low' && r.ldlTarget === 100 && r.nonHdlTarget === 130 && r.ldlNow.atTarget === false; })());
  ck('two factors: moderate', laiRisk({ ...base, smoker: true, hdl: 35 }).key === 'moderate');
  ck('three factors: high, LDL under 70', (() => { const r = laiRisk({ ...base, smoker: true, hdl: 35, bpHigh: true }); return r.key === 'high' && r.ldlTarget === 70; })());
  ck('diabetes alone: high', laiRisk({ ...base, diabetes: true }).key === 'high');
  ck('diabetes with two factors: very high, LDL under 50', (() => { const r = laiRisk({ ...base, diabetes: true, smoker: true, bpHigh: true }); return r.key === 'veryHigh' && r.ldlTarget === 50; })());
  ck('LDL 190+: high even with no factor', laiRisk({ ...base, ldl: 195 }).key === 'high');
  ck('eGFR under 45: high', laiRisk({ ...base, egfr: 40 }).key === 'high');
  ck('a past heart attack: very high', laiRisk({ ...base, ascvd: true }).key === 'veryHigh');
  ck('age counts from 45 for men, 55 for women', laiRisk({ ...base, age: 50 }).factors.length === 1 && laiRisk({ ...base, age: 50, gender: 'female', hdl: 55 }).factors.length === 0);
  ck('unanswered questions are listed', laiRisk({ age: 40, gender: 'male' }).missing.join() === 'blood pressure,HDL,smoking,family history');

  section('Risk inputs from readings');
  const hm = { readings: [
    { id: '1', personId: 'p', kind: 'hba1c', at: '2025-06-29T08:00:00Z', v: { value: 6.7 } },
    { id: '2', personId: 'p', kind: 'bp', at: '2025-06-29T08:00:00Z', v: { sys: 142, dia: 88 } },
    { id: '3', personId: 'p', kind: 'cholTotal', at: '2025-06-29T08:00:00Z', v: { value: 210 } },
    { id: '4', personId: 'p', kind: 'hdl', at: '2025-06-29T08:00:00Z', v: { value: 40 } },
    { id: '5', personId: 'p', kind: 'creatinine', at: '2025-06-29T08:00:00Z', v: { value: 1.07 } },
  ] };
  const inp = riskInputs(hm, { id: 'p', dob: '1996-06-01', gender: 'Female' }, new Date(2026, 9, 4));
  ck('HbA1c 6.7 counts as diabetes, flagged as from one test', inp.diabetes && inp.diabetesFromLab);
  ck('BP 142/88 counts as high blood pressure', inp.bpHigh === true);
  ck('non-HDL is total minus HDL', inp.nonHdl === 170);
  ck('eGFR uses the age on the test day (29), not today', inp.egfr === 72, inp.egfr);
  ck('no BP reading and no medicines: not known', riskInputs({ readings: [] }, { id: 'q' }).bpHigh === null);

  section('Trend band and retest reminders');
  const adult = contextOf({ dob: '1990-01-01', gender: 'Male', heightCm: 170 }, new Date(2026, 9, 4));
  ck('fasting sugar band 70-100', normalBand('sugarFasting', adult).join() === '70,100');
  ck('HDL band from 40, open above', normalBand('hdl', adult)[0] === 40 && normalBand('hdl', adult)[1] === null);
  ck('weight band from Indian BMI 18.5-23 at 170 cm: 53.5-66.5 kg', normalBand('weight', adult).join() === '53.5,66.5', normalBand('weight', adult).join());
  ck('normal HbA1c: retest in 3 years (ADA)', retestPlan('hba1c', 'normal').months === 36 && !!retestPlan('hba1c', 'normal').source);
  ck('prediabetes: every year', retestPlan('sugarFasting', 'borderline').months === 12);
  ck('normal lipids: 5 years (NCEP)', retestPlan('ldl', 'normal').months === 60);
  ck('lipids out of range: 1 year, marked as the app default', retestPlan('ldl', 'high').months === 12 && retestPlan('ldl', 'high').source === null);
  ck('kidney G3b: every 6 months (KDIGO)', retestPlan('creatinine', 'low', 'G3b').months === 6);
  ck('31 Jan + 1 month is 28 Feb', addMonths(new Date(2026, 0, 31).toISOString(), 1).getDate() === 28);
}
