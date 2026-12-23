import React, { useState } from 'react';
import { View } from 'react-native';
import { useSection } from '../state/store';
import { Screen, Card, T, Btn, Chip, Field, Toggle, ListItem, Empty, IosSwitch, useTheme, t } from '../ui/kit';
import {
  normalizeWalk, blankReminder, saveReminder, deleteReminder, setReminderEnabled, QUICK_SETUPS, applyQuickSetup, timeLabel, daysText,
  toggleDay, ALL_DAYS, nextReminderText, leftTodayText, MAX_REMINDERS,
} from '../logic/walkCore';
import { trf } from '../logic/i18n';
import { weekdayShort } from '../logic/dateText';
import { TimeField } from '../ui/Pickers';
import Detail from '../ui/Detail';

export default function Walk() {
  const [walk, setWalk] = useSection('walk');
  const c = useTheme();
  const w = normalizeWalk(walk);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const now = new Date();

  const save = () => {
    if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(edit.time)) { setError(t('Enter a time like 10:30.')); return; }
    const next = saveReminder(w, { ...edit, mode: 'notification' });
    if (!next) { setError(`${t('At most')} ${MAX_REMINDERS} ${t('reminders')}.`); return; }
    setWalk(next); setEdit(null); setError('');
  };

  return (
    <Screen edges={[]}>
      <Card>
        <T bold>{nextReminderText(w, now, t, trf)}</T>
        <T dim small>{leftTodayText(w, now, trf)}</T>
      </Card>

      <Card title="Quick set-up">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {QUICK_SETUPS.filter((q) => q.key !== 'sitting').map((q) => <Chip key={q.key} label={q.label} onPress={() => { const n = applyQuickSetup(w, q.key); if (n) setWalk(n); else setError(t('Too many reminders.')); }} />)}
        </View>
      </Card>

      <Card title="Reminders" right={<Btn small title="+ Add" onPress={() => setEdit(blankReminder())} />}>
        {w.reminders.length ? w.reminders.map((r) => (
          <ListItem key={r.id} title={timeLabel(r.time)} onPress={() => setEdit(r)}
            sub={[daysText(r.days, t), r.skipIfWalked ? t('skips if you already walked') : '', r.stopAtGoal ? t('stops at the step goal') : '', r.message].filter(Boolean).join(' · ')}
            right={<IosSwitch label={timeLabel(r.time)} value={!!r.enabled} onValueChange={(on) => setWalk(setReminderEnabled(w, r.id, on))} />} />
        )) : <Empty icon="🚶">No walking reminders yet.</Empty>}
      </Card>

      <Detail open={!!edit} title={w.reminders.some((r) => r.id === edit?.id) ? 'Edit reminder' : 'New reminder'} onClose={() => { setEdit(null); setError(''); }}>
      {edit ? (
        <Card title="Reminder">
          <TimeField label="Time" value={edit.time} onChange={(v) => setEdit((e) => ({ ...e, time: v }))} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {ALL_DAYS.map((d) => <Chip key={d} label={weekdayShort(d)} on={edit.days.includes(d)} onPress={() => setEdit((e) => ({ ...e, days: toggleDay(e.days, d) }))} />)}
          </View>
          <Toggle label="Skip if I already walked" hint="Not sent when you walked 500+ steps in the last hour." value={edit.skipIfWalked} onValueChange={(v) => setEdit((e) => ({ ...e, skipIfWalked: v }))} />
          <Toggle label="Stop when the step goal is reached" value={edit.stopAtGoal} onValueChange={(v) => setEdit((e) => ({ ...e, stopAtGoal: v }))} />
          <Field label="Message (optional)" value={edit.message} onChangeText={(v) => setEdit((e) => ({ ...e, message: v }))} placeholder="Stand up and walk for a few minutes." />
          {error ? <T color={c.danger}>{error}</T> : null}
          <Btn title="Save" onPress={save} />
          {w.reminders.some((r) => r.id === edit.id) ? <Btn kind="danger" title="Delete this reminder" style={{ marginTop: 10 }} onPress={() => { setWalk(deleteReminder(w, edit.id)); setEdit(null); setError(''); }} /> : null}
        </Card>
      ) : null}
      </Detail>
      <T dim small style={{ textAlign: 'center' }}>Skip and stop rules are checked when reminders are booked, which happens whenever the app is opened.</T>
    </Screen>
  );
}
