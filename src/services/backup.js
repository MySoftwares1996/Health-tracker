/** Export and import of the whole app's data as one JSON file (photos and PDFs travel inside it). */
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { quiet } from '../logic/errorLog';
import { addEntry, trim, stampName, folderLabel, dayOf, KEEP_BACKUPS } from '../logic/folderBackupCore';
import { buildBackup, readBackupFiles, resolveBlobs, unpackHealthRecords, describe } from '../logic/backupFile';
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

/** Opens parsed backup files; a password-locked one asks `askPassword()` (a promise of the text, or null when cancelled). Returns { data, blobs, exportedAt, files } or null. */
async function readParsed(parsed, askPassword) {
  const open = [];
  for (const f of parsed) {
    if (!isEncrypted(f)) { open.push(f); continue; }
    if (!lockSupported()) throw new Error('This backup is locked with a password. Update the app to open it.');
    const pw = askPassword ? await askPassword() : null;
    if (!pw) return null;
    try { open.push(await openEncrypted(f, await Native.deriveKey(pw, f.kdf?.salt || '', Number(f.kdf?.iter) || 150000), nativeCipher)); }
    catch (e) { throw new Error(String(e?.message || '').includes('WRONG_PASSWORD') ? 'That password does not open this backup. Try again.' : 'This backup is damaged and could not be opened.'); }
  }
  return { ...readBackupFiles(open), files: parsed.length };
}

/** Asks for one or more backup files and reads them. Returns { data, blobs, files } or null when cancelled. */
export async function pickBackup(askPassword) {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/*', '*/*'], multiple: true, copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.length) return null;
  const parsed = [];
  for (const a of r.assets) {
    const text = Platform.OS === 'web' ? await (await fetch(a.uri)).text() : await FileSystem.readAsStringAsync(a.uri);
    if (Platform.OS !== 'web') await cleanCache(a.uri);   // the picker's copy has been read
    try { parsed.push(JSON.parse(text)); } catch { throw new Error('This file is not a backup. Pick the file you saved with Export.'); }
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
  const text = restoreFolderSupported() ? await Native.readFile(newest.uri) : await SAF.readAsStringAsync(newest.uri);
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('The newest file in that folder is not a readable backup.'); }
  const got = await readParsed([parsed], askPassword);
  return got ? { ...got, name: newest.name } : null;
}

/** Turns the pieces into real files on the phone. Returns { data, missing } ready for applyBackup. */
export async function prepareImport(got) {
  const data = { ...got.data };
  let missing = 0;
  if (data.healthRecords) {
    const res = resolveBlobs(data.healthRecords, got.blobs);
    missing = res.missing;
    data.healthRecords = await unpackHealthRecords(res.healthRecords, writeBase64);
  }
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
