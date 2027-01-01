import React from 'react';
import { plausibleWeight } from '../logic/bodyLimits';
import { useStore } from '../state/store';
import { Screen, Card, T, Choice, Toggle, Pill, Row, Collapse, useTheme, toneColor, t } from '../ui/kit';
import { ME, peopleOf, riskInputs, withDefaults, contextOf, LEVELS } from '../logic/healthMeasures';
import { idrsScore, laiRisk, FAMILY_DIABETES, EXERCISE } from '../logic/healthRisk';
import { waterNeeds, sleepNeeds, activityNeeds, DISAGREEMENTS } from '../logic/healthStandards';

export default function Guide() {
  const { db, update } = useStore();
  const c = useTheme();
  const me = peopleOf(db).find((p) => p.id === ME);
  const setMe = (x) => update((d) => ({ ...d, healthMeasures: { ...d.healthMeasures, me: { ...(d.healthMeasures?.me || {}), ...x } } }));
  const inputs = riskInputs(withDefaults(db.healthMeasures), me);
  const idrs = idrsScore(inputs);
  const lai = laiRisk(inputs);
  const ctx = contextOf(me);
  const water = waterNeeds(ctx, plausibleWeight(db.steps.weightKg));
  const act = activityNeeds(ctx);
  const sleep = sleepNeeds(ctx);

  return (
    <Screen edges={[]}>
      <Card title="What you need each day">
        {water.target ? <T>{`💧 ${water.target[0]}-${water.target[1]} ml`}</T> : null}
        {water.notes.map((n) => <T key={n} small dim>{n}</T>)}
        {act.steps ? <T style={{ marginTop: 8 }}>{`👣 ${act.steps.target.toLocaleString()} ${t('steps')} (${t('up to')} ${act.steps.upper.toLocaleString()})`}</T> : null}
        {(act.minutes || []).map((m) => <T key={String(m)} small dim>{typeof m === 'string' ? m : m.text || m.value || ''}</T>)}
        <T style={{ marginTop: 8 }}>{`😴 ${sleep.min}-${sleep.max} h`}</T>
      </Card>

      <Card title="Diabetes risk" right={<Pill text={idrs.score != null ? `${idrs.score} · ${idrs.label}` : idrs.label} tone={LEVELS[idrs.level]?.tone} />}>
        <T small dim>Indian Diabetes Risk Score: age, waist (from Body readings), parents with diabetes and exercise.</T>
        <T small dim style={{ marginTop: 8 }}>Parents with diabetes</T>
        <Choice options={FAMILY_DIABETES} value={me.familyDiabetes} onChange={(v) => setMe({ familyDiabetes: v })} />
        <T small dim>Regular exercise / hard physical work</T>
        <Choice options={EXERCISE} value={me.exercise} onChange={(v) => setMe({ exercise: v })} />
      </Card>

      <Card title="Heart risk" right={<Pill text={lai.label} tone={LEVELS[lai.level]?.tone} />}>
        <Toggle label="Smoking or tobacco" value={!!me.smoker} onValueChange={(v) => setMe({ smoker: v })} />
        <Toggle label="Family history of early heart disease" value={!!me.familyHeart} onValueChange={(v) => setMe({ familyHeart: v })} />
        <Toggle label="I have diabetes" value={!!me.diabetes} onValueChange={(v) => setMe({ diabetes: v })} />
        <Toggle label="On blood pressure medicines" value={!!me.bpMeds} onValueChange={(v) => setMe({ bpMeds: v })} />
        <Toggle label="Heart attack, angina or stroke before" value={!!me.ascvd} onValueChange={(v) => setMe({ ascvd: v })} />
        {lai.factors.length ? <T small style={{ marginTop: 8 }}>{`${t('Risk factors')}: ${lai.factors.map(t).join(', ')}`}</T> : null}
        {lai.reasons.map((r) => <T key={r} small dim>{r}</T>)}
        <T small bold style={{ marginTop: 6 }}>{`${t('LDL target')}: ${t('under')} ${lai.ldlTarget} mg/dL${lai.ldlNow ? ` · ${t('now')} ${lai.ldlNow.value} ${lai.ldlNow.atTarget ? '✓' : '✗'}` : ''}`}</T>
        {lai.missing.length ? <T small color={c.warn}>{`${t('Missing')}: ${lai.missing.map(t).join(', ')}`}</T> : null}
        {inputs.diabetesFromLab ? <T small color={c.warn}>A lab value is in the diabetes range; one test needs confirming by a doctor.</T> : null}
      </Card>

      <Collapse title="Where guidelines disagree"><Card>
        {DISAGREEMENTS.map((d, i) => (
          <Row key={i} style={{ marginBottom: 6, alignItems: 'flex-start' }}>
            <T small style={{ flex: 1, color: toneColor(c, 'textDim') }}>{typeof d === 'string' ? d : [d.topic, d.text, d.detail, d.note].filter(Boolean).join(': ')}</T>
          </Row>
        ))}
      </Card></Collapse>
    </Screen>
  );
}
