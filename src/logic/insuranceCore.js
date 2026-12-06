/**
 * Insurance: the policies a person holds, renewal dates, and a check of the cover against the person's needs.
 * Pure logic (no network, no files); reading a policy's text is in insuranceRead.js.
 *
 * The benchmarks below are rules of thumb used by Indian advisers and the IRDAI's own guidance; they are shown as
 * "a guide", never as advice, and every check names its basis so it can be verified.
 */

export const POLICY_TYPES = [
  { key: 'health', icon: '🏥', label: 'Health' },
  { key: 'term', icon: '🛡️', label: 'Term life' },
  { key: 'life', icon: '💼', label: 'Life (savings / ULIP)' },
  { key: 'accident', icon: '🩹', label: 'Personal accident' },
  { key: 'critical', icon: '❤️‍🩹', label: 'Critical illness' },
  { key: 'motor', icon: '🚗', label: 'Motor' },
  { key: 'home', icon: '🏠', label: 'Home' },
  { key: 'travel', icon: '✈️', label: 'Travel' },
  { key: 'other', icon: '📄', label: 'Other' },
];
export const typeOf = (key) => POLICY_TYPES.find((t) => t.key === key) || POLICY_TYPES[POLICY_TYPES.length - 1];

export const FREQUENCIES = [
  { key: 'yearly', label: 'Yearly', perYear: 1 },
  { key: 'half', label: 'Half-yearly', perYear: 2 },
  { key: 'quarterly', label: 'Quarterly', perYear: 4 },
  { key: 'monthly', label: 'Monthly', perYear: 12 },
  { key: 'single', label: 'One time', perYear: 0 },
];

const DAY = 86400000;
const num = (v) => { const n = Number(String(v ?? '').replace(/[, ₹]/g, '')); return Number.isFinite(n) && n > 0 ? n : 0; };
const dateMs = (s) => { if (!s) return 0; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s)); if (!m) return 0; return new Date(+m[1], +m[2] - 1, +m[3]).getTime() || 0; };
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** A typed date as YYYY-MM-DD: accepts 2026-3-31, 31-03-2026 and 31/3/2026; '' when empty or not a real date. */
export function normaliseDate(text) {
  const t = String(text ?? '').trim();
  if (!t) return '';
  let y; let m; let d;
  let x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);
  if (x) { y = +x[1]; m = +x[2]; d = +x[3]; } else if ((x = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t))) { d = +x[1]; m = +x[2]; y = +x[3]; } else return '';
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Lead times in days before the end date (used by blankPolicy and the reminders below). */
export const DEFAULT_REMIND_DAYS = [60, 30, 7, 1];

/** A blank policy of a type. */
export function blankPolicy(type = 'health', id = `${Date.now()}`) {
  return {
    id, type, insurer: '', name: '', policyNo: '', holder: '', insured: '', sumInsured: 0, premium: 0, frequency: 'yearly',
    startDate: '', endDate: '', nominee: '', tpa: '', notes: '', attachments: [], terms: null, ai: null, reminderIds: [], remindDays: [...DEFAULT_REMIND_DAYS],
  };
}

/** Rupees the way people say them: 1,50,000 → "₹1.5 lakh", 2.5 crore. */
export function inr(n) {
  const v = Number(n) || 0;
  if (v >= 1e7) return `₹${+(v / 1e7).toFixed(2)} crore`;
  if (v >= 1e5) return `₹${+(v / 1e5).toFixed(2)} lakh`;
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
}

/** Where a policy stands: { state: 'active'|'soon'|'expired'|'unknown', days } (days to end, negative once past). */
export function renewalInfo(policy, now = new Date()) {
  const end = dateMs(policy?.endDate);
  if (!end) return { state: 'unknown', days: null };
  const days = Math.round((end - startOfDay(now)) / DAY);
  if (days < 0) return { state: 'expired', days };
  return { state: days <= 30 ? 'soon' : 'active', days };
}

export const isActive = (p, now = new Date()) => { const r = renewalInfo(p, now); return r.state === 'active' || r.state === 'soon' || r.state === 'unknown'; };

export function renewalWords(p, now = new Date()) {
  const r = renewalInfo(p, now);
  if (r.state === 'unknown') return 'Renewal date not set';
  if (r.days < 0) return `Expired ${-r.days} day${r.days === -1 ? '' : 's'} ago`;
  if (r.days === 0) return 'Ends today';
  if (r.days === 1) return 'Ends tomorrow';
  if (r.days <= 60) return `Ends in ${r.days} days`;
  return `Renews ${new Date(dateMs(p.endDate)).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/**
 * When to remind before the end date: by default 2 months ahead, then 1 month, a week and a day (the person can pick others or add their own),
 * at 10 am, only those still in the future.
 */
export const REMIND_DAYS = DEFAULT_REMIND_DAYS;
export const REMIND_CHOICES = [90, 60, 45, 30, 15, 7, 3, 1];
export const MAX_REMIND_DAYS = 365;
/** A clean list of lead times: whole days from 1 to 365, no repeats, longest first, at most 8. Anything that is not a list means the default. */
export function cleanRemindDays(days) {
  if (!Array.isArray(days)) return [...DEFAULT_REMIND_DAYS];
  const out = [...new Set(days.map((d) => Math.round(Number(d))).filter((d) => Number.isFinite(d) && d >= 1 && d <= MAX_REMIND_DAYS))];
  return out.sort((a, b) => b - a).slice(0, 8);
}
/** "2 months", "1 month", "1 week", "7 days", "1 day": a lead time in words. */
export function leadWords(d) {
  if (d === 1) return '1 day';
  if (d === 7) return '1 week';
  if (d >= 30 && d % 30 === 0) return `${d / 30} month${d === 30 ? '' : 's'}`;
  return `${d} days`;
}
export function reminderTimes(policy, now = new Date()) {
  const end = dateMs(policy?.endDate);
  if (!end) return [];
  return cleanRemindDays(policy?.remindDays).map((d) => {
    const t = new Date(end); t.setDate(t.getDate() - d); t.setHours(10, 0, 0, 0);
    return { at: t, daysBefore: d };
  }).filter((x) => x.at.getTime() > now.getTime() + 60000).sort((a, b) => a.at - b.at);
}

export function reminderText(policy, daysBefore) {
  const name = [policy.insurer, policy.name].filter(Boolean).join(' ') || typeOf(policy.type).label;
  const when = daysBefore === 1 ? 'tomorrow' : daysBefore >= 30 && daysBefore % 30 === 0 ? `in ${leadWords(daysBefore)}` : `in ${daysBefore} days`;
  return { title: `${typeOf(policy.type).icon} Insurance renewal ${when}`, body: `${name} ends ${when}. Renew before it lapses so there is no gap in cover.` };
}

/** Premium per year, whatever the payment frequency (a one-time premium counts as nothing yearly). */
export function yearlyPremium(p) {
  const f = FREQUENCIES.find((x) => x.key === p.frequency) || FREQUENCIES[0];
  return Math.round(num(p.premium) * f.perYear);
}

/** What the policies add up to: cover and yearly premium per type, over the policies still in force. */
export function totals(policies = [], now = new Date()) {
  const byType = {};
  let premium = 0;
  for (const p of policies) {
    if (!isActive(p, now)) continue;
    const t = byType[p.type] || (byType[p.type] = { count: 0, cover: 0, premium: 0 });
    t.count += 1; t.cover += num(p.sumInsured); t.premium += yearlyPremium(p);
    premium += yearlyPremium(p);
  }
  return { byType, premium, active: policies.filter((p) => isActive(p, now)).length };
}

/** The soonest policy to end (active ones, then expired), for the headline. */
export function nextRenewal(policies = [], now = new Date()) {
  const live = policies.map((p) => ({ p, r: renewalInfo(p, now) })).filter((x) => x.r.state === 'active' || x.r.state === 'soon');
  live.sort((a, b) => a.r.days - b.r.days);
  return live[0]?.p || null;
}

/* ---------- what the person needs ---------- */

export const CITY_TIERS = [
  { key: 'metro', label: 'Metro (Mumbai, Delhi, Chennai, Hyderabad…)' },
  { key: 'tier1', label: 'Large city' },
  { key: 'other', label: 'Smaller town' },
];
export const GOALS = [
  { key: 'health', label: 'Hospital bills' },
  { key: 'family', label: 'Protect my family’s income' },
  { key: 'loan', label: 'Cover a loan' },
  { key: 'accident', label: 'Accident / disability' },
  { key: 'illness', label: 'Serious illness' },
  { key: 'parents', label: 'Parents’ health' },
  { key: 'vehicle', label: 'Vehicle' },
  { key: 'home', label: 'Home' },
  { key: 'travel', label: 'Travel' },
];


export function normaliseNeeds(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    age: r.age ? String(r.age) : '', city: CITY_TIERS.some((c) => c.key === r.city) ? r.city : 'metro',
    spouse: r.spouse === true, kids: Math.max(0, Math.min(6, Number(r.kids) || 0)), parents: Math.max(0, Math.min(2, Number(r.parents) || 0)),
    income: r.income ? String(r.income) : '', loans: r.loans ? String(r.loans) : '', conditions: r.conditions === true, smoker: r.smoker === true,
    vehicle: ['none', 'bike', 'car', 'both'].includes(r.vehicle) ? r.vehicle : 'none', ownsHome: r.ownsHome === true,
    budget: r.budget ? String(r.budget) : '', goals: Array.isArray(r.goals) ? r.goals.filter((g) => GOALS.some((x) => x.key === g)) : [], notes: String(r.notes || '').slice(0, 600),
  };
}

/** Health cover a family of this size and city is usually advised to hold (base + super top-up), in rupees. */
export function healthGuide(needs) {
  const n = normaliseNeeds(needs);
  const members = 1 + (n.spouse ? 1 : 0) + n.kids;
  const base = { metro: 1000000, tier1: 700000, other: 500000 }[n.city];
  const total = Math.round(base * (members <= 1 ? 1 : members === 2 ? 1.5 : 2) / 100000) * 100000;
  return { members, base: Math.round(total / 2 / 100000) * 100000 || base, total, parentsSeparate: n.parents > 0 };
}

/** Term cover a person is usually advised to hold: about 10-15 times the yearly income, plus loans. Rupees; 0 without income. */
export function termGuide(needs) {
  const n = normaliseNeeds(needs);
  const income = num(n.income); const loans = num(n.loans);
  if (!income) return { low: 0, high: 0 };
  const dependants = n.spouse || n.kids > 0 || n.parents > 0;
  const mult = dependants ? [12, 15] : [8, 10];
  return { low: income * mult[0] + loans, high: income * mult[1] + loans };
}

const SEV = { high: 3, medium: 2, low: 1, ok: 0 };

/**
 * What is missing or weak, most important first: [{ id, type, severity, title, detail, basis }].
 * `policies` are the saved ones; only those still in force count.
 */
export function gapAnalysis(needsRaw, policies = [], now = new Date()) {
  const needs = normaliseNeeds(needsRaw);
  const t = totals(policies, now);
  const out = [];
  const add = (id, type, severity, title, detail, basis) => out.push({ id, type, severity, title, detail, basis });
  const cover = (k) => t.byType[k]?.cover || 0;
  const count = (k) => t.byType[k]?.count || 0;

  for (const p of policies) {
    const r = renewalInfo(p, now);
    if (r.state === 'expired') add(`expired-${p.id}`, p.type, p.type === 'motor' ? 'high' : 'medium', `${[p.insurer, p.name].filter(Boolean).join(' ') || typeOf(p.type).label} has expired`, `It ended ${-r.days} days ago. ${p.type === 'motor' ? 'Driving without at least third-party motor insurance is an offence under the Motor Vehicles Act.' : 'Renew it, or the cover is gone; waiting periods may start again after a long gap.'}`, 'Policy end date');
    else if (r.state === 'soon') add(`soon-${p.id}`, p.type, 'medium', `${[p.insurer, p.name].filter(Boolean).join(' ') || typeOf(p.type).label} ends in ${r.days} day${r.days === 1 ? '' : 's'}`, 'Renew before the end date; insurers give a grace period, but cover and the no-claim bonus can be lost.', 'Policy end date');
  }

  const hg = healthGuide(needs);
  const hc = cover('health');
  if (!count('health')) add('no-health', 'health', 'high', 'No health insurance on record', `A hospital stay can cost lakhs. For ${hg.members} ${hg.members === 1 ? 'person' : 'people'} in this kind of city, about ${inr(hg.total)} in total is commonly advised.`, 'Adviser rule of thumb; check hospital costs in your city');
  else if (hc < hg.total * 0.6) add('low-health', 'health', hc < hg.total * 0.3 ? 'high' : 'medium', `Health cover ${inr(hc)} is below the usual guide of ${inr(hg.total)}`, 'A cheap “super top-up” on top of a base policy raises cover a lot for a small premium.', 'Adviser rule of thumb');
  if (needs.parents > 0 && !policies.some((p) => p.type === 'health' && isActive(p, now) && /parent|mother|father/i.test(`${p.insured} ${p.name} ${p.notes}`))) {
    add('parents-health', 'health', 'medium', 'Parents’ health cover not found', 'Parents are better insured on their own policy: adding them to a family floater raises its premium and one claim can use up the family’s cover. Senior-citizen plans also have longer waiting periods, so earlier is better.', 'Adviser rule of thumb');
  }

  const tg = termGuide(needs);
  const dependants = needs.spouse || needs.kids > 0 || needs.parents > 0 || num(needs.loans) > 0;
  if (dependants) {
    if (!count('term')) add('no-term', 'term', 'high', 'No term life insurance on record', tg.low ? `With people or a loan depending on your income, about ${inr(tg.low)} to ${inr(tg.high)} is the usual guide (10–15 times yearly income plus loans).` : 'Add your yearly income under My needs to see the cover usually advised. Term cover is the cheapest way to protect dependants.', '10–15× annual income guide');
    else if (tg.low && cover('term') < tg.low * 0.7) add('low-term', 'term', 'medium', `Term cover ${inr(cover('term'))} is below the usual ${inr(tg.low)}–${inr(tg.high)}`, 'Cover should replace your income for the years your family would need it, and clear loans.', '10–15× annual income guide');
  }
  if (count('life') && !count('term')) add('life-only', 'term', 'low', 'Savings-type life policies are not a substitute for term cover', 'Endowment and ULIP plans give a small cover for a large premium. A pure term plan gives far more protection per rupee.', 'Adviser rule of thumb');

  if (num(needs.income) && !count('accident') && (needs.goals.includes('accident') || dependants)) add('no-pa', 'accident', 'low', 'No personal accident cover', 'Health and term policies may not pay for lost income after a disabling accident. Personal accident cover is cheap and pays for disability.', 'Adviser rule of thumb');
  if (needs.conditions || needs.goals.includes('illness') || (Number(needs.age) >= 35 && !count('critical'))) {
    if (!count('critical')) add('no-ci', 'critical', 'low', 'No critical illness cover', 'A lump sum on diagnosis of cancer, heart attack and similar illnesses covers income loss and treatment beyond what health insurance pays.', 'Adviser rule of thumb');
  }
  if (needs.vehicle !== 'none' && !count('motor')) add('no-motor', 'motor', 'high', 'No motor insurance on record', 'At least third-party cover is compulsory for every vehicle on the road. A comprehensive policy also pays for your own vehicle.', 'Motor Vehicles Act 1988');
  if (needs.ownsHome && !count('home')) add('no-home', 'home', 'low', 'No home insurance on record', 'Cover for the building and contents against fire, flood and theft is inexpensive. The IRDAI standard product is Bharat Griha Raksha.', 'IRDAI standard product');
  if (needs.goals.includes('travel') && !count('travel')) add('no-travel', 'travel', 'low', 'No travel insurance on record', 'Worth having for any trip abroad: medical emergencies abroad are very expensive.', 'Adviser rule of thumb');

  out.sort((a, b) => SEV[b.severity] - SEV[a.severity]);
  return out;
}

/* ---------- checks on one policy ---------- */

const YEARS = (months) => Math.round((months / 12) * 10) / 10;

/**
 * Clauses in a read policy that commonly cause a claim to be reduced or refused: [{ severity, text }].
 * `terms` is the object the reader extracted (see readPolicyText in insuranceRead.js); unknown values are skipped,
 * never guessed.
 */
export function policyChecks(policy) {
  const t = policy?.terms || {};
  const out = [];
  const add = (severity, text) => out.push({ severity, text });
  if (policy?.type === 'health' || policy?.type === 'critical') {
    if (t.roomRentLimit) add('high', `Room rent is limited (${t.roomRentLimit}). A costlier room reduces the whole claim in proportion, not only the room charge.`);
    if (num(t.copayPercent) > 0) add('medium', `You pay ${num(t.copayPercent)}% of every claim yourself (co-payment).`);
    if (num(t.pedWaitingMonths) > 36) add('high', `Pre-existing illnesses wait ${YEARS(num(t.pedWaitingMonths))} years. IRDAI’s rules since 2024 allow at most 3 years.`);
    else if (num(t.pedWaitingMonths) > 0) add('low', `Pre-existing illnesses are covered only after ${YEARS(num(t.pedWaitingMonths))} year${num(t.pedWaitingMonths) === 12 ? '' : 's'}.`);
    if (t.subLimits?.length) add('medium', `Sub-limits apply: ${t.subLimits.slice(0, 4).join('; ')}.`);
    if (t.diseaseCaps?.length) add('medium', `Some illnesses have a capped payout: ${t.diseaseCaps.slice(0, 3).join('; ')}.`);
    if (t.restoration === false) add('low', 'No restoration of the sum insured after a claim is mentioned.');
  }
  if (!policy?.nominee && (policy?.type === 'term' || policy?.type === 'life' || policy?.type === 'accident')) add('medium', 'No nominee recorded. Add one with the insurer so the money reaches the right person.');
  if (t.exclusions?.length) add('low', `Not covered: ${t.exclusions.slice(0, 5).join('; ')}${t.exclusions.length > 5 ? '…' : ''}.`);
  const order = { high: 0, medium: 1, low: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}

/** A saved policy built from what the reader returned plus the user's own edits. */
export function applyReading(base, data) {
  const d = data || {};
  const pick = (a, b) => (a === undefined || a === null || a === '' || a === 0 ? b : a);
  const type = POLICY_TYPES.some((x) => x.key === d.type) ? d.type : base.type;
  return {
    ...base, type,
    insurer: pick(base.insurer, d.insurer || ''), name: pick(base.name, d.productName || ''), policyNo: pick(base.policyNo, d.policyNumber || ''),
    holder: pick(base.holder, d.policyHolder || ''), insured: pick(base.insured, (d.insuredPersons || []).join(', ')),
    sumInsured: pick(base.sumInsured, num(d.sumInsured)), premium: pick(base.premium, num(d.premium)),
    frequency: FREQUENCIES.some((f) => f.key === d.premiumFrequency) ? (base.premium ? base.frequency : d.premiumFrequency) : base.frequency,
    startDate: pick(base.startDate, d.startDate || ''), endDate: pick(base.endDate, d.endDate || ''), nominee: pick(base.nominee, d.nominee || ''),
    terms: d.terms || base.terms || null, ai: { summary: d.summary || '', keyPoints: d.keyPoints || [], at: new Date().toISOString() },
  };
}

/**
 * A rupee amount as it is typed, kept as text: digits and one decimal point with up to 2 decimals, so
 * "12500.50" stays 12500.50 (digits only made it 1250050). Commas and ₹ drop out; saved whole numbers load as they were.
 */
export function moneyText(v) {
  const [whole, ...rest] = String(v ?? '').replace(/[^0-9.]/g, '').split('.');
  return rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
}
