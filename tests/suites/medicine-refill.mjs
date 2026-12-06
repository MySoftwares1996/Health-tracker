import { runsOutText } from '../../src/logic/medicineCore.js';

export async function run({ ck, section }) {
  section('Medicines: refill reminder');
  const dolo = { id: 'd', name: 'Dolo', stock: 6, times: ['08:00', '20:00'], perDose: 1, person: 'Amma' };
  const now = new Date(2026, 9, 7, 10, 0);
  ck('says when it runs out', /Dolo runs out in 3 days/.test(runsOutText(dolo, now)) && runsOutText({ ...dolo, stock: 0 }, now) === 'Dolo has run out' && runsOutText({ name: 'X' }, now) === null);
  
}
