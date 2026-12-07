import React from 'react';
import { Image } from 'react-native';

/** The app logo (the same heart-and-pulse mark as the app icon), as a rounded square. */
export default function Logo({ size = 44, style }) {
  return <Image source={require('../../assets/icon.png')} accessibilityLabel="Health Tracker" style={[{ width: size, height: size, borderRadius: size * 0.22 }, style]} />;
}
