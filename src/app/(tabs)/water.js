import React, { useState } from 'react';
import { toast, newDrink } from '../../ui/Toast';
import { Alert, Pressable, View } from 'react-native';
import { useSection } from '../../state/store';
import { Screen, Title, Card, T, Row, Btn, Ring, Stat, Bars, Chip, ListItem, Empty, Collapse, Note, FloatUp, useTheme, fmtNum, t } from '../../ui/kit';
import {
  withDefaults, totalOn, goalOn, addDrink, removeDrink, restoreDrink, drinksOn, lastDays, streak, waterOf, DRINK_KINDS,
  topAmounts, paceNow, plantOf, nextReminder,
} from '../../logic/water';
import { hourLabel, hydrationTip, hourPattern } from '../../logic/waterLiveCore';
import { weekdayShort } from '../../logic/dateText';

const timeText = (iso) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function Water() {
  const [water, setWater] = useSection('water');
  const c = useTheme();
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

  const drink = (amount) => { const { id, at } = newDrink(); setWater((x) => addDrink(x, amount, at, id, kind)); toast(`+${amount} ml`, { action: { label: 'Undo', onPress: () => setWater((x) => removeDrink(x, id, at)) } }); setPop((p) => ({ tick: p.tick + 1, text: `+${amount} ml` })); if (kind !== 'water') setKind('water'); };

  const tail = drinksOn(w, now);
  return (
    <Screen>
      <Title sub={`${plant.emoji} ${t(plant.label)}`}>Water</Title>

      <Card>
        <View style={{ alignItems: 'center', marginBottom: 14 }}>
          <FloatUp tick={pop.tick} text={pop.text} color={c.water} />
          <Ring size={220} stroke={20} value={ml} goal={goal} color={c.water} count={ml} suffix=" ml" sub={`${t('of')} ${fmtNum(goal)} ml`} />
          <T bold style={{ fontSize: 19, marginTop: 14, textAlign: 'center' }}>{ml >= goal ? 'You reached today\'s goal! 🎉' : `${fmtNum(goal - ml)} ml ${t('more to drink today')}`}</T>
          {pace.behind > 0 && ml < goal ? <T dim small style={{ textAlign: 'center', marginTop: 4, alignSelf: 'stretch' }}>{`${t('A little behind for this time of day')}`}</T> : null}
        </View>
        <Btn title={`+ 1 ${t('glass')} (${w.glassMl} ml)`} onPress={() => drink(w.glassMl)} />
      </Card>
      <Collapse title="A different amount or drink">
        <Card>
        <T dim small style={{ marginTop: 14, marginBottom: 8 }}>Other amounts</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {topAmounts(w, 4, now).filter((a) => a !== w.glassMl).slice(0, 3).map((a) => <Btn key={a} kind="plain" small title={`+${a} ml`} onPress={() => drink(a)} />)}
        </Row>
        <T dim small style={{ marginTop: 14, marginBottom: 8 }}>What did you drink?</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {DRINK_KINDS.map(([k, label, , emoji]) => <Chip key={k} label={`${emoji} ${t(label)}`} on={kind === k} onPress={() => setKind(k)} />)}
        </View>
        </Card>
      </Collapse>

      <Card title="Today">
        {tail.length ? tail.map((x) => {
          const k = DRINK_KINDS.find(([key]) => key === (x.kind || 'water'));
          return (
            <ListItem key={x.id} icon={k?.[3]} title={`${x.ml} ml ${t(k?.[1] || 'Water')}`} sub={`${timeText(x.at)}${x.kind && x.kind !== 'water' ? ` · ${t('counts as')} ${waterOf(x)} ml` : ''}`}
              right={<Pressable accessibilityRole="button" accessibilityLabel={`${t('Remove')} ${x.ml} ml`} hitSlop={10} style={{ minHeight: 44, minWidth: 64, alignItems: 'flex-end', justifyContent: 'center' }}
                onPress={() => Alert.alert(t('Remove this drink?'), `${x.ml} ml · ${timeText(x.at)}`, [{ text: t('Cancel'), style: 'cancel' }, { text: t('Remove'), style: 'destructive', onPress: () => { setWater((cur) => removeDrink(cur, x.id, new Date(x.at))); toast(t('Drink removed'), { action: { label: 'Undo', onPress: () => setWater((cur) => restoreDrink(cur, x)) } }); } }])}>
                <T color={c.danger}>{t('Remove')}</T>
              </Pressable>} />
          );
        }) : <Empty icon="💧">Nothing yet today. Tap the blue button after you drink.</Empty>}
        {tip ? <Note icon="💡">{`${t('You drink most between')} ${hourLabel(tip.peakFrom)} – ${hourLabel(tip.peakTo)}. ${t('Try a glass around')} ${tip.time}.`}</Note> : null}
      </Card>

      <Card title="Last 7 days" right={<T dim>{`🔥 ${streak(w, now)} ${t('days in a row')}`}</T>}>
        <Bars values={week.map((d) => d.ml)} labels={week.map((d) => weekdayShort(d.date.getDay()))} goal={goal} color={c.water} />
        <Row style={{ marginTop: 12 }}>
          <Stat label="Days you reached the goal" value={`${week.filter((d) => d.hit).length}/7`} />
          <Stat label="Average a day" value={`${fmtNum(week.reduce((sum, d) => sum + d.ml, 0) / 7)} ml`} />
        </Row>
      </Card>

      <T dim small style={{ textAlign: 'center' }}>{next ? `${t('Next reminder')}: ${timeText(next.toISOString())} · ` : ''}Goal, glass size and reminders are in Settings.</T>
    </Screen>
  );
}
