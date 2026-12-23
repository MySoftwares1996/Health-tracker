import React, { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useStore } from '../state/store';
import Detail from '../ui/Detail';
import { Glyph } from '../ui/icons';
import { Screen, Card, T, Row, Btn, Chip, Field, ListItem, Pill, Empty, Collapse, useTheme, toneColor, t } from '../ui/kit';
import { ME, peopleOf, withDefaults, measureOf } from '../logic/healthMeasures';
import { toReport, readingsFromReport, compareReports, overallVerdict, simpleGroups, labLevel, levelWord } from '../logic/labReports';
import { shortDate } from '../logic/dateText';
import { DateField } from '../ui/Pickers';

const STANDARD = ['sugarFasting', 'sugarPP', 'hba1c', 'cholTotal', 'ldl', 'hdl', 'tg', 'hb', 'creatinine'];
const LEVEL_TONE = { low: 'warn', high: 'danger', normal: 'ok', info: 'textDim' };
const num = (s) => { const n = Number(String(s ?? '').replace(',', '.').trim()); return String(s ?? '').trim() && Number.isFinite(n) ? n : null; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function ReportForm({ onSave, onCancel }) {
  const c = useTheme();
  const [head, setHead] = useState({ date: today(), lab: '' });
  const [rows, setRows] = useState([]);
  const add = (key) => setRows((r) => [...r, { key, name: key ? measureOf(key).label : '', value: '', unit: key ? measureOf(key).unit : '', refLow: '', refHigh: '' }]);
  const set = (i, p) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const used = new Set(rows.map((r) => r.key).filter(Boolean));
  const ready = rows.some((r) => r.name.trim() && num(r.value) != null) && /^\d{4}-\d{2}-\d{2}$/.test(head.date);
  const save = () => onSave({
    report: { collectedOn: head.date, lab: head.lab.trim() },
    tests: rows.filter((r) => r.name.trim() && num(r.value) != null).map((r) => ({ name: r.name.trim(), value: num(r.value), unit: r.unit.trim(), refLow: num(r.refLow), refHigh: num(r.refHigh), standardKey: r.key || 'other' })),
  });
  return (
    <Card title="New lab report">
      <Row>
        <View style={{ flex: 1 }}><DateField label="Date" value={head.date} onChange={(v) => setHead((h) => ({ ...h, date: v }))} /></View>
        <View style={{ flex: 1 }}><Field label="Lab" value={head.lab} onChangeText={(v) => setHead((h) => ({ ...h, lab: v }))} /></View>
      </Row>
      <T small dim>Add the tests on the report</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>
        {STANDARD.filter((k) => !used.has(k)).map((k) => <Chip key={k} label={`+ ${t(measureOf(k).label)}`} onPress={() => add(k)} />)}
        <Chip label="+ Other test" onPress={() => add(null)} />
      </View>
      {rows.map((r, i) => (
        <View key={i} style={{ borderTopWidth: 0.5, borderColor: c.line, paddingTop: 8 }}>
          {r.key ? <T bold>{t(r.name)}</T> : <Field label="Test name" value={r.name} onChangeText={(v) => set(i, { name: v })} />}
          <Row>
            <View style={{ flex: 1.2 }}><Field label="Value" value={r.value} onChangeText={(v) => set(i, { value: v })} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><Field label="Unit" value={r.unit} onChangeText={(v) => set(i, { unit: v })} /></View>
            <View style={{ flex: 1 }}><Field label="Range from" value={r.refLow} onChangeText={(v) => set(i, { refLow: v })} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><Field label="to" value={r.refHigh} onChangeText={(v) => set(i, { refHigh: v })} keyboardType="decimal-pad" /></View>
          </Row>
          <Btn small kind="plain" title="Remove" onPress={() => setRows((x) => x.filter((_, j) => j !== i))} style={{ alignSelf: 'flex-end', marginBottom: 6 }} />
        </View>
      ))}
      <T small dim>Units as printed (mmol/L and µmol/L are converted). The printed range is used for tests the app has no range for.</T>
      <Row style={{ marginTop: 8 }}><Btn title="Save report" disabled={!ready} onPress={save} /><Btn kind="plain" title="Cancel" onPress={onCancel} /></Row>
    </Card>
  );
}

function Group({ title, rows, tone }) {
  const c = useTheme();
  return rows.length ? (
    <View style={{ marginBottom: 8 }}>
      <T bold color={toneColor(c, tone)}>{t(title)}</T>
      {rows.map((r) => <T key={r.key} small>{`${r.name}: ${r.prev} → ${r.now} ${r.unit}${r.pct != null ? ` (${r.pct > 0 ? '+' : ''}${r.pct}%)` : ''} · ${t(r.text)}`}</T>)}
    </View>
  ) : null;
}

export default function Labs() {
  const { db, update } = useStore();
  const c = useTheme();
  const [personId, setPersonId] = useState(ME);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(null);
  const [pair, setPair] = useState(null);           // [prevId, nowId]
  const people = peopleOf(db);
  const person = people.find((p) => p.id === personId) || people[0];
  const h = withDefaults(db.healthMeasures);
  const reports = h.reports.filter((r) => r.personId === person.id).sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const [nowId, prevId] = pair ? [pair[1], pair[0]] : [reports[0]?.id, reports[1]?.id];
  const present = reports.find((r) => r.id === nowId); const previous = reports.find((r) => r.id === prevId);
  const cmp = present && previous ? compareReports(previous, present, person, h.reports) : null;
  const verdict = cmp ? overallVerdict(cmp.rows) : null;
  const groups = cmp ? simpleGroups(cmp.rows) : null;

  const setH = (fn) => update((d) => ({ ...d, healthMeasures: fn(withDefaults(d.healthMeasures)) }));
  const save = (data) => {
    const report = toReport(data, { person });
    const readings = readingsFromReport(report);
    setH((x) => ({ ...x, reports: [...x.reports, report], readings: [...x.readings.filter((r) => !readings.some((n) => n.id === r.id)), ...readings] }));
    setAdding(false); setPair(null);
  };
  const remove = (r) => Alert.alert(t('Delete this report?'), `${r.lab || t('Blood test')} · ${shortDate(r.date)}`, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => { setH((x) => ({ ...x, reports: x.reports.filter((y) => y.id !== r.id), readings: x.readings.filter((y) => y.reportId !== r.id) })); setOpen(null); setPair(null); } },
  ]);
  const pick = (id) => { if (!pair) setPair([id, null]); else if (pair[1] == null && pair[0] !== id) setPair([pair[0], id].sort((a, b) => (reports.find((r) => r.id === a).date < reports.find((r) => r.id === b).date ? -1 : 1))); else setPair([id, null]); };

  return (
    <Screen edges={[]}>
      {people.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 12 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          {people.map((p) => <Chip key={p.id} label={p.name} on={p.id === person.id} onPress={() => { setPersonId(p.id); setPair(null); setOpen(null); }} />)}
        </ScrollView>
      ) : null}
      <Btn title="Add a lab report" icon="+" onPress={() => setAdding(true)} style={{ marginBottom: 12 }} />
      <Detail open={adding} title="New lab report" onClose={() => setAdding(false)}>
        {adding ? <ReportForm onCancel={() => setAdding(false)} onSave={save} /> : null}
      </Detail>

      <Card title="Reports" right={reports.length > 2 ? <T small dim>{pair ? t('Pick another to compare') : t('Pick two to compare')}</T> : null}>
        {reports.length ? reports.map((r) => {
          const out = r.tests.filter((x) => ['low', 'high'].includes(labLevel(x))).length;
          const chosen = pair ? pair.includes(r.id) : r.id === nowId || r.id === prevId;
          return (
            <View key={r.id}>
              <ListItem icon={chosen && reports.length > 1 ? '🔵' : '🧪'} title={`${r.lab || t('Blood test')} · ${shortDate(r.date)}`} sub={`${r.tests.length} ${t('tests')}${out ? ` · ${out} ${t('outside the range')}` : ''}`}
                onPress={() => setOpen(r.id)}
                right={reports.length > 2 ? <Btn small kind={chosen ? 'primary' : 'plain'} title="Compare" onPress={() => pick(r.id)} /> : <Glyph name="chevron-forward" size={16} color={c.dim} />} />
            </View>
          );
        }) : <Empty icon="🧪">Add two reports to see what changed between them.</Empty>}
      </Card>
      {verdict ? (
        <Card title={verdict.title}>
          <T small dim>{`${shortDate(previous.date)} → ${shortDate(present.date)}`}</T>
          <T style={{ marginVertical: 6 }}>{t(verdict.text)}</T>
          {cmp.warnings.map((w) => <T key={w} small color={c.warn}>{`⚠️ ${t(w)}`}</T>)}
          <Collapse title="See every change">
          <Group title="Got worse" rows={groups.worse} tone="danger" />
          <Group title="Got better" rows={groups.better} tone="ok" />
          <Group title="Still outside the range" rows={groups.problem} tone="warn" />
          <Group title="Fine" rows={groups.fine} tone="textDim" />
          </Collapse>
          <T small dim>{`${t('Outside the range')}: ${groups.outBefore} ${t('before')}, ${groups.outNow} ${t('now')}. ${t('Only changes larger than normal day-to-day variation count.')}`}</T>
        </Card>
      ) : null}

      <T dim small style={{ textAlign: 'center' }}>Common tests also appear in Body readings. A guide, not a diagnosis.</T>
      <Detail open={!!open} title="Blood test" onClose={() => setOpen(null)}>
        {open && reports.find((r) => r.id === open) ? (() => {
          const r = reports.find((x) => x.id === open);
          return (
            <>
              <Card>
                <T bold style={{ fontSize: 24 }}>{r.lab || t('Blood test')}</T>
                <T dim>{`${shortDate(r.date)} · ${r.tests.length} ${t('tests')}`}</T>
              </Card>
              <Card title="Results">
                {r.tests.map((x, i) => (
                  <ListItem key={i} title={x.name} sub={`${x.value} ${x.unit}${x.refLow != null || x.refHigh != null ? ` · range ${x.refLow ?? ''}–${x.refHigh ?? ''}` : ''}`}
                    right={<Pill text={levelWord(labLevel(x))} tone={LEVEL_TONE[labLevel(x)]} />} />
                ))}
              </Card>
              <Btn kind="danger" title="Delete report" onPress={() => remove(r)} />
            </>
          );
        })() : null}
      </Detail>
    </Screen>
  );
}
