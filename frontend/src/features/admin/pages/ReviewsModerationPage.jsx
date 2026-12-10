import { labelFor, REVIEW_STATUSES } from '@careconnect/shared';
import { useState } from 'react';
import { Alert, Badge, Button, Card, EmptyState, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDateTime } from '../../../lib/format.js';
import { useAdminReviewsQuery, useModerateReviewMutation } from '../api.js';
import Pager from '../components/Pager.jsx';
import ReasonDialog from '../components/ReasonDialog.jsx';
import StatusTabs from '../components/StatusTabs.jsx';
import { usePager } from '../components/usePager.js';

/** Review moderation (`reviews.moderate`): hiding removes the rating from the average. */
export default function ReviewsModerationPage() {
  const [status, setStatus] = useState('visible');
  const pager = usePager();
  const { data, isFetching, error } = useAdminReviewsQuery({ status, cursor: pager.cursor });
  const [moderate, { isLoading, error: restoreError }] = useModerateReviewMutation();
  const [hiding, setHiding] = useState(null);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">Reviews</h1>
      <StatusTabs
        values={REVIEW_STATUSES}
        value={status}
        onChange={(value) => {
          setStatus(value);
          pager.reset();
        }}
      />
      {(error || restoreError) && <Alert tone="error">{errorMessage(error || restoreError)}</Alert>}
      <Card>
        {isFetching && !data ? (
          <Spinner className="text-blue-900" />
        ) : !data?.items.length ? (
          <EmptyState title="No reviews">Nothing matches this filter.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.items.map((review) => (
              <li key={review.id} className="flex items-start justify-between gap-4 py-4 text-sm">
                <div className="flex flex-col gap-1">
                  <p>
                    <span className="text-amber-500" aria-label={`${review.rating} of 5 stars`}>
                      {'★'.repeat(review.rating)}
                    </span>{' '}
                    <span className="text-slate-500">
                      Booking #{review.bookingId} · Carer profile #{review.providerProfileId}
                    </span>
                  </p>
                  {review.comment && <p className="text-slate-700">{review.comment}</p>}
                  <p className="text-xs text-slate-400">{formatDateTime(review.createdAt)}</p>
                  {review.moderationReason && (
                    <p className="text-xs text-slate-600">Hidden: {review.moderationReason}</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Badge tone={review.status === 'hidden' ? 'warning' : 'success'}>
                    {labelFor(review.status)}
                  </Badge>
                  {review.status === 'visible' ? (
                    <Button size="sm" variant="ghost" onClick={() => setHiding(review)}>
                      Hide
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={isLoading}
                      onClick={() => moderate({ id: review.id, action: 'restore' })}
                    >
                      Restore
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pager pager={pager} nextCursor={data?.nextCursor} />
      </Card>
      {hiding && (
        <ReasonDialog
          open
          title="Hide review"
          description="The review disappears from the carer's profile and stops counting in their rating."
          confirmLabel="Hide"
          onConfirm={(reason) => moderate({ id: hiding.id, action: 'hide', reason }).unwrap()}
          onClose={() => setHiding(null)}
        />
      )}
    </div>
  );
}
