import { BOOKING_CHANGEABLE } from '@careconnect/shared';
import { useState } from 'react';
import { Alert, Button, Input } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDate, formatMoney, rupeesToPaise } from '../../../lib/format.js';
import { useAnswerChangeMutation, useProposeChangeMutation } from '../api.js';

function describe(changes) {
  const parts = [];
  if (changes.hourlyRate) parts.push(`rate ${formatMoney(changes.hourlyRate)}/h`);
  if (changes.hoursPerDay) parts.push(`${changes.hoursPerDay} h per day`);
  if (changes.durationDays) parts.push(`${changes.durationDays} day(s)`);
  if (changes.startDate) parts.push(`start ${formatDate(changes.startDate)}`);
  return parts.join(', ');
}

/** Open proposal (answer it or wait) or a form to propose new terms (plan A12). */
export default function ChangeProposal({ booking, userId }) {
  const [propose, proposing] = useProposeChangeMutation();
  const [answer, answering] = useAnswerChangeMutation();
  const [form, setForm] = useState({ rate: '', hoursPerDay: '', durationDays: '', startDate: '' });
  const [formError, setFormError] = useState(null);
  const open = booking.openProposal;

  if (!BOOKING_CHANGEABLE.includes(booking.status)) return null;

  if (open) {
    const mine = open.proposedBy === userId;
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-slate-700">
          {mine ? 'You proposed' : 'The other party proposed'}:{' '}
          <strong>{describe(open.changes)}</strong>. Expires{' '}
          {formatDate(open.expiresAt, { dateStyle: 'medium', timeStyle: 'short' })}.
        </p>
        {!mine && (
          <div className="flex gap-2">
            <Button
              variant="danger"
              size="sm"
              loading={answering.isLoading}
              onClick={() => answer({ id: booking.id, changeId: open.id, accept: false })}
            >
              Decline
            </Button>
            <Button
              variant="success"
              size="sm"
              loading={answering.isLoading}
              onClick={() => answer({ id: booking.id, changeId: open.id, accept: true })}
            >
              Accept change
            </Button>
          </div>
        )}
        {answering.error && <Alert tone="error">{errorMessage(answering.error)}</Alert>}
      </div>
    );
  }

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    const changes = {};
    if (form.rate) changes.hourlyRate = rupeesToPaise(form.rate);
    if (form.hoursPerDay) changes.hoursPerDay = Number(form.hoursPerDay);
    if (form.durationDays) changes.durationDays = Number(form.durationDays);
    if (form.startDate) changes.startDate = form.startDate;
    if (!Object.keys(changes).length) {
      setFormError('Change at least one term');
      return;
    }
    setFormError(null);
    try {
      await propose({ id: booking.id, ...changes }).unwrap();
      setForm({ rate: '', hoursPerDay: '', durationDays: '', startDate: '' });
    } catch {
      // Shown below.
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" aria-label="Propose a change">
      <div className="grid gap-3 sm:grid-cols-4">
        <Input label="Rate (₹/h)" inputMode="decimal" value={form.rate} onChange={set('rate')} />
        <Input
          label="Hours per day"
          type="number"
          min={1}
          max={24}
          value={form.hoursPerDay}
          onChange={set('hoursPerDay')}
        />
        <Input
          label="Days"
          type="number"
          min={1}
          max={365}
          value={form.durationDays}
          onChange={set('durationDays')}
        />
        <Input label="Start date" type="date" value={form.startDate} onChange={set('startDate')} />
      </div>
      {(formError || proposing.error) && (
        <Alert tone="error">{formError ?? errorMessage(proposing.error)}</Alert>
      )}
      <div>
        <Button type="submit" variant="secondary" size="sm" loading={proposing.isLoading}>
          Propose change
        </Button>
      </div>
    </form>
  );
}
