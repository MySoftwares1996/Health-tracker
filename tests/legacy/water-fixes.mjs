import fs from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  withDefaults, addDrink, totalOn, streak, lastDays, goalOn, setGoal, dayBonus, mergeQueued, waterOf, reminderMessage, reminderTimes,
  paceNow, topAmounts, restoreDrink, earlierTime, addContainer, removeContainer, weekSummary, plantOf, makeWaterShare, parseWaterShare, familyBoard,
} from '../../src/logic/water.js';
import { queueDrink, readQueue, undoLastQueued, takeQueue } from '../../src/logic/waterQueue.js';
import { waterWidgetData } from '../../src/logic/widgetData.js';

export async function run({ ck, section }) {
  const at = (d, h, m = 0) => new Date(2026, 9, d, h, m);
  const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

  section('Water fixes: each day keeps its goal');
  let w = withDefaults({ goalMl: 2000 });
  for (let d = 20; d <= 24; d++) w = addDrink(w, 2000, at(d, 10), `d${d}`);
  ck('five days at a 2 L goal make a run of five', streak(w, at(24, 20)) === 5);
  w = setGoal(w, 3000, at(25, 8));
  ck('raising the goal today leaves the past days at their old goal (the run stays)', goalOn(w, at(24, 12)) === 2000 && goalOn(w, at(25, 12)) === 3000 && streak(w, at(25, 9)) === 5);
  ck('the history says what each day\'s goal was', lastDays(w, 2, at(25, 20))[0].goal === 2000 && lastDays(w, 2, at(25, 20))[1].goal === 3000);
  ck('a busy or hot day adds to that day only', goalOn({ ...w, bonusByDay: { '2026-10-25': 500 } }, at(25, 9)) === 3500 && goalOn({ ...w, bonusByDay: { '2026-10-25': 500 } }, at(24, 9)) === 2000);
  ck('the extra: 6,000 / 10,000 steps and 32 / 37 °C', dayBonus({ steps: 6000 }).ml === 250 && dayBonus({ steps: 10000, maxTempC: 38 }).ml === 1000 && dayBonus({ maxTempC: 33 }).ml === 250 && dayBonus({}).ml === 0);
  ck('Auto in the daily goals uses setGoal too', /setGoal\(db\.water, rec\.water\.goalMl, now\)/.test(src('src/dailyGoals.js')));

  section('Water: only water is offered (1.2.2)');
  {
    const wsrc = fs.readFileSync(new URL('../../src/logic/screens/Water.js', import.meta.url), 'utf8');
    const panels = fs.readFileSync(new URL('../../src/logic/WaterPanels.js', import.meta.url), 'utf8');
    ck('the drink-type chips (Tea, Coffee, Milk, Buttermilk, Juice) are gone; every tap logs water; the amounts stay', !/KindChips/.test(wsrc) && !/KindChips/.test(panels) && /const kind = 'water'/.test(wsrc) && /<QuickRow amounts=\{quick\}/.test(wsrc) && /tr\('Add water'\)/.test(wsrc));
  }
  section('Water fixes: drink kinds');
  ck('tea counts 80%, milk 90%, water all', waterOf({ ml: 250, kind: 'tea' }) === 200 && waterOf({ ml: 100, kind: 'milk' }) === 90 && waterOf({ ml: 250 }) === 250);
  const k = addDrink(withDefaults({}), 250, at(5, 9), 't', 'coffee');
  ck('a coffee is kept with its kind and counted at its share', k.log['2026-10-05'][0].kind === 'coffee' && totalOn(k, at(5, 9)) === 200);

  section('Water fixes: the queue (widget, reminder buttons, alarm in the background)');
  AsyncStorage.__reset();
  await queueDrink({ ml: 250, at: at(5, 9), id: 'n:abc:ADD250' });
  await queueDrink({ ml: 250, at: at(5, 9), id: 'n:abc:ADD250' });
  await queueDrink({ ml: 500, at: at(5, 10) });
  ck('a second delivery of the same button is one drink', (await readQueue()).length === 2);
  const undone = await undoLastQueued();
  ck('the widget\'s Undo takes the newest back out', undone.ml === 500 && (await readQueue()).length === 1);
  const q = await takeQueue();
  const merged = mergeQueued(withDefaults({}), q);
  ck('the app adds the queue to the log and empties it', totalOn(merged, at(5, 20)) === 250 && (await readQueue()).length === 0);
  ck('the same queue read twice is still one drink', totalOn(mergeQueued(merged, q), at(5, 20)) === 250);
  const wd = waterWidgetData({ water: { goalMl: 2000, glassMl: 250 } }, at(5, 12), [{ id: 'x', at: at(5, 11).toISOString(), ml: 500 }]);
  ck('the widget counts queued drinks and offers Undo', wd.drunk === '500 ml' && wd.canUndo && wd.glassMl === 250 && wd.big === 500);
  ck('the widget logs without opening the app', /clickAction === 'WATER_ADD'/.test(src('src/widgets.js')) && /queueDrink\(/.test(src('src/widgets.js')) && /undoLastQueued\(\)/.test(src('src/widgets.js')));
  ck('the reminder has +250 / +500 buttons answered in the background', /ADD250/.test(src('src/waterNotify.js')) && /answerWaterButton/.test(src('src/notify.js')) && /category: WATER_CATEGORY/.test(src('src/waterNotify.js')));
  ck('a background task books the reminders again without the app (and reads the alarm screen\'s answers)', /PT_WATER_REBOOK/.test(src('src/waterNotify.js')) && /drainWaterAlarmActions/.test(src('src/waterNotify.js')) && /registerTaskAsync/.test(src('src/waterNotify.js')));

  section('Water fixes: reminder words and pace');
  const r = withDefaults({ goalMl: 2000, log: {} });
  ck('a reminder booked hours ahead does not say an old "so far"', !/so far/.test(reminderMessage(r, at(5, 18), at(5, 9)).body));
  ck('the first of the day and the last say so', /Start/.test(reminderMessage(r, at(5, 8), at(5, 7)).title) && /sips/.test(reminderMessage(r, at(5, 20, 30), at(5, 20)).title));
  const behind = reminderTimes(r, at(5, 15), 1).length;
  const onPace = reminderTimes(addDrink(r, 1500, at(5, 14), 'p'), at(5, 15), 1).length;
  ck('behind by 500 ml or more: reminders come closer together', paceNow(r, at(5, 15)).behind >= 500 && behind > onPace);

  section('Water fixes: the Today tab');
  let u = withDefaults({ glassMl: 300 });
  for (let i = 0; i < 3; i++) u = addDrink(u, 400, at(5, 9 + i), `u${i}`);
  ck('the most-used amounts come first, the glass always there', topAmounts(u, 4, at(5, 20)).includes(400) && topAmounts(u, 4, at(5, 20)).includes(300) && topAmounts(u, 4, at(5, 20)).length === 4);
  const gone = u.log['2026-10-05'][0];
  const back = restoreDrink({ ...u, log: { '2026-10-05': u.log['2026-10-05'].slice(1) } }, gone);
  ck('Undo after ✕ puts the drink back on its day, once', totalOn(back, at(5, 20)) === 1200 && totalOn(restoreDrink(back, gone), at(5, 20)) === 1200);
  ck('earlier: minutes ago, or a time (still ahead means yesterday)', earlierTime(at(5, 12), { minsAgo: 30 }).getTime() === at(5, 11, 30).getTime()
    && earlierTime(at(5, 12), { hhmm: '09:15' }).getTime() === at(5, 9, 15).getTime() && earlierTime(at(5, 12), { hhmm: '23:00' }).getDate() === 4 && earlierTime(at(5, 12), { hhmm: '25:00' }) === null);
  const drunkEarlier = addDrink(withDefaults({}), 250, at(5, 9), 'e');
  ck('a drink logged earlier counts in the hour it was drunk', drunkEarlier.log['2026-10-05'][0].at === at(5, 9).toISOString());
  let c = addContainer(withDefaults({}), 'Office bottle', 750, 'c1');
  c = addContainer(c, 'office bottle', 1000, 'c2');
  ck('containers: one per name, removable', c.containers.length === 1 && c.containers[0].ml === 1000 && removeContainer(c, 'c2').containers.length === 0 && addContainer(c, '', 100).containers.length === 1);
  const scr = src('src/screens/Water.js');
  ck('the screen: long-press for earlier, an Undo bar, the plant, the family, a midnight tick, the queue on focus', /onLongPress=\{\(\) => setEarlier/.test(scr) && /<UndoBar/.test(scr) && !/<KindChips/.test(scr) && /<PlantCard/.test(scr) && /<FamilyCard/.test(scr) && /setTick/.test(scr) && /useFocusEffect/.test(scr) && /setGoal\(x, Number\(v\)\)/.test(scr));
  ck('the app redraws the widgets at midnight', /refreshWidgets\(\)\.catch\(quiet\('App'\)\); arm\(\);/.test(src('App.js')));

  section('Water fixes: the week, the plant, the family');
  let wk = withDefaults({ goalMl: 1000 });
  for (let d = 19; d <= 25; d++) wk = addDrink(wk, d % 2 ? 1000 : 500, at(d, 9), `w${d}`);
  const sum = weekSummary(wk, at(25, 20));
  ck('the Sunday summary: days at goal, the average and the driest time', sum.hit === 4 && /Average/.test(sum.body) && ['afternoons', 'evenings'].includes(sum.driest));
  ck('no summary for an empty week', weekSummary(withDefaults({}), at(25, 20)) === null);
  ck('the plant grows with the run', plantOf(withDefaults({}), at(5, 12)).stage === 0 && plantOf(w, at(24, 20)).stage === 2);
  const mine = makeWaterShare(wk, 'Ravi', at(25, 20));
  const back2 = parseWaterShare(JSON.stringify({ ...mine, name: 'Sita', hit: 6 }));
  ck('a shared week is read back and checked', back2.name === 'Sita' && back2.hit === 6 && parseWaterShare('{"kind":"other"}') === null && parseWaterShare('nonsense') === null);
  const board = familyBoard([back2], mine, at(25, 20));
  ck('the family board puts most days at goal first', board[0].name === 'Sita' && board[1].me);

  section('Water fixes: heat, walking');
  const ww = src('src/waterWeather.js');
  ck('the heat check uses a position the phone has, asks no permission, once a day', /getLastKnownPositionAsync/.test(ww) && !/request\w*PermissionsAsync/.test(ww) && /open-meteo/.test(ww) && /kept\.day === day/.test(ww));
  ck('"I walked" offers a glass of water', /nudgeAfterWalk\(/.test(src('App.js')) && /export async function nudgeAfterWalk/.test(src('src/waterNotify.js')));
  ck('the privacy policy names the weather lookup', /Open-Meteo/.test(src('docs/PRIVACY_POLICY.md')) && /Open-Meteo/.test(src('docs/PLAY_STORE.md')));
}
