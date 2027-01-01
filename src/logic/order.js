/**
 * Sorting dates and times. They are plain text like 2026-12-28T09:30:00.000Z or 08:00, so comparing the characters gives the
 * right order; localeCompare (made for names in many languages) gives the same answer but is very slow on Android phones.
 */
export const oldestFirst = (a, b) => { const x = String(a), y = String(b); return x < y ? -1 : x > y ? 1 : 0; };
export const newestFirst = (a, b) => oldestFirst(b, a);
