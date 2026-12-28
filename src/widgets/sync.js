/**
 * Pushes the day's numbers to the home screen widgets. Widgets only exist in a development or release build
 * (not Expo Go) and not on the web, so the native module is loaded on demand and any failure is ignored: a widget
 * that cannot update must never break the app.
 */
import { Platform } from 'react-native';
import { widgetProps } from './props';

let widgets = null;
let last = '';

function load() {
  if (widgets !== null) return widgets;
  widgets = false;
  if (Platform.OS === 'web') return widgets;
  try {
    widgets = [require('./TodayWidget').default, require('./WaterWidget').default];
  } catch { widgets = false; }
  return widgets;
}

export function syncWidgets(db, stepsToday, now = new Date()) {
  const list = load();
  if (!list || !db) return;
  const props = widgetProps(db, stepsToday, now);
  const key = JSON.stringify(props);
  if (key === last) return;
  last = key;
  for (const w of list) { try { w.updateSnapshot(props); } catch { /* widget not placed or not supported here */ } }
}
