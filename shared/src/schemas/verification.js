import { z } from 'zod';
import { DOCUMENT_TYPES, VERIFICATION_STATUSES } from '../enums.js';
import { idSchema, paginationSchema } from './common.js';

/**
 * Identity verification (plan §6.6, A10). The full Aadhaar number is never accepted or stored: only
 * the masked form `XXXX XXXX 1234` when Aadhaar is the document type.
 */

/** The consent text users accept; bump the version whenever the text changes. */
export const VERIFICATION_CONSENT = Object.freeze({
  version: '2026-12',
  text:
    'I consent to CareConnect storing a copy of my identity document and a live photo so that an ' +
    'administrator can verify my identity. An automated face comparison may be used to help the ' +
    'reviewer; it never decides on its own. The files are deleted 90 days after the decision, and ' +
    'the decision record is kept.',
});

export const VERIFICATION_FILE_KINDS = Object.freeze(['document', 'livePhoto']);

/** `XXXX XXXX 1234` (spaces optional): only the last four digits may be visible. */
export const maskedAadhaarSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((value) => !/^\d{4}\s?\d{4}\s?\d{4}$/.test(value), {
    message:
      'Never enter the full Aadhaar number. Mask the first 8 digits, for example XXXX XXXX 1234',
  })
  .refine((value) => /^X{4}\s?X{4}\s?\d{4}$/.test(value), {
    message: 'Use the masked form XXXX XXXX 1234',
  })
  .transform((value) => `XXXX XXXX ${value.slice(-4)}`);

/** Multipart text fields sent with the document and the live photo. */
export const verificationSubmitSchema = z
  .object({
    documentType: z.enum(DOCUMENT_TYPES, { error: 'Choose a document type' }),
    maskedAadhaar: z.preprocess(
      (value) => (value === '' ? undefined : value),
      maskedAadhaarSchema.optional(),
    ),
    consent: z
      .union([z.literal(true), z.literal('true')], { error: 'You must give your consent' })
      .transform(() => true),
    consentVersion: z.literal(VERIFICATION_CONSENT.version, {
      error: 'The consent text has changed. Reload the page and read it again',
    }),
  })
  .refine((value) => value.documentType !== 'aadhaar_masked' || value.maskedAadhaar, {
    message: 'Enter the masked Aadhaar number',
    path: ['maskedAadhaar'],
  })
  .transform((value) =>
    value.documentType === 'aadhaar_masked' ? value : { ...value, maskedAadhaar: undefined },
  );

export const verificationDecisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    reason: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((value) => value || null),
  })
  .refine((value) => value.decision === 'approved' || value.reason, {
    message: 'Give a reason so the user knows what to fix',
    path: ['reason'],
  });

export const verificationListQuerySchema = paginationSchema.and(
  z.object({ status: z.enum(VERIFICATION_STATUSES).default('pending') }),
);

export const verificationFileParamsSchema = z.object({
  id: idSchema,
  kind: z.enum(VERIFICATION_FILE_KINDS),
});
