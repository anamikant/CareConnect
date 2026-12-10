import { dateOnly, decimal, json } from '../../core/utils/rows.js';
import { firstName } from '../users/index.js';
import { CONTACT_VISIBLE } from './booking.stateMachine.js';

function party(user, { id, revealed, profileId }) {
  return {
    id,
    ...(profileId !== undefined && { profileId }),
    name: revealed ? (user?.name ?? null) : firstName(user?.name ?? ''),
    phone: revealed ? (user?.phone ?? null) : null,
  };
}

/**
 * A booking as one of its parties sees it. Phone numbers and the exact service address are shown
 * only once the booking is confirmed or later (plan §7 contact reveal rule).
 */
export function toBookingDto(row, { viewerRole, users, openProposal = null }) {
  const revealed = CONTACT_VISIBLE.includes(row.status);
  return {
    id: row.id,
    bookingNumber: row.booking_number,
    requestId: row.request_id,
    viewerRole,
    status: row.status,
    paymentStatus: row.payment_status,
    startDate: dateOnly(row.start_date),
    endDate: dateOnly(row.end_date),
    durationDays: row.duration_days,
    hoursPerDay: row.hours_per_day,
    schedule: json(row.schedule, null),
    hourlyRate: row.hourly_rate,
    totalAmount: row.total_amount,
    currency: row.currency,
    description: row.description,
    serviceRequirements: json(row.service_requirements, []),
    emergencyInstructions: row.emergency_instructions,
    serviceCity: row.service_city,
    serviceAddress: revealed
      ? {
          line1: row.service_address_line1,
          line2: row.service_address_line2,
          city: row.service_city,
          state: row.service_state,
          postalCode: row.service_postal_code,
          latitude: decimal(row.service_latitude),
          longitude: decimal(row.service_longitude),
        }
      : null,
    contactRevealed: revealed,
    seeker: party(users?.get(row.seeker_id), { id: row.seeker_id, revealed }),
    provider: party(users?.get(row.provider_id), {
      id: row.provider_id,
      revealed,
      profileId: row.provider_profile_id,
    }),
    openProposal: openProposal ? toProposalDto(openProposal) : null,
    cancelledBy: row.cancelled_by,
    cancelReason: row.cancel_reason,
    cancelledAt: row.cancelled_at,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toProposalDto(row) {
  return {
    id: row.id,
    proposedBy: row.proposed_by,
    changes: json(row.changes, {}),
    status: row.status,
    expiresAt: row.expires_at,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
  };
}

export function toBookingEventDto(row) {
  return {
    id: row.id,
    type: row.type,
    actorId: row.actor_id,
    actorRole: row.actor_role,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    diff: json(row.diff, null),
    createdAt: row.created_at,
  };
}

/** Admin oversight view: who, when, how much and the state; nothing personal (plan §8.3). */
export function toAdminBookingDto(row) {
  return {
    id: row.id,
    bookingNumber: row.booking_number,
    status: row.status,
    paymentStatus: row.payment_status,
    seekerId: row.seeker_id,
    providerId: row.provider_id,
    startDate: dateOnly(row.start_date),
    endDate: dateOnly(row.end_date),
    totalAmount: row.total_amount,
    createdAt: row.created_at,
  };
}
