import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useStore } from '../state/store';
import { Btn, T, useTheme, t } from './kit';
import { quiet } from '../logic/errorLog';

/**
 * Tells the person when the phone could not read or write their data. Before this, such a message was kept and never shown, so
 * changes could be lost without a word. A write that failed shows once and goes away by itself when a later save works;
 * data that could not be read stays on screen with ways to recover (a backup, or a copy of the unreadable data).
 */
export default function StoreAlert({ onWelcome = false }) {
  const { error, blocked, dismissError } = useStore();
  const c = useTheme();
  const top = useSafeAreaInsets().top;
  if (!error) return null;

  const shareCopy = async () => {
    try {
      const uri = `${FileSystem.documentDirectory}unreadable-data.json`;
      if (!(await FileSystem.getInfoAsync(uri)).exists) return;
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: t('Unreadable data') });
    } catch (e) { quiet('storeAlert')(e); }
  };

  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ backgroundColor: blocked ? c.danger : '#B45309', paddingTop: top + 8, paddingBottom: 10, paddingHorizontal: 14 }}>
      <T bold color="#fff">{blocked ? t('Your data could not be read') : t('Your last change could not be saved')}</T>
      <T small color="#fff" style={{ marginTop: 2 }}>
        {blocked
          ? t('Nothing new is being saved so the old data is not overwritten. Restore a backup, or keep a copy of the unreadable data.')
          : `${t('Free some space on the phone and try again.')} ${error}`}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        {blocked && !onWelcome ? <Btn small kind="plain" title="Restore a backup" onPress={() => router.push('/settings')} /> : null}
        {blocked ? <Btn small kind="plain" title="Keep a copy" onPress={shareCopy} /> : null}
        {!blocked ? <Btn small kind="plain" title="Dismiss" onPress={dismissError} /> : null}
      </View>
    </View>
  );
}
