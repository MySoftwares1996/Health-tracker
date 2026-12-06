import React from 'react';
import { useStore } from '../state/store';
import { useSteps } from '../services/steps';
import { Screen, Card, T, Row, Stat, Bars, useTheme, fmtNum, t } from '../ui/kit';
import { healthDashboard } from '../logic/healthDashboard';

function Habit({ title, d, unit, color }) {
  const pct = d.change;
  return (
    <Card title={title} right={pct != null ? <T small color={pct >= 0 ? '#34C759' : '#FF9F0A'}>{`${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}% ${t('vs last week')}`}</T> : null}>
      <Bars values={d.weeks.map((w) => w.avg)} labels={d.weeks.map((w, i) => (i % 3 === 0 ? w.label : ''))} goal={d.goal} color={color} />
      <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <Stat label={`${t('This week')} (${t('avg')})`} value={`${fmtNum(d.thisWeek?.avg)}${unit}`} />
        <Stat label="30-day average" value={`${fmtNum(d.avg30)}${unit}`} />
        <Stat label="Streak" value={`${d.current}`} />
        <Stat label="Longest" value={`${d.longest}`} />
      </Row>
      {d.best ? <T dim small style={{ marginTop: 6 }}>{`${t('Best week')}: ${d.best.label} · ${fmtNum(d.best.avg)}${unit} ${t('a day')}`}</T> : null}
    </Card>
  );
}

export default function Dashboard() {
  const { db } = useStore();
  const c = useTheme();
  const { live } = useSteps();
  const d = healthDashboard(db, new Date(), live);
  return (
    <Screen edges={[]}>
      <T dim small style={{ marginBottom: 8 }}>Average a day, week by week (12 weeks).</T>
      <Habit title="👣 Steps" d={d.steps} unit="" color={c.accent} />
      <Habit title="💧 Water" d={d.water} unit=" ml" color={c.water} />
      <Card title="⚖️ Weight">
        <Row>
          <Stat label="kg" value={d.weight.latest != null ? String(d.weight.latest) : '–'} />
          <Stat label="30-day change" value={d.weight.change != null ? `${d.weight.change > 0 ? '+' : ''}${d.weight.change} kg` : '–'} />
          <Stat label="BMI" value={d.weight.bmi != null ? String(d.weight.bmi) : '–'} />
        </Row>
        {d.weight.points.length > 1 ? <Bars values={d.weight.points.map((p) => p.value)} height={80} color={c.ok} /> : null}
        {d.weight.fromSettings ? <T dim small>From your profile. Add weight readings in Health Measures to see a trend.</T> : null}
      </Card>
      <Card title="🫀 Blood pressure">
        <Row>
          <Stat label="Latest" value={d.bp.latest ? `${d.bp.latest.sys}/${d.bp.latest.dia}` : '–'} />
          <Stat label="30-day average" value={d.bp.avg30 ? `${d.bp.avg30.sys}/${d.bp.avg30.dia}` : '–'} />
          <Stat label="High readings" value={String(d.bp.high)} color={d.bp.high ? c.danger : undefined} />
        </Row>
      </Card>
      <Card title="😴 Sleep">
        <Row>
          <Stat label="Average (h)" value={d.sleep.avg != null ? String(d.sleep.avg) : '–'} />
          <Stat label="Nights logged" value={String(d.sleep.nights)} />
          <Stat label="Under 6 h" value={String(d.sleep.short)} color={d.sleep.short ? c.warn : undefined} />
        </Row>
      </Card>
    </Screen>
  );
}
