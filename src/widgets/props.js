/**
 * The numbers the home screen widgets show, worked out from the saved data. Pure (no native code), so it is tested.
 * Widget layouts cannot read app state: everything they draw comes in through these props.
 */
import { totalOn, goalOn, withDefaults as waterDefaults } from '../logic/water';
import { todayStatus, dayKey } from '../logic/medicineCore';

const pct = (v, g) => (g > 0 ? Math.max(0, Math.min(1, v / g)) : 0);

export function widgetProps(db, stepsToday = 0, now = new Date()) {
  const w = waterDefaults(db?.water);
  const water = totalOn(w, now);
  const waterGoal = goalOn(w, now);
  const stepsGoal = Number(db?.steps?.goal) || 0;
  const steps = Math.max(0, Math.round(Number(stepsToday) || 0));
  const hasItems = (db?.medicines?.items || []).length > 0;
  let due = 0;
  let nextDose = '';
  if (hasItems) {
    const open = todayStatus(db.medicines, dayKey(now), now).doses.filter((d) => !d.status);
    due = open.length;
    nextDose = open[0] ? `${open[0].item.name}` : '';
  }
  return {
    steps, stepsGoal, stepsPct: pct(steps, stepsGoal),
    water: Math.round(water), waterGoal: Math.round(waterGoal), waterPct: pct(water, waterGoal), glassMl: Number(w.glassMl) || 250,
    hasMedicines: hasItems, due, nextDose,
    day: dayKey(now),
  };
}
