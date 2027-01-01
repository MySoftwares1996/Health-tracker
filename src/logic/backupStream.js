/**
 * Backups written piece by piece, and the password lock around them. Pure: the file writer and the cipher are passed in, so this runs under plain node.
 *
 * A big backup (many scans) used to be one huge text built in memory. Here the photos and PDFs are read and written one at a time,
 * so the most the phone holds at once is one file. The file is the "backup set" shape the reader already knows:
 *   { "core": <the whole backup, photos as { $blob: 'b0' }>, "pieces": [ { id: 'b0', n: 0, of: 1, data: <base64> }, ... ] }
 * With a password every chunk is encrypted on its own (AES-256-GCM):
 *   { app, kind: 'health-backup-encrypted', v: 1, kdf: { name, salt, iter }, core: <locked>, pieces: [ { id, n, of, data: <locked> } ] }
 * A sink is { write(text) }; a cipher is { encrypt(key, text), decrypt(key, locked) } (both may be async).
 */
import { APP_NAME, SECTIONS } from './backupFile';
import { mapAttachments } from './healthRecordsCore';

export const ENCRYPTED_KIND = 'health-backup-encrypted';
export const KDF = { name: 'pbkdf2-sha256', iter: 150000 };
export const isEncrypted = (f) => !!f && typeof f === 'object' && f.kind === ENCRYPTED_KIND;

const extOf = (uri = '') => (uri.split('?')[0].split('.').pop() || '').toLowerCase();

/** The backup's content with each photo / PDF replaced by a { $blob } placeholder, and the list of files to read: { core, atts: [{ id, uri }] }. */
export async function splitBackup(db, now = new Date()) {
  const data = {};
  for (const key of SECTIONS) if (db[key] != null) data[key] = db[key];
  if (data.steps?.sensorBase) { const { sensorBase, ...steps } = data.steps; data.steps = steps; }   // eslint-disable-line no-unused-vars
  const atts = [];
  if (data.healthRecords) {
    const patients = await mapAttachments(data.healthRecords.patients || [], async (a) => {
      if (!a?.uri) return a;
      const id = `b${atts.length}`;
      atts.push({ id, uri: a.uri });
      return { id: a.id, name: a.name, kind: a.kind, ext: extOf(a.uri) || (a.kind === 'pdf' ? 'pdf' : a.kind === 'file' ? 'bin' : 'jpg'), base64: { $blob: id } };
    });
    data.healthRecords = { ...data.healthRecords, patients };
  }
  return { core: { app: APP_NAME, kind: 'health-backup', schema: 2, exportedAt: now.toISOString(), data }, atts };
}

/**
 * Writes the backup into the sink one piece at a time. `lock` is { salt, key, iter } for a password-protected file, or null.
 * A photo that cannot be read is left out (the restore reports it as missing). Returns the number of files written.
 */
export async function writeBackupStream(db, { sink, readBase64, cipher = null, lock = null, now = new Date() }) {
  const { core, atts } = await splitBackup(db, now);
  const seal = async (text) => (lock && cipher ? cipher.encrypt(lock.key, text) : text);
  const coreText = JSON.stringify(core);
  if (lock) await sink.write(`{"app":${JSON.stringify(APP_NAME)},"kind":"${ENCRYPTED_KIND}","v":1,"kdf":${JSON.stringify({ name: KDF.name, salt: lock.salt, iter: lock.iter })},"core":${JSON.stringify(await seal(coreText))},"pieces":[`);
  else await sink.write(`{"core":${coreText},"pieces":[`);
  let written = 0;
  for (const att of atts) {
    let b64 = '';
    try { b64 = await readBase64(att.uri); } catch { b64 = ''; }
    if (!b64) continue;
    const data = lock ? await seal(b64) : b64;
    await sink.write(`${written ? ',' : ''}{"id":"${att.id}","n":0,"of":1,"data":${JSON.stringify(data)}}`);
    written += 1;
  }
  await sink.write(']}');
  return written;
}

/** Opens a locked file with the key made from the password. Throws 'WRONG_PASSWORD' when the key does not fit. Returns the plain { core, pieces } set. */
export async function openEncrypted(file, key, cipher) {
  let core;
  try { core = JSON.parse(await cipher.decrypt(key, file.core)); } catch (e) { throw new Error(String(e?.message || '').includes('WRONG_PASSWORD') || e instanceof SyntaxError ? 'WRONG_PASSWORD' : (e?.message || 'WRONG_PASSWORD')); }
  const pieces = [];
  for (const p of file.pieces || []) pieces.push({ ...p, data: await cipher.decrypt(key, p.data) });
  return { core, pieces };
}

/** The lock a new password makes: { salt, key, iter }. */
export async function makeLock(password, crypto) {
  const salt = await crypto.makeSalt();
  return { salt, iter: KDF.iter, key: await crypto.deriveKey(password, salt, KDF.iter) };
}
