import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from './kit';
import { Glyph } from './icons';

/** A full page that slides up over the screen to show the details of one thing, with a Done button. */
export default function Detail({ open, title, onClose, children }) {
  const c = useTheme();
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: c.card }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Done" onPress={onClose} hitSlop={8} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', padding: 8, opacity: pressed ? 0.5 : 1 })}>
              <Glyph name="chevron-down" size={24} color={c.accent} />
              <Text style={{ color: c.accent, fontSize: 17, fontWeight: '600', marginLeft: 2 }}>Done</Text>
            </Pressable>
            <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, textAlign: 'center', color: c.text, fontSize: 17, fontWeight: '700', marginRight: 70 }}>{title}</Text>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>{children}</ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}
