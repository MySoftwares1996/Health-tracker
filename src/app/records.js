import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useSection } from '../state/store';
import { Screen, Card, T, Row, Btn, Chip, Choice, Field, ListItem, Empty, useTheme, t } from '../ui/kit';
import AttachButtons from '../ui/AttachButtons';
import { openAttachment, deleteAttachment } from '../services/files';
import { recordsOf, groupByMonth, placeRecord, ageFrom, initialsOf } from '../logic/healthRecordsCore';
import { uid } from '../logic/storeCore';
import { shortDate } from '../logic/dateText';
import { DateField } from '../ui/Pickers';

const TYPES = [{ key: 'prescriptions', label: 'Prescription', icon: '💊' }, { key: 'reports', label: 'Report', icon: '🧪' }, { key: 'vaccinations', label: 'Vaccination', icon: '💉' }];
const iconOf = (k) => TYPES.find((x) => x.key === k)?.icon || '📄';
const today = () => new Date().toISOString().slice(0, 10);

function PatientForm({ onSave, onCancel }) {
  const [p, setP] = useState({ name: '', relation: '', dob: '', bloodGroup: '' });
  return (
    <Card title="Add a person">
      <Field label="Name" value={p.name} onChangeText={(v) => setP((x) => ({ ...x, name: v }))} />
      <Row>
        <View style={{ flex: 1 }}><Field label="Relation" value={p.relation} onChangeText={(v) => setP((x) => ({ ...x, relation: v }))} placeholder="Self, Mother…" /></View>
        <View style={{ flex: 1 }}><DateField label="Date of birth" value={p.dob} onChange={(v) => setP((x) => ({ ...x, dob: v }))} /></View>
      </Row>
      <Row><Btn title="Save" disabled={!p.name.trim()} onPress={() => onSave({ ...p, id: uid(), name: p.name.trim(), doctors: [] })} /><Btn kind="plain" title="Cancel" onPress={onCancel} /></Row>
    </Card>
  );
}

function DoctorForm({ onSave, onCancel }) {
  const [d, setD] = useState({ name: '', speciality: '', hospital: '', phone: '' });
  const set = (x) => setD((cur) => ({ ...cur, ...x }));
  return (
    <Card title="Add a doctor">
      <Row>
        <View style={{ flex: 1 }}><Field label="Doctor" value={d.name} onChangeText={(v) => set({ name: v })} placeholder="Dr. …" /></View>
        <View style={{ flex: 1 }}><Field label="Speciality" value={d.speciality} onChangeText={(v) => set({ speciality: v })} /></View>
      </Row>
      <Row>
        <View style={{ flex: 1 }}><Field label="Hospital / clinic" value={d.hospital} onChangeText={(v) => set({ hospital: v })} /></View>
        <View style={{ flex: 1 }}><Field label="Phone" value={d.phone} onChangeText={(v) => set({ phone: v })} keyboardType="phone-pad" /></View>
      </Row>
      <Row><Btn title="Save" disabled={!d.name.trim()} onPress={() => onSave({ ...d, id: uid(), name: d.name.trim(), prescriptions: [], reports: [], vaccinations: [] })} /><Btn kind="plain" title="Cancel" onPress={onCancel} /></Row>
    </Card>
  );
}

function RecordForm({ patient, start, onSave, onCancel, onDelete }) {
  const c = useTheme();
  const [r, setR] = useState(start);
  const set = (x) => setR((cur) => ({ ...cur, ...x }));
  const ok = r.title.trim() && r.doctorId && /^\d{4}-\d{2}-\d{2}$/.test(r.date);
  return (
    <Card title={start.id ? 'Edit record' : 'New record'}>
      <Choice options={TYPES.map((x) => ({ key: x.key, label: `${x.icon} ${t(x.label)}` }))} value={r.docType} onChange={(v) => set({ docType: v })} />
      <T small dim>Doctor</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>
        {(patient.doctors || []).map((d) => <Chip key={d.id} label={d.name} on={r.doctorId === d.id} onPress={() => set({ doctorId: d.id })} />)}
      </View>
      <Field label="Title" value={r.title} onChangeText={(v) => set({ title: v })} placeholder="e.g. Blood test, Fever visit" />
      <DateField label="Date" value={r.date} onChange={(v) => set({ date: v })} />
      <Field label="Notes" value={r.notes} onChangeText={(v) => set({ notes: v })} multiline />
      {(r.attachments || []).map((a, i) => (
        <Row key={a.id || a.uri}><Btn small kind="plain" title={`${a.kind === 'pdf' ? '📄' : '🖼️'} ${a.name}`} onPress={() => openAttachment(a)} /><Btn small kind="plain" title="✕" onPress={() => set({ attachments: r.attachments.filter((_, j) => j !== i) })} /></Row>
      ))}
      <AttachButtons onPicked={(a) => set({ attachments: [...(r.attachments || []), { id: uid(), ...a }] })} />
      {!r.doctorId ? <T small color={c.warn}>Pick the doctor (add one first if needed).</T> : null}
      <Row style={{ flexWrap: 'wrap' }}>
        <Btn title="Save" disabled={!ok} onPress={() => onSave(r)} />
        <Btn kind="plain" title="Cancel" onPress={onCancel} />
        {onDelete ? <Btn kind="danger" title="Delete" onPress={onDelete} /> : null}
      </Row>
    </Card>
  );
}

export default function Records() {
  const [hr, setHr] = useSection('healthRecords');
  const c = useTheme();
  const patients = hr?.patients || [];
  const [pid, setPid] = useState(patients[0]?.id || null);
  const [mode, setMode] = useState(null);          // 'person' | 'doctor' | { record }
  const patient = patients.find((p) => p.id === pid) || patients[0] || null;
  const setPatients = (fn) => setHr((s) => ({ ...(s || {}), patients: fn(s?.patients || []) }));

  const saveRecord = (r) => {
    const doc = { id: r.id || uid(), title: r.title.trim(), date: r.date, notes: r.notes || '', attachments: r.attachments || [] };
    setPatients((list) => placeRecord(list, patient.id, doc, r.doctorId, r.docType));
    setMode(null);
  };
  const deleteRecord = (r) => Alert.alert(t('Delete this record?'), r.title, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => {
      setPatients((list) => list.map((p) => (p.id !== patient.id ? p : { ...p, doctors: p.doctors.map((d) => ({ ...d, [r.docType]: (d[r.docType] || []).filter((x) => x.id !== r.id) })) })));
      (r.attachments || []).forEach(deleteAttachment); setMode(null);
    } },
  ]);
  const deletePerson = () => Alert.alert(t('Delete this person and all their records?'), patient.name, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => { recordsOf(patient).forEach((r) => (r.doc.attachments || []).forEach(deleteAttachment)); setPatients((list) => list.filter((p) => p.id !== patient.id)); setPid(null); } },
  ]);

  const groups = patient ? groupByMonth(recordsOf(patient)) : [];
  return (
    <Screen edges={[]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {patients.map((p) => <Chip key={p.id} label={`${initialsOf(p.name)} · ${p.name}`} on={patient?.id === p.id} onPress={() => { setPid(p.id); setMode(null); }} />)}
        <Chip label="+ Person" onPress={() => setMode('person')} />
      </View>
      {mode === 'person' ? <PatientForm onCancel={() => setMode(null)} onSave={(p) => { setPatients((list) => [...list, p]); setPid(p.id); setMode(null); }} /> : null}
      {!patient && mode !== 'person' ? <Card><Empty>Keep prescriptions, lab reports and vaccinations for each person in the family, with photos or PDFs.</Empty></Card> : null}

      {patient ? (
        <>
          <Card title={patient.name} right={<T small dim>{[patient.relation, ageFrom(patient.dob) != null ? `${ageFrom(patient.dob)} ${t('years')}` : ''].filter(Boolean).join(' · ')}</T>}>
            <T small dim>Doctors</T>
            {(patient.doctors || []).map((d) => <ListItem key={d.id} icon="🩺" title={d.name} sub={[d.speciality, d.hospital, d.phone].filter(Boolean).join(' · ')} />)}
            <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
              <Btn small kind="plain" title="+ Doctor" onPress={() => setMode('doctor')} />
              <Btn small title="+ Record" disabled={!(patient.doctors || []).length}
                onPress={() => setMode({ record: { docType: 'prescriptions', doctorId: patient.doctors?.[0]?.id, title: '', date: today(), notes: '', attachments: [] } })} />
            </Row>
          </Card>
          {mode === 'doctor' ? <DoctorForm onCancel={() => setMode(null)} onSave={(d) => { setPatients((list) => list.map((p) => (p.id === patient.id ? { ...p, doctors: [...(p.doctors || []), d] } : p))); setMode(null); }} /> : null}
          {mode?.record ? <RecordForm key={mode.record.id || 'new'} patient={patient} start={mode.record} onCancel={() => setMode(null)} onSave={saveRecord} onDelete={mode.record.id ? () => deleteRecord(mode.record) : null} /> : null}
          {groups.length ? groups.map((g) => (
            <Card key={g.key} title={g.label}>
              {g.rows.map(({ doc, doctor, docType }) => (
                <ListItem key={doc.id} icon={iconOf(docType)} title={doc.title} onPress={() => setMode({ record: { ...doc, doctorId: doctor.id, docType } })}
                  sub={[shortDate(doc.date), doctor.name, doc.attachments?.length ? `📎 ${doc.attachments.length}` : ''].filter(Boolean).join(' · ')} />
              ))}
            </Card>
          )) : <Card><Empty>No records yet.</Empty></Card>}
          <Btn kind="danger" title={`${t('Delete')} ${patient.name}`} onPress={deletePerson} style={{ marginTop: 6 }} />
        </>
      ) : null}
      <T dim small style={{ textAlign: 'center', color: c.dim, marginTop: 10 }}>Files are kept on this phone only.</T>
    </Screen>
  );
}
