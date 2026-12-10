import { z } from 'zod';
import { LANGUAGES, SERVICE_TYPES, SPECIALIZATIONS } from '../enums.js';
import { latitudeSchema, longitudeSchema, moneySchema, PAGINATION_MAX_LIMIT } from './common.js';

/** Provider search (plan §7, T3.1). Money filters are paise; the radius is capped on the server. */
export const providerSearchQuerySchema = z
  .object({
    lat: latitudeSchema,
    lng: longitudeSchema,
    // Whole kilometres only: a fractional radius would let a caller binary-search a provider's
    // distance (plan §8.4). Fractions are rounded, not rejected, so old shared links still work.
    radiusKm: z.coerce.number().min(1).max(500).default(10).transform(Math.round),
    specialization: z.enum(SPECIALIZATIONS).optional(),
    serviceType: z.enum(SERVICE_TYPES).optional(),
    language: z.enum(LANGUAGES).optional(),
    minRate: moneySchema.optional(),
    maxRate: moneySchema.optional(),
    minExperience: z.coerce.number().int().min(0).max(60).optional(),
    availableDay: z.coerce.number().int().min(0).max(6).optional(),
    page: z.coerce.number().int().min(1).max(1_000).default(1),
    limit: z.coerce.number().int().min(1).max(PAGINATION_MAX_LIMIT).default(20),
  })
  .refine((q) => q.minRate === undefined || q.maxRate === undefined || q.minRate <= q.maxRate, {
    message: 'The minimum rate must not be above the maximum rate',
    path: ['minRate'],
  });

export const providerProfileParamsSchema = z.object({
  profileId: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});
