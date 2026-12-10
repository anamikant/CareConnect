import { zodResolver } from '@hookform/resolvers/zod';
import { createCareRequestSchema, labelFor } from '@careconnect/shared';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert, Button, Input, Modal, Textarea } from '../../../components/ui/index.js';
import { applyFieldErrors, errorCode, errorMessage } from '../../../lib/apiError.js';
import { formatMoney, rupeesToPaise } from '../../../lib/format.js';
import CheckboxGroup from '../../profile/components/CheckboxGroup.jsx';
import { useCreateCareRequestMutation } from '../api.js';

const formSchema = createCareRequestSchema
  .omit({ providerProfileId: true, proposedHourlyRate: true })
  .extend({
    proposedRupees: z
      .string()
      .trim()
      .refine(
        (value) => value === '' || /^\d+(\.\d{1,2})?$/.test(value),
        'Enter an amount in rupees',
      )
      .transform((value) => (value === '' ? undefined : rupeesToPaise(value)))
      .pipe(createCareRequestSchema.shape.proposedHourlyRate),
  });

const VERIFY_HINT = { VERIFICATION_REQUIRED: true };

/** "Send care request" from a provider's public profile (plan T4.4). */
export default function SendRequestModal({ provider, open, onClose, onSent }) {
  const [create, { isLoading, error }] = useCreateCareRequestMutation();
  const today = new Date().toISOString().slice(0, 10);
  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      startDate: today,
      durationDays: 1,
      hoursPerDay: 4,
      proposedRupees: '',
      careTypes: provider.specializations.slice(0, 1),
      description: '',
    },
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit(async ({ proposedRupees, ...values }) => {
    try {
      const request = await create({
        ...values,
        providerProfileId: provider.id,
        ...(proposedRupees !== undefined && { proposedHourlyRate: proposedRupees }),
      }).unwrap();
      onSent(request);
    } catch (err) {
      applyFieldErrors(err, form.setError);
    }
  });

  return (
    <Modal open={open} title={`Request care from ${provider.name}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label="Start date"
            type="date"
            min={today}
            required
            error={errors.startDate?.message}
            {...form.register('startDate')}
          />
          <Input
            label="Days"
            type="number"
            min={1}
            max={365}
            required
            error={errors.durationDays?.message}
            {...form.register('durationDays')}
          />
          <Input
            label="Hours per day"
            type="number"
            min={1}
            max={24}
            required
            error={errors.hoursPerDay?.message}
            {...form.register('hoursPerDay')}
          />
        </div>
        <Input
          label="Your proposed rate (₹/h)"
          inputMode="decimal"
          hint={`Leave empty to accept ${formatMoney(provider.hourlyRate)}/h`}
          error={errors.proposedRupees?.message}
          {...form.register('proposedRupees')}
        />
        <CheckboxGroup
          legend="Type of care *"
          options={provider.specializations}
          register={form.register}
          name="careTypes"
          error={errors.careTypes?.message}
        />
        <Textarea
          label="What do you need help with?"
          required
          error={errors.description?.message}
          {...form.register('description')}
        />
        {error && (
          <Alert tone="error">
            {errorMessage(error)}
            {VERIFY_HINT[errorCode(error)] &&
              ' Open the Verification page from the menu to verify your identity.'}
          </Alert>
        )}
        <p className="text-xs text-slate-500">
          The carer has 24 hours to answer. Care types:{' '}
          {provider.specializations.map(labelFor).join(', ')}.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading}>
            Send request
          </Button>
        </div>
      </form>
    </Modal>
  );
}
