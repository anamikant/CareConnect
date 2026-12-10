import { bookingActionsFor } from '@careconnect/shared';
import { useState } from 'react';
import { Alert, Button, Modal, Textarea } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { useBookingActionMutation } from '../api.js';

const LABELS = {
  confirm: ['Confirm booking', 'success'],
  start: ['Start care', 'primary'],
  complete: ['Mark as completed', 'success'],
  cancel: ['Cancel booking', 'danger'],
};

/** Buttons for the transitions the viewer may take now (shared state machine rules). */
export default function BookingActions({ booking }) {
  const [act, { isLoading, error }] = useBookingActionMutation();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(null);
  const actions = bookingActionsFor(booking.status, booking.viewerRole);
  if (!actions.length) return null;

  const run = (action, extra) =>
    act({ id: booking.id, action, ...extra })
      .unwrap()
      .catch(() => {});
  const cancel = async () => {
    if (reason.trim().length < 3) {
      setReasonError('Give a reason (at least 3 characters)');
      return;
    }
    await run('cancel', { reason: reason.trim() });
    setCancelling(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <Button
            key={action}
            variant={LABELS[action][1]}
            loading={isLoading}
            onClick={() => (action === 'cancel' ? setCancelling(true) : run(action))}
          >
            {LABELS[action][0]}
          </Button>
        ))}
      </div>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <Modal open={cancelling} title="Cancel this booking?" onClose={() => setCancelling(false)}>
        <div className="flex flex-col gap-4">
          <Textarea
            label="Reason"
            required
            value={reason}
            error={reasonError}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCancelling(false)}>
              Keep booking
            </Button>
            <Button variant="danger" loading={isLoading} onClick={cancel}>
              Cancel booking
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
