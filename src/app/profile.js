import React from 'react';
import { View } from 'react-native';
import { useStore } from '../state/store';
import { Screen, Card, T, Row, Choice, Field, useTheme, fmtNum, t } from '../ui/kit';
import { LANGUAGES } from '../logic/i18n';
import { ACTIVITY, CLIMATE, PREGNANCY, sleepNeeds, bodyStandards, dobFromAge } from '../logic/healthStandards';
import { recommendGoals } from '../logic/dailyGoals';
import { contextOf, peopleOf, ME } from '../logic/healthMeasures';
import { ageFrom } from '../logic/healthRecordsCore';

const GENDERS = [{ key: 'male', label: 'Male' }, { key: 'female', label: 'Female' }];

export default function Profile() {
  const { db, update } = useStore();
  const c = useTheme();
  const p = db.profile || {};
  const me = db.healthMeasures?.me || {};
  const setProfile = (x) => update((d) => ({ ...d, profile: { ...d.profile, ...x } }));
  const setSteps = (x) => update((d) => ({ ...d, steps: { ...d.steps, ...x } }));
  const setMe = (x) => update((d) => ({ ...d, healthMeasures: { ...d.healthMeasures, me: { ...(d.healthMeasures?.me || {}), ...x } } }));
  const rec = recommendGoals(db);
  const ctx = contextOf(peopleOf(db).find((x) => x.id === ME));
  const sleep = sleepNeeds(ctx);
  const body = bodyStandards(ctx, Number(db.steps.weightKg), 0);
  const age = ageFrom(p.dob);

  return (
    <Screen edges={[]}>
      <Card title="About you">
        <Field label="Name" value={p.displayName} onChangeText={(v) => setProfile({ displayName: v })} />
        <Row>
          <View style={{ flex: 2 }}><Field label="Date of birth (YYYY-MM-DD)" value={p.dob || ''} onChangeText={(v) => setProfile({ dob: /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : v || null })} /></View>
          <View style={{ flex: 1 }}><Field label="or age" value={age != null ? String(age) : ''} keyboardType="number-pad"
            onChangeText={(v) => { const d = Number(v) > 0 ? dobFromAge(Number(v), 'years') : null; if (d) setProfile({ dob: d.slice(0, 10) }); }} /></View>
        </Row>
        <Choice options={GENDERS} value={p.gender} onChange={(v) => setProfile({ gender: v })} />
        <Row>
          <View style={{ flex: 1 }}><Field label="Height (cm)" value={String(db.steps.heightCm || '')} onChangeText={(v) => setSteps({ heightCm: Number(v) || null })} keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><Field label="Weight (kg)" value={String(db.steps.weightKg || '')} onChangeText={(v) => setSteps({ weightKg: Number(v) || null })} keyboardType="decimal-pad" /></View>
        </Row>
        <T small dim>Activity</T>
        <Choice options={ACTIVITY} value={me.activity || 'moderate'} onChange={(v) => setMe({ activity: v })} />
        <T small dim>Climate</T>
        <Choice options={CLIMATE} value={me.climate || 'moderate'} onChange={(v) => setMe({ climate: v })} />
        {p.gender === 'female' ? (<><T small dim>Pregnancy</T><Choice options={PREGNANCY} value={me.pregnancy || ''} onChange={(v) => setMe({ pregnancy: v })} /></>) : null}
      </Card>

      <Card title="Your daily goals">
        {rec.missing.length ? <T small color={c.warn}>{`${t('Add')}: ${rec.missing.map(t).join(', ')}`}</T> : null}
        {rec.steps ? <><T bold>{`👣 ${fmtNum(rec.steps.goal)} ${t('steps')}`}</T><T small dim>{rec.steps.why.join('; ')}</T></> : null}
        {rec.water ? <><T bold style={{ marginTop: 8 }}>{`💧 ${fmtNum(rec.water.goalMl)} ml`}</T><T small dim>{rec.water.why.join('; ')}</T></> : null}
        <T bold style={{ marginTop: 8 }}>{`😴 ${sleep.min}-${sleep.max} h ${t('sleep')}`}</T>
        {body.bmi ? <T bold style={{ marginTop: 8 }}>{`⚖️ BMI ${body.bmi} · ${t(body.indian?.label || '')}`}</T> : null}
        {body.idealIndian ? <T small dim>{`${t('Healthy weight (Indian)')}: ${body.idealIndian[0]}-${body.idealIndian[1]} kg`}</T> : null}
        <T small dim style={{ marginTop: 8 }}>Goals on Auto follow these numbers. Setting a goal by hand on the Steps or Water tab turns Auto off.</T>
      </Card>

      <Card title="Language">
        <Choice options={LANGUAGES} value={db.settings?.language || 'en'} onChange={(v) => update((d) => ({ ...d, settings: { ...d.settings, language: v } }))} />
      </Card>
    </Screen>
  );
}
