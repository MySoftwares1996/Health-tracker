import React, { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, TabInsetContext } from '../../ui/kit';

/** A tab icon: outlined when idle, filled and with a little bounce when chosen. */
function TabIcon({ name, focused, color }) {
  const [sc] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (focused) Animated.sequence([Animated.timing(sc, { toValue: 1.28, duration: 120, useNativeDriver: true }), Animated.spring(sc, { toValue: 1, useNativeDriver: true, bounciness: 14 })]).start();
  }, [focused, sc]);
  return <Animated.View style={{ transform: [{ scale: sc }] }}><Ionicons name={focused ? name : `${name}-outline`} size={25} color={color} /></Animated.View>;
}
const icon = (name) => function Render({ focused, color }) { return <TabIcon name={name} focused={focused} color={color} />; };

const BAR_H = 66;

export default function TabsLayout() {
  const c = useTheme();
  const { bottom } = useSafeAreaInsets();          // phones with gesture bars or on-screen buttons: the tabs float above them
  const lift = Math.max(bottom, 10) + 6;
  return (
    <TabInsetContext.Provider value={BAR_H + lift}>
      <Tabs screenOptions={{
        headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: c.bg },
        tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.dim,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '700', marginTop: 1 },
        tabBarItemStyle: { paddingVertical: 4 },
        // A soft capsule that floats over the content, like the iOS tab bar.
        tabBarStyle: { position: 'absolute', left: 14, right: 14, bottom: lift, height: BAR_H, borderRadius: BAR_H / 2, backgroundColor: c.glass, borderWidth: 1, borderTopWidth: 1, borderColor: c.edge, paddingTop: 4, paddingBottom: 4, shadowColor: c.shadow, shadowOpacity: 0.22, shadowRadius: 28, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
      }}>
        <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home') }} />
        <Tabs.Screen name="steps" options={{ title: 'Steps', tabBarIcon: icon('footsteps') }} />
        <Tabs.Screen name="water" options={{ title: 'Water', tabBarIcon: icon('water') }} />
        <Tabs.Screen name="screen-time" options={{ title: 'Screen', tabBarIcon: icon('phone-portrait') }} />
        <Tabs.Screen name="others" options={{ title: 'Others', tabBarIcon: icon('grid') }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('settings') }} />
      </Tabs>
    </TabInsetContext.Provider>
  );
}
