import React, { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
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
  return <Animated.View style={{ transform: [{ scale: sc }] }}><Ionicons name={focused ? name : `${name}-outline`} size={24} color={color} /></Animated.View>;
}

const BAR_H = 64;

/** One tab of the pill bar: an icon, and when chosen the pill grows to hold its name too. */
function PillTab({ label, name, focused, onPress, onLongPress }) {
  const c = useTheme();
  const [a] = useState(() => new Animated.Value(focused ? 1 : 0));
  useEffect(() => { Animated.spring(a, { toValue: focused ? 1 : 0, useNativeDriver: false, speed: 16, bounciness: 6 }).start(); }, [focused, a]);
  const color = focused ? c.accent : c.dim;
  return (
    <Animated.View style={{ flexBasis: 0, flexGrow: a.interpolate({ inputRange: [0, 1], outputRange: [1, 2.7] }), height: '100%' }}>
      <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: focused }} onPress={onPress} onLongPress={onLongPress} hitSlop={{ top: 6, bottom: 6 }}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 48, borderRadius: 24, paddingHorizontal: 10, overflow: 'hidden', alignSelf: 'stretch', marginHorizontal: 2, backgroundColor: a.interpolate({ inputRange: [0, 1], outputRange: ['rgba(10,100,240,0)', 'rgba(10,100,240,0.14)'] }) }}>
          <TabIcon name={name} focused={focused} color={color} />
          <Animated.Text numberOfLines={1} style={{ color, fontSize: 14, fontWeight: '700', marginLeft: 6, opacity: a, maxWidth: a.interpolate({ inputRange: [0, 1], outputRange: [0, 90] }) }}>{label}</Animated.Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** The bottom bar: a floating glass capsule where the chosen tab expands into a pill with its name. */
function PillBar({ state, descriptors, emitter, navigateToTab }) {
  const c = useTheme();
  const { bottom } = useSafeAreaInsets();
  const lift = Math.max(bottom, 10) + 6;
  return (
    <View accessibilityRole="tablist" style={{ position: 'absolute', left: 14, right: 14, bottom: lift, height: BAR_H, borderRadius: BAR_H / 2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, backgroundColor: c.glass, borderWidth: 1, borderColor: c.edge, shadowColor: c.shadow, shadowOpacity: 0.22, shadowRadius: 28, shadowOffset: { width: 0, height: 12 }, elevation: 12 }}>
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const o = descriptors[route.key].options;
        const press = () => {
          const ev = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !ev.defaultPrevented) navigateToTab(route.key);
        };
        return <PillTab key={route.key} label={o.title || route.name} name={ICONS[route.name] || 'ellipse'} focused={focused} onPress={press} onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })} />;
      })}
    </View>
  );
}
const ICONS = { index: 'home', steps: 'footsteps', water: 'water', 'screen-time': 'phone-portrait', others: 'grid', settings: 'settings' };

export default function TabsLayout() {
  const c = useTheme();
  const { bottom } = useSafeAreaInsets();
  const lift = Math.max(bottom, 10) + 6;
  return (
    <TabInsetContext.Provider value={BAR_H + lift}>
      <Tabs tabBar={(props) => <PillBar {...props} />} screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: c.bg } }}>
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="steps" options={{ title: 'Steps' }} />
        <Tabs.Screen name="water" options={{ title: 'Water' }} />
        <Tabs.Screen name="screen-time" options={{ title: 'Screen' }} />
        <Tabs.Screen name="others" options={{ title: 'Others' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </TabInsetContext.Provider>
  );
}
