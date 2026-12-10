import { z } from 'zod';
import { PUBLIC_ROLES } from '../enums.js';
import { emailSchema, passwordSchema, phoneSchema } from './common.js';

/** Auth and account request bodies (plan §7, §8.1). Used by the API and the React forms. */

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code');

export const nameSchema = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(80, 'Name must be at most 80 characters');

export const registerStartSchema = z.object({ email: emailSchema });

/** `purpose=admin_invite` is used by invited admins; the default is public registration. */
export const registerVerifySchema = z.object({
  email: emailSchema,
  code: otpCodeSchema,
  purpose: z.enum(['register', 'admin_invite']).default('register'),
});

export const registerCompleteSchema = z.object({
  registrationToken: z.string().min(20).max(2000),
  name: nameSchema,
  phone: phoneSchema,
  password: passwordSchema,
  // Admin is never a public role (fixes D2). Invited admins finish without choosing a role.
  role: z.enum(PUBLIC_ROLES, { error: 'Choose seeker or provider' }).optional(),
});

export const loginSchema = z.object({
  email: emailSchema,
  // Login never reveals the password rules; any non-empty string is checked against the hash.
  password: z.string().min(1, 'Password is required').max(72),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  email: emailSchema,
  code: otpCodeSchema,
  newPassword: passwordSchema,
});

export const updateMeSchema = z
  .object({ name: nameSchema.optional(), phone: phoneSchema.optional() })
  .refine((value) => value.name !== undefined || value.phone !== undefined, {
    message: 'Nothing to update',
  });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(72),
  newPassword: passwordSchema,
});
