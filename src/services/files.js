/**
 * Scans and attachments: a photo (camera or gallery) or a PDF, copied into the app's own folder so it stays after the
 * original is moved or deleted. Opening one hands it to the phone's share sheet / viewer.
 */
import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

const DIR = `${FileSystem.documentDirectory || ''}attachments/`;
const extOf = (name = '') => (String(name).split('?')[0].split('.').pop() || '').toLowerCase();

async function keep(uri, name) {
  if (Platform.OS === 'web' || !FileSystem.documentDirectory) return uri;
  await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
  const dest = `${DIR}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${extOf(name) || 'bin'}`;
  await FileSystem.copyAsync({ from: uri, to: dest });
  return dest;
}

/** { uri, name, kind: 'image' | 'pdf' } or null when cancelled. `source`: 'camera' | 'photos' | 'file'. */
export async function pickAttachment(source = 'file') {
  if (source === 'camera' || source === 'photos') {
    const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return null;
    const opts = { mediaTypes: ['images'], quality: 0.7 };
    const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled || !r.assets?.length) return null;
    const a = r.assets[0];
    const name = a.fileName || `photo-${Date.now()}.jpg`;
    return { uri: await keep(a.uri, name), name, kind: 'image' };
  }
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
  if (r.canceled || !r.assets?.length) return null;
  const a = r.assets[0];
  const kind = /pdf/i.test(a.mimeType || '') || extOf(a.name) === 'pdf' ? 'pdf' : 'image';
  return { uri: await keep(a.uri, a.name), name: a.name, kind };
}

/** Opens a kept file in the phone's viewer / share sheet. */
export async function openAttachment(att) {
  if (!att?.uri) return;
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(att.uri, { mimeType: att.kind === 'pdf' ? 'application/pdf' : (({ png: 'image/png', webp: 'image/webp', heic: 'image/heic', gif: 'image/gif' })[extOf(att.uri)] || 'image/jpeg'), dialogTitle: att.name });
}

/** Deletes a kept file (ignored when it is already gone or not ours). */
export async function deleteAttachment(att) {
  if (att?.uri && String(att.uri).startsWith(DIR)) await FileSystem.deleteAsync(att.uri, { idempotent: true }).catch(() => {});
}
