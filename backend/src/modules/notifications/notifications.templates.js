import { EVENTS } from '@careconnect/shared';

/**
 * Domain event → notifications (plan T4.1). Each template returns a list of
 * `{ userId, type, title, body, data }`; the party who acted is never notified about their own
 * action. Payloads carry ids only, never personal data.
 */

const other = ({ seekerId, providerId, actorId }) =>
  [seekerId, providerId].filter((id) => id && id !== actorId);
const bookingLabel = (p) => p.bookingNumber ?? `booking #${p.bookingId}`;
const bookingData = (p) => ({ bookingId: p.bookingId, bookingNumber: p.bookingNumber ?? null });
const requestData = (p) => ({ requestId: p.requestId });

export const TEMPLATES = {
  [EVENTS.VERIFICATION_DECIDED]: (p) => [
    {
      userId: p.userId,
      type: 'verification.decided',
      title: p.decision === 'approved' ? 'Identity verified' : 'Verification not approved',
      body:
        p.decision === 'approved'
          ? 'Your identity verification was approved.'
          : 'Your identity verification was not approved. You can submit new documents.',
      data: { verificationId: p.verificationId, decision: p.decision },
    },
  ],

  [EVENTS.CARE_REQUEST_CREATED]: (p) => [
    {
      userId: p.providerId,
      type: 'careRequest.created',
      title: 'New care request',
      body: 'A family sent you a care request. Reply within 24 hours.',
      data: requestData(p),
    },
  ],
  [EVENTS.CARE_REQUEST_ACCEPTED]: (p) => [
    {
      userId: p.seekerId,
      type: 'careRequest.accepted',
      title: 'Care request accepted',
      body: 'Your care request was accepted. Confirm the booking to go ahead.',
      data: { ...requestData(p), bookingId: p.bookingId ?? null },
    },
  ],
  [EVENTS.CARE_REQUEST_REJECTED]: (p) => [
    {
      userId: p.seekerId,
      type: 'careRequest.rejected',
      title: 'Care request declined',
      body: 'The carer declined your request. You can contact other carers.',
      data: requestData(p),
    },
  ],
  [EVENTS.CARE_REQUEST_CANCELLED]: (p) => [
    {
      userId: p.providerId,
      type: 'careRequest.cancelled',
      title: 'Care request withdrawn',
      body: 'The family withdrew their care request.',
      data: requestData(p),
    },
  ],
  [EVENTS.CARE_REQUEST_EXPIRED]: (p) =>
    [p.seekerId, p.providerId].filter(Boolean).map((userId) => ({
      userId,
      type: 'careRequest.expired',
      title: 'Care request expired',
      body: 'A care request expired without an answer.',
      data: requestData(p),
    })),

  [EVENTS.BOOKING_CREATED]: (p) => [
    {
      userId: p.seekerId,
      type: 'booking.created',
      title: 'Booking waiting for you',
      body: `Please confirm ${bookingLabel(p)}.`,
      data: bookingData(p),
    },
  ],
  [EVENTS.BOOKING_CONFIRMED]: (p) =>
    other(p).map((userId) => ({
      userId,
      type: 'booking.confirmed',
      title: 'Booking confirmed',
      body: `${bookingLabel(p)} is confirmed.`,
      data: bookingData(p),
    })),
  [EVENTS.BOOKING_STARTED]: (p) =>
    other(p).map((userId) => ({
      userId,
      type: 'booking.started',
      title: 'Care has started',
      body: `${bookingLabel(p)} is in progress.`,
      data: bookingData(p),
    })),
  [EVENTS.BOOKING_COMPLETED]: (p) =>
    other(p).map((userId) => ({
      userId,
      type: 'booking.completed',
      title: 'Booking completed',
      body: `${bookingLabel(p)} is complete. You can now leave a review.`,
      data: bookingData(p),
    })),
  [EVENTS.BOOKING_CANCELLED]: (p) =>
    other(p).map((userId) => ({
      userId,
      type: 'booking.cancelled',
      title: 'Booking cancelled',
      body: `${bookingLabel(p)} was cancelled.`,
      data: bookingData(p),
    })),
  [EVENTS.BOOKING_CHANGE_PROPOSED]: (p) =>
    other(p).map((userId) => ({
      userId,
      type: 'booking.change_proposed',
      title: 'Change proposed',
      body: `A change to ${bookingLabel(p)} needs your answer.`,
      data: { ...bookingData(p), proposalId: p.proposalId ?? null },
    })),
  [EVENTS.BOOKING_CHANGE_RESOLVED]: (p) =>
    other(p).map((userId) => ({
      userId,
      type: 'booking.change_resolved',
      title: p.accepted ? 'Change accepted' : 'Change declined',
      body: `Your proposed change to ${bookingLabel(p)} was ${p.accepted ? 'accepted' : 'declined'}.`,
      data: { ...bookingData(p), proposalId: p.proposalId ?? null },
    })),
};
