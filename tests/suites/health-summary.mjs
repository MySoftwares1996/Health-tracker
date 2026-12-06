import { healthSummary, summaryPeople, healthSummarySpec } from '../../src/logic/healthSummary.js';
import { lowStockLine, lowStockMessage, projectStock, refillStock, suggestedRefill, refillTimeOf, daysLeft, lowStock } from '../../src/logic/medicineCore.js';
import { simplePdfBase64 } from '../../src/logic/simplePdf.js';
import { readFileSync } from 'node:fs';

export async function run({ ck, section }) {
  section('Weekly health summary');
  const now = new Date(2026, 9, 24, 20, 0);   // Sat 24 Oct 2026
  const at = (d, h = 8) => new Date(2026, 9, d, h, 0).toISOString();
  const daily = {}; daily['2026-10-23'] = 6000; daily['2026-10-22'] = 8000; daily['2026-09-01'] = 99999;
  const db = {
    profile: { displayName: 'Koti Rao', dob: '1990-05-01', gender: 'male' },
    steps: { daily, goal: 8000 },
    water: { goalMl: 2000, log: { '2026-10-23': [{ id: 'a', at: at(23), ml: 1500 }, { id: 'b', at: at(23), ml: 500 }], '2026-10-22': [{ id: 'c', at: at(22), ml: 1000 }] } },
    healthMeasures: { people: [{ id: 'p1', name: 'Amma', relation: 'Mother', dob: '1960-01-01', gender: 'female' }], readings: [
      { id: '1', personId: 'me', kind: 'bp', at: at(20), v: { sys: 118, dia: 76 } },
      { id: '2', personId: 'me', kind: 'bp', at: at(22), v: { sys: 150, dia: 96 }, note: 'after climbing stairs' },
      { id: '3', personId: 'me', kind: 'bp', at: at(10), v: { sys: 110, dia: 70 } },
      { id: '4', personId: 'me', kind: 'sleep', at: at(23), v: { value: 6 } }, { id: '5', personId: 'me', kind: 'sleep', at: at(22), v: { value: 8 } },
      { id: '6', personId: 'p1', kind: 'weight', at: at(21), v: { value: 60 } },
    ] },
    medicines: { items: [{ id: 'm1', name: 'Telma 40', person: '', dose: '1 tablet', times: ['08:00'], active: true, startDate: '2026-09-01', stock: 6, perDose: 1 }, { id: 'm2', name: 'Calpol', person: 'Amma', times: ['20:00'], active: true }],
      log: { '2026-10-23': { m1: { '08:00': { status: 'taken' } } }, '2026-10-22': { m1: { '08:00': { status: 'taken' } } } } },
    healthRecords: { patients: [{ id: 'pt1', name: 'Koti Rao', relation: 'Self', doctors: [{ id: 'd1', name: 'Dr Rao', reports: [{ id: 'r1', title: 'Blood test', date: at(21), note: 'Vitamin D low' }, { id: 'r2', title: 'Old', date: new Date(2026, 5, 1).toISOString(), note: 'ancient' }], prescriptions: [], vaccinations: [] }] }] },
  };
  const s7 = healthSummary(db, 'me', 7, now);
  const bp = s7.vitals.find((v) => v.kind === 'bp');
  ck('7 days: three readings of 20, 22 and (not 10) -> two blood pressures', bp.n === 2 && bp.min === '118/76' && bp.max === '150/96' && bp.avg === '134/86');
  ck('the high reading is flagged', bp.flagged.length === 1 && s7.flagged.length === 1 && /150\/96/.test(s7.flagged[0].text));
  const s30 = healthSummary(db, 'me', 30, now);
  ck('30 days takes in the older reading', s30.vitals.find((v) => v.kind === 'bp').n === 3);
  ck('steps average over logged days in the window only', s7.steps.avg === 7000 && s7.steps.days === 2 && s7.steps.goal === 8000);
  ck('water average a day', s7.water.avgMl === 1500);
  ck('sleep average', s7.sleep.avg === 7 && s7.sleep.nights === 2);
  ck('medicine adherence over 7 days', s7.medicines.length === 1 && s7.medicines[0].name === 'Telma 40' && s7.medicines[0].adherence === 29);
  ck('notes: reading note and the record note in the window, not the old one', s7.notes.some((n) => /climbing stairs/.test(n.text)) && s7.notes.some((n) => /Vitamin D/.test(n.text)) && !s7.notes.some((n) => /ancient/.test(n.text)));
  const amma = healthSummary(db, 'p1', 7, now);
  ck('another person gets only their own figures', amma.vitals.length === 1 && amma.steps === null && amma.water === null && amma.medicines.map((m) => m.name).join() === 'Calpol' && amma.notes.length === 0);
  ck('people to pick from', summaryPeople(db).map((p) => p.name).join() === 'Koti,Amma');
  ck('empty period still gives sections and the disclaimer', healthSummary({}, 'me', 7, now).empty === true && s7.sections.some((x) => x.heading === 'Please note' && /not medical advice/.test(x.lines[0])));
  const say = (x) => `<${x}>`;
  ck('say translates headings', healthSummary(db, 'me', 7, now, say).sections[0].heading === '<Readings>');
  const pdf = await simplePdfBase64(healthSummarySpec(s7, (x) => x, now));
  ck('the PDF builds', Buffer.from(pdf, 'base64').subarray(0, 4).toString() === '%PDF' && pdf.length > 1500);

  section('Refill from stock');
  const item = { id: 'x', name: 'Dolo', times: ['08:00', '20:00'], perDose: 1, stock: 6, refillAt: 5 };
  ck('line: 6 left at 2 a day = about 3 days', lowStockLine(item) === 'Running low: 6 tablets left, about 3 days');
  ck('line: one tablet, less than a day', lowStockLine({ ...item, stock: 1 }) === 'Running low: 1 tablet left, less than a day');
  ck('line: out of stock and untracked', /Out of stock/.test(lowStockLine({ ...item, stock: 0 })) && lowStockLine({ ...item, stock: null }) === null);
  const half = { ...item, perDose: 0.5, stock: 6 };
  ck('per-dose use sets the days left', daysLeft(half) === 6 && daysLeft({ ...item, perDose: 2 }) === 1);
  ck('refill warns at 3 days even above the level', lowStock({ items: [{ ...item, stock: 40, refillAt: 5, times: ['08:00', '14:00', '20:00'], perDose: 5 }] }).length === 1);
  const r = refillStock({ items: [item], log: {} }, 'x', '30');
  ck('Refilled adds to the stock and remembers the amount', r.state.items[0].stock === 36 && r.state.items[0].lastRefill === 30 && suggestedRefill(r.state.items[0]) === 30);
  ck('a refill from nothing starts at the amount', refillStock({ items: [{ ...item, stock: null }] }, 'x', 10).state.items[0].stock === 10);
  ck('bad amounts and unknown medicines are refused', !!refillStock({ items: [item] }, 'x', '0').error && !!refillStock({ items: [item] }, 'x', 'abc').error && !!refillStock({ items: [item] }, 'nope', 5).error);
  ck('the suggestion is a month of doses', suggestedRefill(item) === 60);
  const after = refillStock({ items: [item] }, 'x', 60).state;
  ck('after a refill nothing is low and no notice', lowStock(after).length === 0 && lowStockMessage(after) === null);
  ck('look-ahead takes the doses off the stock', projectStock({ items: [item] }, 2).items[0].stock === 2 && projectStock({ items: [item] }, 9).items[0].stock === 0);
  ck('a medicine that runs low later gets its notice that day only', lowStockMessage({ items: [{ ...item, stock: 20 }] }) === null && lowStockMessage(projectStock({ items: [{ ...item, stock: 20 }] }, 8)) !== null);
  ck('refill time defaults to 10:00 and can be set', refillTimeOf({}) === '10:00' && refillTimeOf({ refillTime: '07:30' }) === '07:30' && refillTimeOf({ refillTime: 'x' }) === '10:00');
  const notify = readFileSync('src/medicineNotify.js', 'utf8');
  ck('notify books one notice a day at the chosen time and keeps the water-alarm filter', /refillTimeOf\(state\)/.test(notify) && /projectStock\(state, i\)/.test(notify) && /!isWaterAlarm\(id\)/.test(notify));
}
