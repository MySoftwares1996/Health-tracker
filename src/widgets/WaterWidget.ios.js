import { ProgressView, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, padding } from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';
import { PlatformColor } from 'react-native';

const WaterWidget = (props) => {
  'widget';
  const n = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const left = Math.max(0, props.waterGoal - props.water);
  return (
    <VStack spacing={6} modifiers={[padding({ all: 4 }), containerBackground(PlatformColor('systemBackground'), 'widget')]}>
      <Text modifiers={[font({ size: 13 }), foregroundStyle(PlatformColor('secondaryLabel'))]}>💧 Water today</Text>
      <Text modifiers={[font({ size: 26, weight: 'bold' })]}>{`${n(props.water)} ml`}</Text>
      <ProgressView value={props.waterPct} />
      <Text modifiers={[font({ size: 13 }), foregroundStyle(PlatformColor('secondaryLabel'))]}>{left ? `${n(left)} ml to go` : 'Goal reached 🎉'}</Text>
    </VStack>
  );
};

export default createWidget('WaterWidget', WaterWidget, { water: 0, waterGoal: 2000, waterPct: 0, glassMl: 250 });
