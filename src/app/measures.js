import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useStore } from '../state/store';
import { Screen, Card, T, Row, Btn, Chip, Choice, Field, ListItem, Pill, Empty, useTheme, toneColor, t } from '../ui/kit';
import {
  ME, MEASURES, GROUPS, LEVELS, measureOf, peopleOf, contextOf, readValues, formatReading, addReading, removeReading, savePerson, removePerson,
  readingsOf, latestByKind, assessReading, changeFromPrevious, rangeLines, rangeBasis, withDefaults, isStale,
} from '../logic/healthMeasures';
import { FEVER_METHODS } from '../logic/healthStandards';
import { shortDate } from '../logic/dateText';
import { uid } from '../logic/storeCore';
import { DateField } from '../ui/Pickers';

const GENDERS = [{ key: 'male', label: 'Male' }, { key: 'female', label: 'Female' }];

function PersonForm({ onSave, onCancel }) {
  const [p, setP] = useState({ name: '', relation: '', dob: '', gender: '', heightCm: '' });
  const set = (x) => setP((cur) => ({ ...cur, ...x }));
  return (
    <Card title="Add a family member">
      <Field label="Name" value={p.name} onChangeText={(v) => set({ name: v })} />
      <Field label="Relation" value={p.relation} onChangeText={(v) => set({ relation: v })} placeholder="e.g. Mother" />
      <DateField label="Date of birth" value={p.dob} onChange={(v) => set({ dob: v })} hint="Ranges depend on age; adult ranges are used without it." />
      <Choice options={GENDERS} value={p.gender} onChange={(v) => set({ gender: v })} />
      <Field label="Height (cm)" value={p.heightCm} onChangeText={(v) => set({ heightCm: v })} keyboardType="decimal-pad" />
      <Row>
        <Btn title="Save" disabled={!p.name.trim()} onPress={() => onSave({ ...p, id: `p${uid()}`, name: p.name.trim(), heightCm: Number(p.heightCm) || null, dob: /^\d{4}-\d{2}-\d{2}$/.test(p.dob) ? p.dob : null })} />
        <Btn kind="plain" title="Cancel" onPress={onCancel} />
      </Row>
    </Card>
  );
}

export default function Measures() {
  const { db, update } = useStore();
  const c = useTheme();
  const [personId, setPersonId] = useState(ME);
  const [kind, setKind] = useState('bp');
  const [typed, setTyped] = useState({ unit: 'F', method: 'oral' });
  const [msg, setMsg] = useState(null);
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const h = withDefaults(db.healthMeasures);
  const people = peopleOf(db);
  const person = people.find((p) => p.id === personId) || people[0];
  const ctx = contextOf(person);
  const m = measureOf(kind);
  const latest = latestByKind(h, person.id);
  const setH = (fn) => update((d) => ({ ...d, healthMeasures: fn(d.healthMeasures) }));

  const save = () => {
    const r = readValues(kind, typed);
    if (r.error) { setMsg({ text: t(r.error), tone: 'danger' }); return; }
    const reading = { id: uid(), personId: person.id, kind, v: r.v, at: new Date().toISOString(), ...(typed.note ? { note: typed.note } : {}) };
    setH((x) => addReading(x, reading));
    const res = assessReading(reading, person, h);
    setMsg({ text: `${formatReading(kind, r.v)} · ${t(res.label)}${res.detail ? `\n${t(res.detail)}` : ''}${r.corrected ? `\n${t('Read as')} ${r.reading?.c} °C` : ''}`, tone: res.tone });
    setTyped({ unit: typed.unit, method: typed.method });
  };

  return (
    <Screen edges={[]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {people.map((p) => <Chip key={p.id} label={p.self ? `${p.name} (${t('you')})` : p.name} on={p.id === person.id} onPress={() => { setPersonId(p.id); setMsg(null); }} />)}
        <Chip label="+ Person" onPress={() => setAdding(true)} />
      </View>
      {adding ? <PersonForm onCancel={() => setAdding(false)} onSave={(p) => { setH((x) => savePerson(x, p)); setPersonId(p.id); setAdding(false); }} /> : null}

      <Card title="Add a reading" right={<T dim small>{t(rangeBasis(ctx))}</T>}>
        {GROUPS.map((g) => (
          <View key={g} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            {MEASURES.filter((x) => x.group === g).map((x) => <Chip key={x.key} label={`${x.icon} ${t(x.label)}`} on={x.key === kind} onPress={() => { setKind(x.key); setMsg(null); }} />)}
          </View>
        ))}
        <View style={{ height: 6 }} />
        {kind === 'temp' ? (
          <>
            <Choice options={[{ key: 'F', label: '°F' }, { key: 'C', label: '°C' }]} value={typed.unit} onChange={(v) => setTyped((x) => ({ ...x, unit: v }))} />
            <Choice options={FEVER_METHODS.map((f) => ({ key: f.key, label: f.label }))} value={typed.method} onChange={(v) => setTyped((x) => ({ ...x, method: v }))} />
          </>
        ) : null}
        <Row>
          {m.fields.map((f) => (
            <View key={f.key} style={{ flex: 1 }}>
              <Field label={kind === 'temp' ? `${t('Reading')} (°${typed.unit})` : f.label} value={typed[f.key] || ''} onChangeText={(v) => setTyped((x) => ({ ...x, [f.key]: v }))} keyboardType="decimal-pad" />
            </View>
          ))}
        </Row>
        <Field label="Note (optional)" value={typed.note || ''} onChangeText={(v) => setTyped((x) => ({ ...x, note: v }))} />
        <Btn title="Save reading" onPress={save} />
        {msg ? <T color={toneColor(c, msg.tone)} style={{ marginTop: 8 }}>{msg.text}</T> : null}
      </Card>

      <Card title={`${t('Latest')}: ${person.name}`}>
        {Object.keys(latest).length ? MEASURES.filter((x) => latest[x.key]).map((x) => {
          const r = latest[x.key];
          const res = assessReading(r, person, h);
          const ch = changeFromPrevious(h, person.id, x.key);
          const expanded = open === x.key;
          return (
            <View key={x.key}>
              <ListItem icon={x.icon} title={t(x.label)} onPress={() => setOpen(expanded ? null : x.key)}
                sub={`${formatReading(x.key, r.v)} · ${shortDate(r.at)}${ch ? ` · ${t(ch.text)}` : ''}${isStale(r) ? ` · ${t('a week old')}` : ''}`}
                right={<Pill text={res.label} tone={res.tone} />} />
              {expanded ? (
                <View style={{ paddingLeft: 32, paddingBottom: 8 }}>
                  {res.detail ? <T small dim>{res.detail}</T> : null}
                  <T small bold style={{ marginTop: 6 }}>Healthy ranges</T>
                  {rangeLines(x.key, ctx).map((l, i) => <T key={i} small color={toneColor(c, LEVELS[l.level]?.tone)}>{`${t(l.label)}: ${l.text}`}</T>)}
                  <T small bold style={{ marginTop: 6 }}>History</T>
                  {readingsOf(h, person.id, x.key).slice(0, 10).map((rr) => (
                    <Row key={rr.id} style={{ justifyContent: 'space-between' }}>
                      <T small>{`${shortDate(rr.at)} · ${formatReading(x.key, rr.v)}${rr.note ? ` · ${rr.note}` : ''}`}</T>
                      <Btn small kind="plain" title="✕" onPress={() => setH((hh) => removeReading(hh, rr.id))} />
                    </Row>
                  ))}
                </View>
              ) : null}
            </View>
          );
        }) : <Empty>No readings yet.</Empty>}
      </Card>

      {!person.self ? (
        <Btn kind="danger" title={`${t('Remove')} ${person.name}`} onPress={() => Alert.alert(t('Remove this person and their readings?'), person.name, [
          { text: t('Cancel'), style: 'cancel' },
          { text: t('Remove'), style: 'destructive', onPress: () => { setH((x) => removePerson(x, person.id)); setPersonId(ME); } },
        ])} />
      ) : null}
    </Screen>
  );
}
