/**
 * The grouped list look of the Settings screen (like the phone's own settings): small headings, rounded groups,
 * one row per setting with its value on the right. A setting with several choices opens a sheet instead of a long row of buttons.
 */
import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { IosSwitch, useTheme } from './kit';
import { Icon, Glyph, colorOf } from './icons';

/** A heading, a rounded group and an optional note under it. Children are separated by thin lines. */
export function Group({ title, footer, children }) {
  const c = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ marginBottom: 22 }}>
      {title ? <Text accessibilityRole="header" style={{ color: c.dim, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', marginLeft: 16, marginBottom: 8 }}>{title}</Text> : null}
      <View style={{ backgroundColor: c.card, borderRadius: 18, overflow: 'hidden' }}>
        {rows.map((r, i) => (
          <View key={r.key || i}>
            {i > 0 ? <View style={{ height: 1, backgroundColor: c.line, marginLeft: 62 }} /> : null}
            {r}
          </View>
        ))}
      </View>
      {footer ? <Text style={{ color: c.dim, fontSize: 14, lineHeight: 20, marginTop: 8, marginHorizontal: 16 }}>{footer}</Text> : null}
    </View>
  );
}

export const Divider = () => { const c = useTheme(); return <View style={{ height: 1, backgroundColor: c.line, marginLeft: 62 }} />; };

/** The small coloured square with a white icon. */
export function Badge({ icon, size = 34 }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: colorOf(icon), alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
      <Icon e={icon} size={size * 0.58} color="#fff" />
    </View>
  );
}

/** One row: icon, title (and a small line), then a value, a switch or an arrow. */
export function SettingRow({ icon, title, sub, value, onPress, right, chevron = !!onPress, disabled, tone }) {
  const c = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 10, paddingHorizontal: 14 }}>
      {icon ? <Badge icon={icon} /> : null}
      <View style={{ flex: 1, paddingRight: 8 }}>
        <Text style={{ color: tone === 'danger' ? c.danger : c.text, fontSize: 17, flexShrink: 1 }}>{title}</Text>
        {sub ? <Text style={{ color: c.dim, fontSize: 14, marginTop: 1 }}>{sub}</Text> : null}
      </View>
      {value != null ? <Text style={{ color: c.dim, fontSize: 17, marginRight: chevron ? 4 : 0, maxWidth: sub ? '34%' : '45%', flexShrink: 0 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{value}</Text> : null}
      {right}
      {chevron ? <Glyph name="chevron-forward" size={18} color={c.dim} /> : null}
    </View>
  );
  if (!onPress) return body;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}${value != null ? `, ${value}` : ''}`} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ opacity: disabled ? 0.45 : pressed ? 0.55 : 1 })}>{body}</Pressable>;
}

/** A row with an on/off switch. */
export function SwitchRow({ icon, title, sub, value, onChange }) {
  return <SettingRow icon={icon} title={title} sub={sub} chevron={false} right={<IosSwitch value={!!value} onValueChange={onChange} label={title} />} />;
}

/** A bottom sheet listing the choices, with a tick on the chosen one. options: [{ key, label, sub }]. */
export function OptionSheet({ open, title, options, value, onSelect, onClose }) {
  const c = useTheme();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={onClose} />
      <View style={{ backgroundColor: c.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 16, paddingBottom: 26, maxHeight: '75%' }}>
        <Text style={{ color: c.text, fontSize: 19, fontWeight: '700', textAlign: 'center', marginBottom: 6 }}>{title}</Text>
        <ScrollView>
          {options.map((o, i) => {
            const on = o.key === value;
            return (
              <Pressable key={String(o.key)} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { onSelect(o.key); onClose(); }}
                style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1, borderTopWidth: i ? 1 : 0, borderTopColor: c.line, minHeight: 54, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center' })}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 17, fontWeight: on ? '700' : '400' }}>{o.label}</Text>
                  {o.sub ? <Text style={{ color: c.dim, fontSize: 14 }}>{o.sub}</Text> : null}
                </View>
                {on ? <Glyph name="checkmark" size={22} color={c.accent} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** A row that shows the chosen value and opens the sheet with the choices. */
export function PickRow({ icon, title, value, display, options, onSelect, sheetTitle }) {
  const [open, setOpen] = React.useState(false);
  const shown = display != null ? display : (options.find((o) => o.key === value)?.label ?? '');
  return (
    <>
      <SettingRow icon={icon} title={title} value={shown} onPress={() => setOpen(true)} />
      <OptionSheet open={open} title={sheetTitle || title} options={options} value={value} onSelect={onSelect} onClose={() => setOpen(false)} />
    </>
  );
}
