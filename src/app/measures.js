import React, { useState } from 'react';
import { plausibleHeight, canTypeHeight } from '../logic/bodyLimits';
import { Alert, ScrollView, View } from 'react-native';
import { useStore } from '../state/store';
import Detail from '../ui/Detail';
import { PickRow } from '../ui/Rows';
import { Glyph } from '../ui/icons';
import { Screen, Card, T, Row, Btn, Chip, Choice, Field, ListItem, Pill, Empty, Note, Collapse, useTheme, toneColor, t } from '../ui/kit';
import {
  ME, MEASURES, LEVELS, measureOf, peopleOf, contextOf, readValues, formatReading, addReading, removeReading, savePerson, removePerson,
  readingsOf, latestByKind, assessReading, changeFromPrevious, rangeLines, rangeBasis, withDefaults, isStale,
} from '../logic/healthMeasures';
import { FEVER_METHODS } from '../logic/healthStandards';
import { shortDate } from '../logic/dateText';
import { uid } from '../logic/storeCore';
import { DateField } from '../ui/Pickers';
import { dietFor } from '../logic/dietAdvice';

const GENDERS = [{ key: 'male', label: 'Male' }, { key: 'female', label: 'Female' }];

function PersonForm({ onSave, onCancel }) {
  const [p, setP] = useState({ name: '', relation: '', dob: '', gender: '', heightCm: '' });
  const set = (x) => setP((cur) => ({ ...cur, ...x }));
  return (
    <Card title="Add a family member">
      <Field label="Name" value={p.name} onChangeText={(v) => set({ name: v })} />
      <Field label="Relation" value={p.relation} onChangeText={(v) => set({ relation: v })} placeholder="e.g. Mother" />
      <DateField label="Date of birth" maximumDate={new Date()} value={p.dob} onChange={(v) => set({ dob: v })} hint="Ranges depend on age; adult ranges are used without it." />
      <Choice options={GENDERS} value={p.gender} onChange={(v) => set({ gender: v })} />
      <Field label="Height (cm)" value={p.heightCm} onChangeText={(v) => { if (canTypeHeight(v)) set({ heightCm: v }); }} keyboardType="decimal-pad" />
      <Row>
        <Btn title="Save" disabled={!p.name.trim()} onPress={() => onSave({ ...p, id: `p${uid()}`, name: p.name.trim(), heightCm: plausibleHeight(p.heightCm), dob: /^\d{4}-\d{2}-\d{2}$/.test(p.dob) ? p.dob : null })} />
        <Btn kind="plain" title="Cancel" onPress={onCancel} />
      </Row>
    </Card>
  );
}

/** The food guidance for a reading outside its range: eat more, cut down, and other tips. */
function PlanCard({ plan, c }) {
  return (
    <Card title={`Diet plan: ${plan.title}`}>
      <T bold color={c.ok} style={{ marginBottom: 4 }}>Eat more</T>
      {plan.eat.map((x, i) => <T key={i} style={{ marginBottom: 3 }}>{`• ${x}`}</T>)}
      <T bold color={c.danger} style={{ marginTop: 10, marginBottom: 4 }}>Cut down</T>
      {plan.limit.map((x, i) => <T key={i} style={{ marginBottom: 3 }}>{`• ${x}`}</T>)}
      <T bold style={{ marginTop: 10, marginBottom: 4 }}>Also</T>
      {plan.tips.map((x, i) => <T key={i} style={{ marginBottom: 3 }}>{`• ${x}`}</T>)}
      <T small dim style={{ marginTop: 10 }}>General guidance, not medical advice. Check with your doctor or a dietitian, especially with other conditions or medicines.</T>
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
  const [addOpen, setAddOpen] = useState(false);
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
    setAddOpen(false);
  };

  return (
    <Screen edges={[]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 12 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
        {people.map((p) => <Chip key={p.id} label={p.self ? `${p.name} (${t('you')})` : p.name} on={p.id === person.id} onPress={() => { setPersonId(p.id); setMsg(null); }} />)}
        <Chip label="+ Person" onPress={() => setAdding(true)} />
      </ScrollView>
      <Btn title="Add a reading" icon="+" onPress={() => { setMsg(null); setAddOpen(true); }} style={{ marginBottom: 12 }} />
      {msg ? <Note tone={msg.tone === 'danger' ? 'danger' : msg.tone === 'warn' ? 'warn' : 'ok'}>{msg.text}</Note> : null}

      {(() => {
        const rows = MEASURES.filter((x) => latest[x.key]).map((x) => {
          const r = latest[x.key];
          const res = assessReading(r, person, h);
          const ch = changeFromPrevious(h, person.id, x.key);
          const item = (
            <ListItem key={x.key} icon={x.icon} title={t(x.label)} onPress={() => setOpen(x.key)}
              sub={`${formatReading(x.key, r.v)} · ${shortDate(r.at)}${ch ? ` · ${t(ch.text)}` : ''}${isStale(r) ? ` · ${t('a week old')}` : ''}`}
              right={<Row gap={6}><Pill text={res.label} tone={res.tone} /><Glyph name="chevron-forward" size={16} color={c.dim} /></Row>} />
          );
          return { item, kind: x.key, level: res.level, bad: res.level !== 'normal' && res.level !== 'info' };
        });
        if (!rows.length) return <Card><Empty icon="🩺" hint="Tap Add a reading above: blood pressure, sugar, weight and more.">No readings yet.</Empty></Card>;
        const bad = rows.filter((r) => r.bad); const ok = rows.filter((r) => !r.bad);
        return (
          <>
            {bad.length ? <Card title={`${t('Needs attention')} (${bad.length})`}>{bad.map((r) => r.item)}<T small dim style={{ marginTop: 6 }}>Tap one to see the healthy range and its history.</T></Card> : null}
            {(() => {
              const seen = new Set();
              const plans = bad.map((r) => dietFor(r.kind, r.level)).filter((p) => p && !seen.has(p.title) && seen.add(p.title));
              return plans.map((p) => <PlanCard key={p.title} plan={p} c={c} />);
            })()}
            {ok.length ? (bad.length ? <Collapse title={`${t('In the healthy range')} (${ok.length})`}><Card>{ok.map((r) => r.item)}</Card></Collapse> : <Card title={`${t('Latest')}: ${person.name}`}>{ok.map((r) => r.item)}</Card>) : null}
          </>
        );
      })()}

      {!person.self ? (
        <Btn kind="danger" title={`${t('Remove')} ${person.name}`} onPress={() => Alert.alert(t('Remove this person and their readings?'), person.name, [
          { text: t('Cancel'), style: 'cancel' },
          { text: t('Remove'), style: 'destructive', onPress: () => { setH((x) => removePerson(x, person.id)); setPersonId(ME); } },
        ])} />
      ) : null}
      <Detail open={!!open} title={t(MEASURES.find((x) => x.key === open)?.label || '')} onClose={() => setOpen(null)}>
        {open && latest[open] ? (() => {
          const r = latest[open];
          const res = assessReading(r, person, h);
          const ch = changeFromPrevious(h, person.id, open);
          return (
            <>
              <Card>
                <Row style={{ marginBottom: 10 }}><Pill text={res.label} tone={res.tone} /></Row>
                <T bold style={{ fontSize: 34 }}>{formatReading(open, r.v)}</T>
                <T dim>{`${shortDate(r.at)}${ch ? ` · ${t(ch.text)}` : ''}${isStale(r) ? ` · ${t('a week old')}` : ''}`}</T>
                {res.detail ? <T style={{ marginTop: 10 }}>{res.detail}</T> : null}
              </Card>
              <Card title="Healthy ranges">
                {rangeLines(open, ctx).map((l, i) => <T key={i} color={toneColor(c, LEVELS[l.level]?.tone)} style={{ marginBottom: 4 }}>{`${t(l.label)}: ${l.text}`}</T>)}
              </Card>
              {(() => {
                const plan = dietFor(open, res.level);
                if (!plan) return null;
                return <PlanCard plan={plan} c={c} />;
              })()}
              <Card title="History">
                {readingsOf(h, person.id, open).slice(0, 20).map((rr) => (
                  <ListItem key={rr.id} title={formatReading(open, rr.v)} sub={`${shortDate(rr.at)}${rr.note ? ` · ${rr.note}` : ''}`}
                    right={<Btn small kind="plain" title="Remove" onPress={() => setH((hh) => removeReading(hh, rr.id))} />} />
                ))}
              </Card>
            </>
          );
        })() : null}
      </Detail>
      <Detail open={addOpen} title="Add a reading" onClose={() => setAddOpen(false)}>
      <Card>
        <T small dim style={{ marginBottom: 6 }}>What did you measure?</T>
        <PickRow title="Measure" value={kind} options={MEASURES.map((x) => ({ key: x.key, label: t(x.label) }))} onSelect={(k) => { setKind(k); setMsg(null); }} />
        <T small dim style={{ marginVertical: 8 }}>{t(rangeBasis(ctx))}</T>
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
      </Card>

      </Detail>
      <Detail open={adding} title="Add a person" onClose={() => setAdding(false)}>
        <PersonForm onCancel={() => setAdding(false)} onSave={(p) => { setH((x) => savePerson(x, p)); setPersonId(p.id); setAdding(false); }} />
      </Detail>
    </Screen>
  );
}
