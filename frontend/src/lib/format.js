/** Display helpers. Money is integer paise everywhere except what people type and read. */

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

export function formatMoney(paise) {
  if (paise === null || paise === undefined) return '—';
  return inr.format(paise / 100);
}

/** `"450"` or `"450.50"` (rupees) → 45050 paise, or NaN when not a valid amount. */
export function rupeesToPaise(value) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value ?? '').trim());
  if (!match) return Number.NaN;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export const paiseToRupees = (paise) => (paise == null ? '' : String(paise / 100));

export function formatDate(value, options = { dateStyle: 'medium' }) {
  if (!value) return '—';
  const date =
    typeof value === 'string' && value.length === 10
      ? new Date(`${value}T00:00:00`)
      : new Date(value);
  return new Intl.DateTimeFormat('en-IN', options).format(date);
}

export function formatDateTime(value) {
  return formatDate(value, { dateStyle: 'medium', timeStyle: 'short' });
}
