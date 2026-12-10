import { z } from 'zod';
import { BOOKING_STATUSES, ROLES, USER_STATUSES } from '../enums.js';
import { ALL_PERMISSIONS } from '../permissions.js';
import { nameSchema } from './auth.js';
import { emailSchema, idSchema, paginationSchema } from './common.js';

/** Admin provisioning (plan A8, §8.3). */

export const permissionListSchema = z
  .array(z.enum(ALL_PERMISSIONS, { error: 'Unknown permission' }))
  .max(ALL_PERMISSIONS.length)
  .transform((list) => [...new Set(list)]);

export const inviteAdminSchema = z.object({
  email: emailSchema,
  name: nameSchema,
  permissions: permissionListSchema.refine((list) => list.length > 0, {
    message: 'Give the new admin at least one permission',
  }),
});

export const updatePermissionsSchema = z.object({ permissions: permissionListSchema });

/** `GET /admin/users`: keyset page filtered by role, status and an email prefix. */
export const adminUserListQuerySchema = paginationSchema.and(
  z.object({
    role: z.enum(ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
    email: z.string().trim().toLowerCase().min(2).max(254).optional(),
  }),
);

/** Suspend, reactivate or delete a user: the reason goes into the audit log. */
export const adminUserActionSchema = z.object({
  reason: z.string().trim().min(3, 'Give a reason (at least 3 characters)').max(500),
});

export const adminBookingListQuerySchema = paginationSchema.and(
  z.object({ status: z.enum(BOOKING_STATUSES).optional() }),
);

export const auditLogQuerySchema = paginationSchema.and(
  z.object({
    actorId: idSchema.optional(),
    action: z.string().trim().max(64).optional(),
    targetType: z.string().trim().max(32).optional(),
    targetId: idSchema.optional(),
  }),
);
