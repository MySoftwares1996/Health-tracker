/**
 * Lock for the whole app (fingerprint, face, or the phone's PIN / pattern). The phone does the checking; nothing is stored here
 * except the on/off switch. The library is loaded only when asked, so a build without it (an old install) just shows no lock option.
 */
import { requireOptionalNativeModule } from 'expo';
import { quiet } from '../logic/errorLog';

const native = requireOptionalNativeModule('ExpoLocalAuthentication');
let lib = null;
function load() {
  if (lib || !native) return lib;
  try { lib = require('expo-local-authentication'); } catch (e) { quiet('applock')(e); }
  return lib;
}

/** True when this install has the library and the phone has a screen lock set up. */
export async function appLockAvailable() {
  const a = load();
  if (!a) return false;
  try { return (await a.hasHardwareAsync()) && (await a.isEnrolledAsync()) ; } catch (e) { quiet('applock')(e); return false; }
}

const NO_LOCK = new Set(['not_enrolled', 'passcode_not_set', 'not_available']);
/** Asks the phone to confirm it is the owner. Resolves true when it did. */
export async function confirmOwner(message = 'Unlock Health Tracker') {
  const a = load();
  if (!a) return true;
  try {
    const r = await a.authenticateAsync({ promptMessage: message, cancelLabel: 'Cancel', disableDeviceFallback: false });
    if (r.success) return true;
    // The phone's own screen lock was removed (that itself needs the owner's PIN): there is nothing left to check against, so the
    // person is not shut out of their own records.
    return NO_LOCK.has(r.error);
  } catch (e) { quiet('applock')(e); return false; }
}

/** How long the app may be out of sight before it asks again. */
export const RELOCK_AFTER_MS = 30000;
