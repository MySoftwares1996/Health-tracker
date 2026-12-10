import React from 'react';
import { useStore } from '../state/store';
import { useSteps } from '../services/steps';
import { Screen, Card, T, Row, Stat, Bars, useTheme, fmtNum, t } from '../ui/kit';
import { healthDashboard } from '../logic/healthDashboard';

function Habit({ title, d, unit, color }) {
  const c = useTheme();
  const pct = d.change;
  return (
    <Card title={title} right={pct != null ? <T small color={pct >= 0 ? c.ok : c.warn}>{`${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}% ${t('vs last week')}`}</T> : null}>
      <Bars values={d.weeks.map((w) => w.avg)} labels={d.weeks.map((w, i) => (i % 3 === 0 ? w.label : ''))} goal={d.goal} color={color} />
      <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <Stat label={`${t('This week')} (${t('avg')})`} value={`${fmtNum(d.thisWeek?.avg)}${unit}`} />
        <Stat label="30-day average" value={`${fmtNum(d.avg30)}${unit}`} />
      </Row>
      <T dim small style={{ marginTop: 6 }}>{[`${t('Goal streak')}: ${d.current} (${t('best')} ${d.longest})`, d.best ? `${t('Best week')}: ${d.best.label}` : null].filter(Boolean).join(' · ')}</T>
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
      <Habit title="👣 Steps (12 weeks)" d={d.steps} unit="" color={c.accent} />
      <Habit title="💧 Water (12 weeks)" d={d.water} unit=" ml" color={c.water} />
      <Card title="Body">
        <Row style={{ flexWrap: 'wrap' }}>
          <Stat label={d.weight.bmi != null ? `kg · BMI ${d.weight.bmi}` : 'kg'} value={d.weight.latest != null ? String(d.weight.latest) : '–'} />
          <Stat label="Blood pressure" value={d.bp.latest ? `${d.bp.latest.sys}/${d.bp.latest.dia}` : '–'} color={d.bp.high ? c.danger : undefined} />
          <Stat label="Sleep (h)" value={d.sleep.avg != null ? String(d.sleep.avg) : '–'} color={d.sleep.short ? c.warn : undefined} />
        </Row>
        {d.weight.points.length > 1 ? <Bars values={d.weight.points.map((p) => p.value)} height={80} color={c.ok} /> : null}
        <T dim small style={{ marginTop: 6 }}>{[
          d.weight.change != null ? `${t('Weight, 30 days')}: ${d.weight.change > 0 ? '+' : ''}${d.weight.change} kg` : null,
          d.bp.high ? `${d.bp.high} ${t('high BP readings')}` : null,
          d.sleep.nights ? `${d.sleep.nights} ${t('nights logged')}${d.sleep.short ? `, ${d.sleep.short} ${t('under 6 h')}` : ''}` : null,
          d.weight.fromSettings ? t('Weight is from your profile; add readings for a trend.') : null,
        ].filter(Boolean).join(' · ') || t('Add weight, blood pressure or sleep in Body readings.')}</T>
      </Card>
    </Screen>
  );
}
