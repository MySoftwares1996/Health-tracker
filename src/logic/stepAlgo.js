/**
 * Accelerometer step detector - the JS fallback for devices whose hardware
 * step counter is unavailable. Implements the phases in the spec:
 *  1. ingest at ~50Hz, strip gravity, merge axes into one magnitude wave
 *  2. band-pass: kill high-frequency buzz and slow postural drift
 *  3. adaptive threshold from a 3s rolling window + peak/valley detection
 *  4. 250ms refractory gate (human limit)
 *  5. 10-step pending buffer, credited retroactively once a rhythm is proven
 */
import { plausibleHeight, plausibleWeight } from './bodyLimits';
export class StepDetector {
  /** `maxGapMs`: a longer pause between two steps ends a walk (and any rhythm being proven). */
  constructor({ onStep, minStepMs = 250, rhythmNeeded = 10, maxGapMs = 2000 } = {}) {
    this.onStep = onStep || (() => {});
    this.minStepMs = minStepMs;
    this.rhythmNeeded = rhythmNeeded;
    this.maxGapMs = maxGapMs;
    this.reset();
  }

  reset() {
    this.gravity = { x: 0, y: 0, z: 0 };
    this.lowPass = 0;      // smooths out buzz
    this.highPassRef = 0;  // removes slow drift
    this.window = [];      // last ~3s of magnitude
    this.lastPeakAt = 0;
    this.lastCandidateAt = 0;
    this.pending = [];
    this.rising = false;
    this.prev = 0;
    this.walking = false;
  }

  /** Feed one sample. a = { x, y, z } in g, ts = ms */
  push(a, ts = Date.now()) {
    // Phase 1: gravity subtraction + omnidirectional merge
    const alpha = 0.8;
    this.gravity.x = alpha * this.gravity.x + (1 - alpha) * a.x;
    this.gravity.y = alpha * this.gravity.y + (1 - alpha) * a.y;
    this.gravity.z = alpha * this.gravity.z + (1 - alpha) * a.z;
    const lx = a.x - this.gravity.x, ly = a.y - this.gravity.y, lz = a.z - this.gravity.z;
    const mag = Math.sqrt(lx * lx + ly * ly + lz * lz);

    // Phase 2: band-pass
    this.lowPass = this.lowPass + 0.35 * (mag - this.lowPass);       // de-buzz
    this.highPassRef = this.highPassRef + 0.02 * (this.lowPass - this.highPassRef); // de-drift
    const signal = this.lowPass - this.highPassRef;

    // Phase 3: adaptive threshold over the last 3 seconds
    this.window.push({ v: signal, ts });
    const cutoff = ts - 3000;
    while (this.window.length && this.window[0].ts < cutoff) this.window.shift();
    const vals = this.window.map((w) => w.v);
    const mean = vals.reduce((s, v) => s + v, 0) / (vals.length || 1);
    const variance = vals.reduce((s, v) => s + (v - mean) ** 2, 0) / (vals.length || 1);
    const sd = Math.sqrt(variance);
    const threshold = Math.max(0.06, mean + sd * 0.6);

    // Peak hunting: upward crossing followed by a fall
    const crossedUp = this.prev <= threshold && signal > threshold;
    const fell = this.rising && signal < this.prev;
    if (crossedUp) this.rising = true;

    if (fell) {
      this.rising = false;
      // Phase 4: human-limit refractory gate
      if (ts - this.lastPeakAt >= this.minStepMs) {
        this.lastPeakAt = ts;
        this._candidate(ts);
      }
    }
    this.prev = signal;
  }

  _candidate(ts) {
    // Phase 5: prove intent before crediting.
    // A rhythm is a run of peaks each within maxGapMs of the one before, and a pause that long ends a
    // walk, so the next steps have to prove a rhythm again. The run used to have to fit 10 peaks inside
    // 2.5 s - under 278 ms a step, faster than the 250 ms gate and the cadence check allow for anything
    // but a sprint - so a normal walk was never counted; and once a walk was proven, nothing ever ended
    // it (idle() was never called), so every later jolt counted as a step.
    if (this.lastCandidateAt && ts - this.lastCandidateAt > this.maxGapMs) {
      this.walking = false;
      this.pending = [];
    }
    this.lastCandidateAt = ts;
    this.pending.push(ts);

    if (this.walking) {
      this.onStep(1);
      this.pending = [];
      return;
    }
    if (this.pending.length >= this.rhythmNeeded) {
      const gaps = this.pending.slice(1).map((v, i) => v - this.pending[i]);
      const avg = gaps.reduce((s, g) => s + g, 0) / gaps.length;
      const jitter = Math.sqrt(gaps.reduce((s, g) => s + (g - avg) ** 2, 0) / gaps.length);
      const humanCadence = avg > 250 && avg < 1200;
      const rhythmic = jitter < avg * 0.45;   // too perfect = cycling, too wild = noise
      if (humanCadence && rhythmic) {
        this.walking = true;
        this.onStep(this.pending.length);     // retroactive credit
      }
      this.pending = [];
    }
  }

  /** Call when movement stops for a few seconds. */
  idle() {
    this.walking = false;
    this.pending = [];
  }
}

const strideMeters = (heightCm) => ((plausibleHeight(heightCm) || 170) * 0.415) / 100;
export const stepsToKm = (steps, heightCm) => (steps * strideMeters(heightCm)) / 1000;
export const stepsToKcal = (steps, weightKg = 70) => (steps * 0.00045 * (plausibleWeight(weightKg) || 70));

const dayKeyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * The bars for the Steps period selector: { pts, labels, title, total, avg, best }. `liveToday` is the steps
 * counted on screen and not saved yet - they are in the ring, so today's bar (and this month's) includes them too;
 * it used to leave them out, so the ring and today's bar disagreed for up to 10 seconds of walking at a time.
 * `avg` is over days with steps (a day with none was usually not tracked).
 */
export function stepSeries(daily = {}, period = 'week', now = new Date(), liveToday = 0) {
  const todayK = dayKeyOf(now);
  const on = (d) => (Number(daily[dayKeyOf(d)]) || 0) + (dayKeyOf(d) === todayK ? liveToday : 0);
  const back = (i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
  const pts = []; const labels = [];
  let title;
  if (period === 'year') {
    title = 'Last 12 months';
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const prefix = dayKeyOf(d).slice(0, 8);
      const sum = Object.entries(daily).filter(([k]) => k.startsWith(prefix)).reduce((s, [, v]) => s + (Number(v) || 0), 0)
        + (todayK.startsWith(prefix) ? liveToday : 0);
      pts.push(sum);
      labels.push(d.toLocaleString([], { month: 'short' }));
    }
  } else {
    const n = period === '10d' ? 10 : period === 'month' ? 30 : 7;
    title = period === '10d' ? 'Last 10 days' : period === 'month' ? 'Last 30 days' : 'Last 7 days';
    for (let i = n - 1; i >= 0; i--) {
      const d = back(i);
      pts.push(on(d));
      labels.push(n === 7 ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'][d.getDay()] : n === 10 ? String(d.getDate()) : (i % 5 === 0 ? String(d.getDate()) : ''));
    }
  }
  const nonZero = pts.filter((v) => v > 0).length;
  const total = pts.reduce((s, v) => s + v, 0);
  return { pts, labels, title, total, avg: nonZero ? Math.round(total / nonZero) : 0, best: Math.max(0, ...pts) };
}

/**
 * The day's steps as the phone's sensor reports them: `total` since midnight and, when the sensor could be asked
 * hour by hour, `byHour` ({ 9: 1200, ... }). Without `byHour` the day's total was saved but "Today by hour" stayed
 * empty for the steps walked before the screen was opened. Hours the sensor did not answer keep what was saved.
 */
export function withSensorDay(steps = {}, day, total, byHour = null) {
  const out = { ...steps, daily: { ...(steps.daily || {}), [day]: total } };
  if (byHour && Object.keys(byHour).length) {
    const hourly = { ...(steps.hourly || {}) };
    const forDay = { ...(hourly[day] || {}) };
    for (const [h, n] of Object.entries(byHour)) if (Number(n) > 0) forDay[h] = Number(n);
    hourly[day] = forDay;
    out.hourly = hourly;
  }
  return out;
}

/**
 * Sets one day's saved steps by hand (to correct a day the phone counted wrongly). Hours that no longer add up to
 * the new total are dropped for that day, so "Today by hour" never shows more than the day.
 */
export function setDaySteps(steps = {}, day, n) {
  const value = Math.max(0, Math.min(200000, Math.round(Number(n) || 0)));
  const out = { ...steps, daily: { ...(steps.daily || {}), [day]: value } };
  const hours = steps.hourly?.[day];
  if (hours && Object.values(hours).reduce((s, v) => s + (Number(v) || 0), 0) > value) {
    const hourly = { ...(steps.hourly || {}) };
    delete hourly[day];
    out.hourly = hourly;
  }
  return out;
}
