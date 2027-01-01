import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useTheme, GlassBackground } from './kit';

/** A full page that slides up over the screen to show the details of one thing, with a Done button. */
export default function Detail({ open, title, onClose, children }) {
  const c = useTheme();
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <View style={{ flex: 1, backgroundColor: c.bg }}>
        <GlassBackground />
        <SafeAreaView style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, backgroundColor: 'transparent' }}>
            <View style={{ width: 84 }} />
            <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, textAlign: 'center', color: c.text, fontSize: 17, fontWeight: '700', letterSpacing: -0.3 }}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Done" onPress={onClose} hitSlop={8} style={({ pressed }) => ({ width: 84, alignItems: 'flex-end', opacity: pressed ? 0.5 : 1 })}>
              <View style={{ backgroundColor: c.soft, borderRadius: 18, paddingHorizontal: 16, minHeight: 36, justifyContent: 'center' }}>
                <Text style={{ color: c.accent, fontSize: 16, fontWeight: '700' }}>Done</Text>
              </View>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>{children}</ScrollView>
        </SafeAreaView>
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}
