import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useStore } from '../state/store';
import { Screen, Card, T, Row, Btn, ListItem, Pill, Empty, useTheme, t } from '../ui/kit';
import { trf } from '../logic/i18n';
import { familyPeople, personView, countsLine, initialsOf, healthPackSpec, UPCOMING_DAYS } from '../logic/familyCore';
import { shareSpec } from '../services/pdf';

const ROUTE = { Medicines: '/medicines', HealthRecords: '/records', Documents: '/documents', Insurance: '/insurance' };

function Avatar({ name, color }) {
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: color + '33', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
      <T bold color={color}>{initialsOf(name)}</T>
    </View>
  );
}

function Section({ title, rows, tone }) {
  if (!rows.length) return null;
  return (
    <Card title={`${t(title)} (${rows.length})`}>
      {rows.map((r) => (
        <ListItem key={r.key} title={r.title} sub={r.sub} onPress={() => router.push(ROUTE[r.tool] || '/menu')}
          right={tone(r) ? <Pill text={tone(r).text} tone={tone(r).tone} /> : null} />
      ))}
    </Card>
  );
}

export default function Family() {
  const { db } = useStore();
  const c = useTheme();
  const [key, setKey] = useState(null);
  const [busy, setBusy] = useState(false);
  const people = familyPeople(db);

  if (key) {
    const v = personView(db, key, new Date(), t);
    const soon = (r) => (r.daysLeft != null && r.daysLeft < 0 ? { text: 'Expired', tone: 'danger' } : r.daysLeft != null && r.daysLeft <= UPCOMING_DAYS ? { text: `${r.daysLeft} ${t('days')}`, tone: 'warn' } : null);
    const share = async () => { setBusy(true); try { await shareSpec(healthPackSpec(db, key, new Date(), t), `Health-pack-${v.person.name}`); } finally { setBusy(false); } };
    return (
      <Screen edges={[]}>
        <Card>
          <Row>
            <Avatar name={v.person.name} color={c.accent} />
            <View style={{ flex: 1 }}><T bold style={{ fontSize: 20 }}>{v.person.name}</T>{v.person.relation ? <T dim>{t(v.person.relation)}</T> : null}</View>
            <Btn small kind="plain" title="All people" onPress={() => setKey(null)} />
          </Row>
          <Btn title={busy ? 'Making the PDF…' : 'Share health pack (PDF)'} disabled={busy} onPress={share} style={{ marginTop: 10 }} />
        </Card>
        <Section title="Medicines" rows={v.medicines} tone={(r) => (r.active ? null : { text: 'Paused', tone: 'textDim' })} />
        <Section title="Documents" rows={v.documents} tone={soon} />
        <Section title="Insurance" rows={v.insurance} tone={soon} />
        <Section title="Health records" rows={v.records} tone={() => null} />
        {!v.medicines.length && !v.documents.length && !v.insurance.length && !v.records.length ? <Card><Empty>Nothing saved for this person yet.</Empty></Card> : null}
      </Screen>
    );
  }

  return (
    <Screen edges={[]}>
      <T dim small style={{ marginBottom: 10 }}>Everyone the app knows about from Body readings, Doctor visits, Medicines, Important papers and Insurance, matched by name.</T>
      <Card>
        {people.length ? people.map((p) => (
          <ListItem key={p.key} icon={undefined} title={`${p.name}${p.relation && !p.self ? ` · ${t(p.relation)}` : ''}`} sub={countsLine(p, t, trf)} onPress={() => setKey(p.key)}
            right={p.upcoming ? <Pill text={`${p.upcoming} ${t('coming up')}`} tone="warn" /> : null} />
        )) : <Empty>No one yet.</Empty>}
      </Card>
    </Screen>
  );
}
