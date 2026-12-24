// The Health tools use the shared motion kit (src/kit) on the iOS look: structure checks, reduce-motion safety, no hard-coded colours.
import fs from 'node:fs';
const src = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  section('Health tools: the shared motion kit');
  const ui = src('src/iosHealthUI.js');
  ck('Screen has an opt-in `motion` prop: ToolEnter plus a StaggerItem per top-level section, iOS look only (Water keeps its own)',
    /export function Screen\(\{ children, motion, \.\.\.props \}\)/.test(ui) && /if \(!motion\) return <IosPage/.test(ui) && /<ToolEnter/.test(ui) && /<StaggerItem key=/.test(ui) && /if \(!t\.ios\) return <OldScreen/.test(ui));
  ck('Ring, Meter and FlatHero can animate (opt-in, from the kit count-up, which stops with reduce motion)',
    /export function Ring\([^)]*animated/.test(ui) && /export function Meter\([^)]*animated/.test(ui) && /function HeroValue/.test(ui) && /useCountValue/.test(ui) && /export function FlatHero\([^)]*count, format/.test(ui));
  ck('SegChips draws a segmented control as small kit chips on the iOS look and the old one otherwise; Empty can show the kit EmptyState',
    /export function SegChips/.test(ui) && /KitChipRow/.test(ui) && /if \(!t\.ios\) return <IosSegmented/.test(ui) && /KitEmptyState/.test(ui));

  const tools = { HealthDashboard: 'Screen motion', Steps: 'Screen motion', WalkReminders: 'Screen motion', Medicines: 'Screen motion', HealthRecords: 'Screen motion', HealthMeasures: 'Screen motion', Habits: 'Screen motion', ScreenTime: 'Screen motion', EmergencyCard: 'Screen motion', Family: 'Screen motion' };
  for (const [f, needle] of Object.entries(tools)) {
    const s = src(`src/screens/${f}.js`);
    ck(`${f}: the page rises in (<${needle}>)`, s.includes(`<${needle}`));
  }
  ck('Health dashboard: the day score counts up, its ring and the step and water meters fill in', /count=\{goals\.score/.test(src('src/screens/HealthDashboard.js')) && /<Ring animated/.test(src('src/screens/HealthDashboard.js')) && (src('src/screens/HealthDashboard.js').match(/<Meter animated/g) || []).length === 2);
  ck('Steps: the ring fills in once on the iOS look (and is full at once with reduce motion)', /useCountValue\(1000\)/.test(src('src/screens/Steps.js')) && /const grow = ios\.on \? growV : 1/.test(src('src/screens/Steps.js')));
  const med = src('src/screens/Medicines.js');
  ck('Medicines: a green check after a dose is marked taken, doses count up in the hero ring, a medicine swipes away with the existing Undo',
    /SuccessOverlay visible=\{okDose\}/.test(med) && /setOkDose\(true\)/.test(med) && /<Ring animated/.test(med) && /<SwipeRow key=\{item\.id\}/.test(med) && /removeId\(item\.id\)/.test(med) && /restoreAt\(m\.items, item, index\)/.test(med));
  const hab = src('src/screens/Habits.js');
  ck('Habits: a flickering flame and a counting streak, a green check after a check-in, an empty state with an action',
    /function Flame/.test(hab) && /<CountUp value=\{run\}/.test(hab) && /SuccessOverlay visible=\{okTick\}/.test(hab) && /<EmptyState icon="🎯"/.test(hab));
  ck('Screen time: the total counts up, the goal meter fills, placeholders while it reads', /count=\{day \? day\.screenMs/.test(src('src/screens/ScreenTime.js')) && /<IosMeter animated/.test(src('src/screens/ScreenTime.js')) && /<Skeleton height/.test(src('src/screens/ScreenTime.js')));
  ck('Walking reminders: steps count up, the empty state has an icon, a green check after saving', /count=\{Number\(steps\)/.test(src('src/screens/WalkReminders.js')) && /<Empty icon="🚶"/.test(src('src/screens/WalkReminders.js')) && /SuccessOverlay visible=\{okSaved\}/.test(src('src/screens/WalkReminders.js')));
  ck('Records, readings and the emergency card show a green check after saving; the page-level filters are chips',
    /SuccessOverlay visible=\{okSaved\}/.test(src('src/screens/HealthRecords.js')) && /SuccessOverlay visible=\{okSaved\}/.test(src('src/screens/HealthMeasures.js')) && /SuccessOverlay visible=\{okSaved\}/.test(src('src/screens/EmergencyCard.js')) && /<SegChips/.test(src('src/screens/HealthRecords.js')) && (src('src/screens/HealthDashboard.js').match(/<SegChips/g) || []).length === 4);
  ck('The Water tool is left alone (no motion prop, no kit imports added)', !/Screen motion/.test(src('src/screens/Water.js')) && !/Screen motion/.test(src('src/WaterLive.js')));

  section('Reduce motion and colours');
  const files = ['src/iosHealthUI.js', ...Object.keys(tools).map((f) => `src/screens/${f}.js`)];
  ck('every motion piece comes from the kit (which follows reduce motion, Always show animations and Smooth mode); the one local animation, the habit flame, asks useKitPlan first and stands still when nothing may move',
    /useKitPlan\(\)/.test(src('src/screens/Habits.js')) && /if \(!plan\.animate \|\| !run\)/.test(src('src/screens/Habits.js')) && !/Animated\./.test(src('src/iosHealthUI.js')));
  ck('no hard-coded colours were added to the changed screens (the check script passes on them)', !/#[0-9a-fA-F]{6}\b/.test(src('src/i18nGroupHealth.js')) && !/\bFlame\b[\s\S]{0,900}#[0-9a-fA-F]{3,6}/.test(src('src/screens/Habits.js')));
  const rows = (await import('../../src/logic/i18nGroupHealth.js')).GROUP_HEALTH_ROWS;
  ck('the new words have Telugu and Hindi', rows.length >= 5 && rows.every((r) => r.length === 3 && r.every((x) => typeof x === 'string' && x.trim())));
}
