/** Export and import of the whole app's data as one JSON file (photos and PDFs travel inside it). */
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as SecureStore from 'expo-secure-store';
import { quiet } from '../logic/errorLog';
import { addEntry, trim, stampName, folderLabel, dayOf, KEEP_BACKUPS } from '../logic/folderBackupCore';
import { buildBackup, readBackupFiles, resolveBlobs, unpackHealthRecords, describe } from '../logic/backupFile';
import { mapAttachments } from '../logic/healthRecordsCore';
import { writeBackupStream, openEncrypted, makeLock, isEncrypted } from '../logic/backupStream';

// The app's own writer and cipher (Android): files are written piece by piece, and passwords lock them.
const Native = Platform.OS === 'android' ? requireOptionalNativeModule('FolderBackup') : null;
const streamSupported = !!Native && typeof Native.beginWrite === 'function';
export const lockSupported = () => !!Native && typeof Native.deriveKey === 'function';
export const restoreFolderSupported = () => streamSupported && typeof Native.listFolder === 'function';
const nativeCrypto = { makeSalt: () => Native.makeSalt(), deriveKey: (pw, salt, iter) => Native.deriveKey(pw, salt, iter) };
const nativeCipher = { encrypt: (key, text) => Native.encryptText(key, text), decrypt: (key, packed) => Native.decryptText(key, packed) };
/** A new password lock: { salt, key, iter }. Keep it in the settings; the file carries only the salt. */
export const makeBackupLock = (password) => makeLock(password, nativeCrypto);

const KEY_NAME = 'HT_BACKUP_KEY';
/** Keeps the key in the phone's secure storage (Android Keystore); the settings hold only the salt. Returns what to save in the settings. */
export async function saveBackupLock(lock) {
  await SecureStore.setItemAsync(KEY_NAME, lock.key);
  return { salt: lock.salt, iter: lock.iter };
}
export const forgetBackupLock = () => SecureStore.deleteItemAsync(KEY_NAME).catch(quiet('backup'));
/** The full lock { salt, iter, key } for the settings' public part, or null when no password is set. Throws a sentence when the key is gone. */
export async function loadBackupLock(settings) {
  const l = settings?.backupLock;
  if (!l) return null;
  if (l.key) return l;                                    // made by an earlier version, before the key moved to secure storage
  let key = null;
  try { key = await SecureStore.getItemAsync(KEY_NAME); } catch (e) { quiet('backup')(e); }
  if (!key) throw new Error('The backup password is missing on this phone. Set it again in Settings, Password for backups.');
  return { salt: l.salt, iter: l.iter, key };
}
/** A lock an earlier version kept in the settings moves to secure storage. Returns the public part to put in the settings, or null when nothing changes. */
export async function migrateBackupLock(settings) {
  const l = settings?.backupLock;
  if (!l?.key) return null;
  try { return await saveBackupLock(l); } catch (e) { quiet('backup')(e); return null; }
}

/** A file written in pieces: { write(text), end() -> uri, abort() }. `target` is a picked folder address or a local folder. */
async function openSink(target, name, mime) {
  const h = await Native.beginWrite(target, name, mime);
  return { write: (t) => Native.appendWrite(h, t), end: () => Native.endWrite(h), abort: () => Native.abortWrite(h).catch(() => {}) };
}
async function streamTo(db, target, name, lock) {
  const sink = await openSink(target, name, 'application/json');
  try {
    await writeBackupStream(db, { sink, readBase64, cipher: nativeCipher, lock: lock?.key ? lock : null });
    return await sink.end();
  } catch (e) { await sink.abort(); throw e; }
}

const DIR = `${FileSystem.documentDirectory || ''}attachments/`;
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Backup copies left in the cache (made for sharing, or copied in by the file picker) are health data: removed. */
async function cleanCache(extra) {
  try {
    const dir = FileSystem.cacheDirectory;
    if (!dir) return;
    for (const f of await FileSystem.readDirectoryAsync(dir)) if (/^health-backup-.*\.json$/.test(f)) await FileSystem.deleteAsync(`${dir}${f}`, { idempotent: true });
    if (extra) await FileSystem.deleteAsync(extra, { idempotent: true });
  } catch (e) { quiet('backup')(e); }
}
const readBase64 = (uri) => FileSystem.readAsStringAsync(uri, { encoding: 'base64' });

async function writeBase64(base64, ext) {
  if (Platform.OS === 'web' || !FileSystem.documentDirectory) return `data:application/octet-stream;base64,${base64}`;
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
  const uri = `${DIR}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext || 'bin'}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: 'base64' });
  return uri;
}

/** Makes the backup file and opens the share sheet (save to Files / Drive, send by mail...). Returns the file name. */
export async function exportBackup(db, lock = null) {
  const name = `health-backup-${day()}.json`;
  if (streamSupported && Platform.OS !== 'web') {
    await cleanCache();
    const uri = await streamTo(db, FileSystem.cacheDirectory, name, lock);
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Save your backup' });
    return name;
  }
  const json = JSON.stringify(await buildBackup(db, readBase64));
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
    return name;
  }
  await cleanCache();                                   // older copies go before the new one is made
  const uri = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, json);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Save your backup' });
  return name;
}

const PARTS = () => `${FileSystem.cacheDirectory || ''}restore-parts/`;
/** The pieces split off a backup being restored are health data: removed when the restore is done. */
const cleanParts = () => (Platform.OS === 'web' ? Promise.resolve() : FileSystem.deleteAsync(PARTS(), { idempotent: true }).catch(quiet('backup')));

/**
 * Reads a backup file into its parsed form without holding the whole text: the photos and PDFs are split off into files and
 * each piece is { id, n, of, file } until it is needed. Where the app's reader is missing, the file is read whole as before.
 */
async function parseBackupFile(uri) {
  if (Native && typeof Native.explode === 'function') {
    try {
      await cleanParts();
      const m = JSON.parse(await Native.explode(uri, PARTS()));
      if (m.pieces.length) m.head.pieces = m.pieces;
      return m.head;
    } catch (e) { quiet('backup')(e); }
  }
  const text = Platform.OS === 'web' ? await (await fetch(uri)).text() : /^content:/.test(uri) && SAF ? await SAF.readAsStringAsync(uri) : await FileSystem.readAsStringAsync(uri);
  try { return JSON.parse(text); } catch { throw new Error('This file is not a backup. Pick the file you saved with Export.'); }
}

/** Opens parsed backup files; a password-locked one asks `askPassword()` (a promise of the text, or null when cancelled). Returns { data, blobs, exportedAt, files } or null. */
async function readParsed(parsed, askPassword) {
  const open = []; const lazy = {};
  for (const f of parsed) {
    const refs = (f.pieces || []).filter((p) => p?.file);                 // pieces still in their own files
    const whole = refs.length ? { ...f, pieces: (f.pieces || []).filter((p) => !p?.file) } : f;
    let key = null;
    if (!isEncrypted(f)) open.push(whole);
    else {
      if (!lockSupported()) throw new Error('This backup is locked with a password. Update the app to open it.');
      const pw = askPassword ? await askPassword() : null;
      if (!pw) return null;
      try {
        key = await Native.deriveKey(pw, f.kdf?.salt || '', Number(f.kdf?.iter) || 150000);
        open.push(await openEncrypted(whole, key, nativeCipher));
      } catch (e) { throw new Error(String(e?.message || '').includes('WRONG_PASSWORD') ? 'That password does not open this backup. Try again.' : 'This backup is damaged and could not be opened.'); }
    }
    for (const p of refs) lazy[p.id] = { file: p.file, key };
  }
  return { ...readBackupFiles(open), files: parsed.length, lazy };
}

/** Asks for one or more backup files and reads them. Returns { data, blobs, files } or null when cancelled. */
export async function pickBackup(askPassword) {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/*', '*/*'], multiple: true, copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.length) return null;
  const parsed = [];
  for (const a of r.assets) {
    try { parsed.push(await parseBackupFile(a.uri)); }
    finally { if (Platform.OS !== 'web') await cleanCache(a.uri); }   // the picker's copy has been read
  }
  return readParsed(parsed, askPassword);
}

/** The backup files in a folder, newest first: [{ uri, name, at }]. */
export async function listFolderBackups(folder) {
  let list = [];
  if (restoreFolderSupported()) list = JSON.parse(await Native.listFolder(folder.uri));
  else if (SAF) list = (await SAF.readDirectoryAsync(folder.uri)).map((uri) => ({ uri, name: decodeURIComponent(uri).split(/[/:]/).pop() || '', at: 0 })).filter((f) => /health-backup-/.test(f.name));
  return list.sort((a, b) => (b.at - a.at) || (a.name < b.name ? 1 : -1));
}

/** Reads the newest backup in a folder (the one just picked, or the backup folder). Returns like pickBackup, or null when there is none. */
export async function readNewestBackup(folder, askPassword) {
  const [newest] = await listFolderBackups(folder);
  if (!newest) throw new Error('There is no backup in that folder. Pick the folder the backups were saved in.');
  let parsed;
  try { parsed = await parseBackupFile(newest.uri); } catch { throw new Error('The newest file in that folder is not a readable backup.'); }
  const got = await readParsed([parsed], askPassword);
  return got ? { ...got, name: newest.name } : null;
}

/** Throws away what was split off a backup that is not being restored after all. */
export const discardImport = () => cleanParts();

/** Turns the pieces into real files on the phone, one photo at a time. Returns { data, missing } ready for applyBackup. */
export async function prepareImport(got) {
  const data = { ...got.data };
  let missing = 0;
  try {
    if (data.healthRecords) {
      let hr = data.healthRecords;
      if (got.lazy && Object.keys(got.lazy).length) {
        // Pieces still in their own files: each is read, written to its place and let go before the next one.
        const patients = await mapAttachments(hr.patients || [], async (a) => {
          const ref = a?.base64 && typeof a.base64 === 'object' ? a.base64.$blob : null;
          if (ref == null || got.blobs[ref]) return a;
          const piece = got.lazy[ref];
          if (!piece) { missing += 1; return null; }
          try {
            let b64 = await Native.readFile(piece.file);
            if (piece.key) b64 = await Native.decryptText(piece.key, b64);
            const uri = await writeBase64(b64, a.ext || (a.kind === 'pdf' ? 'pdf' : a.kind === 'file' ? 'bin' : 'jpg'));
            return { id: a.id || `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, uri, name: a.name, kind: a.kind === 'pdf' || a.kind === 'file' ? a.kind : 'image' };
          } catch (e) { quiet('backup')(e); missing += 1; return null; }
        });
        hr = { ...hr, patients };
      }
      const res = resolveBlobs(hr, got.blobs);
      missing += res.missing;
      data.healthRecords = await unpackHealthRecords(res.healthRecords, writeBase64);
    }
  } finally { await cleanParts(); }
  return { data, missing, rows: describe(got.data) };
}

/* ---------- backup to a folder the person picks (Android: Google Drive, memory card, any folder) ---------- */

const SAF = Platform.OS === 'android' ? FileSystem.StorageAccessFramework : null;
// The app's own writer (the phone's DocumentsContract): it can write where the generic file library is refused, such as Google Drive.
export const folderBackupSupported = () => !!SAF;

/** Opens the phone's folder picker. Returns { uri, name } or null when cancelled. */
export async function chooseBackupFolder(current) {
  if (!SAF) return null;
  const r = await SAF.requestDirectoryPermissionsAsync(current?.uri || null);
  if (!r?.granted || !r.directoryUri) return null;
  return { uri: r.directoryUri, name: folderLabel(r.directoryUri) };
}

/**
 * Writes a new backup file into the folder (older files are never replaced) and removes the oldest beyond `keepCount` (0 = keep all).
 * `files` is the app's list of what it made there. Returns { name, files, at }; throws a plain sentence when the folder is gone.
 */
export async function backupToFolder(db, folder, files = [], keepCount = KEEP_BACKUPS, now = new Date(), lock = null) {
  if (!SAF || !folder?.uri) throw new Error('Pick a backup folder first.');
  const day = dayOf(now);
  const stamp = stampName(now);
  // First the app's own writer; then the generic file library, as .json and then as plain text (some providers refuse one type).
  let uri = null; let ext = 'json'; let failure = null; let json = null;
  if (streamSupported) {                                 // written piece by piece: a big backup never sits in memory as one text
    try { uri = await streamTo(db, folder.uri, `${stamp}.json`, lock); } catch (err) { failure = err; quiet('folderBackup')(err); }
  }
  if (!uri && lock?.key) throw new Error('Could not write the password-protected backup to the folder. Pick the folder again, or choose another folder.');   // never falls back to an unlocked file
  if (!uri) json = JSON.stringify(await buildBackup(db, readBase64));
  if (!uri && Native) {
    try { uri = await Native.writeFile(folder.uri, `${stamp}.json`, 'application/json', json); } catch (err) { failure = failure || err; quiet('folderBackup')(err); }
  }
  if (!uri) {
    for (const [mime, e] of [['application/json', 'json'], ['text/plain', 'txt']]) {
      let made = null;
      try {
        made = await SAF.createFileAsync(folder.uri, stamp, mime);
        await SAF.writeAsStringAsync(made, json);
        uri = made; ext = e; failure = failure || null;
        break;
      } catch (err) {
        failure = failure || err;
        quiet('folderBackup')(err);
        if (made) await SAF.deleteAsync(made, { idempotent: true }).catch(() => {});   // no empty half file is left behind
      }
    }
  }
  if (!uri) {
    const why = String(failure?.message || failure || '').replace(/\s+/g, ' ').slice(0, 160);
    const drive = /com\.google\.android\.apps\.docs/.test(folder.uri);
    throw new Error(drive
      ? `Google Drive would not accept the backup here${why ? ` (${why})` : ''}. Pick a folder on the phone instead, then copy it to Drive, or use Save a backup and choose Drive in the share sheet.`
      : `Could not write to the backup folder${why ? ` (${why})` : ''}. Pick the folder again, or choose another folder.`);
  }
  const { keep, drop } = trim(addEntry(files, { uri, name: `${stamp}.${ext}`, day, at: now.toISOString() }), keepCount);
  for (const f of drop) {
    if (Native && await Native.deleteFile(f.uri).catch(() => false)) continue;
    await SAF.deleteAsync(f.uri, { idempotent: true }).catch(quiet('folderBackup'));
  }
  return { name: `${stamp}.${ext}`, files: keep, at: now.toISOString() };
}
