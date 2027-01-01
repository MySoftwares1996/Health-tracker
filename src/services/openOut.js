/** Hands text or a phone number to another app, and says so when that cannot be done (no share target, no dialer) instead of failing silently. */
import { Alert, Linking, Share } from 'react-native';
import { quiet } from '../logic/errorLog';
import { t } from '../ui/kit';

export async function shareText(message) {
  try { await Share.share({ message }); } catch (e) { quiet('share')(e); Alert.alert(t('Could not share'), t('No app on this phone could take it. Try again.')); }
}

export async function openCall(url) {
  if (!url) return;
  try { await Linking.openURL(url); } catch (e) { quiet('call')(e); Alert.alert(t('Could not start the call'), t('This phone has no app that can make calls.')); }
}
