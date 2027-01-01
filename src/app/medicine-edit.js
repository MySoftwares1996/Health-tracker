import React, { useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSection } from '../state/store';
import { Screen, Card, T, Row, Btn, Chip, Choice, Field, Note, useTheme, t } from '../ui/kit';
import { doseAlarmsSupported, overlaySupported, canOverlay, openOverlaySettings } from '../services/alarmTone';
import { makeMedicine, FOODS, ALERTS, nextFreeTime, timesList, withoutTime, similarMedicines, normalize } from '../logic/medicineCore';
import { DateField, TimeField } from '../ui/Pickers';

const close = () => (router.canGoBack() ? router.back() : router.replace('/medicines'));

export default function MedicineEdit() {
  const { id } = useLocalSearchParams();
  const [meds, setMeds] = useSection('medicines');
  const c = useTheme();
  const existing = normalize(meds).items.find((x) => x.id === id);
  const [form, setForm] = useState(() => (existing
    ? { ...existing, stock: existing.stock ?? '', perDose: String(existing.perDose ?? 1), refillAt: String(existing.refillAt ?? 5), endDate: existing.endDate || '', timesText: '' }
    : { name: '', person: '', dose: '', times: ['08:00'], food: 'after', alert: 'notification', startDate: '', endDate: '', stock: '', perDose: '1', refillAt: '5', note: '', timesText: '' }));
  const [error, setError] = useState('');
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const times = timesList(form.times);
  const similar = form.name ? similarMedicines(meds, { id: existing?.id, name: form.name, person: form.person }) : [];

  const addTime = (x) => {
    const next = timesList([...times, String(x || '').trim() || nextFreeTime(times)]);
    if (next.length > times.length) { set({ times: next, timesText: '' }); setError(''); } else setError(t('That time is already on the list.'));
  };
  const save = () => {
    const pending = String(form.timesText || '').trim();
    const allTimes = pending ? timesList([...times, pending]) : times;     // a time picked but not added is not lost
    const r = makeMedicine({ ...form, id: existing?.id, times: allTimes });
    if (r.error) { setError(t(r.error)); return; }
    setMeds((m) => {
      const s = normalize(m);
      return { ...s, items: existing ? s.items.map((x) => (x.id === existing.id ? { ...r.medicine, active: x.active, pauses: x.pauses } : x)) : [...s.items, r.medicine] };
    });
    close();
  };
  const remove = () => Alert.alert(t('Delete this medicine?'), existing.name, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => { setMeds((m) => { const s = normalize(m); return { ...s, items: s.items.filter((x) => x.id !== existing.id) }; }); close(); } },
  ]);

  return (
    <Screen edges={[]}>
      <Card>
        <Field label="Name" value={form.name} onChangeText={(v) => set({ name: v })} placeholder="e.g. Metformin" />
        {similar.length ? <T small color={c.warn}>{`${t('Already on the list')}: ${similar.map((x) => x.name).join(', ')}`}</T> : null}
        <Field label="Dose" value={form.dose} onChangeText={(v) => set({ dose: v })} placeholder="e.g. 500 mg, 1 tablet" />
        <Field label="For (leave empty for yourself)" value={form.person} onChangeText={(v) => set({ person: v })} />
      </Card>

      <Card title="Times">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {times.map((tm, i) => <Chip key={tm} label={`${tm}  ✕`} on onPress={() => set({ times: withoutTime(times, i) })} />)}
        </View>
        {Platform.OS === 'android' ? (
          <TimeField placeholder="+ Add a time" value="" onChange={addTime} />
        ) : (
          <Row>
            <View style={{ flex: 1 }}><TimeField placeholder="Pick a time" value={form.timesText} onChange={(v) => set({ timesText: v })} /></View>
            <Btn kind="plain" title="Add time" style={{ marginBottom: 10 }} onPress={() => addTime(form.timesText)} />
          </Row>
        )}
        <Choice options={FOODS} value={form.food} onChange={(v) => set({ food: v })} />
      </Card>

      <Card title="How to remind me">
        <Choice options={ALERTS.map((a) => ({ key: a.key, label: a.key === 'alarm' ? 'Alarm' : 'Notification' }))} value={form.alert === 'alarm' ? 'alarm' : 'notification'} onChange={(v) => set({ alert: v })} />
        {form.alert === 'alarm' ? (
          doseAlarmsSupported()
            ? <>
                <T small dim>At each time the phone rings like an alarm, full screen, with Taken, Skip and Snooze. It uses the ringtone and volume from Settings, Reminders.</T>
                {overlaySupported() && !canOverlay() ? (
                  <View style={{ marginTop: 10 }}>
                    <Note tone="warn" icon="⚠️">To open over the app you are using, allow “Display over other apps” for this app.</Note>
                    <Btn kind="plain" small title="Allow it" onPress={openOverlaySettings} />
                  </View>
                ) : null}
              </>
            : <Note tone="info" icon="ℹ️">Full-screen medicine alarms need the newest version of the app. Until then this medicine rings as a notification.</Note>
        ) : <T small dim>A normal notification with Taken and Skip buttons.</T>}
      </Card>

      <Card title="Dates and stock">
        <Row>
          <View style={{ flex: 1 }}><DateField label="Start" value={form.startDate} onChange={(v) => set({ startDate: v })} placeholder="Today" /></View>
          <View style={{ flex: 1 }}><DateField label="End (optional)" value={form.endDate} onChange={(v) => set({ endDate: v })} placeholder="Ongoing" /></View>
        </Row>
        <Row>
          <View style={{ flex: 1 }}><Field label="Tablets in stock" value={String(form.stock ?? '')} onChangeText={(v) => set({ stock: v })} keyboardType="decimal-pad" placeholder="Not tracked" /></View>
          <View style={{ flex: 1 }}><Field label="Per dose" value={form.perDose} onChangeText={(v) => set({ perDose: v })} keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Warn at" value={form.refillAt} onChangeText={(v) => set({ refillAt: v })} keyboardType="number-pad" /></View>
        </Row>
        <Field label="Note" value={form.note} onChangeText={(v) => set({ note: v })} multiline />
      </Card>

      {error ? <T color={c.danger} style={{ marginBottom: 10 }}>{error}</T> : null}
      <Btn title="Save" onPress={save} />
      {existing ? <Btn kind="danger" title="Delete" onPress={remove} style={{ marginTop: 10 }} /> : null}
    </Screen>
  );
}
