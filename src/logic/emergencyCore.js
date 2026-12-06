/**
 * Emergency card: the few facts someone needs if you cannot speak - blood group, allergies, conditions, medicines, two
 * people to call, your insurance and your doctor. Pure, so it is tested; screens/EmergencyCard.js draws it and
 * emergencyNotice.js posts the optional lock-screen notice.
 *
 * data.emergency = { name, bloodGroup, allergies, conditions, medicines, contacts: [{ name, phone }, { name, phone }],
 *                    insurer, policyNo, doctorName, doctorPhone, lockScreen: boolean }
 * The lock-screen notice is visible without unlocking the phone, so it is off until the person turns it on, and it carries only
 * blood group, allergies and the contacts.
 */
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const NOTICE_TITLE = 'Emergency info';
export const NOTICE_KIND = 'emergency-info';
export const NOTICE_ID = 'emergency-info';
export const LOCK_WARNING = 'Anyone who picks up your phone can read this notice without unlocking it. Turn it on only if you are comfortable with that.';

const text = (v, max = 300) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
/** A phone number kept to digits with an optional leading +, at most 15 digits; '' when there is none. */
export function cleanPhone(v) {
  const s = String(v ?? '').trim();
  const digits = s.replace(/\D/g, '').slice(0, 15);
  return digits ? `${s.startsWith('+') ? '+' : ''}${digits}` : '';
}
export const callUrl = (phone) => { const p = cleanPhone(phone); return p ? `tel:${p}` : ''; };

/** data.emergency with every field present and cleaned; never undefined. */
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const contacts = [0, 1].map((i) => ({ name: text(r.contacts?.[i]?.name, 60), phone: cleanPhone(r.contacts?.[i]?.phone) }));
  const group = text(r.bloodGroup, 4).toUpperCase();
  return {
    name: text(r.name, 60), bloodGroup: BLOOD_GROUPS.includes(group) ? group : '',
    allergies: text(r.allergies), conditions: text(r.conditions), medicines: text(r.medicines, 600), contacts,
    insurer: text(r.insurer, 80), policyNo: text(r.policyNo, 60), doctorName: text(r.doctorName, 60), doctorPhone: cleanPhone(r.doctorPhone),
    lockScreen: r.lockScreen === true,
  };
}

/** The contacts that have a name or a number. */
export const filledContacts = (e) => normalize(e).contacts.filter((c) => c.name || c.phone);

/** True when there is something worth showing on the lock screen (blood group, allergies or a contact). */
export const hasNoticeContent = (e) => { const n = normalize(e); return !!(n.bloodGroup || n.allergies || filledContacts(n).length); };

/**
 * The lock-screen notice: { title, body } or null when there is nothing to show. One line each for blood group, allergies and
 * every contact ("Name: number"). `t` translates the labels.
 */
export function noticeText(e, t = (s) => s) {
  const n = normalize(e);
  if (!hasNoticeContent(n)) return null;
  const lines = [];
  if (n.bloodGroup) lines.push(`${t('Blood group')}: ${n.bloodGroup}`);
  if (n.allergies) lines.push(`${t('Allergies')}: ${n.allergies}`);
  for (const c of filledContacts(n)) lines.push(`${c.name || t('Contact')}${c.phone ? `: ${c.phone}` : ''}`);
  return { title: t(NOTICE_TITLE), body: lines.join('\n') };
}

/** Whether the notice should be on the phone now: the switch is on and there is something to show. */
export const wantNotice = (e) => { const n = normalize(e); return n.lockScreen && hasNoticeContent(n); };

/* ---------- pulled from other tools ---------- */

/** The medicines being taken now, as one line: "Metformin 500 mg, Amlodipine 5 mg". Stopped ones and ones past their end date are left out. */
export function medicinesLine(medicines, now = new Date()) {
  const items = Array.isArray(medicines?.items) ? medicines.items : [];
  const d = new Date(now);
  const pad = (n) => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return items.filter((m) => m && m.name && m.active !== false && (!m.endDate || m.endDate >= today))
    .map((m) => [text(m.name, 40), text(m.dose, 20)].filter(Boolean).join(' ')).join(', ');
}

/** The policy to show on the card: the first health policy still in force, else the first in force. { insurer, policyNo } or null. */
export function insuranceLine(policies, now = new Date()) {
  const list = Array.isArray(policies) ? policies.filter((p) => p && (p.insurer || p.policyNo)) : [];
  const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
  const live = list.filter((p) => { const end = p.endDate ? new Date(`${p.endDate}T00:00:00`).getTime() : NaN; return !Number.isFinite(end) || end >= t0.getTime(); });
  const p = live.find((x) => x.type === 'health') || live[0];
  return p ? { insurer: text(p.insurer, 80), policyNo: text(p.policyNo, 60) } : null;
}

