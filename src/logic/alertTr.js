/**
 * App-side helper (not part of the original logic bundle): healthSummary.js imports alertTr, which lived in the
 * main app's UI layer. A plain native alert with the title and message in the app's language.
 */
import { Alert } from 'react-native';
import { tr } from './i18n';

export function alertTr(title, message = '', buttons) {
  Alert.alert(tr(String(title ?? '')), message ? tr(String(message)) : undefined, buttons);
}
