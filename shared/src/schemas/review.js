import { z } from 'zod';
import { REVIEW_STATUSES } from '../enums.js';
import { idSchema, paginationSchema } from './common.js';

/** Reviews (plan §6.10): only the seeker of a completed booking, once. */
export const createReviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Choose 1 to 5 stars').max(5, 'Choose 1 to 5 stars'),
  comment: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((value) => value || null),
});

export const moderateReviewSchema = z.object({
  reason: z.string().trim().min(3, 'Give a reason (at least 3 characters)').max(500),
});

export const reviewListQuerySchema = paginationSchema;
export const adminReviewListQuerySchema = paginationSchema.and(
  z.object({ status: z.enum(REVIEW_STATUSES).optional() }),
);
export const providerReviewsParamsSchema = z.object({ profileId: idSchema });
