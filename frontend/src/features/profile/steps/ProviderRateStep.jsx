import { availabilitySchema, hourlyRateSchema } from '@careconnect/shared';
import { useState } from 'react';
import { z } from 'zod';
import { Input } from '../../../components/ui/index.js';
import { paiseToRupees, rupeesToPaise } from '../../../lib/format.js';
import { useSaveAvailabilityMutation } from '../api.js';
import AvailabilityEditor from '../components/AvailabilityEditor.jsx';
import StepForm from '../components/StepForm.jsx';
import { useStepForm } from '../hooks/useStepForm.js';

const schema = z.object({
  hourlyRupees: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount in rupees, for example 450')
    .transform(rupeesToPaise)
    .pipe(hourlyRateSchema),
  isAvailable: z.boolean(),
});

function slotErrors(slots) {
  const result = availabilitySchema.safeParse({ slots });
  if (result.success) return {};
  const errors = {};
  for (const issue of result.error.issues) {
    const index = issue.path[1];
    errors[typeof index === 'number' ? index : 0] ??= issue.message;
  }
  return errors;
}

/** Hourly rate, availability switch and weekly time slots (two endpoints, saved together). */
export default function ProviderRateStep({ profile, onSaved, onBack, submitLabel }) {
  const [slots, setSlots] = useState(profile?.availability ?? []);
  const [errors, setErrors] = useState({});
  const [saveSlots, slotsState] = useSaveAvailabilityMutation();

  const { form, onSubmit, saving, error } = useStepForm({
    schema,
    defaultValues: {
      hourlyRupees: paiseToRupees(profile?.hourlyRate),
      isAvailable: profile?.isAvailable ?? true,
    },
    toBody: ({ hourlyRupees, isAvailable }) => ({ hourlyRate: hourlyRupees, isAvailable }),
    // A failed slot save is shown through `slotsState.error`.
    onSaved: async () => onSaved?.(await saveSlots(slots).unwrap()),
  });

  const submit = (event) => {
    const found = slotErrors(slots);
    setErrors(found);
    if (Object.keys(found).length) {
      event.preventDefault();
      return undefined;
    }
    if (!slots.length) {
      event.preventDefault();
      setErrors({ 0: 'Add at least one time slot' });
      return undefined;
    }
    return onSubmit(event);
  };

  return (
    <StepForm
      onSubmit={submit}
      error={error ?? slotsState.error}
      saving={saving || slotsState.isLoading}
      submitLabel={submitLabel}
      onBack={onBack}
    >
      <Input
        label="Hourly rate (₹)"
        inputMode="decimal"
        required
        hint="Between ₹50 and ₹50,000 an hour"
        error={form.formState.errors.hourlyRupees?.message}
        {...form.register('hourlyRupees')}
      />
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" {...form.register('isAvailable')} />I am taking new bookings
      </label>
      <AvailabilityEditor slots={slots} onChange={setSlots} errors={errors} />
    </StepForm>
  );
}
