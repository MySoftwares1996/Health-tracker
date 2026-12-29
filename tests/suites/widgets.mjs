import { widgetProps } from '../../src/widgets/props.js';
import { addDrink, withDefaults } from '../../src/logic/water.js';
import { makeMedicine, markDose, dayKey } from '../../src/logic/medicineCore.js';

export async function run({ ck, section }) {
  section('Widgets: the numbers they show');
  const now = new Date(2026, 9, 10, 14, 0);
  const empty = widgetProps({ steps: { goal: 8000 }, water: {}, medicines: { items: [] } }, 0, now);
  ck('an empty day is all zero, with the goals', empty.steps === 0 && empty.stepsPct === 0 && empty.water === 0 && empty.stepsGoal === 8000 && empty.waterGoal > 0);
  ck('no medicines means none due and no medicine line', empty.hasMedicines === false && empty.due === 0);
  const half = widgetProps({ steps: { goal: 8000 }, water: addDrink(withDefaults({}), 500, now), medicines: { items: [] } }, 4000.4, now);
  ck('steps are rounded and the share is a fraction', half.steps === 4000 && half.stepsPct === 0.5);
  ck('water drunk today is counted', half.water === 500 && half.waterPct > 0 && half.waterPct < 1);
  const over = widgetProps({ steps: { goal: 1000 }, water: {}, medicines: { items: [] } }, 5000, now);
  ck('the share never goes past 1', over.stepsPct === 1);
  ck('a missing database does not throw', widgetProps(null, undefined, now).steps === 0 && widgetProps({}, 'x', now).stepsPct === 0);

  section('Widgets: medicines due');
  const med = makeMedicine({ name: 'Metformin', times: '08:00, 12:00', startDate: '2026-10-01' }, new Date(2026, 9, 1)).medicine;
  const meds = { items: [med], log: {} };
  const two = widgetProps({ steps: {}, water: {}, medicines: meds }, 0, now);
  ck('both of today\'s doses are due before any is taken', two.hasMedicines && two.due === 2);
  const one = widgetProps({ steps: {}, water: {}, medicines: markDose(meds, dayKey(now), med.id, '08:00', 'taken') }, 0, now);
  ck('a taken dose is no longer due', one.due === 1);
  const none = widgetProps({ steps: {}, water: {}, medicines: markDose(markDose(meds, dayKey(now), med.id, '08:00', 'taken'), dayKey(now), med.id, '12:00', 'skipped') }, 0, now);
  ck('when every dose is handled, none are due', none.due === 0 && none.hasMedicines);
  ck('the props carry the day so a new day always changes them', widgetProps({}, 0, now).day !== widgetProps({}, 0, new Date(2026, 9, 11, 9, 0)).day);
}
