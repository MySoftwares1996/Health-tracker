import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useStore } from '../../state/store';
import { useSteps } from '../../services/steps';
import Logo from '../../ui/Logo';
import { IconBadge } from '../../ui/icons';
import { Screen, Title, Section, Card, T, Row, Btn, Progress, ListItem, Pill, Beat, CountUp, useTheme, fmtNum, t, tf } from '../../ui/kit';
import { weekdayLong, dayMonth } from '../../logic/dateText';
import { totalOn, goalOn, addDrink, withDefaults as waterDefaults } from '../../logic/water';
import { todayStatus, markDose, lowStock, daysLeft, dayKey, timeWords } from '../../logic/medicineCore';
import { todaySummary, statusOn, mark, dayKey as habitDay } from '../../logic/habitCore';
import { flagged, measureOf } from '../../logic/healthMeasures';
import { dietFor } from '../../logic/dietAdvice';
import { summary as docSummary, withDefaults as docsOf } from '../../logic/documentCore';
import { nextRenewal, renewalWords } from '../../logic/insuranceCore';

const hello = (h) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

/** One thing to do today: a big card with a title, a progress bar and one clear button. */
function Task({ icon, title, line, value, goal, color, onOpen, children }) {
  const c = useTheme();
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityLabel={t(title)} onPress={onOpen}>
        <Row style={{ marginBottom: 10 }}>
          <IconBadge e={icon} size={52} />
          <View style={{ flex: 1 }}>
            <T bold style={{ fontSize: 19 }}>{title}</T>
            <T dim>{line}</T>
          </View>
          <T color={c.dim} style={{ fontSize: 22 }}>›</T>
        </Row>
        {goal > 0 ? <Progress value={value} goal={goal} color={color} /> : null}
      </Pressable>
      {children ? <View style={{ marginTop: 14 }}>{children}</View> : null}
    </Card>
  );
}

export default function Home() {
  const { db, update } = useStore();
  const c = useTheme();
  const steps = useSteps();
  const now = new Date();
  const day = dayKey(now);
  const w = waterDefaults(db.water);
  const ml = totalOn(w, now);
  const waterGoal = goalOn(w, now);
  const meds = todayStatus(db.medicines, day, now);
  const due = meds.doses.filter((d) => !d.status);
  const low = lowStock(db.medicines, day);
  const habits = db.habits || { items: [], log: {} };
  const hs = todaySummary(habits, habitDay(now));
  const flagList = flagged(db, now);
  const docs = docSummary(docsOf(db.documents).items);
  const policy = nextRenewal(db.insurance?.policies || []);
  const name = db.profile?.displayName ? db.profile.displayName.split(' ')[0] : '';
  const toGo = Math.max(0, steps.goal - steps.today);
  const waterLeft = Math.max(0, waterGoal - ml);
  const hasItems = meds.total > 0;

  const attention = [];
  low.forEach((m) => attention.push({ key: `low${m.id}`, icon: '💊', title: `${m.name} ${t('is running low')}`, sub: `${m.stock} ${t('left')}${daysLeft(m) != null ? ` · ${daysLeft(m)} ${t('days')}` : ''}`, to: '/medicines' }));
  flagList.slice(0, 4).forEach(({ person, reading, result }) => {
    const plan = dietFor(reading.kind, result.level);
    const who = person.self ? '' : ` · ${person.name}`;
    attention.push({ key: `f${person.id}${reading.kind}`, icon: '🩺', title: `${t(measureOf(reading.kind)?.label || reading.kind)}: ${t(result.label)}${who}`, sub: plan ? `${t('Diet plan')}: ${t(plan.title)}` : t('Tap to see the healthy range'), to: '/body' });
  });
  if (flagList.length > 4) attention.push({ key: 'flags', icon: '🩺', title: tf('{n} more readings to look at', { n: flagList.length - 4 }), sub: t('Tap to see them'), to: '/body' });
  if (docs.expired || docs.soon) attention.push({ key: 'docs', icon: '🪪', title: docs.expired ? tf('{n} papers have expired', { n: docs.expired }) : tf('{n} papers expire soon', { n: docs.soon }), sub: t('Tap to renew'), to: '/papers' });
  if (policy && /^(Ends|Expired)/.test(renewalWords(policy))) attention.push({ key: 'policy', icon: '🛡️', title: `${[policy.insurer, policy.name].filter(Boolean).join(' ')}`, sub: t(renewalWords(policy)), to: '/papers' });

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Title sub={`${weekdayLong(now)}, ${dayMonth(now)}`}>{name ? `${t(hello(now.getHours()))}, ${name}` : t(hello(now.getHours()))}</Title>
        </View>
        <Beat><Logo size={52} /></Beat>
      </Row>

      <Section>Today</Section>

      <Card>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Steps')} onPress={() => router.navigate('/steps')} style={{ marginBottom: 16 }}>
          <Row style={{ marginBottom: 8 }}>
            <IconBadge e="👣" size={40} />
            <View style={{ flex: 1 }}>
              <Row gap={6} style={{ alignItems: 'baseline' }}><CountUp value={steps.today} style={{ fontSize: 26, fontWeight: '800', color: c.text }} /><T dim>{tf('of {goal}', { goal: fmtNum(steps.goal) })}</T></Row>
              <T small dim>{toGo ? tf('{n} steps to go', { n: fmtNum(toGo) }) : t('Goal reached 🎉')}</T>
            </View>
            <T color={c.dim} style={{ fontSize: 22 }}>›</T>
          </Row>
          <Progress value={steps.today} goal={steps.goal} />
        </Pressable>
        <Row style={{ marginBottom: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Water')} onPress={() => router.navigate('/water')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBadge e="💧" size={40} />
            <View style={{ flex: 1 }}>
              <T bold style={{ fontSize: 18 }}>{`${fmtNum(ml)} ml`}</T>
              <T small dim>{waterLeft ? tf('{n} ml more to drink', { n: fmtNum(waterLeft) }) : t('Goal reached 🎉')}</T>
            </View>
          </Pressable>
          <Btn small title={`+ ${w.glassMl} ml`} onPress={() => update((d) => ({ ...d, water: addDrink(d.water, w.glassMl) }))} />
        </Row>
        <Progress value={ml} goal={waterGoal} color={c.water} />
      </Card>

      <Task icon="💊" title="Medicines" line={!hasItems ? t('No medicines added yet') : due.length ? tf('{n} to take', { n: due.length }) : t('All taken for today ✓')} onOpen={() => router.navigate('/medicines')}>
        {!hasItems ? <Btn kind="plain" title="Add a medicine" onPress={() => router.push('/medicine-edit')} /> : null}
        {due.slice(0, 3).map((d) => (
          <View key={`${d.item.id}${d.time}`} style={{ marginBottom: 10 }}>
            <Row style={{ marginBottom: 8 }}>
              <View style={{ flex: 1 }}>
                <T bold>{d.item.name}</T>
                <T small dim>{[timeWords(d.time), d.item.dose].filter(Boolean).join(' · ')}</T>
              </View>
              {d.missed ? <Pill text="Missed" tone="danger" /> : null}
            </Row>
            <Btn kind="good" title="I took it" icon="✓" onPress={() => update((x) => ({ ...x, medicines: markDose(x.medicines, day, d.item.id, d.time, 'taken') }))} />
          </View>
        ))}
      </Task>

      {hs ? (
        <Card title="🎯 Habits" right={<T dim>{`${hs.done}/${hs.total}`}</T>}>
          {habits.items.map((h) => {
            const st = statusOn(habits.log, h.id, habitDay(now));
            const set = (v) => update((x) => ({ ...x, habits: { ...x.habits, log: mark(x.habits.log, h.id, habitDay(now), v) } }));
            return (
              <ListItem key={h.id} icon={h.icon} title={h.name}
                right={<Row><Btn small kind={st === 'ok' ? 'good' : 'plain'} title="Yes" onPress={() => set('ok')} /><Btn small kind={st === 'slip' ? 'danger' : 'plain'} title="No" onPress={() => set('slip')} /></Row>} />
            );
          })}
        </Card>
      ) : null}

      {attention.length ? (
        <>
          <Section>Needs your attention</Section>
          <Card>{attention.map((a) => <ListItem key={a.key} icon={a.icon} title={a.title} sub={a.sub} onPress={() => router.push(a.to)} right={<T dim style={{ fontSize: 22 }}>›</T>} />)}</Card>
        </>
      ) : null}

      <T dim small style={{ textAlign: 'center', marginTop: 8 }}>These are general guides, not medical advice.</T>
    </Screen>
  );
}
