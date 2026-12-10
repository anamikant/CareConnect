import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Alert, Card, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { HOME_BY_ROLE } from '../../../lib/roles.js';
import Stepper from '../../auth/components/Stepper.jsx';
import { useMyProfile } from '../hooks/useMyProfile.js';
import { firstIncompleteStep, STEPS } from '../steps/index.js';

/**
 * Role-specific onboarding wizard (plan T2.2). Each step saves on its own, so leaving half-way
 * keeps what was entered; returning resumes at the first unfinished step.
 */
export default function OnboardingPage() {
  const { role, profile, isLoading, error } = useMyProfile();
  const [step, setStep] = useState(null);
  const [notice, setNotice] = useState(null);
  const navigate = useNavigate();
  const steps = STEPS[role];

  if (!steps) return <Navigate to="/" replace />;
  if (isLoading) return <Spinner className="m-auto text-blue-900" label="Loading your profile" />;
  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  if (step === null && profile?.isComplete) return <Navigate to={HOME_BY_ROLE[role]} replace />;

  const current = step ?? firstIncompleteStep(role, profile);
  const { Component, title } = steps[current];
  const isLast = current === steps.length - 1;

  function next(saved) {
    setNotice(null);
    if (!isLast) {
      setStep(current + 1);
      return;
    }
    if (saved?.isComplete) {
      navigate(HOME_BY_ROLE[role], { replace: true });
      return;
    }
    setStep(firstIncompleteStep(role, saved));
    setNotice('A few required details are still missing. Please complete this step.');
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header>
        <h1 className="text-2xl font-bold text-blue-950">Set up your profile</h1>
        <p className="text-slate-600">
          {role === 'provider'
            ? 'Families see this profile when they look for care. You can change it at any time.'
            : 'Carers use these details to understand the care you need. You can change them at any time.'}
        </p>
      </header>
      <Stepper steps={steps.map((s) => s.title)} current={current} />
      {notice && <Alert tone="warning">{notice}</Alert>}
      <Card title={title}>
        <Component
          key={steps[current].key}
          role={role}
          profile={profile}
          onSaved={next}
          onBack={current > 0 ? () => setStep(current - 1) : undefined}
          submitLabel={isLast ? 'Finish' : 'Save and continue'}
        />
      </Card>
    </div>
  );
}
