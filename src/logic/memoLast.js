/**
 * Remembers the last answer of a calculation: while everything `keyOf` lists is unchanged, the same answer comes back at once.
 * A drink logged on Home then does not work through years of readings again.
 */
export function memoLast(fn, keyOf) {
  let key = null;
  let answer;
  return (...args) => {
    const next = keyOf(...args);
    if (key && next.length === key.length && next.every((x, i) => Object.is(x, key[i]))) return answer;
    answer = fn(...args);
    key = next;
    return answer;
  };
}
