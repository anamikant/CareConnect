import { z } from 'zod';
import { ALL_PERMISSIONS } from '../permissions.js';
import { nameSchema } from './auth.js';
import { emailSchema } from './common.js';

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
