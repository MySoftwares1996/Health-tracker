/**
 * Backup to a folder the person picks (Android's folder picker: Google Drive, a memory card, any folder).
 * The settings kept in db.settings: backupFolder { uri, name }, backupAuto 'off' | 'daily' | 'weekly', backupLast (ISO),
 * backupFiles [{ uri, name, day }] (the files this app made there, newest last; Drive gives files opaque addresses, so the
 * app keeps its own list instead of reading names back), backupError.
 * Pure, so it is tested.
 */
export const KEEP_BACKUPS = 7;                       // the newest this many files stay in the folder
export const AUTO_CHOICES = [['off', 'Off'], ['daily', 'Every day'], ['weekly', 'Every week']];

export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** The file name without its extension (the phone adds .json). */
export const stampName = (now = new Date()) => `health-backup-${dayOf(now)}`;

/** A readable name for a folder address. */
export function folderLabel(uri) {
  const s = String(uri || '');
  if (!s) return '';
  if (/com\.google\.android\.apps\.docs/.test(s)) return 'Google Drive folder';
  let tail = s;
  try { tail = decodeURIComponent(s.split('/tree/')[1] || s); } catch { /* keep the raw text */ }
  const path = tail.split(':').slice(1).join(':').replace(/\/document\/.*$/, '');
  if (/externalstorage/.test(s)) return path ? `Phone: ${path}` : 'Phone storage';
  return path || 'Selected folder';
}

/** Is an automatic backup due? Daily: not yet made today. Weekly: the last one is 7 days old or more. */
export function isDue(settings, now = new Date()) {
  const s = settings || {};
  if (!s.backupFolder?.uri) return false;
  if (s.backupAuto !== 'daily' && s.backupAuto !== 'weekly') return false;
  if (!s.backupLast) return true;
  const last = new Date(s.backupLast);
  if (Number.isNaN(last.getTime())) return true;
  if (s.backupAuto === 'daily') return dayOf(last) !== dayOf(now);
  return now.getTime() - last.getTime() >= 7 * 86400000 - 3600000;      // an hour of slack, so "every 7 days" is not missed by minutes
}

/** The list of files with this one added; a file made on the same day replaces the earlier one. Returns { files, replaced }. */
export function addEntry(files, entry) {
  const list = Array.isArray(files) ? files : [];
  return { files: [...list.filter((f) => f.day !== entry.day), entry], replaced: list.filter((f) => f.day === entry.day) };
}

/** Which of the files to delete so that only the newest `keep` stay. Returns { keep, drop }. */
export function trim(files, keep = KEEP_BACKUPS) {
  const sorted = [...(files || [])].sort((a, b) => String(a.day).localeCompare(String(b.day)));
  const n = Math.max(1, keep);
  return { keep: sorted.slice(-n), drop: sorted.slice(0, Math.max(0, sorted.length - n)) };
}
