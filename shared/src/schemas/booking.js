import { z } from 'zod';
import { BOOKING_STATUSES, PAYMENT_STATUSES } from '../enums.js';
import { idSchema, paginationSchema } from './common.js';
import { hourlyRateSchema } from './profile.js';

/** Bookings (plan §6.8, §6.9). Totals are always computed on the server. */

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'Enter a real date');

export const futureDateSchema = isoDate.refine((value) => {
  const today = new Date().toISOString().slice(0, 10);
  return value >= today;
}, 'The date cannot be in the past');

export const hoursPerDaySchema = z.coerce.number().int().min(1).max(24);
export const durationDaysSchema = z.coerce.number().int().min(1).max(365);

/** Optional weekly pattern: `[{ dayOfWeek, startTime, endTime }]`. */
export const scheduleSchema = z
  .array(
    z.object({
      dayOfWeek: z.coerce.number().int().min(0).max(6),
      startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    }),
  )
  .max(28)
  .nullable();

export const bookingListQuerySchema = paginationSchema.and(
  z.object({ status: z.enum(BOOKING_STATUSES).optional() }),
);

export const bookingParamsSchema = z.object({ id: idSchema });
export const changeParamsSchema = z.object({ id: idSchema, changeId: idSchema });

export const cancelBookingSchema = z.object({
  reason: z.string().trim().min(3, 'Give a reason (at least 3 characters)').max(500),
});

export const bookingRequirementsSchema = z
  .object({
    serviceRequirements: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
    emergencyInstructions: z.string().trim().max(2000).nullable().optional(),
  })
  .refine(
    (value) => value.serviceRequirements !== undefined || value.emergencyInstructions !== undefined,
    {
      message: 'Send at least one field',
    },
  );

export const paymentStatusSchema = z.object({ paymentStatus: z.enum(PAYMENT_STATUSES) });

/** A change to the terms; the other party must accept it. */
export const changeProposalSchema = z
  .object({
    hourlyRate: hourlyRateSchema.optional(),
    hoursPerDay: hoursPerDaySchema.optional(),
    durationDays: durationDaysSchema.optional(),
    startDate: futureDateSchema.optional(),
    schedule: scheduleSchema.optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: 'Propose at least one change',
  });
