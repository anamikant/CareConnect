/** Small converters for values read from MySQL rows. */

/** DATE (read as a UTC-midnight Date) → `'YYYY-MM-DD'`. */
export function dateOnly(value) {
  if (!value) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

/** DECIMAL (read as a string) → number. */
export function decimal(value) {
  return value === null || value === undefined ? null : Number(value);
}

/** JSON column (mysql2 parses it; strings from other paths are parsed here). */
export function json(value, fallback = null) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return value;
}

/** Value for a JSON column (arrays and objects must be serialised for Knex). */
export function toJson(value) {
  return value === undefined ? undefined : value === null ? null : JSON.stringify(value);
}

/** `HH:MM:SS` → `HH:MM`. */
export function hhmm(value) {
  return value ? String(value).slice(0, 5) : null;
}

/** Drops keys whose value is undefined (so partial updates keep stored values). */
export function defined(object) {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));
}
