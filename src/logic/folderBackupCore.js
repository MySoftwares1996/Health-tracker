/**
 * Backup to a folder the person picks (Android's folder picker: Google Drive, a memory card, any folder).
 * The settings kept in db.settings: backupFolder { uri, name }, backupAuto 'off' | 'daily' | 'weekly', backupLast (ISO),
 * backupFiles [{ uri, name, day, at }], backupKeep (how many files to keep) (the files this app made there, newest last; Drive gives files opaque addresses, so the
 * app keeps its own list instead of reading names back), backupError.
 * Pure, so it is tested.
 */
export const KEEP_BACKUPS = 7;                       // the default: the newest this many files stay in the folder
export const KEEP_CHOICES = [3, 5, 7, 14, 30, 0];      // 0 = keep every file (nothing is ever deleted)
/** How many files to keep: the person's choice, 0 meaning all. */
export const keepOf = (settings) => { const k = Number(settings?.backupKeep); return Number.isFinite(k) && k >= 0 && settings?.backupKeep != null ? Math.floor(k) : KEEP_BACKUPS; };
export const AUTO_CHOICES = [['off', 'Off'], ['daily', 'Every day'], ['weekly', 'Every week']];

export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const two = (n) => String(n).padStart(2, '0');
/** The file name without its extension: the day and the time, so a new backup is a new file and never replaces an older one. */
export const stampName = (now = new Date()) => `health-backup-${dayOf(now)}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;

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

/** The list of files with this one added (older ones are never replaced). */
export const addEntry = (files, entry) => [...(Array.isArray(files) ? files : []), entry];

/** Which of the files to delete so that only the newest `keep` stay (0 = keep all). Returns { keep, drop }. */
export function trim(files, keep = KEEP_BACKUPS) {
  const sorted = [...(files || [])].sort((a, b) => String(a.at || a.day).localeCompare(String(b.at || b.day)));
  if (!(keep > 0)) return { keep: sorted, drop: [] };
  return { keep: sorted.slice(-keep), drop: sorted.slice(0, Math.max(0, sorted.length - keep)) };
}

export const BACKUP_STALE_DAYS = 7;

/**
 * A reminder for Home when the data has no recent copy: { title, sub } or null. A phone lost, reset or replaced takes everything with it
 * (Android's own backup is off for this app on purpose), so a week without any backup is worth a nudge. Nothing to protect yet: no nudge.
 */
export function backupNudge(db = {}, now = new Date(), say = (s) => s) {
  const s = db.settings || {};
  const hasData = !!(db.profile?.displayName || db.medicines?.items?.length || db.healthMeasures?.readings?.length || db.documents?.items?.length || db.healthRecords?.patients?.length);
  if (!hasData) return null;
  const last = s.backupLast ? new Date(s.backupLast) : null;
  const valid = last && !Number.isNaN(last.getTime());
  const days = valid ? Math.floor((now.getTime() - last.getTime()) / 86400000) : null;
  if (valid && days < BACKUP_STALE_DAYS) return null;
  if (valid && s.backupFolder?.uri && (s.backupAuto === 'daily' || s.backupAuto === 'weekly') && days < BACKUP_STALE_DAYS * 2) return null;   // the automatic backup is working, give it time
  return valid
    ? { title: say('Back up your data'), sub: `${say('Last backup')} ${days} ${say(days === 1 ? 'day ago' : 'days ago')}` }
    : { title: say('Your data is only on this phone'), sub: say('Pick a backup folder so a lost phone does not lose your records') };
}
