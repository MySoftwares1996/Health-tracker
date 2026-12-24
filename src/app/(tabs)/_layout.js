import React, { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../ui/kit';

/** A tab icon: outlined when idle, filled and with a little bounce when chosen. */
function TabIcon({ name, focused, color }) {
  const [sc] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (focused) Animated.sequence([Animated.timing(sc, { toValue: 1.28, duration: 120, useNativeDriver: true }), Animated.spring(sc, { toValue: 1, useNativeDriver: true, bounciness: 14 })]).start();
  }, [focused, sc]);
  return <Animated.View style={{ transform: [{ scale: sc }] }}><Ionicons name={focused ? name : `${name}-outline`} size={27} color={color} /></Animated.View>;
}
const icon = (name) => function Render({ focused, color }) { return <TabIcon name={name} focused={focused} color={color} />; };

export default function TabsLayout() {
  const c = useTheme();
  const { bottom } = useSafeAreaInsets();          // phones with gesture bars or on-screen buttons: the tabs sit above them
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.dim, tabBarLabelStyle: { fontSize: 12, fontWeight: '700' }, tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, height: 60 + Math.max(bottom, 8), paddingTop: 6, paddingBottom: Math.max(bottom, 8) } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="steps" options={{ title: 'Steps', tabBarIcon: icon('footsteps') }} />
      <Tabs.Screen name="water" options={{ title: 'Water', tabBarIcon: icon('water') }} />
      <Tabs.Screen name="screen-time" options={{ title: 'Screen', tabBarIcon: icon('phone-portrait') }} />
      <Tabs.Screen name="others" options={{ title: 'Others', tabBarIcon: icon('grid') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('settings') }} />
    </Tabs>
  );
}
