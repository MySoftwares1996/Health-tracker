import React, { useState } from 'react';
import { toast } from '../ui/Toast';
import { shareText } from '../services/openOut';
import { Alert, View } from 'react-native';
import { router } from 'expo-router';
import { useSection, useStore } from '../state/store';
import { usualTimes, refillText } from '../logic/insightsCore';
import Detail from '../ui/Detail';
import { Glyph } from '../ui/icons';
import { Screen, Card, T, Row, Btn, Pill, ListItem, Empty, Toggle, Note, Collapse, useTheme, t } from '../ui/kit';
import { dateYear } from '../logic/dateText';
import {
  todayStatus, markDose, dayKey, byPerson, adherence, missedCount, daysLeft, lowStock, runsOutText, setActive, refillStock,
  suggestedRefill, timeWords, foodHint, medicineListText, replaceTime,
} from '../logic/medicineCore';

export default function Medicines() {
  const [meds, setMeds] = useSection('medicines');
  const { db } = useStore();
  const c = useTheme();
  const now = new Date();
  const [view, setView] = useState(null);
  const day = dayKey(now);
  const status = todayStatus(meds, day, now);
  const low = lowStock(meds, day);
  const groups = byPerson(meds);
  const usual = usualTimes(meds, now);
  const refillMsg = refillText(db, now, t);
  const moveTime = (u) => setMeds((m) => ({ ...m, items: m.items.map((x) => (x.id === u.id ? { ...x, times: replaceTime(x.times, x.times.indexOf(u.time), u.suggested) } : x)) }));

  const markIt = (d, st) => { const before = d.status || null; setMeds((m) => markDose(m, day, d.item.id, d.time, st)); if (before !== st) toast(`${d.item.name} · ${st === 'taken' ? t('taken') : t('skipped')}`, { action: { label: 'Undo', onPress: () => setMeds((m) => markDose(m, day, d.item.id, d.time, before)) } }); };   // Undo puts the dose back to what it was: not marked, or skipped
  const refill = (item) => {
    const qty = suggestedRefill(item);
    Alert.alert(t('Bought more?'), `${t('Add')} ${qty} ${t('to the stock of')} ${item.name}?`, [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Add'), onPress: () => setMeds((m) => { const r = refillStock(m, item.id, qty); return r.state || m; }) },
    ]);
  };

  return (
    <Screen edges={[]}>
      {status.total ? (
        <Row gap={10} style={{ marginBottom: 14 }}>
          {[[status.taken, 'Taken', c.ok], [status.pending, 'To take', c.accent], [status.missed, 'Missed', status.missed ? c.danger : c.dim]].map(([n, label, color]) => (
            <View key={label} accessible accessibilityLabel={`${n} ${t(label)}`} style={{ flex: 1, backgroundColor: c.card, borderRadius: 24, borderWidth: 1, borderColor: c.edge, paddingVertical: 14, alignItems: 'center' }}>
              <T bold color={color} style={{ fontSize: 28 }}>{String(n)}</T>
              <T small dim>{label}</T>
            </View>
          ))}
        </Row>
      ) : <T dim style={{ marginBottom: 12 }}>Add your medicines and the app will remind you.</T>}

      <Btn title="Add a medicine" icon="+" onPress={() => router.push('/medicine-edit')} style={{ marginBottom: 16 }} />

      {status.total && status.pending === 0 ? <Note tone="ok" icon="✓">You have taken everything for today. Well done!</Note> : null}

      {usual.slice(0, 2).map((u) => (
        <Note key={`${u.id}${u.time}`} tone="info" icon="💡">{`${t('You usually take')} ${u.name} ${t('around')} ${timeWords(u.suggested)}, ${t('not')} ${timeWords(u.time)}. ${t('Move the reminder?')}`}</Note>
      ))}
      {usual.slice(0, 2).map((u) => <Btn key={`b${u.id}${u.time}`} kind="plain" small title={`${t('Move to')} ${timeWords(u.suggested)}`} onPress={() => moveTime(u)} style={{ marginBottom: 10 }} />)}

      {status.doses.length ? (
        <Card title="Take today">
          {status.doses.map((d) => (
            <View key={`${d.item.id}${d.time}`} style={{ marginBottom: 16, opacity: d.status ? 0.75 : 1 }}>
              <Row style={{ marginBottom: 8 }}>
                <View style={{ flex: 1 }}>
                  <T bold style={{ fontSize: 19 }}>{d.item.name}</T>
                  <T dim>{[timeWords(d.time), d.item.dose, foodHint(d.item.food)].filter(Boolean).join(' · ')}</T>
                  {d.item.person ? <T small dim>{d.item.person}</T> : null}
                </View>
                {d.missed ? <Pill text="Missed" tone="danger" /> : null}
              </Row>
              <Row>
                <Btn style={{ flex: 1 }} kind="good" title={d.status === 'taken' ? 'Taken' : 'I took it'} icon="✓" onPress={() => markIt(d, 'taken')} />
                <Btn style={{ flex: 1 }} kind={d.status === 'skipped' ? 'danger' : 'plain'} title={d.status === 'skipped' ? 'Skipped' : 'Skip'} onPress={() => markIt(d, 'skipped')} />
              </Row>
            </View>
          ))}
        </Card>
      ) : null}

      {low.length ? (
        <Card title="⚠️ Running low">
          {refillMsg ? <Btn kind="plain" small title="Message the pharmacy" icon="📤" onPress={() => shareText(refillMsg)} style={{ marginBottom: 8 }} /> : null}
          {low.map((m) => <ListItem key={m.id} title={runsOutText(m, now) || m.name} sub={`${m.stock} ${t('left')}`} right={<Btn small title="Bought more" onPress={() => refill(m)} />} />)}
        </Card>
      ) : null}

      <Card title="My medicines">
        {groups.length ? groups.map((g) => (
          <View key={g.person || '-'} style={{ marginBottom: 6 }}>
            {groups.length > 1 || g.person ? <T dim bold style={{ marginTop: 6 }}>{g.person || t('No name')}</T> : null}
            {g.items.map((m) => {
              const pct = adherence(meds, m.id, 7, now);
              const missed = missedCount(meds, m.id, 7, now);
              const left = daysLeft(m);
              return (
                <View key={m.id} style={{ opacity: m.active === false ? 0.55 : 1 }}>
                  <ListItem title={`${m.name}${m.dose ? ` · ${m.dose}` : ''}`} onPress={() => setView(m.id)}
                    sub={[m.times.map(timeWords).join(', '), foodHint(m.food), m.stock != null ? `${m.stock} ${t('left')}${left != null ? ` (~${left} ${t('days')})` : ''}` : '', m.endDate ? `${t('until')} ${dateYear(m.endDate)}` : '', m.alert === 'alarm' ? `⏰ ${t('Alarm')}` : ''].filter(Boolean).join(' · ')}
                    right={pct != null ? <Pill text={`${pct}%${missed ? ` · ${missed} ${t('missed')}` : ''}`} tone={pct >= 90 ? 'ok' : pct >= 60 ? 'warn' : 'danger'} /> : <Glyph name="chevron-forward" size={18} color={c.dim} />} />
                </View>
              );
            })}
          </View>
        )) : <Empty icon="💊">No medicines yet. Tap the blue button above to add one.</Empty>}
      </Card>

      {groups.length ? (
        <Collapse title="More">
          <Btn kind="plain" title="Share my medicine list" onPress={() => shareText(medicineListText(meds, { say: t, now }))} />
          <T dim small style={{ marginTop: 12 }}>You get a reminder at each dose time, and one more 30 minutes later if you have not marked it.</T>
        </Collapse>
      ) : null}
      <Detail open={!!view} title="Medicine" onClose={() => setView(null)}>
        {view && meds.items.find((x) => x.id === view) ? (() => {
          const m = meds.items.find((x) => x.id === view);
          const pct = adherence(meds, m.id, 7, now);
          const left = daysLeft(m);
          const rows = [['Dose', m.dose], ['Times', m.times.map(timeWords).join(', ')], ['With food', foodHint(m.food)], ['For', m.person], ['Stock', m.stock != null ? `${m.stock} left${left != null ? ` (about ${left} days)` : ''}` : ''], ['Started', dateYear(m.startDate)], ['Until', dateYear(m.endDate)], ['Note', m.note]].filter(([, v]) => v);
          return (
            <>
              <Card>
                <Row style={{ marginBottom: 10 }}>{pct != null ? <Pill text={`${pct}% taken this week`} tone={pct >= 90 ? 'ok' : pct >= 60 ? 'warn' : 'danger'} /> : <Pill text="New" tone="info" />}{m.active === false ? <Pill text="Paused" tone="warn" /> : null}</Row>
                <T bold style={{ fontSize: 24, marginBottom: 14 }}>{m.name}</T>
                {rows.map(([k, v]) => <View key={k} style={{ marginBottom: 14 }}><T small dim>{k}</T><T bold style={{ fontSize: 18 }}>{v}</T></View>)}
              </Card>
              <Card><Toggle label="Taking it now" hint="Turn off to pause its reminders without deleting it." value={m.active !== false} onValueChange={(on) => setMeds((s) => ({ ...s, items: s.items.map((x) => (x.id === m.id ? setActive(x, on) : x)) }))} /></Card>
              <Btn title="Edit" icon="✏️" onPress={() => { setView(null); router.push({ pathname: '/medicine-edit', params: { id: m.id } }); }} />
            </>
          );
        })() : null}
      </Detail>
    </Screen>
  );
}
