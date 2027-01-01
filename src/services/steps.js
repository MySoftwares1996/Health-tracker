/**
 * Counts steps while the app is open and banks them into db.steps with the logic bundle's rules:
 *  - iOS: the motion co-processor's own count since midnight, hour by hour (stepAlgo.withSensorDay).
 *  - Android: the hardware step counter's live updates, banked as they come (pendingSteps.bankSteps).
 *  - No step sensor: the accelerometer through stepAlgo.StepDetector (the JS fallback detector).
 * Settings > Count my steps off (db.settings.countSteps === false) stops it.
 */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Accelerometer, Pedometer } from 'expo-sensors';
import { StepDetector, withSensorDay } from '../logic/stepAlgo';
import { bankSteps } from '../logic/pendingSteps';
import { todayKey } from '../logic/storeCore';
import { useStore } from '../state/store';
import { quiet } from '../logic/errorLog';
import { systemState, alreadyAsked, systemDay } from './systemSteps';

// Android's own running step total (it keeps counting with the app closed); null in Expo Go.
const Total = Platform.OS === 'android' ? requireOptionalNativeModule('StepCounter') : null;
const BASE_KEY = 'HT_STEP_TOTAL';
const MAX_CATCH_UP = 100000;                                    // more than this at once is not walking
const BANK_MS = 5000;
const IOS_POLL_MS = 60000;
const SYSTEM_POLL_MS = 30000;

/** True when the saved day already has this total and these hours: nothing to write. */
function sameDay(steps, day, total, byHour) {
  if ((Number(steps?.daily?.[day]) || 0) !== total) return false;
  const saved = steps?.hourly?.[day] || {};
  return Object.entries(byHour || {}).every(([h, n]) => !(Number(n) > 0) || Number(saved[h]) === Number(n));
}

async function iosDay(now = new Date()) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const { steps: total } = await Pedometer.getStepCountAsync(midnight, now);
  const byHour = {};
  for (let h = 0; h <= now.getHours(); h++) {
    const from = new Date(midnight.getTime() + h * 3600000);
    const to = new Date(Math.min(now.getTime(), from.getTime() + 3600000));
    try { const r = await Pedometer.getStepCountAsync(from, to); if (r.steps > 0) byHour[h] = r.steps; } catch { /* that hour stays as saved */ }
  }
  return { total, byHour };
}

/** Starts counting; returns { source: 'sensor' | 'motion' | 'off' | 'unavailable', live } where live = steps not banked yet. */
export function useStepCounter() {
  const { db, update } = useStore();
  const enabled = !!db && db.settings?.countSteps !== false;
  const [source, setSource] = useState('starting');
  const [live, setLive] = useState(0);
  const [system, setSystem] = useState('unknown');           // Health Connect: granted | ask | missing | unsupported
  const [attempt, setAttempt] = useState(0);
  const dbRef = useRef(db);
  useEffect(() => { dbRef.current = db; }, [db]);
  const askNow = useRef(false);
  const pending = useRef(0);
  const wantSystem = db?.settings?.stepSource !== 'app';
  const reconnect = () => { askNow.current = true; setAttempt((n) => n + 1); };

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return undefined;
    let subs = [];
    let timers = [];
    let stopped = false;

    const bank = () => {
      const n = pending.current;
      if (!n) return;
      pending.current = 0;
      setLive(0);
      const now = new Date();
      update((d) => bankSteps(d, [{ dayKey: todayKey(now), steps: n, hour: now.getHours() }]));
    };
    const add = (n) => { pending.current += n; setLive(pending.current); };

    (async () => {
      if (Platform.OS === 'android' && wantSystem) {
        // The phone's own count (Health Connect): the same number the phone shows.
        const state = await systemState({ ask: askNow.current || !(await alreadyAsked()) });
        askNow.current = false;
        if (stopped) return;
        setSystem(state);
        if (state === 'granted') {
          setSource('system');
          const pull = async () => {
            try {
              const now = new Date();
              const { total, byHour } = await systemDay(now);
              update((d) => {
                const day = todayKey(now);
                if (sameDay(d.steps, day, total, byHour)) return d;
                return { ...d, steps: withSensorDay(d.steps, day, total, byHour) };
              });
            } catch (e) { quiet('steps')(e); }
          };
          pull();
          timers.push(setInterval(pull, SYSTEM_POLL_MS));
          subs.push(AppState.addEventListener('change', (st) => { if (st === 'active') pull(); }));
          return;
        }
      }

      let available = false;
      try { available = await Pedometer.isAvailableAsync(); } catch { available = false; }
      let allowed = true;
      if (available) {
        try { allowed = !!(await Pedometer.requestPermissionsAsync()).granted; } catch { allowed = true; }
      }
      if (stopped) return;
      if (available && !allowed) { setSource('denied'); return; }

      if (available && Platform.OS === 'android' && Total) {
        // Steps taken while the app was closed are the difference from the last total this app saw.
        setSource('sensor');
        let busy = false;
        const catchUp = async () => {
          if (busy) return;
          busy = true;
          try {
            const total = await Total.readTotalAsync();
            if (total == null || stopped) return;
            // The last total seen is kept inside db.steps, so it is saved in the same write as the steps it produced:
            // a kill between the two can neither lose nor count steps twice. (The old separate key is read once.)
            const kept = dbRef.current?.steps?.sensorBase;
            const last = kept && typeof kept.total === 'number' ? kept : JSON.parse((await AsyncStorage.getItem(BASE_KEY)) || 'null');
            if (kept && typeof kept.total === 'number' && kept.total === total) return;        // nobody walked: nothing to save or redraw
            const gained = last && typeof last.total === 'number' ? (total >= last.total ? total - last.total : total) : 0;   // lower = the phone restarted
            const rows = gained > 0 && gained <= MAX_CATCH_UP ? [{ dayKey: todayKey(new Date()), steps: gained, hour: new Date().getHours() }] : [];
            update((d) => { const b = bankSteps(d, rows); return { ...b, steps: { ...b.steps, sensorBase: { total, at: Date.now() } } }; });
          } catch (e) { quiet('steps')(e); } finally { busy = false; }
        };
        catchUp();
        timers.push(setInterval(catchUp, BANK_MS));
        subs.push(AppState.addEventListener('change', (st) => { if (st === 'active') catchUp(); }));
        return;
      }

      if (available && Platform.OS === 'ios') {
        setSource('sensor');
        const pull = async () => {
          try {
            const now = new Date();
            const { total, byHour } = await iosDay(now);
            update((d) => {
              const day = todayKey(now);
              if (sameDay(d.steps, day, total, byHour)) return d;
              return { ...d, steps: withSensorDay(d.steps, day, total, byHour) };
            });
          } catch { /* keep what is saved */ }
        };
        pull();
        timers.push(setInterval(pull, IOS_POLL_MS));
        subs.push(AppState.addEventListener('change', (st) => { if (st === 'active') pull(); }));
        return;
      }

      if (available) {
        setSource('sensor');
        let last = null;
        subs.push(Pedometer.watchStepCount(({ steps }) => {
          // The count is since the watch started; bank only what is new.
          if (last != null && steps > last) add(steps - last);
          last = steps;
        }));
        timers.push(setInterval(bank, BANK_MS));
        return;
      }

      let accel = false;
      try { accel = await Accelerometer.isAvailableAsync(); } catch { accel = false; }
      if (!accel || stopped) { setSource('unavailable'); return; }
      setSource('motion');
      const detector = new StepDetector({ onStep: add });
      Accelerometer.setUpdateInterval(20);                      // ~50 Hz, as the detector expects
      let quietSince = Date.now();
      subs.push(Accelerometer.addListener(({ x, y, z, timestamp }) => {
        const ts = timestamp ? timestamp * 1000 : Date.now();
        detector.push({ x, y, z }, ts);
        if (Math.abs(Math.sqrt(x * x + y * y + z * z) - 1) > 0.05) quietSince = ts;
        else if (ts - quietSince > 3000) detector.idle();
      }));
      timers.push(setInterval(bank, BANK_MS));
    })();

    return () => {
      stopped = true;
      bank();
      subs.forEach((x) => x?.remove?.());
      timers.forEach(clearInterval);
      subs = []; timers = [];
    };
  }, [enabled, update, wantSystem, attempt]);

  if (!enabled) return { source: 'off', live: 0, system, reconnect };
  if (Platform.OS === 'web') return { source: 'unavailable', live: 0, system, reconnect };
  return { source, live, system, reconnect };
}

export const StepsContext = createContext({ source: 'starting', live: 0, system: 'unknown', reconnect: () => {} });

/** Runs the counter once for the whole app and shares { source, live } with every screen. */
export function StepsProvider({ children }) {
  const value = useStepCounter();
  return <StepsContext.Provider value={value}>{children}</StepsContext.Provider>;
}

/** { source, live, today, goal }: today's steps including the ones not banked yet. */
export function useSteps() {
  const { db } = useStore();
  const { source, live, system, reconnect } = useContext(StepsContext);
  const today = (Number(db?.steps?.daily?.[todayKey()]) || 0) + live;
  return { source, live, today, goal: Number(db?.steps?.goal) || 0, system, reconnect };
}
