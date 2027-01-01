/**
 * Daily step and water goals worked out from the profile: age (date of birth), sex, height, weight, and the
 * activity level, climate and pregnancy set for "you" in Health Measures. Pure, so it is tested; App.js keeps the
 * saved goals in step with it while a goal is on "Auto" (the default), and setting a goal by hand turns Auto off.
 *
 * Water (healthStandards.waterNeeds): adults 30 ml per kg, 35 ml per kg when very active or in a hot climate - the
 * clinical 30-35 ml/kg range - never below the EFSA minimum for age and sex (which includes pregnancy +300 ml and
 * breastfeeding +700 ml). Children: the EFSA amount for their age. Under 6 months: milk only, no goal.
 * Steps (healthStandards.activityNeeds): the evidence-based target (7,000 for adults - Ding 2025), raised to where
 * the benefit levels off (10,000 under 60, 8,000 from 60 - Paluch 2022) for a very active person or when the BMI is
 * above the Indian healthy range (23+), where more activity helps manage weight; pregnancy stays at the target.
 * Children and teens: their age's target (Tudor-Locke 2011). Under 6: no step goal.
 */
import { setGoal } from './water';
import { peopleOf, contextOf, ME } from './healthMeasures';
import { waterNeeds, activityNeeds, bmiOf } from './healthStandards';
import { plausibleWeight, plausibleHeight, MAX_WATER_GOAL_ML } from './bodyLimits';

const round50 = (n) => Math.round(n / 50) * 50;

export function recommendGoals(db, now = new Date()) {
  const me = peopleOf(db).find((p) => p.id === ME);
  const ctx = contextOf(me, now);
  const weightKg = plausibleWeight(db?.steps?.weightKg);
  const missing = [];
  if (ctx.age == null) missing.push('date of birth');
  if (!ctx.gender) missing.push('sex');
  if (!ctx.heightCm) missing.push('height');
  if (!weightKg) missing.push('weight');

  // Water
  const w = waterNeeds(ctx, weightKg);
  let water = null;
  if (w.minimum != null) {
    const why = [];
    let goalMl;
    if (ctx.adult && weightKg) {
      const extra = ctx.activity === 'high' || ctx.climate === 'hot';
      goalMl = extra ? w.target[1] : w.target[0];
      why.push(`${extra ? 35 : 30} ml per kg × ${weightKg} kg${extra ? (ctx.activity === 'high' ? ' (very active)' : ' (hot climate)') : ''}`);
    } else {
      goalMl = w.target[0];
      why.push(ctx.adult ? 'EFSA amount for your age and sex (add a weight for a weight-based goal)' : 'EFSA amount for this age');
    }
    if (goalMl < w.minimum) { goalMl = w.minimum; why.push(`raised to the EFSA minimum of ${w.minimum} ml`); }
    if (ctx.pregnancy === 'bf') why.push('includes +700 ml for breastfeeding');
    else if (ctx.pregnancy) why.push('includes +300 ml for pregnancy');
    goalMl = Math.min(goalMl, MAX_WATER_GOAL_ML);
    water = { goalMl: round50(goalMl), why, upper: w.upper, perHourMax: w.perHourMax };
  }

  // Steps
  const a = activityNeeds(ctx);
  let steps = null;
  if (a.steps) {
    const why = [];
    let goal = a.steps.target;
    why.push(ctx.adult ? `${a.steps.target.toLocaleString('en-IN')} a day is linked to a 47% lower risk of death` : `the target for this age`);
    const bmi = ctx.adult && ctx.heightCm && weightKg ? bmiOf(weightKg, ctx.heightCm) : null;
    if (ctx.pregnancy) why.push('kept at the target during pregnancy');
    else if (ctx.adult && (ctx.activity === 'high' || (bmi && bmi >= 23))) {
      goal = a.steps.upper;
      why.push(ctx.activity === 'high' ? 'raised for a very active day' : `raised to ${a.steps.upper.toLocaleString('en-IN')} to help manage weight (BMI ${bmi}, Indian healthy range up to 22.9)`);
    }
    steps = { goal, why };
  }
  return { water, steps, missing, ctx };
}

/** The saved goals after applying the recommendation to whichever goals are on Auto (no change otherwise). */
export function syncGoals(db, now = new Date()) {
  const rec = recommendGoals(db, now);
  const patch = {};
  // A new goal applies from today: past days keep theirs (water.setGoal), so the history and streak do not change.
  if (rec.water && db?.water?.autoGoal !== false && db?.water?.goalMl !== rec.water.goalMl) patch.water = { ...setGoal(db.water, rec.water.goalMl, now), autoGoal: true };
  if (rec.steps && db?.steps?.autoGoal !== false && db?.steps?.goal !== rec.steps.goal) patch.steps = { ...db.steps, goal: rec.steps.goal, autoGoal: true };
  return patch;
}
