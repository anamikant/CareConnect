import { labelFor, PERMISSIONS } from '@careconnect/shared';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import { Alert, Card, Spinner } from '../../../components/ui/index.js';
import { navigationFor } from '../../../components/layout/navigation.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDateTime } from '../../../lib/format.js';
import { selectUser } from '../../auth/authSlice.js';
import { useAdminDashboardQuery } from '../api.js';

const sum = (counts = {}) => Object.values(counts).reduce((total, n) => total + n, 0);

/** A headline number with an optional breakdown underneath. */
function StatTile({ label, value, detail, to }) {
  const body = (
    <>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="text-3xl font-bold text-slate-900 tabular-nums">{value}</p>
      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
    </>
  );
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {to ? (
        <Link to={to} className="block focus-visible:outline-2 focus-visible:outline-blue-900">
          {body}
        </Link>
      ) : (
        body
      )}
    </div>
  );
}

const breakdown = (counts = {}) =>
  Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([key, n]) => `${labelFor(key)} ${n}`)
    .join(' · ');

function Stats() {
  const { data, isLoading, error } = useAdminDashboardQuery();
  if (isLoading) return <Spinner className="text-blue-900" />;
  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;
  return (
    <section aria-label="Platform statistics" className="flex flex-col gap-3">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatTile
          label="Families"
          value={sum(data.users.seeker)}
          detail={breakdown(data.users.seeker)}
        />
        <StatTile
          label="Carers"
          value={sum(data.users.provider)}
          detail={breakdown(data.users.provider)}
        />
        <StatTile
          label="Pending verifications"
          value={data.pendingVerifications}
          to="/admin/verifications"
        />
        <StatTile label="Bookings" value={sum(data.bookings)} detail={breakdown(data.bookings)} />
        <StatTile
          label="Care requests"
          value={sum(data.careRequests)}
          detail={breakdown(data.careRequests)}
        />
        <StatTile label="Open reports" value={data.openReports} to="/admin/reports" />
      </div>
      <p className="text-xs text-slate-400">
        Updated {formatDateTime(data.generatedAt)} (refreshed every minute)
      </p>
    </section>
  );
}

/** Admin landing page: statistics for `analytics.read`, otherwise links to what they may use. */
export default function AdminHomePage() {
  const user = useSelector(selectUser);
  const canSeeStats = user.permissions?.includes(PERMISSIONS.ANALYTICS_READ);
  const sections = navigationFor(user).filter((item) => !item.end);
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-blue-950">Welcome, {user.name.split(' ')[0]}</h1>
        <p className="text-slate-600">
          Review verifications, oversee bookings and keep the platform safe.
        </p>
      </header>
      {canSeeStats && <Stats />}
      <Card title="Your sections">
        {sections.length ? (
          <ul className="flex flex-wrap gap-3">
            {sections.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="font-semibold text-blue-900 underline">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">You have no admin permissions yet.</p>
        )}
      </Card>
    </div>
  );
}
