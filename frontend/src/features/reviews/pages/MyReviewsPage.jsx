import { useState } from 'react';
import { Link } from 'react-router';
import { Alert, Badge, Button, Card, EmptyState, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDate } from '../../../lib/format.js';
import { useMyReviewsQuery } from '../api.js';

/** The seeker's own reviews. */
export default function MyReviewsPage() {
  const [cursors, setCursors] = useState([undefined]);
  const { data, isLoading, error } = useMyReviewsQuery({ cursor: cursors.at(-1) });

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">My reviews</h1>
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {isLoading ? (
        <Spinner className="m-auto text-blue-900" />
      ) : !data?.items.length ? (
        <EmptyState title="No reviews yet">
          After a booking is completed you can review the carer from the booking page.
        </EmptyState>
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {data.items.map((review) => (
              <li key={review.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="text-amber-500">{'★'.repeat(review.rating)}</p>
                  {review.comment && <p className="text-slate-700">{review.comment}</p>}
                  <p className="text-xs text-slate-400">{formatDate(review.createdAt)}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {review.hidden && <Badge tone="warning">Hidden by moderators</Badge>}
                  <Link
                    to={`/seeker/bookings/${review.bookingId}`}
                    className="font-semibold text-blue-900 underline"
                  >
                    Booking
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between">
            <Button
              variant="ghost"
              size="sm"
              disabled={cursors.length === 1}
              onClick={() => setCursors((c) => c.slice(0, -1))}
            >
              Newer
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!data.nextCursor}
              onClick={() => setCursors((c) => [...c, data.nextCursor])}
            >
              Older
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
