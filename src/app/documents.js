import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useSection } from '../state/store';
import { Screen, Card, T, Row, Btn, Chip, Field, ListItem, Pill, Empty, Collapse, useTheme, t } from '../ui/kit';
import Detail from '../ui/Detail';
import { PickRow } from '../ui/Rows';
import { Glyph } from '../ui/icons';
import AttachButtons from '../ui/AttachButtons';
import { openAttachment, deleteAttachment } from '../services/files';
import {
  TYPES, typeOf, REMIND_CHOICES, withDefaults, blankDocument, makeDocument, statusWords, status, groupByHolder, summary,
  suggestExpiry, suggestRenewal, renew, maskNumber, searchDocuments, fmtDay,
} from '../logic/documentCore';
import { DateField } from '../ui/Pickers';

const TONE = { expired: 'danger', soon: 'warn', ok: 'ok', none: 'textDim' };

function Editor({ start, onSave, onCancel, onDelete }) {
  const c = useTheme();
  const [d, setD] = useState(start);
  const [error, setError] = useState('');
  const set = (p) => setD((x) => ({ ...x, ...p }));
  const save = () => { const r = makeDocument(d); if (r.error) setError(t(r.error)); else onSave(r.doc); };
  const suggested = d.issuedOn ? suggestExpiry(d.type, d.issuedOn) : null;
  return (
    <>
      <Card>
        <PickRow title="Kind of paper" value={d.type} options={TYPES.map((x) => ({ key: x.key, label: `${t(x.key)}` }))} onSelect={(v) => set({ type: v })} />
        <View style={{ height: 12 }} />
        <Field label="Name" value={d.title} onChangeText={(v) => set({ title: v })} placeholder={d.type} />
        <DateField label="Expires on" value={d.expiresOn || ''} onChange={(v) => set({ expiresOn: v })} placeholder={typeOf(d.type).years ? 'Choose a date' : 'Does not expire'} />
        {suggested && !d.expiresOn ? <Btn small kind="plain" title={`${t('Usual expiry')}: ${fmtDay(suggested)}`} onPress={() => set({ expiresOn: suggested })} style={{ alignSelf: 'flex-start' }} /> : null}
      </Card>
      <Collapse title="More details">
        <Card>
          <Row>
            <View style={{ flex: 1 }}><Field label="Number" value={d.number} onChangeText={(v) => set({ number: v })} /></View>
            <View style={{ flex: 1 }}><Field label="Holder" value={d.holder} onChangeText={(v) => set({ holder: v })} placeholder="Me" /></View>
          </Row>
          <DateField label="Issued on" value={d.issuedOn} onChange={(v) => set({ issuedOn: v })} />
          <T small dim>Remind me before it expires</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>
            {REMIND_CHOICES.map((n) => <Chip key={n} label={`${n} ${t(n === 1 ? 'day' : 'days')}`} on={(d.remindDays || []).includes(n)}
              onPress={() => set({ remindDays: (d.remindDays || []).includes(n) ? d.remindDays.filter((x) => x !== n) : [...(d.remindDays || []), n] })} />)}
          </View>
          <T small dim>Scan</T>
          {d.scan?.uri ? (
            <Row style={{ marginVertical: 6 }}>
              <Btn small kind="plain" title={`📄 ${d.scan.name}`} onPress={() => openAttachment(d.scan)} />
              <Btn small kind="plain" title="✕" onPress={() => set({ scan: null })} />
            </Row>
          ) : <AttachButtons onPicked={(scan) => set({ scan })} />}
          <Field label="Note" value={d.note} onChangeText={(v) => set({ note: v })} />
        </Card>
      </Collapse>
      <Card>
      {error ? <T color={c.danger}>{error}</T> : null}
      <Row style={{ flexWrap: 'wrap' }}>
        <Btn title="Save" onPress={save} />
        <Btn kind="plain" title="Cancel" onPress={onCancel} />
        {start.id ? <Btn kind="danger" title="Delete" onPress={onDelete} /> : null}
      </Row>
    </Card>
    </>
  );
}

export default function Documents() {
  const [docs, setDocs] = useSection('documents');
  const c = useTheme();
  const [edit, setEdit] = useState(null);
  const [view, setView] = useState(null);
  const [query, setQuery] = useState('');
  const items = withDefaults(docs).items;
  const sum = summary(items);
  const groups = groupByHolder(searchDocuments(items, query));

  const put = (doc) => setDocs((s) => { const cur = withDefaults(s); const has = cur.items.some((x) => x.id === doc.id); return { ...cur, items: has ? cur.items.map((x) => (x.id === doc.id ? doc : x)) : [...cur.items, doc] }; });
  const remove = (doc) => Alert.alert(t('Delete this document?'), doc.title, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => { const old = items.find((x) => x.id === doc.id); setDocs((s) => ({ ...withDefaults(s), items: withDefaults(s).items.filter((x) => x.id !== doc.id) })); deleteAttachment(old?.scan); setEdit(null); } },
  ]);
  const renewIt = (doc) => {
    const next = suggestRenewal(doc);
    Alert.alert(t('Mark as renewed'), `${t('New expiry')}: ${fmtDay(next)}`, [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Renewed'), onPress: () => { const r = renew(doc, next); if (r.doc) put(r.doc); else Alert.alert(t(r.error)); } },
    ]);
  };

  return (
    <Screen edges={[]}>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>{`${sum.total} ${t('documents')}${sum.expired ? ` · ${sum.expired} ${t('expired')}` : ''}${sum.soon ? ` · ${sum.soon} ${t('expiring soon')}` : ''}`}</T>
          <Btn small title="+ Add" onPress={() => setEdit(blankDocument())} />
        </Row>
        {items.length > 4 ? <Field placeholder="Search" value={query} onChangeText={setQuery} /> : null}
      </Card>
      {groups.length ? groups.map((g) => (
        <Card key={g.holder} title={g.holder === 'Me' ? t('Me') : g.holder}>
          {g.items.map((d) => {
            const st = status(d);
            return (
              <View key={d.id}>
                <ListItem icon={typeOf(d.type).icon} title={d.title} onPress={() => setView(d)}
                  sub={[d.number ? maskNumber(d.number) : '', d.scan ? `📎 ${t('scan')}` : ''].filter(Boolean).join(' · ')}
                  right={<Row gap={6}><Pill text={statusWords(d)} tone={TONE[st]} /><Glyph name="chevron-forward" size={16} color={c.dim} /></Row>} />
                {st === 'expired' || st === 'soon' ? <Btn small kind="plain" title="Mark as renewed" onPress={() => renewIt(d)} style={{ alignSelf: 'flex-end', marginTop: 4 }} /> : null}
              </View>
            );
          })}
        </Card>
      )) : <Card><Empty icon="🪪">{query ? 'Nothing matches.' : 'Passport, licence, PUC, Aadhaar… Add them to be reminded before they expire.'}</Empty></Card>}
      <Detail open={!!edit} title={edit?.id ? 'Edit document' : 'New document'} onClose={() => setEdit(null)}>
        {edit ? <Editor key={edit.id || 'new'} start={edit} onCancel={() => setEdit(null)} onSave={(doc) => { put(doc); setEdit(null); }} onDelete={() => remove(edit)} /> : null}
      </Detail>
      <Detail open={!!view} title={view ? typeOf(view.type).key : ''} onClose={() => setView(null)}>
        {view ? (
          <>
            <Card>
              <Row style={{ marginBottom: 10 }}><Pill text={statusWords(view)} tone={TONE[status(view)]} /></Row>
              <T bold style={{ fontSize: 24, marginBottom: 14 }}>{view.title}</T>
              {[['Belongs to', view.holder], ['Number', view.number ? maskNumber(view.number) : ''], ['Issued on', view.issuedOn ? fmtDay(view.issuedOn) : ''], ['Expires on', view.expiresOn ? fmtDay(view.expiresOn) : 'Does not expire'], ['Reminders', (view.remindDays || []).length ? (view.remindDays || []).map((n) => `${n} days before`).join(', ') : ''], ['Notes', view.note]].filter(([, v]) => v).map(([k, v]) => (
                <View key={k} style={{ marginBottom: 14 }}><T small dim>{k}</T><T bold style={{ fontSize: 18 }}>{v}</T></View>
              ))}
            </Card>
            {view.scan ? <Btn kind="plain" title={`Open scan · ${view.scan.name}`} icon="📄" onPress={() => openAttachment(view.scan)} style={{ marginBottom: 10 }} /> : null}
            {status(view) === 'expired' || status(view) === 'soon' ? <Btn kind="good" title="Mark as renewed" onPress={() => { const d = view; setView(null); renewIt(d); }} style={{ marginBottom: 10 }} /> : null}
            <Btn title="Edit" icon="✏️" onPress={() => { const d = view; setView(null); setEdit({ ...blankDocument(d.type), ...d, expiresOn: d.expiresOn || '' }); }} style={{ marginBottom: 10 }} />
            <Btn kind="danger" title="Delete" onPress={() => { const d = view; setView(null); remove(d); }} />
          </>
        ) : null}
      </Detail>
      <T dim small style={{ textAlign: 'center', color: c.dim }}>Reminders come at 9 am on the days you pick and on the expiry day.</T>
    </Screen>
  );
}
