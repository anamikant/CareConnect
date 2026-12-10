import { useState } from 'react';
import { Alert, Button, Spinner, Textarea } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDate } from '../../../lib/format.js';
import { useBookingReviewQuery, useCreateReviewMutation } from '../api.js';
import StarInput from './StarInput.jsx';

/** The review of a completed booking: the seeker writes it once, both parties can read it. */
export default function BookingReview({ booking }) {
  const { data: review, isLoading } = useBookingReviewQuery(booking.id);
  const [create, { isLoading: saving, error }] = useCreateReviewMutation();
  const [rating, setRating] = useState(null);
  const [comment, setComment] = useState('');
  const [ratingError, setRatingError] = useState(null);

  if (isLoading) return <Spinner className="text-blue-900" />;
  if (review) {
    return (
      <div className="text-sm">
        <p className="text-lg text-amber-500">{'★'.repeat(review.rating)}</p>
        {review.comment && <p className="text-slate-700">{review.comment}</p>}
        <p className="text-xs text-slate-400">Reviewed {formatDate(review.createdAt)}</p>
      </div>
    );
  }
  if (booking.viewerRole !== 'seeker')
    return <p className="text-sm text-slate-500">The family has not left a review yet.</p>;

  async function submit(event) {
    event.preventDefault();
    if (!rating) {
      setRatingError('Choose 1 to 5 stars');
      return;
    }
    setRatingError(null);
    try {
      await create({
        bookingId: booking.id,
        rating,
        comment: comment.trim() || undefined,
      }).unwrap();
    } catch {
      // Shown below.
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" aria-label="Write a review">
      <StarInput value={rating} onChange={setRating} error={ratingError} />
      <Textarea
        label="Comment (optional)"
        rows={3}
        maxLength={1000}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <div>
        <Button type="submit" loading={saving}>
          Submit review
        </Button>
      </div>
    </form>
  );
}
