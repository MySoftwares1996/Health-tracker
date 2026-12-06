import { doctorReport } from '../../src/logic/doctorReport.js';
import { similarMedicines, makeMedicine, followUps, followUpMessage, isMissed, missedCount, todayStatus, markDose, lowStock, daysLeft, dayKey, doseDate } from '../../src/logic/medicineCore.js';

export async function run({ ck, section }) {
  section('Medicines: follow-up, missed doses, refill 3 days ahead');
  const day = '2026-10-10';
  const { medicine: m } = makeMedicine({ name: 'Dolo', times: '08:00, 21:00', startDate: '2026-10-01', stock: 20, perDose: 1, refillAt: 2 });
  const s = { items: [m], log: {} };
  const at = (h, mi = 0) => new Date(2026, 9, 10, h, mi);
  ck('an unmarked dose gets one follow-up 30 minutes after its time', followUps(s, at(7), 1).some((f) => f.day === day && f.time === '08:00' && f.at.getTime() === at(8, 30).getTime()));
  ck('a marked dose gets none; one whose follow-up time has passed gets none', !followUps(markDose(s, day, m.id, '08:00', 'taken', at(8, 5)), at(8, 10), 1).some((f) => f.time === '08:00' && f.day === day) && !followUps(s, at(9), 1).some((f) => f.time === '08:00' && f.day === day));
  ck('a dose still unmarked 20 minutes after its time is followed up in 10 more', followUps(s, at(8, 20), 1).some((f) => f.time === '08:00' && f.day === day));
  ck('the follow-up asks whether it was taken', /Did you take Dolo/.test(followUpMessage(m, '08:00').title));
  const d = { time: '08:00' };
  ck('missed: unmarked an hour after its time, never when marked or sooner', !isMissed(d, day, at(8, 59)) && isMissed(d, day, at(9)) && !isMissed({ time: '08:00', status: 'taken' }, day, at(12)));
  const st = todayStatus(s, day, at(10));
  ck('today counts the missed morning dose, not the evening one', st.missed === 1 && st.doses[0].missed && !st.doses[1].missed);
  ck('missed count over the week', missedCount(s, m.id, 1, at(10)) === 1 && missedCount(markDose(s, day, m.id, '08:00', 'skipped', at(9)), m.id, 1, at(10)) === 0);
  const { medicine: r } = makeMedicine({ name: 'Vit', times: '08:00, 21:00', startDate: '2026-10-01', stock: 6, perDose: 1, refillAt: 1 });
  ck('refill warning when stock covers 3 days or fewer, even above the refill level', daysLeft(r) === 3 && lowStock({ items: [r] }, day).length === 1 && lowStock({ items: [{ ...r, stock: 8 }] }, day).length === 0);
  const mk = (name, person = '') => makeMedicine({ name, person, times: '08:00', startDate: '2026-10-01' }).medicine;
  const list = { items: [mk('Dolo 650 mg tablet'), mk('Vitamin D3 60000 IU', 'Amma')] };
  ck('the same medicine under another strength or form is flagged for the same person only', similarMedicines(list, { name: 'Dolo 500' }, day).length === 1 && similarMedicines(list, { name: 'DOLO tablets' }, day).length === 1 && similarMedicines(list, { name: 'Dolo', person: 'Amma' }, day).length === 0 && similarMedicines(list, { name: 'Crocin' }, day).length === 0 && similarMedicines(list, { id: list.items[0].id, name: 'Dolo 650' }, day).length === 0);
  const db = { medicines: { items: [{ ...m, active: true }], log: {} } };
  const rep = doctorReport(db, 'me', at(10));
  ck('the doctor summary says how each medicine was really taken', rep.taking.length === 1 && rep.taking[0].name === 'Dolo' && Number.isInteger(rep.taking[0].missed));
}
