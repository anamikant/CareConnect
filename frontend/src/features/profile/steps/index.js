import AddressStep from './AddressStep.jsx';
import PersonalStep from './PersonalStep.jsx';
import PhotoStep from './PhotoStep.jsx';
import ProviderProfessionalStep from './ProviderProfessionalStep.jsx';
import ProviderRateStep from './ProviderRateStep.jsx';
import SeekerNeedsStep from './SeekerNeedsStep.jsx';

/**
 * Onboarding steps per role (plan T2.2). `covers` lists the `missingFields` codes the step fills,
 * so the wizard can resume at the first unfinished step.
 */
export const STEPS = {
  seeker: [
    { key: 'personal', title: 'About you', Component: PersonalStep, covers: ['dateOfBirth'] },
    {
      key: 'address',
      title: 'Address and location',
      Component: AddressStep,
      covers: ['addressLine1', 'city', 'state', 'postalCode', 'latitude', 'longitude'],
    },
    {
      key: 'needs',
      title: 'Care needs',
      Component: SeekerNeedsStep,
      covers: [
        'careLevel',
        'needsDescription',
        'emergencyContactName',
        'emergencyContactRelation',
        'emergencyContactPhone',
      ],
    },
    { key: 'photo', title: 'Photo', Component: PhotoStep, covers: [] },
  ],
  provider: [
    { key: 'personal', title: 'About you', Component: PersonalStep, covers: ['dateOfBirth'] },
    {
      key: 'address',
      title: 'Address and travel',
      Component: AddressStep,
      covers: ['addressLine1', 'city', 'state', 'postalCode', 'location', 'maxTravelKm'],
    },
    {
      key: 'professional',
      title: 'Professional details',
      Component: ProviderProfessionalStep,
      covers: [
        'headline',
        'bio',
        'experienceYears',
        'specializations',
        'serviceTypes',
        'languages',
      ],
    },
    {
      key: 'rate',
      title: 'Rate and availability',
      Component: ProviderRateStep,
      covers: ['hourlyRate', 'availability'],
    },
    { key: 'photo', title: 'Photo', Component: PhotoStep, covers: [] },
  ],
};

/** Index of the first step with missing fields (0 for a new profile). */
export function firstIncompleteStep(role, profile) {
  const missing = new Set(profile?.missingFields ?? []);
  const index = (STEPS[role] ?? []).findIndex((step) =>
    step.covers.some((field) => missing.has(field)),
  );
  return index === -1 ? 0 : index;
}
