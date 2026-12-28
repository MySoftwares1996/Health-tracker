/**
 * Health Measures: vital readings (blood pressure, pulse, sugar, cholesterol...) for you and your family,
 * each judged against the healthy range for that person's age and sex. Pure, so it is tested; the screen is
 * screens/HealthMeasures.js.
 *
 * Ranges are general adult / paediatric reference values, not a diagnosis:
 *   Blood pressure   ACC/AHA 2017 (adults and 13+); PALS normal ranges for younger children
 *   Pulse, breathing PALS / AHA resting ranges by age
 *   SpO2             95-100% normal, 90% and under needs care
 *   Temperature      36.1-37.2 C normal, 38 C fever; any fever under 3 months is urgent
 *   Blood sugar      ADA (fasting, 2 hours after a meal, random) and HbA1c
 *   BMI              WHO adult bands (South Asian note: overweight from 23)
 *   Cholesterol      NCEP ATP III for adults, NHLBI 2011 for under-20s
 *   Creatinine       judged by the eGFR it gives (CKD-EPI 2021) and its KDIGO stage - see healthRisk.js
 *
 * Stored as healthMeasures: { people: [{ id, name, relation, dob, gender, heightCm, activity, climate, pregnancy }],
 * readings: [{ id, personId, kind, at, v, note, reportId? }], reports (labReports.js), aiUsage }.
 * "You" are not in people: id ME, with dob / gender from the profile and height from steps.heightCm.
 */
import { newestFirst } from './order';
import { ageFrom } from './healthRecordsCore';
import { plausibleHeight } from './bodyLimits';
import { feverCheck, feverTable, methodOf, waistCheck, sleepNeeds, hbStandard, INDIAN_BMI, WHO_BMI, readTemperature } from './healthStandards';
import { egfrCkdEpi2021, kdigoStage, KDIGO_STAGES } from './healthRisk';

export const ME = 'me';
export const withDefaults = (h) => ({ ...(h || {}), people: (h && h.people) || [], readings: (h && h.readings) || [], reports: (h && h.reports) || [], aiUsage: (h && h.aiUsage) || [] });

/** Levels, mildest first after normal. */
export const LEVELS = {
  normal: { label: 'Normal', tone: 'ok' },
  borderline: { label: 'Borderline', tone: 'warn' },
  low: { label: 'Low', tone: 'warn' },
  high: { label: 'High', tone: 'danger' },
  veryLow: { label: 'Very low', tone: 'danger' },
  veryHigh: { label: 'Very high', tone: 'danger' },
  info: { label: 'Recorded', tone: 'textDim' },
};
export const isUrgent = (level) => level === 'veryLow' || level === 'veryHigh';

/* ---------- the measures ---------- */

const F = (key, label, min, max) => ({ key, label, min, max });
export const MEASURES = [
  { key: 'bp', group: 'Heart', icon: '🫀', label: 'Blood pressure', unit: 'mmHg', fields: [F('sys', 'Systolic (top)', 40, 300), F('dia', 'Diastolic (bottom)', 20, 200)] },
  { key: 'pulse', group: 'Heart', icon: '💓', label: 'Pulse (resting)', unit: 'bpm', fields: [F('value', 'Beats a minute', 20, 250)] },
  { key: 'spo2', group: 'Breathing', icon: '🫁', label: 'Oxygen (SpO₂)', unit: '%', fields: [F('value', 'SpO₂', 50, 100)] },
  { key: 'resp', group: 'Breathing', icon: '🌬️', label: 'Breathing rate', unit: '/min', fields: [F('value', 'Breaths a minute', 4, 90)] },
  { key: 'temp', group: 'Body', icon: '🌡️', label: 'Temperature', unit: '°C', fields: [F('value', 'Reading', 25, 115)] },
  { key: 'weight', group: 'Body', icon: '⚖️', label: 'Weight & BMI', unit: 'kg', fields: [F('value', 'Weight (kg)', 1, 400)] },
  { key: 'waist', group: 'Body', icon: '📏', label: 'Waist', unit: 'cm', fields: [F('value', 'Waist (cm)', 30, 250)] },
  { key: 'sleep', group: 'Body', icon: '😴', label: 'Sleep', unit: 'h', fields: [F('value', 'Hours slept', 0, 24)] },
  { key: 'sugarFasting', group: 'Blood sugar', icon: '🍬', label: 'Sugar (fasting)', unit: 'mg/dL', fields: [F('value', 'mg/dL', 10, 900)] },
  { key: 'sugarPP', group: 'Blood sugar', icon: '🍽️', label: 'Sugar (2 h after meal)', unit: 'mg/dL', fields: [F('value', 'mg/dL', 10, 900)] },
  { key: 'sugarRandom', group: 'Blood sugar', icon: '🎲', label: 'Sugar (random)', unit: 'mg/dL', fields: [F('value', 'mg/dL', 10, 900)] },
  { key: 'hba1c', group: 'Blood sugar', icon: '📊', label: 'HbA1c', unit: '%', fields: [F('value', '%', 3, 20)] },
  { key: 'hb', group: 'Blood', icon: '🩸', label: 'Haemoglobin', unit: 'g/dL', fields: [F('value', 'g/dL', 2, 25)] },
  { key: 'cholTotal', group: 'Cholesterol', icon: '🧈', label: 'Total cholesterol', unit: 'mg/dL', fields: [F('value', 'mg/dL', 50, 600)] },
  { key: 'ldl', group: 'Cholesterol', icon: '🔻', label: 'LDL (bad)', unit: 'mg/dL', fields: [F('value', 'mg/dL', 10, 400)] },
  { key: 'hdl', group: 'Cholesterol', icon: '🔺', label: 'HDL (good)', unit: 'mg/dL', fields: [F('value', 'mg/dL', 5, 200)] },
  { key: 'tg', group: 'Cholesterol', icon: '🛢️', label: 'Triglycerides', unit: 'mg/dL', fields: [F('value', 'mg/dL', 10, 3000)] },
  { key: 'creatinine', group: 'Kidney', icon: '🫘', label: 'Creatinine (eGFR)', unit: 'mg/dL', fields: [F('value', 'mg/dL', 0.1, 20)] },
];
export const measureOf = (key) => MEASURES.find((m) => m.key === key);
export const GROUPS = [...new Set(MEASURES.map((m) => m.group))];

/* ---------- who the reading is for ---------- */

/** Whole months since `dob` (for the under-3-months fever rule), or null. */
function monthsFrom(dob, now = new Date()) {
  if (!dob) return null;
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dob));
  const b = ymd ? new Date(+ymd[1], +ymd[2] - 1, +ymd[3]) : new Date(dob);
  if (Number.isNaN(b.getTime()) || b > now) return null;
  let m = (now.getFullYear() - b.getFullYear()) * 12 + now.getMonth() - b.getMonth();
  if (now.getDate() < b.getDate()) m--;
  return Math.max(0, m);
}

/** Everyone measured, "you" first: [{ id, name, relation, dob, gender, heightCm, self }]. */
export function peopleOf(db) {
  const p = db?.profile || {};
  const hm = withDefaults(db?.healthMeasures);
  const meExtra = hm.me || {};                      // activity / climate / pregnancy for "you" (the rest is the profile)
  const me = { ...meExtra, id: ME, name: p.displayName ? String(p.displayName).split(' ')[0] : 'Me', relation: 'Self', dob: p.dob || null, gender: p.gender || '', heightCm: db?.steps?.heightCm || null, weightKg: db?.steps?.weightKg || null, self: true };
  return [me, ...hm.people];
}

/** What the ranges depend on: { age, months, gender, heightCm, adult, known }. Without a date of birth, adult ranges are used. */
export function contextOf(person, now = new Date()) {
  const age = ageFrom(person?.dob, now);
  const months = monthsFrom(person?.dob, now);
  const g = String(person?.gender || '').toLowerCase();
  const gender = g === 'male' || g === 'female' ? g : '';
  return {
    age, months, gender, heightCm: plausibleHeight(person?.heightCm), adult: age == null || age >= 18, known: age != null,
    activity: person?.activity || 'moderate', climate: person?.climate || 'moderate', pregnancy: gender === 'female' ? (person?.pregnancy || '') : '',
  };
}

/* ---------- ranges ---------- */

// A band list is ascending [upTo (exclusive), level, label]; the last band runs to Infinity.
const classify = (value, bands) => bands.find(([upTo]) => value < upTo) || bands[bands.length - 1];

/** Resting range by age for pulse / breathing, with very low / very high well outside it. */
const byAge = (table) => (ctx) => {
  const age = ctx.age == null ? 99 : ctx.age;
  const [lo, hi] = (table.find(([upTo]) => age < upTo) || table[table.length - 1]).slice(1);
  return [[Math.round(lo * 0.7), 'veryLow', 'Very low'], [lo, 'low', 'Low'], [hi + 1, 'normal', 'Normal'], [Math.round(hi * 1.3), 'high', 'High'], [Infinity, 'veryHigh', 'Very high']];
};
const PULSE = [[1, 100, 160], [3, 90, 150], [6, 80, 140], [13, 70, 120], [18, 60, 100], [Infinity, 60, 100]];
const RESP = [[1, 30, 60], [3, 24, 40], [6, 22, 34], [13, 18, 30], [18, 12, 20], [Infinity, 12, 20]];

const SUGAR_AFTER = [[54, 'veryLow', 'Very low'], [70, 'low', 'Low'], [140, 'normal', 'Normal'], [200, 'borderline', 'Prediabetes range'], [300, 'high', 'Diabetes range'], [Infinity, 'veryHigh', 'Very high']];

const BANDS = {
  pulse: byAge(PULSE),
  resp: byAge(RESP),
  spo2: () => [[91, 'veryLow', 'Very low - get care'], [95, 'low', 'Low'], [Infinity, 'normal', 'Normal']],
  sugarFasting: () => [[54, 'veryLow', 'Very low'], [70, 'low', 'Low'], [100, 'normal', 'Normal'], [126, 'borderline', 'Prediabetes range'], [250, 'high', 'Diabetes range'], [Infinity, 'veryHigh', 'Very high']],
  sugarPP: () => SUGAR_AFTER,
  sugarRandom: () => SUGAR_AFTER,
  hba1c: () => [[5.7, 'normal', 'Normal'], [6.5, 'borderline', 'Prediabetes range'], [10, 'high', 'Diabetes range'], [Infinity, 'veryHigh', 'Very high']],
  cholTotal: (ctx) => (ctx.age != null && ctx.age < 20
    ? [[170, 'normal', 'Acceptable'], [200, 'borderline', 'Borderline'], [Infinity, 'high', 'High']]
    : [[200, 'normal', 'Desirable'], [240, 'borderline', 'Borderline high'], [Infinity, 'high', 'High']]),
  ldl: (ctx) => (ctx.age != null && ctx.age < 20
    ? [[110, 'normal', 'Acceptable'], [130, 'borderline', 'Borderline'], [Infinity, 'high', 'High']]
    : [[100, 'normal', 'Optimal'], [130, 'normal', 'Near optimal'], [160, 'borderline', 'Borderline high'], [190, 'high', 'High'], [Infinity, 'veryHigh', 'Very high']]),
  hdl: (ctx) => {
    if (ctx.age != null && ctx.age < 20) return [[40, 'low', 'Low'], [45, 'borderline', 'Borderline'], [Infinity, 'normal', 'Acceptable']];
    const low = ctx.gender === 'female' ? 50 : 40;   // without a sex given, the men's (lower) mark
    return [[low, 'low', 'Low'], [60, 'normal', 'Normal'], [Infinity, 'normal', 'Good (protective)']];
  },
  tg: (ctx) => {
    if (ctx.age != null && ctx.age < 10) return [[75, 'normal', 'Acceptable'], [100, 'borderline', 'Borderline'], [Infinity, 'high', 'High']];
    if (ctx.age != null && ctx.age < 20) return [[90, 'normal', 'Acceptable'], [130, 'borderline', 'Borderline'], [Infinity, 'high', 'High']];
    return [[150, 'normal', 'Normal'], [200, 'borderline', 'Borderline high'], [500, 'high', 'High'], [Infinity, 'veryHigh', 'Very high']];
  },
  bmi: () => INDIAN_BMI,
  sleep: (ctx) => { const s = sleepNeeds(ctx); return [[s.min - 2, 'veryLow', 'Far too little'], [s.min, 'low', 'Too little'], [s.max + 0.1, 'normal', 'Enough'], [Infinity, 'borderline', 'More than needed']]; },
  hb: (ctx) => hbStandard(ctx)?.bands || null,
};

// Children's normal blood pressure (PALS): [age up to, sys low, sys high, dia low, dia high].
const CHILD_BP = [[1, 72, 104, 37, 56], [3, 86, 106, 42, 63], [6, 89, 112, 46, 72], [10, 97, 115, 57, 76], [13, 102, 120, 61, 80]];

function bpAssess(sys, dia, ctx) {
  if (ctx.age != null && ctx.age < 13) {
    const [, sl, sh, dl, dh] = CHILD_BP.find(([upTo]) => ctx.age < upTo);
    if (sys > sh + 15 || dia > dh + 15) return ['high', 'High for this age'];
    if (sys > sh || dia > dh) return ['borderline', 'Above normal for this age'];
    if (sys < sl || dia < dl) return ['low', 'Low for this age'];
    return ['normal', 'Normal for this age'];
  }
  if (sys > 180 || dia > 120) return ['veryHigh', 'Hypertensive crisis - get care now'];
  // High is checked before low: 150/55 is high blood pressure (a wide pulse pressure), not low.
  if (sys >= 140 || dia >= 90) return ['high', 'High - stage 2'];
  if (sys >= 130 || dia >= 80) return ['high', 'High - stage 1'];
  if (sys < 90 || dia < 60) return [sys < 70 || dia < 40 ? 'veryLow' : 'low', 'Low blood pressure'];
  if (sys >= 120) return ['borderline', 'Elevated'];
  return ['normal', 'Normal'];
}

export const bmiValue = (kg, heightCm) => {
  const h = Number(heightCm) / 100;
  return h > 0.5 && h < 2.6 && kg > 0 ? Math.round((kg / (h * h)) * 10) / 10 : null;
};

/**
 * How a reading compares with the healthy range for this person: { level, label, detail }.
 * `v` is the stored values ({ sys, dia } or { value }; temperature in °C).
 */
export function assess(kind, v, ctx) {
  const out = (level, label, detail = '') => ({ level, label, detail, tone: LEVELS[level].tone });
  if (!v) return out('info', 'Recorded');
  if (kind === 'bp') {
    const sys = Number(v.sys); const dia = Number(v.dia);
    if (!(sys > 0 && dia > 0)) return out('info', 'Recorded');
    const [level, label] = bpAssess(sys, dia, ctx);
    return out(level, label);
  }
  const n = Number(v.value);
  if (!Number.isFinite(n)) return out('info', 'Recorded');
  if (kind === 'temp') {
    const f = feverCheck(n, v.method || 'oral', ctx, ctx.baselineByMethod?.[v.method || 'oral'] ?? ctx.baselineC ?? null);
    return out(f.level, f.label, f.detail);
  }
  if (kind === 'creatinine') {
    const e = egfrOf(n, ctx);
    if (e == null) return out('info', 'Recorded', !ctx.known || !ctx.adult ? 'eGFR is worked out for adults - add a date of birth (18+).' : 'Add the sex to work out eGFR.');
    const st = kdigoStage(e);
    return out(st.level, `eGFR ${e} · ${st.stage}`, `${st.label} (KDIGO). CKD-EPI 2021, ${ctx.gender}, age ${ctx.age}.${st.stage === 'G2' ? ' G2 alone is not kidney disease - it counts only with protein in the urine or other kidney damage.' : ''}`);
  }
  if (kind === 'waist') {
    if (!ctx.adult) return out('info', 'Recorded', 'Waist limits are for adults.');
    const w = waistCheck(n, ctx);
    return out(w.level, w.label, w.ratio ? `Waist-to-height ${w.ratio} (keep under 0.5).` : 'Add a height for the waist-to-height check.');
  }
  if (kind === 'weight') {
    const bmi = bmiValue(n, ctx.heightCm);
    if (bmi == null) return out('info', 'Recorded', 'Add a height to see BMI.');
    if (!ctx.adult) return out('info', `BMI ${bmi}`, 'For under-18s BMI is read on growth charts - ask your doctor.');
    const [, level, label] = classify(bmi, INDIAN_BMI);
    const [, , who] = classify(bmi, WHO_BMI);
    return out(level, `${label} · BMI ${bmi}`, `Indian cut-offs (2025). WHO: ${who}.`);
  }
  const bandsOf = BANDS[kind];
  const bands = bandsOf && bandsOf(ctx);
  if (!bands) return out('info', 'Recorded', kind === 'hb' ? 'No WHO anaemia cut-off under 6 months - use the lab range.' : '');
  const [, level, label] = classify(n, bands);
  return out(level, label);
}

const fmt = (n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));

/** eGFR from a creatinine value for this person (null for children or without a sex). */
export const egfrOf = (scr, ctx) => egfrCkdEpi2021(scr, ctx?.age, ctx?.gender);

/** The healthy range for this person, as lines to show: [{ label, text, level }]. */
export function rangeLines(kind, ctx) {
  const m = measureOf(kind);
  if (!m) return [];
  if (kind === 'bp') {
    if (ctx.age != null && ctx.age < 13) {
      const [, sl, sh, dl, dh] = CHILD_BP.find(([upTo]) => ctx.age < upTo);
      return [{ label: 'Normal for this age', text: `${sl}-${sh} / ${dl}-${dh} mmHg`, level: 'normal' }];
    }
    return [
      { label: 'Low', text: 'under 90 / 60', level: 'low' },
      { label: 'Normal', text: 'under 120 / 80', level: 'normal' },
      { label: 'Elevated', text: '120-129 / under 80', level: 'borderline' },
      { label: 'High - stage 1', text: '130-139 or 80-89', level: 'high' },
      { label: 'High - stage 2', text: '140+ or 90+', level: 'high' },
      { label: 'Crisis', text: 'over 180 or over 120', level: 'veryHigh' },
    ];
  }
  if (kind === 'temp') {
    return feverTable(ctx).map((r) => ({ label: r.label, text: `normal ${r.normal} · fever ${r.fever}`, level: 'normal', sub: `See a doctor at ${r.doctor}${r.converted ? ' (converted)' : ''}` }));
  }
  if (kind === 'creatinine') {
    if (!ctx.known || !ctx.adult) return [{ label: 'eGFR', text: 'worked out for adults (18+) only', level: 'info' }];
    return KDIGO_STAGES.map((st, i) => ({ label: `${st.stage} ${st.label}`, text: i === 0 ? 'eGFR 90+' : st.from === 0 ? `eGFR under ${KDIGO_STAGES[i - 1].from}` : `eGFR ${st.from}-${KDIGO_STAGES[i - 1].from - 1}`, level: st.level }));
  }
  if (kind === 'waist') {
    if (!ctx.adult) return [{ label: 'Waist', text: 'limits are for adults', level: 'info' }];
    const male = ctx.gender === 'male';
    return [
      { label: 'Healthy (Indian)', text: `under ${male ? 90 : 80} cm`, level: 'normal' },
      { label: 'WHO high risk', text: `${male ? 102 : 88}+ cm`, level: 'high' },
      { label: 'Waist-to-height', text: ctx.heightCm ? `under ${Math.round(ctx.heightCm / 2)} cm (half your height)` : 'under half your height', level: 'normal' },
    ];
  }
  const bands = kind === 'weight' ? (ctx.adult ? INDIAN_BMI : null) : BANDS[kind] && BANDS[kind](ctx);
  if (!bands) return [{ label: kind === 'hb' ? 'Haemoglobin' : 'BMI', text: kind === 'hb' ? 'use the lab range under 6 months' : 'read on growth charts for under-18s', level: 'info' }];
  const unit = kind === 'weight' ? ' BMI' : ` ${m.unit}`;
  const step = ['temp', 'hba1c', 'weight', 'hb', 'sleep'].includes(kind) ? 0.1 : 1;   // measured to a decimal: 18.5-22.9, not 18.5-22
  let from = null;
  const lines = [];
  for (const [upTo, level, label] of bands) {
    const text = from == null ? `under ${fmt(upTo)}` : upTo === Infinity ? `${fmt(from)}+` : `${fmt(from)}-${fmt(Math.round((upTo - step) * 10) / 10)}`;
    lines.push({ label, text: text + unit, level });
    from = upTo;
  }
  return lines;
}

/** One line on whose ranges these are. */
export function rangeBasis(ctx) {
  if (!ctx.known) return 'Adult ranges - add a date of birth for age-based ones.';
  const who = ctx.age < 1 ? `${ctx.months} month${ctx.months === 1 ? '' : 's'} old` : `age ${ctx.age}`;
  return `Ranges for ${who}${ctx.gender ? `, ${ctx.gender}` : ''}.`;
}

/* ---------- reading the values typed ---------- */

/** The values typed for a measure as stored values, or { error }. */
export function readValues(kind, typed) {
  const m = measureOf(kind);
  if (!m) return { error: 'Unknown measure.' };
  const v = {};
  for (const f of m.fields) {
    if (kind === 'temp' && f.key === 'method') continue;
    const raw = String(typed?.[f.key] ?? '').replace(',', '.').trim();
    const n = Number(raw);
    if (!raw || !Number.isFinite(n)) return { error: `Enter the ${f.label.toLowerCase()}.` };
    if (n < f.min || n > f.max) return { error: `${f.label} should be between ${f.min} and ${f.max}.` };
    v[f.key] = Math.round(n * 10) / 10;
  }
  if (kind === 'temp') {
    const r = readTemperature(v.value, typed?.unit || 'F');
    if (!r) return { error: 'That temperature does not look right.' };
    v.value = r.c;
    v.method = methodOf(typed?.method).key;
    return { v, corrected: r.corrected, reading: r };
  }
  if (kind === 'bp' && v.dia >= v.sys) return { error: 'The top number (systolic) should be higher than the bottom one.' };
  return { v };
}

/** "120/80 mmHg", "98.6 °C"... */
export function formatReading(kind, v) {
  const m = measureOf(kind);
  if (!m || !v) return '';
  if (kind === 'bp') return `${fmt(Number(v.sys))}/${fmt(Number(v.dia))} ${m.unit}`;
  if (kind === 'temp') return `${fmt(Number(v.value))} °C (${fmt(Math.round(((Number(v.value) * 9) / 5 + 32) * 10) / 10)} °F) · ${methodOf(v.method).label}`;
  return `${fmt(Number(v.value))} ${m.unit}`;
}

/* ---------- the log ---------- */

export function addReading(h, r) {
  const cur = withDefaults(h);
  return { ...cur, readings: [...cur.readings, r] };
}
export function updateReading(h, id, patch) {
  const cur = withDefaults(h);
  return { ...cur, readings: cur.readings.map((r) => (r.id === id ? { ...r, ...patch } : r)) };
}
export function removeReading(h, id) {
  const cur = withDefaults(h);
  return { ...cur, readings: cur.readings.filter((r) => r.id !== id) };
}
export function savePerson(h, person) {
  const cur = withDefaults(h);
  const has = cur.people.some((p) => p.id === person.id);
  return { ...cur, people: has ? cur.people.map((p) => (p.id === person.id ? { ...p, ...person } : p)) : [...cur.people, person] };
}
/** A person goes with their readings. */
export function removePerson(h, id) {
  const cur = withDefaults(h);
  return { ...cur, people: cur.people.filter((p) => p.id !== id), readings: cur.readings.filter((r) => r.personId !== id), reports: cur.reports.filter((r) => r.personId !== id) };
}

/** A person's readings of one kind, newest first. */
export function readingsOf(h, personId, kind) {
  return withDefaults(h).readings
    .filter((r) => r.personId === personId && (!kind || r.kind === kind))
    .sort((a, b) => newestFirst(a.at, b.at));
}

/** { [kind]: newest reading } for a person. */
export function latestByKind(h, personId) {
  const out = {};
  for (const r of readingsOf(h, personId)) if (!out[r.kind]) out[r.kind] = r;
  return out;
}

/**
 * Someone's usual temperature (°C) by one method: the median of their non-fever readings, or null with fewer than 3.
 * Per method, because an armpit reading runs about 0.5 °C below a mouth one - mixing them made a mouth reading
 * look like a rise.
 */
export function baselineTemp(h, personId, method = null) {
  const vals = readingsOf(h, personId, 'temp').filter((r) => !method || (r.v?.method || 'oral') === method)
    .map((r) => Number(r.v?.value)).filter((n) => n > 34 && n < 37.6).sort((a, b) => a - b);
  if (vals.length < 3) return null;
  const mid = Math.floor(vals.length / 2);
  return Math.round((vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2) * 10) / 10;
}

/** { oral: 36.6, armpit: 36.1 } - each method's usual temperature for a person (see baselineTemp). */
export const baselinesOf = (h, personId) => Object.fromEntries(['oral', 'armpit', 'rectal', 'ear', 'forehead'].map((m) => [m, baselineTemp(h, personId, m)]));

/**
 * Readings that describe a passing state (a fever, a fast pulse, a short night) say nothing about today once they
 * are a week old; they stop counting as "outside the range" then. Lab values and weight keep counting until replaced.
 */
const ACUTE = new Set(['temp', 'pulse', 'spo2', 'resp', 'sleep']);
const STALE_DAYS = 7;
export const isStale = (r, now = new Date()) => ACUTE.has(r.kind) && now - new Date(r.at) > STALE_DAYS * 86400000;

/** A reading judged against the ranges for the person's age on the day it was taken (a child's old reading is not judged by today's age). */
export function assessReading(r, person, h = null) {
  const ctx = contextOf(person, new Date(r.at));
  if (r.kind === 'temp' && h) ctx.baselineByMethod = baselinesOf(h, person.id);
  return assess(r.kind, r.v, ctx);
}

/** The latest readings across everyone that are outside the healthy range (and not stale): [{ person, reading, result }]. */
export function flagged(db, now = new Date()) {
  const h = withDefaults(db?.healthMeasures);
  const out = [];
  for (const person of peopleOf(db)) {
    const latest = latestByKind(h, person.id);
    for (const kind of Object.keys(latest)) {
      if (isStale(latest[kind], now)) continue;
      const result = assessReading(latest[kind], person, h);
      if (result.level !== 'normal' && result.level !== 'info') out.push({ person, reading: latest[kind], result });
    }
  }
  return out;
}

/** The change from the reading before: { diff, text } or null. */
export function changeFromPrevious(h, personId, kind) {
  const [a, b] = readingsOf(h, personId, kind);
  if (!a || !b) return null;
  const key = kind === 'bp' ? 'sys' : 'value';
  const diff = Math.round((Number(a.v?.[key]) - Number(b.v?.[key])) * 10) / 10;
  if (!Number.isFinite(diff)) return null;
  return { diff, text: diff === 0 ? 'same as last time' : `${diff > 0 ? '▲' : '▼'} ${fmt(Math.abs(diff))} since last` };
}

/**
 * The normal band of a measure for this person, for shading a trend chart: [low, high] (either may be null), or
 * null. Blood pressure gives the top number's band; creatinine has none (it is judged by eGFR).
 */
export function normalBand(kind, ctx) {
  if (kind === 'bp') return ctx.age != null && ctx.age < 13 ? (() => { const [, sl, sh] = CHILD_BP.find(([u]) => ctx.age < u); return [sl, sh]; })() : [90, 120];
  if (kind === 'weight') {
    if (!ctx.adult || !ctx.heightCm) return null;
    const h = ctx.heightCm / 100;
    const i = INDIAN_BMI.findIndex(([, l]) => l === 'normal');
    return i < 0 ? null : [round1((i ? INDIAN_BMI[i - 1][0] : 0) * h * h), round1(INDIAN_BMI[i][0] * h * h)];
  }
  if (kind === 'temp' || kind === 'creatinine' || kind === 'waist') return null;
  const bands = BANDS[kind] && BANDS[kind](ctx);
  if (!bands) return null;
  let lo = null; let hi = null; let from = null;
  for (const [upTo, level] of bands) {
    if (level === 'normal') { if (lo == null) lo = from; hi = upTo === Infinity ? null : upTo; }
    from = upTo;
  }
  return lo == null && hi == null ? null : [lo, hi];
}
const round1 = (n) => Math.round(n * 10) / 10;

/**
 * What the risk checks need for one person, from their answers and latest readings (see healthRisk.js). A
 * diabetes-range HbA1c (6.5+) or fasting sugar (126+) counts as diabetes, flagged `diabetesFromLab` so the screen
 * says one test needs confirming. High blood pressure: on BP medicines, or the latest reading 140/90 or more.
 */
export function riskInputs(h, person, now = new Date()) {
  const ctx = contextOf(person, now);
  const latest = latestByKind(h, person.id);
  const val = (k) => { const n = Number(latest[k]?.v?.value); return Number.isFinite(n) && n > 0 ? n : null; };
  const bp = latest.bp?.v;
  let bpHigh = null;
  if (person.bpMeds) bpHigh = true;
  else if (bp && Number(bp.sys) > 0) bpHigh = Number(bp.sys) >= 140 || Number(bp.dia) >= 90;
  const hba1c = val('hba1c'); const fasting = val('sugarFasting');
  const diabetesFromLab = !person.diabetes && ((hba1c != null && hba1c >= 6.5) || (fasting != null && fasting >= 126));
  const scr = val('creatinine');
  const hdl = val('hdl'); const total = val('cholTotal');
  return {
    ctx, age: ctx.age, gender: ctx.gender, waistCm: val('waist'),
    familyDiabetes: person.familyDiabetes || null, exercise: person.exercise || null,
    smoker: person.smoker ?? null, familyHeart: person.familyHeart ?? null, ascvd: !!person.ascvd,
    bpHigh, hdl, ldl: val('ldl'), nonHdl: hdl != null && total != null ? Math.round(total - hdl) : null,
    diabetes: !!person.diabetes || diabetesFromLab, diabetesFromLab, hba1c, fasting,
    creatinine: scr, egfr: scr != null ? egfrOf(scr, contextOf(person, new Date(latest.creatinine.at))) : null,   // age on the test day
  };
}
