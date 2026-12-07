import React, { useState } from 'react';
import { View } from 'react-native';
import { useStore } from '../../state/store';
import { useSteps } from '../../services/steps';
import { Screen, Title, Card, T, Row, Btn, Ring, Stat, Bars, Choice, Field, Toggle, Collapse, Note, LiveDot, useTheme, fmtNum, t, tf } from '../../ui/kit';
import { stepSeries, stepsToKm, stepsToKcal, setDaySteps } from '../../logic/stepAlgo';
import { goalGrid } from '../../logic/stepPaceCore';
import { goalDaysThisWeek } from '../../logic/stepMilestoneCore';
import { todayKey } from '../../logic/storeCore';
import { recommendGoals } from '../../logic/dailyGoals';

const PERIODS = [{ key: 'week', label: 'Week' }, { key: 'month', label: 'Month' }, { key: 'year', label: 'Year' }];
const SOURCE = { system: "Same number as your phone's step counter", sensor: 'Counted by your phone sensor', motion: 'Counted by the motion sensor', off: 'Step counting is turned off', unavailable: 'This phone cannot count steps', denied: 'Allow "Physical activity" for this app in the phone settings', starting: 'Starting…' };

export default function Steps() {
  const { db, update } = useStore();
  const c = useTheme();
  const steps = useSteps();
  const [period, setPeriod] = useState('week');
  const [goalText, setGoalText] = useState('');
  const [fix, setFix] = useState('');
  const now = new Date();
  const day = todayKey(now);
  const st = db.steps;
  const series = stepSeries(st.daily, period, now, steps.live);
  const hours = Array.from({ length: 24 }, (_, h) => Number(st.hourly?.[day]?.[h]) || 0);
  const grid = goalGrid({ ...st.daily, [day]: steps.today }, steps.goal, day);
  const week = goalDaysThisWeek(st.daily, steps.goal, day, steps.today);
  const rec = recommendGoals(db, now).steps;
  const toGo = Math.max(0, steps.goal - steps.today);
  const setSteps = (patch) => update((d) => ({ ...d, steps: { ...d.steps, ...patch } }));

  return (
    <Screen>
      <Title sub={SOURCE[steps.source] || ''}>Steps</Title>
      {steps.source === 'system' || steps.source === 'sensor' || steps.source === 'motion' ? (
        <Row gap={2} style={{ marginTop: -8, marginBottom: 10 }}><LiveDot /><T bold color={c.ok}>Counting live</T></Row>
      ) : null}

      {steps.system === 'ask' || steps.system === 'missing' ? (
        <Note icon="📲" tone="warn">{steps.system === 'missing' ? 'Install or update "Health Connect" from the Play Store to show the same steps as your phone.' : 'Allow this app to read your phone step count, so both numbers are the same.'}</Note>
      ) : null}
      {steps.system === 'ask' ? <Btn title="Use my phone's step count" onPress={steps.reconnect} style={{ marginBottom: 14 }} /> : null}

      <Card>
        <View style={{ alignItems: 'center' }}>
          <Ring size={220} stroke={20} value={steps.today} goal={steps.goal} count={steps.today} sub="steps today" />
          <T bold style={{ fontSize: 19, marginTop: 14, textAlign: 'center' }}>{toGo ? tf('{n} more steps to reach your goal of {goal}', { n: fmtNum(toGo), goal: fmtNum(steps.goal) }) : tf('You reached your goal of {goal}! 🎉', { goal: fmtNum(steps.goal) })}</T>
        </View>
        <Row style={{ marginTop: 18 }}>
          <Stat label="Distance (km)" value={stepsToKm(steps.today, st.heightCm).toFixed(1)} />
          <Stat label="Calories" value={fmtNum(stepsToKcal(steps.today, st.weightKg))} />
          <Stat label="Goal days this week" value={`${week}/7`} />
        </Row>
      </Card>

      <Card title="How you did">
        <Choice options={PERIODS} value={period === '10d' ? 'week' : period} onChange={setPeriod} />
        <Bars values={series.pts} labels={series.labels} goal={period === 'year' ? 0 : steps.goal} />
        <Row style={{ marginTop: 12 }}>
          <Stat label="Average a day" value={fmtNum(series.avg)} />
          <Stat label="Best day" value={fmtNum(series.best)} />
        </Row>
      </Card>

      <Collapse title="More details">
        <Card title="Today, hour by hour">
          <Bars values={hours} labels={hours.map((_, h) => (h % 6 === 0 ? String(h) : ''))} height={100} />
        </Card>
        <Card title="Your daily goal">
          <Toggle label="Choose my goal for me" value={st.autoGoal !== false} onValueChange={(v) => setSteps({ autoGoal: v })}
            hint={rec ? `${fmtNum(rec.goal)} ${t('steps')}` : 'Add your age in "About me" and the app will suggest a goal.'} />
          <T bold style={{ marginTop: 12, marginBottom: 6 }}>Set my own goal</T>
          <Row>
            <View style={{ flex: 1 }}><Field placeholder={String(steps.goal)} value={goalText} onChangeText={setGoalText} keyboardType="number-pad" /></View>
            <Btn title="Save" disabled={!(Number(goalText) >= 500)} onPress={() => { setSteps({ goal: Math.round(Number(goalText)), autoGoal: false }); setGoalText(''); }} style={{ marginBottom: 14 }} />
          </Row>
        </Card>
        <Card title="Wrong number today?">
          <T dim small style={{ marginBottom: 8 }}>Type the right number of steps and save.</T>
          <Row>
            <View style={{ flex: 1 }}><Field placeholder={String(steps.today)} value={fix} onChangeText={setFix} keyboardType="number-pad" /></View>
            <Btn kind="plain" title="Save" disabled={fix === ''} onPress={() => { update((d) => ({ ...d, steps: setDaySteps(d.steps, day, fix) })); setFix(''); }} style={{ marginBottom: 14 }} />
          </Row>
        </Card>
        <T dim small style={{ textAlign: 'center', color: c.dim }}>{`${grid.goalDays} ${t('days you reached your goal')} · ${t('best run')} ${grid.best} ${t('days')}`}</T>
      </Collapse>
    </Screen>
  );
}
