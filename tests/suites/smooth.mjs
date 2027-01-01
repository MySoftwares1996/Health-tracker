/** Helpers that keep taps quick: plain date sorting and remembered answers. */
import { oldestFirst, newestFirst } from '../../src/logic/order.js';
import { memoLast } from '../../src/logic/memoLast.js';

export async function run({ ck, section }) {
  section('Sorting dates without localeCompare');
  const at = [];
  for (let i = 0; i < 500; i++) at.push(new Date(Date.UTC(2020, 0, 1) + ((i * 7919) % 500) * 86400000 * 3.7).toISOString());
  const times = ['21:00', '08:00', '08:30', '00:15', '08:00'];
  const same = (list, f, g) => JSON.stringify([...list].sort(f)) === JSON.stringify([...list].sort(g));
  ck('dates: the same order as before, oldest first', same(at, oldestFirst, (a, b) => a.localeCompare(b)));
  ck('dates: the same order as before, newest first', same(at, newestFirst, (a, b) => b.localeCompare(a)));
  ck('clock times: the same order as before', same(times, oldestFirst, (a, b) => a.localeCompare(b)));
  ck('a missing date does not break the sort', [undefined, '2026-01-01', null].sort(oldestFirst).length === 3 && oldestFirst(undefined, undefined) === 0);

  section('Remembered answers');
  let runs = 0;
  const sum = memoLast((db) => { runs++; return db.list.length; }, (db, day) => [db.list, day]);
  const list = [1, 2];
  ck('unrelated change: the answer is reused', sum({ list, water: 1 }, 'mon') === 2 && sum({ list, water: 2 }, 'mon') === 2 && runs === 1);
  ck('changed data: worked out again', sum({ list: [1, 2, 3] }, 'mon') === 3 && runs === 2);
  ck('a new day: worked out again', sum({ list: [1] }, 'tue') === 1 && runs === 3);
}
