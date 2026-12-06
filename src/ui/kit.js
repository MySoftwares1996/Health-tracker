/**
 * The small set of building blocks every screen uses. Labels given as plain strings are put through the logic
 * bundle's translator (i18n.tr), so the app follows the language picked in Profile.
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Rect, Text as SvgText } from 'react-native-svg';
import { tr } from '../logic/i18n';

const LIGHT = { bg: '#F2F2F7', card: '#FFFFFF', text: '#1C1C1E', dim: '#6E6E73', line: '#E5E5EA', accent: '#0A84FF', water: '#30B0FF', ok: '#34C759', warn: '#FF9F0A', danger: '#FF3B30', chip: '#E9E9EF', track: '#E5E5EA' };
const DARK = { bg: '#000000', card: '#1C1C1E', text: '#F2F2F7', dim: '#98989F', line: '#38383A', accent: '#0A84FF', water: '#40C8FF', ok: '#30D158', warn: '#FFD60A', danger: '#FF453A', chip: '#2C2C2E', track: '#2C2C2E' };

export function useTheme() {
  return useColorScheme() === 'dark' ? DARK : LIGHT;
}

/** Tone name from the logic (healthMeasures.LEVELS: ok / warn / danger / textDim) to a colour. */
export const toneColor = (c, tone) => ({ ok: c.ok, warn: c.warn, danger: c.danger }[tone] || c.dim);

export const t = (s) => (typeof s === 'string' ? tr(s) : s);
export const fmtNum = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export function Screen({ children, scroll = true, edges = ['top'] }) {
  const c = useTheme();
  const body = scroll
    ? <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    : <View style={[s.screen, { flex: 1 }]}>{children}</View>;
  return <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: c.bg }}>{body}</SafeAreaView>;
}

export function Title({ children, sub }) {
  const c = useTheme();
  return (
    <View style={{ marginBottom: 12, marginTop: 4 }}>
      <Text style={[s.title, { color: c.text }]}>{t(children)}</Text>
      {sub ? <Text style={{ color: c.dim, marginTop: 2 }}>{t(sub)}</Text> : null}
    </View>
  );
}

export function Card({ children, title, right, style }) {
  const c = useTheme();
  return (
    <View style={[s.card, { backgroundColor: c.card }, style]}>
      {title ? (
        <View style={s.cardHead}>
          <Text style={[s.cardTitle, { color: c.text }]}>{t(title)}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function T({ children, dim, small, bold, color, style, numberOfLines }) {
  const c = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: color || (dim ? c.dim : c.text), fontSize: small ? 13 : 15, fontWeight: bold ? '600' : '400' }, style]}>
      {t(children)}
    </Text>
  );
}

export function Row({ children, style, gap = 8 }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Btn({ title, onPress, kind = 'primary', small, disabled, style }) {
  const c = useTheme();
  const bg = kind === 'primary' ? c.accent : kind === 'danger' ? c.danger : c.chip;
  const fg = kind === 'primary' || kind === 'danger' ? '#fff' : c.text;
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, small && s.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}>
      <Text style={{ color: fg, fontWeight: '600', fontSize: small ? 13 : 15 }}>{t(title)}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={[s.chip, { backgroundColor: on ? c.accent : c.chip }]}>
      <Text style={{ color: on ? '#fff' : c.text, fontSize: 13, fontWeight: '500' }}>{t(label)}</Text>
    </Pressable>
  );
}

/** One choice out of a few: options [{ key, label }]. */
export function Choice({ options, value, onChange }) {
  return (
    <View style={s.wrap}>
      {options.map((o) => <Chip key={String(o.key)} label={o.label} on={o.key === value} onPress={() => onChange(o.key)} />)}
    </View>
  );
}

export function Field({ label, value, onChangeText, placeholder, keyboardType, multiline, hint }) {
  const c = useTheme();
  return (
    <View style={{ marginBottom: 10 }}>
      {label ? <Text style={{ color: c.dim, fontSize: 13, marginBottom: 4 }}>{t(label)}</Text> : null}
      <TextInput value={value == null ? '' : String(value)} onChangeText={onChangeText} placeholder={placeholder ? t(placeholder) : undefined}
        placeholderTextColor={c.dim} keyboardType={keyboardType} multiline={multiline}
        style={[s.input, { color: c.text, borderColor: c.line, backgroundColor: c.bg }, multiline && { minHeight: 70, textAlignVertical: 'top' }]} />
      {hint ? <Text style={{ color: c.dim, fontSize: 12, marginTop: 3 }}>{t(hint)}</Text> : null}
    </View>
  );
}

export function Toggle({ label, value, onValueChange, hint }) {
  const c = useTheme();
  return (
    <View style={[s.toggle, { borderColor: c.line }]}>
      <View style={{ flex: 1, paddingRight: 10 }}>
        <T>{label}</T>
        {hint ? <T small dim>{hint}</T> : null}
      </View>
      <Switch value={!!value} onValueChange={onValueChange} />
    </View>
  );
}

export function ListItem({ title, sub, right, onPress, icon }) {
  const c = useTheme();
  const body = (
    <>
      {icon ? <Text style={{ fontSize: 22, marginRight: 10 }}>{icon}</Text> : null}
      <View style={{ flex: 1 }}>
        <T bold>{title}</T>
        {sub ? <T small dim>{sub}</T> : null}
      </View>
    </>
  );
  // Only the text part is pressable, so buttons on the right are never inside another button.
  return (
    <View style={[s.item, { borderColor: c.line }]}>
      {onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>{body}</Pressable> : body}
      {right}
    </View>
  );
}

export function Stat({ label, value, color }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 80 }}>
      <Text style={{ color: color || c.text, fontSize: 20, fontWeight: '700' }}>{value}</Text>
      <Text style={{ color: c.dim, fontSize: 12 }}>{t(label)}</Text>
    </View>
  );
}

export function Pill({ text, tone }) {
  const c = useTheme();
  const col = toneColor(c, tone);
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: col + '22' }}>
      <Text style={{ color: col, fontSize: 12, fontWeight: '600' }}>{t(text)}</Text>
    </View>
  );
}

export function Empty({ children }) {
  return <T dim style={{ textAlign: 'center', paddingVertical: 16 }}>{children}</T>;
}

/** A progress ring with a big number in the middle. */
export function Ring({ value, goal, size = 160, stroke = 14, color, label, sub }) {
  const c = useTheme();
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const share = goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.track} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color || c.accent} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${len} ${len}`} strokeDashoffset={len * (1 - share)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={{ color: c.text, fontSize: size / 6.5, fontWeight: '700' }}>{label}</Text>
      {sub ? <Text style={{ color: c.dim, fontSize: 12 }}>{t(sub)}</Text> : null}
    </View>
  );
}

/** A bar chart: values with labels; bars at or over `goal` are drawn in the full colour. */
export function Bars({ values, labels = [], goal = 0, height = 120, color }) {
  const c = useTheme();
  const [w, setW] = React.useState(0);
  const max = Math.max(goal || 0, ...values, 1);
  const n = values.length || 1;
  const gap = n > 14 ? 2 : 6;
  const bw = Math.max(2, (w - gap * (n - 1)) / n);
  const chartH = height - 16;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          {goal > 0 ? <Rect x={0} y={chartH - (goal / max) * chartH} width={w} height={1} fill={c.dim} opacity={0.5} /> : null}
          {values.map((v, i) => {
            const h = v > 0 ? Math.max(3, (v / max) * chartH) : 0;
            return <Rect key={i} x={i * (bw + gap)} y={chartH - h} width={bw} height={h} rx={Math.min(4, bw / 2)} fill={color || c.accent} opacity={goal > 0 && v < goal ? 0.45 : 1} />;
          })}
          {labels.map((l, i) => (l ? <SvgText key={`l${i}`} x={i * (bw + gap) + bw / 2} y={height - 2} fontSize={10} fill={c.dim} textAnchor="middle">{String(l)}</SvgText> : null))}
        </Svg>
      ) : null}
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 30, fontWeight: '700' },
  card: { borderRadius: 14, padding: 14, marginBottom: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  cardTitle: { fontSize: 17, fontWeight: '600' },
  btn: { paddingVertical: 11, paddingHorizontal: 16, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8 },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, fontSize: 15 },
  toggle: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
});
