import { labelFor } from '@careconnect/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { Alert, Badge, Button, Card, Spinner, Textarea } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { formatDateTime } from '../../../lib/format.js';
import { useDecideVerificationMutation, useVerificationForReviewQuery } from '../api.js';
import VerificationFile from '../components/VerificationFile.jsx';

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900">{children ?? '—'}</dd>
    </div>
  );
}

function DecisionForm({ id }) {
  const [decide, { isLoading, error }] = useDecideVerificationMutation();
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(null);

  async function send(decision) {
    if (decision === 'rejected' && !reason.trim()) {
      setReasonError('Give a reason so the user knows what to fix');
      return;
    }
    setReasonError(null);
    try {
      await decide({ id, decision, reason: reason.trim() || undefined }).unwrap();
    } catch {
      // Shown through `error`.
    }
  }

  return (
    <Card title="Decision">
      <div className="flex flex-col gap-4">
        <Textarea
          label="Reason (required to reject)"
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={reasonError}
          maxLength={500}
        />
        {error && <Alert tone="error">{errorMessage(error)}</Alert>}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="danger" loading={isLoading} onClick={() => send('rejected')}>
            Reject
          </Button>
          <Button variant="success" loading={isLoading} onClick={() => send('approved')}>
            Approve
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** Admin review of one submission: the photo and the document side by side (plan T2.4). */
export default function VerificationReviewPage() {
  const id = Number(useParams().id);
  const { data, isLoading, error } = useVerificationForReviewQuery(id);

  if (isLoading) return <Spinner className="m-auto text-blue-900" label="Loading" />;
  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;

  const { faceMatch, files, user, profile } = data;
  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin/verifications" className="text-sm font-semibold text-blue-900 underline">
        ← Back to the queue
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-blue-950">Verification #{data.id}</h1>
        <Badge tone={{ pending: 'info', approved: 'success', rejected: 'danger' }[data.status]}>
          {labelFor(data.status)}
        </Badge>
      </header>

      <Card title="Applicant">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <Detail label="Name">{user?.name}</Detail>
          <Detail label="Role">{labelFor(data.role)}</Detail>
          <Detail label="Email">{user?.email}</Detail>
          <Detail label="Date of birth">{profile?.dateOfBirth}</Detail>
          <Detail label="City">{profile?.city}</Detail>
          <Detail label="Document">{labelFor(data.documentType)}</Detail>
          {data.maskedAadhaar && <Detail label="Masked Aadhaar">{data.maskedAadhaar}</Detail>}
          <Detail label="Submitted">{formatDateTime(data.submittedAt)}</Detail>
          <Detail label="Earlier submissions">{data.previousSubmissions}</Detail>
        </dl>
      </Card>

      <Card title="Files">
        {files.purgedAt ? (
          <Alert tone="info">
            The files were deleted on {formatDateTime(files.purgedAt)} after the retention period.
          </Alert>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            <VerificationFile id={data.id} kind="livePhoto" title="Live photo" />
            <VerificationFile
              id={data.id}
              kind="document"
              title="Document"
              isPdf={files.documentFormat === 'pdf'}
            />
          </div>
        )}
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">Face match (advisory)</p>
          {faceMatch.similarity !== null ? (
            <p>
              Similarity {faceMatch.similarity}%. Compare the faces yourself; this score never
              decides.
            </p>
          ) : (
            <p>
              {faceMatch.error
                ? `Not available: ${faceMatch.error}`
                : 'No automatic comparison was run.'}
            </p>
          )}
        </div>
      </Card>

      {data.status === 'pending' ? (
        <DecisionForm id={data.id} />
      ) : (
        <Card title="Decision">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Detail label="Decided">{formatDateTime(data.review.reviewedAt)}</Detail>
            <Detail label="Reason">{data.review.reason}</Detail>
          </dl>
        </Card>
      )}
    </div>
  );
}
