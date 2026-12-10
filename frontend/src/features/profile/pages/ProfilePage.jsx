import { labelFor } from '@careconnect/shared';
import { useState } from 'react';
import { Alert, Badge, Card, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { useMyProfile } from '../hooks/useMyProfile.js';
import { STEPS } from '../steps/index.js';

const humanize = (code) => code.replace(/([A-Z])/g, ' $1').toLowerCase();

/** Profile editing for seekers and providers: every onboarding step as its own section. */
export default function ProfilePage() {
  const { role, profile, isLoading, error } = useMyProfile();
  const [savedKey, setSavedKey] = useState(null);

  if (isLoading) return <Spinner className="m-auto text-blue-900" label="Loading your profile" />;
  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;

  const sections = STEPS[role] ?? [];
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-blue-950">My profile</h1>
        <Badge tone={profile?.verificationStatus === 'approved' ? 'success' : 'neutral'}>
          Verification: {labelFor(profile?.verificationStatus ?? 'unsubmitted')}
        </Badge>
      </header>
      {profile && !profile.isComplete && (
        <Alert tone="warning" title="Your profile is not complete">
          Still needed: {profile.missingFields.map(humanize).join(', ')}
        </Alert>
      )}
      {sections.map(({ key, title, Component }) => (
        <Card key={key} title={title}>
          {savedKey === key && (
            <Alert tone="success" className="mb-4">
              Saved.
            </Alert>
          )}
          <Component
            role={role}
            profile={profile}
            submitLabel={key === 'photo' ? 'Done' : 'Save'}
            onSaved={() => setSavedKey(key)}
          />
        </Card>
      ))}
    </div>
  );
}
