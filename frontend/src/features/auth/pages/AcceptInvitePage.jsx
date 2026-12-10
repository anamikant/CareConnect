import { useState } from 'react';
import { useNavigate } from 'react-router';
import AuthCard from '../components/AuthCard.jsx';
import DetailsStep from '../components/DetailsStep.jsx';
import OtpStep from '../components/OtpStep.jsx';
import Stepper from '../components/Stepper.jsx';

/** Invited admins enter their email and the emailed code, then set their details (plan A8). */
export default function AcceptInvitePage() {
  const navigate = useNavigate();
  const [token, setToken] = useState(null);
  return (
    <AuthCard
      title="Accept your admin invitation"
      subtitle="Enter the code from your invitation email."
    >
      <Stepper steps={['Verify', 'Details']} current={token ? 1 : 0} />
      {token ? (
        <DetailsStep
          registrationToken={token}
          askRole={false}
          onDone={() => navigate('/admin', { replace: true })}
        />
      ) : (
        <OtpStep
          purpose="admin_invite"
          onVerified={({ registrationToken }) => setToken(registrationToken)}
        />
      )}
    </AuthCard>
  );
}
