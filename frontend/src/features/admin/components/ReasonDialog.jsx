import { useState } from 'react';
import { Alert, Button, Modal, Textarea } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';

/**
 * Confirms an admin action and asks for the reason that goes into the audit log.
 * `onConfirm(reason)` returns a promise; errors are shown in the dialog.
 */
export default function ReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = 'danger',
  optional = false,
  onConfirm,
  onClose,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setReason('');
    setError(null);
    onClose();
  };

  async function submit(event) {
    event.preventDefault();
    if (!optional && reason.trim().length < 3) {
      setError('Give a reason (at least 3 characters)');
      return;
    }
    setBusy(true);
    try {
      await onConfirm(reason.trim());
      close();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={title} onClose={close}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {description && <p className="text-sm text-slate-600">{description}</p>}
        <Textarea
          label={optional ? 'Note (optional)' : 'Reason'}
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" variant={tone === 'danger' ? 'danger' : 'primary'} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
