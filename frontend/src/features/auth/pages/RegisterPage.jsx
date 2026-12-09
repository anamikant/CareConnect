import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { homePathFor } from '../../../lib/roles.js';
import AuthCard from '../components/AuthCard.jsx';
import DetailsStep from '../components/DetailsStep.jsx';
import EmailStep from '../components/EmailStep.jsx';
import OtpStep from '../components/OtpStep.jsx';
import Stepper from '../components/Stepper.jsx';

const STEPS = ['Email', 'Verify', 'Details'];

/** Registration stepper (plan A7): email → OTP → details and role. */
export default function RegisterPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(null);

  return (
    <AuthCard
      title="Create your account"
      subtitle="Verified carers and families, connected safely."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-blue-900 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <Stepper steps={STEPS} current={step} />
      {step === 0 && (
        <EmailStep
          defaultEmail={email}
          onDone={(value) => {
            setEmail(value);
            setStep(1);
          }}
        />
      )}
      {step === 1 && (
        <OtpStep
          email={email}
          onBack={() => setStep(0)}
          onVerified={({ registrationToken }) => {
            setToken(registrationToken);
            setStep(2);
          }}
        />
      )}
      {step === 2 && (
        <DetailsStep
          registrationToken={token}
          onDone={(user) => navigate(homePathFor(user), { replace: true })}
        />
      )}
    </AuthCard>
  );
}
