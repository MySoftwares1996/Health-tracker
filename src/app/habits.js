import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useSection } from '../state/store';
import { Screen, Card, T, Row, Btn, Chip, Choice, Field, ListItem, Empty, useTheme, t } from '../ui/kit';
import { KINDS, ICONS, makeHabit, mark, statusOn, streak, bestStreak, lastDays, pruneLog, dayKey } from '../logic/habitCore';
import { weekdayShort } from '../logic/dateText';

export default function Habits() {
  const [habits, setHabits] = useSection('habits');
  const c = useTheme();
  const [form, setForm] = useState({ name: '', icon: '🚭', kind: 'quit' });
  const [error, setError] = useState('');
  const hb = { items: [], places: [], log: {}, ...(habits || {}) };
  const today = dayKey();

  const add = () => {
    const r = makeHabit(form);
    if (r.error) { setError(t(r.error)); return; }
    setHabits((x) => ({ ...hb, ...(x || {}), items: [...(x?.items || []), r.habit] }));
    setForm({ name: '', icon: form.icon, kind: form.kind });
    setError('');
  };
  const remove = (h) => Alert.alert(t('Delete this habit?'), h.name, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => setHabits((x) => { const items = (x.items || []).filter((i) => i.id !== h.id); return { ...x, items, places: (x.places || []).filter((p) => p.habitId !== h.id), log: pruneLog(x.log, items) }; }) },
  ]);
  const DOT = { ok: c.ok, slip: c.danger };

  return (
    <Screen edges={[]}>
      {hb.items.length ? hb.items.map((h) => {
        const st = statusOn(hb.log, h.id, today);
        const set = (v) => setHabits((x) => ({ ...x, log: mark(x.log, h.id, today, v) }));
        return (
          <Card key={h.id}>
            <ListItem icon={h.icon} title={h.name} sub={`${t(h.kind === 'quit' ? 'Quitting' : 'Building')} · 🔥 ${streak(h.id, hb.log, today)} ${t('days')} · ${t('best')} ${bestStreak(h.id, hb.log)}`}
              right={<Btn small kind="plain" title="✕" onPress={() => remove(h)} />} />
            <Row style={{ justifyContent: 'space-between', marginVertical: 8 }}>
              {lastDays(h.id, hb.log, today, 7).map((d) => {
                const [y, m, dd] = d.key.split('-').map(Number);
                return (
                  <View key={d.key} style={{ alignItems: 'center' }}>
                    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: DOT[d.status] || c.track }} />
                    <T small dim>{weekdayShort(new Date(y, m - 1, dd).getDay())}</T>
                  </View>
                );
              })}
            </Row>
            <Row>
              <Btn style={{ flex: 1 }} kind={st === 'ok' ? 'primary' : 'plain'} title={h.kind === 'quit' ? 'Stayed clean today' : 'Done today'} onPress={() => set('ok')} />
              <Btn style={{ flex: 1 }} kind={st === 'slip' ? 'danger' : 'plain'} title={h.kind === 'quit' ? 'Slipped' : 'Missed'} onPress={() => set('slip')} />
            </Row>
          </Card>
        );
      }) : <Card><Empty>No habits yet. Add one below.</Empty></Card>}

      <Card title="New habit">
        <Choice options={KINDS} value={form.kind} onChange={(v) => setForm((f) => ({ ...f, kind: v }))} />
        <Field label="Name" value={form.name} onChangeText={(v) => setForm((f) => ({ ...f, name: v }))} placeholder={form.kind === 'quit' ? 'e.g. Smoking' : 'e.g. Morning walk'} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {ICONS.map((i) => <Chip key={i} label={i} on={form.icon === i} onPress={() => setForm((f) => ({ ...f, icon: i }))} />)}
        </View>
        {error ? <T color={c.danger}>{error}</T> : null}
        <Btn title="Add habit" onPress={add} />
      </Card>
    </Screen>
  );
}
