import React, { useState } from 'react';
import { View } from 'react-native';
import { useStore } from '../../state/store';
import { useSteps } from '../../services/steps';
import { Screen, Title, Card, T, Row, Btn, Ring, Stat, Bars, Choice, Field, Toggle, useTheme, fmtNum, t } from '../../ui/kit';
import { stepSeries, stepsToKm, stepsToKcal, setDaySteps } from '../../logic/stepAlgo';
import { goalGrid } from '../../logic/stepPaceCore';
import { goalDaysThisWeek } from '../../logic/stepMilestoneCore';
import { todayKey, monthLabel } from '../../logic/storeCore';
import { recommendGoals } from '../../logic/dailyGoals';

const PERIODS = [{ key: 'week', label: '7 days' }, { key: '10d', label: '10 days' }, { key: 'month', label: '30 days' }, { key: 'year', label: '12 months' }];
const SOURCE = { system: "Same count as your phone's step counter", sensor: 'Counting with the phone step sensor', motion: 'Counting with the motion sensor', off: 'Step counting is off', unavailable: 'This device has no step sensor', denied: 'Allow "Physical activity" for this app in the phone settings to count steps', starting: 'Starting…' };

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
  const LEVEL = [c.track, c.accent + '55', c.accent + '99', c.accent];

  const setSteps = (patch) => update((d) => ({ ...d, steps: { ...d.steps, ...patch } }));

  return (
    <Screen>
      <Title sub={SOURCE[steps.source] || ''}>Steps</Title>
      {steps.system === 'ask' || steps.system === 'missing' ? (
        <Card>
          <T>{steps.system === 'missing' ? t('Install or update Health Connect from the Play Store to use the phone step count.') : t('Allow the app to read your phone step count so both numbers are the same.')}</T>
          {steps.system === 'ask' ? <Btn title="Use the phone step count" onPress={steps.reconnect} style={{ marginTop: 8, alignSelf: 'flex-start' }} /> : null}
        </Card>
      ) : null}
      <Card>
        <View style={{ alignItems: 'center', marginBottom: 12 }}>
          <Ring size={190} value={steps.today} goal={steps.goal} label={fmtNum(steps.today)} sub={`${t('of')} ${fmtNum(steps.goal)}`} />
        </View>
        <Row>
          <Stat label="km" value={stepsToKm(steps.today, st.heightCm).toFixed(2)} />
          <Stat label="kcal" value={fmtNum(stepsToKcal(steps.today, st.weightKg))} />
          <Stat label="Goal days this week" value={`${week}/7`} />
          <Stat label="Streak" value={String(grid.streak)} />
        </Row>
      </Card>

      <Card title={series.title}>
        <Choice options={PERIODS} value={period} onChange={setPeriod} />
        <Bars values={series.pts} labels={series.labels} goal={period === 'year' ? 0 : steps.goal} />
        <Row style={{ marginTop: 8 }}>
          <Stat label="Average a day" value={fmtNum(series.avg)} />
          <Stat label="Best" value={fmtNum(series.best)} />
          <Stat label="Total" value={fmtNum(series.total)} />
        </Row>
      </Card>

      <Card title="Today by hour">
        <Bars values={hours} labels={hours.map((_, h) => (h % 6 === 0 ? String(h) : ''))} height={90} />
      </Card>

      <Card title="Six months of goals">
        <Row gap={3} style={{ alignItems: 'flex-start' }}>
          {grid.cols.map((col, i) => (
            <View key={i} style={{ gap: 3 }}>
              {col.map((lv, r) => <View key={r} style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: lv < 0 ? 'transparent' : LEVEL[lv] }} />)}
            </View>
          ))}
        </Row>
        <T dim small style={{ marginTop: 8 }}>
          {`${grid.goalDays} ${t('goal days')} · ${t('best run')} ${grid.best}${grid.bestMonth ? ` · ${t('best month')} ${monthLabel(grid.bestMonth.key)}` : ''}`}
        </T>
      </Card>

      <Card title="Goal">
        <Toggle label="Auto goal from my profile" value={st.autoGoal !== false} onValueChange={(v) => setSteps({ autoGoal: v })}
          hint={rec ? `${fmtNum(rec.goal)}: ${rec.why.join('; ')}` : 'Add your date of birth in Profile for a recommended goal.'} />
        <Row style={{ marginTop: 10 }}>
          <View style={{ flex: 1 }}><Field placeholder={String(steps.goal)} value={goalText} onChangeText={setGoalText} keyboardType="number-pad" /></View>
          <Btn title="Set goal" disabled={!(Number(goalText) >= 500)} onPress={() => { setSteps({ goal: Math.round(Number(goalText)), autoGoal: false }); setGoalText(''); }} style={{ marginBottom: 10 }} />
        </Row>
      </Card>

      <Card title="Correct today's count">
        <Row>
          <View style={{ flex: 1 }}><Field placeholder={String(steps.today)} value={fix} onChangeText={setFix} keyboardType="number-pad" /></View>
          <Btn kind="plain" title="Save" disabled={fix === ''} onPress={() => { update((d) => ({ ...d, steps: setDaySteps(d.steps, day, fix) })); setFix(''); }} style={{ marginBottom: 10 }} />
        </Row>
        <Toggle label="Count my steps" value={db.settings?.countSteps !== false} onValueChange={(v) => update((d) => ({ ...d, settings: { ...d.settings, countSteps: v } }))} />
      </Card>
    </Screen>
  );
}
