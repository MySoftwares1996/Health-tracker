import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useStore } from '../state/store';
import { Btn, T, useTheme, t } from './kit';
import Logo from './Logo';
import { confirmOwner, RELOCK_AFTER_MS } from '../services/appLock';
import { setPrivacyScreen } from '../services/privacyScreen';

/** Covers the app with a lock screen while `settings.appLock` is on. The app underneath stays running, so reminders and counting go on. */
export default function AppLock({ children }) {
  const { db } = useStore();
  const c = useTheme();
  const on = !!db?.settings?.appLock;
  const [locked, setLocked] = useState(on);
  const left = useRef(null);
  const asking = useRef(false);
  const privacy = !!db?.settings?.privacyScreen;
  useEffect(() => { setPrivacyScreen(privacy); }, [privacy]);

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try { if (await confirmOwner(t('Unlock Health Tracker'))) setLocked(false); } finally { asking.current = false; }
  }, []);

  useEffect(() => {
    if (!on) return undefined;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') left.current = Date.now();
      else if (st === 'active' && left.current != null) {
        if (Date.now() - left.current > RELOCK_AFTER_MS) setLocked(true);
        left.current = null;
      }
    });
    return () => sub.remove();
  }, [on]);
  useEffect(() => { if (on && locked) ask(); }, [on, locked, ask]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {on && locked ? (
        <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }]}>
          <Logo size={84} />
          <T bold style={{ fontSize: 24, marginTop: 20, textAlign: 'center' }}>Health Tracker is locked</T>
          <T dim style={{ marginTop: 8, textAlign: 'center' }}>Your health records are private. Use your fingerprint, face or phone PIN to open.</T>
          <Btn title="Unlock" icon="🔒" onPress={ask} style={{ marginTop: 24, alignSelf: 'stretch' }} />
        </View>
      ) : null}
    </View>
  );
}
