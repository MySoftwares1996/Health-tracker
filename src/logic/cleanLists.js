/**
 * Removes empty slots (null, numbers, text) from the lists of a damaged or hand-edited file, so that one bad entry
 * cannot stop a whole screen from opening after a restore. Real entries are never touched, and when nothing needs
 * cleaning the very same object comes back (so nothing is saved again for no reason).
 */
const isRec = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const cleanArr = (a) => (Array.isArray(a) && !a.every(isRec) ? a.filter(isRec) : a);
/** o[k] cleaned; the same o when it was already clean. */
const list = (o, k) => {
  if (!isRec(o) || !Array.isArray(o[k])) return o;
  const c = cleanArr(o[k]);
  return c === o[k] ? o : { ...o, [k]: c };
};
/** fn applied to every item; the same array when no item changed. */
const each = (arr, fn) => {
  let changed = false;
  const out = arr.map((x) => { const y = fn(x); if (y !== x) changed = true; return y; });
  return changed ? out : arr;
};

export function cleanLists(db) {
  if (!isRec(db)) return db;
  let out = db;
  const section = (name, fn) => {
    const cur = out[name];
    if (!isRec(cur)) return;
    const next = fn(cur);
    if (next !== cur) out = { ...out, [name]: next };
  };
  section('medicines', (m) => list(m, 'items'));
  section('habits', (h) => list(list(h, 'items'), 'places'));
  section('documents', (d) => list(d, 'items'));
  section('insurance', (i) => list(i, 'policies'));
  section('walk', (w) => list(w, 'reminders'));
  section('healthMeasures', (h) => list(list(list(h, 'people'), 'readings'), 'reports'));
  section('water', (w) => {
    if (!isRec(w.log)) return w;
    let log = w.log;
    for (const k of Object.keys(w.log)) {
      const c = cleanArr(w.log[k]);
      if (c !== w.log[k]) { if (log === w.log) log = { ...w.log }; log[k] = c; }
    }
    return log === w.log ? w : { ...w, log };
  });
  section('healthRecords', (hr) => {
    const withPatients = list(hr, 'patients');
    if (!Array.isArray(withPatients.patients)) return withPatients;
    const patients = each(withPatients.patients, (p) => {
      const withDoctors = list(p, 'doctors');
      if (!Array.isArray(withDoctors.doctors)) return withDoctors;
      const doctors = each(withDoctors.doctors, (d) => list(list(list(d, 'prescriptions'), 'reports'), 'vaccinations'));
      return doctors === withDoctors.doctors ? withDoctors : { ...withDoctors, doctors };
    });
    return patients === withPatients.patients ? withPatients : { ...withPatients, patients };
  });
  return out;
}
