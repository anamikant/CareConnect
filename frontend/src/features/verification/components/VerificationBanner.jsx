import { Link } from 'react-router';
import { Alert } from '../../../components/ui/index.js';
import { formatDate } from '../../../lib/format.js';

/** Status banner for the member's identity verification (pending, approved, rejected, …). */
export default function VerificationBanner({ verification, role, showLink = false }) {
  if (!verification) return null;
  const { status, expiresAt, latest } = verification;
  const link = showLink && (
    <Link to={`/${role}/verification`} className="font-semibold underline">
      Go to verification
    </Link>
  );

  if (status === 'approved') {
    return (
      <Alert tone="success" title="Your identity is verified">
        {expiresAt ? `Valid until ${formatDate(expiresAt)}.` : 'Thank you for verifying.'}
      </Alert>
    );
  }
  if (status === 'pending') {
    return (
      <Alert tone="info" title="Verification in review">
        We received your documents{latest ? ` on ${formatDate(latest.submittedAt)}` : ''}. An
        administrator will review them soon.
      </Alert>
    );
  }
  if (status === 'rejected') {
    return (
      <Alert tone="error" title="Verification not approved">
        {latest?.decisionReason ? `Reason: ${latest.decisionReason}. ` : ''}You can submit new
        documents. {link}
      </Alert>
    );
  }
  return (
    <Alert
      tone="warning"
      title={status === 'expired' ? 'Your verification has expired' : 'Verify your identity'}
    >
      {role === 'provider'
        ? 'Families only see verified carers in search results. '
        : 'You need a verified identity before you can send care requests. '}
      {link}
    </Alert>
  );
}
