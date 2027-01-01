/**
 * Two quick taps on the same button count as one: a second "Taken" would clear the dose again (or mark the next medicine, which
 * moves up under the finger), and a second "Save" would add the same thing twice. Buttons meant to be tapped again (+ 250 ml) skip this.
 */
export const CALM_MS = 600;
export function makeCalm(clock = Date.now) {
  let last = { key: null, at: 0 };
  /** True when this tap should count. */
  return (key) => {
    const at = clock();
    if (key === last.key && Math.abs(at - last.at) < CALM_MS) return false;
    last = { key, at };
    return true;
  };
}
/** One memory for the whole app. */
export const calm = makeCalm();
