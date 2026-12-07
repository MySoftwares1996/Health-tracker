/**
 * The phone's own step count through Health Connect, Android's shared health store. Google Fit, Samsung Health and
 * most phone makers' step apps write into it, and it joins their numbers without counting twice, so reading it gives
 * the same figure the phone shows. Needs a development or installed build (not Expo Go) and the user's permission.
 */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

let HC = null;
if (Platform.OS === 'android') {
  try { HC = require('react-native-health-connect'); } catch { HC = null; }   // Expo Go has no such module
}
const ASKED_KEY = 'HT_HC_ASKED';
const READ_STEPS = [{ accessType: 'read', recordType: 'Steps' }];

/** 'granted' | 'ask' (not allowed yet) | 'missing' (Health Connect not installed / needs an update) | 'unsupported' */
export async function systemState({ ask = false } = {}) {
  if (!HC) return 'unsupported';
  try {
    const status = await HC.getSdkStatus();
    if (status !== HC.SdkAvailabilityStatus.SDK_AVAILABLE) return 'missing';
    if (!(await HC.initialize())) return 'unsupported';
    const has = (list) => list.some((p) => p.recordType === 'Steps' && p.accessType === 'read');
    if (has(await HC.getGrantedPermissions())) return 'granted';
    if (!ask) return 'ask';
    await AsyncStorage.setItem(ASKED_KEY, '1');
    return has(await HC.requestPermission(READ_STEPS)) ? 'granted' : 'ask';
  } catch { return 'unsupported'; }
}

/** True once the permission screen has been shown, so the app does not ask on every start. */
export async function alreadyAsked() {
  try { return (await AsyncStorage.getItem(ASKED_KEY)) === '1'; } catch { return false; }
}

/** Today's steps from the phone: { total, byHour } ({ 9: 1200, ... }), the same shape the iOS path uses. */
export async function systemDay(now = new Date()) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const range = { operationType: 'between', startTime: midnight.toISOString(), endTime: now.toISOString() };
  const sum = await HC.aggregateRecord({ recordType: 'Steps', timeRangeFilter: range });
  const total = Number(sum?.COUNT_TOTAL) || 0;
  const byHour = {};
  try {
    const slices = await HC.aggregateGroupByDuration({ recordType: 'Steps', timeRangeFilter: range, timeRangeSlicer: { duration: 'HOURS', length: 1 } });
    for (const s of slices || []) {
      const n = Number(s?.result?.COUNT_TOTAL) || 0;
      if (n > 0) byHour[new Date(s.startTime).getHours()] = n;
    }
  } catch { /* the day's total is still right without the hour split */ }
  return { total, byHour };
}
