import { z } from 'zod';
import { REPORT_REASONS, REPORT_STATUSES } from '../enums.js';
import { idSchema, paginationSchema } from './common.js';

/** Reports (plan §6.12): a member reports another member, optionally about a shared booking. */
export const createReportSchema = z
  .object({
    targetUserId: idSchema.optional(),
    bookingId: idSchema.optional(),
    reason: z.enum(REPORT_REASONS, { error: 'Choose a reason' }),
    details: z.string().trim().min(10, 'Describe what happened (at least 10 characters)').max(2000),
  })
  .refine((value) => value.targetUserId || value.bookingId, {
    message: 'Say who or which booking you are reporting',
    path: ['targetUserId'],
  });

/** Admin handling: `open → reviewing → resolved | dismissed` (or straight to a final state). */
export const handleReportSchema = z.object({
  status: z.enum(['reviewing', 'resolved', 'dismissed']),
  note: z.string().trim().max(500).optional(),
});

export const adminReportListQuerySchema = paginationSchema.and(
  z.object({ status: z.enum(REPORT_STATUSES).optional() }),
);
