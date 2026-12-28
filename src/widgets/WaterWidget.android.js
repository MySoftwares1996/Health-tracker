import { Box, Column, Text, LinearProgressIndicator } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, paddingAll, height } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

const WaterWidget = (props, environment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const n = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const left = Math.max(0, props.waterGoal - props.water);
  return (
    <Box modifiers={[fillMaxSize(), background(dark ? '#1C1C1E' : '#FFFFFF'), cornerRadius(24), paddingAll(14)]}>
      <Column verticalArrangement="spaceEvenly" modifiers={[fillMaxSize()]}>
        <Text style={{ fontSize: 13, color: dark ? '#A1A1A6' : '#6C6C70' }}>💧 Water today</Text>
        <Text style={{ fontSize: 26, fontWeight: 'bold', color: dark ? '#F2F2F7' : '#1C1C1E' }}>{`${n(props.water)} ml`}</Text>
        <LinearProgressIndicator progress={props.waterPct} color="#32ADE6" trackColor={dark ? '#3A3A3C' : '#E5E5EA'} modifiers={[fillMaxWidth(), height(6)]} />
        <Text style={{ fontSize: 13, color: dark ? '#A1A1A6' : '#6C6C70' }}>{left ? `${n(left)} ml to go` : 'Goal reached 🎉'}</Text>
      </Column>
    </Box>
  );
};

export default createWidget('WaterWidget', WaterWidget, { water: 0, waterGoal: 2000, waterPct: 0, glassMl: 250 });
