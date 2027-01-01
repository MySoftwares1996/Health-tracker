/**
 * "Hide this app in screenshots and in the recent-apps list": on Android this marks the window secure, so the preview of the app in the
 * recent-apps list is blank and screenshots are blocked. Needs the native library; a build without it simply has no such switch.
 */
import { requireOptionalNativeModule } from 'expo';
import { quiet } from '../logic/errorLog';

const native = requireOptionalNativeModule('ExpoScreenCapture');
let lib = null;
const load = () => { if (lib || !native) return lib; try { lib = require('expo-screen-capture'); } catch (e) { quiet('privacy')(e); } return lib; };

export const privacyScreenSupported = () => !!native && !!load();

const KEY = 'health-tracker-privacy';
export async function setPrivacyScreen(on) {
  const a = load();
  if (!a) return;
  try { if (on) await a.preventScreenCaptureAsync(KEY); else await a.allowScreenCaptureAsync(KEY); } catch (e) { quiet('privacy')(e); }
}
