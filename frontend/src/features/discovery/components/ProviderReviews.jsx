import { useState } from 'react';
import { Button, Spinner } from '../../../components/ui/index.js';
import { formatDate } from '../../../lib/format.js';
import { useProviderReviewsQuery } from '../api.js';

/** Visible reviews for a provider, newest first. */
export default function ProviderReviews({ profileId }) {
  const [cursors, setCursors] = useState([undefined]);
  const { data, isFetching, isError } = useProviderReviewsQuery({
    profileId,
    cursor: cursors.at(-1),
  });

  if (isFetching && !data) return <Spinner className="text-blue-900" />;
  if (isError)
    return <p className="text-sm text-slate-500">Reviews could not be loaded right now.</p>;
  if (!data?.items.length) return <p className="text-sm text-slate-500">No reviews yet.</p>;
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {data.items.map((review) => (
          <li key={review.id} className="rounded-xl border border-slate-100 p-3">
            <p className="text-sm font-semibold text-amber-600">{'★'.repeat(review.rating)}</p>
            {review.comment && <p className="text-sm text-slate-700">{review.comment}</p>}
            <p className="text-xs text-slate-500">
              {review.seekerName ?? 'A family'} · {formatDate(review.createdAt)}
            </p>
          </li>
        ))}
      </ul>
      {data.nextCursor && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setCursors((c) => [...c, data.nextCursor])}
        >
          More reviews
        </Button>
      )}
    </div>
  );
}
