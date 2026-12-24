import React, { useState } from 'react';
import { shareText } from '../services/openOut';
import { Pressable, View } from 'react-native';
import { useStore } from '../state/store';
import { visitPrep } from '../logic/insightsCore';
import { Screen, Card, T, Btn, Chip, Field, Choice, Collapse, ListItem, Pill, Empty, useTheme, t } from '../ui/kit';
import { ME, peopleOf } from '../logic/healthMeasures';
import { doctorReport, doctorReportPdf } from '../logic/doctorReport';
import { shareHealthSummary } from '../logic/healthSummary';
import { sharePdfBase64 } from '../services/pdf';
import { alertTr } from '../logic/alertTr';
import { shortDate } from '../logic/dateText';

export default function Report() {
  const { db, update } = useStore();
  const [draft, setDraft] = useState('');
  const c = useTheme();
  const [personId, setPersonId] = useState(ME);
  const [days, setDays] = useState(90);
  const [busy, setBusy] = useState(false);
  const people = peopleOf(db);
  const r = doctorReport(db, personId, new Date(), days);

  const shareReport = async () => {
    setBusy(true);
    try {
      const { base64 } = await doctorReportPdf(db, personId, new Date(), days);
      await sharePdfBase64(base64, `Doctor-report-${r.person.name}`, 'Doctor report');
    } catch (e) {
      alertTr('Could not make the summary', e?.message || 'Try again.');
    } finally { setBusy(false); }
  };
  const questions = db.settings?.visitQuestions || [];
  const setQuestions = (list) => update((d) => ({ ...d, settings: { ...d.settings, visitQuestions: list } }));
  const addQuestion = () => { const q = draft.trim(); if (q) { setQuestions([...questions, q].slice(0, 20)); setDraft(''); } };
  const shareVisit = () => shareText(visitPrep(db, personId, questions, new Date()).text);
  const shareSummary = async (n) => { setBusy(true); try { await shareHealthSummary(db, personId, n); } finally { setBusy(false); } };

  return (
    <Screen edges={[]}>
      {people.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {people.map((p) => <Chip key={p.id} label={p.name} on={p.id === personId} onPress={() => setPersonId(p.id)} />)}
      </View> : null}
      <Card>
        <T dim style={{ marginBottom: 8 }}>A PDF with the latest readings, trends and the medicines taken now.</T>
        <Choice options={[{ key: 30, label: '30 days' }, { key: 90, label: '90 days' }, { key: 180, label: '180 days' }]} value={days} onChange={setDays} />
        <Btn title={busy ? 'Making the PDF…' : 'Share with my doctor'} icon="📤" disabled={busy} onPress={shareReport} style={{ marginTop: 6 }} />
        <Btn kind="plain" title="Short text summary (7 days)" disabled={busy} onPress={() => shareSummary(7)} style={{ marginTop: 8 }} />
      </Card>
      <Card title="Before the visit">
        <T dim style={{ marginBottom: 8 }}>Write what you want to ask. The notes you share hold your readings, medicines and these questions.</T>
        {questions.map((q, i) => (
          <View key={`${i}${q}`} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }}>
            <T style={{ flex: 1 }}>{`${i + 1}. ${q}`}</T>
            <Pressable accessibilityRole="button" accessibilityLabel={`${t('Remove')} ${q}`} hitSlop={10} onPress={() => setQuestions(questions.filter((_, j) => j !== i))} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}><T color={c.danger}>✕</T></Pressable>
          </View>
        ))}
        <Field value={draft} onChangeText={setDraft} placeholder="e.g. Is my dose still right?" />
        <Btn kind="plain" title="Add question" icon="+" disabled={!draft.trim()} onPress={addQuestion} />
        <Btn title="Share visit notes" icon="📤" onPress={shareVisit} style={{ marginTop: 8 }} />
      </Card>
      <Collapse title="What the doctor will see">
        <Card>
          {r.latest.length ? r.latest.map((x) => <ListItem key={x.kind} title={t(x.label)} sub={`${x.text} · ${shortDate(x.at)}`} right={<Pill text={x.levelLabel} tone={x.tone} />} />) : <Empty icon="🩺">No readings yet.</Empty>}
          <T bold style={{ marginTop: 8 }}>Medicines now</T>
          {r.taking.length ? r.taking.map((m) => <T key={m.name} small>{`${m.name}${m.taken != null ? ` · ${m.taken}% ${t('taken')}` : ''}${m.missed ? ` · ${m.missed} ${t('missed')}` : ''}`}</T>) : <T small dim>None recorded in the app.</T>}
        </Card>
      </Collapse>
      <T dim small style={{ textAlign: 'center', color: c.dim }}>Readings were typed in by the person; ranges are general guides, not a diagnosis.</T>
    </Screen>
  );
}
