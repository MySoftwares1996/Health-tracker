import React, { useState } from 'react';
import { openCall } from '../services/openOut';
import { View } from 'react-native';
import { useStore } from '../state/store';
import { Screen, Card, T, Row, Btn, Choice, Field, Collapse, useTheme, t } from '../ui/kit';
import { BLOOD_GROUPS, normalize, callUrl, filledContacts, medicinesLine, insuranceLine } from '../logic/emergencyCore';

function Line({ label, value }) {
  return value ? <View style={{ marginBottom: 8 }}><T small dim>{label}</T><T bold>{value}</T></View> : null;
}

export default function Emergency() {
  const { db, update } = useStore();
  const c = useTheme();
  const saved = normalize(db.emergency);
  const [edit, setEdit] = useState(!saved.bloodGroup && !filledContacts(saved).length);
  const [form, setForm] = useState(() => ({ ...saved, name: saved.name || db.profile?.displayName || '', medicines: saved.medicines || medicinesLine(db.medicines), ...(insuranceLine(db.insurance?.policies) && !saved.insurer ? insuranceLine(db.insurance?.policies) : {}) }));
  const set = (p) => setForm((f) => ({ ...f, ...p }));
  const setContact = (i, p) => setForm((f) => { const contacts = [...(f.contacts || [{}, {}])]; contacts[i] = { ...contacts[i], ...p }; return { ...f, contacts }; });
  const save = () => { update((d) => ({ ...d, emergency: normalize(form), profile: { ...d.profile, bloodGroup: normalize(form).bloodGroup || d.profile?.bloodGroup, allergies: form.allergies, conditions: form.conditions } })); setEdit(false); };

  if (!edit) {
    const e = saved;
    return (
      <Screen edges={[]}>
        <Card style={{ borderWidth: 2, borderColor: c.danger }}>
          <T bold style={{ fontSize: 22, marginBottom: 8 }}>{e.name || t('Emergency info')}</T>
          {e.bloodGroup ? <T bold color={c.danger} style={{ fontSize: 34 }}>{e.bloodGroup}</T> : null}
          <Line label={t('Allergies')} value={e.allergies} />
          <Line label={t('Conditions')} value={e.conditions} />
          <Line label={t('Medicines')} value={e.medicines} />
          <Line label={t('Insurance')} value={[e.insurer, e.policyNo].filter(Boolean).join(' · ')} />
        </Card>
        <Card title="People to call">
          {filledContacts(e).map((ct, i) => <Row key={i} style={{ justifyContent: 'space-between', marginBottom: 8 }}><T>{`${ct.name}${ct.phone ? ` · ${ct.phone}` : ''}`}</T>{ct.phone ? <Btn small title="📞 Call" onPress={() => openCall(callUrl(ct.phone))} /> : null}</Row>)}
          {e.doctorName || e.doctorPhone ? <Row style={{ justifyContent: 'space-between' }}><T>{`${t('Doctor')}: ${e.doctorName}${e.doctorPhone ? ` · ${e.doctorPhone}` : ''}`}</T>{e.doctorPhone ? <Btn small title="📞 Call" onPress={() => openCall(callUrl(e.doctorPhone))} /> : null}</Row> : null}
        </Card>
        <Btn kind="plain" title="Edit" onPress={() => setEdit(true)} />
      </Screen>
    );
  }

  return (
    <Screen edges={[]}>
      <Card>
        <Field label="Name" value={form.name} onChangeText={(v) => set({ name: v })} />
        <T small dim>Blood group</T>
        <Choice options={BLOOD_GROUPS.map((b) => ({ key: b, label: b }))} value={form.bloodGroup} onChange={(v) => set({ bloodGroup: v })} />
        <Field label="Allergies" value={form.allergies} onChangeText={(v) => set({ allergies: v })} />
        <Field label="Conditions" value={form.conditions} onChangeText={(v) => set({ conditions: v })} />
        <Field label="Medicines" value={form.medicines} onChangeText={(v) => set({ medicines: v })} multiline hint="Filled in from your Medicines list; edit as you like." />
      </Card>
      <Card title="People to call">
        {[0, 1].map((i) => (
          <Row key={i}>
            <View style={{ flex: 1 }}><Field label="Name" value={form.contacts?.[i]?.name} onChangeText={(v) => setContact(i, { name: v })} /></View>
            <View style={{ flex: 1 }}><Field label="Phone" value={form.contacts?.[i]?.phone} onChangeText={(v) => setContact(i, { phone: v })} keyboardType="phone-pad" /></View>
          </Row>
        ))}
      </Card>
      <Collapse title="Doctor and insurance (optional)"><Card>
        <Row>
          <View style={{ flex: 1 }}><Field label="Doctor" value={form.doctorName} onChangeText={(v) => set({ doctorName: v })} /></View>
          <View style={{ flex: 1 }}><Field label="Doctor's phone" value={form.doctorPhone} onChangeText={(v) => set({ doctorPhone: v })} keyboardType="phone-pad" /></View>
        </Row>
        <Row>
          <View style={{ flex: 1 }}><Field label="Insurer" value={form.insurer} onChangeText={(v) => set({ insurer: v })} /></View>
          <View style={{ flex: 1 }}><Field label="Policy no." value={form.policyNo} onChangeText={(v) => set({ policyNo: v })} /></View>
        </Row>
      </Card></Collapse>
      <Btn title="Save" onPress={save} />
    </Screen>
  );
}
