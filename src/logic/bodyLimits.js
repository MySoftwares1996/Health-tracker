/**
 * What a person's height and weight can plausibly be. A typed 7000 kg once made the automatic water goal 210,000 ml and a height of
 * 17,000 cm made 10,000 steps 706 km. Numbers outside these limits are treated as "not known" wherever they are used, and the
 * profile screens refuse to accept digits that would take a number above the top limit.
 * Ranges: height 50-250 cm (a toddler to the tallest adults), weight 3-300 kg.
 */
export const HEIGHT_CM = { min: 50, max: 250 };
export const WEIGHT_KG = { min: 3, max: 300 };

const within = (v, r) => { const n = Number(v); return Number.isFinite(n) && n >= r.min && n <= r.max ? n : null; };

/** The height in cm, or null when it is missing or not believable. */
export const plausibleHeight = (v) => within(v, HEIGHT_CM);
/** The weight in kg, or null when it is missing or not believable. */
export const plausibleWeight = (v) => within(v, WEIGHT_KG);

/** For a text field: true while the typed text can still become a believable number (digits typed so far do not exceed the top limit). */
export const canTypeHeight = (text) => text === '' || (Number(text) >= 0 && Number(text) <= HEIGHT_CM.max);
export const canTypeWeight = (text) => text === '' || (Number(text) >= 0 && Number(text) <= WEIGHT_KG.max);

/** The most water a daily goal may ask for, in ml (the EFSA upper range for the heaviest adults and the hottest days). */
export const MAX_WATER_GOAL_ML = 6000;
