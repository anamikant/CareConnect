import { Navigate, Outlet } from 'react-router';
import { Alert, Spinner } from '../components/ui/index.js';
import { useMyProfile } from '../features/profile/hooks/useMyProfile.js';
import { errorMessage } from '../lib/apiError.js';

/**
 * Keeps seekers and providers on the onboarding wizard until their profile is complete (plan
 * T2.2). Admins pass straight through. The API enforces completeness on its own.
 */
export default function RequireOnboarded() {
  const { role, profile, isLoading, error } = useMyProfile();
  if (role !== 'seeker' && role !== 'provider') return <Outlet />;
  if (isLoading) return <Spinner className="m-auto text-blue-900" label="Loading your profile" />;
  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  if (!profile?.isComplete) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}
