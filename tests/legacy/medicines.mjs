import { makeMedicine, parseTimes, dosesOn, markDose, todayStatus, adherence, lowStock, daysLeft, upcomingReminders, pruneLog, byPerson, reminderMessage, lowStockMessage, normalize, dayKey, shiftDay, takenOn } from '../../src/logic/medicineCore.js';
import { syncMedicineReminders, MEDICINE_KIND } from '../../src/logic/medicineNotify.js';
import { __live } from 'expo-notifications';

const K = (y, m, d) => dayKey(new Date(y, m - 1, d));
const T = K(2026, 10, 10);
const NOW = new Date(2026, 9, 10, 12, 0);

export async function run({ ck, section }) {
  section('Medicines: adding');
  ck('the times are read from a comma list, padded, sorted and de-duplicated', parseTimes('21:00, 8:00,8:00').join() === '08:00,21:00' && parseTimes('8.30').join() === '08:30');
  ck('a time that is not real is refused', parseTimes('25:00') === null && parseTimes('8am') === null && parseTimes('').length === 0);
  ck('a medicine needs a name and a time', !!makeMedicine({ times: '08:00' }).error && !!makeMedicine({ name: 'Dolo', times: '' }).error && !!makeMedicine({ name: 'Dolo', times: 'x' }).error);
  const r = makeMedicine({ name: ' Dolo 650 ', person: ' Amma ', dose: '1 tablet', times: '21:00,08:00', food: 'after', stock: '10', perDose: '1', refillAt: '' }, NOW);
  const dolo = { ...r.medicine, createdAt: new Date(2026, 9, 10, 0, 0).toISOString() };   // added early, so today's 8 am dose is due
  ck('a medicine is cleaned and given defaults', dolo.name === 'Dolo 650' && dolo.person === 'Amma' && dolo.times.join() === '08:00,21:00' && dolo.food === 'after' && dolo.startDate === T && dolo.endDate === null && dolo.stock === 10 && dolo.perDose === 1 && dolo.refillAt === 5 && dolo.active === true && dolo.id.startsWith('m'));
  ck('stock is optional, unknown food is "any"', makeMedicine({ name: 'x', times: '9:00', food: 'zz' }).medicine.stock === null && makeMedicine({ name: 'x', times: '9:00', food: 'zz' }).medicine.food === 'any');
  ck('bad dates are refused', !!makeMedicine({ name: 'x', times: '9:00', startDate: '2026-13-01' }).error && !!makeMedicine({ name: 'x', times: '9:00', startDate: '2026-10-10', endDate: '2026-10-01' }).error && !!makeMedicine({ name: 'x', times: '9:00', startDate: '10/10/2026' }).error);
  ck('bad numbers are refused', !!makeMedicine({ name: 'x', times: '9:00', stock: -1 }).error && !!makeMedicine({ name: 'x', times: '9:00', perDose: 0 }).error && !!makeMedicine({ name: 'x', times: '9:00', stock: 'abc' }).error);
  ck('editing keeps the id and the on/off switch', makeMedicine({ ...dolo, active: false }).medicine.id === dolo.id && makeMedicine({ ...dolo, active: false }).medicine.active === false);
  ck('missing state is treated as empty', JSON.stringify(normalize(undefined)) === '{"items":[],"log":{}}' && dosesOn(undefined, T).length === 0);

  section('Medicines: the day\'s doses');
  const vit = makeMedicine({ id: 'v', name: 'Vitamin D', person: 'Ravi', times: '08:00', startDate: K(2026, 10, 1), endDate: K(2026, 10, 12) }).medicine;
  const off = makeMedicine({ id: 'o', name: 'Old', times: '08:00', startDate: K(2026, 1, 1), active: false }).medicine;
  const later = makeMedicine({ id: 'l', name: 'Later', times: '08:00', startDate: K(2026, 11, 1) }).medicine;
  let s = { items: [dolo, vit, off, later], log: {} };
  const doses = dosesOn(s, T);
  ck('only active medicines inside their dates, by time then name', doses.map((d) => `${d.item.name}@${d.time}`).join() === 'Dolo 650@08:00,Vitamin D@08:00,Dolo 650@21:00');
  ck('a course ends after its end date', dosesOn(s, K(2026, 10, 13)).every((d) => d.item.id !== 'v') && takenOn(vit, K(2026, 10, 12)));

  s = markDose(s, T, dolo.id, '08:00', 'taken', NOW);
  const undone = markDose(s, T, dolo.id, '08:00', 'taken', NOW);
  const switched = markDose(s, T, dolo.id, '08:00', 'skipped', NOW);
  ck('skipping does not touch the stock', markDose({ items: [dolo], log: {} }, T, dolo.id, '21:00', 'skipped', NOW).items[0].stock === 10);
  ck('untracked stock stays untracked', markDose({ items: [vit], log: {} }, T, 'v', '08:00', 'taken', NOW).items[0].stock === null);
  const two = makeMedicine({ id: 't', name: 'Two', times: '8:00', stock: 1, perDose: 2 }).medicine;
  const tk = markDose({ items: [two], log: {} }, T, 't', '08:00', 'taken', NOW);
  ck('stock never goes below 0, and undo restores only what was taken', tk.items[0].stock === 0 && markDose(tk, T, 't', '08:00', null, NOW).items[0].stock === 1);
  ck('an unknown medicine changes nothing', JSON.stringify(markDose(s, T, 'nope', '08:00', 'taken', NOW)) === JSON.stringify(normalize(s)));
  s = markDose(s, T, 'v', '08:00', 'skipped', NOW);
  const st = todayStatus(s, T);
  ck('today\'s counts', st.total === 3 && st.taken === 1 && st.skipped === 1 && st.pending === 1 && st.doses.length === 3);

  section('Medicines: adherence and stock');
  let h = { items: [{ ...dolo, startDate: K(2026, 10, 1) }], log: {} };
  for (let i = 0; i < 7; i++) { const k = shiftDay(T, -i); h = markDose(h, k, dolo.id, '08:00', 'taken', NOW); }
  ck('adherence counts only doses already due (21:00 today not yet)', adherence(h, dolo.id, 7, NOW) === Math.round((7 / 13) * 100), `${adherence(h, dolo.id, 7, NOW)}`);
  ck('...days before the start date are not missed doses', adherence(h, dolo.id, 30, NOW) === Math.round((7 / 19) * 100), `${adherence(h, dolo.id, 30, NOW)}`);
  ck('nothing due yet is null, not 0', adherence({ items: [later], log: {} }, 'l', 7, NOW) === null && adherence(h, 'nope', 7, NOW) === null);
  ck('all taken is 100', adherence(markDose(markDose({ items: [dolo], log: {} }, T, dolo.id, '08:00', 'taken', NOW), T, dolo.id, '21:00', 'taken', NOW), dolo.id, 1, new Date(2026, 9, 10, 22)) === 100);
  ck('days left divides stock by the daily need', daysLeft(dolo) === 5 && daysLeft({ ...dolo, stock: 3 }) === 1 && daysLeft(vit) === null);
  const lowA = { ...dolo, id: 'a', stock: 4 }, lowB = { ...dolo, id: 'b', stock: 1, times: ['08:00'] };
  const ls = lowStock({ items: [lowA, lowB, dolo, { ...lowA, id: 'c', active: false }, { ...lowA, id: 'd', endDate: K(2026, 10, 1) }, vit] }, T);
  ck('low stock: active, still running, at or under the refill level, fewest days first', ls.map((x) => x.id).join() === 'b,a' && lowStock({ items: [{ ...dolo, stock: 5 }] }, T).length === 1);

  section('Medicines: reminders and tidying');
  const up = upcomingReminders(s, NOW, 2);
  ck('upcoming: the rest of today and tomorrow, skipping marked doses', up.map((u) => `${dayKey(u.at)} ${u.time} ${u.item.id}`).join('|') === [`${T} 21:00 ${dolo.id}`, `${K(2026, 10, 11)} 08:00 ${dolo.id}`, `${K(2026, 10, 11)} 08:00 v`, `${K(2026, 10, 11)} 21:00 ${dolo.id}`].join('|'), up.map((u) => u.time).join());
  ck('a reminder at exactly the dose time', up[0].at.getHours() === 21 && up[0].at.getMinutes() === 0);
  ck('one day ahead means today only', upcomingReminders(s, NOW, 1).length === 1);
  const msg = reminderMessage(dolo, '08:00');
  ck('the reminder names the medicine, dose, person and food', msg.title === '💊 Time for Dolo 650' && msg.body.includes('1 tablet') && msg.body.includes('Amma') && msg.body.includes('after food'));
  const lm = lowStockMessage({ items: [lowB] }, T);
  ck('the low-stock notice names what is running out', lm.title.includes('running low') && lm.body.includes('1 left') && lowStockMessage({ items: [dolo] }, T) === null);
  const old = { items: [dolo], log: { [K(2026, 1, 1)]: { [dolo.id]: { '08:00': { status: 'taken' } } }, [T]: { [dolo.id]: { '08:00': { status: 'taken' } }, gone: { '08:00': { status: 'taken' } } } } };
  const pr = pruneLog(old, 120, NOW);
  ck('pruning drops old days and deleted medicines', Object.keys(pr.log).join() === T && !pr.log[T].gone && !!pr.log[T][dolo.id]);
  const g = byPerson({ items: [dolo, vit, { ...vit, id: 'x', person: '', name: 'Zinc' }, { ...vit, id: 'y', person: 'Amma', name: 'B12' }] });
  ck('grouped by person, unnamed last', g.map((x) => x.person).join() === 'Amma,Ravi,' && g[0].items.map((x) => x.name).join() === 'B12,Dolo 650');

  section('Medicines: booking the notifications');
  const ahead = new Date(Date.now() + 365 * 86400000);
  ahead.setHours(12, 0, 0, 0);
  const aKey = dayKey(ahead);
  const live = () => __live().filter((n) => n.content.data?.kind === MEDICINE_KIND);
  const book = { items: [{ ...dolo, startDate: aKey, stock: 2 }], log: {} };
  await Promise.all([syncMedicineReminders(book, 'default', ahead), syncMedicineReminders(book, 'default', ahead)]);
  ck('re-booking twice at once leaves one set: 7 doses over four days + their 7 follow-ups + the next three days\' low-stock notices', live().length === 17 && live().filter((x) => x.content.data.followUp).length === 7, `${live().length}`);
  ck('booked in the tasks group with the medicine\'s title', live().every((n) => n.content.title.startsWith('💊')) && live().filter((n) => n.content.data.lowStock).length === 3);
  const n = await syncMedicineReminders(markDose(book, aKey, dolo.id, '21:00', 'taken', ahead), 'default', ahead);
  ck('a dose marked taken is not reminded, nor followed up', n === 15 && live().length === 15 && !live().some((x) => x.content.data.day === aKey && x.content.data.time === '21:00'));
  await syncMedicineReminders(undefined, 'default', ahead);
  ck('no medicines clears them all', live().length === 0);
}
