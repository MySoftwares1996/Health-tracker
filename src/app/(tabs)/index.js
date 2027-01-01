import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { openPage } from '../../ui/openPage';
import { useStore } from '../../state/store';
import { useSteps } from '../../services/steps';
import Logo from '../../ui/Logo';
import { IconBadge } from '../../ui/icons';
import { Screen, Title, Section, Card, T, Row, Btn, Progress, Ring, ListItem, Pill, Beat, Collapse, useTheme, fmtNum, t, tf } from '../../ui/kit';
import { weekdayLong, dayMonth } from '../../logic/dateText';
import { totalOn, goalOn, addDrink, removeDrink, withDefaults as waterDefaults } from '../../logic/water';
import { toast, newDrink } from '../../ui/Toast';
import { todayStatus, markDose, lowStock, daysLeft, dayKey, timeWords } from '../../logic/medicineCore';
import { todaySummary, statusOn, mark, dayKey as habitDay } from '../../logic/habitCore';
import { flagged, measureOf } from '../../logic/healthMeasures';
import { dietFor } from '../../logic/dietAdvice';
import { summary as docSummary, withDefaults as docsOf } from '../../logic/documentCore';
import { nextRenewal, renewalWords } from '../../logic/insuranceCore';
import { backupNudge } from '../../logic/folderBackupCore';
import { dailyScore, weeklyReview, trendAlerts } from '../../logic/insightsCore';
import { memoLast } from '../../logic/memoLast';

// These look through all readings, so they are worked out again only when a reading or the person's details change (or a new day starts).
const healthKey = (db, now) => [db.healthMeasures, db.profile, db.steps?.heightCm, db.steps?.weightKg, dayKey(now)];
const flaggedOnce = memoLast(flagged, healthKey);
const trendsOnce = memoLast(trendAlerts, healthKey);
const reviewOnce = memoLast(weeklyReview, (db, now) => [db.steps?.daily, db.steps?.goal, db.water, db.medicines, Math.floor(now / 60000)]);
const docsOnce = memoLast((documents) => docSummary(docsOf(documents).items), (documents, now) => [documents, dayKey(now)]);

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
  const flagList = flaggedOnce(db, now);
  const docs = docsOnce(db.documents, now);
  const policy = nextRenewal(db.insurance?.policies || []);
  const name = db.profile?.displayName ? db.profile.displayName.split(' ')[0] : '';
  const toGo = Math.max(0, steps.goal - steps.today);
  const waterLeft = Math.max(0, waterGoal - ml);
  const score = dailyScore(db, now, steps.today);
  const review = reviewOnce(db, now);
  const REVIEW_NAMES = { steps: 'Steps', water: 'Water', medicines: 'Medicines' };
  const hasItems = meds.total > 0;

  const attention = [];
  low.forEach((m) => attention.push({ key: `low${m.id}`, icon: '💊', title: `${m.name} ${t('is running low')}`, sub: `${m.stock} ${t('left')}${daysLeft(m) != null ? ` · ${daysLeft(m)} ${t('days')}` : ''}`, to: '/medicines' }));
  flagList.slice(0, 4).forEach(({ person, reading, result }) => {
    const plan = dietFor(reading.kind, result.level);
    const who = person.self ? '' : ` · ${person.name}`;
    attention.push({ key: `f${person.id}${reading.kind}`, icon: '🩺', title: `${t(measureOf(reading.kind)?.label || reading.kind)}: ${t(result.label)}${who}`, sub: plan ? `${t('Diet plan')}: ${t(plan.title)}` : t('Tap to see the healthy range'), to: '/body' });
  });
  trendsOnce(db, now).slice(0, 2).forEach((a) => attention.push({ key: `trend${a.personId}${a.kind}`, icon: '📈', title: `${t(a.label)}${a.self ? '' : ` · ${a.person}`}: ${t('getting worse')}`, sub: a.steps.join(' → '), to: '/body' }));
  if (flagList.length > 4) attention.push({ key: 'flags', icon: '🩺', title: tf('{n} more readings to look at', { n: flagList.length - 4 }), sub: t('Tap to see them'), to: '/body' });
  const nudge = backupNudge(db, now, t);
  if (nudge) attention.push({ key: 'backup', icon: '💾', title: nudge.title, sub: nudge.sub, to: '/settings' });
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
        <Row style={{ alignItems: 'flex-start', justifyContent: 'space-around' }} gap={8}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('Steps')}: ${fmtNum(steps.today)} ${tf('of {goal}', { goal: fmtNum(steps.goal) })}`} onPress={() => router.navigate('/steps')} style={{ alignItems: 'center', flex: 1 }}>
            <Ring size={136} stroke={14} value={steps.today} goal={steps.goal} count={steps.today} sub={tf('of {goal}', { goal: fmtNum(steps.goal) })} />
            <Row gap={6} style={{ marginTop: 10 }}><IconBadge e="👣" size={24} /><T bold>{t('Steps')}</T></Row>
            <T small dim style={{ textAlign: 'center' }}>{toGo ? tf('{n} to go', { n: fmtNum(toGo) }) : t('Goal reached 🎉')}</T>
          </Pressable>
          <View style={{ alignItems: 'center', flex: 1 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${t('Water')}: ${fmtNum(ml)} ml ${tf('of {goal}', { goal: fmtNum(waterGoal) })}`} onPress={() => router.navigate('/water')} style={{ alignItems: 'center' }}>
              <Ring size={136} stroke={14} value={ml} goal={waterGoal} color={c.water} count={ml} sub={`${t('of')} ${fmtNum(waterGoal)} ml`} />
              <Row gap={6} style={{ marginTop: 10 }}><IconBadge e="💧" size={24} /><T bold>{t('Water')}</T></Row>
              <T small dim style={{ textAlign: 'center' }}>{waterLeft ? tf('{n} ml to go', { n: fmtNum(waterLeft) }) : t('Goal reached 🎉')}</T>
            </Pressable>
            <Btn small repeat title={`+ ${w.glassMl} ml`} style={{ marginTop: 10, alignSelf: 'stretch' }} onPress={() => { const { id, at } = newDrink(); update((d) => ({ ...d, water: addDrink(d.water, w.glassMl, at, id) })); toast(`+${w.glassMl} ml`, { action: { label: 'Undo', onPress: () => update((d) => ({ ...d, water: removeDrink(d.water, id, at) })) } }); }} />
          </View>
        </Row>
      </Card>

      <Card>
        <Row style={{ marginBottom: 10 }}>
          <View accessible accessibilityLabel={`${t('Today\'s score')}: ${score.score} ${t(score.label)}`} style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
            <T bold color={c.accent} style={{ fontSize: 28 }}>{String(score.score)}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T bold style={{ fontSize: 19 }}>{t("Today's score")}</T>
            <T dim>{t(score.label)}</T>
          </View>
        </Row>
        {score.parts.map((p) => (
          <View key={p.key} style={{ marginBottom: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}><T small dim>{t(p.label)}</T><T small dim>{`${p.pct}%`}</T></Row>
            <Progress value={p.pct} goal={100} />
          </View>
        ))}
      </Card>

      {review.hasData ? (
        <Collapse title="This week">
          {review.items.map((r) => (
            <Row key={r.key} style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
              <T>{t(REVIEW_NAMES[r.key])}</T>
              <T bold color={r.changePct == null ? c.dim : r.changePct >= 10 ? c.ok : r.changePct <= -10 ? c.danger : c.dim}>{`${fmtNum(r.now)}${r.unit ? ` ${r.unit}` : ''}${r.changePct == null ? '' : `  ${r.changePct > 0 ? '▲' : r.changePct < 0 ? '▼' : '•'} ${Math.abs(r.changePct)}%`}`}</T>
            </Row>
          ))}
          <T small dim style={{ marginTop: 8 }}>{`💡 ${t(review.tip)}`}</T>
        </Collapse>
      ) : null}

      {hasItems ? (
      <Task icon="💊" title="Medicines" line={due.length ? tf('{n} to take', { n: due.length }) : t('All taken for today ✓')} onOpen={() => router.navigate('/medicines')}>
        {due.slice(0, 3).map((d, i) => (
          <Row key={`${d.item.id}${d.time}`} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
            <View style={{ flex: 1 }}>
              <T bold>{d.item.name}</T>
              <T small dim>{[timeWords(d.time), d.item.dose].filter(Boolean).join(' · ')}</T>
              {d.missed ? <View style={{ alignSelf: 'flex-start', marginTop: 4 }}><Pill text="Missed" tone="danger" /></View> : null}
            </View>
            <Btn kind="good" small title="Taken" icon="✓" onPress={() => { const before = d.status || null; update((x) => ({ ...x, medicines: markDose(x.medicines, day, d.item.id, d.time, 'taken') })); if (before !== 'taken') toast(`${d.item.name} · ${t('taken')}`, { action: { label: 'Undo', onPress: () => update((x) => ({ ...x, medicines: markDose(x.medicines, day, d.item.id, d.time, before) })) } }); }} />
          </Row>
        ))}
        {due.length > 3 ? <T small dim style={{ marginTop: 6 }}>{tf('+ {n} more', { n: due.length - 3 })}</T> : null}
      </Task>
      ) : null}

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
          <Card>{attention.map((a) => <ListItem key={a.key} icon={a.icon} title={a.title} sub={a.sub} onPress={() => openPage(a.to)} right={<T dim style={{ fontSize: 22 }}>›</T>} />)}</Card>
        </>
      ) : null}

      <T dim small style={{ textAlign: 'center', marginTop: 8 }}>These are general guides, not medical advice.</T>
    </Screen>
  );
}
