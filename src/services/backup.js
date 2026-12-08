/** Export and import of the whole app's data as one JSON file (photos and PDFs travel inside it). */
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { buildBackup, readBackupFiles, resolveBlobs, unpackHealthRecords, describe } from '../logic/backupFile';

const DIR = `${FileSystem.documentDirectory || ''}attachments/`;
const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const readBase64 = (uri) => FileSystem.readAsStringAsync(uri, { encoding: 'base64' });

async function writeBase64(base64, ext) {
  if (Platform.OS === 'web' || !FileSystem.documentDirectory) return `data:application/octet-stream;base64,${base64}`;
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
  const uri = `${DIR}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext || 'bin'}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: 'base64' });
  return uri;
}

/** Makes the backup file and opens the share sheet (save to Files / Drive, send by mail...). Returns the file name. */
export async function exportBackup(db) {
  const json = JSON.stringify(await buildBackup(db, readBase64));
  const name = `health-backup-${day()}.json`;
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
    return name;
  }
  const uri = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, json);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Save your backup' });
  return name;
}

/** Asks for one or more backup files and reads them. Returns { data, blobs, files } or null when cancelled. */
export async function pickBackup() {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/*', '*/*'], multiple: true, copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.length) return null;
  const parsed = [];
  for (const a of r.assets) {
    const text = Platform.OS === 'web' ? await (await fetch(a.uri)).text() : await FileSystem.readAsStringAsync(a.uri);
    try { parsed.push(JSON.parse(text)); } catch { throw new Error('This file is not a backup. Pick the file you saved with Export.'); }
  }
  const got = readBackupFiles(parsed);
  return { ...got, files: r.assets.length };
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
