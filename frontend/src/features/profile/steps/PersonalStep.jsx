import { GENDERS, labelFor, providerProfileObject, seekerProfileObject } from '@careconnect/shared';
import { Input, Select } from '../../../components/ui/index.js';
import StepForm from '../components/StepForm.jsx';
import { useStepForm } from '../hooks/useStepForm.js';

const seekerSchema = seekerProfileObject.pick({
  dateOfBirth: true,
  gender: true,
  occupation: true,
});
const providerSchema = providerProfileObject.pick({ dateOfBirth: true, gender: true });
const GENDER_OPTIONS = GENDERS.map((value) => ({ value, label: labelFor(value) }));

/** Date of birth and gender (and occupation for seekers). */
export default function PersonalStep({ role, profile, onSaved, onBack, submitLabel }) {
  const isSeeker = role === 'seeker';
  const { form, onSubmit, saving, error } = useStepForm({
    schema: isSeeker ? seekerSchema : providerSchema,
    defaultValues: {
      dateOfBirth: profile?.dateOfBirth ?? '',
      gender: profile?.gender ?? '',
      ...(isSeeker && { occupation: profile?.occupation ?? '' }),
    },
    onSaved,
  });
  const { errors } = form.formState;

  return (
    <StepForm
      onSubmit={onSubmit}
      error={error}
      saving={saving}
      submitLabel={submitLabel}
      onBack={onBack}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Date of birth"
          type="date"
          required
          error={errors.dateOfBirth?.message}
          {...form.register('dateOfBirth')}
        />
        <Select
          label="Gender"
          placeholder="Prefer not to say"
          options={GENDER_OPTIONS}
          error={errors.gender?.message}
          {...form.register('gender')}
        />
        {isSeeker && (
          <Input
            label="Occupation"
            error={errors.occupation?.message}
            {...form.register('occupation')}
          />
        )}
      </div>
    </StepForm>
  );
}
