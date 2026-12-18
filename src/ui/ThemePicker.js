import React, { useState } from 'react';
import { Pressable, Text, View, useColorScheme } from 'react-native';
import Detail from './Detail';
import { Btn, Card, Chip, useTheme } from './kit';
import { Glyph } from './icons';
import { THEMES, resolveTheme } from '../logic/themeCore';

/** A small phone screen drawn in the given colours: what the app will look like. */
function Mock({ p, big }) {
  const k = big ? 1 : 0.5;
  const n = (v) => Math.round(v * k);
  return (
    <View style={{ backgroundColor: p.bg, borderRadius: n(22), padding: n(14), borderWidth: 1, borderColor: p.line, overflow: 'hidden' }}>
      <Text style={{ color: p.text, fontSize: n(22), fontWeight: '800', marginBottom: n(8) }}>{big ? 'Today' : ''}</Text>
      <View style={{ backgroundColor: p.card, borderRadius: n(16), padding: n(12), flexDirection: 'row', alignItems: 'center', gap: n(12) }}>
        <View style={{ width: n(54), height: n(54), borderRadius: n(27), borderWidth: n(7), borderColor: p.track, borderTopColor: p.accent, borderRightColor: p.accent, alignItems: 'center', justifyContent: 'center' }} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: p.text, fontSize: n(17), fontWeight: '700' }}>{big ? '6,240 steps' : ''}</Text>
          <Text style={{ color: p.dim, fontSize: n(13) }}>{big ? 'Goal 8,000' : ''}</Text>
          <View style={{ height: n(8), borderRadius: n(4), backgroundColor: p.track, marginTop: n(6) }}><View style={{ width: '62%', height: n(8), borderRadius: n(4), backgroundColor: p.water }} /></View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: n(8), marginTop: n(8) }}>
        <View style={{ flex: 1, backgroundColor: p.soft, borderRadius: n(12), padding: n(10) }}><Text style={{ color: p.accent, fontWeight: '700', fontSize: n(14) }}>{big ? 'Water' : ''}</Text><View style={{ height: n(big ? 6 : 10) }} /></View>
        <View style={{ flex: 1, backgroundColor: p.accent, borderRadius: n(12), padding: n(10), alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '700', fontSize: n(14) }}>{big ? 'Add' : ''}</Text></View>
      </View>
    </View>
  );
}

/** A lock screen drawn in the given colours: clock, date and a reminder card as it would look. */
function LockMock({ p, big }) {
  const k = big ? 1 : 0.5;
  const n = (v) => Math.round(v * k);
  return (
    <View style={{ backgroundColor: p.bg, borderRadius: n(22), paddingVertical: n(18), paddingHorizontal: n(14), borderWidth: 1, borderColor: p.line, alignItems: 'center', minHeight: n(300) }}>
      <Glyph name="lock-closed" size={n(18)} color={p.dim} />
      <Text style={{ color: p.text, fontSize: n(56), fontWeight: '300', marginTop: n(6) }}>6:34</Text>
      <Text style={{ color: p.dim, fontSize: n(15), marginBottom: n(18) }}>{big ? 'Friday, 18 December' : ''}</Text>
      <View style={{ alignSelf: 'stretch', backgroundColor: p.card, borderRadius: n(16), padding: n(12), borderWidth: 1, borderColor: p.line }}>
        <Text style={{ color: p.accent, fontSize: n(12), fontWeight: '700' }}>{big ? 'HEALTH TRACKER' : ''}</Text>
        <Text style={{ color: p.text, fontSize: n(16), fontWeight: '700', marginTop: n(2) }}>{big ? 'Time for a glass of water' : ''}</Text>
        <View style={{ flexDirection: 'row', gap: n(8), marginTop: n(8) }}>
          <View style={{ backgroundColor: p.soft, borderRadius: n(10), paddingHorizontal: n(12), paddingVertical: n(6) }}><Text style={{ color: p.accent, fontWeight: '700', fontSize: n(13) }}>{big ? 'Drank' : ''}</Text></View>
          <View style={{ backgroundColor: p.chip, borderRadius: n(10), paddingHorizontal: n(12), paddingVertical: n(6) }}><Text style={{ color: p.dim, fontWeight: '600', fontSize: n(13) }}>{big ? 'Later' : ''}</Text></View>
        </View>
      </View>
    </View>
  );
}

/** Settings > Background: tap a look to preview it big, then "Use this background" to change the whole app. */
export default function ThemePicker({ open, current, onClose, onApply }) {
  const c = useTheme();
  const scheme = useColorScheme();
  const [pick, setPick] = useState(null);
  const [view, setView] = useState('home');
  const Frame = view === 'lock' ? LockMock : Mock;
  const sel = pick || current || 'system';
  const close = () => { setPick(null); onClose(); };
  const entry = THEMES.find((x) => x.key === sel) || THEMES[0];
  return (
    <Detail open={open} title="Background" onClose={close}>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        <Chip label="Home screen" on={view === 'home'} onPress={() => setView('home')} />
        <Chip label="Lock screen" on={view === 'lock'} onPress={() => setView('lock')} />
      </View>
      <Frame p={resolveTheme(sel, scheme)} big />
      {view === 'lock' ? <Text style={{ color: c.dim, fontSize: 13, textAlign: 'center', marginTop: 8 }}>A sample of how a reminder card looks in these colours. Your phone’s own lock screen wallpaper is not changed.</Text> : null}
      <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', textAlign: 'center', marginVertical: 12 }}>{entry.label}</Text>
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' }}>
          {THEMES.map((x) => {
            const on = x.key === sel;
            return (
              <Pressable key={x.key} accessibilityRole="button" accessibilityLabel={x.label} accessibilityState={{ selected: on }} onPress={() => setPick(x.key)} style={{ width: '30%' }}>
                <View style={{ borderRadius: 24, borderWidth: 3, borderColor: on ? c.accent : 'transparent', padding: 2 }}><Frame p={resolveTheme(x.key, scheme)} /></View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 4, gap: 3 }}>
                  {on ? <Glyph name="checkmark" size={14} color={c.accent} /> : null}
                  <Text numberOfLines={1} style={{ color: c.text, fontSize: 13, fontWeight: on ? '700' : '400' }}>{x.label}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>
      <Btn title={sel === current ? 'Already in use' : 'Use this background'} disabled={sel === current} onPress={() => { onApply(sel); setPick(null); onClose(); }} />
    </Detail>
  );
}
