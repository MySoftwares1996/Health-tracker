import React, { useState } from 'react';
import { View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useStore } from '../state/store';
import { Screen, Card, T, Btn, Chip, Choice, ListItem, Pill, Empty, useTheme, t } from '../ui/kit';
import { ME, peopleOf } from '../logic/healthMeasures';
import { doctorReport, doctorReportPdf } from '../logic/doctorReport';
import { shareHealthSummary } from '../logic/healthSummary';
import { alertTr } from '../logic/alertTr';
import { shortDate } from '../logic/dateText';

export default function Report() {
  const { db } = useStore();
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
      const uri = `${FileSystem.cacheDirectory}Doctor-report-${String(r.person.name).replace(/[^A-Za-z0-9]+/g, '-')}.pdf`;
      await FileSystem.writeAsStringAsync(uri, base64, { encoding: 'base64' });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: t('Doctor report') });
      else alertTr('Summary saved', uri);
    } catch (e) {
      alertTr('Could not make the summary', e?.message || 'Try again.');
    } finally { setBusy(false); }
  };
  const shareSummary = async (n) => { setBusy(true); try { await shareHealthSummary(db, personId, n); } finally { setBusy(false); } };

  return (
    <Screen edges={[]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
        {people.map((p) => <Chip key={p.id} label={p.name} on={p.id === personId} onPress={() => setPersonId(p.id)} />)}
      </View>
      <Card title="Doctor report">
        <Choice options={[{ key: 30, label: '30 days' }, { key: 90, label: '90 days' }, { key: 180, label: '180 days' }]} value={days} onChange={setDays} />
        <T dim small>Latest readings with how they are judged, trends, and the medicines taken now with how regularly.</T>
        <Btn title={busy ? 'Making the PDF…' : 'Share as PDF'} disabled={busy} onPress={shareReport} style={{ marginTop: 10 }} />
      </Card>
      <Card title="Short summary">
        <T dim small>{"Each reading's lowest, average and highest, flagged values, doses taken, steps, water and sleep."}</T>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <Btn kind="plain" title="Last 7 days" disabled={busy} onPress={() => shareSummary(7)} />
          <Btn kind="plain" title="Last 30 days" disabled={busy} onPress={() => shareSummary(30)} />
        </View>
      </Card>
      <Card title="Preview">
        {r.latest.length ? r.latest.map((x) => <ListItem key={x.kind} title={t(x.label)} sub={`${x.text} · ${shortDate(x.at)}`} right={<Pill text={x.levelLabel} tone={x.tone} />} />) : <Empty>No readings yet.</Empty>}
        {r.trends.map((tr) => <T key={tr.kind} small dim>{`${t(tr.label)}: ${tr.n}× · ${t('avg')} ${tr.kind === 'bp' ? `${tr.avg}/${tr.avgDia}` : tr.avg} · ${tr.min}–${tr.max}`}</T>)}
        <T bold style={{ marginTop: 8 }}>Medicines now</T>
        {r.taking.length ? r.taking.map((m) => <T key={m.name} small>{`${m.name}${m.taken != null ? ` · ${m.taken}% ${t('taken')}` : ''}${m.missed ? ` · ${m.missed} ${t('missed')}` : ''}`}</T>) : <T small dim>None recorded in the app.</T>}
      </Card>
      <T dim small style={{ textAlign: 'center', color: c.dim }}>Readings were typed in by the person; ranges are general guides, not a diagnosis.</T>
    </Screen>
  );
}
