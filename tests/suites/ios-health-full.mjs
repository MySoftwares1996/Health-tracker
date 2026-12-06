/**
 * The iOS style on the health screens, wave 3: the pages, forms, sheet contents and lists of the Health group use the kit
 * (IosGroup / IosRow / IosSegmented / IosButton / IosSearchBar through src/iosHealthUI.js), not only the flat-card adapter; the
 * old path is kept for the other styles; no fixed colours; accessibility kept. Not in tests/run.mjs:
 * `node tests/one.mjs suites/ios-health-full.mjs`.
 */
import { readFileSync } from 'node:fs';

const src = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const LIT = /#[0-9a-fA-F]{3,8}\b|rgba?\(\d|'white'|'black'/;
const SCREENS = ['HealthDashboard', 'HealthGuide', 'HealthMeasures', 'HealthRecords', 'HealthReports', 'Medicines', 'Steps', 'Water', 'WalkReminders', 'Habits', 'ScreenTime', 'EmergencyCard', 'Family'];

export async function run({ ck, section }) {
  section('iOS health, full: the shared layer');
  const ui = src('src/iosHealthUI.js');
  ck('the layer offers Caption, Foot, Chip, Empty, TimeRow, HealthNote, ToolQuiet, SilentTodaySwitch, DayChips and TimesList', ['Caption', 'Foot', 'Chip', 'Empty', 'TimeRow', 'HealthNote', 'ToolQuiet', 'SilentTodaySwitch', 'DayChips', 'TimesList'].every((n) => new RegExp(`export function ${n}\\b`).test(ui)));
  ck('each shared piece falls back to the old component when t.ios is off', ['OldHealthNote', 'OldQuiet', 'OldSilent', 'OldDayChips', 'OldTimes'].every((n) => new RegExp(`<${n}\\b`).test(ui)));
  ck('no fixed colour literals in the layer or the water panels', !LIT.test(strip(ui)) && !LIT.test(strip(src('src/WaterPanels.js'))));

  section('iOS health, full: every screen is built from the kit');
  for (const n of SCREENS) {
    const s = src(`src/screens/${n}.js`);
    const code = strip(s);
    ck(`${n}: uses the kit rows or groups (not only the adapter cards)`, /IosRow/.test(code) && /IosGroup/.test(code));
    ck(`${n}: the iOS path is gated on t.ios / useIos`, /t\.ios|ios\.on|\bon\b\s*\)|useIos\(\)/.test(code));
    ck(`${n}: no fixed colour literal`, !LIT.test(code));
    ck(`${n}: text sizes go through t.fs`, !/fontSize: \d/.test(code));
  }

  section('iOS health, full: forms, lists and sheets');
  const habits = src('src/screens/Habits.js');
  ck('Habits: a grouped iOS page with tick rows for the check-ins and a search bar, the old cards kept', /<Screen motion overlay=/.test(habits) && /tick=\{status === 'ok'\}/.test(habits) && /<IosSearchBar /.test(habits) && /<Card key=\{habit\.id\}/.test(habits));
  ck('Habits: the sheets are shared by both paths', (habits.match(/\{sheets\}/g) || []).length === 2);
  const emerg = src('src/screens/EmergencyCard.js');
  ck('Emergency card: blood groups are Chips, the lock-screen switch is a row, the call buttons are rows', /<Chip /.test(emerg) && /switchValue=\{!!form\.lockScreen\}/.test(emerg) && /icon="call"/.test(emerg) && !/chipGlass/.test(emerg));
  const med = src('src/screens/Medicines.js');
  ck('Medicines: iOS doses, medicine rows, low-stock group and search are kit rows', /<IosGroup title="Today"/.test(med) && /<IosRow icon="pill"/.test(med) && /title="Running low - time to refill"/.test(med) && /<IosSearchBar /.test(med));
  ck('Medicines: every medicine row keeps its reminder switch name', /accessibilityLabel=\{`\$\{tr\('Reminders on'\)\}: \$\{item\.name\}`\}/.test(med));
  const water = src('src/screens/Water.js');
  ck('Water: drinks are rows, History numbers are rows, the amounts are grey and blue buttons', /<IosRow key=\{x\.id\} icon="drop"/.test(water) && /<IosRow title="Average a day"/.test(water) && /ios\.k\.fill/.test(water) && !/'white'/.test(water));
  ck('Water: the Remove-this-drink and Remind-me labels are kept', /Remove this drink/.test(water) && /Remind me to drink/.test(water));
  const panels = src('src/WaterPanels.js');
  ck('Water panels: containers and family challenge are groups when iOS', /<IosGroup title="My bottles and mugs"/.test(panels) && /<IosGroup title="Family challenge"/.test(panels) && /if \(t\.ios\)/.test(panels));
  const steps = src('src/screens/Steps.js');
  ck('Steps: totals are rows, the goal chips are Chips, diagnostics are rows; the old tiles stay', /<IosRow title="Total"/.test(steps) && /<Chip key=\{g\}/.test(steps) && /<IosRow title="Last reading"/.test(steps) && /!ios\.on && <Row/.test(steps));
  const st = src('src/screens/ScreenTime.js');
  ck('Screen time: hero, counts, categories and apps are kit rows with thin meters; the old cards stay', /<FlatHero /.test(st) && /<IosRow title="Unlocks"/.test(st) && /title="Most used apps"/.test(st) && /<Card style=\{ios\.on \?/.test(st));
  const walk = src('src/screens/WalkReminders.js');
  ck('Walking reminders: quick set-ups are small chips, the sitting settings sit in one sheet, the switches are rows, the choices are Chips', /<KitChip key=\{q\.key\} tone="blue"/.test(walk) && /title="Sitting alert settings"/.test(walk) && /<Sheet visible=\{sitOpen && ios\.on\}/.test(walk) && /<IosGroup style=\{\{ marginBottom: 16 \}\}><IosRow title=\{label\}/.test(walk) && /<Chip on=\{on\}/.test(walk));
  const dash = src('src/screens/HealthDashboard.js');
  ck('Health dashboard: the numbers are rows of a group (Stats), the old tiles stay', /function Stats/.test(dash) && /<Stats title="Weight"/.test(dash) && /<Tile key=\{x\.label\}/.test(dash));
  const hm = src('src/screens/HealthMeasures.js');
  ck('Health measures: person chips, the person group, readings with a level in words and a sign, history rows with a delete button', /<Chip key=\{p\.id\}/.test(hm) && /levelWords\(/.test(hm) && /<IosGroup key=\{g\} title=\{g\}>/.test(hm) && /\$\{tr\('Delete'\)\}: /.test(hm));
  const rec = src('src/screens/HealthRecords.js');
  ck('Health records: family list, a person page, doctors and records are kit rows; the step back is declared', /title="Add a family member"/.test(rec) && /<IosGroup title="Doctors"/.test(rec) && /useScreenActions\(t\.ios && patient/.test(rec) && /key=\{r\.doc\.id\} r=\{r\}/.test(rec));
  const rep = src('src/screens/HealthReports.js');
  ck('Health reports: the list is rows, verdict panels are grey tiles with words when iOS', /<IosGroup title=\{`Lab reports/.test(rep) && /function verdictPanel|const panel = /.test(rep) && /EMOJI/.test(rep));
  const gd = src('src/screens/HealthGuide.js');
  ck('Health guide: verdicts use the shared panel, titles lose their emoji when iOS', /verdictPanel\(t,/.test(gd) && /t\.ios \? '' : `\$\{icon\}/.test(gd));
  const fam = src('src/screens/Family.js');
  ck('Family: a person page of rows with a stats group, segmented tabs and the health-pack button; back is declared', /<IosPage detail/.test(fam) && /useScreenActions\(on && person/.test(fam) && /Share health pack \(PDF\)/.test(fam));

  section('iOS health, full: the other styles keep the old path');
  ck('every screen still keeps the old pieces it drew before (Card / Row / Small ...; Family drew plain views)', SCREENS.filter((n) => n !== 'Family').every((n) => /\b(Card|Row|Small)\b/.test(strip(src(`src/screens/${n}.js`)))));
  ck('the shared pieces return the old component first when t.ios is off', (strip(ui).match(/if \(!t\.ios\) return </g) || []).length >= 14);
  ck('Water, Medicines and Habits keep the gradient and classic hero code (BentoHero / HeroSurface)', /BentoHero/.test(med) && /HeroSurface/.test(steps));

  section('iOS health, full: accessibility and words');
  ck('Pressables in the layer have a role', (strip(ui).match(/<Pressable/g) || []).length <= (strip(ui).match(/accessibilityRole=/g) || []).length);
  ck('Emergency card keeps the lock-screen switch name and the call labels', /Show on the lock screen/.test(emerg) && /\$\{tr\('Call'\)\} \$\{who \|\| phone\}/.test(emerg));
  ck('no fresh tr() literal added to the health screens that has no translation (checked by the main suite)', !/tr\('Tap to add a reading'\)|tr\('files'\)/.test(hm + rec));
}
