import { Box, Column, Row, Text, LinearProgressIndicator } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, paddingAll, height } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

// Everything the layout needs is declared inside it: the widget runs in its own runtime and sees no module scope.
const TodayWidget = (props, environment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const text = dark ? '#F2F2F7' : '#1C1C1E';
  const dim = dark ? '#A1A1A6' : '#6C6C70';
  const track = dark ? '#3A3A3C' : '#E5E5EA';
  const n = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const meds = !props.hasMedicines ? '' : props.due ? `💊 ${props.due} to take` : '💊 All taken ✓';
  return (
    <Box modifiers={[fillMaxSize(), background(dark ? '#1C1C1E' : '#FFFFFF'), cornerRadius(24), paddingAll(14)]}>
      <Column verticalArrangement="spaceEvenly" modifiers={[fillMaxSize()]}>
        <Column modifiers={[fillMaxWidth()]}>
          <Row modifiers={[fillMaxWidth()]} horizontalArrangement="spaceBetween">
            <Text style={{ fontSize: 13, color: dim }}>👣 Steps</Text>
            <Text style={{ fontSize: 13, color: dim }}>{`of ${n(props.stepsGoal)}`}</Text>
          </Row>
          <Text style={{ fontSize: 24, fontWeight: 'bold', color: text }}>{n(props.steps)}</Text>
          <LinearProgressIndicator progress={props.stepsPct} color="#0A84FF" trackColor={track} modifiers={[fillMaxWidth(), height(6)]} />
        </Column>
        <Column modifiers={[fillMaxWidth()]}>
          <Row modifiers={[fillMaxWidth()]} horizontalArrangement="spaceBetween">
            <Text style={{ fontSize: 13, color: dim }}>💧 Water</Text>
            <Text style={{ fontSize: 13, color: dim }}>{`of ${n(props.waterGoal)} ml`}</Text>
          </Row>
          <Text style={{ fontSize: 24, fontWeight: 'bold', color: text }}>{`${n(props.water)} ml`}</Text>
          <LinearProgressIndicator progress={props.waterPct} color="#32ADE6" trackColor={track} modifiers={[fillMaxWidth(), height(6)]} />
        </Column>
        {meds ? <Text style={{ fontSize: 14, color: text }}>{meds}</Text> : null}
      </Column>
    </Box>
  );
};

export default createWidget('TodayWidget', TodayWidget, {
  steps: 0, stepsGoal: 7000, stepsPct: 0, water: 0, waterGoal: 2000, waterPct: 0, glassMl: 250, hasMedicines: false, due: 0, nextDose: '', day: '',
});
