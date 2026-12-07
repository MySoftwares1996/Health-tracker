/**
 * The small set of building blocks every screen uses. Labels given as plain strings are put through the logic
 * bundle's translator (i18n.tr), so the app follows the language picked in Profile.
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Rect, Text as SvgText } from 'react-native-svg';
import { tr, language } from '../logic/i18n';
import { APP_WORDS } from '../i18nApp';

// Calm colours, strong contrast: dark text on a light card, one blue for "do this", green for done.
const LIGHT = { bg: '#F3F6FB', card: '#FFFFFF', text: '#14213D', dim: '#55607A', line: '#E2E8F2', accent: '#0A6CF0', soft: '#E8F1FE', water: '#1E9BE8', ok: '#1E9E4A', warn: '#B86E00', danger: '#D62F2F', chip: '#E8EDF6', track: '#DDE5F0' };
const DARK = { bg: '#0B1220', card: '#16203A', text: '#F2F5FB', dim: '#A5B0C6', line: '#2A3656', accent: '#4C9AFF', soft: '#1B2A4A', water: '#47B8FF', ok: '#3DD16F', warn: '#FFC247', danger: '#FF6B6B', chip: '#222F50', track: '#2A3656' };

export function useTheme() {
  return useColorScheme() === 'dark' ? DARK : LIGHT;
}

/** Tone name from the logic (healthMeasures.LEVELS: ok / warn / danger / textDim) to a colour. */
export const toneColor = (c, tone) => ({ ok: c.ok, warn: c.warn, danger: c.danger }[tone] || c.dim);

/** Words on screen: the logic bundle's dictionary first, then this app's own (src/i18nApp.js). */
export const t = (s) => {
  if (typeof s !== 'string') return s;
  const out = tr(s);
  if (out !== s) return out;
  const lang = language();
  return lang !== 'en' && APP_WORDS[s] ? APP_WORDS[s][lang === 'te' ? 0 : 1] : s;
};
/** A sentence with {places} to fill: the whole template is translated first, then the values go in. */
export const tf = (tpl, vals = {}) => String(t(tpl)).replace(/\{(\w+)\}/g, (all, k) => (vals[k] == null ? all : String(vals[k])));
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
    <View style={{ marginBottom: 14, marginTop: 6 }}>
      <Text accessibilityRole="header" style={[s.title, { color: c.text }]}>{t(children)}</Text>
      {sub ? <Text style={{ color: c.dim, marginTop: 4, fontSize: 16, lineHeight: 22 }}>{t(sub)}</Text> : null}
    </View>
  );
}

/** A small heading that groups what follows ("Every day", "Family and papers"). */
export function Section({ children }) {
  const c = useTheme();
  return <Text accessibilityRole="header" style={{ color: c.dim, fontSize: 14, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 10, marginBottom: 8, marginLeft: 4 }}>{t(children)}</Text>;
}

export function Card({ children, title, right, style }) {
  const c = useTheme();
  return (
    <View style={[s.card, { backgroundColor: c.card }, style]}>
      {title ? (
        <View style={s.cardHead}>
          <Text accessibilityRole="header" style={[s.cardTitle, { color: c.text }]}>{t(title)}</Text>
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
    <Text numberOfLines={numberOfLines} style={[{ color: color || (dim ? c.dim : c.text), fontSize: small ? 14 : 17, lineHeight: small ? 20 : 24, fontWeight: bold ? '600' : '400' }, style]}>
      {t(children)}
    </Text>
  );
}

export function Row({ children, style, gap = 10 }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

/** Buttons: big and clear. kind: primary (blue, "do this"), plain (grey), danger (red), good (green, "done"). */
export function Btn({ title, onPress, kind = 'primary', small, disabled, style, icon }) {
  const c = useTheme();
  const bg = kind === 'primary' ? c.accent : kind === 'danger' ? c.danger : kind === 'good' ? c.ok : c.chip;
  const fg = kind === 'plain' ? c.text : '#fff';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(title)} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, small && s.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 }, style]}>
      <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 15 : 17 }}>{icon ? `${icon} ` : ''}{t(title)}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={[s.chip, { backgroundColor: on ? c.accent : c.chip }]}>
      <Text style={{ color: on ? '#fff' : c.text, fontSize: 15, fontWeight: '600' }}>{t(label)}</Text>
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
    <View style={{ marginBottom: 14 }}>
      {label ? <Text style={{ color: c.text, fontSize: 15, fontWeight: '600', marginBottom: 6 }}>{t(label)}</Text> : null}
      <TextInput value={value == null ? '' : String(value)} onChangeText={onChangeText} placeholder={placeholder ? t(placeholder) : undefined}
        accessibilityLabel={label ? t(label) : placeholder ? t(placeholder) : undefined}
        placeholderTextColor={c.dim} keyboardType={keyboardType} multiline={multiline}
        style={[s.input, { color: c.text, borderColor: c.line, backgroundColor: c.card }, multiline && { minHeight: 90, textAlignVertical: 'top' }]} />
      {hint ? <Text style={{ color: c.dim, fontSize: 14, marginTop: 4 }}>{t(hint)}</Text> : null}
    </View>
  );
}

export function Toggle({ label, value, onValueChange, hint }) {
  const c = useTheme();
  return (
    <View style={[s.toggle, { borderColor: c.line }]}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <T>{label}</T>
        {hint ? <T small dim>{hint}</T> : null}
      </View>
      <Switch value={!!value} onValueChange={onValueChange} accessibilityLabel={t(label)} />
    </View>
  );
}

export function ListItem({ title, sub, right, onPress, icon }) {
  const c = useTheme();
  const body = (
    <>
      {icon ? <Text style={{ fontSize: 28, marginRight: 12 }}>{icon}</Text> : null}
      <View style={{ flex: 1 }}>
        <T bold>{title}</T>
        {sub ? <T small dim>{sub}</T> : null}
      </View>
    </>
  );
  // Only the text part is pressable, so buttons on the right are never inside another button.
  return (
    <View style={[s.item, { borderColor: c.line }]}>
      {onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>{body}</Pressable> : body}
      {right}
    </View>
  );
}

/** A big tappable square for the Menu: icon, a plain name and one line saying what it is for. */
export function Tile({ icon, title, sub, onPress }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(title)} onPress={onPress}
      style={({ pressed }) => [s.tile, { backgroundColor: c.card, opacity: pressed ? 0.75 : 1 }]}>
      <Text style={{ fontSize: 34 }}>{icon}</Text>
      <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', marginTop: 8 }}>{t(title)}</Text>
      {sub ? <Text style={{ color: c.dim, fontSize: 14, marginTop: 2, lineHeight: 19 }}>{t(sub)}</Text> : null}
    </Pressable>
  );
}

/** "More details": hides the extras until the person asks. */
export function Collapse({ title = 'More details', children, open: start = false }) {
  const c = useTheme();
  const [open, setOpen] = React.useState(start);
  return (
    <View style={{ marginBottom: 12 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)}
        style={[s.collapse, { backgroundColor: c.card }]}>
        <Text style={{ color: c.accent, fontSize: 17, fontWeight: '700' }}>{t(title)}</Text>
        <Text style={{ color: c.accent, fontSize: 18 }}>{open ? '▲' : '▼'}</Text>
      </Pressable>
      {open ? <View style={{ marginTop: 12 }}>{children}</View> : null}
    </View>
  );
}

/** A coloured box for one important sentence (a tip, a warning, "all done"). tone: info | ok | warn | danger. */
export function Note({ children, tone = 'info', icon }) {
  const c = useTheme();
  const col = { info: c.accent, ok: c.ok, warn: c.warn, danger: c.danger }[tone] || c.accent;
  return (
    <View style={{ backgroundColor: col + '1F', borderRadius: 16, padding: 14, marginBottom: 12, flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      {icon ? <Text style={{ fontSize: 22 }}>{icon}</Text> : null}
      <Text style={{ color: c.text, fontSize: 16, lineHeight: 23, flex: 1 }}>{t(children)}</Text>
    </View>
  );
}

/** A thick progress bar: value out of goal. */
export function Progress({ value, goal, color }) {
  const c = useTheme();
  const share = goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;
  return (
    <View accessibilityRole="progressbar" style={{ height: 12, borderRadius: 6, backgroundColor: c.track, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(share * 100)}%`, height: 12, borderRadius: 6, backgroundColor: color || c.accent }} />
    </View>
  );
}

export function Stat({ label, value, color }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 80 }}>
      <Text style={{ color: color || c.text, fontSize: 24, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: c.dim, fontSize: 14 }}>{t(label)}</Text>
    </View>
  );
}

export function Pill({ text, tone }) {
  const c = useTheme();
  const col = toneColor(c, tone);
  return (
    <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: col + '22' }}>
      <Text style={{ color: col, fontSize: 14, fontWeight: '700' }}>{t(text)}</Text>
    </View>
  );
}

export function Empty({ children }) {
  return <T dim style={{ textAlign: 'center', paddingVertical: 20 }}>{children}</T>;
}

/** A progress ring with a big number in the middle. */
export function Ring({ value, goal, size = 160, stroke = 16, color, label, sub }) {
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
      <Text style={{ color: c.text, fontSize: size / 5.5, fontWeight: '800' }}>{label}</Text>
      {sub ? <Text style={{ color: c.dim, fontSize: 14 }}>{t(sub)}</Text> : null}
    </View>
  );
}

/** A bar chart: values with labels; bars at or over `goal` are drawn in the full colour. */
export function Bars({ values, labels = [], goal = 0, height = 130, color }) {
  const c = useTheme();
  const [w, setW] = React.useState(0);
  const max = Math.max(goal || 0, ...values, 1);
  const n = values.length || 1;
  const gap = n > 14 ? 2 : 6;
  const bw = Math.max(2, (w - gap * (n - 1)) / n);
  const chartH = height - 20;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          {goal > 0 ? <Rect x={0} y={chartH - (goal / max) * chartH} width={w} height={1.5} fill={c.dim} opacity={0.6} /> : null}
          {values.map((v, i) => {
            const h = v > 0 ? Math.max(3, (v / max) * chartH) : 0;
            return <Rect key={i} x={i * (bw + gap)} y={chartH - h} width={bw} height={h} rx={Math.min(5, bw / 2)} fill={color || c.accent} opacity={goal > 0 && v < goal ? 0.45 : 1} />;
          })}
          {labels.map((l, i) => (l ? <SvgText key={`l${i}`} x={i * (bw + gap) + bw / 2} y={height - 3} fontSize={12} fill={c.dim} textAnchor="middle">{String(l)}</SvgText> : null))}
        </Svg>
      ) : null}
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { padding: 18, paddingBottom: 48 },
  title: { fontSize: 32, fontWeight: '800' },
  card: { borderRadius: 20, padding: 18, marginBottom: 14, shadowColor: '#14213D', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  cardTitle: { fontSize: 20, fontWeight: '700', flexShrink: 1 },
  btn: { minHeight: 54, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { minHeight: 44, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 12 },
  chip: { minHeight: 44, paddingVertical: 9, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 17, minHeight: 54 },
  toggle: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, minHeight: 60, borderBottomWidth: StyleSheet.hairlineWidth },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth },
  tile: { flexBasis: '48%', flexGrow: 1, minHeight: 130, borderRadius: 20, padding: 16, shadowColor: '#14213D', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  collapse: { minHeight: 58, borderRadius: 18, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
