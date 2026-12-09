/**
 * Food guidance for a reading that is outside its healthy range. General dietary advice, not a prescription:
 * dietFor(kind, level) -> { title, eat[], limit[], tips[] } or null when nothing is needed.
 * Works for high, borderline, low and very-high / very-low results alike.
 */
const FIBRE = 'Oats, ragi, millets, brown rice, whole wheat, dals, beans and sprouts';
const VEG = 'Plenty of vegetables (half the plate), leafy greens, and fruit like guava, apple, papaya, orange';

const PLANS = {
  tg: {
    high: {
      title: 'Lower triglycerides',
      eat: [FIBRE, 'Fish like sardine, mackerel, salmon twice a week (or flax, walnuts, chia)', VEG, 'Nuts, a small handful a day', 'Water, buttermilk, unsweetened tea'],
      limit: ['Sugar, sweets, sweet drinks, juice, bakery items', 'White rice, maida, white bread in large portions', 'Fried and fast food, ghee, butter, vanaspati', 'Alcohol (it raises triglycerides sharply)'],
      tips: ['Walk 30–45 minutes on most days', 'Eat smaller portions and finish dinner 2–3 hours before sleep', 'Losing even 5% of weight lowers triglycerides', 'Re-test after 8–12 weeks, fasting 10–12 hours'],
    },
  },
  cholTotal: { high: 'chol' }, ldl: { high: 'chol' },
  chol: {
    title: 'Lower cholesterol',
    eat: ['Oats, barley, beans, lentils (soluble fibre)', 'Nuts, almonds and walnuts, a small handful a day', 'Olive, mustard or groundnut oil in small amounts', VEG, 'Fish or flax seeds for omega-3'],
    limit: ['Ghee, butter, cream, coconut oil in excess', 'Fried snacks, bakery items, packaged biscuits (trans fat)', 'Red meat, organ meat, egg yolk beyond 3–4 a week', 'Full-fat dairy: choose toned or skimmed'],
    tips: ['Walk or exercise 30 minutes most days', 'Quit smoking and limit alcohol', 'Re-test after 3 months'],
  },
  hdl: {
    low: {
      title: 'Raise HDL (good cholesterol)',
      eat: ['Nuts, seeds, olive or mustard oil', 'Fish rich in omega-3', FIBRE, 'Fruit and vegetables'],
      limit: ['Trans fats: bakery, fried, packaged snacks', 'Sugar and refined carbohydrates', 'Smoking'],
      tips: ['Regular exercise is the best way to raise HDL', 'Maintain a healthy weight'],
    },
  },
  sugar: {
    title: 'Bring blood sugar down',
    eat: ['Whole grains, millets, oats in measured portions', 'Dals, sprouts, paneer, eggs, fish for protein', 'Non-starchy vegetables: leafy greens, gourds, beans, cucumber', 'Fruit whole, small portion: guava, apple, papaya, berries', 'Fenugreek (methi) and bitter gourd'],
    limit: ['Sugar, sweets, sweet drinks and juice', 'White rice, maida, white bread, potatoes in large portions', 'Fried and packaged foods', 'Skipping meals then eating a heavy one'],
    tips: ['Walk 10–15 minutes after each meal', 'Eat protein and vegetables before rice or roti', 'Keep meals at regular times', 'See a doctor for sugar in the diabetes range'],
  },
  bp: {
    title: 'Lower blood pressure',
    eat: ['Fruit and vegetables rich in potassium: banana, coconut water, spinach, tomato', 'Low-fat curd and buttermilk', 'Oats, whole grains, dals', 'Garlic, nuts, seeds'],
    limit: ['Salt: under 5 g a day (about 1 teaspoon), less pickle, papad, chips, namkeen, instant noodles', 'Processed and packaged foods', 'Alcohol and excess tea or coffee'],
    tips: ['Walk 30 minutes most days', 'Manage weight, sleep 7–8 hours, reduce stress', 'Check at home regularly and see a doctor if it stays high'],
  },
  weight: {
    high: {
      title: 'Healthy weight loss',
      eat: ['Vegetables and salad before meals', 'Protein: dal, sprouts, eggs, fish, paneer', 'Whole grains in smaller portions', 'Water before meals'],
      limit: ['Sweets, sweet drinks, fried snacks', 'Large portions of rice and roti', 'Late-night eating'],
      tips: ['Aim for 0.25–0.5 kg loss a week', 'Walk 8,000–10,000 steps daily', 'Use a smaller plate and eat slowly'],
    },
    low: {
      title: 'Healthy weight gain',
      eat: ['Energy-dense foods: nuts, ghee in moderation, banana, dates', 'Protein: milk, eggs, paneer, dal, chicken, fish', 'Frequent meals, 5–6 a day'],
      limit: ['Skipping meals', 'Filling up on tea or water before meals'],
      tips: ['Add strength exercise to build muscle', 'See a doctor if weight loss is unexplained'],
    },
  },
  waist: {
    high: {
      title: 'Reduce belly fat',
      eat: [FIBRE, VEG, 'Protein at every meal'],
      limit: ['Sugar and sweet drinks', 'Refined flour and fried food', 'Alcohol'],
      tips: ['Walk daily and add strength exercise', 'Sleep 7–8 hours; poor sleep adds belly fat'],
    },
  },
  hb: {
    low: {
      title: 'Raise haemoglobin',
      eat: ['Iron: spinach, methi, beetroot, dates, jaggery, raisins, ragi, pomegranate, liver, eggs, meat', 'Vitamin C with meals (lemon, amla, orange, guava) to absorb iron', 'Folate and B12: dals, greens, milk, curd, eggs'],
      limit: ['Tea or coffee with meals (blocks iron)', 'Calcium tablets or milk right with iron foods'],
      tips: ['Cook in an iron pan', 'Ask a doctor about iron tablets and the cause if it stays low'],
    },
  },
  creatinine: {
    high: {
      title: 'Kidney-friendly eating',
      eat: ['Fresh, home-cooked meals', 'Apple, papaya, berries, cabbage, cauliflower', 'Enough water unless your doctor limits fluids'],
      limit: ['Salt and processed food', 'Too much protein: heavy meat, protein powders', 'Painkillers like diclofenac or ibuprofen unless prescribed', 'High-potassium foods if your doctor advises: banana, coconut water, potato, tomato'],
      tips: ['Please see a doctor; kidney values need a medical review', 'Control sugar and blood pressure'],
    },
  },
};
PLANS.hba1c = { high: 'sugar', borderline: 'sugar' };
for (const k of ['sugarFasting', 'sugarPP', 'sugarRandom']) PLANS[k] = { high: 'sugar', borderline: 'sugar', veryHigh: 'sugar' };
PLANS.tg.borderline = 'tg'; PLANS.tg.veryHigh = 'tg';
PLANS.cholTotal.borderline = 'chol'; PLANS.ldl.borderline = 'chol'; PLANS.cholTotal.veryHigh = 'chol'; PLANS.ldl.veryHigh = 'chol';
PLANS.bp.high = 'bp'; PLANS.bp.borderline = 'bp'; PLANS.bp.veryHigh = 'bp';
PLANS.weight.borderline = 'weightHigh'; PLANS.weight.veryHigh = 'weightHigh';
PLANS.creatinine.veryHigh = 'creatinine';
PLANS.waist.borderline = 'waist';

/** A reading's level -> a plan, or null when it is normal or there is no food advice. */
export function dietFor(kind, level) {
  if (!level || level === 'normal' || level === 'info') return null;
  const entry = PLANS[kind];
  if (!entry) return null;
  let p = entry[level];
  if (typeof p === 'string') p = p === 'tg' ? PLANS.tg.high : p === 'weightHigh' ? PLANS.weight.high : p === 'waist' ? PLANS.waist.high : p === 'creatinine' ? PLANS.creatinine.high : PLANS[p];
  if (!p && level === 'veryLow') p = entry.low;
  if (!p && level === 'low') p = entry.low;
  return p && p.eat ? p : null;
}
