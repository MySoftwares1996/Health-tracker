import React from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { APP_VERSION } from '../../version';
import { useStore, useSection } from '../../state/store';
import Logo from '../../ui/Logo';
import UpdatesCard from '../../ui/UpdatesCard';
import { Screen, Title, Card, T, Row, Choice, Toggle, Note, ListItem, fmtNum, t } from '../../ui/kit';
import { withDefaults, setGoal, GLASSES, INTERVALS } from '../../logic/water';
import { recommendGoals } from '../../logic/dailyGoals';

const STEP_GOALS = [4000, 6000, 8000, 10000, 12000];

/** Every setting of the app in one place. */
export default function Settings() {
  const { db, update } = useStore();
  const [water, setWater] = useSection('water');
  const set = (x) => update((d) => ({ ...d, settings: { ...d.settings, ...x } }));
  const setSteps = (patch) => update((d) => ({ ...d, steps: { ...d.steps, ...patch } }));
  const w = withDefaults(water);
  const remind = (patch) => setWater((x) => { const cur = withDefaults(x); return { ...cur, remind: { ...cur.remind, ...patch } }; });
  const rec = recommendGoals(db, new Date());
  const stepGoal = db.steps?.goal || 8000;

  return (
    <Screen>
      <Title sub={`${t('Version')} ${APP_VERSION}`}>Settings</Title>

      <Card>
        <Row style={{ gap: 14 }}>
          <Logo size={56} />
          <View style={{ flex: 1 }}>
            <T bold style={{ fontSize: 20 }}>{db.profile?.displayName || 'Health Tracker'}</T>
            <T dim small>Your name, age, height and weight</T>
          </View>
        </Row>
        <ListItem icon="👤" title="About me" sub="Age, height, weight, goals" onPress={() => router.push('/profile')} right={<T dim style={{ fontSize: 22 }}>›</T>} />
        <ListItem icon="🆘" title="Emergency info" sub="Blood group, allergies, who to call" onPress={() => router.push('/emergency')} right={<T dim style={{ fontSize: 22 }}>›</T>} />
      </Card>

      <Card title="Steps">
        <Toggle label="Count my steps" value={db.settings?.countSteps !== false} onValueChange={(v) => set({ countSteps: v })} />
        {Platform.OS === 'android' ? (
          <View style={{ marginTop: 12 }}>
            <T bold>Where should steps come from?</T>
            <T small dim style={{ marginBottom: 8 }}>Pick Phone to show the same number as your phone.</T>
            <Choice options={[{ key: 'system', label: 'Phone' }, { key: 'app', label: 'This app only' }]} value={db.settings?.stepSource === 'app' ? 'app' : 'system'} onChange={(v) => set({ stepSource: v })} />
          </View>
        ) : null}
        <Toggle label="Choose my step goal for me" value={db.steps?.autoGoal !== false} onValueChange={(v) => setSteps({ autoGoal: v })}
          hint={rec.steps ? `${fmtNum(rec.steps.goal)} ${t('steps')}` : 'Add your age in "About me" and the app will suggest a goal.'} />
        {db.steps?.autoGoal === false ? (
          <View style={{ marginTop: 12 }}>
            <T bold style={{ marginBottom: 8 }}>My step goal</T>
            <Choice options={STEP_GOALS.map((g) => ({ key: g, label: fmtNum(g) }))} value={stepGoal} onChange={(g) => setSteps({ goal: g, autoGoal: false })} />
          </View>
        ) : null}
      </Card>

      <Card title="Water">
        <Toggle label="Choose my water goal for me" value={w.autoGoal !== false} onValueChange={(v) => setWater((x) => ({ ...withDefaults(x), autoGoal: v }))}
          hint={rec.water ? `${fmtNum(rec.water.goalMl)} ml` : 'Add your weight and age in "About me" and the app will suggest a goal.'} />
        {w.autoGoal === false ? (
          <View style={{ marginTop: 12 }}>
            <T bold style={{ marginBottom: 8 }}>My water goal</T>
            <Choice options={[1500, 2000, 2500, 3000, 3500, 4000].map((g) => ({ key: g, label: `${g / 1000} L` }))} value={w.goalMl} onChange={(g) => setWater((x) => ({ ...setGoal(x, g), autoGoal: false }))} />
          </View>
        ) : null}
        <T bold style={{ marginTop: 12, marginBottom: 8 }}>My glass size</T>
        <Choice options={GLASSES.map((g) => ({ key: g, label: `${g} ml` }))} value={w.glassMl} onChange={(g) => setWater((x) => ({ ...withDefaults(x), glassMl: g }))} />
        <View style={{ marginTop: 12 }}>
          <Toggle label="Remind me to drink" value={w.remind.enabled} onValueChange={(v) => remind({ enabled: v })} />
        </View>
        {w.remind.enabled ? (
          <View style={{ marginTop: 12 }}>
            <T bold style={{ marginBottom: 8 }}>How often?</T>
            <Choice options={INTERVALS.map((m) => ({ key: m, label: m < 60 ? `${m} min` : `${m / 60} h` }))} value={w.remind.everyMin} onChange={(m) => remind({ everyMin: m })} />
          </View>
        ) : null}
      </Card>

      <Card title="Reminders">
        <ListItem icon="🚶" title="Walking reminders" sub="A nudge to go for a walk" onPress={() => router.push('/walk')} right={<T dim style={{ fontSize: 22 }}>›</T>} />
        <ListItem icon="🎯" title="Habit places" sub="Alerts when you arrive somewhere" onPress={() => router.push('/habits')} right={<T dim style={{ fontSize: 22 }}>›</T>} />
      </Card>

      <UpdatesCard />
      <Note icon="🔒">Everything you enter stays on this phone.</Note>
    </Screen>
  );
}
