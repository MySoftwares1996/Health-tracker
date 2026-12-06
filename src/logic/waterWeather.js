import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { quiet } from './errorLog';
import { todayKey } from './storeCore';

/**
 * Today's top temperature where the phone is, for the Water goal on a hot day (water.dayBonus). Uses only a position the
 * phone already has (no prompt and no GPS fix: nothing when location is off or not allowed), asks Open-Meteo (free, no key)
 * once a day and keeps the answer. Null when it cannot be had.
 */
const KEY = 'MPT_WATER_WEATHER_V1';

export async function todaysMaxTemp(now = new Date()) {
  const day = todayKey(now);
  try {
    const kept = JSON.parse((await AsyncStorage.getItem(KEY)) || 'null');
    if (kept && kept.day === day) return kept.maxC;
  } catch (e) { quiet('waterWeather')(e); }
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (!(perm?.granted || perm?.status === 'granted')) return null;
    const p = await Location.getLastKnownPositionAsync({ maxAge: 3 * 86400000 });
    if (!p?.coords) return null;
    const lat = p.coords.latitude.toFixed(2);
    const lon = p.coords.longitude.toFixed(2);
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 10000) : null;
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max&timezone=auto&forecast_days=1`, ctl ? { signal: ctl.signal } : undefined);
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    const maxC = Number((await res.json())?.daily?.temperature_2m_max?.[0]);
    if (!Number.isFinite(maxC)) return null;
    await AsyncStorage.setItem(KEY, JSON.stringify({ day, maxC })).catch(quiet('waterWeather'));
    return maxC;
  } catch (e) { quiet('waterWeather')(e); return null; }
}
