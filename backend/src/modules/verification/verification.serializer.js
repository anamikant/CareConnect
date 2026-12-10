import { decimal } from '../../core/utils/rows.js';

/** What the submitting user sees about a submission. */
export function toOwnDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    documentType: row.document_type,
    submittedAt: row.created_at,
    reviewedAt: row.reviewed_at,
    decisionReason: row.decision_reason,
  };
}

/** Queue entry for reviewers. */
export function toQueueDto(row, user) {
  return {
    id: row.id,
    userId: row.user_id,
    name: user?.name ?? null,
    role: row.role,
    status: row.status,
    documentType: row.document_type,
    faceMatchSimilarity: decimal(row.face_match_similarity),
    submittedAt: row.created_at,
    reviewedAt: row.reviewed_at,
  };
}

/** Full detail for reviewers. Files are fetched separately through audited signed URLs. */
export function toReviewDto(row, { user, profile, previousSubmissions }) {
  return {
    id: row.id,
    status: row.status,
    role: row.role,
    documentType: row.document_type,
    maskedAadhaar: row.masked_aadhaar,
    submittedAt: row.created_at,
    consent: { version: row.consent_version, acceptedAt: row.consent_accepted_at },
    faceMatch: {
      advisory: true,
      provider: row.face_match_provider,
      similarity: decimal(row.face_match_similarity),
      checkedAt: row.face_match_checked_at,
      error: row.face_match_error,
    },
    files: {
      document: Boolean(row.document_key),
      livePhoto: Boolean(row.live_photo_key),
      documentFormat: row.document_key?.endsWith('.pdf') ? 'pdf' : 'image',
      purgedAt: row.files_purged_at,
    },
    review: {
      reviewedBy: row.reviewed_by,
      reviewedAt: row.reviewed_at,
      reason: row.decision_reason,
    },
    user: user
      ? { id: user.id, name: user.name, email: user.email, phone: user.phone, status: user.status }
      : null,
    profile,
    previousSubmissions,
  };
}
