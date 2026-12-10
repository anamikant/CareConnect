/** 1–5 star picker as a radio group. */
export default function StarInput({ value, onChange, error }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="text-sm font-medium text-slate-700">Your rating</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <label
            key={star}
            className="cursor-pointer rounded text-3xl leading-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-900"
          >
            <input
              type="radio"
              name="rating"
              value={star}
              checked={value === star}
              onChange={() => onChange(star)}
              className="sr-only"
              aria-label={`${star} star${star > 1 ? 's' : ''}`}
            />
            <span
              aria-hidden="true"
              className={star <= (value ?? 0) ? 'text-amber-500' : 'text-slate-300'}
            >
              ★
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </fieldset>
  );
}
