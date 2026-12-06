/** Writes a PDF (base64) to the cache folder and opens the share sheet. */
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { simplePdfBase64 } from '../logic/simplePdf';
import { alertTr } from '../logic/alertTr';
import { tr } from '../logic/i18n';

const safe = (s) => String(s || 'report').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'report';

export async function sharePdfBase64(base64, fileName, title) {
  try {
    const uri = `${FileSystem.cacheDirectory}${safe(fileName)}.pdf`;
    await FileSystem.writeAsStringAsync(uri, base64, { encoding: 'base64' });
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title ? tr(title) : undefined });
    else alertTr('Summary saved', uri);
  } catch (e) {
    alertTr('Could not make the summary', e?.message || 'Try again.');
  }
}

/** Lays out a simplePdf spec ({ title, subtitle, sections, footer }) and shares it. */
export async function shareSpec(spec, fileName) {
  try {
    const base64 = await simplePdfBase64(spec);
    await sharePdfBase64(base64, fileName, spec.title);
  } catch (e) {
    alertTr('Could not make the summary', e?.message || 'Try again.');
  }
}
