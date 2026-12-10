import { z } from 'zod';
import { CARE_REQUEST_STATUSES, SPECIALIZATIONS } from '../enums.js';
import { idSchema, paginationSchema } from './common.js';
import { durationDaysSchema, futureDateSchema, hoursPerDaySchema } from './booking.js';
import { hourlyRateSchema } from './profile.js';

/** Care requests (plan §6.7). The server records the provider's rate at the time of the request. */
export const createCareRequestSchema = z.object({
  providerProfileId: idSchema,
  startDate: futureDateSchema,
  durationDays: durationDaysSchema,
  hoursPerDay: hoursPerDaySchema,
  proposedHourlyRate: hourlyRateSchema.optional(),
  careTypes: z
    .array(z.enum(SPECIALIZATIONS))
    .min(1, 'Choose at least one type of care')
    .max(SPECIALIZATIONS.length)
    .transform((list) => [...new Set(list)]),
  description: z
    .string()
    .trim()
    .min(10, 'Describe the care you need (at least 10 characters)')
    .max(2000),
});

export const careRequestListQuerySchema = paginationSchema.and(
  z.object({ status: z.enum(CARE_REQUEST_STATUSES).optional() }),
);

export const careRequestParamsSchema = z.object({ id: idSchema });

export const respondCareRequestSchema = z.object({
  note: z.string().trim().max(500).optional(),
});
