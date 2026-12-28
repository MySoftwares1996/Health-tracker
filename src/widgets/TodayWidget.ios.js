import { HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, padding } from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';
import { PlatformColor } from 'react-native';

const TodayWidget = (props, environment) => {
  'widget';
  const n = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const meds = !props.hasMedicines ? '' : props.due ? `💊 ${props.due} to take` : '💊 All taken ✓';
  const small = environment.widgetFamily === 'systemSmall';
  return (
    <VStack spacing={8} modifiers={[padding({ all: 4 }), containerBackground(PlatformColor('systemBackground'), 'widget')]}>
      <VStack spacing={2}>
        <HStack>
          <Text modifiers={[font({ size: 13 }), foregroundStyle(PlatformColor('secondaryLabel'))]}>👣 Steps</Text>
          <Spacer />
          {small ? null : <Text modifiers={[font({ size: 13 }), foregroundStyle(PlatformColor('secondaryLabel'))]}>{`of ${n(props.stepsGoal)}`}</Text>}
        </HStack>
        <Text modifiers={[font({ size: 24, weight: 'bold' })]}>{n(props.steps)}</Text>
        <ProgressView value={props.stepsPct} />
      </VStack>
      <VStack spacing={2}>
        <HStack>
          <Text modifiers={[font({ size: 13 }), foregroundStyle(PlatformColor('secondaryLabel'))]}>💧 Water</Text>
          <Spacer />
          {small ? null : <Text modifiers={[font({ size: 13 }), foregroundStyle(PlatformColor('secondaryLabel'))]}>{`of ${n(props.waterGoal)} ml`}</Text>}
        </HStack>
        <Text modifiers={[font({ size: 24, weight: 'bold' })]}>{`${n(props.water)} ml`}</Text>
        <ProgressView value={props.waterPct} />
      </VStack>
      {meds && !small ? <Text modifiers={[font({ size: 14 })]}>{meds}</Text> : null}
    </VStack>
  );
};

export default createWidget('TodayWidget', TodayWidget, {
  steps: 0, stepsGoal: 7000, stepsPct: 0, water: 0, waterGoal: 2000, waterPct: 0, glassMl: 250, hasMedicines: false, due: 0, nextDose: '', day: '',
});
