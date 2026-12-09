/**
 * Helpers for API errors `{ error: { code, message, details? } }` as RTK Query reports them.
 */

export function errorCode(error) {
  return error?.data?.error?.code ?? null;
}

/** A message safe to show to the user. */
export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return null;
  if (error.status === 'FETCH_ERROR') return 'Cannot reach the server. Check your connection.';
  return error.data?.error?.message ?? fallback;
}

/**
 * Copies field errors (`details: [{ path: 'body.email', message }]`) into react-hook-form.
 * @returns {boolean} true when at least one field error was applied.
 */
export function applyFieldErrors(error, setError, fields) {
  const details = error?.data?.error?.details;
  if (!Array.isArray(details)) return false;
  let applied = false;
  for (const { path, message } of details) {
    const field = String(path ?? '').replace(/^(body|query|params|files)\./, '');
    if (!fields || fields.includes(field)) {
      setError(field, { type: 'server', message });
      applied = true;
    }
  }
  return applied;
}
