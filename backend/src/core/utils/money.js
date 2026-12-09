/**
 * Money is stored as integer minor units (paise) in INT UNSIGNED columns (plan A13).
 * The server computes every total; amounts from clients are never trusted.
 */

export const DEFAULT_CURRENCY = 'INR';
export const MAX_MINOR = 4_294_967_295; // INT UNSIGNED

export function assertMinor(value, label = 'amount') {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_MINOR) {
    throw new RangeError(`${label} must be a whole number of paise between 0 and ${MAX_MINOR}`);
  }
  return value;
}

/** Multiplies a minor-unit amount by whole-number factors, guarding against overflow. */
export function multiplyMinor(amount, ...factors) {
  assertMinor(amount);
  const result = factors.reduce((total, factor) => {
    if (!Number.isSafeInteger(factor) || factor < 0) {
      throw new RangeError('Factors must be non-negative whole numbers');
    }
    return total * factor;
  }, amount);
  return assertMinor(result, 'total');
}

/** Booking total: hourly rate × hours per day × days (fixes D4). */
export function bookingTotal({ hourlyRate, hoursPerDay, durationDays }) {
  return multiplyMinor(hourlyRate, hoursPerDay, durationDays);
}

/**
 * Parses a rupee amount such as `"450"`, `"450.5"` or `450.25` into paise without
 * floating-point rounding errors. At most two decimal places are accepted.
 */
export function rupeesToPaise(rupees) {
  const text = typeof rupees === 'number' ? String(rupees) : String(rupees ?? '').trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new RangeError('Amount must be a positive number with at most 2 decimals');
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return assertMinor(paise);
}

/** Paise → `"1234.50"` (no currency symbol; formatting for display happens in the frontend). */
export function paiseToRupees(paise) {
  assertMinor(paise);
  const whole = Math.floor(paise / 100);
  const fraction = String(paise % 100).padStart(2, '0');
  return `${whole}.${fraction}`;
}
