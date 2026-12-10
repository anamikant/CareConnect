import {
  LANGUAGES,
  providerProfileObject,
  SERVICE_TYPES,
  SPECIALIZATIONS,
} from '@careconnect/shared';
import { Input, Textarea } from '../../../components/ui/index.js';
import CheckboxGroup from '../components/CheckboxGroup.jsx';
import RepeatableList from '../components/RepeatableList.jsx';
import StepForm from '../components/StepForm.jsx';
import { fieldError, useStepForm } from '../hooks/useStepForm.js';

const schema = providerProfileObject
  .pick({
    headline: true,
    bio: true,
    professionalBackground: true,
    experienceYears: true,
    specializations: true,
    serviceTypes: true,
    languages: true,
    workHistory: true,
    qualifications: true,
    certifications: true,
  })
  .superRefine((value, ctx) => {
    for (const list of ['specializations', 'serviceTypes', 'languages']) {
      if (!value[list].length) {
        ctx.addIssue({ code: 'custom', path: [list], message: 'Choose at least one' });
      }
    }
  });

const WORK = [
  { key: 'employer', label: 'Employer' },
  { key: 'role', label: 'Role' },
  { key: 'from', label: 'From (YYYY-MM)', placeholder: '2020-01' },
  { key: 'to', label: 'To (YYYY-MM, empty if current)', optional: true },
];
const QUALIFICATIONS = [
  { key: 'title', label: 'Qualification' },
  { key: 'institution', label: 'Institution' },
  { key: 'year', label: 'Year', placeholder: '2018' },
];
const CERTIFICATIONS = [
  { key: 'name', label: 'Certification' },
  { key: 'issuer', label: 'Issued by' },
  { key: 'year', label: 'Year', placeholder: '2021' },
  { key: 'expiresOn', label: 'Expires (YYYY-MM)', optional: true },
];

/** Headline, bio, experience, skills and credentials. */
export default function ProviderProfessionalStep({ profile, onSaved, onBack, submitLabel }) {
  const { form, onSubmit, saving, error } = useStepForm({
    schema,
    defaultValues: {
      headline: profile?.headline ?? '',
      bio: profile?.bio ?? '',
      professionalBackground: profile?.professionalBackground ?? '',
      experienceYears: profile?.experienceYears ?? 0,
      specializations: profile?.specializations ?? [],
      serviceTypes: profile?.serviceTypes ?? [],
      languages: profile?.languages ?? [],
      workHistory: profile?.workHistory ?? [],
      qualifications: profile?.qualifications ?? [],
      certifications: profile?.certifications ?? [],
    },
    onSaved,
  });
  const err = (path) => fieldError(form.formState.errors, path);

  return (
    <StepForm
      onSubmit={onSubmit}
      error={error}
      saving={saving}
      submitLabel={submitLabel}
      onBack={onBack}
    >
      <Input
        label="Headline"
        required
        hint="For example: Certified elder-care nurse"
        error={err('headline')}
        {...form.register('headline')}
      />
      <Textarea label="About you" required rows={5} error={err('bio')} {...form.register('bio')} />
      <Textarea
        label="Professional background"
        rows={3}
        error={err('professionalBackground')}
        {...form.register('professionalBackground')}
      />
      <Input
        label="Years of experience"
        type="number"
        min={0}
        max={60}
        required
        error={err('experienceYears')}
        {...form.register('experienceYears')}
      />
      <CheckboxGroup
        legend="Specializations *"
        options={SPECIALIZATIONS}
        register={form.register}
        name="specializations"
        error={err('specializations')}
      />
      <CheckboxGroup
        legend="Services offered *"
        options={SERVICE_TYPES}
        register={form.register}
        name="serviceTypes"
        error={err('serviceTypes')}
      />
      <CheckboxGroup
        legend="Languages *"
        options={LANGUAGES}
        register={form.register}
        name="languages"
        columns={3}
        error={err('languages')}
      />
      <RepeatableList
        form={form}
        name="workHistory"
        legend="Work history"
        columns={WORK}
        addLabel="Add a job"
      />
      <RepeatableList
        form={form}
        name="qualifications"
        legend="Qualifications"
        columns={QUALIFICATIONS}
        addLabel="Add a qualification"
      />
      <RepeatableList
        form={form}
        name="certifications"
        legend="Certifications"
        columns={CERTIFICATIONS}
        addLabel="Add a certification"
      />
    </StepForm>
  );
}
