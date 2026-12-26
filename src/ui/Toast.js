import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * A small floating message with an optional action ("Undo"): `toast('Added 250 ml', { action: { label: 'Undo', onPress } })`.
 * It slides up above the tab bar, stays a few seconds and goes by itself. <ToastHost /> shows it once, near the top of the app.
 */
const listeners = new Set();
/** A fresh id and time for a drink, made outside any screen so Undo can find the same drink again. */
export const newDrink = () => { const at = new Date(); return { at, id: `d${at.getTime()}${Math.random().toString(36).slice(2, 6)}` }; };
export function toast(message, { action = null, ms } = {}) {
  const item = { id: `${Date.now()}${Math.random()}`, message: String(message), action, ms: ms || (action ? 5000 : 2600) };
  listeners.forEach((fn) => fn(item));
}

export default function ToastHost() {
  const [item, setItem] = useState(null);
  const [v] = useState(() => new Animated.Value(0));
  const [timer] = useState(() => ({ id: null }));
  const bottom = useSafeAreaInsets().bottom;

  useEffect(() => {
    const fn = (next) => {
      clearTimeout(timer.id);
      setItem(next);
      AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
        v.setValue(reduce ? 1 : 0);
        if (!reduce) Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 7 }).start();
      });
      timer.id = setTimeout(() => { Animated.timing(v, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => setItem((cur) => (cur && cur.id === next.id ? null : cur))); }, next.ms);
    };
    listeners.add(fn);
    return () => { listeners.delete(fn); clearTimeout(timer.id); };
  }, [v, timer]);

  if (!item) return null;
  const run = () => { const a = item.action; clearTimeout(timer.id); setItem(null); if (a?.onPress) a.onPress(); };
  return (
    <Animated.View pointerEvents="box-none" accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(bottom, 10) + 6 + 66 + 12, alignItems: 'center', opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', maxWidth: '90%', minHeight: 48, borderRadius: 24, paddingLeft: 20, paddingRight: item.action ? 8 : 20, backgroundColor: 'rgba(28,28,30,0.96)', shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10 }}>
        <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600', flexShrink: 1, paddingVertical: 12 }}>{item.message}</Text>
        {item.action ? (
          <Pressable accessibilityRole="button" accessibilityLabel={item.action.label} onPress={run} hitSlop={6} style={{ marginLeft: 8, minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center' }}>
            <Text style={{ color: '#6CB6FF', fontSize: 15, fontWeight: '700' }}>{item.action.label}</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}
