import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useSection } from '../state/store';
import { Screen, Card, T, Row, Btn, Chip, Choice, Field, Toggle, ListItem, Pill, Empty, Stat, Collapse, useTheme, t } from '../ui/kit';
import AttachButtons from '../ui/AttachButtons';
import { openAttachment, deleteAttachment } from '../services/files';
import {
  POLICY_TYPES, typeOf, FREQUENCIES, blankPolicy, inr, renewalInfo, renewalWords, totals, nextRenewal, REMIND_CHOICES, cleanRemindDays, leadWords,
  normaliseDate, normaliseNeeds, CITY_TIERS, GOALS, gapAnalysis, policyChecks, moneyText, healthGuide, termGuide, yearlyPremium,
} from '../logic/insuranceCore';
import { DateField } from '../ui/Pickers';
import Detail from '../ui/Detail';
import { PickRow } from '../ui/Rows';
import { Glyph } from '../ui/icons';

const TONE = { expired: 'danger', soon: 'warn', active: 'ok', unknown: 'textDim' };
const SEV = { high: 'danger', medium: 'warn', low: 'textDim' };
const VEHICLES = [{ key: 'none', label: 'None' }, { key: 'bike', label: 'Bike' }, { key: 'car', label: 'Car' }, { key: 'both', label: 'Both' }];

function PolicyEditor({ start, onSave, onCancel, onDelete }) {
  const c = useTheme();
  const [p, setP] = useState({ ...start, sumInsured: start.sumInsured ? String(start.sumInsured) : '', premium: start.premium ? String(start.premium) : '' });
  const [error, setError] = useState('');
  const set = (x) => setP((cur) => ({ ...cur, ...x }));
  const save = () => {
    const startDate = normaliseDate(p.startDate); const endDate = normaliseDate(p.endDate);
    if ((p.startDate && !startDate) || (p.endDate && !endDate)) { setError(t('Dates must be like 2026-03-31 or 31/03/2026.')); return; }
    if (startDate && endDate && endDate <= startDate) { setError(t('The end date must be after the start date.')); return; }
    onSave({ ...p, startDate, endDate, sumInsured: Number(p.sumInsured) || 0, premium: Number(p.premium) || 0, remindDays: cleanRemindDays(p.remindDays) });
  };
  const checks = policyChecks(p);
  return (
    <>
      <Card>
        <PickRow title="Kind of policy" value={p.type} options={POLICY_TYPES.map((x) => ({ key: x.key, label: t(x.label) }))} onSelect={(v) => set({ type: v })} />
        <View style={{ height: 12 }} />
        <Row>
          <View style={{ flex: 1 }}><Field label="Insurer" value={p.insurer} onChangeText={(v) => set({ insurer: v })} /></View>
          <View style={{ flex: 1 }}><Field label="Plan name" value={p.name} onChangeText={(v) => set({ name: v })} /></View>
        </Row>
        <Row>
          <View style={{ flex: 1 }}><Field label="Cover (₹)" value={p.sumInsured} onChangeText={(v) => set({ sumInsured: moneyText(v) })} keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><Field label="You pay (₹)" value={p.premium} onChangeText={(v) => set({ premium: moneyText(v) })} keyboardType="decimal-pad" /></View>
        </Row>
        <DateField label="Ends / renews on" value={p.endDate} onChange={(v) => set({ endDate: v })} />
      </Card>
      <Collapse title="More details">
        <Card>
          <Row>
            <View style={{ flex: 1 }}><Field label="Policy no." value={p.policyNo} onChangeText={(v) => set({ policyNo: v })} /></View>
            <View style={{ flex: 1 }}><Field label="Holder" value={p.holder} onChangeText={(v) => set({ holder: v })} /></View>
          </Row>
          <Field label="People covered" value={p.insured} onChangeText={(v) => set({ insured: v })} placeholder="e.g. Me, Ravi, Mother" />
          <T small dim style={{ marginBottom: 6 }}>How often you pay</T>
          <Choice options={FREQUENCIES} value={p.frequency} onChange={(v) => set({ frequency: v })} />
          <DateField label="Starts on" value={p.startDate} onChange={(v) => set({ startDate: v })} />
          <Row>
            <View style={{ flex: 1 }}><Field label="Nominee" value={p.nominee} onChangeText={(v) => set({ nominee: v })} /></View>
            <View style={{ flex: 1 }}><Field label="TPA" value={p.tpa} onChangeText={(v) => set({ tpa: v })} /></View>
          </Row>
          <T small dim>Remind me before it ends</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>
            {REMIND_CHOICES.map((n) => <Chip key={n} label={t(leadWords(n))} on={(p.remindDays || []).includes(n)}
              onPress={() => set({ remindDays: (p.remindDays || []).includes(n) ? p.remindDays.filter((x) => x !== n) : [...(p.remindDays || []), n] })} />)}
          </View>
          <T small dim>Policy papers</T>
          {(p.attachments || []).map((a, i) => (
            <Row key={a.uri}><Btn small kind="plain" title={`📄 ${a.name}`} onPress={() => openAttachment(a)} /><Btn small kind="plain" title="✕" onPress={() => set({ attachments: p.attachments.filter((_, j) => j !== i) })} /></Row>
          ))}
          <AttachButtons onPicked={(a) => set({ attachments: [...(p.attachments || []), a] })} />
          <Field label="Notes" value={p.notes} onChangeText={(v) => set({ notes: v })} multiline />
        </Card>
      </Collapse>
      <Card>
      {checks.map((x, i) => <T key={i} small color={x.severity === 'high' ? c.danger : x.severity === 'medium' ? c.warn : c.dim}>{`• ${t(x.text)}`}</T>)}
      {error ? <T color={c.danger}>{error}</T> : null}
      <Row style={{ flexWrap: 'wrap', marginTop: 8 }}>
        <Btn title="Save" onPress={save} />
        <Btn kind="plain" title="Cancel" onPress={onCancel} />
        {onDelete ? <Btn kind="danger" title="Delete" onPress={onDelete} /> : null}
      </Row>
    </Card>
    </>
  );
}

function NeedsEditor({ needs, onChange }) {
  const n = normaliseNeeds(needs);
  const set = (x) => onChange({ ...n, ...x });
  return (
    <Card title="My needs">
      <Row>
        <View style={{ flex: 1 }}><Field label="Age" value={n.age} onChangeText={(v) => set({ age: v })} keyboardType="number-pad" /></View>
        <View style={{ flex: 2 }}><Field label="Yearly income (₹)" value={n.income} onChangeText={(v) => set({ income: moneyText(v) })} keyboardType="decimal-pad" /></View>
      </Row>
      <Field label="Loans outstanding (₹)" value={n.loans} onChangeText={(v) => set({ loans: moneyText(v) })} keyboardType="decimal-pad" />
      <Choice options={CITY_TIERS} value={n.city} onChange={(v) => set({ city: v })} />
      <Toggle label="Spouse" value={n.spouse} onValueChange={(v) => set({ spouse: v })} />
      <Row style={{ marginTop: 8 }}>
        <T small dim>Children</T>
        {[0, 1, 2, 3].map((k) => <Chip key={k} label={String(k)} on={n.kids === k} onPress={() => set({ kids: k })} />)}
      </Row>
      <Row style={{ marginTop: 8 }}>
        <T small dim>Parents who depend on me</T>
        {[0, 1, 2].map((k) => <Chip key={k} label={String(k)} on={n.parents === k} onPress={() => set({ parents: k })} />)}
      </Row>
      <T small dim style={{ marginTop: 8 }}>Vehicle</T>
      <Choice options={VEHICLES} value={n.vehicle} onChange={(v) => set({ vehicle: v })} />
      <Toggle label="I own my home" value={n.ownsHome} onValueChange={(v) => set({ ownsHome: v })} />
      <Toggle label="Existing illnesses" value={n.conditions} onValueChange={(v) => set({ conditions: v })} />
      <Toggle label="Smoker" value={n.smoker} onValueChange={(v) => set({ smoker: v })} />
      <T small dim style={{ marginTop: 8 }}>What I want covered</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
        {GOALS.map((g) => <Chip key={g.key} label={g.label} on={n.goals.includes(g.key)} onPress={() => set({ goals: n.goals.includes(g.key) ? n.goals.filter((x) => x !== g.key) : [...n.goals, g.key] })} />)}
      </View>
    </Card>
  );
}

export default function Insurance() {
  const [ins, setIns] = useSection('insurance');
  const c = useTheme();
  const [edit, setEdit] = useState(null);
  const [view, setView] = useState(null);
  const [tab, setTab] = useState('policies');
  const policies = ins?.policies || [];
  const tot = totals(policies);
  const next = nextRenewal(policies);
  const gaps = gapAnalysis(ins?.needs, policies);
  const hg = healthGuide(ins?.needs); const tg = termGuide(ins?.needs);

  const put = (p) => setIns((s) => { const list = s?.policies || []; return { ...(s || {}), policies: list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p] }; });
  const remove = (p) => Alert.alert(t('Delete this policy?'), [p.insurer, p.name].filter(Boolean).join(' '), [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => { setIns((s) => ({ ...s, policies: (s.policies || []).filter((x) => x.id !== p.id) })); (p.attachments || []).forEach(deleteAttachment); setEdit(null); } },
  ]);

  return (
    <Screen edges={[]}>
      <Choice options={[{ key: 'policies', label: 'Policies' }, { key: 'check', label: `Is my cover enough?${gaps.length ? ` (${gaps.length})` : ''}` }]} value={tab} onChange={setTab} />
      {tab === 'policies' ? (
        <>
          <Card>
            <Row>
              <Stat label="Active policies" value={String(tot.active)} />
              <Stat label="You pay each year" value={inr(tot.premium)} />
              <Stat label="Health cover" value={inr(tot.byType.health?.cover || 0)} />
            </Row>
            {next ? <T small dim style={{ marginTop: 8 }}>{`${t('Next renewal')}: ${[next.insurer, next.name].filter(Boolean).join(' ')} · ${t(renewalWords(next))}`}</T> : null}
            <Btn small title="+ Add policy" onPress={() => setEdit(blankPolicy('health'))} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
          </Card>
          <Card title="Policies">
            {policies.length ? policies.map((p) => {
              const r = renewalInfo(p);
              return (
                <ListItem key={p.id} icon={typeOf(p.type).icon} title={[p.insurer, p.name].filter(Boolean).join(' · ') || t(typeOf(p.type).label)} onPress={() => setView(p)}
                  sub={[p.sumInsured ? `${t('Cover')} ${inr(p.sumInsured)}` : '', p.premium ? `${inr(yearlyPremium(p))}/${t('yr')}` : '', p.insured].filter(Boolean).join(' · ')}
                  right={<Row gap={6}><Pill text={renewalWords(p)} tone={TONE[r.state]} /><Glyph name="chevron-forward" size={16} color={c.dim} /></Row>} />
              );
            }) : <Empty icon="🛡">No policies yet.</Empty>}
          </Card>
        </>
      ) : (
        <>
          <Card title="What is usually advised">
            <T>{`🏥 ${t('Health')}: ${inr(hg.total)} ${t('for')} ${hg.members} ${t(hg.members === 1 ? 'person' : 'people')}`}</T>
            {tg.low ? <T>{`🛡️ ${t('Term life')}: ${inr(tg.low)} – ${inr(tg.high)}`}</T> : <T small dim>Add your yearly income for the term cover guide.</T>}
          </Card>
          <Card title="Gaps">
            {gaps.length ? gaps.map((g) => (
              <View key={g.id} style={{ marginBottom: 10 }}>
                <Row style={{ justifyContent: 'space-between' }}><T bold style={{ flex: 1 }}>{t(g.title)}</T><Pill text={g.severity} tone={SEV[g.severity]} /></Row>
                <T small dim>{t(g.detail)}</T>
                <T small dim style={{ fontStyle: 'italic' }}>{`${t('Basis')}: ${t(g.basis)}`}</T>
              </View>
            )) : <T color={c.ok}>No gaps found for what you entered.</T>}
          </Card>
          <Collapse title="My details (change them to refine this)"><NeedsEditor needs={ins?.needs} onChange={(needs) => setIns((s) => ({ ...(s || {}), needs }))} /></Collapse>
          <T dim small style={{ textAlign: 'center' }}>A guide from common rules of thumb, not financial advice.</T>
        </>
      )}
      <Detail open={!!edit} title={edit && policies.some((x) => x.id === edit.id) ? 'Edit policy' : 'New policy'} onClose={() => setEdit(null)}>
        {edit ? <PolicyEditor key={edit.id} start={edit} onCancel={() => setEdit(null)} onSave={(p) => { put(p); setEdit(null); }} onDelete={policies.some((x) => x.id === edit.id) ? () => remove(edit) : null} /> : null}
      </Detail>
      <Detail open={!!view} title={view ? t(typeOf(view.type).label) : ''} onClose={() => setView(null)}>
        {view ? (
          <>
            <Card>
              <Row style={{ marginBottom: 10 }}><Pill text={renewalWords(view)} tone={TONE[renewalInfo(view).state]} /></Row>
              <T bold style={{ fontSize: 24, marginBottom: 14 }}>{[view.insurer, view.name].filter(Boolean).join(' · ') || t(typeOf(view.type).label)}</T>
              {[['Policy number', view.policyNo], ['Policy holder', view.holder], ['Who is covered', view.insured], ['Cover', view.sumInsured ? inr(view.sumInsured) : ''], ['Premium', view.premium ? `${inr(view.premium)} (${view.frequency}) · ${inr(yearlyPremium(view))} a year` : ''], ['Starts', view.startDate], ['Ends / renews', view.endDate], ['Nominee', view.nominee], ['Claims helper (TPA)', view.tpa], ['Notes', view.notes]].filter(([, v]) => v).map(([k, v]) => (
                <View key={k} style={{ marginBottom: 14 }}><T small dim>{k}</T><T bold style={{ fontSize: 18 }}>{v}</T></View>
              ))}
            </Card>
            {(view.attachments || []).map((a) => <Btn key={a.id || a.uri} kind="plain" title={`Open ${a.name}`} icon="📄" onPress={() => openAttachment(a)} style={{ marginBottom: 10 }} />)}
            <Btn title="Edit" icon="✏️" onPress={() => { const p = view; setView(null); setEdit(p); }} style={{ marginBottom: 10 }} />
            <Btn kind="danger" title="Delete" onPress={() => { const p = view; setView(null); remove(p); }} />
          </>
        ) : null}
      </Detail>
    </Screen>
  );
}
