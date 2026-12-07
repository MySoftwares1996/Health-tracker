import React, { useState } from 'react';
import { View } from 'react-native';
import { useStore, useSection } from '../../state/store';
import { useSteps } from '../../services/steps';
import { Screen, Title, Card, T, Row, Btn, Ring, Stat, Bars, Chip, Choice, Field, Toggle, ListItem, Empty, Collapse, Note, FloatUp, useTheme, fmtNum, t } from '../../ui/kit';
import {
  withDefaults, totalOn, goalOn, addDrink, removeDrink, drinksOn, lastDays, streak, setGoal, waterOf, DRINK_KINDS, GLASSES, INTERVALS,
  topAmounts, paceNow, plantOf, nextReminder, dayBonus, remindDaysOf, toggleRemindDay, ALL_DAYS,
} from '../../logic/water';
import { hourLabel, hydrationTip, hourPattern } from '../../logic/waterLiveCore';
import { withQuiet, toolQuietOf } from '../../logic/toolQuietCore';
import { recommendGoals } from '../../logic/dailyGoals';
import { weekdayShort } from '../../logic/dateText';

const timeText = (iso) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function Water() {
  const { db } = useStore();
  const [water, setWater] = useSection('water');
  const c = useTheme();
  const steps = useSteps();
  const [kind, setKind] = useState('water');
  const [pop, setPop] = useState({ tick: 0, text: '' });
  const now = new Date();
  const w = withDefaults(water);
  const ml = totalOn(w, now);
  const goal = goalOn(w, now);
  const pace = paceNow(w, now);
  const plant = plantOf(w, now);
  const week = lastDays(w, 7, now);
  const tip = hydrationTip(hourPattern(w, 14, now));
  const next = nextReminder(w, now);
  const rec = recommendGoals(db, now).water;
  const bonus = dayBonus({ steps: steps.today });
  const q = toolQuietOf(w.quiet);

  const drink = (amount) => { setWater((x) => addDrink(x, amount, new Date(), undefined, kind)); setPop((p) => ({ tick: p.tick + 1, text: `+${amount} ml` })); };
  const remind = (patch) => setWater((x) => { const cur = withDefaults(x); return { ...cur, remind: { ...cur.remind, ...patch } }; });

  const tail = drinksOn(w, now);
  return (
    <Screen>
      <Title sub={`${plant.emoji} ${t(plant.label)}`}>Water</Title>

      <Card>
        <View style={{ alignItems: 'center', marginBottom: 14 }}>
          <FloatUp tick={pop.tick} text={pop.text} color={c.water} />
          <Ring size={220} stroke={20} value={ml} goal={goal} color={c.water} count={ml} suffix=" ml" sub={`${t('of')} ${fmtNum(goal)} ml`} />
          <T bold style={{ fontSize: 19, marginTop: 14, textAlign: 'center' }}>{ml >= goal ? 'You reached today\'s goal! 🎉' : `${fmtNum(goal - ml)} ml ${t('more to drink today')}`}</T>
          {pace.behind > 0 && ml < goal ? <T dim small style={{ textAlign: 'center', marginTop: 4 }}>{`${t('A little behind for this time of day')}`}</T> : null}
        </View>
        <Btn title={`+ 1 ${t('glass')} (${w.glassMl} ml)`} onPress={() => drink(w.glassMl)} />
        <T dim small style={{ marginTop: 14, marginBottom: 8 }}>Other amounts</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {topAmounts(w, 4, now).filter((a) => a !== w.glassMl).slice(0, 3).map((a) => <Btn key={a} kind="plain" small title={`+${a} ml`} onPress={() => drink(a)} />)}
        </Row>
        <T dim small style={{ marginTop: 14, marginBottom: 8 }}>What did you drink?</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {DRINK_KINDS.map(([k, label, , emoji]) => <Chip key={k} label={`${emoji} ${t(label)}`} on={kind === k} onPress={() => setKind(k)} />)}
        </View>
      </Card>

      <Card title="Today">
        {tail.length ? tail.map((x) => {
          const k = DRINK_KINDS.find(([key]) => key === (x.kind || 'water'));
          return (
            <ListItem key={x.id} icon={k?.[3]} title={`${x.ml} ml ${t(k?.[1] || 'Water')}`} sub={`${timeText(x.at)}${x.kind && x.kind !== 'water' ? ` · ${t('counts as')} ${waterOf(x)} ml` : ''}`}
              right={<Btn small kind="plain" title="Remove" onPress={() => setWater((cur) => removeDrink(cur, x.id, new Date(x.at)))} />} />
          );
        }) : <Empty>Nothing yet today. Tap the blue button after you drink.</Empty>}
        {tip ? <Note icon="💡">{`${t('You drink most between')} ${hourLabel(tip.peakFrom)} – ${hourLabel(tip.peakTo)}. ${t('Try a glass around')} ${tip.time}.`}</Note> : null}
      </Card>

      <Card title="Last 7 days" right={<T dim>{`🔥 ${streak(w, now)} ${t('days in a row')}`}</T>}>
        <Bars values={week.map((d) => d.ml)} labels={week.map((d) => weekdayShort(d.date.getDay()))} goal={goal} color={c.water} />
        <Row style={{ marginTop: 12 }}>
          <Stat label="Days you reached the goal" value={`${week.filter((d) => d.hit).length}/7`} />
          <Stat label="Average a day" value={`${fmtNum(week.reduce((sum, d) => sum + d.ml, 0) / 7)} ml`} />
        </Row>
      </Card>

      <Card title="Remind me to drink">
        <Toggle label="Send me reminders" value={w.remind.enabled} onValueChange={(v) => remind({ enabled: v })}
          hint={next ? `${t('Next reminder')}: ${timeText(next.toISOString())}` : undefined} />
        {w.remind.enabled ? (
          <>
            <T bold style={{ marginTop: 12, marginBottom: 8 }}>How often?</T>
            <Choice options={INTERVALS.map((m) => ({ key: m, label: m < 60 ? `${m} min` : `${m / 60} h` }))} value={w.remind.everyMin} onChange={(m) => remind({ everyMin: m })} />
          </>
        ) : null}
      </Card>

      <Collapse title="More settings">
        <Card title="Daily goal">
          <Toggle label="Choose my goal for me" value={w.autoGoal !== false} onValueChange={(v) => setWater((x) => ({ ...withDefaults(x), autoGoal: v }))}
            hint={rec ? `${fmtNum(rec.goalMl)} ml` : 'Add your weight and age in "About me" and the app will suggest a goal.'} />
          <T bold style={{ marginTop: 12, marginBottom: 8 }}>Set my own goal</T>
          <Choice options={[1500, 2000, 2500, 3000, 3500, 4000].map((g) => ({ key: g, label: `${g / 1000} L` }))} value={w.goalMl}
            onChange={(g) => setWater((x) => ({ ...setGoal(x, g), autoGoal: false }))} />
          {bonus.ml ? <T dim small>{`${t('Active day')}: +${bonus.ml} ml`}</T> : null}
          <T bold style={{ marginTop: 12, marginBottom: 8 }}>My glass size</T>
          <Choice options={GLASSES.map((g) => ({ key: g, label: `${g} ml` }))} value={w.glassMl} onChange={(g) => setWater((x) => ({ ...withDefaults(x), glassMl: g }))} />
        </Card>
        <Card title="Reminder times">
          <Toggle label="Stop reminders once I reach my goal" value={w.remind.stopAtGoal} onValueChange={(v) => remind({ stopAtGoal: v })} />
          <Row style={{ marginTop: 12 }}>
            <View style={{ flex: 1 }}><Field label="From" value={w.remind.from} onChangeText={(v) => remind({ from: v })} placeholder="08:00" /></View>
            <View style={{ flex: 1 }}><Field label="Until" value={w.remind.to} onChangeText={(v) => remind({ to: v })} placeholder="21:00" /></View>
          </Row>
          <T bold style={{ marginBottom: 8 }}>On which days?</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
            {ALL_DAYS.map((d) => <Chip key={d} label={weekdayShort(d)} on={remindDaysOf(w).includes(d)} onPress={() => setWater((x) => toggleRemindDay(x, d))} />)}
          </View>
          <Toggle label="Quiet time (no reminders)" value={q.enabled} onValueChange={(v) => setWater((x) => ({ ...withDefaults(x), quiet: withQuiet(x?.quiet, { enabled: v }) }))}
            hint={q.enabled ? `${q.from} – ${q.to}` : 'Reminders in this window wait until it ends.'} />
          {q.enabled ? (
            <>
              <T bold style={{ marginTop: 12, marginBottom: 8 }}>Quiet from</T>
              <Choice options={['20:00', '21:00', '22:00', '23:00'].map((x) => ({ key: x, label: x }))} value={q.from} onChange={(v) => setWater((x) => ({ ...withDefaults(x), quiet: withQuiet(x?.quiet, { from: v }) }))} />
              <T bold style={{ marginBottom: 8 }}>Quiet until</T>
              <Choice options={['05:00', '06:00', '07:00', '08:00'].map((x) => ({ key: x, label: x }))} value={q.to} onChange={(v) => setWater((x) => ({ ...withDefaults(x), quiet: withQuiet(x?.quiet, { to: v }) }))} />
            </>
          ) : null}
        </Card>
      </Collapse>
    </Screen>
  );
}
