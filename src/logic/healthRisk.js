/**
 * Risk checks built on Health Measures readings: kidney function (eGFR) from creatinine, the 7-day home blood
 * pressure check, the Indian Diabetes Risk Score, the heart-risk category and LDL target, and when to retest.
 * Pure, so it is tested; shown by screens/HealthGuide.js and screens/HealthMeasures.js.
 *
 *   eGFR        CKD-EPI 2021 creatinine equation, no race term (Inker et al., NEJM 2021); adults only
 *   Stages      KDIGO 2012/2024 GFR categories G1-G5
 *   Home BP     7 days, 2 readings morning and evening; day 1 dropped; average of days 2-7; 135/85 or more is
 *               high at home (ESH 2023 / AHA 2019 home monitoring statement)
 *   IDRS        Mohan et al. 2005, Madras Diabetes Research Foundation (age, waist, family history, exercise)
 *   Heart risk  Lipid Association of India risk categories and LDL / non-HDL targets. The WHO 2019 South Asia
 *               chart needs its published coefficient tables, which could not be checked, so it is not used.
 */

const DAY = 86400000;
const round = (n, d = 0) => { const f = 10 ** d; return Math.round(n * f) / f; };

export const RISK_SOURCES = {
  ckdEpi: { kind: 'Peer-reviewed', name: 'Inker et al. 2021 - CKD-EPI creatinine equation without race (N Engl J Med 385:1737)', url: 'https://doi.org/10.1056/NEJMoa2102953' },
  kdigo: { kind: 'Guideline', name: 'KDIGO 2024 - evaluation and management of CKD (Kidney Int 105:S117)', url: 'https://kdigo.org/guidelines/ckd-evaluation-and-management/' },
  homeBp: { kind: 'Guideline', name: 'AHA/AMA 2019 - self-measured blood pressure (Hypertension 2019;73:e35): average of 7 days, 135/85', url: 'https://doi.org/10.1161/HYP.0000000000000087' },
  esh: { kind: 'Guideline', name: 'ESH 2023 - arterial hypertension (J Hypertens 41:1874): home BP 3-7 days, morning and evening, day 1 dropped', url: 'https://doi.org/10.1097/HJH.0000000000003480' },
  idrs: { kind: 'Peer-reviewed', name: 'Mohan et al. 2005 - Indian Diabetes Risk Score (J Assoc Physicians India 53:759)', url: 'https://pubmed.ncbi.nlm.nih.gov/16334618/' },
  lai: { kind: 'Guideline', name: 'Lipid Association of India - risk stratification and LDL targets (Iyengar et al., J Assoc Physicians India 2016;64:7; 2023 update)', url: 'https://pubmed.ncbi.nlm.nih.gov/27731547/' },
  adaRetest: { kind: 'Guideline', name: 'ADA Standards of Care 2025 - screening every 3 years; prediabetes yearly; HbA1c quarterly when not at goal', url: 'https://doi.org/10.2337/dc25-S002' },
  ncepRetest: { kind: 'Guideline', name: 'NCEP ATP III - adults: a lipid profile every 5 years', url: 'https://www.nhlbi.nih.gov/files/docs/guidelines/atglance.pdf' },
};

/* ---------- kidney ---------- */

/**
 * eGFR (mL/min/1.73 m²) by CKD-EPI 2021 from serum creatinine in mg/dL, or null. Only for adults (18+) with a
 * known sex - the equation has a female and a male form and was not made for children.
 */
export function egfrCkdEpi2021(scr, age, sex) {
  const s = Number(scr); const a = Number(age);
  if (!(s > 0) || !(a >= 18) || (sex !== 'female' && sex !== 'male')) return null;
  const female = sex === 'female';
  const k = female ? 0.7 : 0.9;
  const alpha = female ? -0.241 : -0.302;
  const r = s / k;
  const e = 142 * Math.min(r, 1) ** alpha * Math.max(r, 1) ** -1.2 * 0.9938 ** a * (female ? 1.012 : 1);
  return round(e);
}

export const KDIGO_STAGES = [
  { stage: 'G1', from: 90, label: 'Normal or high', level: 'normal' },
  { stage: 'G2', from: 60, label: 'Mildly decreased', level: 'borderline' },
  { stage: 'G3a', from: 45, label: 'Mildly to moderately decreased', level: 'low' },
  { stage: 'G3b', from: 30, label: 'Moderately to severely decreased', level: 'low' },
  { stage: 'G4', from: 15, label: 'Severely decreased', level: 'veryLow' },
  { stage: 'G5', from: 0, label: 'Kidney failure range', level: 'veryLow' },
];

/** The KDIGO GFR category for an eGFR, or null. */
export function kdigoStage(egfr) {
  const e = Number(egfr);
  if (!Number.isFinite(e) || e < 0) return null;
  return KDIGO_STAGES.find((s) => e >= s.from);
}

/* ---------- 7-day home blood pressure ---------- */

const BP_WEEK_DAYS = 7;
const HOME_BP_LIMIT = { sys: 135, dia: 85 };
const dayStart = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dayNo = (start, at) => Math.round((dayStart(at) - dayStart(start)) / DAY) + 1;

/**
 * The 7-day home check started on `startedAt`: { day, days: [{ day, date, morning, evening }], counted, avg,
 * enough, finished, level, label }. Readings before noon are morning ones. Day 1 is practice and is left out of
 * the average (readings are highest on the first day); at least 12 readings from days 2-7 are needed to judge.
 */
export function bpWeek(readings = [], startedAt, now = new Date()) {
  if (!startedAt) return null;
  const bp = readings.filter((r) => r.kind === 'bp' && r.v && Number(r.v.sys) > 0 && Number(r.v.dia) > 0);
  const inWeek = bp.filter((r) => { const d = dayNo(startedAt, r.at); return d >= 1 && d <= BP_WEEK_DAYS; });
  const days = Array.from({ length: BP_WEEK_DAYS }, (_, i) => {
    const date = new Date(dayStart(startedAt).getTime() + i * DAY + 12 * 3600000);   // midday, safe across clock changes
    const rs = inWeek.filter((r) => dayNo(startedAt, r.at) === i + 1);
    return { day: i + 1, date: dayStart(date).toISOString(), morning: rs.filter((r) => new Date(r.at).getHours() < 12).length, evening: rs.filter((r) => new Date(r.at).getHours() >= 12).length };
  });
  const counted = inWeek.filter((r) => dayNo(startedAt, r.at) >= 2);
  const today = dayNo(startedAt, now);
  const finished = today > BP_WEEK_DAYS;
  const avg = counted.length
    ? { sys: round(counted.reduce((s, r) => s + Number(r.v.sys), 0) / counted.length), dia: round(counted.reduce((s, r) => s + Number(r.v.dia), 0) / counted.length) }
    : null;
  const enough = counted.length >= 12;
  let level = 'info'; let label = today < 2 ? 'Day 1 is practice - it is not counted' : 'Keep going: 2 readings each morning and evening';
  if (avg && enough) {
    const high = avg.sys >= HOME_BP_LIMIT.sys || avg.dia >= HOME_BP_LIMIT.dia;
    level = high ? 'high' : 'normal';
    label = high ? 'High at home (135/85 or more)' : 'Normal at home (under 135/85)';
    if (!finished) label += ' so far';
  } else if (finished) {
    label = `Only ${counted.length} reading${counted.length === 1 ? '' : 's'} on days 2-7 - 12 are needed. Start again.`;
  }
  return { day: Math.max(1, Math.min(today, BP_WEEK_DAYS + 1)), days, counted: counted.length, avg, enough, finished, level, label };
}

/* ---------- Indian Diabetes Risk Score ---------- */

export const FAMILY_DIABETES = [{ key: 'none', label: 'Neither parent' }, { key: 'one', label: 'One parent' }, { key: 'both', label: 'Both parents' }];
export const EXERCISE = [{ key: 'both', label: 'Exercise + hard work' }, { key: 'one', label: 'One of them' }, { key: 'none', label: 'Neither' }];

/**
 * IDRS (0-100): age, waist, parents with diabetes, and regular exercise / strenuous work. 60+ high risk,
 * 30-50 moderate, under 30 low. { score, parts, level, label, missing } - `score` null while something is missing.
 */
export function idrsScore({ age, gender, waistCm, familyDiabetes, exercise } = {}) {
  const missing = [];
  const parts = {};
  if (age == null) missing.push('age'); else parts.age = age < 35 ? 0 : age < 50 ? 20 : 30;
  const w = Number(waistCm);
  if (!(w > 0) || (gender !== 'female' && gender !== 'male')) missing.push(!(w > 0) ? 'waist' : 'sex');
  else {
    const [a, b] = gender === 'female' ? [80, 90] : [90, 100];
    parts.waist = w < a ? 0 : w < b ? 10 : 20;
  }
  if (!familyDiabetes) missing.push('parents with diabetes'); else parts.family = { none: 0, one: 10, both: 20 }[familyDiabetes] ?? 0;
  if (!exercise) missing.push('exercise'); else parts.exercise = { both: 0, one: 20, none: 30 }[exercise] ?? 30;
  if (missing.length) return { score: null, parts, missing, level: 'info', label: `Add: ${missing.join(', ')}` };
  const score = parts.age + parts.waist + parts.family + parts.exercise;
  const [level, label] = score >= 60 ? ['high', 'High risk'] : score >= 30 ? ['borderline', 'Moderate risk'] : ['normal', 'Low risk'];
  return { score, parts, missing, level, label };
}

/* ---------- heart risk (Lipid Association of India) ---------- */

const LAI_CATEGORIES = {
  low: { label: 'Low risk', level: 'normal', ldl: 100 },
  moderate: { label: 'Moderate risk', level: 'borderline', ldl: 100 },
  high: { label: 'High risk', level: 'high', ldl: 70 },
  veryHigh: { label: 'Very high risk', level: 'veryHigh', ldl: 50 },
};

/**
 * The LAI risk category: { key, label, level, factors: [text], reasons: [text], ldlTarget, nonHdlTarget, ldlNow,
 * missing }. Major risk factors: age (men 45+, women 55+), smoking or tobacco, high blood pressure, low HDL (men
 * under 40, women under 50), family history of early heart disease. 0-1 low, 2 moderate, 3+ high; diabetes,
 * CKD 3b-4 or LDL 190+ is high; heart attack / stroke, or diabetes with 2+ factors, is very high.
 */
export function laiRisk({ age, gender, smoker, familyHeart, bpHigh, hdl, diabetes, ascvd, egfr, ldl } = {}) {
  const factors = [];
  const missing = [];
  if (age == null) missing.push('age');
  else if (age >= (gender === 'female' ? 55 : 45)) factors.push(`Age ${age}`);
  if (smoker) factors.push('Smoking / tobacco');
  if (bpHigh == null) missing.push('blood pressure'); else if (bpHigh) factors.push('High blood pressure');
  const h = Number(hdl);
  if (!(h > 0)) missing.push('HDL');
  else if (h < (gender === 'female' ? 50 : 40)) factors.push(`Low HDL (${h})`);
  if (familyHeart) factors.push('Family history of early heart disease');
  if (smoker == null) missing.push('smoking');
  if (familyHeart == null) missing.push('family history');

  const reasons = [];
  let key = factors.length >= 3 ? 'high' : factors.length === 2 ? 'moderate' : 'low';
  const lift = (k, why) => { if (['low', 'moderate', 'high', 'veryHigh'].indexOf(k) > ['low', 'moderate', 'high', 'veryHigh'].indexOf(key)) key = k; reasons.push(why); };
  if (factors.length >= 3) reasons.push('3 or more major risk factors');
  const l = Number(ldl);
  if (l >= 190) lift('high', `LDL ${l} - 190 or more`);
  if (Number(egfr) > 0 && Number(egfr) < 45) lift('high', `Kidney function eGFR ${egfr} (stage 3b or worse)`);
  if (diabetes) {
    if (factors.length >= 2) lift('veryHigh', 'Diabetes with 2 or more risk factors');
    else lift('high', 'Diabetes');
  }
  if (ascvd) lift('veryHigh', 'Heart attack, angina, stroke or blocked arteries before');
  const cat = LAI_CATEGORIES[key];
  return {
    key, label: cat.label, level: cat.level, factors, reasons, missing,
    ldlTarget: cat.ldl, nonHdlTarget: cat.ldl + 30,
    ldlNow: l > 0 ? { value: l, atTarget: l < cat.ldl } : null,
  };
}

/* ---------- when to retest ---------- */

const SUGAR = new Set(['sugarFasting', 'sugarPP', 'sugarRandom', 'hba1c']);
const LIPIDS = new Set(['cholTotal', 'ldl', 'hdl', 'tg']);

/**
 * How many months until a lab value is worth checking again: { months, why, source }. `source` is null where no
 * guideline fixes a time and the app uses a cautious default - it says so.
 */
export function retestPlan(kind, level, stage = null) {
  const normal = level === 'normal';
  if (SUGAR.has(kind)) {
    if (normal) return { months: 36, why: 'Normal: screening every 3 years', source: RISK_SOURCES.adaRetest };
    if (level === 'borderline') return { months: 12, why: 'Prediabetes range: test every year', source: RISK_SOURCES.adaRetest };
    return { months: 3, why: 'Diabetes range: HbA1c every 3 months until at target - confirm with a doctor first', source: RISK_SOURCES.adaRetest };
  }
  if (LIPIDS.has(kind)) {
    if (normal) return { months: 60, why: 'Normal: a lipid profile every 5 years', source: RISK_SOURCES.ncepRetest };
    return { months: 12, why: 'Outside the range: recheck in a year, or sooner if a doctor starts treatment (app default)', source: null };
  }
  if (kind === 'creatinine') {
    const m = { G1: 12, G2: 12, G3a: 12, G3b: 6, G4: 4, G5: 3 }[stage] || 12;
    return { months: m, why: stage && !['G1', 'G2'].includes(stage) ? `Stage ${stage}: KDIGO checks ${12 / m} time${m === 12 ? '' : 's'} a year (without urine albumin)` : 'Normal: once a year is a common check (app default)', source: stage && !['G1', 'G2'].includes(stage) ? RISK_SOURCES.kdigo : null };
  }
  if (kind === 'hb') return normal ? { months: 12, why: 'Normal: once a year (app default)', source: null } : { months: 3, why: 'Low: recheck after 3 months of treatment (app default)', source: null };
  return null;
}

/** The date `months` after `fromIso`, at 9 am. */
export function addMonths(fromIso, months) {
  const d = new Date(fromIso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  d.setHours(9, 0, 0, 0);
  return d;
}

