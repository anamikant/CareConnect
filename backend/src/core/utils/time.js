/**
 * Time helpers. All times are UTC (plan A1): the database session and mysql2 both use UTC, so
 * JavaScript `Date` objects round-trip without conversion.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const now = () => new Date();

export const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * MINUTE_MS);
export const addHours = (date, hours) => new Date(date.getTime() + hours * HOUR_MS);
export const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);

/** True when `date` is at or before `reference` (an expiry time counts as expired). */
export const isExpired = (date, reference = now()) =>
  date instanceof Date && date.getTime() <= reference.getTime();

/** `Date` → `'YYYY-MM-DD'` in UTC (for DATE columns). */
export const toDateOnly = (date) => date.toISOString().slice(0, 10);

/** Today's date in UTC as `'YYYY-MM-DD'`. */
export const todayUtc = (reference = now()) => toDateOnly(reference);

/** Whole days between two `'YYYY-MM-DD'` strings (`to - from`). */
export function daysBetween(from, to) {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) throw new RangeError('Dates must be YYYY-MM-DD');
  return Math.round((end - start) / DAY_MS);
}

/** Resolves after `ms` milliseconds. */
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
