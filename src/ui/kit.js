/**
 * The small set of building blocks every screen uses: big, clear, and gently animated.
 * Emoji in any text are shown as vector icons (see icons.js). The app is in English only.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Rect, Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { Icon, IconBadge, Glyph, rich } from './icons';
import { calm } from '../logic/calmTap';

const NATIVE = Platform.OS !== 'web';
const CHART_FONT = Platform.OS === 'web' ? 'system-ui, -apple-system, Inter, sans-serif' : undefined;
const IOS = { red: '#D62F2F', green: '#15803D' };   // fills for white text: both are 4.5:1 or better
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const Arc = NATIVE ? AnimatedCircle : Circle;                 // the web preview draws the ring without the sweep

// Calm colours, strong contrast: dark text on a light card, one blue for "do this", green for done.
const LIGHT = { bg: '#E4ECFF', grad: ['#E4ECFF', '#EEE6FF', '#FFE8F0'], card: 'rgba(255,255,255,0.74)', edge: 'rgba(255,255,255,0.92)', solid: '#FFFFFF', sheet: 'rgba(252,252,255,0.98)', glass: '#FFFFFF', text: '#14213D', dim: '#566079', line: 'rgba(90,100,140,0.15)', accent: '#0A64F0', accent2: '#6A4DF4', fill: '#0A64F0', soft: 'rgba(10,100,240,0.12)', water: '#0E8FD8', ok: '#15803D', warn: '#B86E00', danger: '#D62F2F', chip: 'rgba(110,125,170,0.14)', track: 'rgba(110,125,170,0.24)', shadow: '#3C3282' };
const DARK = { bg: '#0B1226', grad: ['#0B1226', '#1A1038', '#2A0F2C'], card: 'rgba(255,255,255,0.09)', edge: 'rgba(255,255,255,0.16)', solid: '#34304F', sheet: '#1B1632', glass: '#1C1634', text: '#F5F5F7', dim: '#B4B4C0', line: 'rgba(255,255,255,0.14)', accent: '#5AA2FF', accent2: '#6A4DF4', fill: '#2F6BEA', soft: 'rgba(90,162,255,0.18)', water: '#58C4FF', ok: '#47DB7C', warn: '#FFC247', danger: '#FF7A7A', chip: 'rgba(255,255,255,0.10)', track: 'rgba(255,255,255,0.18)', shadow: '#000000' };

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

/** True for people who switched animations off in the phone's accessibility settings. Asked once, so nothing has to wait for the answer. */
let stillPlease = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((x) => { stillPlease = !!x; }, () => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (x) => { stillPlease = !!x; });
export const reduceMotion = () => stillPlease;

/** Fades and slides its content up a little when it first appears. */
function Enter({ children, style, delay = 0 }) {
  const [v] = useState(() => new Animated.Value(reduceMotion() ? 1 : 0));
  useEffect(() => { if (!reduceMotion()) Animated.timing(v, { toValue: 1, duration: 340, delay, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start(); }, [v, delay]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>{children}</Animated.View>;
}

/** The soft touch: the button sinks a little while the finger is on it and floats back when let go. A finger that is only scrolling past does not set it off. */
function Press({ children, onPress, disabled, style, inner, label, role = 'button', state }) {
  const [v] = useState(() => new Animated.Value(0));
  const down = () => Animated.timing(v, { toValue: 1, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }).start();
  const up = () => Animated.spring(v, { toValue: 0, useNativeDriver: NATIVE, speed: 14, bounciness: 5 }).start();
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={label} accessibilityState={state} disabled={disabled} hitSlop={6} unstable_pressDelay={40} onPress={onPress} onPressIn={down} onPressOut={up} style={style}>
      <Animated.View style={[inner, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86], extrapolate: 'clamp' }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

const COUNT_MS = 420;
/** A number that rolls to its new value when it changes, in a few steps: redrawing text on every frame is what makes a phone stutter. */
export function CountUp({ value, style, suffix = '', format = fmtNum, fit = false }) {
  const target = Math.round(Number(value) || 0);
  const [shown, setShown] = useState(target);
  const last = useRef(target);
  useEffect(() => {
    const from = last.current;
    if (from === target) return undefined;
    const t0 = Date.now();
    const quick = reduceMotion() || Math.abs(target - from) < 10;     // a few steps while walking: just show them
    const step = () => {
      const p = quick ? 1 : Math.min(1, (Date.now() - t0) / COUNT_MS);
      last.current = Math.round(from + (target - from) * (1 - (1 - p) ** 3));
      setShown(last.current);
      if (p === 1) clearInterval(id);
    };
    const id = setInterval(step, quick ? 0 : 60);
    return () => clearInterval(id);
  }, [target]);
  return <Text style={style} {...(fit ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.5 } : {})}>{`${format(shown)}${suffix}`}</Text>;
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

/** Something that beats like a heart a few times and then rests: for the logo. (Beating for ever is restless and uses battery.) */
export function Beat({ children, every = 1600 }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 180, useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0, duration: 220, useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0.6, duration: 160, useNativeDriver: NATIVE }),
      Animated.timing(v, { toValue: 0, duration: 240, useNativeDriver: NATIVE }),
      Animated.delay(every),
    ]), { iterations: 3 });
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

/** Set by a Hub: the screens inside it share one page, so they skip their own scroll area and big title. */
export const NestedContext = React.createContext(false);
/** Set by the tab bar: how much room the floating tab bar takes at the bottom, so the last card is never hidden behind it. */
export const TabInsetContext = React.createContext(0);

/** The soft pastel page behind everything (Soft Glass): one gradient per screen, fixed while the cards scroll over it. */
export const GlassBackground = React.memo(function GlassBackground() {
  const c = useTheme();
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={`bg${id}`} x1="0.2" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor={c.grad[0]} /><Stop offset="0.55" stopColor={c.grad[1]} /><Stop offset="1" stopColor={c.grad[2]} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#bg${id})`} />
    </Svg>
  );
});

/**
 * A two-colour gradient that fills the view it sits in (the primary button). The view is measured and the drawing gets
 * its exact size in pixels: with "100%" the drawing could keep a stale, smaller size on some phones, so only part of the
 * button had the gradient and the rest showed the flat colour.
 */
const GradientFill = React.memo(function GradientFill({ from, to }) {
  const id = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const [box, setBox] = React.useState(null);
  const measure = React.useCallback((e) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((b) => (b && b.w === width && b.h === height ? b : { w: width, h: height }));
  }, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={measure}>
      {box && box.w > 0 && box.h > 0 ? (
        <Svg key={`${box.w}x${box.h}`} width={box.w} height={box.h} viewBox={`0 0 ${box.w} ${box.h}`}>
          <Defs><LinearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={from} /><Stop offset="1" stopColor={to} /></LinearGradient></Defs>
          <Rect x="0" y="0" width={box.w} height={box.h} fill={`url(#g${id})`} />
        </Svg>
      ) : null}
    </View>
  );
});

export function Screen({ children, scroll = true, edges = ['top'] }) {
  const c = useTheme();
  const nested = React.useContext(NestedContext);
  const inset = React.useContext(TabInsetContext);
  if (nested) return <View>{children}</View>;
  const pad = [s.screen, { paddingBottom: 48 + inset }];
  const body = scroll
    ? <ScrollView contentContainerStyle={pad} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="automatic">{children}</ScrollView>
    : <View style={[pad, { flex: 1 }]}>{children}</View>;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <GlassBackground />
      <SafeAreaView edges={edges} style={{ flex: 1 }}>
        {Platform.OS === 'ios' ? <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>{body}</KeyboardAvoidingView> : body}
      </SafeAreaView>
    </View>
  );
}

export function Title({ children, sub, right }) {
  const c = useTheme();
  const nested = React.useContext(NestedContext);
  if (nested) return sub || right ? <View style={{ marginBottom: 10 }}>{sub ? <Text style={{ color: c.dim, fontSize: 16, lineHeight: 22 }}>{rich(t(sub), 18)}</Text> : null}{right}</View> : null;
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
    <Enter style={[s.card, { backgroundColor: c.card, borderColor: c.edge, shadowColor: c.shadow }, style]}>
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

/** iOS buttons: filled rounded buttons, capsule-shaped small ones, and tinted blue for the quiet kind. */
/** A button. Two quick taps count as one, unless tapping again is the point (`repeat`, for the drink buttons). */
export function Btn({ title, onPress, kind = 'primary', small, disabled, style, icon, repeat }) {
  const c = useTheme();
  const filled = kind !== 'plain';
  const bg = kind === 'primary' ? c.accent : kind === 'danger' ? IOS.red : kind === 'good' ? IOS.green : c.soft;
  const fg = filled ? '#fff' : c.accent;
  const glyph = { '✓': 'checkmark', '+': 'add' }[icon];
  return (
    <Press label={title} disabled={disabled} onPress={() => { if (repeat || calm(title)) onPress?.(); }} style={style}
      inner={[s.btn, small && s.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.4 : 1, flexDirection: 'row', gap: 6, overflow: 'hidden' }, kind === 'primary' && s.btnGlow]}>
      {kind === 'primary' ? <GradientFill from={c.fill} to={c.accent2} /> : null}
      {glyph ? <Glyph name={glyph} size={small ? 18 : 22} color={fg} /> : icon ? <Icon e={icon} size={small ? 18 : 22} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: '600', fontSize: small ? 15 : 17 }}>{title}</Text>
    </Press>
  );
}
export function Chip({ label, on, onPress }) {
  const c = useTheme();
  return (
    <Press label={label} state={{ selected: !!on }} onPress={onPress} inner={[s.chip, { backgroundColor: on ? c.fill : c.soft, flexDirection: 'row', alignItems: 'center' }]}>
      <Text style={{ color: on ? '#fff' : c.accent, fontSize: 15, fontWeight: '600' }}>{rich(label, 18, on ? '#fff' : c.accent)}</Text>
    </Press>
  );
}
/** One choice out of a few: options [{ key, label }]. */
/** The iOS segmented control: a soft track with a white thumb that glides under the chosen option. */
function Segmented({ options, value, onChange }) {
  const c = useTheme();
  const [w, setW] = useState(0);
  const n = options.length;
  const idx = Math.max(0, options.findIndex((o) => o.key === value));
  const [x] = useState(() => new Animated.Value(idx));
  useEffect(() => { Animated.spring(x, { toValue: idx, useNativeDriver: NATIVE, speed: 24, bounciness: 5 }).start(); }, [idx, x]);
  const seg = w ? (w - 6) / n : 0;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[s.seg, { backgroundColor: c.chip }]}>
      {seg ? <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 3, bottom: 3, left: 3, width: seg, borderRadius: 19, backgroundColor: c.solid, shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2, transform: [{ translateX: x.interpolate({ inputRange: [0, Math.max(1, n - 1)], outputRange: [0, seg * Math.max(1, n - 1)] }) }] }} /> : null}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={String(o.key)} accessibilityRole="button" accessibilityLabel={String(o.label)} accessibilityState={{ selected: on }} onPress={() => onChange(o.key)} style={s.segItem}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: c.text, fontSize: 15, fontWeight: on ? '700' : '500' }}>{rich(String(o.label), 16)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Choice({ options, value, onChange }) {
  const short = options.length <= 4 && options.every((o) => String(o.label).length <= 12) && options.reduce((n, o) => n + String(o.label).length, 0) <= 30;
  if (short) return <Segmented options={options} value={value} onChange={onChange} />;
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
        style={[s.input, { color: c.text, backgroundColor: c.chip }, multiline && { minHeight: 90, textAlignVertical: 'top' }]} />
      {hint ? <Text style={{ color: c.dim, fontSize: 14, marginTop: 4 }}>{t(hint)}</Text> : null}
    </View>
  );
}

/** The iOS switch: a green pill with a white round knob that slides. Looks the same on every phone. */
export function IosSwitch({ value, onValueChange, label }) {
  const c = useTheme();
  const [x] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => { Animated.spring(x, { toValue: value ? 1 : 0, useNativeDriver: NATIVE, speed: 18, bounciness: 3 }).start(); }, [value, x]);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => onValueChange && onValueChange(!value)} hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}>
      <View style={{ width: 51, height: 31, borderRadius: 16, justifyContent: 'center', backgroundColor: c.track }}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 16, backgroundColor: IOS.green, opacity: x.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }]} />
        <Animated.View style={{ width: 27, height: 27, borderRadius: 14, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: 2 }, elevation: 3, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [2, 22] }) }] }} />
      </View>
    </Pressable>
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
      <IosSwitch value={!!value} onValueChange={onValueChange} label={t(label)} />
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
    <Press label={title} onPress={onPress} style={{ flexBasis: '48%', flexGrow: 1 }} inner={[s.tile, { backgroundColor: c.card, borderColor: c.edge, shadowColor: c.shadow }]}>
      <View style={{ alignItems: 'flex-start' }}><IconBadge e={icon} size={54} /></View>
      <Text style={{ color: c.text, fontSize: 17, fontWeight: '700', marginTop: 10 }}>{title}</Text>
      {sub ? <Text style={{ color: c.dim, fontSize: 14, marginTop: 2, lineHeight: 19 }}>{sub}</Text> : null}
    </Press>
  );
}
export function Collapse({ title = 'More details', children, open: start = false }) {
  const c = useTheme();
  const [open, setOpen] = useState(start);
  const [turn] = useState(() => new Animated.Value(start ? 1 : 0));
  const toggle = () => {
    // What is below glides down or up; the opened part fades itself in (Enter).
    if (!reduceMotion()) LayoutAnimation.configureNext({ duration: 260, update: { type: 'easeInEaseOut' }, delete: { type: 'easeInEaseOut', property: 'opacity', duration: 140 } });
    Animated.timing(turn, { toValue: open ? 0 : 1, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }).start();
    setOpen(!open);
  };
  return (
    <View style={{ marginBottom: 12 }}>
      <Press label={title} state={{ expanded: open }} onPress={toggle} inner={[s.collapse, { backgroundColor: c.card, borderColor: c.edge }]}>
        <Text style={{ color: c.accent, fontSize: 17, fontWeight: '700' }}>{title}</Text>
        <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}><Glyph name="chevron-down" size={22} color={c.accent} /></Animated.View>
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
  const [v] = useState(() => new Animated.Value(0));
  const [w, setW] = useState(0);
  const ready = w > 0;
  // The full-width bar slides in from the left under the track's rounded edge; its width never changes, so nothing around it moves.
  useEffect(() => { if (ready) Animated.timing(v, { toValue: share, duration: reduceMotion() ? 0 : 600, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start(); }, [share, v, ready]);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={{ height: 10, borderRadius: 5, backgroundColor: c.track, overflow: 'hidden' }}>
      {ready ? <Animated.View style={{ width: w, height: 10, borderRadius: 5, backgroundColor: color || c.accent, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-w, 0] }) }] }} /> : null}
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
    <View style={{ paddingHorizontal: 11, paddingVertical: 4, borderRadius: 14, backgroundColor: col + '1F' }}>
      <Text style={{ color: col, fontSize: 14, fontWeight: '700' }}>{rich(t(text), 15)}</Text>
    </View>
  );
}
/** Nothing here yet: a soft icon and one friendly sentence (`icon` is an emoji; `hint` says what to do next). */
export function Empty({ children, icon = '🌱', hint }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 22, paddingHorizontal: 12 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
        <Icon e={icon} size={30} />
      </View>
      <T dim style={{ textAlign: 'center' }}>{children}</T>
      {hint ? <T small dim style={{ textAlign: 'center', marginTop: 4 }}>{hint}</T> : null}
    </View>
  );
}

export function Ring({ value, goal, size = 160, stroke = 16, color, label, sub, count, suffix = '' }) {
  const c = useTheme();
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const share = goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;
  const [prog] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.timing(prog, { toValue: share, duration: reduceMotion() ? 0 : 600, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [share, prog]);
  const big = { color: c.text, fontSize: size / 5.5, fontWeight: '800' };
  // One spoken summary, so TalkBack does not read the counting-up number or the graphic piece by piece.
  const spoken = [label ? t(label) : '', `${Math.round(Number(count ?? value) || 0)}${suffix} ${t('of')} ${Math.round(Number(goal) || 0)}`, sub ? t(sub) : ''].filter(Boolean).join(', ');
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={spoken} accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.track} strokeWidth={stroke} fill="none" />
        <Arc cx={size / 2} cy={size / 2} r={r} stroke={color || c.accent} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${len} ${len}`} strokeDashoffset={NATIVE ? prog.interpolate({ inputRange: [0, 1], outputRange: [len, 0] }) : len * (1 - share)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {/* The words stay inside the ring: never wider than its hole, shrinking to fit a long value. */}
      <View style={{ width: size - stroke * 2 - 24, alignItems: 'center' }}>
        {count !== undefined ? <CountUp value={count} suffix={suffix} style={big} fit /> : <Text style={[big, { fontSize: Math.min(big.fontSize, (size - stroke * 2 - 24) / (Math.max(1, String(label || '').length) * 0.58)) }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{label}</Text>}
        {sub ? <Text style={{ color: c.dim, fontSize: 14, textAlign: 'center' }} numberOfLines={2}>{t(sub)}</Text> : null}
      </View>
    </View>
  );
}
/** A bar chart: values with labels; bars at or over `goal` are drawn in the full colour. */
export function Bars({ values, labels = [], goal = 0, height = 130, color, selected = null, onSelect }) {
  const c = useTheme();
  const [w, setW] = React.useState(0);
  const max = Math.max(goal || 0, ...values, 1);
  const n = values.length || 1;
  const gap = n > 14 ? 2 : 6;
  const bw = Math.max(2, (w - gap * (n - 1)) / n);
  const chartH = height - 20;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${t('Bar chart')}: ${values.length} ${t('values')}, ${t('highest')} ${Math.round(Math.max(0, ...values))}${values.length ? `, ${t('latest')} ${Math.round(Number(values[values.length - 1]) || 0)}` : ''}${goal ? `, ${t('goal')} ${Math.round(goal)}` : ''}`} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          {goal > 0 ? <Rect x={0} y={chartH - (goal / max) * chartH} width={w} height={1.5} fill={c.dim} opacity={0.6} /> : null}
          {values.map((v, i) => <Rect key={`bg${i}`} x={i * (bw + gap)} y={0} width={bw} height={chartH} rx={Math.min(8, bw / 2)} fill={c.track} opacity={n > 14 ? 0.18 : n > 8 ? 0.28 : 0.45} />)}
          {values.map((v, i) => {
            const h = v > 0 ? Math.max(3, (v / max) * chartH) : 0;
            return <Rect key={i} x={i * (bw + gap)} y={chartH - h} width={bw} height={h} rx={Math.min(8, bw / 2)} fill={color || c.accent} opacity={selected != null ? (i === selected ? 1 : 0.4) : goal > 0 && v < goal ? 0.45 : 1} />;
          })}
          {onSelect ? values.map((v, i) => <Rect key={`t${i}`} x={i * (bw + gap) - gap / 2} y={0} width={bw + gap} height={height} fill="#000" opacity={0.001} onPress={() => onSelect(i)} />) : null}
          {labels.map((l, i) => (l ? <SvgText key={`l${i}`} x={Math.min(w - 2, Math.max(2, i * (bw + gap) + bw / 2))} y={height - 3} fontSize={12} fontFamily={CHART_FONT} fill={c.dim} textAnchor={i * (bw + gap) + bw / 2 < 24 ? 'start' : i * (bw + gap) + bw / 2 > w - 24 ? 'end' : 'middle'}>{String(l)}</SvgText> : null))}
        </Svg>
      ) : null}
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { padding: 18, paddingBottom: 48 },
  title: { fontSize: 34, fontWeight: '800', letterSpacing: -0.6 },
  card: { borderRadius: 30, padding: 20, marginBottom: 16, borderWidth: 1, shadowOpacity: 0.14, shadowRadius: 30, shadowOffset: { width: 0, height: 12 } },   // no elevation: a translucent card with an Android shadow looks dirty; the bright edge does the lifting
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  cardTitle: { fontSize: 21, fontWeight: '700', flexShrink: 1, letterSpacing: -0.3 },
  btn: { minHeight: 54, paddingVertical: 12, paddingHorizontal: 22, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { minHeight: 44, paddingVertical: 8, paddingHorizontal: 18, borderRadius: 22 },
  chip: { minHeight: 44, paddingVertical: 9, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' },
  seg: { flexDirection: 'row', borderRadius: 22, padding: 3, marginBottom: 14 },
  segItem: { flex: 1, minHeight: 40, borderRadius: 19, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  input: { borderWidth: 0, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, fontSize: 17, minHeight: 54 },
  toggle: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, minHeight: 60, borderBottomWidth: StyleSheet.hairlineWidth },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth },
  tile: { minHeight: 150, borderRadius: 28, padding: 18, borderWidth: 1, shadowOpacity: 0.12, shadowRadius: 26, shadowOffset: { width: 0, height: 10 } },
  btnGlow: { elevation: 5, shadowColor: '#5B4BEA', shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  collapse: { minHeight: 58, borderRadius: 24, borderWidth: 1, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
