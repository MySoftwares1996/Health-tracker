import React from 'react';
import { Text } from 'react-native';
import { Tabs } from 'expo-router';
import { useStore } from '../../state/store';
import { useTheme, t } from '../../ui/kit';

const icon = (e) => function TabIcon({ focused }) { return <Text style={{ fontSize: 26, opacity: focused ? 1 : 0.6 }}>{e}</Text>; };

export default function TabsLayout() {
  const c = useTheme();
  useStore();                                   // re-render the tab titles when the language changes
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.accent, tabBarInactiveTintColor: c.dim, tabBarLabelStyle: { fontSize: 13, fontWeight: '700' }, tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, height: 68, paddingTop: 6, paddingBottom: 8 } }}>
      <Tabs.Screen name="index" options={{ title: t('Home'), tabBarIcon: icon('🏠') }} />
      <Tabs.Screen name="steps" options={{ title: t('Steps'), tabBarIcon: icon('👣') }} />
      <Tabs.Screen name="water" options={{ title: t('Water'), tabBarIcon: icon('💧') }} />
      <Tabs.Screen name="medicines" options={{ title: t('Medicines'), tabBarIcon: icon('💊') }} />
      <Tabs.Screen name="menu" options={{ title: t('Menu'), tabBarIcon: icon('☰') }} />
    </Tabs>
  );
}
