import { Alert, Spinner } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { useVerificationFileQuery } from '../api.js';

/** One verification file, fetched through an audited 5-minute signed URL. */
export default function VerificationFile({ id, kind, title, isPdf }) {
  const { data, isFetching, error } = useVerificationFileQuery({ id, kind });
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-semibold text-slate-700">{title}</figcaption>
      {isFetching && <Spinner className="text-blue-900" />}
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      {data &&
        (isPdf ? (
          <a
            href={data.url}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-blue-900 underline"
          >
            Open the PDF document
          </a>
        ) : (
          <img
            src={data.url}
            alt={title}
            className="max-h-96 w-full rounded-xl border border-slate-200 object-contain"
          />
        ))}
    </figure>
  );
}
