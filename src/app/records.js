import React, { useState } from 'react';
import { dayKey } from '../logic/medicineCore';
import { openCall } from '../services/openOut';
import { Alert, Image, Pressable, ScrollView, View, Modal } from 'react-native';
import { useSection } from '../state/store';
import { Screen, Card, T, Row, Btn, Chip, Choice, Field, ListItem, Empty, Collapse, Pill, useTheme, t } from '../ui/kit';
import AttachButtons from '../ui/AttachButtons';
import Detail from '../ui/Detail';
import { Glyph } from '../ui/icons';
import { openAttachment, deleteAttachment } from '../services/files';
import { recordsOf, groupByMonth, placeRecord, ageFrom } from '../logic/healthRecordsCore';
import { uid } from '../logic/storeCore';
import { shortDate } from '../logic/dateText';
import { DateField } from '../ui/Pickers';

const TYPES = [{ key: 'prescriptions', label: 'Prescription', icon: '💊' }, { key: 'reports', label: 'Report', icon: '🧪' }, { key: 'vaccinations', label: 'Vaccination', icon: '💉' }];
const iconOf = (k) => TYPES.find((x) => x.key === k)?.icon || '📄';
const today = () => dayKey(new Date());   // the phone's own date, not the UTC one (that would be yesterday in India until 5:30 am)

function PatientForm({ onSave, onCancel }) {
  const [p, setP] = useState({ name: '', relation: '', dob: '', bloodGroup: '' });
  return (
    <Card title="Add a person">
      <Field label="Name" value={p.name} onChangeText={(v) => setP((x) => ({ ...x, name: v }))} />
      <Row>
        <View style={{ flex: 1 }}><Field label="Relation" value={p.relation} onChangeText={(v) => setP((x) => ({ ...x, relation: v }))} placeholder="Self, Mother…" /></View>
        <View style={{ flex: 1 }}><DateField label="Date of birth" maximumDate={new Date()} value={p.dob} onChange={(v) => setP((x) => ({ ...x, dob: v }))} /></View>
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

const typeOf = (k) => TYPES.find((x) => x.key === k) || TYPES[0];
const longDate = (iso) => { const d = new Date(`${iso}T00:00:00`); return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };

/** A line of the viewer: a small grey label above the value. */
function Fact({ label, value, onPress }) {
  const c = useTheme();
  if (!value) return null;
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={{ marginBottom: 14 }}>
      <T small dim>{label}</T>
      <T bold color={onPress ? c.accent : undefined} style={{ fontSize: 18 }}>{value}</T>
    </Pressable>
  );
}

/** One record, read-only: what it is, when, who saw you, the notes, and the photos and PDFs, which open when tapped. */
function RecordView({ rec, onDoctor, onEdit, onDelete, onImage }) {
  const { doc, doctor, docType } = rec;
  const type = typeOf(docType);
  const c = useTheme();
  return (
    <>
      <Card>
        <Row style={{ marginBottom: 10 }}><Pill text={t(type.label)} tone="info" /></Row>
        <T bold style={{ fontSize: 24, marginBottom: 14 }}>{doc.title}</T>
        <Fact label="Date" value={doc.date ? longDate(doc.date) : ''} />
        <Fact label="Doctor" value={[doctor.name, doctor.speciality].filter(Boolean).join(' · ')} onPress={() => onDoctor(doctor)} />
        <Fact label="Hospital or clinic" value={doctor.hospital} />
        <Fact label="Notes" value={doc.notes} />
      </Card>
      <Card title={`Photos and PDFs${doc.attachments?.length ? ` (${doc.attachments.length})` : ''}`}>
        {doc.attachments?.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {doc.attachments.map((a) => (a.kind === 'pdf' ? (
              <Pressable key={a.id || a.uri} accessibilityRole="button" accessibilityLabel={`Open ${a.name}`} onPress={() => openAttachment(a)}
                style={({ pressed }) => ({ width: 104, height: 104, borderRadius: 14, backgroundColor: c.danger + '18', alignItems: 'center', justifyContent: 'center', padding: 6, opacity: pressed ? 0.55 : 1 })}>
                <Glyph name="document-text" size={34} color={c.danger} />
                <T small numberOfLines={2} style={{ textAlign: 'center', marginTop: 4 }}>PDF · tap to open</T>
              </Pressable>
            ) : (
              <Pressable key={a.id || a.uri} accessibilityRole="button" accessibilityLabel={`View ${a.name}`} onPress={() => onImage(a)} style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}>
                <Image source={{ uri: a.uri }} style={{ width: 104, height: 104, borderRadius: 14, backgroundColor: c.track }} resizeMode="cover" />
              </Pressable>
            )))}
          </View>
        ) : <Empty icon="🗂">No files on this record.</Empty>}
      </Card>
      <Btn title="Edit this record" icon="✏️" onPress={onEdit} style={{ marginBottom: 10 }} />
      <Btn kind="danger" title="Delete this record" onPress={onDelete} />
    </>
  );
}

/** One doctor: the details, a Call button, and every record from that doctor. */
function DoctorView({ doctor, patient, onRecord }) {
  const rows = recordsOf(patient).filter((r) => r.doctor.id === doctor.id);
  return (
    <>
      <Card>
        <T bold style={{ fontSize: 24, marginBottom: 14 }}>{doctor.name}</T>
        <Fact label="Speciality" value={doctor.speciality} />
        <Fact label="Hospital or clinic" value={doctor.hospital} />
        <Fact label="Phone" value={doctor.phone} />
        {doctor.phone ? <Btn title="Call" icon="📞" onPress={() => openCall(`tel:${String(doctor.phone).replace(/[^0-9+]/g, '')}`)} /> : null}
      </Card>
      <Card title={`Records (${rows.length})`}>
        {rows.length ? rows.map((r) => (
          <ListItem key={r.doc.id} icon={iconOf(r.docType)} title={r.doc.title} sub={[shortDate(r.doc.date), r.doc.attachments?.length ? `📎 ${r.doc.attachments.length}` : ''].filter(Boolean).join(' · ')} onPress={() => onRecord(r)} right={<Glyph name="chevron-forward" size={18} color="#8E8E93" />} />
        )) : <Empty icon="🗂">No records from this doctor yet.</Empty>}
      </Card>
    </>
  );
}

export default function Records() {
  const [hr, setHr] = useSection('healthRecords');
  const c = useTheme();
  const patients = hr?.patients || [];
  const [pid, setPid] = useState(patients[0]?.id || null);
  const [mode, setMode] = useState(null);          // 'person' | 'doctor' | { record }
  const [view, setView] = useState(null);          // { rec } | { doctor } : what is open in the viewer
  const [img, setImg] = useState(null);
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

  const [showAllRecords, setShowAllRecords] = useState(false);
  const allGroups = patient ? groupByMonth(recordsOf(patient)) : [];
  // The newest 40 records first; older ones on request, so a long history does not slow the screen.
  const totalRows = allGroups.reduce((n, g) => n + g.rows.length, 0);
  const groups = showAllRecords ? allGroups : (() => { let left = 40; return allGroups.map((g) => { const rows = g.rows.slice(0, Math.max(0, left)); left -= rows.length; return { ...g, rows }; }).filter((g) => g.rows.length); })();
  return (
    <Screen edges={[]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 12 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
        {patients.map((p) => <Chip key={p.id} label={p.name} on={patient?.id === p.id} onPress={() => { setPid(p.id); setMode(null); }} />)}
        <Chip label="+ Person" onPress={() => setMode('person')} />
      </ScrollView>
      {!patient && mode !== 'person' ? <Card><Empty icon="🗂">Keep prescriptions, lab reports and vaccinations for each person in the family, with photos or PDFs.</Empty></Card> : null}

      {patient ? (
        <>
          <Card title={patient.name} right={<T small dim>{[patient.relation, ageFrom(patient.dob) != null ? `${ageFrom(patient.dob)} ${t('years')}` : ''].filter(Boolean).join(' · ')}</T>}>
            <T small dim>Doctors</T>
            {(patient.doctors || []).map((d) => <ListItem key={d.id} icon="🩺" title={d.name} sub={[d.speciality, d.hospital].filter(Boolean).join(' · ')} onPress={() => setView({ doctor: d })} right={<Glyph name="chevron-forward" size={18} color={c.dim} />} />)}
            <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
              <Btn small kind="plain" title="+ Doctor" onPress={() => setMode('doctor')} />
              <Btn small title="+ Record" disabled={!(patient.doctors || []).length}
                onPress={() => setMode({ record: { docType: 'prescriptions', doctorId: patient.doctors?.[0]?.id, title: '', date: today(), notes: '', attachments: [] } })} />
            </Row>
          </Card>
          {groups.length ? groups.map((g) => (
            <Card key={g.key} title={g.label}>
              {g.rows.map(({ doc, doctor, docType }) => (
                <ListItem key={doc.id} icon={iconOf(docType)} title={doc.title} onPress={() => setView({ rec: { doc, doctor, docType } })} right={<Glyph name="chevron-forward" size={18} color={c.dim} />}
                  sub={[shortDate(doc.date), doctor.name, doc.attachments?.length ? `📎 ${doc.attachments.length}` : ''].filter(Boolean).join(' · ')} />
              ))}
            </Card>
          )) : <Card><Empty icon="🗂">No records yet.</Empty></Card>}
          {!showAllRecords && totalRows > 40 ? <Btn kind="plain" title={`Show older records (${totalRows - 40} more)`} onPress={() => setShowAllRecords(true)} /> : null}
          <Collapse title="Manage this person"><Btn kind="danger" title={`${t('Delete')} ${patient.name}`} onPress={deletePerson} /></Collapse>
        </>
      ) : null}
      <T dim small style={{ textAlign: 'center', color: c.dim, marginTop: 10 }}>Files are kept on this phone only.</T>

      <Detail open={!!mode} title={mode === 'person' ? 'Add a person' : mode === 'doctor' ? 'Add a doctor' : mode?.record?.id ? 'Edit record' : 'New record'} onClose={() => setMode(null)}>
        {mode === 'person' ? <PatientForm onCancel={() => setMode(null)} onSave={(p) => { setPatients((list) => [...list, p]); setPid(p.id); setMode(null); }} /> : null}
        {mode === 'doctor' && patient ? <DoctorForm onCancel={() => setMode(null)} onSave={(d) => { setPatients((list) => list.map((p) => (p.id === patient.id ? { ...p, doctors: [...(p.doctors || []), d] } : p))); setMode(null); }} /> : null}
        {mode?.record && patient ? <RecordForm key={mode.record.id || 'new'} patient={patient} start={mode.record} onCancel={() => setMode(null)} onSave={saveRecord} onDelete={mode.record.id ? () => deleteRecord(mode.record) : null} /> : null}
      </Detail>
      <Detail open={!!view} title={view?.rec ? typeOf(view.rec.docType).label : 'Doctor'} onClose={() => setView(null)}>
        {view?.rec && patient ? (
          <RecordView rec={view.rec} onImage={setImg}
            onDoctor={(d) => setView({ doctor: d })}
            onEdit={() => { const { doc, doctor, docType } = view.rec; setView(null); setMode({ record: { ...doc, doctorId: doctor.id, docType } }); }}
            onDelete={() => { const { doc, docType } = view.rec; setView(null); deleteRecord({ ...doc, docType }); }} />
        ) : null}
        {view?.doctor && patient ? <DoctorView doctor={view.doctor} patient={patient} onRecord={(r) => setView({ rec: r })} /> : null}
      </Detail>
      <Modal visible={!!img} transparent animationType="fade" onRequestClose={() => setImg(null)}>
        <Pressable accessibilityLabel="Close picture" onPress={() => setImg(null)} style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}>
          {img ? <Image source={{ uri: img.uri }} style={{ flex: 1 }} resizeMode="contain" /> : null}
          <T color="#fff" style={{ position: 'absolute', top: 50, right: 20, fontSize: 18, fontWeight: '700' }}>Close</T>
        </Pressable>
      </Modal>
    </Screen>
  );
}
