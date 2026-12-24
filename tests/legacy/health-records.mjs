import { recordsOf, allRecords, ageFrom, initialsOf, groupByMonth, placeRecord, mergeHealthRecords } from '../../src/logic/healthRecordsCore.js';

export async function run({ ck, section }) {
  section('Health Records: timelines, ages and moving a record');
  const doc = (id, date, extra = {}) => ({ id, title: id, date: new Date(date).toISOString(), note: '', attachments: [], ...extra });
  const amma = {
    id: 'p1', name: 'Amma Rao', dob: new Date(1960, 5, 15).toISOString(), doctors: [
      { id: 'd1', name: 'Dr. Rao', prescriptions: [doc('rx1', '2026-09-01')], reports: [doc('lab1', '2026-10-02')], vaccinations: [] },
      { id: 'd2', name: 'Apollo', prescriptions: [], reports: [], vaccinations: [doc('vac1', '2025-12-10')] },
    ],
  };
  const self = { id: 'p2', name: 'Self', doctors: [{ id: 'd3', name: 'Dr. K', prescriptions: [doc('rx2', '2026-10-03')], reports: [], vaccinations: [] }] };
  const mine = recordsOf(amma);
  ck('a person\'s records are newest first, with their doctor and kind', mine.map((r) => r.doc.id).join() === 'lab1,rx1,vac1' && mine[0].doctor.id === 'd1' && mine[0].docType === 'reports');
  const all = allRecords([amma, self]);
  ck('everyone\'s records together, newest first, with the person', all[0].doc.id === 'rx2' && all[0].patient.id === 'p2' && all.length === 4);
  ck('age in whole years, before and after the birthday', ageFrom(amma.dob, new Date(2026, 5, 14)) === 65 && ageFrom(amma.dob, new Date(2026, 5, 15)) === 66);
  ck('no date of birth, no age', ageFrom(null) === null && ageFrom('nonsense') === null);
  ck('initials from a name', initialsOf('Amma Rao') === 'AR' && initialsOf('self') === 'S' && initialsOf('') === '?');
  const groups = groupByMonth(mine);
  ck('grouped by month in order', groups.length === 3 && groups[0].rows[0].doc.id === 'lab1');

  const moved = placeRecord([amma, self], 'p1', { ...doc('rx1', '2026-09-01'), title: 'Fever visit' }, 'd2', 'reports');
  const m = moved[0];
  ck('a record moved to another doctor and kind is not left behind', !m.doctors[0].prescriptions.length && m.doctors[1].reports.length === 1 && m.doctors[1].reports[0].title === 'Fever visit');
  ck('...and carries its new doctor and kind', m.doctors[1].reports[0].doctorId === 'd2' && m.doctors[1].reports[0].docType === 'reports');
  ck('other people are untouched', moved[1] === self);
  const added = placeRecord([amma], 'p1', doc('new', '2026-10-04'), 'd1', 'vaccinations');
  ck('a new record is added under its doctor', added[0].doctors[0].vaccinations.length === 1 && recordsOf(added[0]).length === 4);
  ck('a record for a doctor removed meanwhile is not lost', placeRecord([amma], 'p1', doc('rx1', '2026-09-01'), 'gone', 'reports')[0] === amma);
  ck('existing backups still merge', mergeHealthRecords({ patients: [amma] }, { patients: [self] }).patients.length === 2);
}

export async function runExtra({ ck, section }) {
  const { bmiOf, healthyWeightRange, readMeasure, isEmail, isPhone, ageFrom } = await import('../../src/logic/profileCore.js');
  section('Profile: BMI, measurements and contact checks');
  const b = bmiOf(172, 70);
  ck('BMI from height and weight, with its band on the Indian cut-offs (23.7 is overweight)', b.value === 23.7 && b.band === 'Overweight' && !b.ok);
  ck('BMI bands', bmiOf(172, 50).band === 'Underweight' && bmiOf(172, 65).band === 'Healthy' && bmiOf(172, 72).band === 'Overweight' && bmiOf(172, 80).band === 'Obese');
  ck('no BMI without sensible numbers', bmiOf(0, 70) === null && bmiOf(172, '') === null);
  ck('healthy weight range for a height', healthyWeightRange(172) === '55-68 kg');
  ck('a typed measurement is read, comma decimals too', readMeasure('68,5', 10, 300) === 68.5 && readMeasure(' 172 ', 50, 250) === 172);
  ck('blank or out of range is rejected', readMeasure('', 10, 300) === null && readMeasure('900', 50, 250) === null && readMeasure('abc', 1, 9) === null);
  ck('email and phone checks (blank allowed)', isEmail('a@b.co') && !isEmail('a@b') && isEmail('') && isPhone('+91 98765 43210') && !isPhone('12ab') && isPhone(''));
  ck('age comes from the date of birth', ageFrom(new Date(1996, 5, 15).toISOString(), new Date(2026, 9, 4)) === 30);
}
