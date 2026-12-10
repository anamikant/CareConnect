/** "★ 4.6 (12)" or "No reviews yet". */
export default function RatingStars({ rating }) {
  if (!rating?.count) return <span className="text-xs text-slate-500">No reviews yet</span>;
  return (
    <span
      className="text-xs font-semibold text-amber-600"
      aria-label={`Rated ${rating.average} out of 5`}
    >
      ★ {rating.average} ({rating.count})
    </span>
  );
}
