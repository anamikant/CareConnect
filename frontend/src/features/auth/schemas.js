import {
  passwordSchema,
  PUBLIC_ROLES,
  registerCompleteSchema,
  resetPasswordSchema,
} from '@careconnect/shared';
import { z } from 'zod';

/** Form-only schemas built from the shared API schemas (plus "confirm password"). */

const confirm = (key) => (value) => value[key] === value.confirmPassword;
const mismatch = { message: 'Passwords do not match', path: ['confirmPassword'] };

export const detailsFormSchema = registerCompleteSchema
  .omit({ registrationToken: true, role: true })
  .extend({
    role: z.enum(PUBLIC_ROLES, { error: 'Choose how you will use CareConnect' }),
    confirmPassword: z.string(),
  })
  .refine(confirm('password'), mismatch);

export const inviteDetailsFormSchema = registerCompleteSchema
  .omit({ registrationToken: true, role: true })
  .extend({ confirmPassword: z.string() })
  .refine(confirm('password'), mismatch);

export const resetFormSchema = resetPasswordSchema
  .omit({ email: true })
  .extend({ confirmPassword: z.string() })
  .refine(confirm('newPassword'), mismatch);

export { passwordSchema };
