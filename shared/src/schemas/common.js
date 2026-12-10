import { z } from 'zod';

/**
 * Building-block Zod schemas reused by every feature schema, on both the backend
 * (request validation) and the frontend (react-hook-form).
 */

/** Positive integer id (BIGINT UNSIGNED, kept within JavaScript's safe integer range). Accepts numeric strings from params. */
export const idSchema = z.coerce
  .number({ error: 'Must be a number' })
  .int('Must be a whole number')
  .positive('Must be a positive id')
  .max(Number.MAX_SAFE_INTEGER, 'Id is too large');

export const PAGINATION_MAX_LIMIT = 50;
export const PAGINATION_DEFAULT_LIMIT = 20;

/** `?limit=` with either `?cursor=` (keyset) or `?page=` (offset), never both. */
export const paginationSchema = z
  .object({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PAGINATION_MAX_LIMIT)
      .default(PAGINATION_DEFAULT_LIMIT),
    cursor: z.string().trim().min(1).max(200).optional(),
    page: z.coerce.number().int().min(1).max(10_000).optional(),
  })
  .refine((value) => !(value.cursor && value.page), {
    message: 'Use either cursor or page, not both',
    path: ['cursor'],
  });

/** Money in integer minor units (paise), matching INT UNSIGNED columns. */
export const moneySchema = z.coerce
  .number({ error: 'Must be an amount' })
  .int('Amount must be in whole paise')
  .min(0, 'Amount cannot be negative')
  .max(4_294_967_295, 'Amount is too large');

export const latitudeSchema = z.coerce.number().min(-90).max(90);
export const longitudeSchema = z.coerce.number().min(-180).max(180);

export const latLngSchema = z.object({
  lat: latitudeSchema,
  lng: longitudeSchema,
});

/** E.164 phone number, for example +919876543210. */
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Enter the phone number in international format, e.g. +919876543210');

/** Email, trimmed and lowercased (users.email is VARCHAR(254), stored lowercase). */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .max(254, 'Email is too long')
  .pipe(z.email('Enter a valid email address'));

/** At least 8 characters with letters and numbers (plan §8.1). bcrypt reads at most 72 bytes. */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');
