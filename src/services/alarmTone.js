/** The phone's own tones and alarm volume for the water reminders (Android). Safe to call where the native part is missing. */
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { quiet } from '../logic/errorLog';

const Tone = Platform.OS === 'android' ? requireOptionalNativeModule('AlarmTone') : null;
const safe = (fn, fallback) => { try { return Tone ? fn(Tone) : fallback; } catch (e) { quiet('alarmTone')(e); return fallback; } };

export const toneSupported = () => !!Tone;
export const defaultTone = () => safe((m) => m.defaultUri(), '');
export const listTones = () => safe((m) => m.listTones(), []);
export const toneTitle = (uri) => (uri ? safe((m) => m.titleOf(uri), '') : '');
export const getAlarmVolume = () => safe((m) => m.getVolume(), 100);
export const setAlarmVolume = (p) => safe((m) => m.setVolume(Math.round(p)), undefined);
export const previewTone = (uri) => safe((m) => m.preview(uri || m.defaultUri()), undefined);
export const stopPreview = () => safe((m) => m.stopPreview(), undefined);

/** A short stable id for a tone, so a changed tone gets a new channel. */
export const channelIdFor = (uri) => {
  let h = 0;
  for (const ch of String(uri || 'default')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `water-alarm-${h.toString(36)}`;
};
/** Makes (once) the alarm channel for a tone and returns its id, or null when it cannot be made. */
export const alarmChannel = (uri) => {
  const id = channelIdFor(uri);
  return safe((m) => { m.makeChannel(id, 'Water alarm', uri || ''); return id; }, null);
};

/** Real alarms (ring full screen like the clock app). items: [{ id: 'w…', at: ms, title, body, uri, ml, loopSec }] replaces the planned water alarms. */
export const alarmsSupported = () => !!Tone && typeof Tone.scheduleAlarms === 'function';
export const scheduleAlarms = (items) => safe((m) => m.scheduleAlarms(JSON.stringify(items)), undefined);
export const scheduleOneAlarm = (item) => safe((m) => m.scheduleOne(JSON.stringify(item)), undefined);
export const cancelAlarms = () => safe((m) => m.cancelAlarms(), undefined);
/** Drinks tapped on the alarm while the app was closed: [{ id, at, ml, day }]. They stay in the phone's queue until ackQueuedDrinks. */
export const peekQueuedDrinks = () => { try { return alarmsSupported() ? JSON.parse(Tone.peekQueued() || '[]') : []; } catch (e) { quiet('alarmTone')(e); return []; } };
/** Says these drinks are saved, so the phone can forget them. */
export const ackQueuedDrinks = (ids) => safe((m) => m.ackQueued(JSON.stringify(ids)), undefined);

/** Medicine doses as the same full-screen alarm (Taken / Skip / Snooze). They need the newer native part. */
export const doseAlarmsSupported = () => !!Tone && typeof Tone.scheduleDoseAlarms === 'function';
export const scheduleDoseAlarms = (items) => safe((m) => m.scheduleDoseAlarms(JSON.stringify(items)), undefined);
export const cancelDoseAlarms = () => safe((m) => m.cancelDoseAlarms(), undefined);
/** Doses answered on the alarm while the app was closed: [{ id, med, day, time, status }]. They stay in the phone's queue until ackQueuedDoses. */
export const peekQueuedDoses = () => { try { return doseAlarmsSupported() ? JSON.parse(Tone.peekDoses() || '[]') : []; } catch (e) { quiet('alarmTone')(e); return []; } };
export const ackQueuedDoses = (ids) => safe((m) => m.ackDoses(JSON.stringify(ids)), undefined);

/** Medicine alarms waiting after a Snooze: [{ id, med, day, time, at }]. */
export const snoozedDoses = () => { try { return Tone && typeof Tone.snoozedDoses === 'function' ? JSON.parse(Tone.snoozedDoses() || '[]') : []; } catch (e) { quiet('alarmTone')(e); return []; } };
export const cancelOneAlarm = (id) => safe((m) => (typeof m.cancelOne === 'function' ? m.cancelOne(id) : undefined), undefined);

/** "Display over other apps": lets the alarm screen open on top while the phone is in use. */
export const overlaySupported = () => !!Tone && typeof Tone.canOverlay === 'function';
export const canOverlay = () => safe((m) => (typeof m.canOverlay === 'function' ? !!m.canOverlay() : true), true);
export const openOverlaySettings = () => safe((m) => m.openOverlaySettings(), undefined);
export const fullScreenSupported = () => !!Tone && typeof Tone.canFullScreen === 'function';
export const canFullScreen = () => safe((m) => (typeof m.canFullScreen === 'function' ? !!m.canFullScreen() : true), true);
export const openFullScreenSettings = () => safe((m) => m.openFullScreenSettings(), undefined);
export const uiStoredSupported = () => !!Tone && typeof Tone.setUi === 'function';
export const setAlarmUi = (ui) => safe((m) => m.setUi(JSON.stringify(ui)), undefined);
/** The time (ms) of the soonest booked alarm, or 0. */
export const nextAlarmAt = () => safe((m) => (typeof m.nextAlarmAt === 'function' ? Number(m.nextAlarmAt()) || 0 : 0), 0);
/** On phones that stop alarms after a restart until Autostart is allowed: true. */
export const needsAutostart = () => safe((m) => (typeof m.manufacturer === 'function' ? /xiaomi|redmi|poco|oppo|realme|oneplus|vivo|iqoo|huawei|honor/i.test(m.manufacturer() || '') : false), false);
export const openAutostartSettings = () => safe((m) => m.openAutostartSettings(), undefined);
