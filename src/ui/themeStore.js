/** The chosen theme key, kept outside React so every screen (even those outside the data provider) can follow it. */
import { useSyncExternalStore } from 'react';
import { DEFAULT_THEME, isTheme } from '../logic/themeCore';

let current = DEFAULT_THEME;
const listeners = new Set();

export function setThemeKey(key) {
  const next = isTheme(key) ? key : DEFAULT_THEME;
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l());
}
export const useThemeKey = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => current, () => current);
