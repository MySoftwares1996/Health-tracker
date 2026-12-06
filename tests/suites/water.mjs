import fs from 'node:fs';
import { DEFAULT_WATER, WATER_ALARM_PREFIX, waterAmount, waterAlarmId, isWaterAlarm, alertWord, withDefaults, addDrink, removeDrink, totalOn, lastDays, streak, reminderTimes, reminderMessage, drinksOn, paceNow, lastHourMl, nextReminder, periodStats } from '../../src/logic/water.js';
import { ringArc } from '../../src/logic/ringArc.js';
import { syncWaterReminders } from '../../src/logic/waterNotify.js';
import { __live, cancelAllScheduledNotificationsAsync } from 'expo-notifications';

export async function run({ ck, section }) {
  section('Hydration');
  const at = (d, h, m = 0) => new Date(2026, 9, d, h, m);
  let w = { ...DEFAULT_WATER, log: {} };
  w = addDrink(w, 250, at(5, 9), 'a');
  w = addDrink(w, 500, at(5, 11), 'b');
  ck('drinks add up for the day', totalOn(w, at(5, 20)) === 750);
  ck('...and not onto another day', totalOn(w, at(6, 9)) === 0);
  ck('a nonsense amount is ignored', addDrink(w, -5, at(5, 12)) === w && addDrink(w, 'x', at(5, 12)) === w);
  ck('a drink can be taken back out', totalOn(removeDrink(w, 'a', at(5, 20)), at(5, 20)) === 500);

  const rows = lastDays(w, 3, at(5, 20));
  ck('the last days run oldest first, ending today', rows.length === 3 && rows[2].ml === 750 && rows[0].ml === 0);
  let full = addDrink(w, 2000, at(5, 12), 'c');
  ck('reaching the goal marks the day', lastDays(full, 1, at(5, 20))[0].hit);
  ck('a streak counts days at the goal, today still open does not break it', streak(addDrink(addDrink({ ...DEFAULT_WATER, log: {} }, 2500, at(3, 10), 'x'), 2500, at(4, 10), 'y'), at(5, 8)) === 2);
  ck('...a missed day breaks it', streak(addDrink({ ...DEFAULT_WATER, log: {} }, 2500, at(3, 10), 'x'), at(5, 8)) === 0);

  const times = reminderTimes(w, at(5, 9, 30), 1);
  ck('reminders run hourly from the next slot to 21:00', times[0].getHours() === 10 && times[times.length - 1].getHours() === 21 && times.length === 12, `${times.length}`);
  ck('they stop for today once the goal is reached', reminderTimes(full, at(5, 9, 30), 1).length === 0);
  ck('...but tomorrow\'s are still booked', reminderTimes(full, at(5, 9, 30), 2).length === 14 && reminderTimes(full, at(5, 9, 30), 2)[0].getDate() === 6);
  ck('off means none', reminderTimes({ ...w, remind: { ...DEFAULT_WATER.remind, enabled: false } }, at(5, 9)).length === 0);
  ck('the next reminder says how much is left', /750 of 2500 ml.*1750 ml to go/.test(reminderMessage(w, at(5, 14), at(5, 13, 30)).body));
  ck('one booked hours ahead says nothing that goes out of date', !/so far/.test(reminderMessage(w, at(5, 18), at(5, 9, 30)).body) && /Have a glass/.test(reminderMessage(w, at(5, 18), at(5, 9, 30)).body));

  // A day that is always ahead of the real clock: reminders already in the past are (rightly) never booked,
  // so a fixed date made this check fail once that date had gone by.
  const ahead = new Date(); ahead.setDate(ahead.getDate() + 7); ahead.setHours(9, 30, 0, 0);
  await cancelAllScheduledNotificationsAsync();
  await Promise.all([syncWaterReminders(w, 'default', ahead), syncWaterReminders(w, 'default', ahead)]);
  const booked = __live().filter((n) => n.content.data?.kind === 'water-reminder').length;
  ck('re-booking twice at once leaves one set', booked > 0 && booked === reminderTimes(w, ahead).length, `${booked}`);

  section('Hydration page: pace, last hour, history');
  let p = { ...DEFAULT_WATER, goalMl: 2600, log: {} };
  p = addDrink(p, 250, new Date(2026, 9, 5, 8, 30), 'p1');
  p = addDrink(p, 500, new Date(2026, 9, 5, 9, 45), 'p2');
  ck("a day's drinks, newest first", drinksOn(p, new Date(2026, 9, 5)).map((x) => x.id).join() === 'p2,p1');
  // 08:00-21:00 is 13 hours; at 14:30 half the window has passed, so half of 2600 = 1300 is expected.
  const pace = paceNow(p, new Date(2026, 9, 5, 14, 30));
  ck('pace: half the day gone, about half the goal expected', pace.expected === 1300 && pace.behind === 550, JSON.stringify(pace));
  ck('pace: nothing expected before the day starts', paceNow(p, new Date(2026, 9, 5, 6, 0)).expected === 0);
  ck('pace: the whole goal after it ends', paceNow(p, new Date(2026, 9, 5, 22, 0)).expected === 2600);
  ck('last hour counts only the 60 minutes before now', lastHourMl(p, new Date(2026, 9, 5, 10, 0)) === 500 && lastHourMl(p, new Date(2026, 9, 5, 9, 0)) === 250);
  ck('next reminder is the next full step', nextReminder(p, new Date(2026, 9, 5, 9, 10)).getHours() === 10);
  p = addDrink(p, 3000, new Date(2026, 9, 3, 12, 0), 'p3');
  const st = periodStats(p, 7, new Date(2026, 9, 5, 20, 0));
  ck('7-day numbers: total, days logged, average over all days and over logged days', st.total === 3750 && st.logged === 2 && st.avg === 536 && st.avgLogged === 1875, JSON.stringify([st.total, st.logged, st.avg, st.avgLogged]));
  ck('best day and days at goal', st.best.key === '2026-10-03' && st.atGoal === 1);
  ck('removing a drink from an earlier day works', totalOn(removeDrink(p, 'p3', new Date(2026, 9, 3)), new Date(2026, 9, 3)) === 0);

  section('Progress ring arc');
  ck('a quarter ring ends at 3 o\'clock', ringArc(50, 50, 40, 0.25) === 'M 50 10 A 40 40 0 0 1 90.00 50.00', ringArc(50, 50, 40, 0.25));
  ck('three quarters takes the long way round', /40 40 0 1 1 /.test(ringArc(50, 50, 40, 0.75)));
  ck('nothing drawn at 0', ringArc(50, 50, 40, 0) === '');

  const mid = addDrink({ ...DEFAULT_WATER, log: {} }, 400, new Date(2026, 9, 5, 23, 50), 'late');
  ck('a drink at 23:50 still counts in the last hour at 00:20', lastHourMl(mid, new Date(2026, 9, 6, 0, 20)) === 400);

  section('Water alert: tap opens the tool, logging a drink closes the app');
  const app = fs.readFileSync(new URL('../../App.js', import.meta.url), 'utf8');
  const scr = fs.readFileSync(new URL('../../src/logic/screens/Water.js', import.meta.url), 'utf8');
  ck('a tapped water alert opens the Water tool, marked as coming from an alert', /routeForNotification\(payload\)/.test(app) && /'water-reminder': \['Water', \{ fromAlert: true \}\]/.test(fs.readFileSync(new URL('../../src/logic/notifyRoute.js', import.meta.url), 'utf8')));
  ck('only a drink logged from an alert closes the app, after saving and re-booking the reminders', /if \(!fromAlert \|\| closing\) return;[\s\S]*await flush\(\);[\s\S]*syncWaterReminders\(next, ring\)[\s\S]*BackHandler\.exitApp\(\)/.test(scr));
  ck('every way of adding a drink goes through it (quick amounts and "other")', (scr.match(/logDrink\(/g) || []).length >= 3 && /widgetAdd/.test(scr) && !/onPress=\{\(\) => set\(\(x\) => addDrink/.test(scr));
  section('Hydration: alarm or reminder');
  const wid = waterAlarmId(new Date(2026, 9, 5, 9));
  ck('a water alarm id borrows the medicine alarm shape (Snooze 10 min, Done) and is recognised as water', wid.startsWith(WATER_ALARM_PREFIX) && /:glass~p1~s10$/.test(wid) && isWaterAlarm(wid) && !isWaterAlarm('alarm:med-123@2026-10-05-0900:dose~p2~s10') && !isWaterAlarm('alarm:abc:ring'));
  ck('the setting defaults to a notification, and the screen says "alarm" or "reminder" to match', withDefaults({}).remind.alert === 'notification' && alertWord({}) === 'reminder' && alertWord({ remind: { alert: 'alarm' } }) === 'alarm');
  const scr2 = fs.readFileSync(new URL('../../src/logic/screens/Water.js', import.meta.url), 'utf8');
  const appSrc = fs.readFileSync(new URL('../../App.js', import.meta.url), 'utf8');
  const medN = fs.readFileSync(new URL('../../src/logic/medicineNotify.js', import.meta.url), 'utf8');
  ck('the Water settings offer Reminder or Alarm, and the status line names the choice', /setRemind\(\{ alert: v \}\)/.test(scr2) && /next \$\{alertWord\(w\)\}/.test(scr2));
  ck('Done on a water alarm adds a glass (also when answered with the app closed); the medicine alarms leave water alarms alone', /isWaterAlarm\(x\.taskId\)/.test(appSrc) && /addDrink\(w, waterAmount\(x\.action, w\.glassMl\)/.test(appSrc) && /!isWaterAlarm\(id\)/.test(medN));
  const ringKt = fs.readFileSync(new URL('../../modules/native-tools/android/src/main/java/expo/modules/nativetools/AlarmRingingActivity.kt', import.meta.url), 'utf8');
  const actKt = fs.readFileSync(new URL('../../modules/native-tools/android/src/main/java/expo/modules/nativetools/AlarmActions.kt', import.meta.url), 'utf8');
  ck('a water alarm adds the amount it was answered with, or one glass for Done', waterAmount('ADD500', 250) === 500 && waterAmount('ADD750', 250) === 750 && waterAmount('DONE', 330) === 330 && waterAmount(undefined, 250) === 250);
  ck('the locked-phone screen of a water alarm offers +250, +500, +750 and Skip (and Snooze), answered without opening the app', /isWaterAlarm\(taskId\)/.test(ringKt) && /intArrayOf\(250, 500, 750\)/.test(ringKt) && /finishWithAction\("SKIP"\)/.test(ringKt) && /Regex\("ADD\\\\d\{2,4\}"\)\.matches/.test(actKt) && /waterAmount\(x\.action, w\.glassMl\)/.test(appSrc));
  const svcKt = fs.readFileSync(new URL('../../modules/native-tools/android/src/main/java/expo/modules/nativetools/AlarmRingService.kt', import.meta.url), 'utf8');
  const bigXml = fs.readFileSync(new URL('../../modules/native-tools/android/src/main/res/layout/alarm_notification_big.xml', import.meta.url), 'utf8');
  ck('while the phone is in use a water alarm\'s banner has five buttons: +250, +500, +750, Skip and Snooze', /alarm_btn_extra/.test(bigXml) && /\("\+250" to "ADD250"\)/.test(svcKt) && /\("\+750" to "ADD750"\)/.test(svcKt) && /\("Skip" to "SKIP"\)/.test(svcKt) && /\("Snooze" to "SNOOZE"\)/.test(svcKt));
  ck('the person picks the drinking time on the alarm (30 s, 45 s, 1, 2 or 5 min), remembered for next time; minutes count down as 1:45', /DRINK_CHOICES_S = intArrayOf\(30, 45, 60, 120, 300\)/.test(ringKt) && /putInt\(DRINK_KEY, seconds\)/.test(ringKt) && /AlarmRingService\.pauseSound\(this, pauseMs\)/.test(ringKt) && /CountDownTimer\(pauseMs, 1000L\)/.test(ringKt) && /%02d/.test(ringKt));
  ck('a long drinking pause never runs into the give-up time (2 minutes of ringing kept after it)', /ms \+ 120_000L/.test(svcKt) && /handler\.removeCallbacks\(gt\)/.test(svcKt) && /giveUpTask = Runnable \{ giveUp\(taskId\) \}/.test(svcKt));
  ck('the full-screen water alarm has "I\'m drinking": the sound is held for 45 seconds with a countdown and an amount to enter, and rings again by itself if none is entered', /DRINK_PAUSE_MS = 45_000L/.test(ringKt) && /startDrinking\(sec\)/.test(ringKt) && /countdownText\(left \* 1000L\)/.test(ringKt) && /Other amount…/.test(ringKt) && /fun pauseSound\(ctx: Context, ms: Long\)/.test(svcKt) && /handler\.postDelayed\(resumeTask, ms\)/.test(svcKt) && /if \(paused\) return/.test(svcKt));
  ck('the start trace is written when the app screen first renders, not when a background task loads App.js', /let bootChecked = false;/.test(appSrc) && /if \(!bootChecked\) \{ bootChecked = true; checkLastBoot\(\); \}/.test(appSrc) && !/^checkLastBoot\(\);/m.test(appSrc));
}

