import { DAYS_OF_WEEK, labelFor } from '@careconnect/shared';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { assets } from '../../../assets/assets.js';
import { Alert, Badge, Button, Card, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatMoney } from '../../../lib/format.js';
import SendRequestModal from '../../requests/components/SendRequestModal.jsx';
import { usePublicProviderQuery } from '../api.js';
import ProviderReviews from '../components/ProviderReviews.jsx';
import RatingStars from '../components/RatingStars.jsx';

function Codes({ title, codes }) {
  if (!codes?.length) return null;
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-slate-700">{title}</h3>
      <div className="flex flex-wrap gap-1">
        {codes.map((code) => (
          <Badge key={code}>{labelFor(code)}</Badge>
        ))}
      </div>
    </div>
  );
}

/** A verified provider's public profile with a "Send care request" button (plan T3.2). */
export default function ProviderPublicPage() {
  const profileId = Number(useParams().profileId);
  const { data: provider, isLoading, error } = usePublicProviderQuery(profileId);
  const [requesting, setRequesting] = useState(false);
  const navigate = useNavigate();

  if (isLoading) return <Spinner className="m-auto text-blue-900" label="Loading" />;
  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link to="/seeker/search" className="text-sm font-semibold text-blue-900 underline">
        ← Back to search
      </Link>
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <img
            src={provider.photoUrl || assets.profile_icon}
            alt=""
            className="h-28 w-28 rounded-full object-cover"
          />
          <div className="flex flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-blue-950">{provider.name}</h1>
              {provider.verified && <Badge tone="success">Verified</Badge>}
            </div>
            <p className="text-slate-700">{provider.headline}</p>
            <p className="text-sm text-slate-500">
              {provider.city}, {provider.state} · {provider.experienceYears} years of experience ·
              travels up to {provider.maxTravelKm} km
            </p>
            <RatingStars rating={provider.rating} />
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <p className="text-xl font-bold text-blue-950">{formatMoney(provider.hourlyRate)}/h</p>
            {provider.isAvailable ? (
              <Button onClick={() => setRequesting(true)}>Send care request</Button>
            ) : (
              <Badge tone="warning">Not taking bookings</Badge>
            )}
          </div>
        </div>
      </Card>
      <Card title="About">
        <p className="whitespace-pre-line text-slate-700">{provider.bio}</p>
        {provider.professionalBackground && (
          <p className="mt-3 whitespace-pre-line text-sm text-slate-600">
            {provider.professionalBackground}
          </p>
        )}
      </Card>
      <Card title="Skills and availability">
        <div className="flex flex-col gap-4">
          <Codes title="Specializations" codes={provider.specializations} />
          <Codes title="Services" codes={provider.serviceTypes} />
          <Codes title="Languages" codes={provider.languages} />
          <div>
            <h3 className="mb-1 text-sm font-semibold text-slate-700">Usual hours</h3>
            <ul className="text-sm text-slate-600">
              {provider.availability.map((slot) => (
                <li key={`${slot.dayOfWeek}-${slot.startTime}`}>
                  {DAYS_OF_WEEK[slot.dayOfWeek]} {slot.startTime}–{slot.endTime}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>
      {(provider.qualifications.length > 0 || provider.certifications.length > 0) && (
        <Card title="Qualifications">
          <ul className="list-disc pl-5 text-sm text-slate-700">
            {provider.qualifications.map((q) => (
              <li key={`${q.title}-${q.year}`}>
                {q.title}, {q.institution} ({q.year})
              </li>
            ))}
            {provider.certifications.map((c) => (
              <li key={`${c.name}-${c.year}`}>
                {c.name}, {c.issuer} ({c.year})
              </li>
            ))}
          </ul>
        </Card>
      )}
      {requesting && (
        <SendRequestModal
          open
          provider={provider}
          onClose={() => setRequesting(false)}
          onSent={() => navigate('/seeker/requests', { state: { sent: true } })}
        />
      )}
      <Card title="Reviews">
        <ProviderReviews profileId={provider.id} />
      </Card>
    </div>
  );
}
