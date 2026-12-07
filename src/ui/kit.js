/**
 * The small set of building blocks every screen uses: big, clear, and gently animated.
 * Emoji in any text are shown as vector icons (see icons.js). The app is in English only.
 */
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Rect, Text as SvgText } from 'react-native-svg';
import { Icon, IconBadge, Glyph, rich } from './icons';

const NATIVE = Platform.OS !== 'web';
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const Arc = NATIVE ? AnimatedCircle : Circle;                 // the web preview draws the ring without the sweep

// Calm colours, strong contrast: dark text on a light card, one blue for "do this", green for done.
const LIGHT = { bg: '#F3F6FB', card: '#FFFFFF', text: '#14213D', dim: '#55607A', line: '#E2E8F2', accent: '#0A6CF0', soft: '#E8F1FE', water: '#1E9BE8', ok: '#1E9E4A', warn: '#B86E00', danger: '#D62F2F', chip: '#E8EDF6', track: '#DDE5F0' };
const DARK = { bg: '#0B1220', card: '#16203A', text: '#F2F5FB', dim: '#A5B0C6', line: '#2A3656', accent: '#4C9AFF', soft: '#1B2A4A', water: '#47B8FF', ok: '#3DD16F', warn: '#FFC247', danger: '#FF6B6B', chip: '#222F50', track: '#2A3656' };

export function useTheme() {
  return useColorScheme() === 'dark' ? DARK : LIGHT;
}

/** Tone name from the logic (healthMeasures.LEVELS: ok / warn / danger / textDim) to a colour. */
export const toneColor = (c, tone) => ({ ok: c.ok, warn: c.warn, danger: c.danger }[tone] || c.dim);

/** The app is in English only, so words are shown as written. */
export const t = (s) => s;
/** A sentence with {places} to fill. */
export const tf = (tpl, vals = {}) => String(tpl).replace(/\{(\w+)\}/g, (all, k) => (vals[k] == null ? all : String(vals[k])));
export const fmtNum = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/* ---------- movement ---------- */

/** Fades and slides its content up when it first appears. */
function Enter({ children, style, delay = 0 }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start(); }, [v, delay]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>{children}</Animated.View>;
}

/** Shrinks a little under the finger and springs back: every button and tile answers the touch. */
function Press({ children, onPress, disabled, style, inner, label, role = 'button', state }) {
  const [sc] = useState(() => new Animated.Value(1));
  const to = (v) => Animated.spring(sc, { toValue: v, useNativeDriver: NATIVE, speed: 50, bounciness: 8 }).start();
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={label} accessibilityState={state} disabled={disabled} onPress={onPress} onPressIn={() => to(0.95)} onPressOut={() => to(1)} style={style}>
      <Animated.View style={[inner, { transform: [{ scale: sc }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** A number that counts up to its value, and again whenever it changes. */
export function CountUp({ value, style, suffix = '', format = fmtNum }) {
  const [v] = useState(() => new Animated.Value(0));
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = v.addListener(({ value: x }) => setShown(Math.round(x)));
    Animated.timing(v, { toValue: Number(value) || 0, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [value, v]);
  return <Text style={style}>{`${format(shown)}${suffix}`}</Text>;
}

/** A small green dot that gently pulses: "this is counting right now". */
export function LiveDot({ color = '#1E9E4A', size = 10 }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0, duration: 100, useNativeDriver: NATIVE }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={{ width: size * 2.4, height: size * 2.4, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: color, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }] }} />
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}

/** Something that beats like a heart, slowly: for the logo. */
export function Beat({ children, every = 1600 }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 180, useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0.6, duration: 160, useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0, duration: 240, useNativeDriver: NATIVE }),
      Animated.delay(every),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, every]);
  return <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }}>{children}</Animated.View>;
}

/** A short "+250 ml" that floats up and fades each time `tick` changes. */
export function FloatUp({ tick, text, color }) {
  const [v] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!tick) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
  }, [tick, v]);
  return (
    <Animated.Text pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: 6, fontSize: 24, fontWeight: '800', color, opacity: v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [20, -50] }) }] }}>{text}</Animated.Text>
  );
}

export function Screen({ children, scroll = true, edges = ['top'] }) {
  const c = useTheme();
  const body = scroll
    ? <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    : <View style={[s.screen, { flex: 1 }]}>{children}</View>;
  return <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: c.bg }}>{body}</SafeAreaView>;
}

export function Title({ children, sub, right }) {
  const c = useTheme();
  return (
    <View style={{ marginBottom: 14, marginTop: 6 }}>
      <Text accessibilityRole="header" style={[s.title, { color: c.text }]}>{rich(t(children), 30)}</Text>
      {sub ? <Text style={{ color: c.dim, marginTop: 4, fontSize: 16, lineHeight: 22 }}>{rich(t(sub), 18)}</Text> : null}
      {right}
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
    <Enter style={[s.card, { backgroundColor: c.card }, style]}>
      {title ? (
        <View style={s.cardHead}>
          <Text accessibilityRole="header" style={[s.cardTitle, { color: c.text }]}>{rich(t(title), 22)}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </Enter>
  );
}
export function T({ children, dim, small, bold, color, style, numberOfLines }) {
  const c = useTheme();
  const size = small ? 14 : 17;
  const body = typeof children === 'string' ? rich(t(children), size * 1.2) : children;
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: color || (dim ? c.dim : c.text), fontSize: size, lineHeight: small ? 20 : 24, fontWeight: bold ? '600' : '400' }, style]}>
      {body}
    </Text>
  );
}
export function Row({ children, style, gap = 10 }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Btn({ title, onPress, kind = 'primary', small, disabled, style, icon }) {
  const c = useTheme();
  const bg = kind === 'primary' ? c.accent : kind === 'danger' ? c.danger : kind === 'good' ? c.ok : c.chip;
  const fg = kind === 'plain' ? c.text : '#fff';
  const glyph = { '✓': 'checkmark', '+': 'add' }[icon];
  return (
    <Press label={title} disabled={disabled} onPress={onPress} style={style}
      inner={[s.btn, small && s.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.4 : 1, flexDirection: 'row', gap: 6 }]}>
      {glyph ? <Glyph name={glyph} size={small ? 18 : 22} color={fg} /> : icon ? <Icon e={icon} size={small ? 18 : 22} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 15 : 17 }}>{title}</Text>
    </Press>
  );
}
export function Chip({ label, on, onPress }) {
  const c = useTheme();
  return (
    <Press label={label} state={{ selected: !!on }} onPress={onPress} inner={[s.chip, { backgroundColor: on ? c.accent : c.chip, flexDirection: 'row', alignItems: 'center' }]}>
      <Text style={{ color: on ? '#fff' : c.text, fontSize: 15, fontWeight: '600' }}>{rich(label, 18, on ? '#fff' : undefined)}</Text>
    </Press>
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
      {icon ? <IconBadge e={icon} size={44} /> : null}
      <View style={{ flex: 1 }}>
        <T bold>{title}</T>
        {sub ? <T small dim>{sub}</T> : null}
      </View>
    </>
  );
  // Only the text part is pressable, so buttons on the right are never inside another button.
  return (
    <View style={[s.item, { borderColor: c.line }]}>
      {onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 48, opacity: pressed ? 0.6 : 1 })}>{body}</Pressable> : body}
      {right}
    </View>
  );
}
export function Tile({ icon, title, sub, onPress }) {
  const c = useTheme();
  return (
    <Press label={title} onPress={onPress} style={{ flexBasis: '48%', flexGrow: 1 }} inner={[s.tile, { backgroundColor: c.card }]}>
      <View style={{ alignItems: 'flex-start' }}><IconBadge e={icon} size={54} /></View>
      <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', marginTop: 10 }}>{title}</Text>
      {sub ? <Text style={{ color: c.dim, fontSize: 14, marginTop: 2, lineHeight: 19 }}>{sub}</Text> : null}
    </Press>
  );
}
export function Collapse({ title = 'More details', children, open: start = false }) {
  const c = useTheme();
  const [open, setOpen] = useState(start);
  return (
    <View style={{ marginBottom: 12 }}>
      <Press label={title} state={{ expanded: open }} onPress={() => setOpen((o) => !o)} inner={[s.collapse, { backgroundColor: c.card }]}>
        <Text style={{ color: c.accent, fontSize: 17, fontWeight: '700' }}>{title}</Text>
        <Glyph name={open ? 'chevron-up' : 'chevron-down'} size={22} color={c.accent} />
      </Press>
      {open ? <Enter style={{ marginTop: 12 }}>{children}</Enter> : null}
    </View>
  );
}
export function Note({ children, tone = 'info', icon }) {
  const c = useTheme();
  const col = { info: c.accent, ok: c.ok, warn: c.warn, danger: c.danger }[tone] || c.accent;
  return (
    <Enter style={{ backgroundColor: col + '1F', borderRadius: 16, padding: 14, marginBottom: 12, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      {icon === '✓' ? <Glyph name="checkmark-circle" size={26} color={col} /> : icon ? <Icon e={icon} size={26} /> : null}
      <Text style={{ color: c.text, fontSize: 16, lineHeight: 23, flex: 1 }}>{rich(children, 20)}</Text>
    </Enter>
  );
}
export function Progress({ value, goal, color }) {
  const c = useTheme();
  const share = goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;
  const [w] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.timing(w, { toValue: share, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [share, w]);
  return (
    <View accessibilityRole="progressbar" style={{ height: 12, borderRadius: 6, backgroundColor: c.track, overflow: 'hidden' }}>
      <Animated.View style={{ width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), height: 12, borderRadius: 6, backgroundColor: color || c.accent }} />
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
      <Text style={{ color: col, fontSize: 14, fontWeight: '700' }}>{rich(t(text), 15)}</Text>
    </View>
  );
}
export function Empty({ children }) {
  return <T dim style={{ textAlign: 'center', paddingVertical: 20 }}>{children}</T>;
}

export function Ring({ value, goal, size = 160, stroke = 16, color, label, sub, count, suffix = '' }) {
  const c = useTheme();
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const share = goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;
  const [prog] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.timing(prog, { toValue: share, duration: 1000, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [share, prog]);
  const big = { color: c.text, fontSize: size / 5.5, fontWeight: '800' };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.track} strokeWidth={stroke} fill="none" />
        <Arc cx={size / 2} cy={size / 2} r={r} stroke={color || c.accent} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${len} ${len}`} strokeDashoffset={NATIVE ? prog.interpolate({ inputRange: [0, 1], outputRange: [len, 0] }) : len * (1 - share)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {count !== undefined ? <CountUp value={count} suffix={suffix} style={big} /> : <Text style={big}>{label}</Text>}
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
  tile: { minHeight: 150, borderRadius: 20, padding: 16, shadowColor: '#14213D', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  collapse: { minHeight: 58, borderRadius: 18, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
