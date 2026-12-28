import { widgetProps } from '../../src/widgets/props.js';
import { addDrink, withDefaults } from '../../src/logic/water.js';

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
}
