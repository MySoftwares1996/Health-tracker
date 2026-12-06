import React from 'react';
import { Alert, Share, View } from 'react-native';
import { router } from 'expo-router';
import { useSection } from '../../state/store';
import { Screen, Title, Card, T, Row, Btn, Pill, ListItem, Empty, Toggle, useTheme, t } from '../../ui/kit';
import {
  todayStatus, markDose, dayKey, byPerson, adherence, missedCount, daysLeft, lowStock, runsOutText, setActive, refillStock,
  suggestedRefill, timeWords, foodHint, medicineListText, refillTimeOf,
} from '../../logic/medicineCore';

export default function Medicines() {
  const [meds, setMeds] = useSection('medicines');
  const c = useTheme();
  const now = new Date();
  const day = dayKey(now);
  const status = todayStatus(meds, day, now);
  const low = lowStock(meds, day);
  const groups = byPerson(meds);

  const markIt = (d, st) => setMeds((m) => markDose(m, day, d.item.id, d.time, st));
  const refill = (item) => {
    const qty = suggestedRefill(item);
    Alert.alert(t('Refilled'), `${t('Add')} ${qty} ${t('to the stock of')} ${item.name}?`, [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Add'), onPress: () => setMeds((m) => { const r = refillStock(m, item.id, qty); return r.state || m; }) },
    ]);
  };

  return (
    <Screen>
      <Title sub={status.total ? `${status.taken} ${t('taken')} · ${status.pending} ${t('to go')}${status.missed ? ` · ${status.missed} ${t('missed')}` : ''}` : undefined}>Medicines</Title>

      <Card title="Today">
        {status.doses.length ? status.doses.map((d) => (
          <ListItem key={`${d.item.id}${d.time}`} title={`${timeWords(d.time)} · ${d.item.name}`}
            sub={[d.item.dose, d.item.person, foodHint(d.item.food)].filter(Boolean).join(' · ')}
            right={(
              <Row gap={6}>
                {d.missed ? <Pill text="Missed" tone="danger" /> : null}
                <Btn small kind={d.status === 'taken' ? 'primary' : 'plain'} title={d.status === 'taken' ? '✓ Taken' : 'Taken'} onPress={() => markIt(d, 'taken')} />
                <Btn small kind={d.status === 'skipped' ? 'danger' : 'plain'} title="Skip" onPress={() => markIt(d, 'skipped')} />
              </Row>
            )} />
        )) : <Empty>No doses today.</Empty>}
      </Card>

      {low.length ? (
        <Card title="⚠️ Running low" right={<T dim small>{`${t('Reminder at')} ${refillTimeOf(meds)}`}</T>}>
          {low.map((m) => <ListItem key={m.id} title={runsOutText(m, now) || m.name} sub={`${m.stock} ${t('left')}`} right={<Btn small title="Refilled" onPress={() => refill(m)} />} />)}
        </Card>
      ) : null}

      <Card title="All medicines" right={<Btn small title="+ Add" onPress={() => router.push('/medicine-edit')} />}>
        {groups.length ? groups.map((g) => (
          <View key={g.person || '-'} style={{ marginBottom: 6 }}>
            {groups.length > 1 || g.person ? <T dim small bold style={{ marginTop: 6 }}>{g.person || t('No name')}</T> : null}
            {g.items.map((m) => {
              const pct = adherence(meds, m.id, 7, now);
              const missed = missedCount(meds, m.id, 7, now);
              const left = daysLeft(m);
              return (
                <View key={m.id} style={{ opacity: m.active === false ? 0.5 : 1 }}>
                  <ListItem title={`${m.name}${m.dose ? ` · ${m.dose}` : ''}`} onPress={() => router.push({ pathname: '/medicine-edit', params: { id: m.id } })}
                    sub={[m.times.map(timeWords).join(', '), foodHint(m.food), m.stock != null ? `${m.stock} ${t('left')}${left != null ? ` (~${left} ${t('days')})` : ''}` : '', m.endDate ? `${t('until')} ${m.endDate}` : ''].filter(Boolean).join(' · ')}
                    right={pct != null ? <Pill text={`${pct}%${missed ? ` · ${missed} ${t('missed')}` : ''}`} tone={pct >= 90 ? 'ok' : pct >= 60 ? 'warn' : 'danger'} /> : null} />
                  <Toggle label="Taking it now" value={m.active !== false} onValueChange={(on) => setMeds((s) => ({ ...s, items: s.items.map((x) => (x.id === m.id ? setActive(x, on) : x)) }))} />
                </View>
              );
            })}
          </View>
        )) : <Empty>No medicines yet. Tap + Add to set one up with its times and reminders.</Empty>}
      </Card>

      {groups.length ? <Btn kind="plain" title="Share the medicine list" onPress={() => Share.share({ message: medicineListText(meds, { say: t, now }) })} /> : null}
      <T dim small style={{ marginTop: 10, textAlign: 'center', color: c.dim }}>Reminders come at each dose time, with one follow-up 30 minutes later if it is not marked.</T>
    </Screen>
  );
}
