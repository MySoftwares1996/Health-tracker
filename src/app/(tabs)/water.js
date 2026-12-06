import React, { useState } from 'react';
import { View } from 'react-native';
import { useStore, useSection } from '../../state/store';
import { useSteps } from '../../services/steps';
import { Screen, Title, Card, T, Row, Btn, Ring, Stat, Bars, Chip, Choice, Field, Toggle, ListItem, Empty, useTheme, fmtNum, t } from '../../ui/kit';
import {
  withDefaults, totalOn, goalOn, addDrink, removeDrink, drinksOn, lastDays, streak, setGoal, waterOf, DRINK_KINDS, GLASSES, INTERVALS,
  topAmounts, paceNow, plantOf, nextReminder, dayBonus, remindDaysOf, toggleRemindDay, ALL_DAYS,
} from '../../logic/water';
import { hourBuckets, hourLabel, hydrationTip, hourPattern } from '../../logic/waterLiveCore';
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
  const [custom, setCustom] = useState('');
  const now = new Date();
  const w = withDefaults(water);
  const ml = totalOn(w, now);
  const goal = goalOn(w, now);
  const pace = paceNow(w, now);
  const plant = plantOf(w, now);
  const week = lastDays(w, 7, now);
  const { bars: buckets } = hourBuckets(w, now);
  const tip = hydrationTip(hourPattern(w, 14, now));
  const next = nextReminder(w, now);
  const rec = recommendGoals(db, now).water;
  const bonus = dayBonus({ steps: steps.today });
  const q = toolQuietOf(w.quiet);

  const drink = (amount) => setWater((x) => addDrink(x, amount, new Date(), undefined, kind));
  const remind = (patch) => setWater((x) => { const cur = withDefaults(x); return { ...cur, remind: { ...cur.remind, ...patch } }; });

  return (
    <Screen>
      <Title sub={`${plant.emoji} ${t(plant.label)}`}>Water</Title>

      <Card>
        <View style={{ alignItems: 'center', marginBottom: 10 }}>
          <Ring size={190} value={ml} goal={goal} color={c.water} label={`${fmtNum(ml)} ml`} sub={`${t('of')} ${fmtNum(goal)} ml`} />
        </View>
        {pace.behind > 0 ? <T dim small style={{ textAlign: 'center' }}>{`${t('Behind by')} ${fmtNum(pace.behind)} ml ${t('for this time of day')}`}</T> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 10, justifyContent: 'center' }}>
          {DRINK_KINDS.map(([k, label, , emoji]) => <Chip key={k} label={`${emoji} ${t(label)}`} on={kind === k} onPress={() => setKind(k)} />)}
        </View>
        <Row style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          {topAmounts(w, 4, now).map((a) => <Btn key={a} title={`+${a} ml`} onPress={() => drink(a)} />)}
        </Row>
        <Row style={{ marginTop: 10 }}>
          <View style={{ flex: 1 }}><Field placeholder="Other amount (ml)" value={custom} onChangeText={setCustom} keyboardType="number-pad" /></View>
          <Btn kind="plain" title="Add" disabled={!(Number(custom) > 0)} onPress={() => { drink(Number(custom)); setCustom(''); }} style={{ marginBottom: 10 }} />
        </Row>
      </Card>

      <Card title="Today">
        <Bars values={buckets.map((b) => b.ml)} labels={buckets.map((b, i) => (i % 3 === 0 ? hourLabel(b.hour) : ''))} height={90} color={c.water} />
        {drinksOn(w, now).length ? drinksOn(w, now).map((x) => {
          const k = DRINK_KINDS.find(([key]) => key === (x.kind || 'water'));
          return (
            <ListItem key={x.id} icon={k?.[3]} title={`${x.ml} ml ${t(k?.[1] || 'Water')}`} sub={`${timeText(x.at)}${x.kind && x.kind !== 'water' ? ` · ${t('counts as')} ${waterOf(x)} ml` : ''}`}
              right={<Btn small kind="plain" title="✕" onPress={() => setWater((cur) => removeDrink(cur, x.id, new Date(x.at)))} />} />
          );
        }) : <Empty>Nothing logged yet today.</Empty>}
        {tip ? <T dim small style={{ marginTop: 8 }}>{`💡 ${t('You drink most between')} ${hourLabel(tip.peakFrom)} – ${hourLabel(tip.peakTo)}. ${t('Least in the')} ${t(tip.part)} (${tip.lowShare}%): ${t('a glass around')} ${tip.time} ${t('helps most')}.`}</T> : null}
      </Card>

      <Card title="Last 7 days" right={<T dim small>{`🔥 ${streak(w, now)} ${t('day streak')}`}</T>}>
        <Bars values={week.map((d) => d.ml)} labels={week.map((d) => weekdayShort(d.date.getDay()))} goal={goal} color={c.water} />
        <Row style={{ marginTop: 8 }}>
          <Stat label="Days at goal" value={`${week.filter((d) => d.hit).length}/7`} />
          <Stat label="Average" value={`${fmtNum(week.reduce((s, d) => s + d.ml, 0) / 7)} ml`} />
        </Row>
      </Card>

      <Card title="Goal">
        <Toggle label="Auto goal from my profile" value={w.autoGoal !== false} onValueChange={(v) => setWater((x) => ({ ...withDefaults(x), autoGoal: v }))}
          hint={rec ? `${fmtNum(rec.goalMl)} ml: ${rec.why.join('; ')}` : 'Add your weight and date of birth in Profile for a recommended goal.'} />
        <T dim small style={{ marginTop: 8 }}>Daily goal</T>
        <Choice options={[1500, 2000, 2500, 3000, 3500, 4000].map((g) => ({ key: g, label: `${g / 1000} L` }))} value={w.goalMl}
          onChange={(g) => setWater((x) => ({ ...setGoal(x, g), autoGoal: false }))} />
        {bonus.ml ? <T dim small>{`${t('Active day')}: +${bonus.ml} ml (${bonus.why.join(', ')})`}</T> : null}
        <T dim small style={{ marginTop: 8 }}>Glass size</T>
        <Choice options={GLASSES.map((g) => ({ key: g, label: `${g} ml` }))} value={w.glassMl} onChange={(g) => setWater((x) => ({ ...withDefaults(x), glassMl: g }))} />
      </Card>

      <Card title="Reminders">
        <Toggle label="Remind me to drink" value={w.remind.enabled} onValueChange={(v) => remind({ enabled: v })}
          hint={next ? `${t('Next')}: ${timeText(next.toISOString())}` : undefined} />
        <Toggle label="Stop once the goal is reached" value={w.remind.stopAtGoal} onValueChange={(v) => remind({ stopAtGoal: v })} />
        <T dim small style={{ marginTop: 8 }}>Every</T>
        <Choice options={INTERVALS.map((m) => ({ key: m, label: m < 60 ? `${m} min` : `${m / 60} h` }))} value={w.remind.everyMin} onChange={(m) => remind({ everyMin: m })} />
        <Row>
          <View style={{ flex: 1 }}><Field label="From" value={w.remind.from} onChangeText={(v) => remind({ from: v })} placeholder="08:00" /></View>
          <View style={{ flex: 1 }}><Field label="To" value={w.remind.to} onChangeText={(v) => remind({ to: v })} placeholder="21:00" /></View>
        </Row>
        <T dim small>Days</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>
          {ALL_DAYS.map((d) => <Chip key={d} label={weekdayShort(d)} on={remindDaysOf(w).includes(d)} onPress={() => setWater((x) => toggleRemindDay(x, d))} />)}
        </View>
        <Toggle label="Quiet hours" value={q.enabled} onValueChange={(v) => setWater((x) => ({ ...withDefaults(x), quiet: withQuiet(x?.quiet, { enabled: v }) }))}
          hint={q.enabled ? `${q.from} – ${q.to}` : 'Reminders inside the window wait until it ends.'} />
        {q.enabled ? (
          <>
            <T dim small>Quiet from</T>
            <Choice options={['20:00', '21:00', '22:00', '23:00'].map((x) => ({ key: x, label: x }))} value={q.from} onChange={(v) => setWater((x) => ({ ...withDefaults(x), quiet: withQuiet(x?.quiet, { from: v }) }))} />
            <T dim small>Quiet to</T>
            <Choice options={['05:00', '06:00', '07:00', '08:00'].map((x) => ({ key: x, label: x }))} value={q.to} onChange={(v) => setWater((x) => ({ ...withDefaults(x), quiet: withQuiet(x?.quiet, { to: v }) }))} />
          </>
        ) : null}
      </Card>
    </Screen>
  );
}
