import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { router } from 'expo-router';
import { APP_VERSION } from '../../version';
import { useStore, useSection } from '../../state/store';
import Logo from '../../ui/Logo';
import UpdateRow from '../../ui/UpdatesCard';
import BackupRows from '../../ui/BackupCard';
import { Group, SettingRow, SwitchRow, PickRow } from '../../ui/Rows';
import { Screen, Title, fmtNum, useTheme, t } from '../../ui/kit';
import { withDefaults, setGoal, GLASSES, INTERVALS } from '../../logic/water';
import { recommendGoals } from '../../logic/dailyGoals';

const STEP_GOALS = [4000, 5000, 6000, 8000, 10000, 12000, 15000];
const WATER_GOALS = [1500, 2000, 2500, 3000, 3500, 4000];
const every = (m) => (m < 60 ? `${m} min` : `${m / 60} h`);

/** Every setting in one place: short rows with the chosen value on the right. Tap a row to change it. */
export default function Settings() {
  const { db, update } = useStore();
  const c = useTheme();
  const [water, setWater] = useSection('water');
  const [note, setNote] = useState('');
  const set = (x) => update((d) => ({ ...d, settings: { ...d.settings, ...x } }));
  const setSteps = (patch) => update((d) => ({ ...d, steps: { ...d.steps, ...patch } }));
  const w = withDefaults(water);
  const remind = (patch) => setWater((x) => { const cur = withDefaults(x); return { ...cur, remind: { ...cur.remind, ...patch } }; });
  const rec = recommendGoals(db, new Date());
  const stepAuto = db.steps?.autoGoal !== false;
  const stepGoal = rec.steps && stepAuto ? rec.steps.goal : db.steps?.goal || 8000;
  const waterAuto = w.autoGoal !== false;
  const waterGoal = rec.water && waterAuto ? rec.water.goalMl : w.goalMl;
  const name = db.profile?.displayName;

  return (
    <Screen>
      <Title>Settings</Title>

      <Group>
        <SettingRow title={name || 'About me'} sub="Name, age, height and weight" onPress={() => router.push('/profile')}
          right={<View style={{ marginRight: 12 }}><Logo size={40} /></View>} />
      </Group>

      <Group title="Daily goals">
        <PickRow icon="👣" title="Steps goal" sheetTitle="Steps goal per day" value={stepAuto ? 'auto' : stepGoal} display={`${fmtNum(stepGoal)}${stepAuto ? ' · auto' : ''}`}
          options={[{ key: 'auto', label: 'Choose for me', sub: rec.steps ? `${fmtNum(rec.steps.goal)} steps, from your age` : 'Add your age in About me' }, ...STEP_GOALS.map((g) => ({ key: g, label: `${fmtNum(g)} steps` }))]}
          onSelect={(k) => (k === 'auto' ? setSteps({ autoGoal: true }) : setSteps({ goal: k, autoGoal: false }))} />
        <PickRow icon="💧" title="Water goal" sheetTitle="Water goal per day" value={waterAuto ? 'auto' : w.goalMl} display={`${fmtNum(waterGoal)} ml${waterAuto ? ' · auto' : ''}`}
          options={[{ key: 'auto', label: 'Choose for me', sub: rec.water ? `${fmtNum(rec.water.goalMl)} ml, from your weight and age` : 'Add your weight and age in About me' }, ...WATER_GOALS.map((g) => ({ key: g, label: `${g / 1000} L` }))]}
          onSelect={(k) => (k === 'auto' ? setWater((x) => ({ ...withDefaults(x), autoGoal: true })) : setWater((x) => ({ ...setGoal(x, k), autoGoal: false })))} />
        <PickRow icon="🥛" title="Glass size" value={w.glassMl} display={`${w.glassMl} ml`} options={GLASSES.map((g) => ({ key: g, label: `${g} ml` }))}
          onSelect={(g) => setWater((x) => ({ ...withDefaults(x), glassMl: g }))} />
      </Group>

      <Group title="Steps" footer={Platform.OS === 'android' ? 'Phone shows the same number as your phone’s own step counter.' : undefined}>
        <SwitchRow icon="🚶" title="Count my steps" value={db.settings?.countSteps !== false} onChange={(v) => set({ countSteps: v })} />
        {Platform.OS === 'android' ? (
          <PickRow icon="📲" title="Steps come from" value={db.settings?.stepSource === 'app' ? 'app' : 'system'} options={[{ key: 'system', label: 'Phone' }, { key: 'app', label: 'This app only' }]}
            onSelect={(v) => set({ stepSource: v })} />
        ) : null}
      </Group>

      <Group title="Reminders">
        <SwitchRow icon="🔔" title="Remind me to drink" value={w.remind.enabled} onChange={(v) => remind({ enabled: v })} />
        {w.remind.enabled ? <PickRow icon="⏰" title="How often" value={w.remind.everyMin} display={every(w.remind.everyMin)} options={INTERVALS.map((m) => ({ key: m, label: every(m) }))} onSelect={(m) => remind({ everyMin: m })} /> : null}
        <SettingRow icon="🚶" title="Walking reminders" sub="A nudge to go for a walk" onPress={() => router.push('/walk')} />
      </Group>

      <Group title="Your data" footer={note || 'Everything you enter stays on this phone.'}>
        <BackupRows onMessage={setNote} />
      </Group>

      <Group title="App">
        <SettingRow icon="❤️" title="Health Tracker" value={`Version ${APP_VERSION}`} chevron={false} />
        <UpdateRow onMessage={setNote} />
      </Group>
      <View><Text style={{ color: c.dim, fontSize: 13, textAlign: 'center' }}>{t('These are general guides, not medical advice.')}</Text></View>
    </Screen>
  );
}
