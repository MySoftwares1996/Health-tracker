/** The phone's own tones and alarm volume for the water reminders (Android). Safe to call where the native part is missing. */
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

const Tone = Platform.OS === 'android' ? requireOptionalNativeModule('AlarmTone') : null;
const safe = (fn, fallback) => { try { return Tone ? fn(Tone) : fallback; } catch { return fallback; } };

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
