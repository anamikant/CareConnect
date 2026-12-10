import { useSelector } from 'react-redux';
import { Card } from '../../../components/ui/index.js';
import { selectUser } from '../../auth/authSlice.js';
import { useMyVerificationQuery } from '../../verification/api.js';
import VerificationBanner from '../../verification/components/VerificationBanner.jsx';

const INTRO = {
  seeker: 'Find verified carers near you, send care requests and manage your bookings.',
  provider: 'Manage your profile, answer care requests and keep track of your bookings.',
  admin: 'Review verifications, oversee bookings and keep the platform safe.',
};

/** Role landing page. Feature tasks replace the sections below with live widgets. */
export default function DashboardHome() {
  const user = useSelector(selectUser);
  const isMember = user.role === 'seeker' || user.role === 'provider';
  const { data: verification } = useMyVerificationQuery(undefined, { skip: !isMember });
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-blue-950">Welcome, {user.name.split(' ')[0]}</h1>
        <p className="text-slate-600">{INTRO[user.role]}</p>
      </header>
      {isMember && <VerificationBanner verification={verification} role={user.role} showLink />}
      <Card title="Your account">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">Email</dt>
            <dd className="font-medium">{user.email}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Phone</dt>
            <dd className="font-medium">{user.phone ?? '—'}</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
