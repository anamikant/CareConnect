import { ASSISTANCE_TYPES, CARE_LEVELS, labelFor, seekerProfileObject } from '@careconnect/shared';
import { z } from 'zod';
import { Input, Select, Textarea } from '../../../components/ui/index.js';
import CheckboxGroup from '../components/CheckboxGroup.jsx';
import StepForm from '../components/StepForm.jsx';
import { fieldError, useStepForm } from '../hooks/useStepForm.js';

const shape = seekerProfileObject.shape;
const schema = seekerProfileObject
  .pick({
    careLevel: true,
    needsDescription: true,
    currentSituation: true,
    assistanceTypes: true,
    emergencyContact: true,
  })
  .extend({
    supportRequirements: z
      .string()
      .transform((text) =>
        text
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      )
      .pipe(shape.supportRequirements),
  });
const LEVEL_OPTIONS = CARE_LEVELS.map((value) => ({ value, label: labelFor(value) }));

/** Care needs and the emergency contact. */
export default function SeekerNeedsStep({ profile, onSaved, onBack, submitLabel }) {
  const { form, onSubmit, saving, error } = useStepForm({
    schema,
    defaultValues: {
      careLevel: profile?.careLevel ?? '',
      needsDescription: profile?.needsDescription ?? '',
      currentSituation: profile?.currentSituation ?? '',
      assistanceTypes: profile?.assistanceTypes ?? [],
      supportRequirements: (profile?.supportRequirements ?? []).join('\n'),
      emergencyContact: profile?.emergencyContact ?? { name: '', relation: '', phone: '+91' },
    },
    onSaved,
  });
  const { errors } = form.formState;
  const err = (path) => fieldError(errors, path);

  return (
    <StepForm
      onSubmit={onSubmit}
      error={error}
      saving={saving}
      submitLabel={submitLabel}
      onBack={onBack}
    >
      <Select
        label="Level of care"
        required
        placeholder="Choose…"
        options={LEVEL_OPTIONS}
        error={err('careLevel')}
        {...form.register('careLevel')}
      />
      <Textarea
        label="What care do you need?"
        required
        error={err('needsDescription')}
        {...form.register('needsDescription')}
      />
      <Textarea
        label="Current situation"
        rows={3}
        error={err('currentSituation')}
        {...form.register('currentSituation')}
      />
      <CheckboxGroup
        legend="Help needed with"
        options={ASSISTANCE_TYPES}
        register={form.register}
        name="assistanceTypes"
        error={err('assistanceTypes')}
      />
      <Textarea
        label="Other requirements"
        hint="One per line, for example: Wheelchair access"
        rows={3}
        error={err('supportRequirements')}
        {...form.register('supportRequirements')}
      />
      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold text-slate-800">Emergency contact</legend>
        <Input
          label="Name"
          required
          error={err('emergencyContact.name')}
          {...form.register('emergencyContact.name')}
        />
        <Input
          label="Relationship"
          required
          error={err('emergencyContact.relation')}
          {...form.register('emergencyContact.relation')}
        />
        <Input
          label="Phone"
          type="tel"
          required
          error={err('emergencyContact.phone')}
          {...form.register('emergencyContact.phone')}
        />
      </fieldset>
    </StepForm>
  );
}
