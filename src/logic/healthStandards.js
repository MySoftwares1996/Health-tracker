/**
 * Age-based health standards: what is normal for one person (age, sex, height, weight, pregnancy), with the
 * source of every value. Pure, so it is tested; shown by screens/HealthMeasures.js (Guide and Compare tabs)
 * and used by healthMeasures.js to judge readings.
 *
 * Values follow the guideline documents named in SOURCES. Where authorities disagree the gap is shown as a
 * "borderline" zone and listed in DISAGREEMENTS rather than hidden. The "see a doctor" limits for mouth and
 * armpit readings are converted from the rectal ones (-0.5 / -1.0 C) and are labelled as such.
 */

/* ---------- sources ---------- */

// Only guideline bodies, government programmes, standard textbooks and peer-reviewed papers (with their DOI or the
// publisher's own copy). `kind` is shown beside each so the reader sees what sort of authority it is.
export const SOURCES = {
  imnci: { kind: 'Govt. of India guideline', name: 'MoHFW & WHO - IMNCI chart booklet (fever 37.5 C armpit; young infant 35.5-36.4 C low)', url: 'https://www.gmch.gov.in/sites/default/files/documents/IMNCI.pdf' },
  aap: { kind: 'Professional body', name: 'American Academy of Pediatrics - fever (HealthyChildren.org)', url: 'https://www.healthychildren.org/English/health-issues/conditions/fever/Pages/default.aspx' },
  mayoFever: { kind: 'Medical institution', name: 'Mayo Clinic - fever: when to see a doctor', url: 'https://www.mayoclinic.org/diseases-conditions/fever/symptoms-causes/syc-20352759' },
  cps: { kind: 'Professional body', name: 'Canadian Paediatric Society position statement - temperature measurement (Leduc & Woods)', url: 'https://cps.ca/en/documents/position/temperature-measurement' },
  idsa: { kind: 'Guideline', name: 'IDSA 2008 - fever in older adults (High et al., Clin Infect Dis 48:149-171)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7166905' },
  efsa: { kind: 'Govt. scientific body', name: 'EFSA 2010 - dietary reference values for water (EFSA Journal 8(3):1459)', url: 'https://www.efsa.europa.eu/en/efsajournal/pub/1459' },
  iom: { kind: 'Govt. scientific body', name: 'Institute of Medicine 2005 - DRIs for water, potassium, sodium (National Academies)', url: 'https://nap.nationalacademies.org/catalog/10925' },
  waterRate: { kind: 'Peer-reviewed', name: 'Joo & Kim 2013 - water intoxication (Ann Pediatr Endocrinol Metab 18:95)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4027093/' },
  icmrNin: { kind: 'Govt. of India guideline', name: 'ICMR-NIN 2024 - Dietary Guidelines for Indians', url: 'https://main.icmr.nic.in/sites/default/files/upload_documents/DGI_07th_May_2024_fin.pdf' },
  whoActivity: { kind: 'WHO guideline', name: 'WHO 2020 - physical activity and sedentary behaviour', url: 'https://www.who.int/publications/i/item/9789240015128' },
  whoUnder5: { kind: 'WHO guideline', name: 'WHO 2019 - activity, sedentary behaviour and sleep under 5', url: 'https://www.who.int/publications/i/item/9789241550536' },
  steps7000: { kind: 'Peer-reviewed', name: 'Ding et al. 2025 - daily steps and health (Lancet Public Health)', url: 'https://doi.org/10.1016/S2468-2667(25)00164-1' },
  paluch: { kind: 'Peer-reviewed', name: 'Paluch et al. 2022 - steps and mortality, 15 cohorts (Lancet Public Health 7:e219)', url: 'https://doi.org/10.1016/S2468-2667(21)00302-9' },
  tudorLocke: { kind: 'Peer-reviewed', name: 'Tudor-Locke et al. 2011 - steps for children and teens (Int J Behav Nutr Phys Act 8:78)', url: 'https://doi.org/10.1186/1479-5868-8-78' },
  indiaBmi: { kind: 'Peer-reviewed consensus', name: 'Misra et al. 2025 - obesity in Asian Indians (Lancet Diabetes Endocrinol; India Obesity Commission)', url: 'https://www.cmcendovellore.org/pub/2025/revised-definition-of-obesity-in-asian-indians-living-in-india.pdf' },
  indiaWaist: { kind: 'Peer-reviewed consensus', name: 'Misra et al. 2009 - obesity and abdominal obesity in Asian Indians (J Assoc Physicians India 57:163)', url: 'https://pubmed.ncbi.nlm.nih.gov/19582986/' },
  whoBmi: { kind: 'WHO', name: 'WHO - obesity and overweight (BMI classes)', url: 'https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight' },
  waist: { kind: 'Guideline', name: 'NICE - waist-to-height ratio under 0.5', url: '' },
  aasmKids: { kind: 'Guideline', name: 'AASM 2016 - sleep for children (J Clin Sleep Med 12:785)', url: 'https://jcsm.aasm.org/doi/10.5664/jcsm.5866' },
  aasmAdults: { kind: 'Guideline', name: 'AASM/SRS 2015 - sleep for adults (J Clin Sleep Med 11:591)', url: 'https://jcsm.aasm.org/doi/10.5664/jcsm.4758' },
  nsf: { kind: 'Peer-reviewed', name: 'Hirshkowitz et al. 2015 - National Sleep Foundation durations (Sleep Health 1:40)', url: 'https://doi.org/10.1016/j.sleh.2014.12.010' },
  pals: { kind: 'Textbook', name: 'AHA - Pediatric Advanced Life Support provider manual (normal vitals by age)', url: '' },
  bp: { kind: 'Guideline', name: 'ACC/AHA 2017 high blood pressure guideline (Hypertension 71:e13; categories kept in 2025)', url: 'https://doi.org/10.1161/HYP.0000000000000065' },
  ada: { kind: 'Guideline', name: 'ADA Standards of Care 2025 - diagnosis (Diabetes Care 48 Suppl 1:S27)', url: 'https://doi.org/10.2337/dc25-S002' },
  whoHb: { kind: 'WHO guideline', name: 'WHO 2024 - haemoglobin cut-offs to define anaemia', url: 'https://www.who.int/publications/i/item/9789240088542' },
  ncep: { kind: 'Guideline', name: 'NCEP ATP III - adult cholesterol (NHLBI)', url: 'https://www.nhlbi.nih.gov/files/docs/guidelines/atglance.pdf' },
  lai: { kind: 'Guideline', name: 'Lipid Association of India 2023 - low risk: LDL under 100, non-HDL under 130', url: '' },
  nhlbiKids: { kind: 'Guideline', name: 'NHLBI 2011 - cholesterol in children and adolescents', url: 'https://www.nhlbi.nih.gov/health-topics/integrated-guidelines-for-cardiovascular-health-and-risk-reduction-in-children-and-adolescents' },
  eflm: { kind: 'Professional body', name: 'EFLM Biological Variation Database', url: 'https://biologicalvariation.eu/' },
  fraser: { kind: 'Textbook', name: 'Fraser CG - Biological Variation: From Principles to Practice (AACC Press)', url: '' },
};

/* ---------- who ---------- */

/** Age group: newborn up to 65+. `ctx` is from healthMeasures.contextOf. */
export function ageGroup(ctx) {
  if (!ctx || ctx.age == null) return { key: 'adult', label: 'Adult (age not set)' };
  const m = ctx.months ?? ctx.age * 12;
  if (m < 1) return { key: 'newborn', label: 'Newborn (0-1 month)' };
  if (m < 12) return { key: 'infant', label: 'Infant (1-11 months)' };
  if (ctx.age < 3) return { key: 'toddler', label: 'Toddler (1-2 years)' };
  if (ctx.age < 6) return { key: 'preschool', label: 'Preschool (3-5 years)' };
  if (ctx.age < 13) return { key: 'child', label: 'Child (6-12 years)' };
  if (ctx.age < 18) return { key: 'teen', label: 'Teen (13-17 years)' };
  if (ctx.age < 65) return { key: 'adult', label: 'Adult (18-64 years)' };
  return { key: 'older', label: 'Older adult (65+)' };
}

export const ACTIVITY = [{ key: 'low', label: 'Sedentary' }, { key: 'moderate', label: 'Moderate' }, { key: 'high', label: 'Very active' }];
export const CLIMATE = [{ key: 'moderate', label: 'Moderate' }, { key: 'hot', label: 'Hot / humid' }];
export const PREGNANCY = [
  { key: '', label: 'No' }, { key: 'p1', label: 'Pregnant - 1st trimester' }, { key: 'p2', label: 'Pregnant - 2nd trimester' },
  { key: 'p3', label: 'Pregnant - 3rd trimester' }, { key: 'bf', label: 'Breastfeeding' },
];
const pregnant = (ctx) => ['p1', 'p2', 'p3'].includes(ctx?.pregnancy);

/** A date of birth from an age typed in years or months (for when the exact date is not known). */
export function dobFromAge(amount, unit = 'years', now = new Date()) {
  const n = Math.floor(Number(amount));
  if (!(n >= 0) || (unit === 'years' ? n > 120 : n > 1440)) return null;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  if (unit === 'years') d.setFullYear(d.getFullYear() - n); else d.setMonth(d.getMonth() - n);
  return d.toISOString();
}

const r1 = (n) => Math.round(n * 10) / 10;
const cToF = (c) => r1((c * 9) / 5 + 32);

/* ---------- fever ---------- */

/**
 * A thermometer reading typed in `unit` ('F' default, as most Indian thermometers show): { c, f, corrected } or null.
 * A number impossible in the chosen unit is read in the other one (97.6 "C" is 97.6 F) and flagged as corrected.
 */
export function readTemperature(text, unit = 'F') {
  const n = Number(String(text ?? '').replace(',', '.').trim());
  if (!(n > 0)) return null;
  let asF = unit !== 'C';
  let corrected = false;
  if (asF && n < 50) { asF = false; corrected = true; }
  else if (!asF && n > 50) { asF = true; corrected = true; }
  const c = asF ? r1(((n - 32) * 5) / 9) : r1(n);
  if (c < 25 || c > 45) return null;
  return { c, f: asF ? r1(n) : cToF(n), corrected, unit: asF ? 'F' : 'C' };
}

/**
 * Per method, in C: the top of normal, where authorities start to disagree, and the fever limit.
 * Offset is from rectal (core) temperature, used to convert the "see a doctor" and very-low limits.
 */
export const FEVER_METHODS = [
  { key: 'oral', label: 'Mouth', low: 35.5, normalTop: 37.5, fever: 37.8, offset: -0.5, note: 'Reliable from about 4-5 years.' },
  { key: 'armpit', label: 'Armpit', low: 34.7, normalTop: 37.3, fever: 37.5, offset: -1.0, note: 'The method used in India (IMNCI); confirm a borderline reading.' },
  { key: 'rectal', label: 'Rectal', low: 36.6, normalTop: 37.9, fever: 38.0, offset: 0, note: 'The most accurate under 3 years.' },
  { key: 'ear', label: 'Ear', low: 35.8, normalTop: 37.9, fever: 38.0, offset: 0, note: 'Not reliable under 6 months.' },
  { key: 'forehead', label: 'Forehead', low: 35.8, normalTop: 37.9, fever: 38.0, offset: 0, note: 'Temporal-artery scanner; quick but less exact.' },
];
export const methodOf = (key) => FEVER_METHODS.find((m) => m.key === key) || FEVER_METHODS[0];

/** The rectal-equivalent temperature at which to see a doctor, by age (AAP / Mayo; IDSA for 65+). */
function doctorCore(ctx) {
  const g = ageGroup(ctx).key;
  const m = ctx?.months ?? (ctx?.age == null ? 999 : ctx.age * 12);
  if (m < 3) return { c: 38.0, why: 'Any fever under 3 months needs a doctor the same day.' };
  if (m < 6) return { c: 38.9, why: 'Under 6 months: see a doctor at 38.9 C (102 F), or sooner if the baby is unwell.' };
  if (g === 'older') return { c: 38.3, why: 'Older adults often run lower; a smaller rise can mean infection.' };
  if (g === 'adult') return { c: 39.4, why: 'Adults: see a doctor at 39.4 C (103 F), or for any fever lasting over 3 days.' };
  return { c: 40.0, why: 'Children: see a doctor at 40 C (104 F), or for a fever over 38.9 C lasting more than a day.' };
}

/** See-a-doctor limit for a method: converted from rectal, and never below that method's own fever limit. */
function doctorLimit(m, ctx) {
  const doc = doctorCore(ctx);
  const months = ctx?.months ?? (ctx?.age == null ? 999 : ctx.age * 12);
  const converted = r1(doc.c + m.offset);
  return months < 3 ? m.fever : Math.max(converted, r1(m.fever + 0.3));   // under 3 months any fever is the doctor limit
}

/** The table of normal / fever / see-a-doctor limits for each method, for this person. */
export function feverTable(ctx) {
  const older = ageGroup(ctx).key === 'older';
  return FEVER_METHODS.map((m) => {
    const fever = older && m.key === 'oral' ? 37.8 : m.fever;
    const doctor = doctorLimit(m, ctx);
    return {
      key: m.key, label: m.label, note: m.note,
      normal: `${m.low}-${m.normalTop} C`, fever: `${fever} C (${cToF(fever)} F)`, doctor: `${doctor} C (${cToF(doctor)} F)`,
      converted: m.offset !== 0,
    };
  });
}

/**
 * A temperature (C) taken by `method`, judged for this person: { level, label, detail }.
 * `baselineC` (their usual temperature) adds the IDSA rise rule for older adults.
 */
export function feverCheck(c, methodKey, ctx, baselineC = null) {
  const m = methodOf(methodKey);
  const older = ageGroup(ctx).key === 'older';
  const months = ctx?.months ?? (ctx?.age == null ? 999 : ctx.age * 12);
  const doc = doctorCore(ctx);
  const doctor = doctorLimit(m, ctx);
  const notes = [];
  if (m.key === 'ear' && months < 6) notes.push('Ear readings are not reliable under 6 months - use rectal.');
  if (m.key === 'oral' && months < 48) notes.push('Mouth readings are not reliable under 4 years.');

  if (ctx?.gender === 'female' && ctx?.age >= 13 && ctx?.age < 55) notes.push("A woman's temperature runs about 0.3-0.5 C higher after ovulation.");
  const say = (level, label, extra) => ({ level, label, detail: [extra, ...notes].filter(Boolean).join(' ') });

  if (m.key === 'armpit' && months < 2) {           // IMNCI young infant (0-2 months), armpit
    if (c < 35.5) return say('veryLow', 'Hypothermia - urgent', 'Below 35.5 C (95.9 F): keep the baby skin-to-skin and go to a doctor now (IMNCI).');
    if (c < 36.5) return say('low', 'Low body temperature', 'Warm the baby skin-to-skin for an hour and check again; see a doctor if it does not rise (IMNCI).');
  }
  if (c < 35 + m.offset) return say('veryLow', 'Very low - hypothermia', 'Warm up and get medical help.');
  if (c < m.low) return say('low', 'Below normal', 'Re-check; cold hands or a short reading lower it.');
  if (c >= doctor) return say('veryHigh', months < 3 ? 'Fever - urgent under 3 months' : 'See a doctor', doc.why + (m.offset ? ' (limit converted from rectal)' : ''));
  if (older) {
    const rise = baselineC != null && c - baselineC > 1.1;
    if ((m.key === 'oral' && c > 37.8) || (m.key !== 'oral' && c >= m.fever) || rise) {
      return say('high', 'Fever', rise ? `More than 1.1 C above their usual ${baselineC} C (IDSA).` : 'IDSA fever limit for older adults.');
    }
    if ((m.key === 'oral' && c > 37.2) || (m.key === 'rectal' && c > 37.5)) return say('borderline', 'Possible fever - re-check', 'In older adults, repeated readings this high count as fever (IDSA).');
  } else if (c >= m.fever) {
    return say('high', 'Fever', months < 3 ? doc.why : '');
  }
  if (c > m.normalTop) return say('borderline', 'Slightly raised - sources differ', 'Between the normal top and the fever limit; re-check in an hour.');
  return say('normal', 'Normal');
}

/* ---------- water ---------- */

// EFSA 2010 adequate intake of TOTAL water (food + drinks), ml/day.
function efsaWater(ctx) {
  const m = ctx.months ?? ctx.age * 12;
  const female = ctx.gender === 'female';
  if (m < 6) return null;
  if (m < 12) return [800, 1000];
  if (ctx.age < 2) return [1100, 1200];
  if (ctx.age < 4) return [1300, 1300];
  if (ctx.age < 9) return [1600, 1600];
  if (ctx.age < 14) return ctx.gender ? (female ? [1900, 1900] : [2100, 2100]) : [1900, 2100];
  let base = ctx.gender ? (female ? 2000 : 2500) : 2000;
  if (pregnant(ctx)) base = 2300;
  if (ctx.pregnancy === 'bf') base = 2700;
  return [base, base];
}
// IOM 2005 adequate intake of total water, ml/day: the upper normal.
function iomWater(ctx) {
  const m = ctx.months ?? ctx.age * 12;
  const female = ctx.gender === 'female';
  if (m < 6) return 700;
  if (m < 12) return 800;
  if (ctx.age < 4) return 1300;
  if (ctx.age < 9) return 1700;
  if (ctx.age < 14) return female ? 2100 : 2400;
  if (pregnant(ctx)) return 3000;
  if (ctx.pregnancy === 'bf') return 3800;
  if (ctx.age < 19) return female ? 2300 : 3300;
  return female ? 2700 : 3700;
}

/**
 * Water a day for this person: { minimum, target: [lo, hi], upper, perHourMax, notes, proof }. Total water - about
 * a fifth comes from food. Not adjusted for heat or exercise: no guideline gives an amount for that.
 */
export function waterNeeds(ctx, weightKg) {
  const c = ctx.age == null ? { ...ctx, age: 30, months: 360 } : ctx;
  const efsa = efsaWater(c);
  const notes = [];
  const proof = [
    { value: efsa ? `Minimum ${efsa[0]} ml (total water)` : 'Under 6 months: milk only', source: SOURCES.efsa },
    { value: `Upper normal ${iomWater(c)} ml`, source: SOURCES.iom },
  ];
  if (!efsa) {
    return { minimum: null, target: null, upper: null, perHourMax: null, notes: ['Under 6 months: breast milk or formula on demand. No extra water.'], proof };
  }
  let target = [efsa[0], efsa[1]];
  const adult = c.age >= 18;
  if (adult && weightKg > 20) {
    target = [Math.round((weightKg * 30) / 50) * 50, Math.round((weightKg * 35) / 50) * 50];
    proof.push({ value: `Target 30-35 ml per kg: ${target[0]}-${target[1]} ml for ${weightKg} kg`, source: { name: 'Clinical rule of thumb (30-35 ml/kg)', url: '' } });
  } else if (adult) {
    notes.push('Add a weight for a weight-based target (30-35 ml per kg).');
  }
  const perHourMax = adult ? '0.8-1 L' : null;
  if (adult) proof.push({ value: 'No more than about 0.8-1 L in an hour', source: SOURCES.waterRate });
  notes.push('About 20% of daily water comes from food - drinks are the rest.');
  if (ctx.climate === 'hot' || ctx.activity === 'high') {
    notes.push('Heat and exercise raise needs, but no guideline gives an amount: replace what you sweat, drink to thirst, and aim for pale yellow urine.');
    proof.push({ value: 'EFSA values apply to moderate temperature and moderate activity', source: SOURCES.efsa });
  }
  if (pregnant(ctx)) notes.push('Pregnancy: +300 ml a day (EFSA).');
  if (ctx.pregnancy === 'bf') notes.push('Breastfeeding: +700 ml a day (EFSA).');
  notes.push('With kidney or heart disease, follow your doctor\'s limit instead.');
  return { minimum: efsa[0], target, upper: Math.max(iomWater(c), target[1]), perHourMax, notes, proof };
}

/* ---------- steps and activity ---------- */

/** { steps: { min, target, upper } | null, minutes: [lines], notes, proof } */
export function activityNeeds(ctx) {
  const g = ageGroup(ctx).key;
  const minutes = [];
  const notes = [];
  let steps = null;
  const proof = [];
  if (g === 'newborn' || g === 'infant') {
    minutes.push('At least 30 minutes of tummy time a day, spread through the day, while awake.');
    proof.push({ value: '30 min tummy time', source: SOURCES.whoUnder5 });
  } else if (g === 'toddler') {
    minutes.push('At least 180 minutes of any physical activity a day.');
    proof.push({ value: '180 min/day', source: SOURCES.whoUnder5 });
  } else if (g === 'preschool') {
    minutes.push('At least 180 minutes of activity a day, 60 of them moderate to vigorous.');
    proof.push({ value: '180 min/day incl. 60 MVPA', source: SOURCES.whoUnder5 });
  } else if (g === 'child' || g === 'teen') {
    minutes.push('An average of 60 minutes a day of moderate to vigorous activity.');
    minutes.push('Vigorous activity and muscle and bone strengthening on 3 days a week.');
    proof.push({ value: '60 min/day MVPA', source: SOURCES.whoActivity });
    steps = g === 'child'
      ? { min: 10000, target: ctx.gender === 'female' ? 11000 : ctx.gender === 'male' ? 13000 : 12000, upper: 15000 }
      : { min: 8000, target: 10000, upper: 12000 };
    proof.push({ value: g === 'child' ? 'Boys 13,000-15,000, girls 11,000-12,000 steps' : 'Teens 10,000-11,700 steps', source: SOURCES.tudorLocke });
  } else {
    minutes.push('150-300 minutes a week of moderate activity, or 75-150 minutes of vigorous activity.');
    minutes.push('Muscle strengthening on 2 or more days a week.');
    if (g === 'older') minutes.push('Balance and strength training on 3 or more days a week, to prevent falls.');
    if (pregnant(ctx) || ctx.pregnancy === 'bf') minutes.push('Pregnancy and after birth: at least 150 minutes a week of moderate activity, if your doctor agrees.');
    proof.push({ value: '150-300 min/week moderate', source: SOURCES.whoActivity });
    steps = { min: 4000, target: 7000, upper: g === 'older' || ctx.age >= 60 ? 8000 : 10000 };
    proof.push({ value: '7,000 steps: 47% lower risk of death vs 2,000', source: SOURCES.steps7000 });
    proof.push({ value: ctx.age >= 60 ? 'Benefit levels off at 6,000-8,000 steps from 60' : 'Benefit levels off at 8,000-10,000 steps under 60', source: SOURCES.paluch });
    notes.push('Every extra 1,000 steps helps, even below the target.');
  }
  return { steps, minutes, notes, proof };
}

/* ---------- body ---------- */

export const INDIAN_BMI = [[18.5, 'low', 'Underweight'], [23, 'normal', 'Normal'], [25, 'borderline', 'Overweight (Grade I)'], [27.6, 'high', 'Obesity Grade II'], [32.5, 'high', 'Obesity Grade III'], [Infinity, 'veryHigh', 'Obesity Grade IV']];
export const WHO_BMI = [[18.5, 'low', 'Underweight'], [25, 'normal', 'Normal'], [30, 'borderline', 'Overweight'], [35, 'high', 'Obese class I'], [40, 'high', 'Obese class II'], [Infinity, 'veryHigh', 'Obese class III']];
const band = (n, bands) => bands.find(([upTo]) => n < upTo) || bands[bands.length - 1];

export const bmiOf = (kg, cm) => {
  const h = Number(cm) / 100;
  return h > 0.5 && h < 2.6 && kg > 0 ? r1(kg / (h * h)) : null;
};

/** BMI (Indian and WHO), ideal weight and waist limits: adults only, children are read on growth charts. */
export function bodyStandards(ctx, weightKg, waistCm) {
  const proof = [
    { value: 'Normal 18.5-22.9; 23-24.9 Grade I; 25-27.5 Grade II; 27.6-32.4 Grade III; 32.5+ Grade IV', source: SOURCES.indiaBmi },
    { value: 'Normal 18.5-24.9; 25-29.9 overweight; 30+ obese', source: SOURCES.whoBmi },
    { value: 'Waist: Indian men under 90 cm, women under 80 cm', source: SOURCES.indiaWaist },
    { value: 'Waist under half your height', source: SOURCES.waist },
  ];
  if (!ctx.adult) return { child: true, notes: ['Under 18, weight and BMI are read on growth charts (IAP for Indian children) - ask your paediatrician.'], proof };
  const h = ctx.heightCm ? ctx.heightCm / 100 : null;
  const bmi = h ? bmiOf(weightKg, ctx.heightCm) : null;
  const out = { child: false, bmi, proof, notes: [] };
  if (h) {
    out.idealIndian = [Math.round(18.5 * h * h), Math.round(22.9 * h * h)];
    out.idealWho = [Math.round(18.5 * h * h), Math.round(24.9 * h * h)];
  } else out.notes.push('Add a height for BMI, ideal weight and the waist-to-height limit.');
  if (bmi) {
    const [, iLevel, iLabel] = band(bmi, INDIAN_BMI);
    const [, wLevel, wLabel] = band(bmi, WHO_BMI);
    out.indian = { level: iLevel, label: iLabel };
    out.who = { level: wLevel, label: wLabel };
  } else if (h) out.notes.push('Log a weight to see your BMI.');
  const male = ctx.gender === 'male';
  out.waistLimit = { indian: male ? 90 : 80, whoIncreased: male ? 94 : 80, whoHigh: male ? 102 : 88, toHeight: h ? Math.round(ctx.heightCm / 2) : null };
  if (!ctx.gender) out.notes.push('Waist limits shown are for women - set the sex for the right ones.');
  if (waistCm > 0) out.waist = waistCheck(waistCm, ctx);
  return out;
}

/** A waist measurement judged against the Indian limit and half the height. */
export function waistCheck(cm, ctx) {
  const male = ctx.gender === 'male';
  const indian = male ? 90 : 80;
  const whoHigh = male ? 102 : 88;
  const ratio = ctx.heightCm ? Math.round((cm / ctx.heightCm) * 100) / 100 : null;
  if (cm >= whoHigh || (ratio && ratio >= 0.6)) return { level: 'high', label: 'High risk', ratio };
  if (cm >= indian || (ratio && ratio >= 0.5)) return { level: 'borderline', label: 'Above the healthy limit', ratio };
  return { level: 'normal', label: 'Healthy', ratio };
}

/* ---------- sleep ---------- */

/** Hours a day (with naps for children): { min, max, proof }. */
export function sleepNeeds(ctx) {
  const g = ageGroup(ctx).key;
  const m = ctx.months ?? (ctx.age == null ? 999 : ctx.age * 12);
  if (m < 4) return { min: 14, max: 17, proof: [{ value: '0-3 months: 14-17 hours', source: SOURCES.nsf }] };
  const kids = [[12, 12, 16, '4-12 months'], [36, 11, 14, '1-2 years'], [72, 10, 13, '3-5 years'], [156, 9, 12, '6-12 years'], [216, 8, 10, '13-18 years']];
  const k = kids.find(([upTo]) => m < upTo);
  if (k) return { min: k[1], max: k[2], proof: [{ value: `${k[3]}: ${k[1]}-${k[2]} hours (with naps)`, source: SOURCES.aasmKids }] };
  if (g === 'older') return { min: 7, max: 8, proof: [{ value: '65+: 7-8 hours', source: SOURCES.nsf }] };
  return { min: 7, max: 9, proof: [{ value: '7 or more hours', source: SOURCES.aasmAdults }, { value: '7-9 hours', source: SOURCES.nsf }] };
}

/* ---------- haemoglobin ---------- */

/** WHO 2024 anaemia cut-off (g/dL) and severity bands for this person, or null under 6 months. */
export function hbStandard(ctx) {
  const m = ctx.months ?? (ctx.age == null ? 999 : ctx.age * 12);
  if (m < 6) return null;
  const female = ctx.gender === 'female';
  let cutoff; let severe = 8.0; let moderateTop = 11.0; let who = '';
  if (pregnant(ctx)) {
    cutoff = ctx.pregnancy === 'p2' ? 10.5 : 11.0; severe = 7.0; moderateTop = cutoff - 1.0; who = `pregnancy, ${ctx.pregnancy === 'p2' ? '2nd' : ctx.pregnancy === 'p1' ? '1st' : '3rd'} trimester`;
  } else if (m < 24) { cutoff = 10.5; severe = 7.0; moderateTop = 9.5; who = '6-23 months'; }
  else if (m < 60) { cutoff = 11.0; severe = 7.0; moderateTop = 10.0; who = '2-4 years'; }
  else if (ctx.age < 12) { cutoff = 11.5; who = '5-11 years'; }
  else if (ctx.age < 15) { cutoff = 12.0; who = '12-14 years'; }
  else if (female || !ctx.gender) { cutoff = 12.0; who = 'women 15+'; }
  else { cutoff = 13.0; who = 'men 15+'; }
  const upper = ctx.age >= 15 ? (female || !ctx.gender ? 16.0 : 17.5) : 15.5;
  const bands = [[severe, 'veryLow', 'Severe anaemia'], [moderateTop, 'low', 'Moderate anaemia'], [cutoff, 'borderline', 'Mild anaemia'], [upper + 0.1, 'normal', 'Normal'], [Infinity, 'high', 'Above the usual range']];
  return { cutoff, severe, moderateTop, upper, who, bands, proof: [{ value: `Anaemia below ${cutoff} g/dL (${who})`, source: SOURCES.whoHb }] };
}

/* ---------- comparing two reports ---------- */

/**
 * Within-person biological variation (CVi, EFLM database) and a typical lab's analytical variation (CVa), in %.
 * Fraser's reference change value: a change is real (95%) only beyond 1.96 x sqrt(2) x sqrt(CVa^2 + CVi^2).
 */
export const VARIATION = {
  sugarFasting: { cvi: 4.5, cva: 2.5, better: 'down' },
  hba1c: { cvi: 1.9, cva: 1.5, better: 'down' },
  cholTotal: { cvi: 5.3, cva: 2.0, better: 'down' },
  ldl: { cvi: 7.8, cva: 4.0, better: 'down' },
  hdl: { cvi: 5.7, cva: 3.0, better: 'up' },
  tg: { cvi: 19.9, cva: 4.0, better: 'down' },
  hb: { cvi: 2.85, cva: 1.5, better: 'range' },
};
export const rcvOf = (kind) => {
  const v = VARIATION[kind];
  return v ? r1(1.96 * Math.SQRT2 * Math.sqrt(v.cva ** 2 + v.cvi ** 2)) : null;
};

const SEVERITY = { normal: 0, info: 0, borderline: 1, low: 2, high: 2, veryLow: 3, veryHigh: 3 };

/**
 * Previous vs present for one test: { pct, rcv, real, verdict, tone, text, rank }.
 * `prevLevel` / `nowLevel` are the levels each value has against this person's range.
 */
export function compareValues(kind, prev, now, prevLevel = 'normal', nowLevel = 'normal') {
  const a = Number(prev); const b = Number(now);
  const rcv = rcvOf(kind);
  if (!(a > 0) || !Number.isFinite(b) || rcv == null) return null;
  const pct = r1(((b - a) / a) * 100);
  const real = Math.abs(pct) > rcv;
  const dir = VARIATION[kind].better;
  const sevA = SEVERITY[prevLevel] ?? 0; const sevB = SEVERITY[nowLevel] ?? 0;
  const better = dir === 'down' ? b < a : dir === 'up' ? b > a : sevB < sevA || (sevA === sevB && prevLevel === 'low' && b > a);
  const say = (verdict, tone, rank, text) => ({ pct, rcv, real, verdict, tone, rank, text });
  if (!real) {
    if (sevB > 0) return say('No real change - still outside range', 'warn', 1, `A change under ${rcv}% is within normal day-to-day variation.`);
    return say('No real change', 'textDim', 4, pct === 0 ? 'Same as before.' : `${better ? 'Slightly better' : 'Slightly worse'}, but within normal variation (${rcv}%) - re-check rather than read into it.`);
  }
  if (sevB > sevA || (sevB === sevA && sevB > 0 && !better)) return say('Got worse', 'danger', 0, `Changed by more than the ${rcv}% that normal variation explains.`);
  if (sevB < sevA || (sevB > 0 && better)) return say('Got better', 'ok', 3, `A real improvement - more than the ${rcv}% normal variation.`);
  return say('Real change but still normal', 'accent', 2, `Beyond the ${rcv}% normal variation, but still in the healthy range.`);
}

export const DISAGREEMENTS = [
  'Armpit fever: India\'s IMNCI uses 37.5 C (99.5 F); the Canadian Paediatric Society lists up to 37.3 C as normal. 37.4 C is shown as "sources differ".',
  'Mouth fever: CPS gives normal up to 37.5 C; AAP and Mayo use 37.8 C (100 F) as fever. 37.6-37.7 C is shown as borderline.',
  'BMI: WHO calls 23-24.9 normal; the India Obesity Commission (2025) calls it overweight for Asian Indians. Both are shown; readings are judged on the Indian bands.',
  'Water: EFSA (2.0 L women / 2.5 L men) and IOM (2.7 / 3.7 L) differ a lot; EFSA is used as the minimum and IOM as the upper normal.',
  'Steps: there is no official step target. 7,000 a day has strong evidence; the benefit levels off at 6,000-8,000 from age 60 and 8,000-10,000 below it.',
  'Sleep: AASM says 7 or more hours for adults; the National Sleep Foundation says 7-9 (7-8 at 65+).',
  'Haemoglobin upper limits are lab ranges, not WHO cut-offs - they vary between labs.',
  'Within-person variation figures are EFLM estimates; your lab\'s own analytical variation may differ from the typical one used here.',
];
