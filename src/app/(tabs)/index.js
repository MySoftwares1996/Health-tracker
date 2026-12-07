import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useStore } from '../../state/store';
import { useSteps } from '../../services/steps';
import Logo from '../../ui/Logo';
import { Screen, Title, Card, T, Row, Btn, Ring, Pill, ListItem, useTheme, fmtNum, t } from '../../ui/kit';
import { weekdayLong, dayMonth } from '../../logic/dateText';
import { trf } from '../../logic/i18n';
import { message as checkinMessage } from '../../logic/healthCheckinCore';
import { paceCard } from '../../logic/stepPaceCore';
import { totalOn, goalOn, addDrink, withDefaults as waterDefaults } from '../../logic/water';
import { todayStatus, markDose, lowStock, daysLeft, dayKey } from '../../logic/medicineCore';
import { todaySummary, statusOn, mark, dayKey as habitDay } from '../../logic/habitCore';
import { flagged, formatReading, measureOf } from '../../logic/healthMeasures';

export default function Today() {
  const { db, update } = useStore();
  const c = useTheme();
  const steps = useSteps();
  const now = new Date();
  const day = dayKey(now);
  const w = waterDefaults(db.water);
  const ml = totalOn(w, now);
  const waterGoal = goalOn(w, now);
  const checkin = checkinMessage({ steps: { total: steps.today, goal: steps.goal }, water: { ml, goal: waterGoal }, trf });
  const pace = paceCard({ steps: steps.today, goal: steps.goal, hourly: db.steps.hourly, daily: db.steps.daily, day, hour: now.getHours(), settings: db.settings });
  const meds = todayStatus(db.medicines, day, now);
  const due = meds.doses.filter((d) => !d.status);
  const low = lowStock(db.medicines, day);
  const habits = db.habits || { items: [], log: {} };
  const hs = todaySummary(habits, habitDay(now));
  const flags = flagged(db, now);
  const name = db.profile?.displayName ? db.profile.displayName.split(' ')[0] : '';

  return (
    <Screen>
      <Row style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}><Title sub={`${weekdayLong(now)}, ${dayMonth(now)}`}>{name ? `${t('Hello')}, ${name}` : t('Today')}</Title></View>
        <Logo size={46} />
      </Row>

      <Card>
        <Row style={{ justifyContent: 'space-around' }}>
          <View style={{ alignItems: 'center' }}>
            <Ring size={130} value={steps.today} goal={steps.goal} label={fmtNum(steps.today)} sub={`/ ${fmtNum(steps.goal)} ${t('steps')}`} />
            <Btn small kind="plain" title="Steps" onPress={() => router.navigate('/steps')} style={{ marginTop: 8 }} />
          </View>
          <View style={{ alignItems: 'center' }}>
            <Ring size={130} value={ml} goal={waterGoal} color={c.water} label={`${fmtNum(ml)}`} sub={`/ ${fmtNum(waterGoal)} ml`} />
            <Btn small title={`+ ${w.glassMl} ml`} onPress={() => update((d) => ({ ...d, water: addDrink(d.water, w.glassMl) }))} style={{ marginTop: 8 }} />
          </View>
        </Row>
      </Card>

      {checkin ? (
        <Card title={checkin.title}>
          <T>{checkin.body}</T>
        </Card>
      ) : null}

      {pace ? (
        <Card title="👣 Behind your usual pace">
          <T>{trf('{steps} steps so far. By now you usually have {usual}.', { steps: fmtNum(pace.steps), usual: fmtNum(pace.usual) })}</T>
          <Row style={{ marginTop: 8 }}>
            <Btn small kind="plain" title="Hide for today" onPress={() => update((d) => ({ ...d, settings: { ...d.settings, stepPaceOff: day } }))} />
          </Row>
        </Card>
      ) : null}

      <Card title="💊 Medicines today" right={<T dim small>{meds.total ? `${meds.taken}/${meds.total}` : ''}</T>}>
        {!meds.total ? <T dim>No doses today. Add medicines in the Medicines tab.</T> : null}
        {due.slice(0, 5).map((d) => (
          <ListItem key={`${d.item.id}${d.time}`} title={`${d.time}  ${d.item.name}`} sub={[d.item.dose, d.item.person].filter(Boolean).join(' · ')}
            right={<Row>{d.missed ? <Pill text="Missed" tone="danger" /> : null}<Btn small title="Taken" onPress={() => update((x) => ({ ...x, medicines: markDose(x.medicines, day, d.item.id, d.time, 'taken') }))} /></Row>} />
        ))}
        {meds.total && !due.length ? <T color={c.ok}>{"All of today's doses are marked. ✓"}</T> : null}
        {low.map((m) => <T key={m.id} color={c.warn} small>{`⚠️ ${m.name}: ${m.stock} ${t('left')}${daysLeft(m) != null ? ` (~${daysLeft(m)} ${t('days')})` : ''}`}</T>)}
      </Card>

      {hs ? (
        <Card title="🎯 Habits" right={<T dim small>{`${hs.done}/${hs.total}`}</T>}>
          {habits.items.map((h) => {
            const st = statusOn(habits.log, h.id, habitDay(now));
            const set = (v) => update((x) => ({ ...x, habits: { ...x.habits, log: mark(x.habits.log, h.id, habitDay(now), v) } }));
            return (
              <ListItem key={h.id} icon={h.icon} title={h.name}
                right={<Row><Btn small kind={st === 'ok' ? 'primary' : 'plain'} title="✓" onPress={() => set('ok')} /><Btn small kind={st === 'slip' ? 'danger' : 'plain'} title="✗" onPress={() => set('slip')} /></Row>} />
            );
          })}
        </Card>
      ) : null}

      {flags.length ? (
        <Card title="🩺 Readings to watch">
          {flags.slice(0, 6).map((f) => (
            <ListItem key={f.reading.id} icon={measureOf(f.reading.kind)?.icon} title={`${f.person.name}: ${t(measureOf(f.reading.kind)?.label)}`}
              sub={formatReading(f.reading.kind, f.reading.v)} right={<Pill text={f.result.label} tone={f.result.tone} />} onPress={() => router.push('/measures')} />
          ))}
        </Card>
      ) : null}

      <T dim small style={{ textAlign: 'center', marginTop: 8 }}>Ranges are general guides, not a diagnosis.</T>
    </Screen>
  );
}
