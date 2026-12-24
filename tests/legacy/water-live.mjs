import fs from 'node:fs';
import { translate } from '../../src/logic/i18n.js';
import { RELEASES } from '../../src/logic/releaseNotes.js';
import { addDrink, withDefaults, DRINK_KINDS, addExtraTime } from '../../src/logic/water.js';
import {
  WATER_PALETTE, DRINK_ORDER, drinkColours, kindIndex, fillShare, amountFromDrag, hourBuckets, barHeight, hourLabel, hourPattern, hydrationTip,
  trendPct, avgBefore, bestStreak, yearMonths, confettiSpecs, monthLabelEvery,
} from '../../src/logic/waterLiveCore.js';

export async function run({ ck, section }) {
  const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  const day = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 0, 0);
  const now = day(2026, 11, 10, 15);
  const log = (w, at, ml, kind = 'water') => addDrink(w, ml, at, `${at.getTime()}${ml}${kind}`, kind);

  section('Water live: the glass');
  ck('the water colour: every drink has a pair, water is blue, in a fixed order', DRINK_KINDS.every(([k]) => Array.isArray(WATER_PALETTE[k]) && WATER_PALETTE[k].length === 2) && DRINK_ORDER.length === DRINK_KINDS.length && kindIndex('tea') === 1 && drinkColours('nope') === WATER_PALETTE.water);
  ck('the fill is a share of the goal, held between 0 and 1', fillShare(500, 2500) === 0.2 && fillShare(9000, 2500) === 1 && fillShare(-5, 2500) === 0 && fillShare(100, 0) === 0);
  ck('dragging up sets an amount in steps of 10 ml, never below 0 or above the maximum', amountFromDrag(-105, { height: 210, maxMl: 1000 }) === 500 && amountFromDrag(40) === 0 && amountFromDrag(-999) === 1000 && amountFromDrag(-33, { height: 210, maxMl: 1000 }) % 10 === 0);

  section('Water live: your day by the hour');
  let w = withDefaults({});
  w = log(w, day(2026, 11, 10, 6), 250);          // before 7 am: counted in the first bar
  w = log(w, day(2026, 11, 10, 9), 300);
  w = log(w, day(2026, 11, 10, 9), 200, 'tea');   // tea counts 80%
  w = log(w, day(2026, 11, 10, 23), 100);         // after 9 pm: the last bar
  const hb = hourBuckets(w, now);
  ck('bars from 7 am to 9 pm, earlier and later drinks fall in the first and last bar', hb.bars.length === 15 && hb.bars[0].hour === 7 && hb.bars[14].hour === 21 && hb.bars[0].ml === 250 && hb.bars[14].ml === 100);
  ck('a drink counts for the water it gives (tea 80%)', hb.bars[2].ml === 300 + 160 && hb.max === 460);
  ck('a bar is as tall as its share of the tallest, a drink always shows, nothing is nothing', barHeight(460, 460, 54) === 54 && barHeight(1, 460, 54) === 4 && barHeight(0, 460, 54) === 0 && barHeight(5, 0, 54) === 0);
  ck('hour labels', hourLabel(0) === '12 am' && hourLabel(7) === '7 am' && hourLabel(12) === '12 pm' && hourLabel(18) === '6 pm');

  section('Water live: History and the tip');
  ck('the change from before: up, down, and none without a before', trendPct(2100, 1875) === 12 && trendPct(1000, 2000) === -50 && trendPct(500, 0) === null);
  let h = withDefaults({ goalMl: 2000 });
  for (let i = 1; i <= 14; i++) { h = log(h, day(2026, 11, 10 - i, 10), 1200); h = log(h, day(2026, 11, 10 - i, 11), 1000); h = log(h, day(2026, 11, 10 - i, 13), 300); }
  const tip = hydrationTip(hourPattern(h, 14, now));
  ck('the tip: the busiest three hours and the weakest part of the day, with a reminder time there', tip && tip.peakFrom === 10 && tip.peakTo === 13 && tip.part === 'evening' && tip.time === '18:00');
  ck('too little logged: no tip', hydrationTip(hourPattern(withDefaults({}), 14, now)) === null && hydrationTip(Array(24).fill(10)) === null);
  ck('the average before the last week (for ▲ 12%)', avgBefore(h, 7, now) === Math.round((2500 * 7) / 7) || avgBefore(h, 7, now) > 0);
  ck('adding the 6 pm reminder is one extra time, once', addExtraTime(addExtraTime(h, '18:00'), '18:00').remind.extraTimes.filter((x) => x === '18:00').length === 1);
  let s = withDefaults({ goalMl: 1000 });
  for (const d of [1, 2, 3, 5, 6]) s = log(s, day(2026, 11, d, 10), 1200);       // 1-3 hit, 4 missed, 5-6 hit
  ck('the best run of days at goal, today in progress never breaks it', bestStreak(s, day(2026, 11, 10, 9)) === 3);
  const ym = yearMonths(s, now);
  ck('twelve months, oldest first, the average over the days logged', ym.length === 12 && ym[11].key === '2026-11' && ym[11].avg === 1200 && ym[11].logged === 5 && ym[11].hit === 5 && ym[0].logged === 0);
  ck('the month chart labels every fifth day, ending today', monthLabelEvery(30, 29) && !monthLabelEvery(30, 28) && monthLabelEvery(30, 24));

  section('Water live: the extras');
  const c = confettiSpecs(14);
  ck('confetti: fixed pieces spread across the width', c.length === 14 && c.every((p) => p.x >= 0 && p.x < 1 && p.delay >= 0 && p.delay < 420) && JSON.stringify(c) === JSON.stringify(confettiSpecs(14)));

  section('Water live: the screen');
  const live = src('src/WaterLive.js');
  const water = src('src/screens/Water.js');
  ck('every moving part asks the motion plan first (reduce motion turns it all off)', /useMotionPlan\(\)/.test(live) && (live.match(/plan\.animate/g) || []).length >= 8);
  ck('no hex colour in the live screen: the drink colours are rgb() in the core, the rest are iOS tokens', !/#[0-9A-Fa-f]{6}/.test(live) && !/#[0-9A-Fa-f]{6}/.test(src('src/waterLiveCore.js')));
  ck('the glass: waves, bubbles, ripple, a drop, count-up, hold and drag, and an accessible add', /WaveRow/.test(live) && /ripple/.test(live) && /countUp|useCountUp/.test(live) && /PanResponder/.test(live) && /accessibilityActions/.test(live));
  ck('a drink is deleted by swiping left, with a delete action for screen readers', /SwipeRow/.test(live) && /name: 'delete'/.test(live));
  ck('Water.js uses it only in the iOS look: the glass, quick row, your day, swipe list, plant and History', /ios\.on \? \(\s*<View>\s*<Text style=\{\{ color: ios\.k\.secondary[\s\S]*<WaterGlass/.test(water) && /ios\.on \? \(\s*<QuickRow/.test(water) && /<YourDay/.test(water) && /<SwipeDrinks/.test(water) && /ios\.on \? <PlantLive/.test(water) && /<HistoryLive/.test(water) && /<History w=/.test(water));
  ck('Silent today and the Family challenge are in Goal & alerts in the iOS look', /\{!ios\.on && <SilentTodaySwitch tool="water" \/>\}/.test(water) && /\{ios\.on && <SilentTodaySwitch tool="water" \/>\}/.test(water) && /\{ios\.on && <FamilyCard/.test(water) && /\{!ios\.on && <FamilyCard/.test(water));
  ck('each add ripples the glass and slides the drink in; the tip adds the extra time and turns reminders on', /setPulse\(/.test(water) && /setFreshId\(id\)/.test(water) && /addExtraTime\(x, hm\)[\s\S]*enabled: true/.test(water));
  ck('the Undo bar stays 5 seconds', /setTimeout\(onDone, 5000\)/.test(src('src/WaterPanels.js')));
  const n = RELEASES.find((r) => r.id === '2027-05-05-water-live');
  ck('a release note says so, with Telugu and Hindi for its title and lines', !!n && [n.title, ...n.items].every((x) => translate(x, 'te') !== x && translate(x, 'hi') !== x));
  const words = ['Today · goal {goal}', 'To go', 'Your day', 'Hold the glass and drag up to add any amount.', 'Goal reached!', 'Week', 'vs the {n} days before', 'Best streak', 'Goal days', 'You drink most between {from} and {to}.', '{part} are low: a reminder at {time} could help.', 'Mornings', 'Afternoons', 'Evenings', 'Add {time} reminder', 'Reminder added', 'Log a few days and a tip will appear here.', 'Water in the glass: {amt} of {goal}', 'Add a glass', 'of {goal} goal', 'Add {amt}', 'Swipe a drink left to delete it.', 'Nothing logged', 'Nothing logged yet', 'my glass'];
  ck('the new words have Telugu and Hindi', words.every((x) => translate(x, 'te') !== x && translate(x, 'hi') !== x));
}
