/**
 * Habit places: the phone watches the places tied to a habit (habitCore.regionsFor) and, on arriving at one, shows
 * the habit's warning (habitCore.placeAlert) - at most once every 30 minutes per place (habitCore.cooledDown).
 * The phone's own geofencing does the watching, so it works with the app closed; it needs location "Always".
 *
 * The task runs without the app's screens, so it reads the saved data itself, and keeps the alerts it raised under a
 * key of its own (never the main data, which the open app may be writing at the same moment).
 */
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { regionsFor, placeAlert, cooledDown, alertsFor } from '../logic/habitCore';
import { loadAll, assemble } from '../logic/storeCore';

export const PLACES_TASK = 'habit-places';
const ALERTS_KEY = 'HT_PLACE_ALERTS';
const KEEP_MS = 30 * 86400000;
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

export async function readPlaceAlerts() {
  try { const v = JSON.parse((await AsyncStorage.getItem(ALERTS_KEY)) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

/** What happens on arriving at a place. Exported for the tests. */
export async function onEnter(placeId, now = Date.now(), loadHabits = null) {
  const habits = loadHabits ? await loadHabits() : await (async () => { const { core, slices } = await loadAll(); return assemble(core || {}, slices).habits; })();
  const alert = placeAlert(habits, placeId);
  if (!alert) return null;
  const list = await readPlaceAlerts();
  const last = list.filter((a) => a.placeId === placeId).reduce((m, a) => Math.max(m, new Date(a.at).getTime()), 0);
  if (!cooledDown(last || null, now)) return null;
  await AsyncStorage.setItem(ALERTS_KEY, JSON.stringify([...list.filter((a) => now - new Date(a.at).getTime() < KEEP_MS), { placeId, at: new Date(now).toISOString() }]));
  await Notifications.scheduleNotificationAsync({ content: { title: alert.title, body: alert.body, data: { kind: 'habit', placeId } }, trigger: null });
  return alert;
}

if (supported && !TaskManager.isTaskDefined(PLACES_TASK)) {
  TaskManager.defineTask(PLACES_TASK, async ({ data, error }) => {
    if (error || !data) return;
    if (data.eventType === Location.GeofencingEventType.Enter && data.region?.identifier) {
      try { await onEnter(data.region.identifier); } catch { /* the next arrival tries again */ }
    }
  });
}

/** Asks for location (while using, then Always). True when places can be watched. */
export async function askPlacesPermission() {
  if (!supported) return false;
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return false;
  const bg = await Location.requestBackgroundPermissionsAsync();
  return bg.status === 'granted';
}

/** Where the phone is now, for "use my location": { lat, lng } or null. */
export async function hereNow() {
  if (!supported) return null;
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return null;
  const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return p?.coords ? { lat: p.coords.latitude, lng: p.coords.longitude } : null;
}

/** Keeps the watched places in step with the habits. Never asks for permission (it runs on every change). */
export async function syncPlaces(habits) {
  if (!supported) return;
  try {
    const regions = regionsFor(habits);
    const started = await Location.hasStartedGeofencingAsync(PLACES_TASK).catch(() => false);
    if (!regions.length) { if (started) await Location.stopGeofencingAsync(PLACES_TASK); return; }
    const bg = await Location.getBackgroundPermissionsAsync();
    if (bg.status !== 'granted') return;
    await Location.startGeofencingAsync(PLACES_TASK, regions);        // replaces the regions watched before
  } catch { /* location off: tried again on the next change */ }
}

export const alertsIn7Days = (list, placeId) => alertsFor(list, placeId);
