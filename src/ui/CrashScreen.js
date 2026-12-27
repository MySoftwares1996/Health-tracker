import React, { useEffect } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTheme } from './kit';
import { logError } from '../logic/errorLog';

/**
 * Shown instead of a blank white screen when a screen fails while it is drawing. The person's data is not touched:
 * the failure is written to the problem log (Settings can show it) and the buttons try again, go Home, or open Settings where a backup can be restored (Settings does not depend on the data that broke).
 * It needs nothing from the app's data, so it still works when the data is what broke.
 */
export default function CrashScreen({ error, retry }) {
  const c = useTheme();
  useEffect(() => { logError('screen', error); }, [error]);
  const goTo = (path) => () => { try { router.replace(path); } catch {} retry(); };
  const btn = (title, onPress, primary) => (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 12, backgroundColor: primary ? c.accent : c.chip, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ color: primary ? '#fff' : c.accent, fontSize: 17, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
        <View accessibilityRole="alert" style={{ backgroundColor: c.card, borderRadius: 26, padding: 24 }}>
          <Text style={{ fontSize: 44, textAlign: 'center' }}>🩹</Text>
          <Text accessibilityRole="header" style={{ color: c.text, fontSize: 24, fontWeight: '800', textAlign: 'center', marginTop: 8 }}>This screen hit a problem</Text>
          <Text style={{ color: c.dim, fontSize: 17, lineHeight: 24, textAlign: 'center', marginTop: 10 }}>Your health data is safe: nothing was changed or deleted. Try again, or go back to Home.</Text>
          {btn('Try again', retry, true)}
          {btn('Go to Home', goTo('/'), false)}
          {btn('Open Settings (restore a backup)', goTo('/settings'), false)}
          <Text selectable style={{ color: c.dim, fontSize: 13, textAlign: 'center', marginTop: 16 }}>{String(error?.message || error || '').slice(0, 160)}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
