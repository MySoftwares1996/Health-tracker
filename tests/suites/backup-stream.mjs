/** Backups written piece by piece, the password lock, and what the reader makes of them. */
import { webcrypto as wc } from 'node:crypto';
import { writeBackupStream, splitBackup, openEncrypted, makeLock, isEncrypted, ENCRYPTED_KIND } from '../../src/logic/backupStream.js';
import { readBackupFiles, resolveBlobs } from '../../src/logic/backupFile.js';

const b64 = (u8) => Buffer.from(u8).toString('base64');
const unb64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
// The same algorithm the phone's native code uses: PBKDF2-SHA256 -> AES-256-GCM, "nonce.cipher" in base64.
const crypto = {
  makeSalt: async () => b64(wc.getRandomValues(new Uint8Array(16))),
  deriveKey: async (pw, salt, iter) => {
    const base = await wc.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    return b64(new Uint8Array(await wc.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: iter }, base, 256)));
  },
};
const cipher = {
  encrypt: async (key, text) => {
    const nonce = wc.getRandomValues(new Uint8Array(12));
    const k = await wc.subtle.importKey('raw', unb64(key), 'AES-GCM', false, ['encrypt']);
    return `${b64(nonce)}.${b64(new Uint8Array(await wc.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, new TextEncoder().encode(text))))}`;
  },
  decrypt: async (key, packed) => {
    const [n, c] = packed.split('.');
    const k = await wc.subtle.importKey('raw', unb64(key), 'AES-GCM', false, ['decrypt']);
    try { return new TextDecoder().decode(await wc.subtle.decrypt({ name: 'AES-GCM', iv: unb64(n) }, k, unb64(c))); } catch { throw new Error('WRONG_PASSWORD'); }
  },
};

const db = {
  profile: { displayName: 'Asha' },
  water: { log: { '2026-12-20': [{ id: 'a', ml: 250 }] } },
  steps: { daily: { '2026-12-20': 5000 }, sensorBase: 99 },
  healthRecords: { patients: [{ id: 'p1', name: 'Asha', doctors: [{ id: 'd1', prescriptions: [{ id: 'r1', attachments: [{ id: 'f1', uri: 'file:///x/one.jpg', name: 'one', kind: 'image' }, { id: 'f2', uri: 'file:///x/two.pdf', name: 'two', kind: 'pdf' }, { id: 'f3', uri: 'file:///x/gone.jpg', name: 'gone', kind: 'image' }] }] }] }] },
};
const files = { 'file:///x/one.jpg': 'AAAA', 'file:///x/two.pdf': 'BBBB' };
const readBase64 = async (u) => { if (!(u in files)) throw new Error('missing'); return files[u]; };
const sinkOf = () => { const parts = []; let widest = 0; return { parts, write: async (t) => { widest = Math.max(widest, t.length); parts.push(t); }, text: () => parts.join(''), widest: () => widest }; };

export async function run({ ck, section }) {
  section('Backup written piece by piece');
  const plain = sinkOf();
  const n = await writeBackupStream(db, { sink: plain, readBase64 });
  const file = JSON.parse(plain.text());
  ck('the file is valid JSON in the backup-set shape', Array.isArray(file.pieces) && file.core.kind === 'health-backup');
  ck('each readable photo is its own piece; the missing one is skipped', n === 2 && file.pieces.length === 2);
  ck('the photos are placeholders in the core, not inline', !plain.text().includes('"base64":"AAAA"') && JSON.stringify(file.core).includes('$blob'));
  ck('the phone-only counter reading is not in the backup', file.core.data.steps.sensorBase === undefined && file.core.data.steps.daily['2026-12-20'] === 5000);
  ck('the photo text is written as its own chunk, never joined with the rest', plain.parts.length >= 4);
  const got = readBackupFiles([file]);
  const res = resolveBlobs(got.data.healthRecords, got.blobs);
  const atts = res.healthRecords.patients[0].doctors[0].prescriptions[0].attachments;
  ck('the reader gives the photos back', atts[0].base64 === 'AAAA' && atts[1].base64 === 'BBBB');
  ck('the photo that could not be read is counted missing on restore', res.missing === 1 && atts.length === 3 && atts[2].base64 === undefined);

  section('Backup with a password');
  const lock = await makeLock('correct horse', crypto);
  const sink = sinkOf();
  await writeBackupStream(db, { sink, readBase64, cipher, lock });
  const text = sink.text();
  const enc = JSON.parse(text);
  ck('a locked file says so and carries only the salt, never the key', isEncrypted(enc) && enc.kind === ENCRYPTED_KIND && enc.kdf.salt === lock.salt && !text.includes(lock.key));
  ck('nothing readable is in a locked file', !text.includes('Asha') && !text.includes('displayName') && !text.includes('health-backup"'));
  const key = await crypto.deriveKey('correct horse', enc.kdf.salt, enc.kdf.iter);
  const opened = await openEncrypted(enc, key, cipher);
  const back = readBackupFiles([opened]);
  ck('the right password opens it and the data is whole', back.data.profile.displayName === 'Asha' && back.blobs.b0 === 'AAAA' && back.blobs.b1 === 'BBBB');
  let wrong = '';
  try { await openEncrypted(enc, await crypto.deriveKey('wrong', enc.kdf.salt, enc.kdf.iter), cipher); } catch (e) { wrong = e.message; }
  ck('a wrong password is told apart', wrong === 'WRONG_PASSWORD');
  const again = sinkOf();
  await writeBackupStream(db, { sink: again, readBase64, cipher, lock });
  ck('the same data locked twice gives different files (fresh nonce each time)', JSON.parse(again.text()).core !== enc.core);

  section('Splitting');
  const s = await splitBackup({ profile: {} });
  ck('no records: no files to read', s.atts.length === 0 && s.core.data.profile && !s.core.data.healthRecords);
}
