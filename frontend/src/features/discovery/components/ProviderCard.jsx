import { labelFor } from '@careconnect/shared';
import { Link } from 'react-router';
import { assets } from '../../../assets/assets.js';
import { Badge } from '../../../components/ui/index.js';
import { formatMoney } from '../../../lib/format.js';
import RatingStars from './RatingStars.jsx';

/** One search result. */
export default function ProviderCard({ provider }) {
  return (
    <article className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <img
        src={provider.photoUrl || assets.profile_icon}
        alt=""
        className="h-20 w-20 shrink-0 rounded-full object-cover"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-blue-950">
            <Link to={`/seeker/providers/${provider.id}`} className="hover:underline">
              {provider.name}
            </Link>
          </h3>
          <span className="text-sm font-semibold text-slate-700">
            {formatMoney(provider.hourlyRate)}/h
          </span>
        </div>
        <p className="truncate text-sm text-slate-600">{provider.headline}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>{provider.distanceKm} km away</span>
          <span>· {provider.experienceYears} years</span>
          <span>· {provider.city}</span>
          <RatingStars rating={provider.rating} />
        </div>
        <div className="flex flex-wrap gap-1">
          {provider.specializations.slice(0, 4).map((code) => (
            <Badge key={code} tone="info">
              {labelFor(code)}
            </Badge>
          ))}
        </div>
      </div>
    </article>
  );
}
