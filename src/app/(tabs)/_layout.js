import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, TabInsetContext, reduceMotion } from '../../ui/kit';
import HoldWhenHidden from '../../state/HoldWhenHidden';

const BAR_H = 64;
const EDGE = 14;                                    // from the bar to the sides of the screen
const PAD = 8;                                      // inside the bar
const GROW = 2.8;                                   // the chosen tab is this many times as wide as the others
const ICON = 24;
const GAP = 6;
const ICONS = { index: 'home', steps: 'footsteps', water: 'water', 'screen-time': 'phone-portrait', others: 'grid', settings: 'settings' };

/** Moves a value softly to `to`. Only position and opacity are moved, so the phone's graphics do it even while the next screen is being built. */
const glide = (v, to) => (reduceMotion() ? v.setValue(to) : Animated.spring(v, { toValue: to, useNativeDriver: true, speed: 13, bounciness: 4 }).start());

/** The look of one tab: its icon slides to its place, and the chosen one shows its name beside it. Touches are handled by PillBar. */
function TabFace({ name, label, chosen, left, width }) {
  const c = useTheme();
  const [textW, setTextW] = useState(label.length * 7.6);
  const x = left + (width - ICON - (chosen ? GAP + textW : 0)) / 2;
  const [pos] = useState(() => new Animated.Value(x));
  const [on] = useState(() => new Animated.Value(chosen ? 1 : 0));
  useEffect(() => { glide(pos, x); }, [pos, x]);
  useEffect(() => { glide(on, chosen ? 1 : 0); }, [on, chosen]);
  const shown = on.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const hidden = on.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' });
  return (
    <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', transform: [{ translateX: pos }] }}>
      <View style={{ width: ICON, height: ICON }}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: hidden }]}><Ionicons name={`${name}-outline`} size={ICON} color={c.dim} /></Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: shown }]}><Ionicons name={name} size={ICON} color={c.accent} /></Animated.View>
      </View>
      {/* The name gets more room than it needs, so its real width is measured and it is never cut short. */}
      <Animated.View style={{ position: 'absolute', left: ICON + GAP, width: 160, flexDirection: 'row', opacity: shown }}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.1} onLayout={(e) => setTextW(Math.ceil(e.nativeEvent.layout.width))} style={{ color: c.accent, fontSize: 14, fontWeight: '700' }}>{label}</Text>
      </Animated.View>
    </Animated.View>
  );
}

/** The bottom bar: a floating glass capsule. One soft pill glides to the chosen tab and holds its icon and name. */
function PillBar({ state, descriptors, emitter, navigateToTab }) {
  const c = useTheme();
  const lift = Math.max(useSafeAreaInsets().bottom, 10) + 6;
  const inner = useWindowDimensions().width - 2 * (EDGE + PAD + 1);
  const unit = inner / (state.routes.length - 1 + GROW);
  // The pill starts moving on the touch itself; the screen follows one frame later.
  const [picked, setPicked] = useState(null);
  const [seen, setSeen] = useState(state.index);
  if (seen !== state.index) { setSeen(state.index); if (picked === state.index) setPicked(null); }
  const active = picked ?? state.index;
  const [pill] = useState(() => new Animated.Value(active * unit));
  useEffect(() => { glide(pill, active * unit); }, [pill, active, unit]);
  const slots = state.routes.map((route, i) => ({ route, label: descriptors[route.key].options.title || route.name, left: i * unit + (i > active ? (GROW - 1) * unit : 0), width: i === active ? GROW * unit : unit }));
  const press = (route, i) => {
    const ev = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (i === state.index || ev.defaultPrevented) { setPicked(null); return; }
    setPicked(i);
    requestAnimationFrame(() => navigateToTab(route.key));
  };
  return (
    <View accessibilityRole="tablist" style={{ position: 'absolute', left: EDGE, right: EDGE, bottom: lift, height: BAR_H, borderRadius: BAR_H / 2, paddingHorizontal: PAD, backgroundColor: c.glass, borderWidth: 1, borderColor: c.edge, shadowColor: c.shadow, shadowOpacity: 0.22, shadowRadius: 28, shadowOffset: { width: 0, height: 12 }, elevation: 12 }}>
      <View style={{ flex: 1 }}>
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
          <Animated.View style={{ position: 'absolute', left: 0, top: 7, bottom: 7, width: GROW * unit, borderRadius: 24, backgroundColor: c.soft, transform: [{ translateX: pill }] }} />
          {slots.map((x, i) => <TabFace key={x.route.key} name={ICONS[x.route.name] || 'ellipse'} label={x.label} chosen={i === active} left={x.left} width={x.width} />)}
        </View>
        {slots.map((x, i) => (
          <Pressable key={x.route.key} accessibilityRole="tab" accessibilityLabel={x.label} accessibilityState={{ selected: i === active }} aria-selected={i === active} hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => press(x.route, i)} onLongPress={() => emitter.emit({ type: 'tabLongPress', target: x.route.key })} style={{ position: 'absolute', top: 0, bottom: 0, left: x.left, width: x.width }} />
        ))}
      </View>
    </View>
  );
}

const hold = ({ children }) => <HoldWhenHidden>{children}</HoldWhenHidden>;

export default function TabsLayout() {
  const c = useTheme();
  const { bottom } = useSafeAreaInsets();
  const lift = Math.max(bottom, 10) + 6;
  return (
    <TabInsetContext.Provider value={BAR_H + lift}>
      <Tabs screenLayout={hold} tabBar={(props) => <PillBar {...props} />} screenOptions={{ headerShown: false, animation: 'fade', sceneStyle: { backgroundColor: c.bg } }}>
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
