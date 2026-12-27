import React, { useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import { Btn, Chip, Row, T, useTheme } from './kit';
import { Glyph } from './icons';
import { dayMonth } from '../logic/dateText';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const native = () => (Platform.OS === 'android' ? require('@react-native-community/datetimepicker').DateTimePickerAndroid : null);
const parse = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null; };

/** The look of a field that opens a picker. */
function PickerField({ label, text, placeholder, onOpen, hint }) {
  const c = useTheme();
  return (
    <View style={{ marginBottom: 14 }}>
      {label ? <Text style={{ color: c.text, fontSize: 15, fontWeight: '600', marginBottom: 6 }}>{label}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${label || ''} ${text || placeholder}`} onPress={onOpen}
        style={({ pressed }) => ({ minHeight: 54, borderRadius: 18, backgroundColor: c.chip, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ color: text ? c.text : c.dim, fontSize: 17 }}>{text || placeholder}</Text>
        <Glyph name="chevron-down" size={18} color={c.dim} />
      </Pressable>
      {hint ? <Text style={{ color: c.dim, fontSize: 14, marginTop: 4 }}>{hint}</Text> : null}
    </View>
  );
}

/** A bottom sheet, the iOS way: dim background, rounded top, Cancel / Done. */
function Sheet({ open, onClose, children }) {
  const c = useTheme();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.32)' }} onPress={onClose} />
      <View style={{ backgroundColor: c.sheet, borderTopLeftRadius: 34, borderTopRightRadius: 34, borderWidth: 1, borderBottomWidth: 0, borderColor: c.edge, padding: 20, paddingTop: 10, paddingBottom: 32 }}>
        <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: c.track, marginBottom: 14 }} />
        {children}
      </View>
    </Modal>
  );
}

const Stepper = ({ text, onPrev, onNext }) => {
  const c = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
      <Pressable accessibilityLabel="Previous" hitSlop={10} onPress={onPrev} style={{ padding: 10 }}><Glyph name="chevron-back" size={24} color={c.accent} /></Pressable>
      <Text style={{ color: c.text, fontSize: 19, fontWeight: '700' }}>{text}</Text>
      <Pressable accessibilityLabel="Next" hitSlop={10} onPress={onNext} style={{ padding: 10 }}><Glyph name="chevron-forward" size={24} color={c.accent} /></Pressable>
    </Row>
  );
};

/** Pick a date from a calendar. value and onChange use 'YYYY-MM-DD' ('' when empty). */
export function DateField({ label, value, onChange, placeholder = 'Choose a date', hint, clearable = true, maximumDate }) {
  const c = useTheme();
  const [open, setOpen] = useState(false);
  const cur = parse(value);
  const today = new Date();
  const [view, setView] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const show = () => {
    const na = native();
    if (na) {
      const p = parse(value);
      na.open({
        mode: 'date', display: 'spinner', value: p ? new Date(p.y, p.m, p.d) : new Date(), maximumDate,
        neutralButton: clearable && value ? { label: 'Clear' } : undefined,
        onChange: (e, d) => {
          if (e.type === 'set' && d) onChange(iso(d.getFullYear(), d.getMonth(), d.getDate()));
          else if (e.type === 'neutralButtonPressed') onChange('');
        },
      });
      return;
    }
    const p = parse(value); setView(p ? { y: p.y, m: p.m } : { y: today.getFullYear(), m: today.getMonth() }); setOpen(true); };
  const move = (dm) => setView((v) => { const n = v.y * 12 + v.m + dm; return { y: Math.floor(n / 12), m: ((n % 12) + 12) % 12 }; });
  const lead = new Date(view.y, view.m, 1).getDay();
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const cells = [...Array(lead).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  const pick = (d) => { onChange(iso(view.y, view.m, d)); setOpen(false); };
  const text = cur ? `${dayMonth(new Date(cur.y, cur.m, cur.d))} ${cur.y}` : '';
  return (
    <>
      <PickerField label={label} text={text} placeholder={placeholder} onOpen={show} hint={hint} />
      <Sheet open={open} onClose={() => setOpen(false)}>
        <Stepper text={MONTHS[view.m]} onPrev={() => move(-1)} onNext={() => move(1)} />
        <Stepper text={String(view.y)} onPrev={() => move(-12)} onNext={() => move(12)} />
        <View style={{ flexDirection: 'row', marginTop: 8 }}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', color: c.dim, fontWeight: '600' }}>{d}</Text>)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((d, i) => {
            const on = cur && cur.y === view.y && cur.m === view.m && cur.d === d;
            const isToday = d && today.getFullYear() === view.y && today.getMonth() === view.m && today.getDate() === d;
            return (
              <View key={i} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3 }}>
                {d ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${d} ${MONTHS[view.m]} ${view.y}`} onPress={() => pick(d)}
                    style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.fill : 'transparent' }}>
                    <Text style={{ color: on ? '#fff' : isToday ? c.accent : c.text, fontSize: 17, fontWeight: on || isToday ? '700' : '400' }}>{d}</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
        <Row style={{ marginTop: 12 }}>
          <Btn kind="plain" title="Today" style={{ flex: 1 }} onPress={() => { onChange(iso(today.getFullYear(), today.getMonth(), today.getDate())); setOpen(false); }} />
          {clearable && value ? <Btn kind="plain" title="Clear" style={{ flex: 1 }} onPress={() => { onChange(''); setOpen(false); }} /> : null}
          <Btn title="Close" style={{ flex: 1 }} onPress={() => setOpen(false)} />
        </Row>
      </Sheet>
    </>
  );
}

/** Pick a time of day. value and onChange use 'HH:MM'. */
export function TimeField({ label, value, onChange, placeholder = 'Choose a time', hint }) {
  const [open, setOpen] = useState(false);
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || ''));
  const h = m ? +m[1] : null; const mi = m ? +m[2] : null;
  const openNative = () => {
    const na = native();
    if (!na) return false;
    const d = new Date(); d.setHours(h ?? 8, mi ?? 0, 0, 0);
    na.open({ mode: 'time', display: 'clock', is24Hour: true, value: d, onChange: (e, nd) => { if (e.type === 'set' && nd) onChange(`${pad(nd.getHours())}:${pad(nd.getMinutes())}`); } });
    return true;
  };
  const set = (nh, nm) => onChange(`${pad(nh ?? h ?? 8)}:${pad(nm ?? mi ?? 0)}`);
  return (
    <>
      <PickerField label={label} text={m ? `${pad(h)}:${pad(mi)}` : ''} placeholder={placeholder} onOpen={() => { if (!openNative()) setOpen(true); }} hint={hint} />
      <Sheet open={open} onClose={() => setOpen(false)}>
        <T bold style={{ marginBottom: 8 }}>Hour</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {Array.from({ length: 24 }, (_, i) => <Chip key={i} label={pad(i)} on={h === i} onPress={() => set(i, undefined)} />)}
        </View>
        <T bold style={{ marginBottom: 8 }}>Minutes</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {Array.from({ length: 12 }, (_, i) => i * 5).map((i) => <Chip key={i} label={pad(i)} on={mi === i} onPress={() => set(undefined, i)} />)}
        </View>
        <Btn title="Done" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}
