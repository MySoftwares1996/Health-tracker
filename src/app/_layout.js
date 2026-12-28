import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, useStore } from '../state/store';
import { StepsProvider, useSteps } from '../services/steps';
import { syncWidgets } from '../widgets/sync';
import { applyAction, rescheduleAll, setupNotifications } from '../services/reminders';
import { syncPlaces } from '../services/places';
import { regionsFor } from '../logic/habitCore';
import ScreenUsageSync from '../services/screenUsage';
import Welcome from '../ui/Welcome';
import { useTheme, t } from '../ui/kit';

const ROUTE_OF = { water: '/water', dose: '/medicines', refill: '/medicines', walk: '/walk', document: '/papers', policy: '/papers', habit: '/habits' };

/** Keeps the booked notifications in step with the data, and carries out a notification's buttons. */
function Reminders() {
  const { db, update } = useStore();
  const latest = useRef(db);
  useEffect(() => { latest.current = db; }, [db]);
  const handled = useRef(new Set());

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    setupNotifications().then(() => rescheduleAll(latest.current));
    const onResponse = (resp) => {
      const id = resp?.notification?.request?.identifier;
      if (!id || handled.current.has(id)) return;
      handled.current.add(id);
      Notifications.clearLastNotificationResponseAsync?.().catch?.(() => {});   // or it is handed back again on every start
      const data = resp.notification.request.content.data;
      const action = resp.actionIdentifier;
      if (action === Notifications.DEFAULT_ACTION_IDENTIFIER) { if (ROUTE_OF[data?.kind]) router.navigate(ROUTE_OF[data.kind]); return; }
      update((d) => applyAction(d, data, action) || d);
    };
    Notifications.getLastNotificationResponseAsync().then((r) => r && onResponse(r)).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(onResponse);
    const tick = setInterval(() => rescheduleAll(latest.current), 15 * 60000);
    const app = AppState.addEventListener('change', (st) => { if (st === 'active') rescheduleAll(latest.current); });
    return () => { sub.remove(); clearInterval(tick); app.remove(); };
  }, [update]);

  const placesKey = JSON.stringify(regionsFor(db.habits));
  useEffect(() => { syncPlaces(latest.current.habits); }, [placesKey]);

  const lang = db.settings?.language;
  useEffect(() => {
    const h = setTimeout(() => rescheduleAll(latest.current), 2000);
    return () => clearTimeout(h);
  }, [db.water, db.medicines, db.walk, db.steps?.goal, db.documents, db.insurance, lang]);
  return null;
}

/** Keeps the home screen widgets showing today's steps, water and doses. */
function WidgetSync() {
  const { db } = useStore();
  const steps = useSteps();
  const latest = useRef({ db, today: steps.today });
  useEffect(() => { latest.current = { db, today: steps.today }; }, [db, steps.today]);
  useEffect(() => {
    const h = setTimeout(() => syncWidgets(db, steps.today), 1000);
    return () => clearTimeout(h);
  }, [db, steps.today]);
  useEffect(() => {
    const push = () => syncWidgets(latest.current.db, latest.current.today);
    const tick = setInterval(push, 15 * 60000);
    const app = AppState.addEventListener('change', (st) => { if (st !== 'active') push(); });
    return () => { clearInterval(tick); app.remove(); };
  }, []);
  return null;
}

function Root() {
  const { db } = useStore();
  const c = useTheme();
  if (!db) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><ActivityIndicator /></View>;
  // The first time: a short welcome before anything asks for permissions. People who already have a name skip it.
  if (!db.settings?.welcomed && !db.profile?.displayName) return <Welcome />;
  return (
    <StepsProvider>
      <Reminders />
      <ScreenUsageSync />
      <WidgetSync />
      <Stack screenOptions={{ headerTintColor: c.accent, headerStyle: { backgroundColor: c.bg }, headerTitleStyle: { color: c.text }, contentStyle: { backgroundColor: c.bg }, headerBackTitle: t('Back') }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="medicines" options={{ title: t('Medicines') }} />
        <Stack.Screen name="body" options={{ title: t('Body health') }} />
        <Stack.Screen name="medical" options={{ title: t('Medical records') }} />
        <Stack.Screen name="people" options={{ title: t('Family and emergency') }} />
        <Stack.Screen name="papers" options={{ title: t('Papers and insurance') }} />
        <Stack.Screen name="measures" options={{ title: t('Body readings') }} />
        <Stack.Screen name="habits" options={{ title: t('Habits') }} />
        <Stack.Screen name="dashboard" options={{ title: t('Health charts') }} />
        <Stack.Screen name="walk" options={{ title: t('Walking reminders') }} />
        <Stack.Screen name="emergency" options={{ title: t('Emergency info') }} />
        <Stack.Screen name="profile" options={{ title: t('About me') }} />
        <Stack.Screen name="report" options={{ title: t('Share with my doctor') }} />
        <Stack.Screen name="guide" options={{ title: t('What is normal for me') }} />
        <Stack.Screen name="family" options={{ title: t('Family') }} />
        <Stack.Screen name="records" options={{ title: t('Doctor visits') }} />
        <Stack.Screen name="labs" options={{ title: t('Blood test results') }} />
        <Stack.Screen name="documents" options={{ title: t('Important papers') }} />
        <Stack.Screen name="insurance" options={{ title: t('Insurance') }} />
        <Stack.Screen name="medicine-edit" options={{ title: t('Medicine'), presentation: 'modal' }} />
      </Stack>
    </StepsProvider>
  );
}

export default function Layout() {
  const c = useTheme();
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style={c.bg === '#000000' ? 'light' : 'dark'} />
        <Root />
      </StoreProvider>
    </SafeAreaProvider>
  );
}
