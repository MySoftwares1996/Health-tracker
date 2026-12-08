/** Time on the phone, read from Android's usage statistics (Usage access), kept in db.screenTime day by day. */
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { useStore } from '../state/store';
import { daysToRead, dayWindow, putDay, withDefaults, dayKeyOf } from '../logic/screenTimeCore';

const Usage = Platform.OS === 'android' ? requireOptionalNativeModule('ScreenUsage') : null;

export const usageSupported = () => !!Usage;
export const hasUsageAccess = () => { try { return !!Usage?.hasAccess(); } catch { return false; } };
export const openUsageSettings = () => { try { Usage?.openAccessSettings(); } catch { /* ignore */ } };

/** Reads the days that still need it (see daysToRead) and puts them into the data. Returns how many days were read. */
export async function syncScreenTime(getDb, update, now = new Date()) {
  if (!Usage || !hasUsageAccess()) return 0;
  const keys = daysToRead(withDefaults(getDb().screenTime), now);
  const reads = [];
  for (const key of keys) {
    const w = dayWindow(key, now);
    try { const raw = await Usage.readDay(w.from, w.to); if (raw) reads.push([key, raw]); } catch { /* a day that cannot be read is tried again next time */ }
  }
  if (!reads.length) return 0;
  update((d) => ({ ...d, screenTime: reads.reduce((st, [key, raw]) => putDay(st, key, raw, now), withDefaults(d.screenTime)) }));
  return reads.length;
}

/** Keeps the saved days up to date: when the app opens, when it comes back, and every 10 minutes while it is open. */
export default function ScreenUsageSync() {
  const { db, update } = useStore();
  const latest = useRef(db);
  useEffect(() => { latest.current = db; }, [db]);
  useEffect(() => {
    if (!Usage) return undefined;
    const run = () => { syncScreenTime(() => latest.current, update).catch(() => {}); };
    run();
    const tick = setInterval(run, 10 * 60000);
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') run(); });
    return () => { clearInterval(tick); app.remove(); };
  }, [update]);
  return null;
}

export { dayKeyOf };
