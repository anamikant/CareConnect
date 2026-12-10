import {
  BOOKING_PAYMENT_EDITABLE,
  BOOKING_REQUIREMENTS_EDITABLE,
  labelFor,
  PAYMENT_STATUSES,
} from '@careconnect/shared';
import { useState } from 'react';
import { Alert, Button, Select, Textarea } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { useUpdatePaymentMutation, useUpdateRequirementsMutation } from '../api.js';

/** Seeker: service requirements (one per line) and emergency instructions. */
export function RequirementsEditor({ booking }) {
  const [save, { isLoading, error, isSuccess }] = useUpdateRequirementsMutation();
  const [requirements, setRequirements] = useState(booking.serviceRequirements.join('\n'));
  const [instructions, setInstructions] = useState(booking.emergencyInstructions ?? '');
  if (booking.viewerRole !== 'seeker' || !BOOKING_REQUIREMENTS_EDITABLE.includes(booking.status))
    return null;

  const submit = (event) => {
    event.preventDefault();
    save({
      id: booking.id,
      serviceRequirements: requirements
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      emergencyInstructions: instructions.trim() || null,
    });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3" aria-label="Requirements">
      <Textarea
        label="Requirements (one per line)"
        rows={3}
        value={requirements}
        onChange={(e) => setRequirements(e.target.value)}
      />
      <Textarea
        label="Emergency instructions"
        rows={3}
        value={instructions}
        onChange={(e) => setInstructions(e.target.value)}
      />
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {isSuccess && <Alert tone="success">Saved.</Alert>}
      <div>
        <Button type="submit" variant="secondary" size="sm" loading={isLoading}>
          Save requirements
        </Button>
      </div>
    </form>
  );
}

/** Provider: payment status once the booking is confirmed. */
export function PaymentEditor({ booking }) {
  const [save, { isLoading, error }] = useUpdatePaymentMutation();
  if (booking.viewerRole !== 'provider' || !BOOKING_PAYMENT_EDITABLE.includes(booking.status))
    return null;
  return (
    <div className="flex flex-col gap-2">
      <Select
        label="Payment status"
        value={booking.paymentStatus}
        disabled={isLoading}
        options={PAYMENT_STATUSES.map((value) => ({ value, label: labelFor(value) }))}
        onChange={(event) => save({ id: booking.id, paymentStatus: event.target.value })}
      />
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
    </div>
  );
}
