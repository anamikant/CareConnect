import { useState } from 'react';
import { Button } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { useCountdown } from '../../../lib/useCountdown.js';

export const RESEND_COOLDOWN_SECONDS = 60;

/**
 * "Resend code" with the server's 60-second cooldown shown as a timer. `onResend` returns an RTK
 * mutation promise; a 429 reply carries `retryAfterSeconds`.
 */
export default function ResendCode({ onResend, initialCooldownUntil }) {
  const [until, setUntil] = useState(
    () => initialCooldownUntil ?? Date.now() + RESEND_COOLDOWN_SECONDS * 1000,
  );
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const left = useCountdown(until);

  async function resend() {
    setBusy(true);
    setMessage(null);
    try {
      await onResend().unwrap();
      setUntil(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
      setMessage('A new code is on its way.');
    } catch (err) {
      const retry = err?.data?.error?.details?.retryAfterSeconds;
      if (retry) setUntil(Date.now() + retry * 1000);
      setMessage(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-1 text-sm">
      <Button variant="ghost" size="sm" onClick={resend} disabled={left > 0} loading={busy}>
        {left > 0 ? `Resend code in ${left}s` : 'Resend code'}
      </Button>
      {message && (
        <p className="text-slate-600" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
