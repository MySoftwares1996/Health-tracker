/**
 * The app's data: one object shaped like storeCore.DEFAULT_DB, loaded and saved with the logic bundle's own
 * split-key persistence (loadAll / assemble / createSaver). Every change goes through `update(fn)`, and the
 * Auto step / water goals are kept in step with the profile (dailyGoals.syncGoals) after each change.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { loadAll, assemble, createSaver, DEFAULT_DB } from '../logic/storeCore';
import { syncGoals } from '../logic/dailyGoals';

export const StoreContext = createContext(null);

function withGoals(db) {
  const patch = syncGoals(db);
  return Object.keys(patch).length ? { ...db, ...patch } : db;
}

/** The logic bundle's saver, with a switch that stops all writing (data that could not be read is never overwritten). */
function makeSaver(onError, onSaved) {
  let blocked = false;
  const saver = createSaver({ isBlocked: () => blocked, onError, onSaved });
  return { ...saver, block: () => { blocked = true; }, unblock: () => { blocked = false; saver.forgetAll(); }, isBlocked: () => blocked };
}

export function StoreProvider({ children }) {
  const [db, setDb] = useState(null);
  const [error, setError] = useState(null);
  const [blocked, setBlocked] = useState(false);
  // A write that fails is shown to the person (StoreAlert); the next write that works clears the message again.
  const [saver] = useState(() => makeSaver((e) => setError(String(e?.message || e)), () => setError((cur) => (saver.isBlocked() ? cur : null))));
  const timer = useRef(null);
  const latest = useRef(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { core, slices, corrupt } = await loadAll();
        // Data that could not be read is never overwritten with empty defaults.
        if (Object.keys(corrupt).length) {
          // The unreadable text is copied to a file first, so nothing is lost and it can be repaired by hand.
          try { if (FileSystem.documentDirectory) await FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}unreadable-data.json`, JSON.stringify(corrupt)); } catch { /* the message below still shows */ }
          saver.block(); setBlocked(true); setError('Some saved data could not be read. A copy of it was kept in the app\'s files. Changes will not be saved until the app is reinstalled or the data is repaired.');
        }
        const assembled = assemble(core || {}, slices);
        saver.loaded(assembled);
        const ready = withGoals({ ...assembled, profile: { ...assembled.profile, createdAt: assembled.profile?.createdAt || new Date().toISOString() } });
        if (alive) setDb(ready);
      } catch (e) {
        saver.block(); setBlocked(true);
        if (alive) { setError(String(e?.message || e)); setDb(DEFAULT_DB); }
      }
    })();
    return () => { alive = false; };
  }, [saver]);

  // Writes are batched: typing in a field does not write on every letter, and the write waits until the tap's movement has finished.
  useEffect(() => {
    if (!db) return undefined;
    latest.current = db;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; saver.save(db); }, 700);
    return () => clearTimeout(timer.current);
  }, [db, saver]);

  // Leaving the app (or closing it) writes at once: a change made just before is never lost.
  useEffect(() => {
    const flush = () => { if (timer.current && latest.current) { clearTimeout(timer.current); timer.current = null; saver.save(latest.current); } };
    const sub = AppState.addEventListener('change', (st) => { if (st !== 'active') flush(); });
    return () => { sub.remove(); flush(); };
  }, [saver]);

  const update = useCallback((fn) => {
    setDb((prev) => {
      if (!prev) return prev;
      const next = typeof fn === 'function' ? fn(prev) : { ...prev, ...fn };
      return next && next !== prev ? withGoals(next) : prev;
    });
  }, []);

  // After a restore replaced the data that could not be read, writing is allowed again.
  const unblock = useCallback(() => { saver.unblock(); setBlocked(false); setError(null); }, [saver]);
  const dismissError = useCallback(() => setError(null), []);
  const value = useMemo(() => ({ db, update, error, blocked, unblock, dismissError }), [db, update, error, blocked, unblock, dismissError]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

/** Shorthand for updating one top-level section: setSection('water', (w) => addDrink(w, 250)). */
export function useSection(key) {
  const { db, update } = useStore();
  const set = useCallback((fn) => update((d) => ({ ...d, [key]: typeof fn === 'function' ? fn(d[key]) : fn })), [update, key]);
  return [db?.[key], set];
}
