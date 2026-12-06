/**
 * Family: the people the app already knows (Health Measures people, Health Records patients, the "person" on a medicine,
 * the holder of a document or a policy) gathered into one list, and one person's view of their medicines, records,
 * documents and insurance. Pure (no React, no stores) so it is tested; screens/Family.js draws it and familyShare.js
 * writes the "health pack" PDF. Nothing here changes any tool's data: people in different tools are matched by their
 * normalised name (lower case, spaces and punctuation ignored), and "Self" also matches a blank name, Me, Self, Myself
 * and the profile's own name.
 *
 * A person: { key ('me' or the normalised name), name, relation, self, healthId (Health Measures / records id or null),
 *             meds, records, documents, upcoming }
 * A row: { key, tool (route name), openId, title, sub, at (ms or null) } - `tool` + `openId` open it in the owning tool.
 */
import { summaryPeople, healthSummary, healthSummarySpec } from './healthSummary';
import { renewalInfo } from './insuranceCore';
import { daysLeft as docDaysLeft, status as docStatus } from './documentCore';
import { daysLeft as stockDaysLeft } from './medicineCore';
import { dateYear, shortDate } from './dateText';

export const SELF_KEY = 'me';
export const UPCOMING_DAYS = 60;
const SELF_WORDS = ['self', 'me', 'myself'];
const identity = (s) => s;
const fill = (template, values = {}) => String(template).replace(/\{(\w+)\}/g, (all, k) => (values[k] === undefined || values[k] === null ? all : String(values[k])));

/** A name for comparing: lower case, punctuation dropped, spaces collapsed. "  Ravi  K. " -> "ravi k". */
export const nameKey = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

/** The profile's own names (full and first), normalised. */
function selfNames(db) {
  const full = nameKey(db?.profile?.displayName);
  return [...new Set([full, full.split(' ')[0]].filter(Boolean))];
}
/** Does this typed name mean you? A blank one does (a medicine or document with no person is yours). */
const isSelfName = (db, raw) => { const k = nameKey(raw); return !k || SELF_WORDS.includes(k) || selfNames(db).includes(k); };

/** The key of the person a typed name belongs to: 'me' for you, else the normalised name. */
export const personKeyOf = (db, raw) => (isSelfName(db, raw) ? SELF_KEY : nameKey(raw));

/** Several names in one box ("Ravi, Sita & Anu") as separate names. */
const namesIn = (text) => String(text ?? '').split(/[,&;\n]|\band\b/i).map((x) => x.trim()).filter(Boolean);

const patientsOf = (db) => db?.healthRecords?.patients || [];
const medsOf = (db) => db?.medicines?.items || [];
const docsOf = (db) => db?.documents?.items || [];
const policiesOf = (db) => db?.insurance?.policies || [];
const dayMs = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : null; };

const matches = (db, key, raw) => personKeyOf(db, raw) === key;

/** Everyone, yourself first: [{ key, name, relation, self, healthId, meds, records, documents, upcoming }]. */
export function familyPeople(db = {}, now = new Date()) {
  const byKey = new Map();
  const add = (raw, relation = '', healthId = null) => {
    const key = personKeyOf(db, raw);
    const hit = byKey.get(key);
    if (hit) {
      if (!hit.relation && relation && key !== SELF_KEY) hit.relation = relation;
      if (!hit.healthId && healthId) hit.healthId = healthId;
      return;
    }
    const name = key === SELF_KEY ? (String(db?.profile?.displayName || '').trim().split(/\s+/)[0] || 'Me') : String(raw).trim().replace(/\s+/g, ' ');
    byKey.set(key, { key, name, relation: key === SELF_KEY ? 'Self' : relation, self: key === SELF_KEY, healthId });
  };
  add('', 'Self', 'me');
  for (const p of summaryPeople(db)) add(p.id === 'me' ? '' : p.name, p.relation, p.id);
  for (const m of medsOf(db)) if (m && String(m.person || '').trim()) add(m.person);
  for (const d of docsOf(db)) if (d && String(d.holder || '').trim()) add(d.holder);
  for (const p of policiesOf(db)) for (const n of [...namesIn(p?.holder), ...namesIn(p?.insured)]) add(n);

  const out = [...byKey.values()];
  out.sort((a, b) => (b.self ? 1 : 0) - (a.self ? 1 : 0));          // stable: the rest stay in the order they were found
  return out.map((p) => {
    const v = personView(db, p.key, now);
    return { ...p, meds: v.counts.medicines, records: v.counts.records, documents: v.counts.documents, insurance: v.counts.insurance, upcoming: v.counts.upcoming };
  });
}

/** Health Records patients that are this person. */
const patientsFor = (db, key) => patientsOf(db).filter((pt) => (SELF_WORDS.includes(nameKey(pt.relation)) && key === SELF_KEY) || matches(db, key, pt.name));

/** The rows of one person's records, newest first. */
function recordRows(db, key, say) {
  const rows = [];
  const KINDS = { prescriptions: 'Prescription', reports: 'Report', vaccinations: 'Vaccination' };
  for (const pt of patientsFor(db, key)) {
    for (const d of pt.doctors || []) {
      for (const type of Object.keys(KINDS)) {
        for (const r of d[type] || []) {
          const at = dayMs(r.date || r.at);
          rows.push({
            key: `rec:${r.id || `${pt.id}-${d.id}-${type}-${r.date}`}`, tool: 'HealthRecords', openId: r.id || d.id,
            title: r.title || r.name || say(KINDS[type]),
            sub: [say(KINDS[type]), d.name, at != null ? dateYear(new Date(at)) : ''].filter(Boolean).join(' · '), at,
          });
        }
      }
    }
  }
  return rows.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
}

function medicineRows(db, key, say) {
  return medsOf(db).filter((m) => m && matches(db, key, m.person)).map((m) => {
    const left = stockDaysLeft(m);
    const sub = [m.dose, (m.times || []).join(', '), m.active === false ? say('Paused') : '', m.stock != null && left != null && left <= 3 ? say('Refill soon') : ''].filter(Boolean).join(' · ');
    return { key: `med:${m.id}`, tool: 'Medicines', openId: m.id, title: m.name, sub, at: null, active: m.active !== false };
  }).sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || String(a.title).localeCompare(String(b.title)));
}

function documentRows(db, key, now, say) {
  return docsOf(db).filter((d) => d && matches(db, key, d.holder)).map((d) => {
    const left = docDaysLeft(d, now);
    const st = docStatus(d, now);
    const when = d.expiresOn ? `${st === 'expired' ? say('Expired') : say('Expires')} ${dateYear(d.expiresOn)}` : '';
    return { key: `doc:${d.id}`, tool: 'Documents', openId: d.id, title: d.title || d.type, sub: [d.title ? d.type : '', when].filter(Boolean).join(' · '), at: dayMs(d.expiresOn), daysLeft: left, status: st };
  }).sort((a, b) => (a.at ?? 9e15) - (b.at ?? 9e15));
}

function insuranceRows(db, key, now, say) {
  return policiesOf(db).filter((p) => p && [...namesIn(p.holder), ...namesIn(p.insured)].some((n) => matches(db, key, n)) || (p && !String(p.holder || '').trim() && !String(p.insured || '').trim() && key === SELF_KEY)).map((p) => {
    const info = renewalInfo(p, now);
    const when = p.endDate ? `${info.state === 'expired' ? say('Ended') : say('Ends')} ${dateYear(p.endDate)}` : '';
    return { key: `pol:${p.id}`, tool: 'Insurance', openId: p.id, title: [p.insurer, p.name].filter(Boolean).join(' ') || say('Policy'), sub: [p.type, p.policyNo, when].filter(Boolean).join(' · '), at: dayMs(p.endDate), daysLeft: info.days, state: info.state };
  }).sort((a, b) => (a.at ?? 9e15) - (b.at ?? 9e15));
}

/**
 * One person's view: { person, medicines, records, documents, insurance, counts } where each list is rows
 * ({ key, tool, openId, title, sub, at }). `personKey` is a key from familyPeople; an unknown key gives an empty view of that name.
 */
export function personView(db = {}, personKey = SELF_KEY, now = new Date(), say = identity) {
  const key = personKey === SELF_KEY || SELF_WORDS.includes(nameKey(personKey)) ? SELF_KEY : nameKey(personKey);
  const medicines = medicineRows(db, key, say);
  const records = recordRows(db, key, say);
  const documents = documentRows(db, key, now, say);
  const insurance = insuranceRows(db, key, now, say);
  const within = (n) => n != null && n >= 0 && n <= UPCOMING_DAYS;
  const upcoming = documents.filter((d) => within(d.daysLeft)).length + insurance.filter((p) => within(p.daysLeft)).length
    + medsOf(db).filter((m) => m && m.active !== false && matches(db, key, m.person) && m.stock != null && within(stockDaysLeft(m))).length;
  const found = summaryPeople(db).find((p) => personKeyOf(db, p.id === 'me' ? '' : p.name) === key);
  const known = key === SELF_KEY ? { name: String(db?.profile?.displayName || '').trim().split(/\s+/)[0] || 'Me', relation: 'Self' }
    : { name: found?.name || medsOf(db).find((m) => m && matches(db, key, m.person))?.person || docsOf(db).find((d) => d && matches(db, key, d.holder))?.holder || String(personKey), relation: found?.relation || '' };
  return {
    person: { key, name: known.name, relation: known.relation, self: key === SELF_KEY, healthId: found?.id || (key === SELF_KEY ? 'me' : null) },
    medicines, records, documents, insurance,
    counts: { medicines: medicines.filter((m) => m.active).length, records: records.length, documents: documents.length, insurance: insurance.length, upcoming },
  };
}

/** "3 medicines" style summary line of a person's card. */
export function countsLine(p, say = identity, sayf = fill) {
  const parts = [];
  if (p.meds) parts.push(sayf('{n} medicines', { n: p.meds }));
  if (p.records) parts.push(sayf('{n} records', { n: p.records }));
  if (p.documents) parts.push(sayf('{n} documents', { n: p.documents }));
  return parts.length ? parts.join(' · ') : say('Nothing saved yet');
}

/** Initials for the avatar: "Ravi Kumar" -> "RK", "ravi" -> "R", a Telugu / Hindi name -> its first letter. */
export function initialsOf(name) {
  const w = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '?';
  const first = (s) => Array.from(s)[0] || '';
  return (w.length > 1 ? first(w[0]) + first(w[w.length - 1]) : first(w[0])).toUpperCase();
}

/**
 * The "health pack" PDF spec (simplePdf.js) for one person: medicines, latest readings and flagged values (last 30 days),
 * insurance and the document list. Built on healthSummary / healthSummarySpec, with the insurance and documents sections added.
 */
export function healthPackSpec(db = {}, personKey = SELF_KEY, now = new Date(), say = identity) {
  const view = personView(db, personKey, now, say);
  const extra = [];
  extra.push(view.insurance.length
    ? { heading: say('Insurance'), table: { head: [say('Policy'), say('Details'), say('Ends')], rows: view.insurance.map((p) => [p.title, [p.sub.split(' · ')[0]].filter(Boolean).join(''), p.at != null ? dateYear(new Date(p.at)) : '-']), widths: [0.42, 0.34, 0.24] } }
    : { heading: say('Insurance'), lines: [say('None recorded in the app.')] });
  extra.push(view.documents.length
    ? { heading: say('Documents'), table: { head: [say('Document'), say('Expires')], rows: view.documents.map((d) => [d.title, d.at != null ? dateYear(new Date(d.at)) : '-']), widths: [0.62, 0.38] } }
    : { heading: say('Documents'), lines: [say('None recorded in the app.')] });
  const note = { heading: say('Please note'), lines: [say('For your information, not medical advice. Readings were typed in by the person and the ranges are general guides, not a diagnosis. Please talk to your doctor about anything that worries you.')] };

  if (view.person.healthId) {
    const r = healthSummary(db, view.person.healthId, 30, now, say);
    const spec = healthSummarySpec(r, say, now);
    const body = spec.sections.filter((s) => s.heading !== say('Please note'));
    return { ...spec, title: say('Health pack'), sections: [...body, ...extra, note] };
  }
  const meds = view.medicines.filter((m) => m.active);
  const who = [view.person.name, view.person.relation].filter(Boolean).join(' · ');
  return {
    title: say('Health pack'), subtitle: `${who} · ${shortDate(now)}`,
    sections: [
      meds.length ? { heading: say('Medicines'), table: { head: [say('Medicine'), say('Dose and times')], rows: meds.map((m) => [m.title, m.sub || '-']), widths: [0.4, 0.6] } } : { heading: say('Medicines'), lines: [say('None recorded in the app.')] },
      ...extra, note,
    ],
    footer: `${say('Made with Personal Tracker')} ${dateYear(now)}.`,
  };
}

