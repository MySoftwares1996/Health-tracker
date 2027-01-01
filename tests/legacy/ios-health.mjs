/**
 * The iOS style on the health screens (wave 2): they use the local iOS layer (src/iosHealthUI.js, built on the kit), keep the
 * non-iOS path, keep their primary actions and accessibility labels, and add no fixed colours. Not in tests/run.mjs:
 * `node tests/one.mjs suites/ios-health.mjs`.
 */
import { readFileSync } from 'node:fs';

const src = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const SCREENS = ['HealthDashboard', 'HealthGuide', 'HealthMeasures', 'HealthRecords', 'HealthReports', 'Medicines', 'Steps', 'Water', 'WalkReminders', 'Habits', 'ScreenTime', 'EmergencyCard', 'Family'];

export async function run({ ck, section }) {
  section('iOS health: the shared layer');
  const ui = src('src/iosHealthUI.js');
  ck('built on the kit and the old components', /from '\.\/iosKit'/.test(ui) && /from '\.\/ui'/.test(ui));
  ck('every piece falls back to the old component when t.ios is off', ['Screen', 'Card', 'PageHeader', 'Btn', 'Switch', 'GradTile', 'Group', 'Item'].every((n) => new RegExp(`export function ${n}\\b`).test(ui)) && (ui.match(/if \(!t\.ios\) return/g) || []).length >= 8);
  ck('no fixed colour literals in the layer', !/#[0-9a-fA-F]{3,8}\b|rgba?\(|'white'|'black'/.test(ui.replace(/\/\*[\s\S]*?\*\//g, '')));
  ck('iOS tiles, meters and rings take tokens', /k\.icons\[tint\]/.test(ui) && /k\.fill/.test(ui) && /panel\(t\)/.test(ui));
  ck('rows are at least 46 dp (the switch row)', /minHeight: 46/.test(src('src/screens/WalkReminders.js')));

  section('iOS health: the screens');
  for (const n of SCREENS) {
    const s = src(`src/screens/${n}.js`);
    ck(`${n} imports the iOS layer`, /from '\.\.\/iosHealthUI'/.test(s));
    ck(`${n} has no fixed colour literal added`, !/#[0-9a-fA-F]{3,8}\b|rgba\(\d/.test(s.replace(/\/\/.*$/gm, '')));
    ck(`${n} keeps text size through t.fs`, !/fontSize: \d/.test(s));
  }
  const dash = src('src/screens/HealthDashboard.js');
  ck("Health dashboard: flat 'Today's goals' hero with a ring and a score", /FlatHero caption=\{tr\("Today's goals"\)\}/.test(dash) && /<Ring /.test(dash) && /dayScore/.test(dash));
  ck('Health dashboard: Steps, Water and Medicines rows with thin meters', /<IosRow icon="steps"/.test(dash) && /<Meter /.test(dash) && /go\('Medicines'\)/.test(dash));
  ck('Health dashboard keeps its share action and Open buttons', /Share summary \(PDF\)/.test(dash) && /Open Health Measures/.test(dash) && /Add reading ›/.test(dash));
  const walk = src('src/screens/WalkReminders.js');
  ck('Walking reminders: IosRows with a switch and the time', /<IosRow title=\{timeLabel\(r\.time\)\}/.test(walk) && /<Switch accessibilityLabel=\{`\$\{timeLabel\(r\.time\)\} \$\{tr\('reminder'\)\}`\}/.test(walk));
  ck('Walking reminders keep the old card path', /<Card style=\{\{ marginBottom: 10, paddingVertical: 12 \}\}>/.test(walk) && /HeroSurface grad="green"/.test(walk));
  const steps = src('src/screens/Steps.js');
  ck('Steps: gradient hero kept for bento, ring tokens for iOS', /HeroSurface grad="violet"/.test(steps) && /ios\.on \? k\.green/.test(steps));
  const med = src('src/screens/Medicines.js');
  ck('Medicines: flat hero in iOS, BentoHero kept', /<FlatHero caption=\{tr\('Doses taken today'\)\}/.test(med) && /BentoHero grad="green"/.test(med));
  ck('primary actions still declared', /Add medicine/.test(med) && /\+ New habit/.test(src('src/screens/Habits.js')) && /title=\{saved \? 'Saved' : 'Save'\}/.test(src('src/screens/EmergencyCard.js')) && /Share health pack \(PDF\)/.test(src('src/screens/Family.js')));
  ck('accessibility labels kept', /accessibilityLabel=\{`\$\{tr\('Reminders on'\)\}: \$\{item\.name\}`\}/.test(med) && /accessibilityLabel=\{tr\('Show on the lock screen'\)\}/.test(src('src/screens/EmergencyCard.js')) && /accessibilityLabel=\{tr\('Remind me to drink'\)\}/.test(src('src/screens/Water.js')));
  const fam = src('src/screens/Family.js');
  ck('Family: IosGroup people list and segment tabs (with count badges) when iOS, old path kept', /<IosGroup>/.test(fam) && /<SegmentTabs tabs=/.test(fam) && /!on && people\.map/.test(fam));
  ck('Screen time: settings group goes through the iOS layer', /Group, Item/.test(src('src/screens/ScreenTime.js')));
}
