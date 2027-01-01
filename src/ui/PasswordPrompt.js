import React, { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useTheme } from './kit';

/**
 * A password box that works on every phone (Alert.prompt is iOS only).
 * const { ask, element } = usePasswordPrompt();  render {element};  const pw = await ask({ title, message, confirm: true });  -> text, or null when cancelled.
 * With confirm: true the password is typed twice and must match, and must be at least MIN characters.
 */
export const MIN_PASSWORD = 6;
export function usePasswordPrompt() {
  const [state, setState] = useState(null);       // { title, message, confirm, okText }
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [problem, setProblem] = useState('');
  const [show, setShow] = useState(false);
  const resolver = useRef(null);

  const ask = useCallback((opts) => new Promise((resolve) => {
    resolver.current = resolve;
    setPw(''); setAgain(''); setProblem(''); setShow(false);
    setState(opts);
  }), []);

  const close = (value) => { const r = resolver.current; resolver.current = null; setState(null); setPw(''); setAgain(''); if (r) r(value); };
  const submit = () => {
    if (!pw) { setProblem('Type the password.'); return; }
    if (state?.confirm) {
      if (pw.length < MIN_PASSWORD) { setProblem(`Use at least ${MIN_PASSWORD} characters.`); return; }
      if (pw !== again) { setProblem('The two passwords are not the same.'); return; }
    }
    close(pw);
  };

  return { ask, element: <PasswordBox state={state} pw={pw} setPw={setPw} again={again} setAgain={setAgain} problem={problem} setProblem={setProblem} show={show} setShow={setShow} close={close} submit={submit} /> };
}

/** The box itself (a top-level component, so typing never remounts it and the keyboard stays). */
function PasswordBox({ state, pw, setPw, again, setAgain, problem, setProblem, show, setShow, close, submit }) {
  const c = useTheme();
  const input = { color: c.text, borderColor: c.line, backgroundColor: c.bg, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, minHeight: 50, fontSize: 17, marginTop: 10 };
  return (
    <Modal visible={!!state} transparent animationType="fade" onRequestClose={() => close(null)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 22 }}>
        <View style={{ backgroundColor: c.sheet, borderRadius: 28, borderWidth: 1, borderColor: c.edge, padding: 22 }}>
          <Text accessibilityRole="header" style={{ color: c.text, fontSize: 20, fontWeight: '700' }}>{state?.title}</Text>
          {state?.message ? <Text style={{ color: c.dim, fontSize: 15, marginTop: 6, lineHeight: 21 }}>{state.message}</Text> : null}
          <TextInput accessibilityLabel="Password" value={pw} onChangeText={(v) => { setPw(v); setProblem(''); }} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} autoFocus
            placeholder="Password" placeholderTextColor={c.dim} style={input} returnKeyType={state?.confirm ? 'next' : 'done'} onSubmitEditing={state?.confirm ? undefined : submit} />
          {state?.confirm ? (
            <TextInput accessibilityLabel="Password again" value={again} onChangeText={(v) => { setAgain(v); setProblem(''); }} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false}
              placeholder="Password again" placeholderTextColor={c.dim} style={input} returnKeyType="done" onSubmitEditing={submit} />
          ) : null}
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: show }} accessibilityLabel="Show the password" onPress={() => setShow(!show)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: c.accent, fontSize: 15, fontWeight: '600' }}>{show ? 'Hide the password' : 'Show the password'}</Text>
          </Pressable>
          {problem ? <Text accessibilityLiveRegion="polite" style={{ color: c.danger, fontSize: 14, marginBottom: 6 }}>{problem}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <Pressable accessibilityRole="button" onPress={() => close(null)} style={{ flex: 1, minHeight: 50, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: c.accent, fontSize: 17, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={submit} style={{ flex: 1, minHeight: 50, borderRadius: 14, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 17, fontWeight: '600' }}>{state?.okText || 'OK'}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
